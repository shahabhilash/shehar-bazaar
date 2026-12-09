-- 004_aiml.sql: pgvector semantic search, embedding-based similarity, and collaborative filtering

create extension if not exists vector;

alter table public.listings
  add column if not exists embedding vector(384);

create index if not exists listings_embedding_hnsw_idx
  on public.listings using hnsw (embedding vector_cosine_ops);

-- Semantic search ranked by pgvector cosine similarity
create or replace function public.semantic_search_listings(
  p_query_embedding vector(384),
  p_city_id uuid default null,
  p_category_id uuid default null,
  p_limit int default 12
)
returns setof public.listings
language sql
stable
security definer
set search_path = public
as $$
  select l.*
  from public.listings l
  where l.status = 'active'
    and l.embedding is not null
    and (p_city_id is null or l.city_id = p_city_id)
    and (p_category_id is null or l.category_id = p_category_id)
  order by
    (l.embedding <=> p_query_embedding) asc,
    l.created_at desc
  limit p_limit;
$$;

-- Upgrade similar_listings to combine pgvector semantic similarity + subcategory + price proximity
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
    case
      when l.embedding is not null and src.embedding is not null
        then (l.embedding <=> src.embedding)
      else 1.0
    end asc,
    abs(l.price - src.price) asc,
    l.created_at desc
  limit p_limit;
$$;

-- Personalized recommendations using collaborative filtering (user-item co-occurrence) + affinity
create or replace function public.recommended_for_user(
  p_user_id uuid,
  p_limit int default 8
)
returns setof public.listings
language sql
stable
security definer
set search_path = public
as $$
  with user_events as (
    select
      e.listing_id,
      l.category_id,
      l.subcategory_id,
      l.city_id,
      l.embedding,
      case e.type
        when 'view' then 1.0
        when 'share' then 2.0
        when 'favorite' then 3.0
        when 'contact' then 5.0
        else 1.0
      end * exp(-greatest(extract(epoch from (now() - e.created_at)) / 86400.0, 0.0) / 7.0) as w
    from public.events e
    join public.listings l on l.id = e.listing_id
    where e.user_id = p_user_id
  ),
  has_history as (
    select count(*) as cnt from user_events
  ),
  peer_users as (
    select
      e2.user_id,
      sum(ue.w) as overlap_score
    from public.events e2
    join user_events ue on ue.listing_id = e2.listing_id
    where e2.user_id is not null
      and e2.user_id <> p_user_id
    group by e2.user_id
  ),
  collab_scores as (
    select
      e3.listing_id,
      sum(
        pu.overlap_score *
        case e3.type
          when 'view' then 1.0
          when 'share' then 2.0
          when 'favorite' then 3.0
          when 'contact' then 5.0
          else 1.0
        end
      ) as cf_score
    from public.events e3
    join peer_users pu on pu.user_id = e3.user_id
    group by e3.listing_id
  ),
  sub_affinity as (
    select subcategory_id, sum(w) as score
    from user_events
    group by subcategory_id
  ),
  city_affinity as (
    select city_id, sum(w) as score
    from user_events
    group by city_id
  )
  select l.*
  from public.listings l
  cross join has_history hh
  left join collab_scores cs on cs.listing_id = l.id
  left join sub_affinity sa on sa.subcategory_id = l.subcategory_id
  left join city_affinity ca on ca.city_id = l.city_id
  where hh.cnt > 0
    and l.status = 'active'
    and l.user_id <> p_user_id
    and not exists (
      select 1 from user_events ue where ue.listing_id = l.id
    )
  order by
    (
      coalesce(cs.cf_score, 0.0) * 2.0 +
      coalesce(sa.score, 0.0) * 1.5 +
      coalesce(ca.score, 0.0) * 0.5
    ) desc,
    l.created_at desc
  limit p_limit;
$$;

grant execute on function public.semantic_search_listings(vector, uuid, uuid, int) to anon, authenticated;
grant execute on function public.similar_listings(uuid, int) to anon, authenticated;
grant execute on function public.recommended_for_user(uuid, int) to authenticated;
