#!/usr/bin/env node
// Pathfynder city-to-city route pages. No network. rides/routes.json -> static HTML.
// Usage:  node scripts/build-rides.mjs [outDir]   (default: public)
//         node scripts/build-rides.mjs --check    (validate routes.json only; exit 1 if invalid)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = path.join(ROOT, 'rides', 'routes.json');
const SITE = 'https://www.pathfynder.ca';
const BOT_NUMBER = '916356600421'; // Pathfynder's own WhatsApp bot (used in the link only, never shown as text)
const SUPABASE_URL = 'https://omussxfyrztjahbdrrpi.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9tdXNzeGZ5cnp0amFoYmRycnBpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA0MjI1NjAsImV4cCI6MjA5NTk5ODU2MH0.ySigym7uOaFIQm01nErPfn4kE6j4MOVKoNntt_Mosak';

const args = process.argv.slice(2);
const CHECK = args.includes('--check');
const OUT_DIR = path.resolve(args.find((a) => !a.startsWith('--')) || 'public');

// Regions (hand-written for the 15 cities in routes.json)
const REGION = {
  'Niagara Falls': 'niagara', 'St. Catharines': 'niagara', 'Welland': 'niagara', 'Niagara-on-the-Lake': 'niagara',
  'Brampton': 'gta', 'Mississauga': 'gta', 'Toronto': 'gta',
  'Kitchener': 'waterloo', 'Cambridge': 'waterloo',
  'Windsor': 'essex', 'Leamington': 'essex',
  'Hamilton': 'hamilton', 'Brantford': 'hamilton',
};
const REGION_NAME = {
  niagara: 'Niagara Region', gta: 'the Greater Toronto Area', waterloo: 'Waterloo Region',
  essex: 'Windsor-Essex', hamilton: 'the Hamilton-Brantford area',
};

