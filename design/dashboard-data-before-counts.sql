-- Rollback: dashboard_data(text) as it was before migration dashboard_data_counts (2026-12-08)
CREATE OR REPLACE FUNCTION public.dashboard_data(p_pass text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if p_pass is null or not exists (
    select 1 from public.dashboard_auth
    where pass_hash = encode(sha256(convert_to(p_pass,'UTF8')),'hex')) then
    raise exception 'forbidden';
  end if;
  return jsonb_build_object(
    'rides', coalesce((select jsonb_agg(jsonb_build_object(
        'driver_name', d.driver_name, 'ride_status', d.ride_status, 'pickup_label', d.pickup_label,
        'dropoff_label', d.dropoff_label, 'departure_time', d.departure_time, 'dates', d.dates,
        'available_seats', d.available_seats, 'platform', d.platform, 'created_at', d.created_at)
        order by d.created_at desc) from public.driver_routines d), '[]'::jsonb),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object(
        'passenger_name_web', b.passenger_name_web, 'passenger_name', b.passenger_name, 'status', b.status,
        'pickup_label', b.pickup_label, 'dropoff_label', b.dropoff_label, 'created_at', b.created_at)
        order by b.created_at desc)
        from (select * from public.passenger_requests order by created_at desc limit 50) b), '[]'::jsonb),
    'tg_users', coalesce((select jsonb_agg(jsonb_build_object(
        'name', u.name, 'telegram_username', u.telegram_username,
        'whatsapp_masked', public.tg_phone_label(u.whatsapp_number), 'created_at', u.created_at)
        order by u.created_at desc) from public.telegram_users u), '[]'::jsonb));
end $function$;
