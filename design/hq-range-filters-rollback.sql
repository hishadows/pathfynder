-- Rollback for migration hq_range_filters
drop function if exists public.hq_range_stats(timestamptz, timestamptz, text);
drop function if exists public.dashboard_data(text, timestamptz, timestamptz);
drop index if exists public.idx_extracted_data_01_msg_ts;
