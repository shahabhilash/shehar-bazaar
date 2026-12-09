// Two-signal trust & pricing analyzer:
// 1) Statistical price comparison against (city, subcategory) median/IQR
// 2) OLX-specific advance-payment / scam-phrase risk scoring

const SCAM_PATTERNS = [
  { regex: /\b(advance\s*(pay|payment|money)|booking\s*(amount|money|charge)|token\s*money)\b/i, weight: 45, label: 'advance-payment request' },
  { regex: /\b(pay\s*first|send\s*money\s*first|paytm\s*first|gpay\s*first|upi\s*first|qr\s*code)\b/i, weight: 50, label: 'upfront transfer request' },
  { regex: /\b(army\s*(officer|transfer|canteen|posted)|military\s*transfer|customs\s*auction|airport\s*seized)\b/i, weight: 40, label: 'common impersonation pattern' },
  { regex: /\b(courier\s*charge|shipping\s*fee\s*first|delivery\s*charge\s*advance)\b/i, weight: 40, label: 'advance delivery fee' },
  { regex: /\b(whatsapp\s*only|ping\s*on\s*whatsapp|telegram\s*only)\b/i, weight: 15, label: 'off-platform contact pressure' },
];

export function evaluateDealBadge(price, stats) {
  const numPrice = Number(price);
  if (!stats || Number(stats.sample_count) < 3 || !Number(stats.median)) {
    return null;
  }

  const median = Number(stats.median);
  const ratio = numPrice / median;
  const pctDiff = Math.round(((median - numPrice) / median) * 100);

  if (ratio < 0.35) {
    return {
      tier: 'suspiciously_low',
      label: `${pctDiff}% below avg`,
      pctDiff,
      median,
      p25: Number(stats.p25),
      p75: Number(stats.p75),
    };
  }
  if (ratio <= 0.82) {
    return {
      tier: 'great_deal',
      label: `Great Deal (${pctDiff}% off avg)`,
      pctDiff,
      median,
      p25: Number(stats.p25),
      p75: Number(stats.p75),
    };
  }
  if (ratio <= 1.18) {
    return {
      tier: 'fair',
      label: 'Fair Price',
      pctDiff,
      median,
      p25: Number(stats.p25),
      p75: Number(stats.p75),
    };
  }
  return {
    tier: 'above_avg',
    label: 'Above Market',
    pctDiff,
    median,
    p25: Number(stats.p25),
    p75: Number(stats.p75),
  };
}

export function assessListingRisk({ title, description, price, stats }) {
  const text = `${title || ''} ${description || ''}`;
  let score = 0;
  const reasons = [];

  for (const rule of SCAM_PATTERNS) {
    if (rule.regex.test(text)) {
      score += rule.weight;
      reasons.push(rule.label);
    }
  }

  const deal = evaluateDealBadge(price, stats);
  if (deal?.tier === 'suspiciously_low') {
    score += 35;
    reasons.push(`priced ${deal.pctDiff}% below category median`);
  }

  const level = score >= 60 ? 'high' : score >= 30 ? 'medium' : 'low';
  const warning =
    level !== 'low'
      ? 'Caution: This listing has an unusually low price or payment-risk wording. Meet in person and never pay an advance or booking fee.'
      : null;

  return { score, level, reasons, warning, deal };
}
