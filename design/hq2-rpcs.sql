-- HQ2 dashboard database objects (additive). Matches what is live in Supabase.
-- Function bodies below were exported with pg_get_functiondef. Undo with design/hq2-rollback.sql.

create table public.hq_facts (
  src char(1) not null check (src in ('w','f','p')),
  id bigint not null,
  ts timestamptz not null,
  day date not null,
  h smallint not null,
  dow smallint not null,
  platform text not null,
  role char(1) not null check (role in ('r','d','o')),
  person text,            -- internal key, may contain a number: never return it
  name text,
  a text,
  b text,
  grp text,
  imp text,
  daily boolean not null default false,
  seats smallint,
  price numeric,
  ride_date date,
  ride_time time,
  nolocation boolean not null default false,
  outside boolean not null default false,
  alat real, alng real, blat real, blng real,
  primary key (src, id)
);
create index hq_facts_ts_idx on public.hq_facts (ts);
create index hq_facts_day_idx on public.hq_facts (day);
create index hq_facts_route_idx on public.hq_facts (a, b, ts);
create index hq_facts_person_idx on public.hq_facts (person, ts);
alter table public.hq_facts enable row level security;
revoke all on public.hq_facts from public, anon, authenticated;

create table public.hq_outside_groups (grp text primary key, updated_at timestamptz not null default now());
alter table public.hq_outside_groups enable row level security;
revoke all on public.hq_outside_groups from public, anon, authenticated;

create table public.hq_alert_settings (key text primary key, "on" boolean not null default false, value numeric, updated_at timestamptz not null default now());
alter table public.hq_alert_settings enable row level security;
revoke all on public.hq_alert_settings from public, anon, authenticated;
insert into public.hq_alert_settings (key, "on", value) values
  ('short', true, 8), ('quiet', true, null), ('offday', true, 30), ('morning', false, null), ('newroute', false, 3),
  ('quiet_from', true, 23), ('quiet_to', true, 7);

