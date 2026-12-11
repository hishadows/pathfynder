# rides/routes.json

Data for the city-to-city route pages (`/rides` and `/rides/<from>-to-<to>`), built by `scripts/build-rides.mjs`.

- `cities`: name -> `lat`, `lng` (used for the "about N km apart" line and the live-rides search).
- `routes`: directed routes (`from`, `to`) with `posts` = ride posts seen on that route in the 180 days before `generated`.
- Nothing else is invented: distance is straight-line (haversine) rounded to the nearest 5 km; the post count is shown as "N+" (rounded down to the nearest 50 when 100 or more).

## How the counts were generated

Counts from `muse_ride_posts` (`origin_city` / `destination_city`) plus `extracted_data_01` (`pickup_place_name` / `dropoff_place_name`), Ontario only, last 180 days, using the first comma-separated part as the city name. Regenerate monthly and update `generated`.

SQL used (Supabase, read-only). Keep pairs with 200+ posts, skip neighbourhoods (e.g. Doon), add the city coords from `places`:

```sql
with m as (select split_part(origin_city,',',1) a, split_part(destination_city,',',1) b, origin_city oc
  from muse_ride_posts where posted_at > now()-interval '180 days' and origin_city is not null and destination_city is not null),
w as (select split_part(pickup_place_name,',',1) a, split_part(dropoff_place_name,',',1) b
  from extracted_data_01 where "D&T of msg" > now()-interval '180 days'
  and pickup_place_name ilike '%Ontario%' and dropoff_place_name ilike '%Ontario%'),
x as (select trim(a) a, trim(b) b from m where oc ilike '%Ontario%' or oc not like '%,%'
  union all select trim(a), trim(b) from w)
select a, b, count(*) posts from x where a<>b group by 1,2 having count(*)>=200 order by posts desc;
```

## Build

`node scripts/build-rides.mjs --check` validates the file. `build.sh` runs `node scripts/build-rides.mjs public` after the blog build.
