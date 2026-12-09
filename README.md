# Shehar Bazaar

**Shehar Bazaar** is a full-stack, OLX-style hyperlocal classifieds marketplace for Indian cities where users can register, post products or services, browse by city and category, search semantically, save favorites, report suspicious ads, and manage their listings. Built with **React (Vite, Tailwind CSS, React Router)**, **Express/Node**, and **Supabase (Auth, Postgres, Row Level Security, `pgvector`)**, React uses `supabase-js` strictly for authentication while all data reads and mutations go through Express using per-request JWT-scoped Supabase clients so Postgres RLS is enforced on every request.

## Live Links

- **Frontend (Vercel):** https://shehar-bazaar.vercel.app/
- **Backend API (Render):** `<REPLACE_WITH_RENDER_API_URL>` *(health check: `/api/health`)*

> **Note:** The Express backend runs on Render's free tier and sleeps after inactivity, so the first API request after idle time may take ~30–60 seconds while the container wakes up.

---

## Core Features

### Marketplace & User Flows
- **User Registration & Auth (`/register`, `/login`):** Email/password signup and login powered by Supabase Auth, protected routes (`ProtectedRoute`), and automatic JWT Bearer attachment via Axios interceptors.
- **Post Product or Service (`/post`):**
  - Supports all required fields: `Product / Service` radio toggle, `Name`, `Detail`, `Category → Subcategory`, `Country (India) → State → City → Area` cascading dropdowns (`CascadingSelect`), `Price (₹)`, and up to 5 image URLs with live thumbnail previews.
  - **AI Quick-Fill:** Paste a 1-line note (e.g. `"2021 Royal Enfield Classic 350 18k km Vijay Nagar"`) to auto-fill type, title, description, category, subcategory, location, and estimated price.
  - Redirects straight to `/listing/:slug` after submission and surfaces immediately at the top of public feeds.
- **Browse & Discovery Pages:**
  - **Home (`/`):** Semantic search bar, city selector + popular city chips, 5 category tiles (`Vehicles`, `Electronics`, `Real Estate`, `Services`, `Furniture`), Latest Listings, **Recommended for you** (when signed in), and **Trending in \<city\>**.
  - **Category (`/category/:category`), City (`/city/:city`), and City + Category (`/city/:city/:category`):** Shared `<ListingsPage>` with 1-click category pills, city switcher, URL-persisted filters (`subcategory`, `minPrice`, `maxPrice`), sorting (`relevance`, `newest`, `price_asc`, `price_desc`), `Prev/Next` pagination, shimmer skeletons, empty states, 404 handling, and `react-helmet-async` SEO titles (e.g., `"Used Bikes in Indore | Shehar Bazaar"`).
  - **Single Listing (`/listing/:slug`):** Multi-image gallery with thumbnails, full location & category breadcrumbs, INR formatting (`₹1,25,000`), market deal badge, logged-in **Contact Seller** phone reveal, **Favorite** toggle, **Report this ad** modal, and **Similar listings**.
- **Seller Lifecycle & Safety (`/my-listings`, `/favorites`):**
  - Status badges (`active`, `sold`, `hidden`), **Mark as Sold** (immediately removes sold items from all public pages), and **Delete** with inline confirmation (no `window.confirm`).
  - Saved favorites synced across cards, detail pages, and `/favorites`.

### AI / ML & Trust Features
- **Semantic Search (`pgvector` + Indian Synonym Expansion):** 384-dim L2-normalized vectors stored with an HNSW cosine index (`<=>`) so searching `"bullet"` finds `"Royal Enfield Classic 350"`, `"scooty"` finds `"Honda Activa"`, etc.
- **Collaborative Filtering ("Recommended for you"):** Computes personalized recommendations from `view`, `favorite`, `contact`, and `share` events using user-item peer overlap + category/city affinity.
- **Trending & Similar Listings:** Time-decayed popularity ranking (`weight * exp(-age_in_days / 3)`) per city and `pgvector` + price-proximity similarity on listing detail pages.
- **Price Benchmarks & Deal Badges:** Computes per-subcategory/city `p25`, `median`, and `p75` quantiles to display **"Great Deal"**, **"Fair Price"**, or **"Above Market"** pills plus live suggested price ranges on `/post`.
- **Scam Shield & Duplicate Spam Blocker:** Blocks advance-payment/impersonation scam ads and seller near-duplicates (`pgvector` cosine similarity `>= 0.92`), and flags suspiciously underpriced ads (`< 35%` of median) with a **Buyer Safety Notice**.
- **Optional Python ML Microservice (`/ml-service`):** Standalone FastAPI + `scikit-learn` service (`Ridge` price predictor, `LogisticRegression` scam classifier, `TF-IDF` search scorer) wired optionally via `ML_SERVICE_URL` with automatic SQL/JS fallback.