CREATE OR REPLACE FUNCTION public._hq2_mask(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select regexp_replace(public.px_mask_phone(p), '[0-9]{8,}', '[number hidden]', 'g') $function$
;
CREATE OR REPLACE FUNCTION public._hq2_city(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select nullif(initcap(lower(btrim(split_part(public._hq2_mask(p), ',', 1)))), '') $function$
;
CREATE OR REPLACE FUNCTION public._hq2_midnight(p date)
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$ select p::timestamp at time zone 'America/Toronto' $function$
;
CREATE OR REPLACE FUNCTION public._hq2_pl(p text[])
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select coalesce(p, array['whatsapp','facebook','poparide']) $function$
;
CREATE OR REPLACE FUNCTION public._hq2_role(p character)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select case p when 'r' then 'rider' when 'd' then 'driver' else 'other' end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_like(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select '%' || replace(replace(replace(p, '\', '\\'), '%', '\%'), '_', '\_') || '%' $function$
;
CREATE OR REPLACE FUNCTION public._hq2_segkm(alat double precision, alng double precision, blat double precision, blng double precision, plat double precision, plng double precision)
 RETURNS double precision
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  with c as (select 111.32 * cos(radians((alat + blat) / 2)) as kx, 110.57::float8 as ky),
  v as (select (blng - alng) * kx as dx, (blat - alat) * ky as dy, (plng - alng) * kx as px, (plat - alat) * ky as py from c),
  t as (select *, case when dx * dx + dy * dy = 0 then 0 else greatest(0, least(1, (px * dx + py * dy) / (dx * dx + dy * dy))) end as t from v)
  select sqrt((px - t * dx) ^ 2 + (py - t * dy) ^ 2) from t
$function$
;
CREATE OR REPLACE FUNCTION public._hq2_urlenc(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(string_agg(case when ch ~ '^[A-Za-z0-9_.~-]$' then ch
      else (select string_agg('%' || upper(lpad(to_hex(get_byte(convert_to(ch,'UTF8'), i)), 2, '0')), '' order by i)
              from generate_series(0, octet_length(convert_to(ch,'UTF8')) - 1) i) end, '' order by n), '')
  from regexp_split_to_table(p, '') with ordinality as s(ch, n)
$function$
;
CREATE OR REPLACE FUNCTION public._hq2_rows(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS SETOF hq_facts
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'extensions'
AS $function$
  with x as (
    select 'w'::char(1) as src, e.id, e."D&T of msg" as ts, 'whatsapp'::text as platform,
      (case when e."Type" ilike 'passenger' then 'r' when e."Type" = 'Driver' then 'd' else 'o' end)::char(1) as role,
      case when e.sender_number is null then null else 'w:' || e.sender_number::text end as person,
      public._hq2_mask(e.sender_name) as name,
      public._hq2_city(e.pickup_label) as a, public._hq2_city(e.dropoff_label) as b,
      nullif(public._hq2_mask(e.group_name), '') as grp,
      lower(e.important_ride) as imp,
      coalesce(lower(e.important_ride) = 'daily' or lower(e.ride_frequency) in ('daily','everyday'), false) as daily,
      (case when e."Type" = 'Driver' then 3 end)::smallint as seats,
      null::numeric as price,
      e."pick up date" as ride_date, e."pick up time"::time as ride_time,
      coalesce(e.geo_status like 'geocode_failed%' or e.geo_status like 'skipped%', false) as geo_bad,
      concat_ws(' ', e.pickup_label, e.dropoff_label, e.pickup_place_name, e.dropoff_place_name) ~ '(United States|\mUSA\M)' as us,
      e.pickup_lat::real as alat, e.pickup_lng::real as alng, e.dropoff_lat::real as blat, e.dropoff_lng::real as blng
    from public.extracted_data_01 e
    where e."D&T of msg" >= p_from and e."D&T of msg" < p_to
    union all
    select (case m.platform when 'facebook' then 'f' else 'p' end)::char(1), m.id,
      case m.platform when 'facebook' then m.posted_at else m.fetched_at end, m.platform,
      (case m.post_type when 'request' then 'r' else 'd' end)::char(1),
      case when coalesce(m.creator_id, m.author) is null then null
           else (case m.platform when 'facebook' then 'f:' else 'p:' end) || coalesce(m.creator_id, m.author) end,
      public._hq2_mask(m.author),
      public._hq2_city(m.origin_city), public._hq2_city(m.destination_city),
      case when m.platform = 'facebook' then nullif(public._hq2_mask(m.group_name), '') end,
      null::text, false,
      (case when m.seats between 1 and 8 then m.seats when m.post_type = 'offer' then 3 end)::smallint,
      case when substring(m.price from '[0-9]+(?:\.[0-9]+)?')::numeric between 5 and 200
           then substring(m.price from '[0-9]+(?:\.[0-9]+)?')::numeric end,
      m.ride_date,
      case when m.ride_time ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]' then substring(m.ride_time from '^[0-9]{1,2}:[0-9]{2}')::time end,
      false,
      concat_ws(' ', m.origin_place, m.dest_place) ~ '(United States|\mUSA\M)',
      m.origin_lat::real, m.origin_lng::real, m.dest_lat::real, m.dest_lng::real
    from public.muse_ride_posts m
    where m.platform in ('facebook','poparide') and m.fetched_at >= p_from and m.fetched_at < p_to
      and m.post_type in ('offer','request') and m.duplicate_of is null
  )
  select x.src, x.id, x.ts,
    (x.ts at time zone 'America/Toronto')::date,
    extract(hour from x.ts at time zone 'America/Toronto')::smallint,
    extract(dow from x.ts at time zone 'America/Toronto')::smallint,
    x.platform, x.role, x.person, x.name, x.a, x.b, x.grp, x.imp, x.daily, x.seats, x.price, x.ride_date, x.ride_time,
    (x.a is null or x.b is null or x.geo_bad),
    (x.us or (x.src = 'w' and exists (select 1 from public.hq_outside_groups g where g.grp = x.grp))),
    x.alat, x.alng, x.blat, x.blng
  from x where x.ts is not null
$function$
;
CREATE OR REPLACE FUNCTION public._hq2_upsert(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_n integer;
begin
  insert into public.hq_facts as f
  select * from public._hq2_rows(p_from, p_to)
  on conflict (src, id) do update set
    ts = excluded.ts, day = excluded.day, h = excluded.h, dow = excluded.dow, platform = excluded.platform,
    role = excluded.role, person = excluded.person, name = excluded.name, a = excluded.a, b = excluded.b,
    grp = excluded.grp, imp = excluded.imp, daily = excluded.daily, seats = excluded.seats, price = excluded.price,
    ride_date = excluded.ride_date, ride_time = excluded.ride_time, nolocation = excluded.nolocation,
    outside = excluded.outside, alat = excluded.alat, alng = excluded.alng, blat = excluded.blat, blng = excluded.blng
  where f.* is distinct from excluded.*;
  get diagnostics v_n = row_count;

  -- muse rows that became duplicates (or stopped being a ride post) inside the window
  delete from public.hq_facts f using public.muse_ride_posts m
  where m.fetched_at >= p_from and m.fetched_at < p_to
    and m.platform in ('facebook','poparide')
    and (m.duplicate_of is not null or m.post_type is null or m.post_type not in ('offer','request'))
    and f.src = (case m.platform when 'facebook' then 'f' else 'p' end) and f.id = m.id;
  return v_n;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_outside_refresh()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_n integer;
begin
  delete from public.hq_outside_groups where true;
  insert into public.hq_outside_groups (grp)
  select public._hq2_mask(e.group_name)
  from public.extracted_data_01 e
  where e."D&T of msg" >= now() - interval '30 days' and e.group_name is not null and e.group_name <> ''
    and coalesce(e.pickup_label, e.dropoff_label, e.pickup_place_name, e.dropoff_place_name) is not null
  group by 1
  having count(*) >= 5 and count(*) filter (where concat_ws(' ', e.pickup_label, e.dropoff_label, e.pickup_place_name, e.dropoff_place_name)
           ~ '(United States|\mUSA\M)') * 2 > count(*);
  get diagnostics v_n = row_count;
  return v_n;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_sync()
 RETURNS integer
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ select public._hq2_upsert(now() - interval '3 hours', 'infinity') $function$
;
CREATE OR REPLACE FUNCTION public._hq2_nightly()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  perform public._hq2_outside_refresh();
  return public._hq2_upsert(now() - interval '14 days', 'infinity');
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_rd(p_start timestamp with time zone, p_end timestamp with time zone, p_platforms text[], p_area text)
 RETURNS TABLE(day date, a text, b text, riders bigint, drivers bigint, seats bigint, short bigint)
 LANGUAGE plpgsql
 STABLE ROWS 20000
 SET search_path TO 'public', 'extensions'
 SET work_mem TO '64MB'
 SET plan_cache_mode TO 'force_custom_plan'
AS $function$
#variable_conflict use_column
begin
  return query
  select x.day, x.a, x.b,
    count(*) filter (where x.role = 'r'), count(*) filter (where x.role = 'd'),
    coalesce(sum(x.s) filter (where x.role = 'd'), 0)::bigint,
    greatest(count(*) filter (where x.role = 'r') - coalesce(sum(x.s) filter (where x.role = 'd'), 0), 0)::bigint
  from (
    select f.day, f.a, f.b, f.role, coalesce(f.person, f.src || f.id::text) as k, max(f.seats) as s
    from public.hq_facts f
    where f.ts >= p_start and f.ts < p_end and f.a is not null and f.b is not null and f.a <> f.b and f.role in ('r','d')
      and f.platform = any(public._hq2_pl(p_platforms)) and (p_area = 'all' or not f.outside)
    group by 1, 2, 3, 4, 5) x
  group by 1, 2, 3;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_rd1(p_a text, p_b text, p_start timestamp with time zone, p_end timestamp with time zone, p_platforms text[], p_area text)
 RETURNS TABLE(day date, riders bigint, drivers bigint, seats bigint, short bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'extensions'
AS $function$
  select x.day,
    count(*) filter (where x.role = 'r'), count(*) filter (where x.role = 'd'),
    coalesce(sum(x.s) filter (where x.role = 'd'), 0)::bigint,
    greatest(count(*) filter (where x.role = 'r') - coalesce(sum(x.s) filter (where x.role = 'd'), 0), 0)::bigint
  from (
    select f.day, f.role, coalesce(f.person, f.src || f.id::text) as k, max(f.seats) as s
    from public.hq_facts f
    where f.a = p_a and f.b = p_b and p_a <> p_b and f.ts >= p_start and f.ts < p_end and f.role in ('r','d')
      and f.platform = any(public._hq2_pl(p_platforms)) and (p_area = 'all' or not f.outside)
    group by 1, 2, 3) x
  group by 1
$function$
;
CREATE OR REPLACE FUNCTION public._hq2_prev(p_start timestamp with time zone, p_end timestamp with time zone, OUT s timestamp with time zone, OUT e timestamp with time zone)
 RETURNS record
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with k as (select (ceil(greatest(round(extract(epoch from p_end - p_start) / 86400), 1) / 7.0) * 7)::int as d)
  select ((p_start at time zone 'America/Toronto') - make_interval(days => d)) at time zone 'America/Toronto',
         ((least(p_end, now()) at time zone 'America/Toronto') - make_interval(days => d)) at time zone 'America/Toronto'
  from k
$function$
;
CREATE OR REPLACE FUNCTION public._hq2_cityxy()
 RETURNS TABLE(city text, lat double precision, lng double precision)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select v.c, avg(v.la)::float8, avg(v.ln)::float8
  from public.hq_facts f
  cross join lateral (values (f.a, f.alat, f.alng), (f.b, f.blat, f.blng)) v(c, la, ln)
  where f.ts >= now() - interval '30 days' and f.src = 'w' and not f.outside and v.c is not null and v.la is not null and v.ln is not null
  group by v.c
$function$
;
CREATE OR REPLACE FUNCTION public._hq2_src()
 RETURNS TABLE(platform text, last_ts timestamp with time zone, last_run timestamp with time zone, late boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'extensions'
AS $function$
  with w as (select max("D&T of msg") as t from public.extracted_data_01),
  r as (select p.pl,
          (select max(s.finished_at) from public.muse_sweep_runs s where s.platform = p.pl and s.status = 'ok') as run,
          case p.pl when 'facebook' then (select max(m.posted_at) from public.muse_ride_posts m where m.platform = 'facebook')
                    else (select max(m.fetched_at) from public.muse_ride_posts m where m.platform = 'poparide') end as t
        from (values ('facebook'), ('poparide')) p(pl))
  select 'whatsapp', w.t, null::timestamptz,
    coalesce(now() - w.t > case when extract(hour from now() at time zone 'America/Toronto') between 7 and 22
                                then interval '45 minutes' else interval '4 hours' end, true)
  from w
  union all
  select r.pl, r.t, r.run, coalesce(now() - r.run > interval '10 hours', true) from r
$function$
;
CREATE OR REPLACE FUNCTION public._hq2_now(p_day date, p_platforms text[], p_area text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_pl text[] := public._hq2_pl(p_platforms);
  v_area text := coalesce(p_area, 'ca');
  v_local timestamp := now() at time zone 'America/Toronto';
  v_today date; v_day date; v_is boolean; v_clock interval;
  v_res jsonb;
  v_cmp text[];
begin
  v_today := v_local::date;
  v_day := coalesce(p_day, v_today);
  v_is := v_day = v_today;
  v_cmp := case when cardinality(v_pl) > 1 then array_remove(v_pl, 'poparide') else v_pl end;
  v_clock := case when v_is then v_local - v_today::timestamp else interval '1 day' end;

  with days as (
    select 'today'::text as tag, v_day as dd
    union all select 'yest', v_day - 1
    union all select 'usual', v_day - 7 * g from generate_series(1, 4) g
  ),
  m as materialized (
    select days.tag, f.h, f.role, f.platform,
           f.ts < ((days.dd::timestamp + v_clock) at time zone 'America/Toronto') as in_cut
    from days join public.hq_facts f on f.day = days.dd
    where f.platform = any(v_pl) and (v_area = 'all' or not f.outside)
  ),
  t as (
    select tag, count(*) filter (where in_cut) as total,
      count(*) filter (where in_cut and role = 'r') as riders, count(*) filter (where in_cut and role = 'd') as drivers,
      count(*) as full_total
    from m where platform = any(v_cmp) group by tag
  ),
  hr as (
    select g.h,
      count(*) filter (where m.tag = 'today' and m.role = 'r') as riders,
      count(*) filter (where m.tag = 'today' and m.role = 'd') as drivers,
      round(count(*) filter (where m.tag = 'usual') / 4.0, 1) as usual,
      count(*) filter (where m.tag = 'yest') as yesterday
    from generate_series(0, 23) g(h) left join m on m.h = g.h and m.platform = any(v_cmp) group by g.h
  ),
  rd as (
    select 'today'::text as tag, r.* from public._hq2_rd(public._hq2_midnight(v_day),
        (v_day::timestamp + v_clock) at time zone 'America/Toronto', v_pl, v_area) r
    union all
    select 'yest', r.* from public._hq2_rd(public._hq2_midnight(v_day - 1),
        ((v_day - 1)::timestamp + v_clock) at time zone 'America/Toronto', v_pl, v_area) r
  ),
  sh as (
    select jsonb_build_object(
      'now', coalesce(sum(short) filter (where tag = 'today'), 0),
      'yesterday', coalesce(sum(short) filter (where tag = 'yest'), 0),
      'routes', count(*) filter (where tag = 'today' and short > 0),
      'route_riders', coalesce(sum(riders) filter (where tag = 'today'), 0),
      'seats', coalesce(sum(seats) filter (where tag = 'today'), 0)) as j
    from rd
  ),
  w as (
    select public._hq2_midnight(v_day) as s, (v_day::timestamp + v_clock) at time zone 'America/Toronto' as e,
           public._hq2_midnight(v_day - 1) as ys, ((v_day - 1)::timestamp + v_clock) at time zone 'America/Toronto' as ye
  )
  select jsonb_build_object(
    'day', v_day, 'is_today', v_is, 'compared', to_jsonb(v_cmp),
    'now_sec', case when v_is then floor(extract(epoch from v_clock))::int else 86400 end,
    'today', (select jsonb_build_object('total', coalesce(sum(total), 0), 'riders', coalesce(sum(riders), 0), 'drivers', coalesce(sum(drivers), 0)) from t where tag = 'today'),
    'yesterday', (select jsonb_build_object('total', coalesce(sum(total), 0), 'riders', coalesce(sum(riders), 0), 'drivers', coalesce(sum(drivers), 0), 'full', coalesce(sum(full_total), 0)) from t where tag = 'yest'),
    'usual', (select jsonb_build_object('total', round(coalesce(sum(total), 0) / 4.0), 'riders', round(coalesce(sum(riders), 0) / 4.0), 'drivers', round(coalesce(sum(drivers), 0) / 4.0), 'full', round(coalesce(sum(full_total), 0) / 4.0)) from t where tag = 'usual'),
    'hours', (select jsonb_agg(jsonb_build_object('h', h, 'riders', riders, 'drivers', drivers, 'usual', usual, 'yesterday', yesterday) order by h) from hr),
    'short', (select j from sh),
    'hq', (select jsonb_build_object(
        'trips', (select count(*) from public.driver_routines where created_at >= w.s and created_at < w.e),
        'bookings', (select count(*) from public.passenger_requests where created_at >= w.s and created_at < w.e),
        'telegram', (select count(*) from public.telegram_users where created_at >= w.s and created_at < w.e),
        'trips_y', (select count(*) from public.driver_routines where created_at >= w.ys and created_at < w.ye),
        'bookings_y', (select count(*) from public.passenger_requests where created_at >= w.ys and created_at < w.ye),
        'telegram_y', (select count(*) from public.telegram_users where created_at >= w.ys and created_at < w.ye)) from w),
    'platforms', (select coalesce(jsonb_agg(jsonb_build_object('platform', s.platform,
        'total', (select count(*) from m where m.tag = 'today' and m.in_cut and m.platform = s.platform),
        'last_ts', s.last_ts, 'late', s.late) order by array_position(v_pl, s.platform)), '[]'::jsonb)
      from public._hq2_src() s where s.platform = any(v_pl))
  ) into v_res;
  return v_res;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_summary_calc(p_start timestamp with time zone, p_end timestamp with time zone, p_platforms text[], p_area text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET work_mem TO '32MB'
AS $function$
declare
  v_pl text[] := public._hq2_pl(p_platforms);
  v_area text := coalesce(p_area, 'ca');
  v_d0 date := (p_start at time zone 'America/Toronto')::date;
  v_d1 date := least(((p_end - interval '1 microsecond') at time zone 'America/Toronto')::date, (now() at time zone 'America/Toronto')::date);
  v_res jsonb;
begin
  with m as materialized (
    select f.day, f.h, f.dow, f.platform, f.role, f.person, f.a, f.b, f.grp, f.imp, f.daily
    from public.hq_facts f
    where f.ts >= p_start and f.ts < p_end and f.platform = any(v_pl) and (v_area = 'all' or not f.outside)
  ),
  tot as (
    select count(*) as total, count(*) filter (where role = 'r') as riders, count(*) filter (where role = 'd') as drivers,
      count(*) filter (where imp in ('urgent','asap')) as urgent, count(*) filter (where imp = 'airport') as airport,
      count(*) filter (where daily) as daily
    from m
  ),
  uq as (
    select count(*) filter (where r) as ur, count(*) filter (where d) as ud
    from (select bool_or(role = 'r') as r, bool_or(role = 'd') as d from m where person is not null group by person) s
  ),
  gr as (select platform, grp, count(*) as n from m where grp is not null group by 1, 2),
  rd as (
    select coalesce(sum(short), 0) as short, coalesce(sum(riders), 0) as route_riders, coalesce(sum(seats), 0) as seats
    from public._hq2_rd(p_start, p_end, v_pl, v_area)
  ),
  dx as (
    select day, count(*) filter (where role = 'r') as riders, count(*) filter (where role = 'd') as drivers,
      count(*) filter (where platform = 'whatsapp') as whatsapp, count(*) filter (where platform = 'facebook') as facebook,
      count(*) filter (where platform = 'poparide') as poparide
    from m group by day
  ),
  dl as (select v_d0 + i as day from generate_series(0, v_d1 - v_d0) i),
  hx as (select h, count(*) filter (where role = 'r') as riders, count(*) filter (where role = 'd') as drivers from m where platform <> 'poparide' group by h),
  wx as (select dow, count(*) filter (where role = 'r') as riders, count(*) filter (where role = 'd') as drivers from m where platform <> 'poparide' group by dow),
  fc as (select a as city, count(*) as n from m where role = 'r' and a is not null group by 1 order by 2 desc, 1 limit 12),
  tc as (select b as city, count(*) as n from m where role = 'r' and b is not null group by 1 order by 2 desc, 1 limit 12),
  tg as (select grp as name, sum(n) as n from gr group by 1 order by 2 desc, 1 limit 12),
  bp as (
    select u.pl as platform, u.o, coalesce(x.total, 0) as total, coalesce(x.riders, 0) as riders, coalesce(x.drivers, 0) as drivers
    from unnest(v_pl) with ordinality u(pl, o)
    left join (select platform, count(*) as total, count(*) filter (where role = 'r') as riders, count(*) filter (where role = 'd') as drivers from m group by platform) x
      on x.platform = u.pl
  )
  select jsonb_build_object(
    'totals', (select jsonb_build_object('total', tot.total, 'riders', tot.riders, 'drivers', tot.drivers,
        'unique_riders', uq.ur, 'unique_drivers', uq.ud, 'urgent', tot.urgent, 'airport', tot.airport, 'daily', tot.daily,
        'groups', (select count(*) from gr),
        'trips', (select count(*) from public.driver_routines where created_at >= p_start and created_at < p_end),
        'bookings', (select count(*) from public.passenger_requests where created_at >= p_start and created_at < p_end),
        'telegram', (select count(*) from public.telegram_users where created_at >= p_start and created_at < p_end),
        'short', rd.short, 'route_riders', rd.route_riders, 'seats', rd.seats) from tot, uq, rd),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', dl.day, 'riders', coalesce(dx.riders, 0), 'drivers', coalesce(dx.drivers, 0),
        'whatsapp', coalesce(dx.whatsapp, 0), 'facebook', coalesce(dx.facebook, 0), 'poparide', coalesce(dx.poparide, 0)) order by dl.day)
        from dl left join dx using (day)), '[]'::jsonb),
    'hourly', (select jsonb_agg(jsonb_build_object('h', g.h, 'riders', coalesce(hx.riders, 0), 'drivers', coalesce(hx.drivers, 0)) order by g.h)
        from generate_series(0, 23) g(h) left join hx on hx.h = g.h),
    'weekday', (select jsonb_agg(jsonb_build_object('dow', g.d, 'riders', coalesce(wx.riders, 0), 'drivers', coalesce(wx.drivers, 0),
        'days', (select count(*) from dl where extract(dow from dl.day) = g.d)) order by g.d)
        from generate_series(0, 6) g(d) left join wx on wx.dow = g.d),
    'from', coalesce((select jsonb_agg(jsonb_build_object('city', city, 'n', n) order by n desc, city) from fc), '[]'::jsonb),
    'to', coalesce((select jsonb_agg(jsonb_build_object('city', city, 'n', n) order by n desc, city) from tc), '[]'::jsonb),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'n', n) order by n desc, name) from tg), '[]'::jsonb),
    'by_platform', coalesce((select jsonb_agg(jsonb_build_object('platform', platform, 'total', total, 'riders', riders, 'drivers', drivers) order by o) from bp), '[]'::jsonb)
  ) into v_res;
  return v_res;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_routes_calc(p_start timestamp with time zone, p_end timestamp with time zone, p_platforms text[], p_area text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET work_mem TO '32MB'
AS $function$
declare
  v_pl text[] := public._hq2_pl(p_platforms);
  v_area text := coalesce(p_area, 'ca');
  v_ps timestamptz; v_pe timestamptz;
  v_res jsonb;
begin
  select s, e into v_ps, v_pe from public._hq2_prev(p_start, p_end);
  with r as materialized (
    select a, b, sum(riders) as riders, sum(drivers) as drivers, sum(seats) as seats, sum(short) as short
    from public._hq2_rd(p_start, p_end, v_pl, v_area) group by a, b
  ),
  top as materialized (select * from r order by short desc, riders desc, a, b limit 300),
  prev as (select a, b, sum(riders) as riders from public._hq2_rd(v_ps, v_pe, v_pl, v_area) group by a, b),
  hh as (
    select f.a, f.b, f.h, count(*) as n from public.hq_facts f
    where f.ts >= p_start and f.ts < p_end and f.role = 'r' and f.a is not null and f.b is not null and f.a <> f.b
      and f.platform = any(v_pl) and (v_area = 'all' or not f.outside)
    group by 1, 2, 3
  ),
  busy as (
    select distinct on (w.a, w.b) w.a, w.b, w.s from (
      select hh.a, hh.b, g.s, sum(hh.n) as t from hh join top using (a, b)
      join generate_series(0, 20) g(s) on hh.h between g.s and g.s + 3
      group by 1, 2, 3) w
    order by w.a, w.b, w.t desc, w.s
  ),
  old as (
    select distinct f.a, f.b from public.hq_facts f
    where f.ts >= p_start - interval '14 days' and f.ts < p_start and f.a is not null and f.b is not null
      and f.platform = any(v_pl) and (v_area = 'all' or not f.outside)
  )
  select jsonb_build_object(
    'total_routes', (select count(*) from r),
    'total_short', (select coalesce(sum(short), 0) from r),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('a', t.a, 'b', t.b, 'riders', t.riders, 'drivers', t.drivers,
        'seats', t.seats, 'short', t.short, 'prev_riders', coalesce(prev.riders, 0),
        'busy_from', busy.s, 'busy_to', busy.s + 4, 'is_new', old.a is null and (p_start at time zone 'America/Toronto')::date - (select min(h.day) from public.hq_facts h) >= 14) order by t.short desc, t.riders desc, t.a, t.b)
      from top t left join prev using (a, b) left join busy using (a, b) left join old using (a, b)), '[]'::jsonb)
  ) into v_res;
  return v_res;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_cached(p_kind text, p_start timestamp with time zone, p_end timestamp with time zone, p_platforms text[], p_area text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select c.data from public.stats_cache c
  where c.key = 'hq2_' || p_kind || '_' || (case when p_area = 'all' then 'all' else 'ca' end)
    and c.updated_at > now() - interval '30 minutes'
    and (p_platforms is null or p_platforms @> array['whatsapp','facebook','poparide'])
    and p_start <= public._hq2_midnight(date '2026-06-05')
    and p_end >= public._hq2_midnight((now() at time zone 'America/Toronto')::date + 1)
$function$
;
CREATE OR REPLACE FUNCTION public._hq2_summary(p_start timestamp with time zone, p_end timestamp with time zone, p_platforms text[], p_area text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v jsonb;
begin
  v := public._hq2_cached('summary', p_start, p_end, p_platforms, p_area);
  if v is null then v := public._hq2_summary_calc(p_start, p_end, p_platforms, p_area); end if;
  return v;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_routes(p_start timestamp with time zone, p_end timestamp with time zone, p_platforms text[], p_area text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v jsonb;
begin
  v := public._hq2_cached('routes', p_start, p_end, p_platforms, p_area);
  if v is null then v := public._hq2_routes_calc(p_start, p_end, p_platforms, p_area); end if;
  return v;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_cache_refresh()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_s timestamptz := public._hq2_midnight(date '2026-06-05');
  v_e timestamptz := public._hq2_midnight((now() at time zone 'America/Toronto')::date + 1);
  v_area text;
begin
  foreach v_area in array array['ca','all'] loop
    insert into public.stats_cache (key, data, updated_at)
    values ('hq2_summary_' || v_area, public._hq2_summary_calc(v_s, v_e, null, v_area), now())
    on conflict (key) do update set data = excluded.data, updated_at = excluded.updated_at;
    insert into public.stats_cache (key, data, updated_at)
    values ('hq2_routes_' || v_area, public._hq2_routes_calc(v_s, v_e, null, v_area), now())
    on conflict (key) do update set data = excluded.data, updated_at = excluded.updated_at;
  end loop;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_route(p_a text, p_b text, p_start timestamp with time zone, p_end timestamp with time zone, p_platforms text[], p_area text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET work_mem TO '32MB'
AS $function$
declare
  v_pl text[] := public._hq2_pl(p_platforms);
  v_area text := coalesce(p_area, 'ca');
  v_ps timestamptz; v_pe timestamptz;
  v_last date := least(((p_end - interval '1 microsecond') at time zone 'America/Toronto')::date, (now() at time zone 'America/Toronto')::date);
  v_30 timestamptz := now() - interval '30 days';
  v_res jsonb;
begin
  select s, e into v_ps, v_pe from public._hq2_prev(p_start, p_end);
  with cur as (
    select coalesce(sum(riders), 0) as riders, coalesce(sum(drivers), 0) as drivers, coalesce(sum(seats), 0) as seats, coalesce(sum(short), 0) as short
    from public._hq2_rd1(p_a, p_b, p_start, p_end, v_pl, v_area)
  ),
  days as (
    select g.d, coalesce(x.riders, 0) as riders, coalesce(x.drivers, 0) as drivers
    from (select v_last - i as d from generate_series(0, 13) i) g
    left join public._hq2_rd1(p_a, p_b, public._hq2_midnight(v_last - 13), public._hq2_midnight(v_last + 1), v_pl, v_area) x on x.day = g.d
  ),
  m as materialized (
    select f.* from public.hq_facts f
    where f.a = p_a and f.b = p_b and f.ts >= least(p_start, v_30) and f.platform = any(v_pl) and (v_area = 'all' or not f.outside)
  ),
  wt as (
    select * from (
      select distinct on (coalesce(person, src || id::text)) * from m where role = 'r' and ts >= p_start and ts < p_end
      order by coalesce(person, src || id::text), ts desc) z
    order by ts desc limit 40
  ),
  dr as (
    select coalesce(person, src || id::text) as k, (array_agg(src || ':' || id order by ts desc))[1] as ref,
      (array_agg(name order by ts desc))[1] as name, (array_agg(platform order by ts desc))[1] as platform,
      count(distinct day) as trips, max(ts) as last_ts
    from m where role = 'd' and ts >= v_30 group by 1
  ),
  ht as (
    select (extract(isodow from coalesce(ride_date, day))::int - 1) as wd,
      coalesce(extract(hour from ride_time)::int, h) as hr
    from m where role = 'r' and ts >= v_30
  ),
  htc as (
    select wd, case when hr <= 5 then 0 when hr <= 10 then 1 when hr <= 13 then 2 when hr <= 17 then 3 else 4 end as part, count(*) as n
    from ht group by 1, 2
  ),
  heat as (
    select w.wd, jsonb_agg(round(coalesce(htc.n, 0) * 7.0 / 30, 1) order by p.part) as j
    from generate_series(0, 6) w(wd) cross join generate_series(0, 4) p(part)
    left join htc on htc.wd = w.wd and htc.part = p.part group by w.wd
  ),
  pr as (
    select percentile_cont(0.5) within group (order by price) as med, count(*) as n, string_agg(distinct platform, ', ') as source
    from m where price is not null and src <> 'w' and ts >= v_30
  ),
  back as (
    select coalesce(sum(riders), 0) as riders, coalesce(sum(drivers), 0) as drivers
    from public._hq2_rd1(p_b, p_a, p_start, p_end, v_pl, v_area)
  ),
  xy as materialized (select * from public._hq2_cityxy()),
  near as (
    -- cities whose straight line from a passes within 20 km of b (worked out once per city, not per post)
    select od.city from xy oa, xy ob, xy od
    where oa.city = p_a and ob.city = p_b and od.city <> p_a and od.city <> p_b
      and public._hq2_segkm(oa.lat, oa.lng, od.lat, od.lng, ob.lat, ob.lng) <= 20
  ),
  cl as (
    select f.b, count(distinct coalesce(f.person, f.src || f.id::text)) as drivers
    from public.hq_facts f
    where f.a = p_a and f.b in (select city from near) and f.role = 'd' and f.ts >= p_start and f.ts < p_end
      and f.platform = any(v_pl) and (v_area = 'all' or not f.outside)
    group by f.b order by 2 desc, 1 limit 5
  ),
  gp as (
    select grp, count(distinct coalesce(person, src || id::text)) filter (where role = 'd') as drivers, count(*) as posts,
      bool_or(src = 'w') as wa
    from m where grp is not null and ts >= v_30 group by grp order by 2 desc, 3 desc, 1 limit 6
  )
  select jsonb_build_object(
    'a', p_a, 'b', p_b, 'riders', cur.riders, 'drivers', cur.drivers, 'seats', cur.seats, 'short', cur.short,
    'prev_riders', (select coalesce(sum(riders), 0) from public._hq2_rd1(p_a, p_b, v_ps, v_pe, v_pl, v_area)),
    'days', (select jsonb_agg(jsonb_build_object('day', d, 'riders', riders, 'drivers', drivers) order by d) from days),
    'waiting', coalesce((select jsonb_agg(jsonb_build_object('ref', src || ':' || id, 'name', name, 'platform', platform,
        'ride_date', ride_date, 'ride_time', to_char(ride_time, 'HH24:MI'), 'ts', ts) order by ts desc) from wt), '[]'::jsonb),
    'route_drivers', coalesce((select jsonb_agg(jsonb_build_object('ref', ref, 'name', name, 'platform', platform, 'trips', trips, 'last_ts', last_ts) order by trips desc, last_ts desc)
        from (select * from dr order by trips desc, last_ts desc limit 20) z), '[]'::jsonb),
    'route_drivers_total', (select count(*) from dr),
    'heat', (select jsonb_agg(j order by wd) from heat),
    'price', (select case when n > 0 then jsonb_build_object('median', round(med::numeric, 2), 'n', n, 'source', source) end from pr),
    'back', (select jsonb_build_object('riders', riders, 'drivers', drivers) from back),
    'close', coalesce((select jsonb_agg(jsonb_build_object('b', b, 'drivers', drivers) order by drivers desc, b) from cl), '[]'::jsonb),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('name', gp.grp, 'drivers', gp.drivers, 'posts', gp.posts,
        'link', case when gp.wa then (select w.group_link from public.whatsapp_groups w
                  where w.group_name = gp.grp and w.link_status in ('live','ok') and w.link_dead_at is null
                  order by w.last_seen_at desc nulls last limit 1) end) order by gp.drivers desc, gp.posts desc, gp.grp) from gp), '[]'::jsonb)
  ) into v_res from cur;
  return v_res;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_feed(p_start timestamp with time zone, p_end timestamp with time zone, p_platforms text[], p_area text, p_role text, p_only text[], p_leaves text, p_search text, p_limit integer, p_offset integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET work_mem TO '64MB'
 SET enable_mergejoin TO 'off'
 SET enable_nestloop TO 'off'
AS $function$
declare
  v_pl text[] := public._hq2_pl(p_platforms);
  v_area text := coalesce(p_area, 'ca');
  v_today date := (now() at time zone 'America/Toronto')::date;
  v_q text := nullif(btrim(p_search), '');
  v_pat text;
  v_from date; v_to date; v_sat date;
  v_text_from timestamptz := greatest(p_start, now() - interval '30 days');
  v_hits text[] := '{}';
  v_only text[] := coalesce(p_only, '{}');
  v_lim int := least(greatest(coalesce(p_limit, 40), 0), 200);
  v_off int := greatest(coalesce(p_offset, 0), 0);
  v_res jsonb;
begin
  if p_leaves = 'today' then v_from := v_today; v_to := v_today;
  elsif p_leaves = 'tomorrow' then v_from := v_today + 1; v_to := v_today + 1;
  elsif p_leaves = 'weekend' then
    v_sat := v_today + case when extract(dow from v_today) = 0 then -1 else 6 - extract(dow from v_today)::int end;
    v_from := greatest(v_today, v_sat); v_to := v_sat + 1;
  end if;

  if v_q is not null then
    v_pat := public._hq2_like(v_q);
    -- message text: last 30 days only; must also match the masked text so numbers cannot be probed
    select coalesce(array_agg(t.k), '{}') into v_hits from (
      select 'w' || e.id as k from public.extracted_data_01 e
        where 'whatsapp' = any(v_pl) and e."D&T of msg" >= v_text_from and e."D&T of msg" < p_end
          and e.original_message ilike v_pat and (v_q !~ '[0-9]' or public._hq2_mask(e.original_message) ilike v_pat)
      union all
      select 'f' || m.id from public.muse_ride_posts m
        where 'facebook' = any(v_pl) and m.platform = 'facebook' and m.posted_at >= v_text_from and m.posted_at < p_end
          and m.raw_text ilike v_pat and (v_q !~ '[0-9]' or public._hq2_mask(m.raw_text) ilike v_pat)
      union all
      select 'p' || m.id from public.muse_ride_posts m
        where 'poparide' = any(v_pl) and m.platform = 'poparide' and m.fetched_at >= v_text_from and m.fetched_at < p_end
          and m.raw_text ilike v_pat and (v_q !~ '[0-9]' or public._hq2_mask(m.raw_text) ilike v_pat)
    ) t;
  end if;

  with sh as materialized (select r.day, r.a, r.b from public._hq2_rd(p_start, p_end, v_pl, v_area) r where r.short > 0),
  base as not materialized (
    select f.src, f.id, f.ts, f.platform, f.role, f.name, f.a, f.b, f.grp, f.ride_date, f.ride_time,
      coalesce(f.imp in ('urgent','asap'), false) as urgent, coalesce(f.imp = 'airport', false) as airport,
      f.daily, f.nolocation, f.seats, f.price, (f.role = 'r' and sh.a is not null) as noseat
    from public.hq_facts f
    left join sh on sh.day = f.day and sh.a = f.a and sh.b = f.b
    where f.ts >= p_start and f.ts < p_end and f.platform = any(v_pl) and (v_area = 'all' or not f.outside)
      and (v_from is null or f.ride_date between v_from and v_to)
      and (v_q is null or strpos(lower(concat_ws(E'\n', f.name, f.grp, f.a, f.b)), lower(v_q)) > 0
           or (f.src || f.id::text) in (select unnest(v_hits)))
  ),
  found as materialized (select * from base where v_q is not null),
  src_rows as not materialized (select * from found union all select * from base where v_q is null),
  cnt as (
    select count(*) as c_all, count(*) filter (where role = 'r') as c_rider, count(*) filter (where role = 'd') as c_driver,
      count(*) filter (where noseat) as c_noseat, count(*) filter (where urgent) as c_urgent, count(*) filter (where airport) as c_airport,
      count(*) filter (where daily) as c_daily, count(*) filter (where nolocation) as c_noloc,
      count(*) filter (where (p_role is null or role = case p_role when 'rider' then 'r' when 'driver' then 'd' when 'other' then 'o' end)
        and (not 'noseat' = any(v_only) or noseat) and (not 'urgent' = any(v_only) or urgent)
        and (not 'airport' = any(v_only) or airport) and (not 'daily' = any(v_only) or daily)
        and (not 'nolocation' = any(v_only) or nolocation)) as c_total
    from src_rows
  ),
  page as (
    select * from src_rows
    where (p_role is null or role = case p_role when 'rider' then 'r' when 'driver' then 'd' when 'other' then 'o' end)
      and (not 'noseat' = any(v_only) or noseat) and (not 'urgent' = any(v_only) or urgent)
      and (not 'airport' = any(v_only) or airport) and (not 'daily' = any(v_only) or daily)
      and (not 'nolocation' = any(v_only) or nolocation)
    order by ts desc, id desc limit v_lim offset v_off
  )
  select jsonb_build_object(
    'total', c_total,
    'counts', jsonb_build_object('all', c_all, 'rider', c_rider, 'driver', c_driver, 'noseat', c_noseat, 'urgent', c_urgent,
        'airport', c_airport, 'daily', c_daily, 'nolocation', c_noloc),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('ref', src || ':' || id, 'ts', ts, 'platform', platform, 'role', public._hq2_role(role),
        'name', name, 'a', a, 'b', b, 'group', grp, 'ride_date', ride_date, 'ride_time', to_char(ride_time, 'HH24:MI'),
        'urgent', urgent, 'airport', airport, 'daily', daily, 'nolocation', nolocation, 'seats', seats, 'price', price) order by ts desc, id desc)
      from page), '[]'::jsonb)
  ) into v_res from cnt;
  return v_res;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_ride(p_ref text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  r public.hq_facts%rowtype;
  e public.extracted_data_01%rowtype;
  m public.muse_ride_posts%rowtype;
  v_today date := (now() at time zone 'America/Toronto')::date;
  v_noseat boolean := false;
  v_fits jsonb;
  v_base jsonb;
begin
  if p_ref is null or p_ref !~ '^[wfp]:[0-9]{1,15}$' then return null; end if;
  select * into r from public.hq_facts where src = left(p_ref, 1) and id = substr(p_ref, 3)::bigint;
  if not found then return null; end if;

  if r.src = 'w' then
    select * into e from public.extracted_data_01 where id = r.id;
    v_base := jsonb_build_object('pickup', public._hq2_mask(e.pickup_label), 'dropoff', public._hq2_mask(e.dropoff_label),
      'repeats', public._hq2_mask(e.ride_frequency), 'priority', public._hq2_mask(e.important_ride),
      'conditions', public._hq2_mask(e."additional conditions"), 'source_url', null, 'geo_status', e.geo_status,
      'has_wa', e.sender_number is not null, 'message', public._hq2_mask(e.original_message));
  else
    select * into m from public.muse_ride_posts where id = r.id;
    v_base := jsonb_build_object('pickup', public._hq2_mask(coalesce(m.origin, m.origin_city)), 'dropoff', public._hq2_mask(coalesce(m.destination, m.destination_city)),
      'repeats', null, 'priority', null, 'conditions', null, 'source_url', m.source_url, 'geo_status', null,
      'has_wa', false, 'message', public._hq2_mask(m.raw_text));
  end if;

  if r.role = 'r' and r.a is not null and r.b is not null then
    v_noseat := exists (select 1 from public._hq2_rd1(r.a, r.b, public._hq2_midnight(r.day), public._hq2_midnight(r.day + 1),
        null, case when r.outside then 'all' else 'ca' end) x where x.short > 0);
  end if;

  with c as materialized (
    select f.* from public.hq_facts f
    where f.ts >= now() - interval '3 days' and f.role = case r.role when 'r' then 'd' when 'd' then 'r' end
      and f.a = r.a and f.b is not null and (f.ride_date is null or f.ride_date >= v_today)
      and (r.outside or not f.outside) and (r.person is null or f.person is distinct from r.person)
  ),
  xy as materialized (select * from public._hq2_cityxy() where exists (select 1 from c where c.b <> r.b)),
  k as (
    select c.*, case
        when c.b = r.b and (c.ride_date is null or r.ride_date is null or c.ride_date = r.ride_date) then 'same'
        when c.b = r.b then 'other_day'
        -- "close": the driver's straight line passes within 20 km of the rider's destination
        when exists (select 1 from xy oa, xy rd, xy cd where oa.city = r.a and rd.city = r.b and cd.city = c.b
               and case when r.role = 'r' then public._hq2_segkm(oa.lat, oa.lng, cd.lat, cd.lng, rd.lat, rd.lng)
                        else public._hq2_segkm(oa.lat, oa.lng, rd.lat, rd.lng, cd.lat, cd.lng) end <= 20) then 'close'
      end as kind
    from c
  ),
  u as (
    select distinct on (coalesce(person, src || id::text)) * from k where kind is not null
    order by coalesce(person, src || id::text), array_position(array['same','other_day','close'], kind), ts desc
  )
  select coalesce(jsonb_agg(jsonb_build_object('ref', src || ':' || id, 'name', name, 'platform', platform, 'a', a, 'b', b,
      'ride_date', ride_date, 'ride_time', to_char(ride_time, 'HH24:MI'), 'seats', seats, 'kind', kind)
      order by array_position(array['same','other_day','close'], kind), ts desc), '[]'::jsonb) into v_fits
  from (select * from u order by array_position(array['same','other_day','close'], kind), ts desc limit 6) z;

  return v_base || jsonb_build_object('ref', p_ref, 'ts', r.ts, 'platform', r.platform, 'role', public._hq2_role(r.role),
    'name', r.name, 'a', r.a, 'b', r.b, 'group', r.grp, 'ride_date', r.ride_date, 'ride_time', to_char(r.ride_time, 'HH24:MI'),
    'seats', r.seats, 'price', r.price, 'noseat', v_noseat, 'fits', v_fits);
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_people(p_start timestamp with time zone, p_end timestamp with time zone, p_role text, p_quiet boolean, p_area text, p_search text, p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET work_mem TO '32MB'
AS $function$
declare
  v_area text := coalesce(p_area, 'ca');
  v_quiet boolean := coalesce(p_quiet, false);
  v_q text := nullif(btrim(p_search), '');
  v_pat text;
  v_s timestamptz := p_start;
  v_e timestamptz := p_end;
  v_cut timestamptz := now() - interval '7 days';
  v_lim int := least(greatest(coalesce(p_limit, 50), 0), 500);
  v_res jsonb;
begin
  if v_quiet then v_s := v_cut - interval '30 days'; v_e := 'infinity'; end if;
  if v_q is not null then v_pat := public._hq2_like(v_q); end if;

  with m as materialized (
    select f.id, f.ts, f.role, f.person, f.name, f.a, f.b from public.hq_facts f
    where f.ts >= v_s and f.ts < v_e and f.src = 'w' and f.person is not null and (v_area = 'all' or not f.outside)
  ),
  g as materialized (
    select person, count(*) as posts, count(*) filter (where role = 'r') as asked, count(*) filter (where role = 'd') as offered, max(ts) as last_ts
    from m group by person
    having (not v_quiet or (count(*) filter (where ts < v_cut) >= 5 and count(*) filter (where ts >= v_cut) = 0))
       and (p_role is distinct from 'rider' or count(*) filter (where role = 'r') > 0)
       and (p_role is distinct from 'driver' or count(*) filter (where role = 'd') > 0)
       and (v_q is null or bool_or(name ilike v_pat or a ilike v_pat or b ilike v_pat))
  ),
  top as materialized (select * from g order by posts desc, last_ts desc limit v_lim),
  lst as (
    select distinct on (m.person) m.person, m.id, m.name from m join top using (person) order by m.person, m.ts desc, m.id desc
  ),
  rt as (
    select distinct on (z.person) z.person, z.a, z.b from (
      select m.person, m.a, m.b, count(*) as n, max(m.ts) as t from m join top using (person)
      where m.a is not null and m.b is not null group by 1, 2, 3) z
    order by z.person, z.n desc, z.t desc
  )
  select jsonb_build_object(
    'total', (select count(*) from g),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('ref', 'w:' || lst.id, 'name', lst.name, 'posts', top.posts, 'asked', top.asked,
        'offered', top.offered, 'a', rt.a, 'b', rt.b, 'last_ts', top.last_ts) order by top.posts desc, top.last_ts desc)
      from top join lst using (person) left join rt using (person)), '[]'::jsonb)
  ) into v_res;
  return v_res;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_person(p_ref text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  r public.hq_facts%rowtype;
  v_30 timestamptz := now() - interval '30 days';
  v_res jsonb;
begin
  if p_ref is null or p_ref !~ '^[wfp]:[0-9]{1,15}$' then return null; end if;
  select * into r from public.hq_facts where src = left(p_ref, 1) and id = substr(p_ref, 3)::bigint;
  if not found then return null; end if;

  with m as materialized (
    select * from public.hq_facts f where r.person is not null and f.person = r.person
    union all
    select * from public.hq_facts f where r.person is null and f.src = r.src and f.id = r.id
  ),
  s as (
    select min(ts) as first_ts, max(ts) as last_ts,
      count(*) filter (where ts >= v_30) as p30, count(*) filter (where ts >= v_30 and role = 'r') as a30,
      count(*) filter (where ts >= v_30 and role = 'd') as o30,
      count(*) filter (where role = 'r') as ra, count(*) filter (where role = 'd') as da
    from m
  ),
  latest as (select name, platform from m order by ts desc limit 1),
  top as (
    select a, b, count(distinct day) as trips from m where a is not null and b is not null and ts >= v_30
    group by a, b order by 3 desc, max(ts) desc limit 1
  ),
  lp as (select src, id, ts, role, a, b from m order by ts desc limit 20)
  select jsonb_build_object(
    'ref', p_ref, 'name', latest.name,
    'role', case when s.da > s.ra then 'driver' when s.ra > 0 then 'rider' else 'other' end,
    'platform', latest.platform, 'first_ts', s.first_ts, 'last_ts', s.last_ts,
    'posts30', s.p30, 'asked30', s.a30, 'offered30', s.o30,
    'top', (select jsonb_build_object('a', a, 'b', b, 'trips', trips) from top),
    'usual', jsonb_build_object(
      'dows', coalesce((select jsonb_agg(d) from (select extract(dow from coalesce(ride_date, day))::int as d from m group by 1 order by count(*) desc, 1 limit 2) z), '[]'::jsonb),
      'hour', (select extract(hour from ride_time)::int from m where ride_time is not null group by 1 order by count(*) desc, 1 limit 1),
      'seats', (select seats from m where seats is not null group by 1 order by count(*) desc, 1 limit 1),
      'price', (select percentile_disc(0.5) within group (order by price) from m where price is not null)),
    'groups', coalesce((select jsonb_agg(grp) from (select grp from m where grp is not null group by grp order by count(*) desc, grp limit 5) z), '[]'::jsonb),
    'posts', (select jsonb_agg(jsonb_build_object('ref', lp.src || ':' || lp.id, 'ts', lp.ts, 'role', public._hq2_role(lp.role), 'a', lp.a, 'b', lp.b,
        'message', public._hq2_mask(case when lp.src = 'w' then (select original_message from public.extracted_data_01 e where e.id = lp.id)
                                        else (select raw_text from public.muse_ride_posts mp where mp.id = lp.id) end)) order by lp.ts desc) from lp),
    'has_wa', exists (select 1 from m join public.extracted_data_01 e on e.id = m.id where m.src = 'w' and e.sender_number is not null)
  ) into v_res from s, latest;
  return v_res;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_wa(p_ref text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_num text;
begin
  if p_ref ~ '^w:[0-9]{1,15}$' then
    select regexp_replace(trunc(sender_number)::text, '[^0-9]', '', 'g') into v_num
    from public.extracted_data_01 where id = substr(p_ref, 3)::bigint;
  end if;
  return jsonb_build_object('url', case when length(v_num) >= 8 then 'https://wa.me/' || v_num end);
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_lists(p_start timestamp with time zone, p_end timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  select jsonb_build_object(
    'trips', coalesce((select jsonb_agg(jsonb_build_object('name', public._hq2_mask(driver_name), 'a', public._hq2_city(pickup_label), 'b', public._hq2_city(dropoff_label),
        'date', coalesce(dates, (departure_datetime at time zone 'America/Toronto')::date), 'time', to_char(departure_time, 'HH24:MI'),
        'seats', available_seats, 'status', public._hq2_mask(ride_status), 'created_at', created_at) order by created_at desc)
      from (select * from public.driver_routines where created_at >= p_start and created_at < p_end order by created_at desc limit 100) t), '[]'::jsonb),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('name', public._hq2_mask(coalesce(passenger_name_web, passenger_name)),
        'a', public._hq2_city(pickup_label), 'b', public._hq2_city(dropoff_label), 'status', public._hq2_mask(status), 'created_at', created_at) order by created_at desc)
      from (select * from public.passenger_requests where created_at >= p_start and created_at < p_end order by created_at desc limit 100) t), '[]'::jsonb),
    'telegram', coalesce((select jsonb_agg(jsonb_build_object('name', public._hq2_mask(name), 'username', public._hq2_mask(telegram_username),
        'linked', coalesce(whatsapp_number, '') <> '', 'created_at', created_at) order by created_at desc)
      from (select * from public.telegram_users where created_at >= p_start and created_at < p_end order by created_at desc limit 100) t), '[]'::jsonb))
