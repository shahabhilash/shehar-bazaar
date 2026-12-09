import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DEMO_USER_PASSWORD = process.env.DEMO_USER_PASSWORD;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !DEMO_USER_PASSWORD) {
  console.error(
    'Missing required env vars in root .env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DEMO_USER_PASSWORD'
  );
  process.exit(1);
}

// Service-role client is ONLY used in this seed script, never in the server/client app.
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const DEMO_EMAILS = [
  'seller1@demo.com',
  'seller2@demo.com',
  'seller3@demo.com',
  'seller4@demo.com',
  'seller5@demo.com',
];

// Each entry guarantees >= 3 listings for that city + category combo.
const CITIES_TO_DEMO = [
  { city: 'indore', category: 'vehicles' },
  { city: 'indore', category: 'electronics' },
  { city: 'indore', category: 'furniture' },
  { city: 'bhopal', category: 'vehicles' },
  { city: 'bhopal', category: 'electronics' },
  { city: 'mumbai', category: 'vehicles' },
  { city: 'bengaluru', category: 'electronics' },
];

const BATCH_SIZE = 50;

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function makeUniqueSlug(title, usedSlugs) {
  const base = slugify(title) || 'listing';
  let slug;
  do {
    const rand = Math.random().toString(36).slice(2, 6).padEnd(4, '0');
    slug = `${base}-${rand}`;
  } while (usedSlugs.has(slug));
  usedSlugs.add(slug);
  return slug;
}

function randomRecentIso(days = 30) {
  const offsetMs = Math.floor(Math.random() * days * 24 * 60 * 60 * 1000);
  return new Date(Date.now() - offsetMs).toISOString();
}

async function readJson(filePath) {
  const raw = await fs.readFile(filePath, 'utf8');
  return JSON.parse(raw);
}

async function seedLocations() {
  const locData = await readJson(path.join(ROOT_DIR, 'data', 'locations.json'));

  const { data: country, error: countryErr } = await supabase
    .from('countries')
    .upsert({ name: locData.name, slug: locData.slug }, { onConflict: 'slug' })
    .select('id, name, slug')
    .single();
  if (countryErr) throw countryErr;

  const citiesList = [];
  let stateCount = 0;
  let areaCount = 0;

  for (const stateInput of locData.states) {
    const { data: state, error: stateErr } = await supabase
      .from('states')
      .upsert(
        { country_id: country.id, name: stateInput.name, slug: stateInput.slug },
        { onConflict: 'slug' }
      )
      .select('id, name, slug')
      .single();
    if (stateErr) throw stateErr;
    stateCount += 1;

    for (const cityInput of stateInput.cities) {
      const { data: city, error: cityErr } = await supabase
        .from('cities')
        .upsert(
          { state_id: state.id, name: cityInput.name, slug: cityInput.slug },
          { onConflict: 'slug' }
        )
        .select('id, name, slug')
        .single();
      if (cityErr) throw cityErr;

      const areaRows = cityInput.areas.map((a) => ({
        city_id: city.id,
        name: a.name,
        slug: a.slug,
      }));

      const { data: areas, error: areaErr } = await supabase
        .from('areas')
        .upsert(areaRows, { onConflict: 'city_id,slug' })
        .select('id, name, slug');
      if (areaErr) throw areaErr;
      areaCount += areas.length;

      citiesList.push({
        id: city.id,
        name: city.name,
        slug: city.slug,
        stateId: state.id,
        countryId: country.id,
        areas,
      });
    }
  }

  console.log(
    `Locations upserted: 1 country, ${stateCount} states, ${citiesList.length} cities, ${areaCount} areas`
  );
  return citiesList;
}

async function seedCategories() {
  const catData = await readJson(path.join(ROOT_DIR, 'data', 'categories.json'));
  const categoryBySlug = new Map();
  const subcategoryBySlug = new Map();

  for (const catInput of catData) {
    const { data: cat, error: catErr } = await supabase
      .from('categories')
      .upsert(
        { parent_id: null, name: catInput.name, slug: catInput.slug },
        { onConflict: 'slug' }
      )
      .select('id, name, slug')
      .single();
    if (catErr) throw catErr;
    categoryBySlug.set(cat.slug, cat);

    const subRows = catInput.subcategories.map((sub) => ({
      parent_id: cat.id,
      name: sub.name,
      slug: sub.slug,
    }));

    const { data: subs, error: subErr } = await supabase
      .from('categories')
      .upsert(subRows, { onConflict: 'slug' })
      .select('id, parent_id, name, slug');
    if (subErr) throw subErr;

    for (const sub of subs) {
      subcategoryBySlug.set(sub.slug, {
        ...sub,
        parentSlug: cat.slug,
      });
    }
  }

  console.log(
    `Categories upserted: ${categoryBySlug.size} categories, ${subcategoryBySlug.size} subcategories`
  );
  return { categoryBySlug, subcategoryBySlug };
}

