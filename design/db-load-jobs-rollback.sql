-- Rollback for design/db-load-jobs.sql (2027-01-02).
-- Original public.stats_cache_refresh() as read from the live DB, then the original job schedules/commands.

CREATE OR REPLACE FUNCTION public.stats_cache_refresh()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET statement_timeout TO '120s'
AS $function$
declare v jsonb; pl text;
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
  begin
    v := public._calc_hq_insights_v2((timestamp '2026-06-05 00:00:00' at time zone 'America/Toronto'), now(), null);
    insert into public.stats_cache(key,data,updated_at) values ('hq_insights_all_v2',v,now())
      on conflict (key) do update set data=excluded.data, updated_at=excluded.updated_at;
  exception when others then raise warning 'stats_cache hq_insights_all_v2: %', sqlerrm; end;
  foreach pl in array array['whatsapp','facebook','poparide'] loop
    begin
      v := public._calc_hq_insights_v2((timestamp '2026-06-05 00:00:00' at time zone 'America/Toronto'), now(), array[pl]);
      insert into public.stats_cache(key,data,updated_at) values ('hq_insights_all_v2_' || pl,v,now())
        on conflict (key) do update set data=excluded.data, updated_at=excluded.updated_at;
    exception when others then raise warning 'stats_cache hq_insights_all_v2_%: %', pl, sqlerrm; end;
  end loop;
end;
$function$;

select cron.alter_job(4, schedule := '*/10 * * * *', command := $$set statement_timeout='120s'; select public.stats_cache_refresh();$$);  -- pf-stats-cache
select cron.alter_job(5, schedule := '30 seconds');           -- hq2-sync
select cron.alter_job(9, schedule := '7,22,37,52 * * * *');   -- hq2-sync-wide
select cron.alter_job(7, schedule := '*/5 * * * *');          -- hq2-alerts