// ---------- helpers ----------
const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const jsonLd = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c').split(String.fromCharCode(0x2028)).join('\\u2028').split(String.fromCharCode(0x2029)).join('\\u2029');
const slugify = (s) => String(s).toLowerCase().replace(/\./g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const routeSlug = (r) => `${slugify(r.from)}-to-${slugify(r.to)}`;
const routeUrl = (r) => `${SITE}/rides/${routeSlug(r)}`;
const fmtNum = (n) => n.toLocaleString('en-CA');
const exploreHref = (r) => `/explore?from=${encodeURIComponent(r.from)}&to=${encodeURIComponent(r.to)}`;
const botHref = (r) => `https://wa.me/${BOT_NUMBER}?text=${encodeURIComponent(`Hi, I want to post a ride from ${r.from} to ${r.to}`)}`;

function haversineKm(a, b) {
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const roundKm = (km) => Math.max(5, Math.round(km / 5) * 5);
function postCountLabel(n) {
  if (n >= 100) return `${fmtNum(Math.floor(n / 50) * 50)}+`;
  return fmtNum(n);
}

// ---------- load + validate ----------
function load() {
  const errors = [];
  let data;
  try { data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch (e) { return { errors: ['rides/routes.json: ' + e.message] }; }
  if (!data || typeof data.cities !== 'object' || !Array.isArray(data.routes)) return { errors: ['routes.json needs "cities" (object) and "routes" (array)'] };
  for (const [name, c] of Object.entries(data.cities)) {
    if (!c || !Number.isFinite(c.lat) || !Number.isFinite(c.lng)) errors.push(`city "${name}" needs numeric lat and lng`);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slugify(name))) errors.push(`city "${name}" gives an invalid slug`);
  }
  const seen = new Set();
  data.routes.forEach((r, i) => {
    if (!r || typeof r.from !== 'string' || typeof r.to !== 'string') return errors.push(`routes[${i}] needs from and to`);
    if (!data.cities[r.from]) errors.push(`routes[${i}] unknown city "${r.from}"`);
    if (!data.cities[r.to]) errors.push(`routes[${i}] unknown city "${r.to}"`);
    if (r.from === r.to) errors.push(`routes[${i}] from and to are the same`);
    if (!Number.isInteger(r.posts) || r.posts < 0) errors.push(`routes[${i}] posts must be a non-negative integer`);
    const s = routeSlug(r);
    if (seen.has(s)) errors.push(`duplicate route ${s}`);
    seen.add(s);
  });
  return { data, errors };
}

// ---------- templates ----------
const CSS = `
:root{--hdr:#008069;--hdr-t:#fff;--cta:#25D366;--bg:#F0F2F5;--card:#fff;--text:#111B21;--sec:#667781;--line:#E9EDEF;--accent:#008069;--chip:#E7F6F1;--chip-t:#006B57;--skel:#E9EDEF}
@media(prefers-color-scheme:dark){:root{--hdr:#202C33;--bg:#0B141A;--card:#202C33;--text:#E9EDEF;--sec:#8696A0;--line:#2A3942;--accent:#00A884;--chip:#0B3B33;--chip-t:#7FE0C9;--skel:#2A3942}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:17px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
a{color:var(--accent)}
.hdr{position:sticky;top:0;z-index:10;background:var(--hdr);color:var(--hdr-t)}
.hdr-in{max-width:960px;margin:0 auto;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px}
.brand{display:flex;align-items:center;gap:8px;color:#fff;text-decoration:none;font-weight:700;font-size:18px}
.brand img{width:30px;height:30px;border-radius:8px;object-fit:cover}
.nav{display:flex;gap:4px;align-items:center}
.nav a{color:#fff;text-decoration:none;font-size:14px;font-weight:600;padding:8px 10px;border-radius:8px;opacity:.92}
.nav a:hover{background:rgba(255,255,255,.14)}
.nav a{white-space:nowrap}
@media(max-width:420px){.nav a{padding:8px 6px;font-size:13.5px}.brand{font-size:17px}}
.wrap{max-width:720px;margin:0 auto;padding:18px 16px 40px}
.wrap.wide{max-width:960px}
.crumbs{font-size:13.5px;color:var(--sec);margin:0 0 6px}
.crumbs a{color:var(--sec)}
h1{font-size:28px;line-height:1.2;margin:8px 0 8px;letter-spacing:-.3px}
h2{font-size:21px;line-height:1.3;margin:0 0 10px}
.sub{color:var(--sec);margin:0 0 18px;font-size:16px}
.actions{display:flex;flex-direction:column;gap:10px;margin:0 0 26px}
.btn{display:block;text-align:center;background:var(--cta);color:#06310f;font-weight:700;text-decoration:none;padding:14px 24px;border-radius:999px;font-size:16px}
.btn.sec{background:var(--card);color:var(--accent);border:1.5px solid var(--accent)}
.sec-blk{margin:0 0 28px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px}
.rides{display:grid;gap:10px}
.ride{display:flex;align-items:center;gap:12px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;text-decoration:none;color:var(--text);min-height:64px}
.ride:hover{border-color:var(--accent)}
.ride .when{flex:none;min-width:84px;font-size:14px;line-height:1.3}
.ride .when b{display:block;font-size:17px}
.ride .rt{flex:1;min-width:0;font-size:14.5px;line-height:1.35;overflow-wrap:anywhere}
.ride .price{flex:none;font-weight:700;font-size:15px}
.tag{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.3px;text-transform:uppercase;padding:2px 8px;border-radius:999px;background:var(--chip);color:var(--chip-t);margin-bottom:3px}
.skel{height:64px;border-radius:12px;background:var(--skel);animation:pulse 1.2s ease-in-out infinite}
@keyframes pulse{50%{opacity:.5}}
.empty{color:var(--sec);font-size:15px;margin:0}
.live-more{display:inline-block;margin-top:10px;font-weight:600;font-size:15px}
.faq h3{font-size:17px;margin:16px 0 4px}
.faq p{margin:0}
.links{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.links a{display:inline-block;background:var(--card);border:1px solid var(--line);color:var(--text);text-decoration:none;font-size:14.5px;padding:8px 14px;border-radius:999px}
.links a:hover{border-color:var(--accent)}
.links small{color:var(--sec)}
.grp{margin:0 0 22px}
.grp h2{font-size:18px;margin:0 0 2px}
.grp .rg{color:var(--sec);font-size:13.5px;margin:0 0 8px}
.ftr{background:var(--card);border-top:1px solid var(--line);color:var(--sec);font-size:13px}
.ftr-in{max-width:960px;margin:0 auto;padding:18px 16px;display:flex;flex-wrap:wrap;gap:8px 16px;justify-content:space-between}
.ftr a{color:var(--sec)}
@media(min-width:700px){h1{font-size:34px}.actions{flex-direction:row}.btn{padding:14px 28px}}
`;

const header = () => `<header class="hdr"><div class="hdr-in"><a class="brand" href="/"><img src="/logo.png" alt="" width="30" height="30">Pathfynder</a><nav class="nav" aria-label="Main"><a href="/rides">Routes</a><a href="/blog">Blog</a><a href="/explore">Find a ride</a></nav></div></header>`;
const footer = () => `<footer class="ftr"><div class="ftr-in"><span>&copy; Pathfynder Car Pool Inc.</span><span><a href="/rides">Routes</a> &middot; <a href="/blog">Blog</a> &middot; <a href="/terms">Terms</a> &middot; <a href="/privacy">Privacy</a></span></div></footer>`;

function head({ title, description, canonical, ld = [] }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta name="theme-color" content="#008069">
<link rel="icon" type="image/jpeg" href="/logo.png">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title.replace(/ \| Pathfynder$/, ''))}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${SITE}/api/og">
<meta property="og:site_name" content="Pathfynder">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title.replace(/ \| Pathfynder$/, ''))}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${SITE}/api/og">
<style>${CSS}</style>
${ld.map((o) => `<script type="application/ld+json">${jsonLd(o)}</script>`).join('\n')}
</head>`;
}

// Inline script for the "Live rides" block. Plain fetch to the same RPC Explore uses.
function liveScript(r, cities) {
  const cfg = {
    url: SUPABASE_URL, key: SUPABASE_ANON,
    o: { lat: cities[r.from].lat, lng: cities[r.from].lng }, d: { lat: cities[r.to].lat, lng: cities[r.to].lng },
    from: r.from, to: r.to, href: exploreHref(r),
  };
  return `(function(){
var C=${jsonLd(cfg)};
var box=document.getElementById('live');if(!box)return;
var NOW=new Date();
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function city(l){return String(l||'').split(',')[0].trim()}
function today(){var p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());return p}
function dayLabel(s){var d=new Date(s+'T00:00:00'),t=new Date(NOW);t.setHours(0,0,0,0);var diff=Math.round((d-t)/864e5);if(diff===0)return'Today';if(diff===1)return'Tomorrow';return d.toLocaleDateString('en-CA',{weekday:'short',month:'short',day:'numeric'})}
function fmtTime(t){var p=String(t).split(':').map(Number),h=p[0],m=p[1],ap=h>=12?'PM':'AM';h=h%12||12;return h+':'+String(m).padStart(2,'0')+' '+ap}
function cmp(a,b){if(a.ride_date!==b.ride_date){if(a.ride_date==null)return 1;if(b.ride_date==null)return-1;return a.ride_date<b.ride_date?-1:1}var x=a.ride_time,y=b.ride_time;if(x===y)return 0;if(x==null)return 1;if(y==null)return-1;return x<y?-1:1}
function fail(){box.innerHTML='<p class="empty">Couldn\\u2019t load live rides right now \\u2014 tap See rides now to search on Explore.</p>'}
function empty(){box.innerHTML='<p class="empty">No rides posted yet today \\u2014 check <a href="'+esc(C.href)+'">Explore</a> or post your trip.</p>'}
function render(rows){
  var t=today();
  rows=(rows||[]).filter(function(r){return r&&(r.ride_date==null||r.ride_date>=t)}).sort(cmp).slice(0,5);
  if(!rows.length)return empty();
  var h='<div class="rides">';
  rows.forEach(function(r){
    var need=r.role==='passenger';
    var when=r.ride_date?'<b>'+esc(r.ride_time?fmtTime(r.ride_time):'Flexible')+'</b>'+esc(dayLabel(r.ride_date)):'<b>Flexible</b>Date not given';
    var price=r.price_num!=null?'<span class="price">$'+esc(r.price_num)+'</span>':'';
    h+='<a class="ride" href="'+esc(C.href)+'"><span class="when">'+when+'</span><span class="rt"><span class="tag">'+(need?'Needs ride':'Driver')+'</span><br>'+esc(city(r.origin_label)||C.from)+' \\u2192 '+esc(city(r.dest_label)||C.to)+'</span>'+price+'</a>';
  });
  box.innerHTML=h+'</div><a class="live-more" href="'+esc(C.href)+'">See all rides on Explore \\u2192</a>';
}
var body={p_mode:'drivers',p_o_lat:C.o.lat,p_o_lng:C.o.lng,p_d_lat:C.d.lat,p_d_lng:C.d.lng,p_date:null,p_filters:{sources:['whatsapp','poparide','facebook'],from_name:C.from,to_name:C.to}};
try{
  fetch(C.url+'/rest/v1/rpc/explore_search',{method:'POST',headers:{'Content-Type':'application/json',apikey:C.key,Authorization:'Bearer '+C.key},body:JSON.stringify(body)})
    .then(function(res){if(!res.ok)throw new Error('http '+res.status);return res.json()})
    .then(function(rows){render(Array.isArray(rows)?rows:[])})
    .catch(function(){fail()});
}catch(e){fail()}
})();`;
}

function regionLine(r) {
  const a = REGION[r.from], b = REGION[r.to];
  if (a && a === b) return `Both ${r.from} and ${r.to} are in ${REGION_NAME[a]}, so this is a short regional hop.`;
  if (a && b) return `${r.from} is in ${REGION_NAME[a]} and ${r.to} is in ${REGION_NAME[b]}.`;
  if (a) return `${r.from} is in ${REGION_NAME[a]}.`;
  if (b) return `${r.to} is in ${REGION_NAME[b]}.`;
  return '';
}

function renderRoute(r, ctx) {
  const { cities, byKey, routes } = ctx;
  const url = routeUrl(r);
  const km = roundKm(haversineKm(cities[r.from], cities[r.to]));
  const count = postCountLabel(r.posts);
  const title = `${r.from} to ${r.to} Rides & Carpool | Pathfynder`;
  let description = `Find a ride from ${r.from} to ${r.to}. Students and locals share rides every day on Pathfynder \u2014 see today's rides, post your trip, and split the cost.`;
  if (description.length > 160) description = `Find a ride from ${r.from} to ${r.to}. Students and locals share rides on Pathfynder \u2014 see today's rides, post your trip, split the cost.`;
  if (description.length > 160) description = `Find a ride from ${r.from} to ${r.to}. See today's rides, post your trip and split the cost on Pathfynder.`;
  const rev = byKey.get(`${r.to}|${r.from}`);
  const sameFrom = routes.filter((x) => x !== r && x.from === r.from && !(rev && x === rev)).slice(0, 8);
  const sameTo = routes.filter((x) => x !== r && x.to === r.to && !(rev && x === rev)).slice(0, 8);
  const faq = [
    { q: `How do I find a ride from ${r.from} to ${r.to}?`, a: `Tap "See rides now" to search ${r.from} to ${r.to} on Pathfynder Explore. It shows rides posted by drivers in WhatsApp groups, Facebook and Poparide in one list, so you can pick a time that suits you and contact the driver.` },
    { q: 'Is Pathfynder free to use?', a: 'Using Pathfynder is currently free. Pathfynder does not handle payments between riders and drivers, so you agree the cost directly with the driver.' },
    { q: `Can I find a return ride from ${r.to} to ${r.from}?`, a: rev ? `Yes. See rides for the return trip from ${r.to} to ${r.from} on Pathfynder.` : `Yes. Search ${r.to} to ${r.from} on Pathfynder Explore, or post the return trip you need.` },
  ];
  const ld = [
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Rides', item: `${SITE}/rides` },
        { '@type': 'ListItem', position: 3, name: `${r.from} to ${r.to}`, item: url },
      ],
    },
  ];
  const link = (x, label) => `<li><a href="/rides/${routeSlug(x)}">${esc(label)}</a></li>`;
  const returnBlk = rev ? `<section class="sec-blk"><h2>Return trip</h2><ul class="links">${link(rev, `${rev.from} to ${rev.to}`)}</ul></section>` : '';
  const moreFrom = sameFrom.length ? `<section class="sec-blk"><h2>More routes from ${esc(r.from)}</h2><ul class="links">${sameFrom.map((x) => link(x, `${x.from} to ${x.to}`)).join('')}</ul></section>` : '';
  const moreTo = sameTo.length ? `<section class="sec-blk"><h2>More routes to ${esc(r.to)}</h2><ul class="links">${sameTo.map((x) => link(x, `${x.from} to ${x.to}`)).join('')}</ul></section>` : '';
  const region = regionLine(r);
  const about = `<p>${esc(r.from)} to ${esc(r.to)} is one of the routes people share rides on most through Pathfynder. ${region ? esc(region) + ' ' : ''}The two are about ${km} km apart in a straight line; the drive is longer on the road, so allow extra time and check pickup and drop-off points with the driver.</p><p>Rides are posted by drivers and by passengers looking for a seat. Cost is usually split per seat, and you agree the details directly. Pathfynder brings the posts from different places into one list so you do not have to scroll through group chats.</p>`;
  return `${head({ title, description, canonical: url, ld })}
<body>
${header()}
<main class="wrap">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> &rsaquo; <a href="/rides">Rides</a> &rsaquo; ${esc(r.from)} to ${esc(r.to)}</nav>
<h1>Rides from ${esc(r.from)} to ${esc(r.to)}</h1>
<p class="sub">About ${km} km apart &middot; ${count} ride posts on this route in the last 6 months</p>
<div class="actions"><a class="btn" href="${esc(exploreHref(r))}">See rides now</a><a class="btn sec" href="${esc(botHref(r))}" target="_blank" rel="noopener">Post your trip</a></div>
<section class="sec-blk"><h2>Live rides</h2><div id="live"><div class="skel"></div></div><noscript><p class="empty">Turn on JavaScript to see live rides, or <a href="${esc(exploreHref(r))}">open Explore</a>.</p></noscript></section>
<section class="sec-blk"><h2>About this route</h2>${about}</section>
<section class="sec-blk faq"><h2>Frequently asked questions</h2>${faq.map((f, i) => `<h3>${esc(f.q)}</h3><p>${i === 2 && rev ? `Yes. See <a href="/rides/${routeSlug(rev)}">rides from ${esc(r.to)} to ${esc(r.from)}</a> on Pathfynder.` : esc(f.a)}</p>`).join('')}</section>
${returnBlk}
${moreFrom}
${moreTo}
<section class="sec-blk"><h2>More</h2><ul class="links"><li><a href="/rides">All popular routes</a></li><li><a href="/blog">From the blog</a></li></ul></section>
</main>
${footer()}
<script>${liveScript(r, cities)}</script>
</body>
</html>
`;
}

