import { Router } from 'express';
import { z } from 'zod';
import { supabaseAnon } from '../lib/supabase.js';
import { predictPriceMl } from '../lib/mlClient.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const priceHintSchema = z.object({
  subcategory_id: z.string().uuid('Valid subcategory_id is required'),
  city_id: z.string().uuid().optional(),
});

const suggestSchema = z.object({
  prompt: z.string().trim().min(3, 'Enter a short description (at least 3 chars)').max(500),
});

const KEYWORD_RULES = [
  { sub: 'bikes', type: 'product', re: /\b(bike|royal enfield|bullet|activa|pulsar|apache|splendor|duke|r15|jupiter|scooty|scooter|motorcycle|ather|ola|cycle)\b/i },
  { sub: 'cars', type: 'product', re: /\b(car|swift|i20|baleno|nexon|creta|city|alto|wagonr|sedan|suv|hatchback|maruti|hyundai|tata|mahindra)\b/i },
  { sub: 'mobiles', type: 'product', re: /\b(phone|mobile|iphone|samsung|galaxy|oneplus|redmi|xiaomi|realme|vivo|oppo|pixel|smartphone|ipad|tablet)\b/i },
  { sub: 'laptops', type: 'product', re: /\b(laptop|macbook|dell|hp|lenovo|asus|acer|thinkpad|notebook|ultrabook|chromebook)\b/i },
  { sub: 'for-rent', type: 'product', re: /\b(rent|bhk|pg|hostel|tenant|flat for rent|room for rent)\b/i },
  { sub: 'for-sale', type: 'product', re: /\b(plot|flat for sale|house for sale|apartment for sale|villa|property)\b/i },
  { sub: 'sofas-beds', type: 'product', re: /\b(sofa|couch|bed|mattress|recliner|diwan|settee)\b/i },
  { sub: 'tables-chairs', type: 'product', re: /\b(table|desk|chair|dining|bookshelf|stool)\b/i },
  { sub: 'repairs', type: 'service', re: /\b(repair|service|servicing|plumber|electrician|carpenter|mechanic|cleaning|cctv|installation|ac|fridge|washing machine|ro)\b/i },
  { sub: 'tutoring', type: 'service', re: /\b(tutor|tuition|class|coaching|guitar|piano|yoga|maths|physics|english|coding)\b/i },
];

function extractPriceFromPrompt(text) {
  const kMatch = text.match(/\b(\d+(?:\.\d+)?)\s*k\b/i);
  if (kMatch && !/\b\d+k\s*km\b/i.test(kMatch[0])) {
    // Only treat as price if preceded by rs/inr/price/₹ or not followed by km
    const around = text.slice(Math.max(0, kMatch.index - 8), kMatch.index + kMatch[0].length + 6);
    if (!/km/i.test(around) && (/(rs|₹|inr|price|for|at)/i.test(around) || Number(kMatch[1]) >= 1)) {
      return Math.round(Number(kMatch[1]) * 1000);
    }
  }
  const rsMatch = text.match(/(?:₹|rs\.?|inr)\s*([\d,]+)/i);
  if (rsMatch) {
    const val = Number(rsMatch[1].replace(/,/g, ''));
    if (Number.isFinite(val) && val > 0) return val;
  }
  return null;
}

async function fetchCategoryTree() {
  const { data, error } = await supabaseAnon
    .from('categories')
    .select('id, parent_id, name, slug')
    .order('name');
  if (error) throw error;

  const parents = data.filter((c) => c.parent_id === null);
  const subs = data.filter((c) => c.parent_id !== null);
  return { parents, subs };
}

async function fetchLocationsList() {
  const [statesRes, citiesRes, areasRes] = await Promise.all([
    supabaseAnon.from('states').select('id, name, slug'),
    supabaseAnon.from('cities').select('id, state_id, name, slug'),
    supabaseAnon.from('areas').select('id, city_id, name, slug'),
  ]);
  if (statesRes.error) throw statesRes.error;
  if (citiesRes.error) throw citiesRes.error;
  if (areasRes.error) throw areasRes.error;
  return {
    states: statesRes.data || [],
    cities: citiesRes.data || [],
    areas: areasRes.data || [],
  };
}

