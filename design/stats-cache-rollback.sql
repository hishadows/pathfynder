-- Rollback for the stats_cache migration (2026-12-08).
-- Run in Supabase SQL Editor. Restores the original live-compute definitions.
-- All five: SECURITY DEFINER, STABLE. ACLs (unchanged by CREATE OR REPLACE):
--   landing_stats: postgres, anon, authenticated, service_role (no PUBLIC)
--   others: PUBLIC + postgres, anon, authenticated, service_role
-- Optional cleanup afterwards:
--   select cron.unschedule('pf-stats-cache');
--   drop function public.stats_cache_refresh();
--   drop function public._calc_landing_stats(), public._calc_demand_signals(),
--     public._calc_top_corridors(integer), public._calc_top_groups(integer), public._calc_hourly_activity();
--   drop table public.stats_cache;

CREATE OR REPLACE FUNCTION public.get_demand_signals()
 RETURNS TABLE(unique_passengers bigint, urgent_count bigint, urgent_pct numeric, airport_count bigint, daily_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  SELECT
    (SELECT COUNT(DISTINCT sender_number) FROM extracted_data_01 WHERE "Type" = 'Passenger'),
    (SELECT COUNT(*) FROM extracted_data_01 WHERE lower(important_ride) IN ('urgent','asap')),
    (SELECT ROUND(
       100.0 * COUNT(*) FILTER (WHERE lower(important_ride) IN ('urgent','asap'))
       / NULLIF(COUNT(*), 0), 1)
     FROM extracted_data_01),
    (SELECT COUNT(*) FROM extracted_data_01 WHERE lower(important_ride) = 'airport'),
    (SELECT COUNT(*) FROM extracted_data_01 WHERE lower(important_ride) = 'daily');
$function$;

CREATE OR REPLACE FUNCTION public.get_hourly_activity()
 RETURNS TABLE(hour integer, n bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  SELECT EXTRACT(HOUR FROM "pick up time")::int AS hour, COUNT(*)::bigint AS n
  FROM extracted_data_01
  WHERE "pick up time" IS NOT NULL
  GROUP BY 1
  ORDER BY 1;
$function$;

CREATE OR REPLACE FUNCTION public.get_top_corridors(lim integer DEFAULT 10)
 RETURNS TABLE(pickup text, dropoff text, n bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  SELECT pickup_label AS pickup, dropoff_label AS dropoff, COUNT(*)::bigint AS n
  FROM extracted_data_01
  WHERE pickup_label IS NOT NULL AND pickup_label <> ''
    AND dropoff_label IS NOT NULL AND dropoff_label <> ''
  GROUP BY 1, 2
  ORDER BY n DESC
  LIMIT lim;
$function$;

CREATE OR REPLACE FUNCTION public.get_top_groups(lim integer DEFAULT 8)
 RETURNS TABLE(group_name text, n bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  SELECT group_name, COUNT(*)::bigint AS n
  FROM extracted_data_01
  WHERE group_name IS NOT NULL AND group_name <> ''
  GROUP BY 1
  ORDER BY n DESC
  LIMIT lim;
$function$;

CREATE OR REPLACE FUNCTION public.landing_stats()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
with
t as (select (now() at time zone 'America/Toronto')::date as today),
wa30 as (
  select e.*,
         initcap(lower(trim(split_part(e.pickup_label, ',', 1)))) as fc,
         initcap(lower(trim(split_part(e.dropoff_label, ',', 1)))) as tc
  from extracted_data_01 e
  where e."D&T of msg" > now() - interval '30 days'
    and e.pickup_label ~ ', ON, Canada$'
),
wa_up as (
  select distinct sender_number, pickup_label, dropoff_label, "pick up date", "Type"
  from extracted_data_01, t
  where "pick up date" between t.today and t.today + 7
    and pickup_label ~ ', ON, Canada$'
),
mu_up as (
  select platform, post_type
  from muse_ride_posts m, t
  where m.duplicate_of is null
    and coalesce(m.listing_state, '') not in ('gone','closed','full','cancelled')
    and coalesce((m.departing_at at time zone 'America/Toronto')::date, m.ride_date) between t.today and t.today + 7
    and (m.departing_at is null or m.departing_at >= now())
),
routes as (
  select replace(fc, 'St Catharines', 'St. Catharines') as f,
         replace(tc, 'St Catharines', 'St. Catharines') as tt,
         count(distinct (sender_number, pickup_label, dropoff_label, "pick up date")) filter (where "Type" ilike 'passenger') as req,
         count(distinct (sender_number, pickup_label, dropoff_label, "pick up date")) filter (where "Type" = 'Driver') as rid
  from wa30
  where fc <> '' and tc <> '' and fc <> tc and dropoff_label ~ ', ON, Canada$'
  group by 1, 2
),
top_routes as (
  select f, tt, req, rid from routes order by req + rid desc limit 8
),
hours as (
  select extract(hour from "pick up time"::time)::int as h, count(*) as n
  from wa30 where "pick up time" is not null group by 1
),
days as (
  select extract(isodow from "pick up date")::int as d, count(*) as n
  from wa30 where "pick up date" is not null group by 1
),
hourday as (
  select extract(isodow from "pick up date")::int as d, extract(hour from "pick up time"::time)::int as h, count(*) as n
  from wa30 where "pick up date" is not null and "pick up time" is not null
  group by 1, 2
)
select jsonb_build_object(
  'updated_at', now(),
  'rides_next7', jsonb_build_object(
      'whatsapp', (select count(*) from wa_up where "Type" = 'Driver'),
      'poparide', (select count(*) from mu_up where platform = 'poparide' and post_type = 'offer'),
      'facebook', (select count(*) from mu_up where platform = 'facebook' and post_type = 'offer')),
  'requests_next7', jsonb_build_object(
      'whatsapp', (select count(*) from wa_up where "Type" ilike 'passenger'),
      'poparide', (select count(*) from mu_up where platform = 'poparide' and post_type = 'request'),
      'facebook', (select count(*) from mu_up where platform = 'facebook' and post_type = 'request')),
  'posts_24h', (select count(*) from extracted_data_01 where "D&T of msg" > now() - interval '24 hours')
             + (select count(*) from muse_ride_posts where coalesce(posted_at, fetched_at) > now() - interval '24 hours' and duplicate_of is null),
  'people_30d', (select count(distinct sender_number) from wa30),
  'groups_30d', (select count(distinct group_name) from wa30),
  'active_routes_30d', (select count(*) from routes where req + rid >= 5),
  'ride_needs_30d', (select count(distinct (sender_number, pickup_label, dropoff_label, "pick up date")) from wa30 where "Type" ilike 'passenger'),
  'top_routes', coalesce((select jsonb_agg(jsonb_build_object('from', f, 'to', tt, 'requests_30d', req, 'rides_30d', rid) order by req + rid desc) from top_routes), '[]'::jsonb),
  'by_hour', coalesce((select jsonb_agg(jsonb_build_object('hour', h, 'count', n) order by h) from hours), '[]'::jsonb),
  'by_weekday', coalesce((select jsonb_agg(jsonb_build_object('weekday', d, 'count', n) order by d) from days), '[]'::jsonb),
  'by_weekday_hour', coalesce((select jsonb_agg(jsonb_build_object('weekday', d, 'hour', h, 'count', n) order by d, h) from hourday), '[]'::jsonb)
);
$function$;