function renderHub(ctx) {
  const { routes } = ctx;
  const url = `${SITE}/rides`;
  const title = 'Popular Ontario Rideshare Routes | Pathfynder';
  const description = 'Popular city-to-city rideshare routes across Ontario. Pick your route, see rides shared by drivers, and post your own trip on Pathfynder.';
  // Group by origin city, busiest origin first
  const groups = new Map();
  for (const r of routes) {
    if (!groups.has(r.from)) groups.set(r.from, []);
    groups.get(r.from).push(r);
  }
  const ordered = [...groups.entries()].map(([city, rs]) => ({ city, rs: rs.sort((a, b) => b.posts - a.posts), total: rs.reduce((s, x) => s + x.posts, 0) })).sort((a, b) => b.total - a.total);
  const ld = [
    { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Popular Ontario rideshare routes', itemListElement: [...routes].sort((a, b) => b.posts - a.posts).map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: routeUrl(r), name: `${r.from} to ${r.to}` })) },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Rides', item: url },
      ],
    },
  ];
  const regionOf = (c) => (REGION[c] ? REGION_NAME[REGION[c]].replace(/^the /, '') : 'Ontario');
  const blocks = ordered.map((g) => `<section class="grp"><h2>From ${esc(g.city)}</h2><p class="rg">${esc(regionOf(g.city))}</p><ul class="links">${g.rs.map((r) => `<li><a href="/rides/${routeSlug(r)}">${esc(r.to)}</a></li>`).join('')}</ul></section>`).join('\n');
  return `${head({ title, description, canonical: url, ld })}
<body>
${header()}
<main class="wrap">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> &rsaquo; Rides</nav>
<h1>Popular routes</h1>
<p class="sub">City-to-city rides people share most on Pathfynder. Pick where you are leaving from, then where you are going.</p>
<div class="actions"><a class="btn" href="/explore">Search all rides</a></div>
${blocks}
</main>
${footer()}
</body>
</html>
`;
}

