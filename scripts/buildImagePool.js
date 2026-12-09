import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const PEXELS_API_KEY = process.env.PEXELS_API_KEY;
if (!PEXELS_API_KEY) {
  console.error('Missing PEXELS_API_KEY in root .env');
  process.exit(1);
}

const FORCE_REFRESH = process.argv.includes('--refresh');
const OUTPUT_PATH = path.join(ROOT_DIR, 'data', 'image_pool.json');

// Default Pexels queries per subcategory slug
const SUBCATEGORY_QUERIES = {
  bikes: 'motorcycle scooter india street',
  cars: 'hatchback sedan car parked',
  mobiles: 'smartphone mobile phone hand',
  laptops: 'laptop computer desk workspace',
  'for-rent': 'modern apartment living room interior',
  'for-sale': 'residential house building exterior',
  tutoring: 'student tutor study notebook desk',
  repairs: 'technician repair tools electronics',
  'sofas-beds': 'modern sofa bed bedroom furniture',
  'tables-chairs': 'wooden dining table chair interior',
  'full-time': 'office team meeting laptop workspace',
  'part-time': 'delivery rider cafe barista work',
};

// Popular make/model & topic queries cached per subcategory for closer image matches
const MODEL_QUERIES = {
  bikes: [
    'royal enfield',
    'honda activa scooter',
    'bajaj pulsar motorcycle',
    'yamaha sports bike',
    'bicycle cycle',
  ],
  cars: [
    'maruti swift hatchback',
    'hyundai i20 car',
    'honda city sedan',
    'tata suv car',
  ],
  mobiles: ['iphone smartphone', 'samsung galaxy phone', 'android smartphone'],
  laptops: ['macbook laptop', 'dell hp laptop', 'gaming laptop'],
  'for-rent': ['1bhk apartment bedroom', 'furnished flat living room'],
  'for-sale': ['apartment building exterior', 'independent house'],
  tutoring: ['math tutor notebook', 'guitar music lesson', 'python coding laptop'],
  repairs: ['air conditioner repair', 'plumber wrench repair', 'laptop repair'],
  'sofas-beds': ['wooden double bed', 'fabric sofa living room'],
  'tables-chairs': ['wooden study table', 'office ergonomic chair'],
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchPexelsUrls(query, perPage = 15) {
  const url = new URL('https://api.pexels.com/v1/search');
  url.searchParams.set('query', query);
  url.searchParams.set('per_page', String(perPage));
  url.searchParams.set('orientation', 'landscape');

  const res = await fetch(url, {
    headers: { Authorization: PEXELS_API_KEY },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Pexels API ${res.status} for "${query}": ${body}`);
  }

  const data = await res.json();
  return (data.photos || [])
    .map((p) => p.src?.medium || p.src?.large)
    .filter(Boolean);
}

async function collectGeneratedQueries() {
  const genDir = path.join(ROOT_DIR, 'data', 'generated');
  const extra = {};
  let files = [];
  try {
    files = (await fs.readdir(genDir)).filter((f) => f.endsWith('.json'));
  } catch {
    return extra;
  }

  for (const file of files) {
    const raw = JSON.parse(await fs.readFile(path.join(genDir, file), 'utf8'));
    const list = Array.isArray(raw) ? raw : raw.items || raw.listings || [];
    const fallbackSub = path.basename(file, '.json').toLowerCase();

    for (const item of list) {
      if (!item.imageQuery) continue;
      const sub = (item.subcategorySlug || item.subcategory || fallbackSub).toLowerCase();
      if (!extra[sub]) extra[sub] = new Set();
      if (extra[sub].size < 12) {
        extra[sub].add(item.imageQuery.trim().toLowerCase());
      }
    }
  }
  return extra;
}

async function main() {
  const categories = JSON.parse(
    await fs.readFile(path.join(ROOT_DIR, 'data', 'categories.json'), 'utf8')
  );

  let existing = {};
  if (!FORCE_REFRESH) {
    try {
      existing = JSON.parse(await fs.readFile(OUTPUT_PATH, 'utf8'));
    } catch {
      existing = {};
    }
  }

  const generatedQueries = await collectGeneratedQueries();
  const pool = { ...existing };
  let apiCalls = 0;

  for (const cat of categories) {
    for (const sub of cat.subcategories) {
      const slug = sub.slug;
      const entry = pool[slug] || { _default: [], queries: {} };
      if (!entry.queries) entry.queries = {};

      if (!entry._default?.length) {
        const defaultQuery = SUBCATEGORY_QUERIES[slug] || `${sub.name} ${cat.name}`;
        console.log(`Fetching default pool for "${slug}" (${defaultQuery})...`);
        entry._default = await fetchPexelsUrls(defaultQuery, 20);
        apiCalls += 1;
        await sleep(180);
      }

      const qList = new Set([
        ...(MODEL_QUERIES[slug] || []),
        ...(generatedQueries[slug] ? [...generatedQueries[slug]] : []),
      ]);

      for (const q of qList) {
        if (entry.queries[q]?.length) continue;
        console.log(`Fetching query "${q}" for "${slug}"...`);
        entry.queries[q] = await fetchPexelsUrls(q, 8);
        apiCalls += 1;
        await sleep(180);
      }

      pool[slug] = entry;
    }
  }

  await fs.writeFile(OUTPUT_PATH, JSON.stringify(pool, null, 2));
  console.log(
    `Saved data/image_pool.json (${Object.keys(pool).length} subcategories, ${apiCalls} Pexels API calls).`
  );
}

main().catch((err) => {
  console.error('buildImagePool failed:', err);
  process.exit(1);
});
