-- 001_schema.sql: Core tables, indexes, and auto-hide trigger for Shehar Bazaar

-- Locations hierarchy
create table if not exists public.countries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique
);

create table if not exists public.states (
  id uuid primary key default gen_random_uuid(),
  country_id uuid not null references public.countries(id) on delete cascade,
  name text not null,
  slug text not null unique
);

create table if not exists public.cities (
  id uuid primary key default gen_random_uuid(),
  state_id uuid not null references public.states(id) on delete cascade,
  name text not null,
  slug text not null unique
);

create table if not exists public.areas (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities(id) on delete cascade,
  name text not null,
  slug text not null,
  unique (city_id, slug)
);

-- Self-referencing categories (parent_id null = category, set = subcategory)
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id) on delete cascade,
  name text not null,
  slug text not null unique
);

-- Listings
create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type text not null check (type in ('product', 'service')),
  title text not null,
  slug text not null unique,
  description text not null,
  category_id uuid not null references public.categories(id),
  subcategory_id uuid not null references public.categories(id),
  country_id uuid not null references public.countries(id),
  state_id uuid not null references public.states(id),
  city_id uuid not null references public.cities(id),
  area_id uuid not null references public.areas(id),
  price numeric(12, 2) not null check (price >= 0),
  images text[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'sold', 'hidden')),
  created_at timestamptz not null default now()
);

-- Favorites
create table if not exists public.favorites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

-- Reports (one report per user per listing)
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now(),
  unique (listing_id, user_id)
);

-- Behavior events
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  listing_id uuid not null references public.listings(id) on delete cascade,
  type text not null check (type in ('view', 'favorite', 'contact', 'share')),
  created_at timestamptz not null default now()
);

-- Indexes for feed queries and recommendations
create index if not exists listings_city_created_idx
  on public.listings (city_id, created_at desc);

create index if not exists listings_category_created_idx
  on public.listings (category_id, created_at desc);

create index if not exists listings_city_category_created_idx
  on public.listings (city_id, category_id, created_at desc);

create index if not exists events_listing_id_idx
  on public.events (listing_id);

-- Auto-hide a listing once it reaches 3 distinct reports
create or replace function public.auto_hide_reported_listing()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (
    select count(*)
    from public.reports
    where listing_id = new.listing_id
  ) >= 3 then
    update public.listings
    set status = 'hidden'
    where id = new.listing_id
      and status <> 'hidden';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_auto_hide_reported_listing on public.reports;
create trigger trg_auto_hide_reported_listing
  after insert on public.reports
  for each row execute function public.auto_hide_reported_listing();