---

## Real-World Problems Identified and Solved

| Real-World Problem on Classifieds Sites | How Shehar Bazaar Solves It |
| :--- | :--- |
| **Stale listings** stay up long after an item is sold, wasting buyers' time | Sellers click **Mark as Sold** on `/my-listings` (`PATCH /api/listings/:id`); Postgres RLS and public endpoints restrict public feeds and recommendations strictly to `status = 'active'`. |
| **Advance-payment & fake-low-price scams** trap buyers before reports arrive | Two-signal risk scorer (`riskScorer.js`) checks advance-pay/impersonation wording + price deviation below `35%` of category median—blocking high-risk posts on submit and showing a **Buyer Safety Notice** on detail pages. |
| **Brokers/dealers flood feeds with duplicate reposts** of the same item | On `POST /api/listings`, `find_duplicate_listing` checks the seller's active ads via the `pgvector` HNSW index and blocks near-duplicates (`cosine similarity >= 0.92`) with `409 Conflict`. |
| **Spam & prohibited ads** linger without moderation | `reports` enforces one report per user per listing (`unique(listing_id, user_id)`), and a `SECURITY DEFINER` Postgres trigger automatically sets `status = 'hidden'` at **3 distinct reports**. |
| **Messy free-text locations** break city and area filtering | Normalized `countries > states > cities > areas` schema with unique slugs, reusable `CascadingSelect` dropdowns, and server-side hierarchy verification on insert. |
| **Search misses local terms** (e.g., `"bullet"` doesn't match `"Royal Enfield"`) | `pgvector` 384-dim embeddings with Indian marketplace synonym expansion and character trigrams rank relevant ads even without exact keyword overlap. |
| **Buyers & sellers struggle to judge fair used prices** | SQL quantile RPCs (`subcategory_price_stats`) show **Great Deal / Fair Price** badges on listings and a live **Suggested market range** while posting on `/post`. |
| **Sellers abandon long 10-field forms** or write vague titles | **AI Quick-Fill** converts a 1-line note into structured title, description, category, subcategory, location, and estimated price (Gemini API when configured, or zero-key smart parser fallback). |

---

## Architecture

```text
+------------------------------------+
|    React Client (Vercel / Vite)    |
|  - supabase-js: Auth ONLY          |
|  - axios: Authorization: Bearer    |
+---------+----------------+---------+
          |                |
    Auth  |                | REST API + JWT
          v                v
+------------------+  +-----------------------------------------+
|  Supabase Auth   |  |          Express API (Render)           |
+------------------+  |  - Zod body/query/param validation      |
                      |  - supabaseAnon.auth.getUser(token)     |
                      |  - Per-request userClient(token)        |
                      |  - Risk scorer & 384-dim embeddings     |
                      +-----------+-----------------+-----------+
                                  |                 |
                PostgREST / RPC   |                 | Optional HTTP (2.5s timeout)
                (RLS enforced)    v                 v
                      +------------------+   +----------------------------------+
                      | Supabase Postgres|   | /ml-service (Optional FastAPI)   |
                      | + RLS + pgvector |   | - Ridge Price Predictor          |
                      | - Triggers/RPCs  |   | - LogReg Scam Classifier         |
                      +------------------+   | - TF-IDF Search Reranker         |
                                  ^          +----------------------------------+
                                  |
                                  | SUPABASE_SERVICE_ROLE_KEY (seeding ONLY)
                      +-----------+-----------+
                      |    scripts/seed.js    |
                      +-----------------------+
```

---

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router v7, Axios, `react-helmet-async`, `@supabase/supabase-js` (Auth only)
- **Backend:** Node.js (ESM), Express, Zod, CORS, `dotenv`, `@supabase/supabase-js`
- **Database & Auth:** Supabase Postgres, Row Level Security (RLS), `pgvector` (HNSW index), PL/pgSQL triggers & `SECURITY DEFINER` SQL RPCs
- **Optional Python ML:** FastAPI, Uvicorn, `scikit-learn`, NumPy, SciPy (`ml-service/`)

---

## Local Setup

### 1. Run Supabase SQL Migrations (in exact order)

In your Supabase project's **SQL Editor**, run:

1. [`supabase/001_schema.sql`](supabase/001_schema.sql) — tables, indexes, and the auto-hide trigger at 3 distinct reports
2. [`supabase/002_rls.sql`](supabase/002_rls.sql) — RLS policies for every table
3. [`supabase/003_functions.sql`](supabase/003_functions.sql) — `trending_in_city` and `similar_listings` RPCs
4. [`supabase/004_aiml.sql`](supabase/004_aiml.sql) — `pgvector` extension, HNSW index, `semantic_search_listings`, and `recommended_for_user` RPCs
5. [`supabase/005_trust_pricing.sql`](supabase/005_trust_pricing.sql) — `subcategory_price_stats`, `all_subcategory_price_benchmarks`, and `find_duplicate_listing` RPCs

### 2. Configure Environment Variables

- **Server (`server/.env`):** copy `server/.env.example`:
  ```env
  SUPABASE_URL=https://your-project-ref.supabase.co
  SUPABASE_ANON_KEY=your-supabase-anon-key
  CLIENT_ORIGIN=http://localhost:5173
  PORT=5000
  # Optional: ML_SERVICE_URL=http://localhost:8001
  # Optional: GEMINI_API_KEY=your-gemini-key
  ```
- **Client (`client/.env`):** copy `client/.env.example`:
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

### 3. Install, Build Seed Data & Run

```powershell
cd server; npm install; cd ..
cd client; npm install; cd ..
cd scripts; npm install; cd ..

node scripts/buildImagePool.js
node scripts/buildListings.js
node scripts/seed.js
```

Start both apps in separate terminals:
```powershell
# Terminal 1
cd server; npm run dev

# Terminal 2
cd client; npm run dev
```

---

## Recommendation & AI Limitations

- **Current approach:** Semantic search uses 384-dim synonym/bigram/trigram embeddings (`pgvector` cosine distance), personalized recommendations combine user-item event co-occurrence with subcategory/city affinity, and price benchmarks use category/city quantiles (plus optional Python `Ridge` / `LogisticRegression` in `/ml-service`).
- **Honest limitations:** Without dense neural transformer embeddings (`all-MiniLM-L6-v2`) or image-based Vision checks, very nuanced wording or misleading photos are not inspected visually, and brand-new users with zero events fall back to trending/latest listings.
- **Next steps:** Swap the 384-dim vectorizer for `all-MiniLM-L6-v2` embeddings in `pgvector`, add image-based Vision moderation on upload, and add real-time buyer–seller chat via Supabase Realtime.

---

## Data Sources

- **DummyJSON (`data/products_raw/dummyjson.json`):** `smartphones`, `tablets`, `laptops`, `furniture`, `motorcycle`, and `vehicle` entries scaled to realistic used INR prices with condition notes and product studio images.
- **Generated Indian Classifieds (`data/generated/`):** Realistic local Indian bikes/scooters (`bikes.json`) and doorstep repair/home services (`repairs.json`) with Indore locality hints.
- **Wikimedia Commons (URL-only image pool):** Exact make/model and service photos cached in `data/image_pool.json` (zero Supabase Storage bandwidth used).
- **Optional Kaggle CSVs (`data/kaggle/`):** `buildListings.js` also supports `cars.csv`, `bikes.csv`, `house_rent.csv`, `mobiles.csv`, and `laptops.csv` with `±10%` realistic price variation.

---

## Demo Accounts

Seeded by `scripts/seed.js` with password `DemoPassword123!`:

- `seller1@demo.com`
- `seller2@demo.com`
- `seller3@demo.com`
- `seller4@demo.com`
- `seller5@demo.com`
