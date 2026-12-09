# Shehar Bazaar

Shehar Bazaar is an OLX-style local classifieds marketplace for Indian cities where users can browse, filter, post, favorite, and report product or service listings across normalized city/area and category hierarchies. Built in a single-day sprint with React (Vite, Tailwind, React Router), Express/Node, and Supabase (Auth, Postgres, Row Level Security), it keeps auth directly in `supabase-js` on the client while routing all data reads and mutations through Express using per-request JWT-scoped Supabase clients so Postgres RLS is strictly enforced.

## Live Links

- **Frontend (Vercel):** `<REPLACE_WITH_VERCEL_URL>` (e.g. `https://shehar-bazaar.vercel.app`)
- **Backend API (Render):** `<REPLACE_WITH_RENDER_URL>` (e.g. `https://shehar-bazaar-api.onrender.com`)
- **Health Check:** `<REPLACE_WITH_RENDER_URL>/api/health`

> **Note:** The backend runs on Render's free tier and sleeps after periods of inactivity, so the first request after idle time may take 30–60 seconds while the container wakes up.

## Architecture

```text
+----------------------------------+
|   React Client (Vercel / Vite)   |
|  - supabase-js: Auth ONLY        |
|  - axios: Authorization: Bearer  |
+--------+----------------+--------+
         |                |
   Auth  |                | REST API + JWT
         v                v
+----------------+  +---------------------------------------+
| Supabase Auth  |  |        Express API (Render)           |
+----------------+  |  - Zod request/param/query validation |
                    |  - supabaseAnon.auth.getUser(token)   |
                    |  - Per-request userClient(token)      |
                    +-------------------+-------------------+
                                        |
                                        | PostgREST / RPC (RLS enforced)
                                        v
                    +---------------------------------------+
                    |         Supabase Postgres + RLS       |
                    |  - Locations, Categories, Listings    |
                    |  - Favorites, Reports, Events         |
                    |  - Triggers & SECURITY DEFINER RPCs   |
                    +---------------------------------------+
                                        ^
                                        | SUPABASE_SERVICE_ROLE_KEY
                                        | (used ONLY in local seeding)
                    +-------------------+-------------------+
                    |           scripts/seed.js             |
                    +---------------------------------------+
```

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router v7, Axios, `react-helmet-async`, `@supabase/supabase-js` (Auth only)
- **Backend:** Node.js (ESM), Express, Zod, CORS, `dotenv`, `@supabase/supabase-js`
- **Database & Auth:** Supabase Postgres with Row Level Security (RLS), PL/pgSQL triggers, and SQL RPC functions

## Local Setup

### 1. Run Supabase SQL Migrations (in exact order)

In your Supabase project's **SQL Editor**, run:

1. [`supabase/001_schema.sql`](supabase/001_schema.sql) — tables, indexes, and the auto-hide trigger at 3 distinct reports
2. [`supabase/002_rls.sql`](supabase/002_rls.sql) — RLS policies for all tables
3. [`supabase/003_functions.sql`](supabase/003_functions.sql) — `trending_in_city` and `similar_listings` SQL RPCs

### 2. Configure Environment Variables

- **Server (`server/.env`):** copy `server/.env.example` and set:
  ```env
  SUPABASE_URL=https://your-project-ref.supabase.co
  SUPABASE_ANON_KEY=your-supabase-anon-key
  CLIENT_ORIGIN=http://localhost:5173
  PORT=5000
  ```
- **Client (`client/.env`):** copy `client/.env.example` and set:
  ```env
  VITE_SUPABASE_URL=https://your-project-ref.supabase.co
  VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
  VITE_API_URL=http://localhost:5000
  ```
- **Seed Script (root `.env`):**
  ```env
  SUPABASE_URL=https://your-project-ref.supabase.co
  SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
  DEMO_USER_PASSWORD=DemoPassword123!
  ```

### 3. Install & Seed

```powershell
cd server; npm install; cd ..
cd client; npm install; cd ..
cd scripts; npm install; cd ..

node scripts/seed.js
```

### 4. Run Locally

```powershell
# Terminal 1
cd server
npm run dev

# Terminal 2
cd client
npm run dev
```

## Problems I Identified and Solved

| Problem | Solution Implemented |
| :--- | :--- |
| **Stale listings** stay visible after an item sells | Added a **Mark as Sold** action on `/my-listings` (`PATCH /api/listings/:id`) and filtered public feeds, recommendations, and RLS reads to `status = 'active'`. |
| **Spam & scam ads** clutter the marketplace | Added one-report-per-user constraints (`unique(listing_id, user_id)`) and a `SECURITY DEFINER` Postgres trigger that auto-hides listings (`status = 'hidden'`) once they receive 3 distinct reports. |
| **Messy, free-text locations** break city filtering | Normalized `countries > states > cities > areas` with unique slugs, reusable cascading dropdowns (`CascadingSelect`), and server-side hierarchy validation on `POST /api/listings`. |
| **Hard to judge deals** in a crowded feed | Added time-decayed **"Trending in \<city\>"** recommendations and price-proximity **"Similar listings"** alongside URL-persisted price/subcategory filters and sorting. |

## Recommendation Approach & Limitations

- **`trending_in_city(p_city_id, p_limit)`:** Ranks active listings in a city by `sum(weight * exp(-age_in_days / 3))` across `events` (`view = 1`, `share = 2`, `favorite = 3`, `contact = 5`), falling back to `created_at desc` so cities with few events still show listings.
- **`similar_listings(p_listing_id, p_limit)`:** Ranks active listings in the same city and subcategory by `abs(price - source_price)`, filling remaining slots from the parent category in the same city.
- **Honest limitations:** These are purely popularity and attribute/price-proximity heuristics. They do not personalize per user, handle semantic text matching (e.g., matching `"Royal Enfield"` with `"Bullet"`), or avoid cold-start bias for brand-new listings with zero events.
- **Next steps:** Add `pgvector` embeddings on `title + description` for semantic similarity and item-to-item collaborative filtering over authenticated `favorite`/`contact` co-occurrences.

## Data Sources

- **DummyJSON (`data/products_raw/dummyjson.json`):** `smartphones`, `laptops`, and `furniture` entries scaled to realistic used INR prices (`round(usd * 85 * 0.4..0.7)`) with age/condition notes and DummyJSON product images.
- **LLM-generated listings (`data/generated/`):** Realistic Indian classifieds entries (e.g., 25 Indore used bikes/scooters) with local area hints.
- **Placeholder photos:** `https://picsum.photos/seed/<unique-number>/400/300` for generated listings.

## Demo Accounts

Created by `scripts/seed.js` using `DEMO_USER_PASSWORD` from your root `.env`:

- `seller1@demo.com`
- `seller2@demo.com`
- `seller3@demo.com`
- `seller4@demo.com`
- `seller5@demo.com`