$function$
;
CREATE OR REPLACE FUNCTION public._hq2_search(p_q text, p_area text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET work_mem TO '32MB'
AS $function$
declare
  v_area text := coalesce(p_area, 'ca');
  v_q text := btrim(coalesce(p_q, ''));
  v_pat text;
  v_30 timestamptz := now() - interval '30 days';
  v_today date := (now() at time zone 'America/Toronto')::date;
  v_res jsonb;
begin
  if length(v_q) < 2 then
    return jsonb_build_object('routes', '[]'::jsonb, 'routes_total', 0, 'people', '[]'::jsonb, 'people_total', 0,
      'groups', '[]'::jsonb, 'groups_total', 0, 'posts', '[]'::jsonb, 'posts_total', 0);
  end if;
  v_pat := public._hq2_like(v_q);

  with m as materialized (
    select f.src, f.id, f.ts, f.role, f.person, f.name, f.a, f.b, f.grp from public.hq_facts f
    where f.ts >= v_30 and (v_area = 'all' or not f.outside)
  ),
  rt as materialized (
    select a, b, count(*) as n from m
    where a is not null and b is not null and a <> b and role in ('r','d') and (a ilike v_pat or b ilike v_pat or (a || ' → ' || b) ilike v_pat)
    group by a, b
  ),
  today as (select * from public._hq2_rd(public._hq2_midnight(v_today), public._hq2_midnight(v_today + 1), null, v_area)),
  rtop as (
    select rt.a, rt.b, coalesce(t.riders, 0) as riders, coalesce(t.drivers, 0) as drivers, coalesce(t.short, 0) as short, rt.n
    from rt left join today t on t.a = rt.a and t.b = rt.b
    order by 3 desc, 4 desc, rt.n desc limit 6
  ),
  pk as (select distinct coalesce(person, src || id::text) as k from m where name ilike v_pat),
  pp as materialized (
    select coalesce(m.person, m.src || m.id::text) as k, count(*) as posts, count(*) filter (where role = 'r') as asked,
      count(*) filter (where role = 'd') as offered, max(ts) as last_ts,
      (array_agg(src || ':' || id order by ts desc))[1] as ref, (array_agg(name order by ts desc))[1] as name,
      mode() within group (order by b) as top_b
    from m join pk on pk.k = coalesce(m.person, m.src || m.id::text)
    group by 1
  ),
  gg as materialized (select grp as name, count(*) as posts from m where grp ilike v_pat group by grp),
  hit as materialized (
    select 'w'::text as src, e.id, e.original_message as msg from public.extracted_data_01 e
      where e."D&T of msg" >= v_30 and e.original_message ilike v_pat and (v_q !~ '[0-9]' or public._hq2_mask(e.original_message) ilike v_pat)
    union all
    select left(mp.platform, 1), mp.id, mp.raw_text from public.muse_ride_posts mp
      where ((mp.platform = 'facebook' and mp.posted_at >= v_30) or (mp.platform = 'poparide' and mp.fetched_at >= v_30))
        and mp.raw_text ilike v_pat and (v_q !~ '[0-9]' or public._hq2_mask(mp.raw_text) ilike v_pat)
  ),
  po as materialized (select m.src, m.id, m.ts, m.name, m.role, m.a, m.b, hit.msg from hit join m on m.src = hit.src and m.id = hit.id)
  select jsonb_build_object(
    'routes', coalesce((select jsonb_agg(jsonb_build_object('a', a, 'b', b, 'riders', riders, 'drivers', drivers, 'short', short) order by riders desc, drivers desc, n desc) from rtop), '[]'::jsonb),
    'routes_total', (select count(*) from rt),
    'people', coalesce((select jsonb_agg(jsonb_build_object('ref', ref, 'name', name, 'posts', posts, 'asked', asked, 'offered', offered, 'top_b', top_b) order by posts desc, last_ts desc)
        from (select * from pp order by posts desc, last_ts desc limit 6) z), '[]'::jsonb),
    'people_total', (select count(*) from pp),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'posts', posts) order by posts desc, name)
        from (select * from gg order by posts desc, name limit 5) z), '[]'::jsonb),
    'groups_total', (select count(*) from gg),
    'posts', coalesce((select jsonb_agg(jsonb_build_object('ref', src || ':' || id, 'ts', ts, 'name', name, 'role', public._hq2_role(role), 'a', a, 'b', b, 'message', public._hq2_mask(msg)) order by ts desc)
        from (select * from po order by ts desc limit 8) z), '[]'::jsonb),
    'posts_total', (select count(*) from po)
  ) into v_res;
  return v_res;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_sources()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_today date := (now() at time zone 'America/Toronto')::date;
  v_t0 timestamptz;
  v_res jsonb;
