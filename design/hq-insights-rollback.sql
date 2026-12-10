-- Rollback for migrations hq_insights + hq_insights_cache

-- 1) restore stats_cache_refresh() to its definition before hq_insights_cache
create or replace function public.stats_cache_refresh()
returns void
language plpgsql
security definer
set search_path to 'public', 'extensions'
set statement_timeout to '120s'
as $function$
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
end;
$function$;

-- 2) drop the cached key, the internal calc and the RPC
delete from public.stats_cache where key = 'hq_insights_all';
drop function if exists public.hq_insights(timestamptz, timestamptz, text);
drop function if exists public._calc_hq_insights(timestamptz, timestamptz);
