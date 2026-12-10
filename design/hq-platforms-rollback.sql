-- Rollback for migrations hq_platforms, hq_platforms_calc_perf, hq_platforms_single_caches.
-- The migrations were purely additive (new functions + one new index); old functions were never touched
-- except stats_cache_refresh (same signature, extended). Rolling back = drop the new objects and
-- restore the previous stats_cache_refresh.

-- 1) restore previous stats_cache_refresh (without the hq_insights_all_v2* blocks)
CREATE OR REPLACE FUNCTION public.stats_cache_refresh()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET statement_timeout TO '120s'
AS $function$
declare v jsonb;
begin
  begin
    v := public._calc_landing_stats();
    insert into public.stats_cache(key,data,updated_at) values ('landing_stats',v,now())
      on conflict (key) do update set data=excluded.data, updated_at=excluded.updated_at;
  exception when others then raise warning 'stats_cache landing_stats: %', sqlerrm; end;
  begin
    select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into v from public._calc_demand_signals() t;
    insert into public.stats_cache(key,data,updated_at) values ('demand_signals',v,now())
      on conflict (key) do update set data=excluded.data, updated_at=excluded.updated_at;
  exception when others then raise warning 'stats_cache demand_signals: %', sqlerrm; end;
  begin
    select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into v from public._calc_top_corridors(50) t;
    insert into public.stats_cache(key,data,updated_at) values ('top_corridors',v,now())
      on conflict (key) do update set data=excluded.data, updated_at=excluded.updated_at;
  exception when others then raise warning 'stats_cache top_corridors: %', sqlerrm; end;
  begin
    select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into v from public._calc_top_groups(50) t;
    insert into public.stats_cache(key,data,updated_at) values ('top_groups',v,now())
      on conflict (key) do update set data=excluded.data, updated_at=excluded.updated_at;
  exception when others then raise warning 'stats_cache top_groups: %', sqlerrm; end;
  begin
    select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into v from public._calc_hourly_activity() t;
    insert into public.stats_cache(key,data,updated_at) values ('hourly_activity',v,now())
      on conflict (key) do update set data=excluded.data, updated_at=excluded.updated_at;
  exception when others then raise warning 'stats_cache hourly_activity: %', sqlerrm; end;
  begin
    v := public._calc_hq_insights((timestamp '2026-06-05 00:00:00' at time zone 'America/Toronto'), now());
    insert into public.stats_cache(key,data,updated_at) values ('hq_insights_all',v,now())
      on conflict (key) do update set data=excluded.data, updated_at=excluded.updated_at;
  exception when others then raise warning 'stats_cache hq_insights_all: %', sqlerrm; end;
end;
$function$;

-- 2) drop the new functions, index and cache rows
drop function if exists public.get_feed_v2(timestamptz, timestamptz, text, text, int, int, text, text[]);
drop function if exists public.hq_insights_v2(timestamptz, timestamptz, text, text[]);
drop function if exists public._calc_hq_insights_v2(timestamptz, timestamptz, text[]);
drop function if exists public._hq_posts(timestamptz, timestamptz, text[]);
drop index if exists public.muse_ride_posts_platform_posted_idx;
delete from public.stats_cache where key like 'hq_insights_all_v2%';