begin
  v_t0 := public._hq2_midnight(v_today);
  with s as materialized (select * from public._hq2_src()),
  d as materialized (select platform, outside, nolocation from public.hq_facts where day = v_today),
  nx as (
    select p.pl,
      (select min(x.finished_at) + interval '24 hours' from public.muse_sweep_runs x
        where x.platform = p.pl and x.status = 'ok' and x.finished_at > now() - interval '24 hours') as next_run,
      (select case when x.status <> 'ok' then public._hq2_mask(x.note) end from public.muse_sweep_runs x
        where x.platform = p.pl order by x.started_at desc limit 1) as note
    from (values ('facebook'), ('poparide')) p(pl)
  )
  select jsonb_build_object(
    'whatsapp', (select jsonb_build_object('last_ts', s.last_ts, 'today', (select count(*) from d where platform = 'whatsapp'), 'late', s.late,
        'groups', (select count(distinct group_name) from public.extracted_data_01 where "D&T of msg" >= now() - interval '24 hours' and group_name <> ''),
        'nolocation', (select count(*) from d where platform = 'whatsapp' and nolocation)) from s where s.platform = 'whatsapp'),
    'facebook', (select jsonb_build_object('last_ts', s.last_ts, 'last_run', s.last_run, 'today', (select count(*) from d where platform = 'facebook'), 'late', s.late,
        'repeats', (select count(*) from public.muse_ride_posts where platform = 'facebook' and fetched_at >= v_t0 and duplicate_of is not null),
        'next_run', nx.next_run) from s join nx on nx.pl = s.platform where s.platform = 'facebook'),
    'poparide', (select jsonb_build_object('last_ts', s.last_ts, 'last_run', s.last_run, 'today', (select count(*) from d where platform = 'poparide'), 'late', s.late,
        'next_run', nx.next_run, 'note', nx.note) from s join nx on nx.pl = s.platform where s.platform = 'poparide'),
    'bot', jsonb_build_object('last_ts', (select max(created_at) from public.bot_agent_log),
        'today', (select count(*) from public.bot_agent_log where created_at >= v_t0)),
    'cache', jsonb_build_object('updated_at', (select max(updated_at) from public.stats_cache where key like 'hq%')),
    'outside', jsonb_build_object('today', (select count(*) from d where outside))
  ) into v_res;
  return v_res;
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_calendar(p_start date, p_end date, p_platforms text[], p_area text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('day', day, 'n', n) order by day), '[]'::jsonb) from (
    select f.day, count(*) as n from public.hq_facts f
    where f.day >= p_start and f.day < p_end and f.platform = any(public._hq2_pl(p_platforms))
      and (coalesce(p_area, 'ca') = 'all' or not f.outside)
    group by f.day) z
