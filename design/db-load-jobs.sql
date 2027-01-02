-- 2027-01-02: reduce scheduled-job load on the overloaded live DB (connection timeouts, HQ login failing).
-- Runs pg_cron jobs less often and trims stats_cache_refresh() to the landing_stats block only.
-- Rollback: design/db-load-jobs-rollback.sql
-- Applied live 2027-01-02.

-- Step 1: job schedules
select cron.alter_job(4, schedule := '12,32,52 * * * *', command := $$set statement_timeout='60s'; select public.stats_cache_refresh();$$);  -- pf-stats-cache
select cron.alter_job(5, schedule := '*/2 * * * *');      -- hq2-sync
select cron.alter_job(9, schedule := '22 * * * *');       -- hq2-sync-wide
select cron.alter_job(7, schedule := '*/10 * * * *');     -- hq2-alerts

-- Step 2: migration stats_cache_only_landing
CREATE OR REPLACE FUNCTION public.stats_cache_refresh()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET statement_timeout TO '60s'
AS $function$
declare v jsonb;
begin
  begin
    v := public._calc_landing_stats();
    insert into public.stats_cache(key,data,updated_at) values ('landing_stats',v,now())
      on conflict (key) do update set data=excluded.data, updated_at=excluded.updated_at;
  exception when others then raise warning 'stats_cache landing_stats: %', sqlerrm; end;
end;
$function$;
