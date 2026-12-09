-- 005_trust_pricing.sql: Price benchmarks, duplicate detection, and trust/safety helpers
-- Run after 004_aiml.sql in the Supabase SQL Editor.

create or replace function public.subcategory_price_stats(
  p_subcategory_id uuid,
  p_city_id uuid default null
)
returns table (
  sample_count bigint,
  p25 numeric,
  median numeric,
  p75 numeric
)
language sql
stable
security definer
set search_path = public
as $$
  with city_scoped as (
    select price
    from public.listings
    where status = 'active'
      and subcategory_id = p_subcategory_id
      and p_city_id is not null
      and city_id = p_city_id
  ),
  all_scoped as (
    select price
    from public.listings
    where status = 'active'
      and subcategory_id = p_subcategory_id
  ),
  chosen as (
    select price from city_scoped where (select count(*) from city_scoped) >= 3
    union all
    select price from all_scoped where (select count(*) from city_scoped) < 3
  )
  select
    count(*)::bigint as sample_count,
    round(percentile_cont(0.25) within group (order by price))::numeric as p25,
    round(percentile_cont(0.50) within group (order by price))::numeric as median,
    round(percentile_cont(0.75) within group (order by price))::numeric as p75
  from chosen;
$$;

create or replace function public.all_subcategory_price_benchmarks()
returns table (
  subcategory_id uuid,
  sample_count bigint,
  p25 numeric,
  median numeric,
  p75 numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select
    subcategory_id,
    count(*)::bigint as sample_count,
    round(percentile_cont(0.25) within group (order by price))::numeric as p25,
    round(percentile_cont(0.50) within group (order by price))::numeric as median,
    round(percentile_cont(0.75) within group (order by price))::numeric as p75
  from public.listings
  where status = 'active'
  group by subcategory_id;
$$;

create or replace function public.find_duplicate_listing(
  p_user_id uuid,
  p_embedding vector(384),
  p_threshold float default 0.92
)
returns table (
  id uuid,
  title text,
  slug text,
  similarity float
)
language sql
stable
security definer
set search_path = public
as $$
  select
    l.id,
    l.title,
    l.slug,
    (1.0 - (l.embedding <=> p_embedding))::float as similarity
  from public.listings l
  where l.user_id = p_user_id
    and l.status = 'active'
    and l.embedding is not null
    and (1.0 - (l.embedding <=> p_embedding)) >= p_threshold
  order by similarity desc
  limit 1;
$$;

grant execute on function public.subcategory_price_stats(uuid, uuid) to anon, authenticated;
grant execute on function public.all_subcategory_price_benchmarks() to anon, authenticated;
grant execute on function public.find_duplicate_listing(uuid, vector, float) to authenticated;