$function$
;
CREATE OR REPLACE FUNCTION public._hq2_alerts_get(p_endpoint text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  with s as (select key, "on" as o, value as v from public.hq_alert_settings)
  select jsonb_build_object(
    'settings', jsonb_build_object(
      'short', (select jsonb_build_object('on', o, 'value', v) from s where key = 'short'),
      'quiet', (select jsonb_build_object('on', o) from s where key = 'quiet'),
      'offday', (select jsonb_build_object('on', o, 'value', v) from s where key = 'offday'),
      'morning', (select jsonb_build_object('on', o) from s where key = 'morning'),
      'newroute', (select jsonb_build_object('on', o, 'value', v) from s where key = 'newroute'),
      'quiet_from', (select v from s where key = 'quiet_from'),
      'quiet_to', (select v from s where key = 'quiet_to')),
    'device_on', exists (select 1 from public.notify_subscriptions where wa_id = 'hq' and endpoint = p_endpoint and active),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('title', public._hq2_mask(title), 'body', public._hq2_mask(body), 'created_at', created_at) order by created_at desc)
      from (select title, body, created_at from public.notify_log where wa_id = 'hq' order by created_at desc limit 10) n), '[]'::jsonb))
$function$
;
CREATE OR REPLACE FUNCTION public._hq2_alerts_set(p_key text, p_on boolean, p_value numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  update public.hq_alert_settings set
    "on" = coalesce(p_on, "on"),
    value = case
      when p_value is null then value
      when key in ('quiet_from','quiet_to') then least(greatest(floor(p_value), 0), 23)
      else greatest(p_value, 1) end,
    updated_at = now()
  where key = p_key;
  return public._hq2_alerts_get(null);
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_alerts_device(p_endpoint text, p_p256dh text, p_auth text, p_on boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if coalesce(p_endpoint, '') = '' then return jsonb_build_object('ok', false); end if;
  if coalesce(p_on, false) then
    if coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then return jsonb_build_object('ok', false); end if;
    insert into public.notify_subscriptions (wa_id, endpoint, p256dh, auth, active)
    values ('hq', p_endpoint, p_p256dh, p_auth, true)
    on conflict (wa_id, endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, active = true, off_reason = null;
  else
    update public.notify_subscriptions set active = false, off_reason = 'user' where wa_id = 'hq' and endpoint = p_endpoint;
  end if;
  return jsonb_build_object('ok', true);
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_alerts()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_local timestamp := now() at time zone 'America/Toronto';
  v_today date; v_hour int; v_from int; v_to int; v_quiet boolean;
  v_on boolean; v_val numeric; v_sent int := 0; v_n int; v_room int; v_key text;
  v_now jsonb; v_total numeric; v_usual numeric;
  r record;
begin
  if not exists (select 1 from public.notify_subscriptions where wa_id = 'hq' and active) then return 0; end if;
  v_today := v_local::date;
  v_hour := extract(hour from v_local)::int;
  select value::int into v_from from public.hq_alert_settings where key = 'quiet_from';
  select value::int into v_to from public.hq_alert_settings where key = 'quiet_to';
  v_from := coalesce(v_from, 23); v_to := coalesce(v_to, 7);
  v_quiet := case when v_from > v_to then v_hour >= v_from or v_hour < v_to else v_hour >= v_from and v_hour < v_to end;

  -- morning summary at 08:00, even inside quiet hours
  select "on" into v_on from public.hq_alert_settings where key = 'morning';
  if v_on and v_hour = 8 then
    v_now := public._hq2_now(v_today - 1, null, 'ca');
    if (public.notify_send('hq', 'hq_morning', 'Morning summary',
          format('Yesterday: %s posts, %s riders, %s drivers. %s riders short of a seat.',
            v_now->'today'->>'total', v_now->'today'->>'riders', v_now->'today'->>'drivers', v_now->'short'->>'now'),
          '/admin', 'hq:morning:' || v_today)->>'sent')::boolean then v_sent := v_sent + 1; end if;
  end if;

  if v_quiet then return v_sent; end if;

  select "on", value into v_on, v_val from public.hq_alert_settings where key = 'short';
  if v_on then
    select count(*) into v_n from public.notify_log
      where wa_id = 'hq' and kind = 'hq_short' and created_at >= public._hq2_midnight(v_today);
    v_room := least(3, 6 - v_n);
    for r in select x.a, x.b, x.drivers, x.short from public._hq2_rd(public._hq2_midnight(v_today), public._hq2_midnight(v_today + 1), null, 'ca') x
             where x.short >= coalesce(v_val, 8)
               and not exists (select 1 from public.notify_log l where l.dedupe_key = 'hq:short:' || x.a || ':' || x.b || ':' || v_today)
             order by x.short desc, x.a, x.b limit greatest(v_room, 0)
    loop
      if (public.notify_send('hq', 'hq_short', format('%s riders need a seat to %s', r.short, r.b),
            format('%s → %s. %s today. Tap to get drivers.', r.a, r.b,
              case r.drivers when 0 then 'No drivers' when 1 then 'Only 1 driver' else 'Only ' || r.drivers || ' drivers' end),
            '/admin#route/' || public._hq2_urlenc(r.a) || '/' || public._hq2_urlenc(r.b),
            'hq:short:' || r.a || ':' || r.b || ':' || v_today)->>'sent')::boolean then v_sent := v_sent + 1; end if;
    end loop;
  end if;

  select "on" into v_on from public.hq_alert_settings where key = 'quiet';
  if v_on then
    -- the dedupe stamp is the time that makes the source late: last post (WhatsApp) or last good sweep
    for r in select s.platform, coalesce(case when s.platform = 'whatsapp' then s.last_ts else s.last_run end, s.last_ts) as stamp
             from public._hq2_src() s where s.late
    loop
      v_key := case r.platform when 'whatsapp' then 'WhatsApp' when 'facebook' then 'Facebook' else 'Poparide' end;
      if (public.notify_send('hq', 'hq_quiet', v_key || ' has gone quiet',
            coalesce('Nothing new since ' || to_char(r.stamp at time zone 'America/Toronto', 'Mon FMDD, FMHH12:MI AM') || '.', 'Nothing received.'),
            '/admin', 'hq:quiet:' || r.platform || ':' || coalesce(extract(epoch from r.stamp)::bigint::text, 'none'))->>'sent')::boolean then v_sent := v_sent + 1; end if;
    end loop;
  end if;

  select "on", value into v_on, v_val from public.hq_alert_settings where key = 'offday';
  if v_on and v_hour >= 12 and not exists (select 1 from public.notify_log where dedupe_key = 'hq:offday:' || v_today) then
    v_now := public._hq2_now(v_today, null, 'ca');
    v_total := (v_now->'today'->>'total')::numeric;
    v_usual := (v_now->'usual'->>'total')::numeric;
    if v_usual > 0 and abs(v_total - v_usual) * 100 / v_usual >= coalesce(v_val, 30) then
      if (public.notify_send('hq', 'hq_offday',
            case when v_total > v_usual then 'Today is busier than usual' else 'Today is quieter than usual' end,
            format('%s posts so far, usual by now is %s.', v_total, v_usual),
            '/admin', 'hq:offday:' || v_today)->>'sent')::boolean then v_sent := v_sent + 1; end if;
    end if;
  end if;

  select "on", value into v_on, v_val from public.hq_alert_settings where key = 'newroute';
  if v_on then
    for r in select x.a, x.b, x.riders from public._hq2_rd(public._hq2_midnight(v_today), public._hq2_midnight(v_today + 1), null, 'ca') x
             where x.riders >= coalesce(v_val, 3)
               and not exists (select 1 from public.hq_facts f where f.a = x.a and f.b = x.b and not f.outside
                     and f.ts >= public._hq2_midnight(v_today - 14) and f.ts < public._hq2_midnight(v_today))
               and not exists (select 1 from public.notify_log l where l.dedupe_key = 'hq:newroute:' || x.a || ':' || x.b)
             order by x.riders desc, x.a, x.b limit 3
    loop
      if (public.notify_send('hq', 'hq_newroute', format('New route: %s → %s', r.a, r.b), format('%s riders asked today.', r.riders),
            '/admin#route/' || public._hq2_urlenc(r.a) || '/' || public._hq2_urlenc(r.b),
            'hq:newroute:' || r.a || ':' || r.b)->>'sent')::boolean then v_sent := v_sent + 1; end if;
    end loop;
  end if;

  return v_sent;
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_now(p_day date, p_pass text, p_platforms text[] DEFAULT NULL::text[], p_area text DEFAULT 'ca'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_now(p_day, p_platforms, p_area);
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_summary(p_start timestamp with time zone, p_end timestamp with time zone, p_pass text, p_platforms text[] DEFAULT NULL::text[], p_area text DEFAULT 'ca'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_summary(p_start, p_end, p_platforms, p_area);
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_routes(p_start timestamp with time zone, p_end timestamp with time zone, p_pass text, p_platforms text[] DEFAULT NULL::text[], p_area text DEFAULT 'ca'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_routes(p_start, p_end, p_platforms, p_area);
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_route(p_a text, p_b text, p_start timestamp with time zone, p_end timestamp with time zone, p_pass text, p_platforms text[] DEFAULT NULL::text[], p_area text DEFAULT 'ca'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_route(p_a, p_b, p_start, p_end, p_platforms, p_area);
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_feed(p_start timestamp with time zone, p_end timestamp with time zone, p_pass text, p_platforms text[] DEFAULT NULL::text[], p_area text DEFAULT 'ca'::text, p_role text DEFAULT NULL::text, p_only text[] DEFAULT NULL::text[], p_leaves text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_limit integer DEFAULT 40, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_feed(p_start, p_end, p_platforms, p_area, p_role, p_only, p_leaves, p_search, p_limit, p_offset);
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_ride(p_ref text, p_pass text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_ride(p_ref);
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_people(p_start timestamp with time zone, p_end timestamp with time zone, p_pass text, p_role text DEFAULT NULL::text, p_quiet boolean DEFAULT false, p_area text DEFAULT 'ca'::text, p_search text DEFAULT NULL::text, p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_people(p_start, p_end, p_role, p_quiet, p_area, p_search, p_limit);
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_person(p_ref text, p_pass text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_person(p_ref);
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_wa(p_ref text, p_pass text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_wa(p_ref);
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_lists(p_start timestamp with time zone, p_end timestamp with time zone, p_pass text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_lists(p_start, p_end);
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_search(p_q text, p_pass text, p_area text DEFAULT 'ca'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_search(p_q, p_area);
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_sources(p_pass text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_sources();
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_calendar(p_start date, p_end date, p_pass text, p_platforms text[] DEFAULT NULL::text[], p_area text DEFAULT 'ca'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_calendar(p_start, p_end, p_platforms, p_area);
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_alerts_get(p_pass text, p_endpoint text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_alerts_get(p_endpoint);
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_alerts_set(p_pass text, p_key text, p_on boolean, p_value numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_alerts_set(p_key, p_on, p_value);
end $function$
;
CREATE OR REPLACE FUNCTION public.hq2_alerts_device(p_pass text, p_endpoint text, p_p256dh text, p_auth text, p_on boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ begin
  if not public.hq_check(p_pass) then raise exception 'unauthorized' using errcode='P0001'; end if;
  return public._hq2_alerts_device(p_endpoint, p_p256dh, p_auth, p_on);
end $function$
;
CREATE OR REPLACE FUNCTION public._hq2_sync_wide()
 RETURNS integer
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ select public._hq2_upsert(now() - interval '2 days', 'infinity') $function$
;

revoke all on function
  public._hq2_mask(text),
  public._hq2_city(text),
  public._hq2_midnight(date),
  public._hq2_pl(text[]),
  public._hq2_role(character),
  public._hq2_like(text),
  public._hq2_segkm(double precision,double precision,double precision,double precision,double precision,double precision),
  public._hq2_urlenc(text),
  public._hq2_rows(timestamp with time zone,timestamp with time zone),
  public._hq2_upsert(timestamp with time zone,timestamp with time zone),
  public._hq2_outside_refresh(),
  public._hq2_sync(),
  public._hq2_nightly(),
  public._hq2_rd(timestamp with time zone,timestamp with time zone,text[],text),
  public._hq2_rd1(text,text,timestamp with time zone,timestamp with time zone,text[],text),
  public._hq2_prev(timestamp with time zone,timestamp with time zone),
  public._hq2_cityxy(),
  public._hq2_src(),
  public._hq2_now(date,text[],text),
  public._hq2_summary_calc(timestamp with time zone,timestamp with time zone,text[],text),
  public._hq2_routes_calc(timestamp with time zone,timestamp with time zone,text[],text),
  public._hq2_cached(text,timestamp with time zone,timestamp with time zone,text[],text),
  public._hq2_summary(timestamp with time zone,timestamp with time zone,text[],text),
  public._hq2_routes(timestamp with time zone,timestamp with time zone,text[],text),
  public._hq2_cache_refresh(),
  public._hq2_route(text,text,timestamp with time zone,timestamp with time zone,text[],text),
  public._hq2_feed(timestamp with time zone,timestamp with time zone,text[],text,text,text[],text,text,integer,integer),
  public._hq2_ride(text),
  public._hq2_people(timestamp with time zone,timestamp with time zone,text,boolean,text,text,integer),
  public._hq2_person(text),
  public._hq2_wa(text),
  public._hq2_lists(timestamp with time zone,timestamp with time zone),
  public._hq2_search(text,text),
  public._hq2_sources(),
  public._hq2_calendar(date,date,text[],text),
  public._hq2_alerts_get(text),
  public._hq2_alerts_set(text,boolean,numeric),
  public._hq2_alerts_device(text,text,text,boolean),
  public._hq2_alerts(),
  public._hq2_sync_wide()
  from public, anon, authenticated;

revoke all on function public.hq2_now(date,text,text[],text) from public;
grant execute on function public.hq2_now(date,text,text[],text) to anon, authenticated, service_role;
revoke all on function public.hq2_summary(timestamp with time zone,timestamp with time zone,text,text[],text) from public;
grant execute on function public.hq2_summary(timestamp with time zone,timestamp with time zone,text,text[],text) to anon, authenticated, service_role;
revoke all on function public.hq2_routes(timestamp with time zone,timestamp with time zone,text,text[],text) from public;
grant execute on function public.hq2_routes(timestamp with time zone,timestamp with time zone,text,text[],text) to anon, authenticated, service_role;
revoke all on function public.hq2_route(text,text,timestamp with time zone,timestamp with time zone,text,text[],text) from public;
grant execute on function public.hq2_route(text,text,timestamp with time zone,timestamp with time zone,text,text[],text) to anon, authenticated, service_role;
revoke all on function public.hq2_feed(timestamp with time zone,timestamp with time zone,text,text[],text,text,text[],text,text,integer,integer) from public;
grant execute on function public.hq2_feed(timestamp with time zone,timestamp with time zone,text,text[],text,text,text[],text,text,integer,integer) to anon, authenticated, service_role;
revoke all on function public.hq2_ride(text,text) from public;
grant execute on function public.hq2_ride(text,text) to anon, authenticated, service_role;
revoke all on function public.hq2_people(timestamp with time zone,timestamp with time zone,text,text,boolean,text,text,integer) from public;
grant execute on function public.hq2_people(timestamp with time zone,timestamp with time zone,text,text,boolean,text,text,integer) to anon, authenticated, service_role;
revoke all on function public.hq2_person(text,text) from public;
grant execute on function public.hq2_person(text,text) to anon, authenticated, service_role;
revoke all on function public.hq2_wa(text,text) from public;
grant execute on function public.hq2_wa(text,text) to anon, authenticated, service_role;
revoke all on function public.hq2_lists(timestamp with time zone,timestamp with time zone,text) from public;
grant execute on function public.hq2_lists(timestamp with time zone,timestamp with time zone,text) to anon, authenticated, service_role;
revoke all on function public.hq2_search(text,text,text) from public;
grant execute on function public.hq2_search(text,text,text) to anon, authenticated, service_role;
revoke all on function public.hq2_sources(text) from public;
grant execute on function public.hq2_sources(text) to anon, authenticated, service_role;
revoke all on function public.hq2_calendar(date,date,text,text[],text) from public;
grant execute on function public.hq2_calendar(date,date,text,text[],text) to anon, authenticated, service_role;
revoke all on function public.hq2_alerts_get(text,text) from public;
grant execute on function public.hq2_alerts_get(text,text) to anon, authenticated, service_role;
revoke all on function public.hq2_alerts_set(text,text,boolean,numeric) from public;
grant execute on function public.hq2_alerts_set(text,text,boolean,numeric) to anon, authenticated, service_role;
revoke all on function public.hq2_alerts_device(text,text,text,text,boolean) from public;
grant execute on function public.hq2_alerts_device(text,text,text,text,boolean) to anon, authenticated, service_role;

-- first load (run in date chunks if it hits a statement timeout)
select public._hq2_outside_refresh();
select public._hq2_upsert('2026-06-05 00:00-04', '2026-09-01 00:00-04');
select public._hq2_upsert('2026-09-01 00:00-04', '2026-11-01 00:00-04');
select public._hq2_upsert('2026-11-01 00:00-04', 'infinity');
analyze public.hq_facts;
select public._hq2_cache_refresh();

select cron.schedule('hq2-sync', '30 seconds', $$set statement_timeout='25s'; select public._hq2_sync();$$);
select cron.schedule('hq2-sync-wide', '7,22,37,52 * * * *', $$set statement_timeout='60s'; select public._hq2_sync_wide();$$);
select cron.schedule('hq2-nightly', '20 8 * * *', $$set statement_timeout='300s'; select public._hq2_nightly();$$);
select cron.schedule('hq2-alerts', '*/5 * * * *', $$set statement_timeout='60s'; select public._hq2_alerts();$$);
select cron.schedule('hq2-cache', '5,25,45 * * * *', $$set statement_timeout='120s'; select public._hq2_cache_refresh();$$);