async function ensureDemoUsers() {
  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listErr) throw listErr;

  const existingByEmail = new Map(
    (listData?.users || []).map((u) => [u.email?.toLowerCase(), u.id])
  );

  const userIds = [];
  let createdCount = 0;

  for (const email of DEMO_EMAILS) {
    const existingId = existingByEmail.get(email.toLowerCase());
    if (existingId) {
      userIds.push(existingId);
      continue;
    }

    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password: DEMO_USER_PASSWORD,
      email_confirm: true,
    });
    if (error) throw error;
    userIds.push(data.user.id);
    createdCount += 1;
  }

  console.log(
    `Demo users ready: ${userIds.length} total (${createdCount} created, ${userIds.length - createdCount} existing)`
  );
  return userIds;
}

function resolveSubcategoryFromHint(hint, subcategoryBySlug) {
  if (!hint) return null;
  const normalized = slugify(hint);
  if (subcategoryBySlug.has(normalized)) {
    return subcategoryBySlug.get(normalized);
  }
  for (const [slug, sub] of subcategoryBySlug.entries()) {
    if (normalized.includes(slug)) return sub;
  }
  return null;
}

async function loadGeneratedListings(subcategoryBySlug) {
  const genDir = path.join(ROOT_DIR, 'data', 'generated');
  let files = [];
  try {
    files = (await fs.readdir(genDir)).filter((f) => f.endsWith('.json'));
  } catch (err) {
    if (err.code === 'ENOENT') {
      console.log('No data/generated/ folder found, skipping generated listings.');
      return [];
    }
    throw err;
  }

  const items = [];
  let imageSeed = 1000;

  for (const file of files) {
    const parsed = await readJson(path.join(genDir, file));
    const list = Array.isArray(parsed) ? parsed : parsed.items || parsed.listings || [];
    const fileSubHint = path.basename(file, '.json');

    for (const entry of list) {
      const sub =
        resolveSubcategoryFromHint(entry.subcategorySlug || entry.subcategory, subcategoryBySlug) ||
        resolveSubcategoryFromHint(parsed.subcategorySlug || parsed.subcategory, subcategoryBySlug) ||
        resolveSubcategoryFromHint(fileSubHint, subcategoryBySlug);

      if (!sub) {
        console.warn(`Skipping generated item "${entry.title}" in ${file}: unknown subcategory`);
        continue;
      }

      imageSeed += 1;
      items.push({
        type: entry.type === 'service' ? 'service' : 'product',
        title: entry.title,
        description: entry.description,
        price: Number(entry.price),
        areaHint: entry.areaHint || null,
        categoryId: sub.parent_id,
        categorySlug: sub.parentSlug,
        subcategoryId: sub.id,
        images: [`https://picsum.photos/seed/${imageSeed}/400/300`],
      });
    }
  }

  console.log(`Loaded ${items.length} generated listings from ${files.length} file(s)`);
  return items;
}

function mapDummyJsonSubcategory(item, subcategoryBySlug) {
  const cat = String(item.category || '').toLowerCase();
  if (cat === 'smartphones') return subcategoryBySlug.get('mobiles');
  if (cat === 'laptops') return subcategoryBySlug.get('laptops');
  if (cat === 'furniture') {
    const text = `${item.title || ''} ${item.description || ''}`;
    if (/sofa|bed|couch|mattress/i.test(text)) {
      return subcategoryBySlug.get('sofas-beds');
    }
    if (/table|chair|desk|stool|bench/i.test(text)) {
      return subcategoryBySlug.get('tables-chairs');
    }
    return Math.random() < 0.5
      ? subcategoryBySlug.get('sofas-beds')
      : subcategoryBySlug.get('tables-chairs');
  }
  return null;
}

