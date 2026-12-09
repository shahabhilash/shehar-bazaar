-- 002_rls.sql: Row Level Security policies for Shehar Bazaar

-- Enable RLS on every table
alter table public.countries enable row level security;
alter table public.states enable row level security;
alter table public.cities enable row level security;
alter table public.areas enable row level security;
alter table public.categories enable row level security;
alter table public.listings enable row level security;
alter table public.favorites enable row level security;
alter table public.reports enable row level security;
alter table public.events enable row level security;

-- Locations & categories: public read-only
create policy "Public read countries"
  on public.countries for select
  using (true);

create policy "Public read states"
  on public.states for select
  using (true);

create policy "Public read cities"
  on public.cities for select
  using (true);

create policy "Public read areas"
  on public.areas for select
  using (true);

create policy "Public read categories"
  on public.categories for select
  using (true);

-- Listings: public sees active listings; owners see and manage their own
create policy "Public read active listings and owner reads own"
  on public.listings for select
  using (status = 'active' or auth.uid() = user_id);

create policy "Authenticated users insert own listings"
  on public.listings for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Owners update own listings"
  on public.listings for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Owners delete own listings"
  on public.listings for delete
  to authenticated
  using (auth.uid() = user_id);

-- Favorites: authenticated users manage only their own rows
create policy "Users select own favorites"
  on public.favorites for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users insert own favorites"
  on public.favorites for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users delete own favorites"
  on public.favorites for delete
  to authenticated
  using (auth.uid() = user_id);

-- Reports: authenticated users manage only their own rows
create policy "Users select own reports"
  on public.reports for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users insert own reports"
  on public.reports for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users delete own reports"
  on public.reports for delete
  to authenticated
  using (auth.uid() = user_id);

-- Events: anyone can insert; no direct SELECT policy (read via SECURITY DEFINER functions)
create policy "Anyone can insert events"
  on public.events for insert
  to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

-- Note for future image uploads via Supabase Storage:
-- Create a public bucket named 'listing-images' in Dashboard -> Storage (or SQL below),
-- and scope uploads/deletes to the authenticated user's folder (<user_id>/...):
--
-- insert into storage.buckets (id, name, public)
-- values ('listing-images', 'listing-images', true)
-- on conflict (id) do nothing;
--
-- create policy "Public read listing images"
--   on storage.objects for select
--   using (bucket_id = 'listing-images');
--
-- create policy "Authenticated users upload own listing images"
--   on storage.objects for insert to authenticated
--   with check (bucket_id = 'listing-images' and auth.uid()::text = (storage.foldername(name))[1]);
--
-- create policy "Authenticated users delete own listing images"
--   on storage.objects for delete to authenticated
--   using (bucket_id = 'listing-images' and auth.uid()::text = (storage.foldername(name))[1]);
