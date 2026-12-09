import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { embedText, toPgVector } from '../server/src/lib/embeddings.js';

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

// Demo-city quotas: minimum total listings per city and minimum per subcategory in that city.
const DEMO_CITIES = {
  indore: { minTotal: 30, minPerSubcategory: 3 },
  bhopal: { minTotal: 12, minPerSubcategory: 2 },
  mumbai: { minTotal: 10, minPerSubcategory: 2 },
  bengaluru: { minTotal: 10, minPerSubcategory: 2 },
};

const BATCH_SIZE = 50;

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function slugify(text) {
  return String(text || '')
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
  const validSlugs = new Set(
    catData.flatMap((c) => [c.slug, ...c.subcategories.map((s) => s.slug)])
  );

  // Remove obsolete categories (and cascading subcategories) not present in categories.json
  const { data: existingCats, error: existingErr } = await supabase
    .from('categories')
    .select('id, slug');
  if (existingErr) throw existingErr;
  const obsoleteIds = (existingCats || [])
    .filter((c) => !validSlugs.has(c.slug))
    .map((c) => c.id);
  if (obsoleteIds.length > 0) {
    const { error: delCatErr } = await supabase
      .from('categories')
      .delete()
      .in('id', obsoleteIds);
    if (delCatErr) throw delCatErr;
  }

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
    `Categories upserted: ${catData.length} categories, ${subcategoryBySlug.size} subcategories`
  );
  return subcategoryBySlug;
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

function pickAreaForCity(city, areaSlug, areaHint) {
  if (areaSlug) {
    const bySlug = city.areas.find((a) => a.slug === areaSlug);
    if (bySlug) return bySlug;
  }
  if (areaHint) {
    const target = slugify(areaHint);
    const byHint = city.areas.find(
      (a) => a.slug === target || a.name.toLowerCase() === areaHint.toLowerCase()
    );
    if (byHint) return byHint;
  }
  return pickRandom(city.areas);
}

function assignDemoQuotasAndBuildRows(readyItems, citiesList, subcategoryBySlug, userIds) {
  const cityBySlug = new Map(citiesList.map((c) => [c.slug, c]));
  const assignedCity = new Array(readyItems.length).fill(null);

  const availableSubs = [...new Set(readyItems.map((i) => i.subcategorySlug))];
  const cityTotals = new Map();
  const citySubCounts = new Map();

  const incCount = (citySlug, subSlug) => {
    cityTotals.set(citySlug, (cityTotals.get(citySlug) || 0) + 1);
    const key = `${citySlug}:${subSlug}`;
    citySubCounts.set(key, (citySubCounts.get(key) || 0) + 1);
  };

  // Pass 1: satisfy per-subcategory minimums in DEMO_CITIES (preferring items already hinted for that city)
  for (const [citySlug, quota] of Object.entries(DEMO_CITIES)) {
    const targetCity = cityBySlug.get(citySlug);
    if (!targetCity) continue;

    for (const subSlug of availableSubs) {
      const key = `${citySlug}:${subSlug}`;
      const minPerSub = quota.minPerSubcategory || 0;

      for (const preferHinted of [true, false]) {
        for (let i = 0; i < readyItems.length && (citySubCounts.get(key) || 0) < minPerSub; i += 1) {
          if (assignedCity[i] !== null || readyItems[i].subcategorySlug !== subSlug) continue;
          if (preferHinted && readyItems[i].citySlug !== citySlug) continue;
          assignedCity[i] = targetCity;
          incCount(citySlug, subSlug);
        }
      }
    }
  }

  // Pass 2: satisfy minTotal per DEMO_CITIES entry
  for (const [citySlug, quota] of Object.entries(DEMO_CITIES)) {
    const targetCity = cityBySlug.get(citySlug);
    if (!targetCity) continue;
    const minTotal = quota.minTotal || 0;

    for (const preferHinted of [true, false]) {
      for (let i = 0; i < readyItems.length && (cityTotals.get(citySlug) || 0) < minTotal; i += 1) {
        if (assignedCity[i] !== null) continue;
        if (preferHinted && readyItems[i].citySlug !== citySlug) continue;
        assignedCity[i] = targetCity;
        incCount(citySlug, readyItems[i].subcategorySlug);
      }
    }
  }

  // Pass 3: remaining items keep their built citySlug or fall back to a random city
  for (let i = 0; i < readyItems.length; i += 1) {
    if (!assignedCity[i]) {
      const chosen = cityBySlug.get(readyItems[i].citySlug) || pickRandom(citiesList);
      assignedCity[i] = chosen;
      incCount(chosen.slug, readyItems[i].subcategorySlug);
    }
  }

  const usedSlugs = new Set();
  const rows = [];

  for (let i = 0; i < readyItems.length; i += 1) {
    const item = readyItems[i];
    const sub = subcategoryBySlug.get(item.subcategorySlug);
    if (!sub) continue;

    const city = assignedCity[i];
    const area = pickAreaForCity(city, item.areaSlug, item.areaHint);

    rows.push({
      user_id: pickRandom(userIds),
      type: item.type === 'service' ? 'service' : 'product',
      title: item.title,
      slug: makeUniqueSlug(item.title, usedSlugs),
      description: item.description,
      category_id: sub.parent_id,
      subcategory_id: sub.id,
      country_id: city.countryId,
      state_id: city.stateId,
      city_id: city.id,
      area_id: area.id,
      price: item.price,
      images: Array.isArray(item.images) ? item.images : [],
      embedding: toPgVector(embedText(`${item.title} ${item.description}`)),
      status: 'active',
      created_at: item.created_at || new Date().toISOString(),
    });
  }

  return { rows, cityTotals, availableSubs };
}

