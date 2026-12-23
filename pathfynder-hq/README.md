# Pathy HQ

The founder's dashboard for Pathfynder, served at pathfynder.ca/admin. React, TypeScript and Vite.
Screens: Now, Routes, Rides, People, Trends, Sources, Settings and search, built for a phone and a computer.
All times are Toronto time.

## Run

```bash
npm install
npm run dev       # http://localhost:5173/admin.html
npm run build     # type check and build into dist/
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env`. Add `?mock=1` to the dev address to use
sample data (passphrase `sample`); `&state=quiet|empty|error|loading` shows those situations.

## Data

The browser reads only through the `hq2_*` functions and `hq_check` in Supabase, each of which checks the
passphrase. The passphrase is kept in `sessionStorage`. Phone numbers never reach the page, except the
WhatsApp link fetched when a WhatsApp button is tapped.

The SQL is in `../design/hq2-rpcs.sql`.