async function loadDummyJsonListings(subcategoryBySlug) {
  const rawPath = path.join(ROOT_DIR, 'data', 'products_raw', 'dummyjson.json');
  let raw;
  try {
    raw = await readJson(rawPath);
  } catch (err) {
    if (err.code === 'ENOENT') {
      console.log('No data/products_raw/dummyjson.json found, skipping DummyJSON import.');
      return [];
    }
    throw err;
  }

  const products = Array.isArray(raw) ? raw : raw.products || [];
  const items = [];

  for (const prod of products) {
    const sub = mapDummyJsonSubcategory(prod, subcategoryBySlug);
    if (!sub) continue;

    const factor = 0.4 + Math.random() * 0.3;
    const price = Math.round(Number(prod.price || 0) * 85 * factor);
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
      title: prod.title,
      description,
      price,
      areaHint: null,
      categoryId: sub.parent_id,
      categorySlug: sub.parentSlug,
      subcategoryId: sub.id,
      images,
    });
  }

  console.log(`Loaded ${items.length} mapped listings from dummyjson.json`);
  return items;
}

function pickAreaForCity(city, areaHint) {
  if (areaHint) {
    const target = slugify(areaHint);
    const matched = city.areas.find(
      (a) => a.slug === target || a.name.toLowerCase() === areaHint.toLowerCase()
    );
    if (matched) return matched;
  }
  return pickRandom(city.areas);
}

function assignCitiesAndBuildRows(rawItems, citiesList, userIds) {
  const cityBySlug = new Map(citiesList.map((c) => [c.slug, c]));
  const assignedCity = new Array(rawItems.length).fill(null);
  const comboCounts = new Map();

  // First pass: satisfy CITIES_TO_DEMO combos (>= 3 listings each)
  for (const combo of CITIES_TO_DEMO) {
    const citySlug = typeof combo === 'string' ? combo : combo.city;
    const targetCity = cityBySlug.get(citySlug);
    if (!targetCity) {
      console.warn(`CITIES_TO_DEMO references unknown city slug "${citySlug}"`);
      continue;
    }

    const categorySlugs =
      typeof combo === 'string'
        ? [...new Set(rawItems.map((i) => i.categorySlug))]
        : [combo.category];

    for (const catSlug of categorySlugs) {
      const key = `${citySlug}:${catSlug}`;
      let count = comboCounts.get(key) || 0;

      for (let i = 0; i < rawItems.length && count < 3; i += 1) {
        if (assignedCity[i] !== null || rawItems[i].categorySlug !== catSlug) continue;
        assignedCity[i] = targetCity;
        count += 1;
      }

      comboCounts.set(key, count);
      if (count < 3) {
        console.warn(`Only ${count} listing(s) available for demo combo ${key} (wanted 3)`);
      }
    }
  }

  // Remaining listings get a random city
  for (let i = 0; i < rawItems.length; i += 1) {
    if (!assignedCity[i]) {
      assignedCity[i] = pickRandom(citiesList);
    }
  }

  const usedSlugs = new Set();

  return rawItems.map((item, idx) => {
    const city = assignedCity[idx];
    const area = pickAreaForCity(city, item.areaHint);
    return {
      user_id: pickRandom(userIds),
      type: item.type,
      title: item.title,
      slug: makeUniqueSlug(item.title, usedSlugs),
      description: item.description,
      category_id: item.categoryId,
      subcategory_id: item.subcategoryId,
      country_id: city.countryId,
      state_id: city.stateId,
      city_id: city.id,
      area_id: area.id,
      price: item.price,
      images: item.images,
      status: 'active',
      created_at: randomRecentIso(30),
    };
  });
}

async function main() {
  const citiesList = await seedLocations();
  const { subcategoryBySlug } = await seedCategories();
  const userIds = await ensureDemoUsers();

  const generated = await loadGeneratedListings(subcategoryBySlug);
  const dummy = await loadDummyJsonListings(subcategoryBySlug);
  const allItems = [...generated, ...dummy];

  if (allItems.length === 0) {
    console.log('No listing source files found; nothing to insert into listings.');
    return;
  }

  const rows = assignCitiesAndBuildRows(allItems, citiesList, userIds);
  let inserted = 0;

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    const { error } = await supabase.from('listings').insert(batch);
    if (error) throw error;
    inserted += batch.length;
    console.log(`Inserted batch ${Math.floor(i / BATCH_SIZE) + 1}: ${inserted}/${rows.length}`);
  }

  console.log(`Done! Total listings inserted: ${inserted}`);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
