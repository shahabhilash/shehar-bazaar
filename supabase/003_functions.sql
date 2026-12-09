-- 003_functions.sql: Recommendation RPC functions (SECURITY DEFINER, language sql)
-- Note: p_city_id uses uuid to match public.cities.id / public.listings.city_id in 001_schema.sql.

create or replace function public.trending_in_city(
  p_city_id uuid,
  p_limit int default 8
)
returns setof public.listings
language sql
stable
security definer
set search_path = public
as $$
  select l.*
  from public.listings l
  left join public.events e on e.listing_id = l.id
  where l.city_id = p_city_id
    and l.status = 'active'
  group by l.id
  order by
    coalesce(
      sum(
        case e.type
          when 'view' then 1.0
          when 'share' then 2.0
          when 'favorite' then 3.0
          when 'contact' then 5.0
          else 0.0
        end
        * exp(-greatest(extract(epoch from (now() - e.created_at)) / 86400.0, 0.0) / 3.0)
      ),
      0.0
    ) desc,
    l.created_at desc
  limit p_limit;
$$;

create or replace function public.similar_listings(
  p_listing_id uuid,
  p_limit int default 6
)
returns setof public.listings
language sql
stable
security definer
set search_path = public
as $$
  select l.*
  from public.listings l
  join public.listings src on src.id = p_listing_id
  where l.id <> src.id
    and l.status = 'active'
    and l.city_id = src.city_id
    and l.category_id = src.category_id
  order by
    case when l.subcategory_id = src.subcategory_id then 0 else 1 end asc,
    abs(l.price - src.price) asc,
    l.created_at desc
  limit p_limit;
$$;

grant execute on function public.trending_in_city(uuid, int) to anon, authenticated;
grant execute on function public.similar_listings(uuid, int) to anon, authenticated;
