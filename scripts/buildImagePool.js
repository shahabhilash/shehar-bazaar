import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const PEXELS_API_KEY = process.env.PEXELS_API_KEY || '';
const FORCE_REFRESH = process.argv.includes('--refresh');
const OUTPUT_PATH = path.join(ROOT_DIR, 'data', 'image_pool.json');

const SUBCATEGORY_QUERIES = {
  bikes: 'motorcycle scooter india',
  cars: 'hatchback sedan car india',
  mobiles: 'smartphone mobile phone',
  laptops: 'laptop computer desk',
  'for-rent': 'apartment living room interior',
  'for-sale': 'residential apartment building',
  tutoring: 'student studying notebook desk',
  repairs: 'electronics technician repair',
  'sofas-beds': 'modern sofa bed living room',
  'tables-chairs': 'wooden dining table chair',
  'full-time': 'office desk laptop workspace',
  'part-time': 'cafe barista counter',
};

const MODEL_QUERIES = {
  bikes: [
    'royal enfield classic 350',
    'royal enfield meteor 350',
    'honda activa',
    'bajaj pulsar ns200',
    'tvs apache rtr',
    'hero splendor plus',
    'yamaha r15',
    'suzuki access 125',
    'ktm duke 200',
    'tvs jupiter',
    'bajaj dominar 400',
    'hero passion pro',
    'honda shine',
    'yamaha fz',
    'ather 450x',
    'ola s1 pro',
    'bajaj platina',
    'tvs ntorq 125',
    'suzuki gixxer',
    'hero xpulse 200',
    'honda dio',
    'jawa 42',
    'bajaj avenger',
    'electric bicycle',
    'hybrid bicycle',
  ],
  cars: ['maruti swift', 'hyundai i20', 'honda city', 'tata nexon'],
  mobiles: ['apple iphone', 'samsung galaxy', 'oneplus smartphone'],
  laptops: ['macbook pro', 'dell xps laptop', 'lenovo thinkpad'],
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWikimediaUrls(query, limit = 6) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrnamespace', '6');
  url.searchParams.set('gsrsearch', `${query} filetype:bitmap`);
  url.searchParams.set('gsrlimit', String(Math.max(limit * 2, 10)));
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|mime');
  url.searchParams.set('iiurlwidth', '640');
  url.searchParams.set('format', 'json');

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'SheharBazaarSeeder/1.0 (https://github.com/shahabhilash/shehar-bazaar)',
      },
    });
    if (res.status === 429) {
      const waitSec = Number(res.headers.get('retry-after')) || (attempt + 1) * 4;
      await sleep(waitSec * 1000);
      continue;
    }
    if (!res.ok) {
      throw new Error(`Wikimedia API ${res.status} for "${query}"`);
    }

    const data = await res.json();
    const pages = Object.values(data.query?.pages || {});
    const urls = [];

    for (const page of pages) {
      const title = String(page.title || '').toLowerCase();
      if (/logo|icon|flag|map|diagram|emblem|badge|svg|accident|crash|damaged/.test(title)) continue;
      const info = page.imageinfo?.[0];
      if (!info) continue;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(info.mime)) continue;
      const imgUrl = info.thumburl || info.url;
      if (imgUrl) urls.push(imgUrl);
      if (urls.length >= limit) break;
    }

    return urls;
  }

  console.warn(`Rate-limited on "${query}", skipping for now.`);
  return [];
}

async function fetchPexelsUrls(query, perPage = 12) {
  const url = new URL('https://api.pexels.com/v1/search');
  url.searchParams.set('query', query);
  url.searchParams.set('per_page', String(perPage));
  url.searchParams.set('orientation', 'landscape');

  const res = await fetch(url, {
    headers: { Authorization: PEXELS_API_KEY },
  });
  if (!res.ok) {
    throw new Error(`Pexels API ${res.status} for "${query}"`);
  }
  const data = await res.json();
  return (data.photos || []).map((p) => p.src?.medium || p.src?.large).filter(Boolean);
}

async function fetchImagesForQuery(query, preferWikimedia = false) {
  if (preferWikimedia || !PEXELS_API_KEY) {
    const wikiUrls = await fetchWikimediaUrls(query, 5);
    if (wikiUrls.length > 0) return wikiUrls;
  }
  if (PEXELS_API_KEY) {
    return fetchPexelsUrls(query, 10);
  }
  return [];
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
      if (extra[sub].size < 15) {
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

  console.log(
    PEXELS_API_KEY
      ? 'Using Wikimedia Commons for exact models + Pexels for general queries.'
      : 'No PEXELS_API_KEY set; using Wikimedia Commons (free, no key required).'
  );

  for (const cat of categories) {
    for (const sub of cat.subcategories) {
      const slug = sub.slug;
      const entry = pool[slug] || { _default: [], queries: {} };
      if (!entry.queries) entry.queries = {};

      if (!entry._default?.length) {
        const defaultQuery = SUBCATEGORY_QUERIES[slug] || `${sub.name} ${cat.name}`;
        console.log(`Fetching default pool for "${slug}" (${defaultQuery})...`);
        entry._default = await fetchImagesForQuery(defaultQuery, false);
        apiCalls += 1;
        pool[slug] = entry;
        await fs.writeFile(OUTPUT_PATH, JSON.stringify(pool, null, 2));
        await sleep(PEXELS_API_KEY ? 180 : 900);
      }

      const isVehicleOrTech = ['bikes', 'cars', 'mobiles', 'laptops'].includes(slug);
      const qList = new Set([
        ...(MODEL_QUERIES[slug] || []),
        ...(generatedQueries[slug] ? [...generatedQueries[slug]] : []),
      ]);

      for (const q of qList) {
        if (entry.queries[q]?.length) continue;
        console.log(`Fetching "${q}" for "${slug}"...`);
        const urls = await fetchImagesForQuery(q, isVehicleOrTech);
        if (urls.length) {
          entry.queries[q] = urls;
          pool[slug] = entry;
          await fs.writeFile(OUTPUT_PATH, JSON.stringify(pool, null, 2));
        }
        apiCalls += 1;
        await sleep(PEXELS_API_KEY && !isVehicleOrTech ? 180 : 900);
      }

      pool[slug] = entry;
    }
  }

  await fs.writeFile(OUTPUT_PATH, JSON.stringify(pool, null, 2));
  console.log(
    `Saved data/image_pool.json (${Object.keys(pool).length} subcategories, ${apiCalls} requests).`
  );
}

main().catch((err) => {
  console.error('buildImagePool failed:', err);
  process.exit(1);
});