async function tryGeminiSuggest(prompt, subs) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const allowedSubs = subs.map((s) => s.slug).join(', ');
  const systemPrompt = `You convert a short classifieds note in India into structured JSON for an OLX-like listing.
Return ONLY valid JSON with keys:
- type: "product" or "service"
- title: clean concise title (max 80 chars)
- description: 2-3 natural sentences describing condition/details in Indian English
- subcategorySlug: one of [${allowedSubs}]
- suggestedPrice: integer INR estimate (or null if unsure)
User note: ${JSON.stringify(prompt)}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: systemPrompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    }
  );
  if (!res.ok) return null;

  const json = await res.json();
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) return null;
  return JSON.parse(rawText);
}

function smartHeuristicSuggest(prompt) {
  let matched = KEYWORD_RULES.find((r) => r.re.test(prompt));
  if (!matched) {
    matched = { sub: 'mobiles', type: 'product' };
  }

  const clean = prompt.trim().replace(/\s+/g, ' ');
  const titleWords = clean.split(' ').slice(0, 8).join(' ');
  const title = titleWords.charAt(0).toUpperCase() + titleWords.slice(1);

  const description =
    matched.type === 'service'
      ? `${title} available with prompt doorstep support and transparent pricing. Reliable service with quality assurance—message or call for quick scheduling.`
      : `${title} in well-maintained, clean working condition. All key checks done and ready for inspection; price is slightly negotiable for genuine local buyers.`;

  return {
    type: matched.type,
    title: title.slice(0, 100),
    description,
    subcategorySlug: matched.sub,
    suggestedPrice: extractPriceFromPrompt(clean),
  };
}

router.get('/price-hint', validate(priceHintSchema, 'query'), async (req, res, next) => {
  try {
    const { subcategory_id, city_id } = req.validated.query;
    const { data, error } = await supabaseAnon.rpc('subcategory_price_stats', {
      p_subcategory_id: subcategory_id,
      p_city_id: city_id || null,
    });

    if (error) {
      if (error.code === '42883' || error.code === 'PGRST202') {
        return res.json({ sampleCount: 0, p25: null, median: null, p75: null });
      }
      throw error;
    }

    const row = Array.isArray(data) ? data[0] : data;
    res.json({
      sampleCount: Number(row?.sample_count || 0),
      p25: row?.p25 ? Number(row.p25) : null,
      median: row?.median ? Number(row.median) : null,
      p75: row?.p75 ? Number(row.p75) : null,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/suggest', requireAuth, validate(suggestSchema), async (req, res, next) => {
  try {
    const { prompt } = req.body;
    const [{ subs }, { states, cities, areas }] = await Promise.all([
      fetchCategoryTree(),
      fetchLocationsList(),
    ]);

    let aiOut = null;
    let source = 'smart-parser';
    try {
      aiOut = await tryGeminiSuggest(prompt, subs);
      if (aiOut) source = 'gemini';
    } catch {
      aiOut = null;
    }

    if (!aiOut) {
      aiOut = smartHeuristicSuggest(prompt);
    }

    const subObj =
      subs.find((s) => s.slug === aiOut.subcategorySlug) ||
      subs.find((s) => s.slug === 'bikes') ||
      subs[0];

    // Match optional city & area mentions from prompt
    const lowerPrompt = prompt.toLowerCase();
    let matchedCity = cities.find((c) => lowerPrompt.includes(c.name.toLowerCase())) || null;
    let matchedArea = null;

    if (matchedCity) {
      matchedArea =
        areas.find(
          (a) => a.city_id === matchedCity.id && lowerPrompt.includes(a.name.toLowerCase())
        ) || null;
    } else {
      matchedArea = areas.find((a) => lowerPrompt.includes(a.name.toLowerCase())) || null;
      if (matchedArea) {
        matchedCity = cities.find((c) => c.id === matchedArea.city_id) || null;
      }
    }

    const matchedState = matchedCity
      ? states.find((s) => s.id === matchedCity.state_id) || null
      : null;

    // Prefer Python Ridge price predictor when ML_SERVICE_URL is configured; else SQL median.
    let suggestedPrice = aiOut.suggestedPrice ? Number(aiOut.suggestedPrice) : null;
    if ((!suggestedPrice || suggestedPrice <= 0) && subObj) {
      const mlPrice = await predictPriceMl({
        title: aiOut.title || prompt,
        description: aiOut.description || prompt,
        subcategory_slug: subObj.slug,
        city_slug: matchedCity?.slug || 'indore',
      });
      if (mlPrice?.predicted_price) {
        suggestedPrice = mlPrice.predicted_price;
        if (source === 'smart-parser') source = 'python-ml';
      } else {
        const { data: statsData } = await supabaseAnon.rpc('subcategory_price_stats', {
          p_subcategory_id: subObj.id,
          p_city_id: matchedCity?.id || null,
        });
        const statsRow = Array.isArray(statsData) ? statsData[0] : statsData;
        if (statsRow?.median) {
          suggestedPrice = Number(statsRow.median);
        }
      }
    }

    res.json({
      source,
      type: aiOut.type === 'service' ? 'service' : 'product',
      title: aiOut.title || prompt.slice(0, 80),
      description: aiOut.description || prompt,
      category_id: subObj?.parent_id || '',
      subcategory_id: subObj?.id || '',
      suggestedPrice: suggestedPrice || '',
      stateSlug: matchedState?.slug || '',
      citySlug: matchedCity?.slug || '',
      areaSlug: matchedArea?.slug || '',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