async function main() {
  const readyPath = path.join(ROOT_DIR, 'data', 'listings_ready.json');
  let readyItems;
  try {
    readyItems = await readJson(readyPath);
  } catch (err) {
    if (err.code === 'ENOENT') {
      console.error('data/listings_ready.json not found. Run `node scripts/buildListings.js` first.');
      process.exit(1);
    }
    throw err;
  }

  // Delete existing listings first (favorites, reports, and events cascade automatically)
  const { error: delErr } = await supabase
    .from('listings')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000');
  if (delErr) throw delErr;
  console.log('Cleared existing listings (cascaded events/favorites/reports).');

  const citiesList = await seedLocations();
  const subcategoryBySlug = await seedCategories();
  const userIds = await ensureDemoUsers();

  const { rows, cityTotals } = assignDemoQuotasAndBuildRows(
    readyItems,
    citiesList,
    subcategoryBySlug,
    userIds
  );

  let inserted = 0;
  const insertedListings = [];
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    const { data: batchOut, error } = await supabase
      .from('listings')
      .insert(batch)
      .select('id, user_id, subcategory_id');
    if (error) throw error;
    insertedListings.push(...(batchOut || []));
    inserted += batch.length;
    console.log(`Inserted batch ${Math.floor(i / BATCH_SIZE) + 1}: ${inserted}/${rows.length}`);
  }

  // Seed realistic user behavior events so Trending & Collaborative Filtering work immediately
  const eventTypes = ['view', 'view', 'view', 'favorite', 'contact', 'share'];
  const eventRows = [];
  for (const uid of userIds) {
    const candidates = insertedListings.filter((l) => l.user_id !== uid);
    for (let k = 0; k < 18 && candidates.length > 0; k += 1) {
      const target = candidates[(k * 7 + userIds.indexOf(uid) * 3) % candidates.length];
      const daysAgo = Math.random() * 14;
      eventRows.push({
        user_id: uid,
        listing_id: target.id,
        type: pickRandom(eventTypes),
        created_at: new Date(Date.now() - daysAgo * 86400 * 1000).toISOString(),
      });
    }
  }
  if (eventRows.length > 0) {
    const { error: evErr } = await supabase.from('events').insert(eventRows);
    if (evErr) throw evErr;
    console.log(`Seeded ${eventRows.length} synthetic user behavior events.`);
  }

  const subTotals = new Map();
  for (const item of readyItems) {
    subTotals.set(item.subcategorySlug, (subTotals.get(item.subcategorySlug) || 0) + 1);
  }

  console.log('\nCounts per city:');
  for (const [city, count] of [...cityTotals.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${city}: ${count}`);
  }

  console.log('\nCounts per subcategory:');
  for (const [sub, count] of [...subTotals.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${sub}: ${count}`);
  }

  console.log(`\nDone! Total listings seeded: ${inserted}`);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
