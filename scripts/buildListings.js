import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const OUTPUT_PATH = path.join(ROOT_DIR, 'data', 'listings_ready.json');
const MAX_ROWS_PER_KAGGLE_FILE = 80;

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function hashTitle(title) {
  return crypto.createHash('sha256').update(String(title)).digest().readUInt32BE(0);
}

function addPriceNoise(price) {
  const factor = 0.9 + Math.random() * 0.2; // ±10%
  return Math.max(1, Math.round(price * factor));
}

// Spread over the last 45 days with weighted bias toward recent days.
function randomBiasedRecentIso(maxDays = 45) {
  const daysAgo = Math.pow(Math.random(), 2.2) * maxDays;
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some(Boolean)) rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
}

function pickField(row, candidates) {
  const keys = Object.keys(row);
  for (const name of candidates) {
    const found = keys.find((k) => k.toLowerCase() === name.toLowerCase());
    if (found && row[found] !== '') return row[found];
  }
  return '';
}

function parseInrPrice(raw) {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str) return null;

  const lakhMatch = str.match(/([\d.]+)\s*(lakh|lac|l)\b/i);
  if (lakhMatch) {
    const val = Number(lakhMatch[1]) * 100000;
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  const croreMatch = str.match(/([\d.]+)\s*(crore|cr)\b/i);
  if (croreMatch) {
    const val = Number(croreMatch[1]) * 10000000;
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  const cleaned = str.replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function formatOwner(raw) {
  if (!raw) return '1st owner';
  const s = String(raw).toLowerCase().trim();
  if (s === '1' || s.includes('first') || s.includes('1st')) return '1st owner';
  if (s === '2' || s.includes('second') || s.includes('2nd')) return '2nd owner';
  if (s === '3' || s.includes('third') || s.includes('3rd')) return '3rd owner';
  if (s.includes('fourth') || s.includes('4')) return '4th+ owner';
  return raw;
}

function formatKm(raw) {
  const num = parseInrPrice(raw);
  if (!num) return '';
  return `${Math.round(num).toLocaleString('en-IN')} km`;
}

function detectKaggleKind(filename, sampleRow) {
  const lower = filename.toLowerCase();
  if (lower.includes('car')) return 'cars';
  if (lower.includes('bike') || lower.includes('motor')) return 'bikes';
  if (lower.includes('rent') || lower.includes('house')) return 'for-rent';
  if (lower.includes('sale') || lower.includes('property')) return 'for-sale';
  if (lower.includes('mobile') || lower.includes('phone')) return 'mobiles';
  if (lower.includes('laptop')) return 'laptops';

  const keys = Object.keys(sampleRow || {}).map((k) => k.toLowerCase());
  if (keys.some((k) => k.includes('bhk') || k === 'rent')) return 'for-rent';
  if (keys.some((k) => k.includes('bike'))) return 'bikes';
  if (keys.some((k) => k.includes('transmission') || k.includes('fuel'))) return 'cars';
  if (keys.some((k) => k.includes('typename') || k.includes('inches'))) return 'laptops';
  if (keys.some((k) => k.includes('battery') || k.includes('ram'))) return 'mobiles';
  return null;
}

function mapKaggleRow(kind, row) {
  if (kind === 'cars') {
    const rawPrice = pickField(row, ['selling_price', 'price', 'car_price', 'resale_price']);
    const basePrice = parseInrPrice(rawPrice);
    if (!basePrice) return null;

    const makeModel =
      pickField(row, ['name', 'car_name', 'full_name']) ||
      [pickField(row, ['brand', 'make', 'company']), pickField(row, ['model'])]
        .filter(Boolean)
        .join(' ');
    if (!makeModel) return null;

    const year = pickField(row, ['year', 'yr_mfr', 'manufacture_year']);
    const km = formatKm(pickField(row, ['km_driven', 'kms_driven', 'mileage_km', 'distance']));
    const owner = formatOwner(pickField(row, ['owner', 'ownership', 'owner_type']));
    const fuel = pickField(row, ['fuel', 'fuel_type']);
    const trans = pickField(row, ['transmission', 'gearbox']);
    const cityHint = pickField(row, ['city', 'location']);

    const titleParts = [`${makeModel}${year ? ` ${year}` : ''}`, km, owner].filter(Boolean);
    const title = titleParts.join(', ');
    const specText = [fuel, trans].filter(Boolean).join(', ');
    const description = `Well-maintained ${year ? `${year} ` : ''}${makeModel}${
      specText ? ` (${specText})` : ''
    }${km ? ` with ${km} driven` : ''}, ${owner}. Clean RC documents and smooth running condition, available for inspection.`;

    return {
      type: 'product',
      subcategorySlug: 'cars',
      title,
      description,
      price: addPriceNoise(basePrice),
      cityHint,
      areaHint: null,
      imageQuery: makeModel.split(/\s+/).slice(0, 2).join(' ').toLowerCase(),
      source: 'kaggle',
    };
  }

  if (kind === 'bikes') {
    const rawPrice = pickField(row, ['price', 'selling_price']);
    const basePrice = parseInrPrice(rawPrice);
    if (!basePrice) return null;

    const makeModel =
      pickField(row, ['bike_name', 'name', 'model_name']) ||
      [pickField(row, ['brand', 'make']), pickField(row, ['model'])].filter(Boolean).join(' ');
    if (!makeModel) return null;

    let year = pickField(row, ['year', 'model_year']);
    if (!year) {
      const age = Number(pickField(row, ['age']));
      if (Number.isFinite(age) && age >= 0 && age < 40) {
        year = String(new Date().getFullYear() - Math.round(age));
      }
    }
    const km = formatKm(pickField(row, ['kms_driven', 'km_driven', 'kilometers']));
    const owner = formatOwner(pickField(row, ['owner', 'ownership']));
    const power = pickField(row, ['power', 'cc']);
    const cityHint = pickField(row, ['city', 'location']);

    const title = [`${makeModel}${year ? ` ${year}` : ''}`, km, owner].filter(Boolean).join(', ');
    const description = `${year ? `${year} model ` : ''}${makeModel}${
      power ? ` (${power})` : ''
    }${km ? `, driven ${km}` : ''}, ${owner}. Timely serviced with clear papers and ready for immediate transfer.`;

    return {
      type: 'product',
      subcategorySlug: 'bikes',
      title,
      description,
      price: addPriceNoise(basePrice),
      cityHint,
      areaHint: null,
      imageQuery: makeModel.split(/\s+/).slice(0, 2).join(' ').toLowerCase(),
      source: 'kaggle',
    };
  }

  if (kind === 'for-rent') {
    const rawPrice = pickField(row, ['rent', 'price', 'monthly_rent']);
    const basePrice = parseInrPrice(rawPrice);
    if (!basePrice) return null;

    const bhk = pickField(row, ['bhk', 'bedrooms']);
    const size = pickField(row, ['size', 'area_sqft', 'sqft']);
    const furnishing = pickField(row, ['furnishing status', 'furnishing', 'furnished']);
    const floor = pickField(row, ['floor']);
    const areaHint = pickField(row, ['area locality', 'locality', 'area']);
    const cityHint = pickField(row, ['city']);
    const tenant = pickField(row, ['tenant preferred', 'tenants']);
    const bath = pickField(row, ['bathroom', 'bathrooms']);

    const bhkLabel = bhk ? `${bhk} BHK` : 'Residential';
    const title = `${bhkLabel} Flat for Rent${areaHint ? ` in ${areaHint}` : ''}${
      furnishing ? ` (${furnishing})` : ''
    }`;
    const description = `Spacious ${bhkLabel} apartment available for rent${
      areaHint ? ` in ${areaHint}` : ''
    }${size ? `, ${size} sq.ft` : ''}${floor ? `, floor ${floor}` : ''}${
      bath ? `, ${bath} bathroom(s)` : ''
    }. ${furnishing ? `${furnishing} property` : 'Well-ventilated home'}${
      tenant ? `, preferred for ${tenant}` : ''
    }.`;

    return {
      type: 'product',
      subcategorySlug: 'for-rent',
      title,
      description,
      price: addPriceNoise(basePrice),
      cityHint,
      areaHint,
      imageQuery: furnishing.toLowerCase().includes('furnished')
        ? 'furnished flat living room'
        : null,
      source: 'kaggle',
    };
  }

  if (kind === 'mobiles') {
    const rawPrice = pickField(row, ['selling_price', 'price', 'discounted_price', 'price_inr']);
    const basePrice = parseInrPrice(rawPrice);
    if (!basePrice) return null;

    const brand = pickField(row, ['brand', 'company', 'make']);
    const model = pickField(row, ['model', 'name', 'phone_name', 'title']);
    const fullModel = [brand, model].filter(Boolean).join(' ').trim();
    if (!fullModel) return null;

    const ram = pickField(row, ['ram', 'ram_gb']);
    const storage = pickField(row, ['storage', 'rom', 'internal_memory']);
    const specList = [ram ? `${ram} RAM` : '', storage ? `${storage} Storage` : ''].filter(Boolean);
    const title = `${fullModel}${specList.length ? ` (${specList.join(', ')})` : ''}`;
    const description = `Gently used ${fullModel}${
      specList.length ? ` with ${specList.join(' and ')}` : ''
    }. Working smoothly with zero display issues, battery holds charge well.`;

    return {
      type: 'product',
      subcategorySlug: 'mobiles',
      title,
      description,
      price: addPriceNoise(basePrice),
      cityHint: pickField(row, ['city']),
      areaHint: null,
      imageQuery: brand.toLowerCase(),
      source: 'kaggle',
    };
  }

  if (kind === 'laptops') {
    let basePrice = parseInrPrice(pickField(row, ['price_inr', 'price', 'selling_price']));
    if (!basePrice) {
      const eur = parseInrPrice(pickField(row, ['price_euros']));
      if (eur) basePrice = Math.round(eur * 95 * 0.55);
    }
    if (!basePrice) return null;

    const brand = pickField(row, ['company', 'brand', 'make']);
    const model = pickField(row, ['typename', 'model', 'name', 'product']);
    const cpu = pickField(row, ['cpu', 'processor']);
    const ram = pickField(row, ['ram']);
    const storage = pickField(row, ['memory', 'storage', 'ssd']);
    const screen = pickField(row, ['inches', 'screen_size']);
    const fullName = [brand, model].filter(Boolean).join(' ').trim();
    if (!fullName) return null;

    const specs = [cpu, ram, storage].filter(Boolean).slice(0, 3);
    const title = `${fullName}${specs.length ? ` (${specs.join(', ')})` : ''}`;
    const description = `Used ${fullName}${screen ? ` ${screen}-inch` : ''} laptop${
      specs.length ? ` powered by ${specs.join(', ')}` : ''
    }. Good battery backup and keyboard condition, ideal for coding and daily work.`;

    return {
      type: 'product',
      subcategorySlug: 'laptops',
      title,
      description,
      price: addPriceNoise(basePrice),
      cityHint: pickField(row, ['city']),
      areaHint: null,
      imageQuery: brand.toLowerCase(),
      source: 'kaggle',
    };
  }

  return null;
}

function sampleArray(arr, maxCount) {
  if (arr.length <= maxCount) return arr;
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, maxCount);
}

async function loadKaggleListings() {
  const kaggleDir = path.join(ROOT_DIR, 'data', 'kaggle');
  let files = [];
  try {
    files = (await fs.readdir(kaggleDir)).filter((f) => f.toLowerCase().endsWith('.csv'));
  } catch (err) {
    if (err.code === 'ENOENT') {
      console.log('No data/kaggle/ directory found, skipping Kaggle CSVs.');
      return [];
    }
    throw err;
  }

  const all = [];
  for (const file of files) {
    const rawText = await fs.readFile(path.join(kaggleDir, file), 'utf8');
    const rows = parseCsv(rawText);
    const kind = detectKaggleKind(file, rows[0]);
    if (!kind) {
      console.warn(`Could not map Kaggle CSV "${file}" to a subcategory, skipping.`);
      continue;
    }

    let skippedMissingPrice = 0;
    const mapped = [];
    for (const row of rows) {
      const item = mapKaggleRow(kind, row);
      if (!item) {
        skippedMissingPrice += 1;
        continue;
      }
      mapped.push(item);
    }

    const chosen = sampleArray(mapped, MAX_ROWS_PER_KAGGLE_FILE);
    console.log(
      `Kaggle ${file} -> ${kind}: ${chosen.length} kept (${mapped.length} valid, ${skippedMissingPrice} skipped)`
    );
    all.push(...chosen);
  }

  return all;
}

function mapDummyJsonSubcategory(item) {
  const cat = String(item.category || '').toLowerCase();
  if (cat === 'smartphones' || cat === 'tablets') return 'mobiles';
  if (cat === 'laptops') return 'laptops';
  if (cat === 'motorcycle') return 'bikes';
  if (cat === 'vehicle') return 'cars';
  if (cat === 'furniture') {
    const text = `${item.title || ''} ${item.description || ''}`;
    if (/sofa|bed|couch|mattress/i.test(text)) return 'sofas-beds';
    if (/table|chair|desk|stool|bench/i.test(text)) return 'tables-chairs';
    return Math.random() < 0.5 ? 'sofas-beds' : 'tables-chairs';
  }
  return null;
}

async function loadDummyJsonListings() {
  const rawPath = path.join(ROOT_DIR, 'data', 'products_raw', 'dummyjson.json');
  let raw;
  try {
    raw = JSON.parse(await fs.readFile(rawPath, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') {
      console.log('No data/products_raw/dummyjson.json found, skipping.');
      return [];
    }
    throw err;
  }

  const products = Array.isArray(raw) ? raw : raw.products || [];
  const items = [];

  for (const prod of products) {
    const subcategorySlug = mapDummyJsonSubcategory(prod);
    if (!subcategorySlug) continue;

    const baseUsd = Number(prod.price);
    if (!Number.isFinite(baseUsd) || baseUsd <= 0) continue;

    const price = addPriceNoise(Math.round(baseUsd * 85 * (0.4 + Math.random() * 0.3)));
    const years = Math.floor(Math.random() * 4) + 1;
    const baseDesc = String(prod.description || '').trim();
    const description = `${baseDesc}${baseDesc.endsWith('.') ? '' : '.'} Used for about ${years} year(s), good condition.`;
    const images =
      Array.isArray(prod.images) && prod.images.length > 0
        ? prod.images
        : prod.thumbnail
          ? [prod.thumbnail]
          : [];

    items.push({
      type: 'product',
      subcategorySlug,
      title: prod.title,
      description,
      price,
      cityHint: null,
      areaHint: null,
      images,
      source: 'dummyjson',
    });
  }

  console.log(`DummyJSON: ${items.length} mapped listings`);
  return items;
}

async function loadGeneratedListings(validSubSlugs) {
  const genDir = path.join(ROOT_DIR, 'data', 'generated');
  let files = [];
  try {
    files = (await fs.readdir(genDir)).filter((f) => f.endsWith('.json'));
  } catch (err) {
    if (err.code === 'ENOENT') {
      console.log('No data/generated/ directory found, skipping.');
      return [];
    }
    throw err;
  }

  const items = [];
  for (const file of files) {
    const parsed = JSON.parse(await fs.readFile(path.join(genDir, file), 'utf8'));
    const list = Array.isArray(parsed) ? parsed : parsed.items || parsed.listings || [];
    const fileHint = slugify(path.basename(file, '.json'));

    for (const entry of list) {
      const price = Number(entry.price);
      if (!Number.isFinite(price) || price <= 0) continue;

      const rawSub = slugify(
        entry.subcategorySlug || entry.subcategory || parsed.subcategorySlug || fileHint
      );
      const subcategorySlug = validSubSlugs.has(rawSub)
        ? rawSub
        : [...validSubSlugs].find((s) => rawSub.includes(s));

      if (!subcategorySlug) {
        console.warn(`Skipping "${entry.title}" in ${file}: unknown subcategory`);
        continue;
      }

      const defaultType =
        subcategorySlug === 'tutoring' ||
        subcategorySlug === 'repairs' ||
        subcategorySlug === 'full-time' ||
        subcategorySlug === 'part-time'
          ? 'service'
          : 'product';

      items.push({
        type: entry.type === 'service' || entry.type === 'product' ? entry.type : defaultType,
        subcategorySlug,
        title: entry.title,
        description: entry.description,
        price: addPriceNoise(price),
        cityHint: entry.cityHint || null,
        areaHint: entry.areaHint || null,
        imageQuery: entry.imageQuery || null,
        source: 'generated',
      });
    }
  }

  console.log(`Generated JSON: ${items.length} listings from ${files.length} file(s)`);
  return items;
}

function pickImagesFromPool(item, imagePool) {
  const subPool = imagePool[item.subcategorySlug];
  if (!subPool) return [];

  const defaultList = Array.isArray(subPool) ? subPool : subPool._default || [];
  const queryMap = !Array.isArray(subPool) && subPool.queries ? subPool.queries : {};

  let preferred = [];
  const titleLower = String(item.title || '').toLowerCase();
  const hintLower = String(item.imageQuery || '').toLowerCase();

  if (hintLower && queryMap[hintLower]?.length) {
    preferred = queryMap[hintLower];
  } else {
    // Prefer the longest matching cached make/model query (e.g. "royal enfield classic 350")
    const matches = Object.entries(queryMap)
      .filter(
        ([qKey, urls]) =>
          urls?.length && (titleLower.includes(qKey) || (hintLower && hintLower.includes(qKey)))
      )
      .sort((a, b) => b[0].length - a[0].length);
    if (matches.length > 0) {
      preferred = matches[0][1];
    }
  }

  const candidates = preferred.length > 0 ? preferred : defaultList;
  if (!candidates.length) return [];

  const h = hashTitle(item.title);
  const count = Math.min(1 + (h % 3), candidates.length);
  const start = (h >>> 3) % candidates.length;
  const chosen = [];
  for (let i = 0; i < count; i += 1) {
    chosen.push(candidates[(start + i) % candidates.length]);
  }
  return chosen;
}

function pickCityForItem(item, cities) {
  if (item.cityHint) {
    const hint = slugify(item.cityHint);
    const matched = cities.find((c) => c.slug === hint || c.name.toLowerCase() === item.cityHint.toLowerCase());
    if (matched) return matched;
  }
  if (item.areaHint) {
    const areaSlug = slugify(item.areaHint);
    const matched = cities.find((c) =>
      c.areas.some((a) => a.slug === areaSlug || a.name.toLowerCase() === item.areaHint.toLowerCase())
    );
    if (matched) return matched;
  }
  return cities[Math.floor(Math.random() * cities.length)];
}

function pickAreaForCity(city, areaHint) {
  if (areaHint) {
    const target = slugify(areaHint);
    const matched = city.areas.find(
      (a) => a.slug === target || a.name.toLowerCase() === areaHint.toLowerCase()
    );
    if (matched) return matched;
  }
  return city.areas[Math.floor(Math.random() * city.areas.length)];
}

async function main() {
  const categories = JSON.parse(
    await fs.readFile(path.join(ROOT_DIR, 'data', 'categories.json'), 'utf8')
  );
  const locations = JSON.parse(
    await fs.readFile(path.join(ROOT_DIR, 'data', 'locations.json'), 'utf8')
  );

  const validSubSlugs = new Set(
    categories.flatMap((c) => c.subcategories.map((s) => s.slug))
  );
  const allCities = locations.states.flatMap((st) => st.cities);

  let imagePool = {};
  try {
    imagePool = JSON.parse(await fs.readFile(OUTPUT_PATH.replace('listings_ready.json', 'image_pool.json'), 'utf8'));
  } catch {
    console.warn('Warning: data/image_pool.json not found. Run scripts/buildImagePool.js for Pexels images.');
  }

  const [kaggleItems, dummyItems, generatedItems] = await Promise.all([
    loadKaggleListings(),
    loadDummyJsonListings(),
    loadGeneratedListings(validSubSlugs),
  ]);

  const combined = [...kaggleItems, ...dummyItems, ...generatedItems];
  const ready = combined.map((item) => {
    const city = pickCityForItem(item, allCities);
    const area = pickAreaForCity(city, item.areaHint);
    const images =
      item.source === 'dummyjson' ? item.images : pickImagesFromPool(item, imagePool);

    return {
      type: item.type,
      subcategorySlug: item.subcategorySlug,
      title: item.title,
      description: item.description,
      price: item.price,
      citySlug: city.slug,
      areaSlug: area.slug,
      areaHint: item.areaHint || null,
      images,
      created_at: randomBiasedRecentIso(45),
      source: item.source,
    };
  });

  await fs.writeFile(OUTPUT_PATH, JSON.stringify(ready, null, 2));
  console.log(`Built ${ready.length} listings -> data/listings_ready.json`);
}

main().catch((err) => {
  console.error('buildListings failed:', err);
  process.exit(1);
});
