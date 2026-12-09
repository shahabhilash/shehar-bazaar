// Optional bridge to the Python FastAPI + scikit-learn ML microservice.
// When ML_SERVICE_URL is unset or unreachable, every helper returns null so
// Express falls back seamlessly with zero impact on Vercel/Render deployments.

const ML_URL = (process.env.ML_SERVICE_URL || '').trim().replace(/\/$/, '');

async function postMl(endpoint, body, timeoutMs = 2500) {
  if (!ML_URL) return null;
  try {
    const res = await fetch(`${ML_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export function predictPriceMl(payload) {
  return postMl('/predict-price', payload);
}

export function scoreRiskMl(payload) {
  return postMl('/score-risk', payload);
}

export function searchScoresMl(query, candidates) {
  return postMl('/search', { query, candidates });
}