function appendSitemap(routes) {
  const f = path.join(OUT_DIR, 'sitemap.xml');
  if (!fs.existsSync(f)) return;
  const xml = fs.readFileSync(f, 'utf8');
  const lastmod = new Date().toISOString().slice(0, 10);
  const urls = [`${SITE}/rides`, ...routes.map(routeUrl)];
  const add = urls.filter((u) => !xml.includes(`<loc>${u}</loc>`)).map((u) => `  <url>\n    <loc>${u}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>\n`).join('');
  if (add && xml.includes('</urlset>')) fs.writeFileSync(f, xml.replace('</urlset>', add + '</urlset>'));
}

// ---------- main ----------
const { data, errors } = load();
if (errors.length) {
  console.error('rides/routes.json invalid:\n  - ' + errors.join('\n  - '));
  process.exit(1);
}
if (CHECK) {
  console.log(`rides: ${data.routes.length} routes, ${Object.keys(data.cities).length} cities valid`);
  process.exit(0);
}
const routes = data.routes;
const byKey = new Map(routes.map((r) => [`${r.from}|${r.to}`, r]));
const ctx = { cities: data.cities, byKey, routes };
const dir = path.join(OUT_DIR, 'rides');
fs.mkdirSync(dir, { recursive: true });
for (const r of routes) fs.writeFileSync(path.join(dir, `${routeSlug(r)}.html`), renderRoute(r, ctx));
fs.writeFileSync(path.join(dir, 'index.html'), renderHub(ctx));
appendSitemap(routes);
console.log(`rides: built ${routes.length} route page(s) + hub into ${dir}`);
