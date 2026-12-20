#!/usr/bin/env node
// Pathfynder blog builder. No network. Markdown (blog/posts) -> static HTML.
// Usage:  node scripts/build-blog.mjs [outDir]   (default: public)
//         node scripts/build-blog.mjs --check    (validate only; exit 1 if any post is invalid)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';
import YAML from 'yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POSTS_DIR = path.join(ROOT, 'blog', 'posts');
const COVERS_FILE = path.join(ROOT, 'blog', 'covers.json');
const SITE = 'https://www.pathfynder.ca';
const CATEGORIES = ['Immigration', 'Students', 'Community', 'Travel', 'Jobs', 'Housing', 'Weather', 'Events'];
const COVER_HOSTS = ['upload.wikimedia.org', 'thumb.wikimedia.org', 'images.unsplash.com', 'images.pexels.com'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const args = process.argv.slice(2);
const CHECK = args.includes('--check');
const OUT_DIR = path.resolve(args.find((a) => !a.startsWith('--')) || 'public');

// ---------- helpers ----------
const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const jsonLd = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c').split(String.fromCharCode(0x2028)).join('\\u2028').split(String.fromCharCode(0x2029)).join('\\u2029');
const torontoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const isHttp = (u) => { try { const p = new URL(String(u)); return p.protocol === 'http:' || p.protocol === 'https:'; } catch { return false; } };
const isDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
};
const normDate = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v == null ? v : String(v).trim());
const fmtDate = (s) => { const [y, m, d] = s.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
const isoDT = (s) => `${s}T08:00:00-05:00`;
const wordCount = (md) => (md.replace(/[#>*_`\[\]()!-]/g, ' ').match(/\S+/g) || []).length;
const readMins = (md) => Math.max(1, Math.ceil(wordCount(md) / 200));
const str = (v) => typeof v === 'string' && v.trim().length > 0;
// Top 4 routes by posts (rides/routes.json) for the "Popular routes" row on post pages
const routeSlugOf = (n) => String(n).toLowerCase().replace(/\./g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const TOP_ROUTES = (() => {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'rides', 'routes.json'), 'utf8'));
    return [...d.routes].sort((a, b) => b.posts - a.posts).slice(0, 4);
  } catch { return []; }
})();

// ---------- markdown (raw HTML disabled) ----------
const marked = new Marked({
  gfm: true,
  renderer: {
    html({ text }) { return esc(text); },
    image({ text }) { return esc(text); },
    link({ href, title, tokens }) {
      const inner = this.parser.parseInline(tokens);
      const h = String(href || '');
      const internal = /^\/(?!\/)/.test(h) || /^#/.test(h);
      if (!internal && !isHttp(h)) return inner;
      const t = title ? ` title="${esc(title)}"` : '';
      return internal
        ? `<a href="${esc(h)}"${t} rel="noopener">${inner}</a>`
        : `<a href="${esc(h)}"${t} rel="noopener" target="_blank">${inner}</a>`;
    },
  },
});

// ---------- load + validate ----------
function parseFile(file) {
  const raw = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8').replace(/^﻿/, '');
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { errors: ['missing YAML front matter (--- ... ---)'] };
  let fm;
  try { fm = YAML.parse(m[1]); } catch (e) { return { errors: ['front matter is not valid YAML: ' + e.message.split('\n')[0]] }; }
  if (!fm || typeof fm !== 'object' || Array.isArray(fm)) return { errors: ['front matter must be a YAML mapping'] };
  return { fm, body: m[2].trim() };
}

function validate(file, fm, body, today) {
  const e = [];
  const fnm = file.match(/^(\d{4}-\d{2}-\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/);
  if (!fnm) e.push('filename must be YYYY-MM-DD-kebab-slug.md');
  fm.date = normDate(fm.date);
  fm.updated = normDate(fm.updated);
  if (!str(fm.title)) e.push('title missing'); else if (fm.title.length > 70) e.push(`title is ${fm.title.length} chars (max 70)`);
  if (!str(fm.description)) e.push('description missing');
  else if (fm.description.length < 120 || fm.description.length > 160) e.push(`description is ${fm.description.length} chars (must be 120-160)`);
  if (!str(fm.slug) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fm.slug)) e.push('slug must be kebab-case');
  else if (fnm && fnm[2] !== fm.slug) e.push(`slug "${fm.slug}" does not match filename part "${fnm[2]}"`);
  if (!fm.date || !isDate(fm.date)) e.push('date must be a valid YYYY-MM-DD');
  else {
    if (fm.date > today) e.push(`date ${fm.date} is in the future (Toronto today is ${today})`);
    if (fnm && fnm[1] !== fm.date) e.push(`front matter date ${fm.date} does not match filename date ${fnm[1]}`);
  }
  if (fm.updated != null) {
    if (!isDate(fm.updated)) e.push('updated must be a valid YYYY-MM-DD');
    else if (fm.updated > today) e.push('updated is in the future');
  }
  if (!CATEGORIES.includes(fm.category)) e.push(`category must be one of: ${CATEGORIES.join(', ')}`);
  if (fm.tags != null && !(Array.isArray(fm.tags) && fm.tags.every(str))) e.push('tags must be a list of non-empty strings');
  if (fm.cover != null) {
    const c = fm.cover;
    if (typeof c !== 'object' || !isHttp(c.url) || !String(c.url).startsWith('https://')) e.push('cover.url must be an https URL');
    else if (!COVER_HOSTS.includes(new URL(c.url).hostname)) e.push(`cover host not allowed (${new URL(c.url).hostname}); allowed: ${COVER_HOSTS.join(', ')}`);
    if (c && typeof c === 'object') {
      if (!str(c.alt)) e.push('cover.alt missing');
      if (!str(c.credit)) e.push('cover.credit missing');
      if (c.credit_url != null && !isHttp(c.credit_url)) e.push('cover.credit_url must be http(s)');
    }
  }
  if (fm.video != null) {
    const v = fm.video;
    if (typeof v !== 'object' || !/^[A-Za-z0-9_-]{11}$/.test(String(v.youtube_id || ''))) e.push('video.youtube_id must be 11 chars [A-Za-z0-9_-]');
    else { if (!str(v.title)) e.push('video.title missing'); if (!str(v.channel)) e.push('video.channel missing'); }
  }
  if (!Array.isArray(fm.sources) || fm.sources.length < 2) e.push('at least 2 sources are required');
  else fm.sources.forEach((s, i) => {
    if (!s || typeof s !== 'object') return e.push(`sources[${i}] must be a mapping`);
    if (!str(s.title)) e.push(`sources[${i}].title missing`);
    if (!str(s.publisher)) e.push(`sources[${i}].publisher missing`);
    if (!isHttp(s.url)) e.push(`sources[${i}].url must be http(s)`);
    if (s.date != null) { s.date = normDate(s.date); if (!isDate(s.date)) e.push(`sources[${i}].date must be YYYY-MM-DD`); }
  });
  if (fm.faq != null) {
    if (!Array.isArray(fm.faq) || fm.faq.length < 2 || fm.faq.length > 4) e.push('faq must have 2-4 entries');
    else fm.faq.forEach((f, i) => { if (!f || !str(f.q) || !str(f.a)) e.push(`faq[${i}] needs q and a`); });
  }
  if (fm.tldr != null) {
    if (!Array.isArray(fm.tldr) || fm.tldr.length < 2 || fm.tldr.length > 4) e.push('tldr must have 2-4 entries');
    else fm.tldr.forEach((t, i) => { if (!str(t)) e.push(`tldr[${i}] must be a non-empty string`); else if (t.length > 140) e.push(`tldr[${i}] is ${t.length} chars (max 140)`); });
  }
  if (!body) e.push('body is empty');
  // No phone-number-like strings (links and ISO dates are removed first; need >= 10 digits)
  const scrub = (t) => String(t).replace(/\]\([^)]*\)/g, ']').replace(/https?:\/\/\S+/g, ' ').replace(/\d{4}-\d{2}-\d{2}/g, ' ');
  const texts = [body, fm.title, fm.description, ...(Array.isArray(fm.tldr) ? fm.tldr : []), ...(Array.isArray(fm.faq) ? fm.faq.flatMap((f) => [f && f.q, f && f.a]) : [])];
  for (const t of texts) {
    for (const hit of scrub(t || '').match(/\+?\d[\d\s().-]{8,}\d/g) || []) {
      if (hit.replace(/\D/g, '').length >= 10) { e.push(`phone-number-like string found: "${hit.trim()}"`); break; }
    }
  }
  return e;
}

// Category fallback covers (blog/covers.json). Never crashes: missing/invalid -> {} with a warning.
function loadFallbackCovers() {
  let raw;
  try { raw = JSON.parse(fs.readFileSync(COVERS_FILE, 'utf8')); } catch (e) { console.warn(`note: blog/covers.json not loaded (${e.code || e.message.split('\n')[0]}); no category fallback photos`); return {}; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { console.warn('note: blog/covers.json must be an object; ignoring'); return {}; }
  const out = {};
  for (const [cat, c] of Object.entries(raw)) {
    const why = !CATEGORIES.includes(cat) ? 'unknown category'
      : !c || typeof c !== 'object' || !isHttp(c.url) || !String(c.url).startsWith('https://') ? 'url must be https'
      : !COVER_HOSTS.includes(new URL(c.url).hostname) ? `host not allowed (${new URL(c.url).hostname})`
      : !str(c.alt) ? 'alt missing' : !str(c.credit) ? 'credit missing'
      : c.credit_url != null && !isHttp(c.credit_url) ? 'credit_url must be http(s)' : '';
    if (why) { console.warn(`covers.json: dropping "${cat}": ${why}`); continue; }
    out[cat] = c;
  }
  return out;
}

function loadPosts() {
  const today = torontoToday();
  const fallback = loadFallbackCovers();
  const files = fs.existsSync(POSTS_DIR) ? fs.readdirSync(POSTS_DIR).filter((f) => f.endsWith('.md')).sort() : [];
  const ok = []; let bad = 0;
  for (const file of files) {
    const p = parseFile(file);
    const errors = p.errors || validate(file, p.fm, p.body, today);
    if (errors.length) { bad++; console.warn(`${CHECK ? 'INVALID' : 'SKIPPED'} ${file}:\n  - ${errors.join('\n  - ')}`); continue; }
    const wc = wordCount(p.body);
    if (wc < 400 || wc > 1400) console.warn(`note ${file}: body is ${wc} words (target 600-1000)`);
    ok.push({ ...p.fm, cover: p.fm.cover || fallback[p.fm.category] || null, body: p.body, file, html: marked.parse(p.body), mins: readMins(p.body) });
  }
  // duplicate slugs: keep newest
  ok.sort((a, b) => (b.date + b.file).localeCompare(a.date + a.file));
  const seen = new Set(); const posts = [];
  for (const p of ok) {
    if (seen.has(p.slug)) { console.warn(`duplicate slug "${p.slug}": dropping older ${p.file}`); continue; }
    seen.add(p.slug); posts.push(p);
  }
  return { posts, bad, total: files.length, today };
}

// ---------- templates ----------
const CAT = {
  Immigration: { e: '🛂', g: 'linear-gradient(135deg,#0F766E,#25D366)' },
  Students: { e: '🎓', g: 'linear-gradient(135deg,#4338CA,#5CF2C2)' },
  Community: { e: '🪔', g: 'linear-gradient(135deg,#C2410C,#C6F432)' },
  Travel: { e: '🚗', g: 'linear-gradient(135deg,#0369A1,#5CF2C2)' },
  Jobs: { e: '💼', g: 'linear-gradient(135deg,#7C3AED,#25D366)' },
  Housing: { e: '🏠', g: 'linear-gradient(135deg,#BE185D,#C6F432)' },
  Weather: { e: '❄️', g: 'linear-gradient(135deg,#1D4ED8,#5CF2C2)' },
  Events: { e: '🎉', g: 'linear-gradient(135deg,#B45309,#25D366)' },
};
const catOf = (c) => CAT[c] || { e: '📰', g: 'linear-gradient(135deg,#0F766E,#25D366)' };

const CSS = `
:root{color-scheme:dark;--hdr:#202C33;--hdr-t:#E9EDEF;--bg:#0B141A;--surf:#111B21;--card:#111B21;--card2:#202C33;--text:#E9EDEF;--sec:#8696A0;--line:#2A3942;--accent:#00A884;--link:#5CF2C2;--chip:#0B3B33;--chip-t:#5CF2C2;--grad:linear-gradient(135deg,#25D366,#5CF2C2,#C6F432);--btn:linear-gradient(135deg,#25D366,#5CF2C2,#C6F432);--hl:rgba(198,244,50,.2);--glow:0 10px 36px rgba(37,211,102,.10);--sh:0 2px 0 rgba(0,0,0,.2)}
@media(prefers-color-scheme:light){:root{color-scheme:light;--hdr:#008069;--hdr-t:#fff;--bg:#F0F2F5;--surf:#fff;--card:#fff;--card2:#fff;--text:#111B21;--sec:#54656F;--line:#E1E6E9;--accent:#008069;--link:#006B57;--chip:#E7F6F1;--chip-t:#00604E;--grad:linear-gradient(135deg,#00934F,#00836A,#5F8A00);--hl:rgba(198,244,50,.5);--glow:0 8px 28px rgba(0,128,105,.12);--sh:0 1px 2px rgba(17,27,33,.06)}}
*{box-sizing:border-box}
[hidden]{display:none!important}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--text);font:17px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;overflow-x:hidden}
a{color:var(--link)}
img{max-width:100%}
.prog{position:fixed;left:0;top:0;right:0;height:4px;z-index:30;background:var(--grad);transform:scaleX(0);transform-origin:0 50%;will-change:transform}
.hdr{position:sticky;top:0;z-index:10;background:var(--hdr);color:var(--hdr-t);border-bottom:1px solid rgba(255,255,255,.06)}
.hdr-in{max-width:960px;margin:0 auto;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px}
.brand{display:flex;align-items:center;gap:8px;color:var(--hdr-t);text-decoration:none;font-weight:800;font-size:18px;letter-spacing:-.01em}
.brand img{width:30px;height:30px;border-radius:8px;object-fit:cover}
.nav{display:flex;gap:2px;align-items:center}
.nav a{color:var(--hdr-t);text-decoration:none;font-size:14px;font-weight:700;padding:8px 9px;border-radius:999px;opacity:.92}
.nav a:hover{background:rgba(255,255,255,.14)}
.nav a.go{background:var(--btn);color:#04251B;opacity:1;margin-left:4px}
.wrap{max-width:720px;margin:0 auto;padding:20px 16px 48px}
.wrap.wide{max-width:960px}
.wrap.post{padding-bottom:128px}
.grad{background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent}
.chip{display:inline-flex;align-items:center;gap:6px;background:linear-gradient(var(--chip),var(--chip)) padding-box,var(--grad) border-box;color:var(--chip-t);border:2px solid transparent;border-radius:999px;font-size:12.5px;font-weight:800;letter-spacing:.02em;padding:4px 12px;text-decoration:none;transition:transform .18s ease}
a.chip:hover,a.chip:active{transform:rotate(-3deg) scale(1.04)}
.eyebrow{display:inline-block;font-size:12.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--link);margin:0}
h1{font-size:40px;line-height:1.08;font-weight:800;letter-spacing:-.02em;margin:12px 0 10px}
.meta{color:var(--sec);font-size:14.5px;margin:0 0 18px;font-weight:600}
.hero{padding:14px 0 6px}
.hero h1{font-size:44px;margin:8px 0 10px}
.lead{color:var(--sec);margin:0 0 18px;font-size:17px;max-width:34em}
.pills{display:none;gap:8px;scroll-padding:0 16px;overflow-x:auto;scroll-snap-type:x proximity;margin:0 -16px 22px;padding:4px 16px 8px;scrollbar-width:none}
.js .pills{display:flex}
.pills::-webkit-scrollbar{display:none}
.pill{flex:none;scroll-snap-align:start;font:inherit;font-size:14.5px;font-weight:800;color:var(--text);background:var(--card);border:2px solid var(--line);border-radius:999px;padding:8px 14px;cursor:pointer;transition:transform .15s ease,border-color .15s ease}
.pill:hover{border-color:var(--accent);transform:rotate(-2deg)}
.pill:active{transform:scale(.94)}
.pill[aria-pressed=true]{background:var(--btn);color:#04251B;border-color:transparent}
.sec-h{font-size:24px;font-weight:800;letter-spacing:-.02em;margin:26px 0 12px;line-height:1.2}
.snap{display:flex;gap:14px;scroll-padding:0 16px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -16px;padding:4px 16px 18px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.snap::-webkit-scrollbar{display:none}
.tcard{position:relative;flex:none;width:262px;height:340px;scroll-snap-align:start;border-radius:24px;overflow:hidden;color:#fff;text-decoration:none;display:flex;flex-direction:column;justify-content:flex-end;padding:16px;box-shadow:var(--glow);border:1px solid var(--line);transition:transform .18s ease}
.tcard:active{transform:scale(.97)}
.tcard>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.tcard .big{position:absolute;right:-8px;top:6px;font-size:120px;line-height:1;opacity:.9;transform:rotate(10deg)}
.tcard:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 30%,rgba(0,0,0,.82))}
.tcard>*:not(img):not(.big){position:relative;z-index:1}
.tcard .chip{align-self:flex-start;margin-bottom:10px;z-index:1}
.tcard .t{font-size:20px;line-height:1.2;font-weight:800;letter-spacing:-.01em;margin:0 0 6px;text-shadow:0 1px 8px rgba(0,0,0,.5)}
.tcard .m{font-size:13px;opacity:.9;margin:0;font-weight:600}
.mini .tcard{width:236px;height:290px}
.feed{display:grid;gap:18px;grid-template-columns:1fr}
.fcard{display:block;background:var(--card);border:1px solid var(--line);border-radius:24px;overflow:hidden;text-decoration:none;color:var(--text);box-shadow:var(--glow);transition:transform .18s ease,border-color .18s ease}
.fcard:hover{border-color:var(--accent)}
.fcard:active{transform:scale(.985)}
.fmedia{position:relative;aspect-ratio:16/9;background-size:cover;overflow:hidden;display:flex;align-items:center;justify-content:center}
.fmedia img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.fmedia .big{font-size:76px;line-height:1;transform:rotate(-8deg);filter:drop-shadow(0 6px 14px rgba(0,0,0,.3))}
.fmedia .chip{position:absolute;left:12px;top:12px;z-index:1}
.fbody{display:block;padding:14px 16px 16px}
.fbody .t{font-size:22px;line-height:1.2;font-weight:800;letter-spacing:-.015em;margin:0 0 6px}
.fbody .d{font-size:15px;line-height:1.45;color:var(--sec);margin:0 0 8px}
.fbody .m{font-size:13px;color:var(--sec);font-weight:700;margin:0}
.empty{background:var(--card);border:2px dashed var(--line);border-radius:24px;padding:28px;text-align:center;color:var(--sec);font-weight:700}
.empty b{display:block;font-size:20px;color:var(--text);margin-bottom:4px}
.fade{opacity:0;animation:up .5s ease forwards;animation-delay:calc(var(--i,0)*60ms)}
@keyframes up{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.banner{position:relative;margin:0 0 22px;aspect-ratio:16/7;border-radius:24px;display:flex;align-items:center;justify-content:center;overflow:hidden;box-shadow:var(--glow)}
.banner span{font-size:84px;line-height:1;transform:rotate(-8deg);filter:drop-shadow(0 6px 14px rgba(0,0,0,.3))}
.cover{margin:0 0 22px}
.cover img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;border-radius:24px;background:var(--line);box-shadow:var(--glow)}
.cover figcaption{font-size:12.5px;color:var(--sec);margin-top:8px;line-height:1.4}
.cover figcaption a{color:var(--sec)}
.tldr{margin:0 0 26px;padding:2px;border-radius:22px;background:var(--grad);box-shadow:var(--glow)}
.tldr-in{background:var(--card);border-radius:20px;padding:16px 18px 12px}
.tldr h2{font-size:19px;font-weight:800;margin:0 0 8px;letter-spacing:-.01em}
.tldr ul{margin:0;padding-left:20px}
.tldr li{margin:0 0 8px;font-size:16.5px;line-height:1.5}
.body{font-size:17.5px;line-height:1.7}
.body h2{font-size:27px;line-height:1.2;font-weight:800;letter-spacing:-.02em;margin:38px 0 10px}
.body h2:before{content:"";display:block;width:38px;height:5px;border-radius:9px;background:var(--grad);margin-bottom:10px}
.body h3{font-size:20px;line-height:1.3;font-weight:800;margin:26px 0 6px}
.body p{margin:0 0 18px}
.body ul,.body ol{margin:0 0 18px;padding-left:22px}
.body li{margin:0 0 8px}
.body strong{font-weight:800;background:linear-gradient(transparent 52%,var(--hl) 52%);padding:0 2px;border-radius:3px;-webkit-box-decoration-break:clone;box-decoration-break:clone}
.body blockquote{margin:0 0 20px;padding:14px 18px;border-radius:18px;background:var(--card);border:1px solid var(--line);border-left:6px solid var(--accent);font-size:17px}
.body blockquote p:last-child{margin:0}
.body a{color:var(--link);text-decoration:none;font-weight:600;background:var(--grad) 0 100%/100% 2px no-repeat;padding-bottom:1px;overflow-wrap:anywhere}
.body a:hover{background-size:100% 100%;color:#04251B}
.body table{border-collapse:collapse;width:100%;margin:0 0 18px;font-size:15px;display:block;overflow-x:auto}
.body th,.body td{border:1px solid var(--line);padding:6px 10px;text-align:left}
.body code{background:var(--line);padding:1px 5px;border-radius:6px;font-size:.92em}
.yt{margin:30px 0}
.yt-box{position:relative;display:block;width:100%;aspect-ratio:16/9;border:0;padding:0;border-radius:24px;overflow:hidden;background:#000 center/cover no-repeat;cursor:pointer;box-shadow:var(--glow);transition:transform .15s ease}
.yt-box:active{transform:scale(.985)}
.yt-box iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.yt-play{position:absolute;left:50%;top:50%;width:68px;height:68px;margin:-34px 0 0 -34px;background:var(--btn);border-radius:50%;box-shadow:0 0 0 6px rgba(255,255,255,.25),0 8px 24px rgba(0,0,0,.4)}
.yt-play:after{content:"";position:absolute;left:27px;top:20px;border-left:20px solid #04251B;border-top:14px solid transparent;border-bottom:14px solid transparent}
.yt p{font-size:13px;color:var(--sec);margin:8px 0 0}
.faq,.sources{margin-top:36px}
.faq h2,.sources h2{font-size:25px;font-weight:800;letter-spacing:-.02em;margin:0 0 12px}
.qa{background:var(--card);border:1px solid var(--line);border-radius:18px;margin:0 0 10px;overflow:hidden}
.qa summary{cursor:pointer;list-style:none;padding:14px 46px 14px 16px;font-weight:800;font-size:16.5px;line-height:1.35;position:relative}
.qa summary::-webkit-details-marker{display:none}
.qa summary:after{content:"+";position:absolute;right:14px;top:50%;margin-top:-14px;width:28px;height:28px;line-height:26px;text-align:center;border-radius:50%;background:var(--btn);color:#04251B;font-weight:800;font-size:20px;transition:transform .2s ease}
.qa[open] summary:after{transform:rotate(45deg)}
.qa p{margin:0;padding:0 16px 16px;color:var(--sec);font-size:16px;line-height:1.6}
.sources ol{list-style:none;margin:0;padding:0;counter-reset:s;display:grid;gap:10px}
.sources li{counter-increment:s;position:relative;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:12px 14px 12px 52px;font-size:15px;line-height:1.4;overflow-wrap:anywhere}
.sources li:before{content:counter(s);position:absolute;left:12px;top:12px;width:28px;height:28px;border-radius:50%;background:var(--btn);color:#04251B;font-weight:800;font-size:14px;text-align:center;line-height:28px}
.sources a{font-weight:700}
.sources .pub{display:block;color:var(--sec);font-size:13.5px;margin-top:2px}
.cta{margin:38px 0;background:var(--grad);border-radius:26px;padding:3px;box-shadow:var(--glow)}
.cta-in{background:var(--card);border-radius:23px;padding:24px 20px;text-align:center}
.cta h2{font-size:24px;font-weight:800;letter-spacing:-.02em;margin:0 0 6px}
.cta p{margin:0 0 16px;color:var(--sec);font-size:16px}
.btn{display:inline-block;background:var(--btn);color:#04251B;font-weight:800;text-decoration:none;padding:13px 26px;border-radius:999px;font-size:16px;transition:transform .15s ease;box-shadow:0 6px 20px rgba(37,211,102,.28)}
.btn:active{transform:scale(.95)}
.more{margin-top:34px}
.more h2{font-size:24px;font-weight:800;letter-spacing:-.02em;margin:0 0 12px}
.rt-links{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.rt-links a{display:inline-block;background:var(--card);border:2px solid var(--line);color:var(--text);text-decoration:none;font-size:14.5px;font-weight:700;padding:7px 14px;border-radius:999px;transition:transform .15s ease}
.rt-links a:hover{border-color:var(--accent);transform:rotate(-2deg)}
.sharebar{position:fixed;left:0;right:0;bottom:0;z-index:20;display:flex;justify-content:center;padding:0 12px calc(12px + env(safe-area-inset-bottom));pointer-events:none}
.sb-in{pointer-events:auto;display:flex;align-items:center;gap:8px;width:100%;max-width:520px;padding:8px;border-radius:999px;background:var(--card2);border:1px solid var(--line);box-shadow:0 10px 34px rgba(0,0,0,.35)}
.sb-go{flex:1;min-width:0;text-align:center;background:var(--btn);color:#04251B;font-weight:800;font-size:16px;text-decoration:none;padding:12px 10px;border-radius:999px;white-space:nowrap;transition:transform .15s ease}
.sb-go:active,.sb-i:active{transform:scale(.92)}
.sb-i{flex:none;width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;border:2px solid var(--line);background:var(--bg);color:var(--text);font:inherit;font-size:18px;font-weight:800;text-decoration:none;cursor:pointer;padding:0;transition:transform .15s ease,border-color .15s ease}
.sb-i:hover{border-color:var(--accent)}
.toast{position:fixed;left:50%;bottom:88px;z-index:25;transform:translate(-50%,12px);opacity:0;pointer-events:none;background:var(--text);color:var(--bg);font-weight:800;font-size:14.5px;padding:10px 18px;border-radius:999px;transition:opacity .2s ease,transform .2s ease}
.toast.on{opacity:1;transform:translate(-50%,0)}
.ftr{background:var(--card);border-top:1px solid var(--line);color:var(--sec);font-size:13px}
.ftr-in{max-width:960px;margin:0 auto;padding:18px 16px;display:flex;flex-wrap:wrap;gap:8px 16px;justify-content:space-between}
.post-ftr .ftr-in{padding-bottom:110px}
.ftr a{color:var(--sec)}
@media(min-width:700px){.hero h1{font-size:60px}h1{font-size:46px}.feed{grid-template-columns:1fr 1fr}.tcard{width:300px;height:380px}.mini .tcard{width:260px;height:320px}.snap,.pills{margin:0;padding-left:0;padding-right:0}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;scroll-behavior:auto!important}.fade{opacity:1}}
`;

const header = () => `<header class="hdr"><div class="hdr-in"><a class="brand" href="/"><img src="/logo.png" alt="" width="30" height="30">Pathfynder</a><nav class="nav" aria-label="Main"><a href="/rides">Routes</a><a href="/blog">Blog</a><a class="go" href="/explore">Find a ride</a></nav></div></header>`;
const footer = (cls = '') => `<footer class="ftr ${cls}"><div class="ftr-in"><span>&copy; Pathfynder Car Pool Inc.</span><span><a href="/terms">Terms</a> &middot; <a href="/privacy">Privacy</a></span></div></footer>`;

function head({ title, description, canonical, image, type, extra = '', ld = [] }) {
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
<link rel="alternate" type="application/rss+xml" title="Pathfynder Blog" href="/blog/rss.xml">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title.replace(/ \| Pathfynder$/, ''))}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:site_name" content="Pathfynder">
${extra}<meta name="twitter:card" content="summary_large_image">
<style>${CSS}</style>
<script>document.documentElement.className+=' js'</script>
${ld.map((o) => `<script type="application/ld+json">${jsonLd(o)}</script>`).join('\n')}
</head>`;
}

const org = { '@type': 'Organization', name: 'Pathfynder', url: SITE, logo: { '@type': 'ImageObject', url: `${SITE}/logo.png` } };
const postUrl = (p) => `${SITE}/blog/${p.slug}`;
const stamp = (p) => `<span class="chip">${catOf(p.category).e} ${esc(p.category)}</span>`;
const metaLine = (p) => `${fmtDate(p.date)} &middot; ${p.mins} min read`;
const tallCard = (p, i = 0) => `<a class="tcard fade" style="--i:${i};${p.cover ? '' : `background:${catOf(p.category).g}`}" href="/blog/${esc(p.slug)}">${p.cover ? `<img src="${esc(p.cover.url)}" alt="" loading="lazy" width="300" height="380">` : `<span class="big" aria-hidden="true">${catOf(p.category).e}</span>`}${stamp(p)}<p class="t">${esc(p.title)}</p><p class="m">${metaLine(p)}</p></a>`;
const feedCard = (p, i = 0) => `<a class="fcard fade" style="--i:${i}" data-category="${esc(p.category)}" href="/blog/${esc(p.slug)}"><span class="fmedia" style="${p.cover ? '' : `background:${catOf(p.category).g}`}">${p.cover ? `<img src="${esc(p.cover.url)}" alt="" loading="lazy" width="640" height="360">` : `<span class="big" aria-hidden="true">${catOf(p.category).e}</span>`}${stamp(p)}</span><span class="fbody"><span class="t" style="display:block">${esc(p.title)}</span><span class="d" style="display:block">${esc(p.description)}</span><span class="m" style="display:block">${metaLine(p)}</span></span></a>`;

const VIDEO_JS = `document.addEventListener('click',function(e){var b=e.target.closest('.yt-box');if(!b||b.querySelector('iframe'))return;var f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+b.getAttribute('data-id')+'?autoplay=1';f.title=b.getAttribute('data-title');f.allow='autoplay; encrypted-media; picture-in-picture';f.allowFullscreen=true;b.textContent='';b.appendChild(f)});`;
const POST_JS = `(function(){var d=document,h=d.documentElement,bar=d.getElementById('prog'),t=d.getElementById('toast'),sb=d.getElementById('sb'),c=d.getElementById('copy'),n=d.getElementById('nshare'),tm;
function upd(){var m=h.scrollHeight-h.clientHeight;bar.style.transform='scaleX('+(m>0?Math.min(1,Math.max(0,h.scrollTop/m)):0)+')'}
addEventListener('scroll',upd,{passive:true});addEventListener('resize',upd);upd();
function toast(s){t.textContent=s;t.classList.add('on');clearTimeout(tm);tm=setTimeout(function(){t.classList.remove('on')},1800)}
var U=sb.getAttribute('data-url'),T=sb.getAttribute('data-title');
if(c){c.hidden=false;c.addEventListener('click',function(){function fb(){var i=d.createElement('input');i.value=U;i.style.cssText='position:fixed;opacity:0';d.body.appendChild(i);i.select();i.setSelectionRange(0,999);var ok=false;try{ok=d.execCommand('copy')}catch(e){}d.body.removeChild(i);toast(ok?'Copied \\u2705':'Select and copy the link')}
if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(U).then(function(){toast('Copied \\u2705')},fb)}else fb()})}
if(n&&navigator.share){n.hidden=false;n.addEventListener('click',function(){navigator.share({title:T,url:U}).catch(function(){})})}
})();`;
const INDEX_JS = `(function(){var d=document,pills=d.querySelectorAll('.pill'),cards=d.querySelectorAll('#feed [data-category]'),tr=d.getElementById('trending'),em=d.getElementById('none'),en=d.getElementById('none-cat');
pills.forEach(function(b){b.addEventListener('click',function(){var c=b.getAttribute('data-cat'),k=0;pills.forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false')});
cards.forEach(function(x){var s=c==='All'||x.getAttribute('data-category')===c;x.hidden=!s;if(s)k++});
if(tr)tr.hidden=c!=='All';em.hidden=k>0;en.textContent=c==='All'?'':c})})})();`;

function renderPost(p, all) {
  const url = postUrl(p);
  const image = p.cover ? p.cover.url : `${SITE}/api/og`;
  const modified = p.updated || p.date;
  const ld = [
    {
      '@context': 'https://schema.org', '@type': 'NewsArticle', headline: p.title, description: p.description,
      image: [image], datePublished: isoDT(p.date), dateModified: isoDT(modified),
      author: { '@type': 'Organization', name: 'Pathfynder', url: SITE }, publisher: org,
      mainEntityOfPage: { '@type': 'WebPage', '@id': url }, articleSection: p.category,
      keywords: (p.tags || []).join(', '), citation: p.sources.map((s) => s.url),
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE}/blog` },
        { '@type': 'ListItem', position: 3, name: p.title, item: url },
      ],
    },
  ];
  if (p.faq) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: p.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
  const cover = p.cover
    ? `<figure class="cover"><img src="${esc(p.cover.url)}" alt="${esc(p.cover.alt)}" width="1280" height="720"><figcaption>${p.cover.credit_url ? `<a href="${esc(p.cover.credit_url)}" target="_blank" rel="noopener">${esc(p.cover.credit)}</a>` : esc(p.cover.credit)}${p.cover.license ? ` &middot; ${esc(p.cover.license)}` : ''}</figcaption></figure>`
    : `<div class="banner" style="background:${catOf(p.category).g}" aria-hidden="true"><span>${catOf(p.category).e}</span></div>`;
  const tldr = p.tldr ? `<section class="tldr" aria-label="TL;DR"><div class="tldr-in"><h2>TL;DR ⚡</h2><ul>${p.tldr.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div></section>` : '';
  const v = p.video;
  const video = v ? `<div class="yt"><button type="button" class="yt-box" data-id="${esc(v.youtube_id)}" data-title="${esc(v.title)}" style="background-image:url('https://i.ytimg.com/vi/${esc(v.youtube_id)}/hqdefault.jpg')" aria-label="Play video: ${esc(v.title)}"><span class="yt-play"></span></button><p>Video: ${esc(v.title)} &mdash; ${esc(v.channel)}</p></div>` : '';
  const faq = p.faq ? `<section class="faq"><h2>Frequently asked questions</h2>${p.faq.map((f) => `<details class="qa"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</section>` : '';
  const sources = `<section class="sources"><h2>Sources</h2><ol>${p.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a><span class="pub">${esc(s.publisher)}${s.date ? `, ${fmtDate(s.date)}` : ''}</span></li>`).join('')}</ol></section>`;
  const more = all.filter((x) => x.slug !== p.slug).slice(0, 4);
  const moreHtml = more.length ? `<section class="more mini"><h2>More from the blog</h2><div class="snap">${more.map(tallCard).join('')}</div></section>` : '';
  const routesHtml = TOP_ROUTES.length ? `<section class="more"><h2>Popular routes</h2><ul class="rt-links">${TOP_ROUTES.map((r) => `<li><a href="/rides/${routeSlugOf(r.from)}-to-${routeSlugOf(r.to)}">${esc(r.from)} to ${esc(r.to)}</a></li>`).join('')}</ul></section>` : '';
  const extra = `<meta property="article:published_time" content="${isoDT(p.date)}">\n${p.updated ? `<meta property="article:modified_time" content="${isoDT(p.updated)}">\n` : ''}<meta property="article:section" content="${esc(p.category)}">\n`;
  const wa = `https://wa.me/?text=${encodeURIComponent(`${p.title} ${url}`)}`;
  const xs = `https://x.com/intent/post?text=${encodeURIComponent(p.title)}&amp;url=${encodeURIComponent(url)}`;
  const share = `<div class="sharebar" id="sb" data-url="${esc(url)}" data-title="${esc(p.title)}"><div class="sb-in"><a class="sb-go" href="/explore">🚗 Find a ride</a><a class="sb-i" href="${wa}" target="_blank" rel="noopener" aria-label="Share on WhatsApp" title="WhatsApp">💬</a><button type="button" class="sb-i" id="copy" aria-label="Copy link" title="Copy link" hidden>🔗</button><a class="sb-i" href="${xs}" target="_blank" rel="noopener" aria-label="Share on X" title="Share on X">X</a><button type="button" class="sb-i" id="nshare" aria-label="Share" title="Share" hidden>↗</button></div></div><div class="toast" id="toast" role="status" aria-live="polite"></div>`;
  return `${head({ title: `${p.title} | Pathfynder`, description: p.description, canonical: url, image, type: 'article', extra, ld })}
<body>
<div class="prog" id="prog" aria-hidden="true"></div>
${header()}
<main class="wrap post"><article>
<a class="chip" href="/blog">${catOf(p.category).e} ${esc(p.category)}</a>
<h1>${esc(p.title)}</h1>
<p class="meta"><time datetime="${esc(p.date)}">${fmtDate(p.date)}</time>${p.updated && p.updated !== p.date ? ` &middot; Updated ${fmtDate(p.updated)}` : ''} &middot; ${p.mins} min read</p>
${cover}
${tldr}
<div class="body">${p.html}</div>
${video}
${faq}
${sources}
</article>
<aside class="cta"><div class="cta-in"><h2>Travelling in Ontario?</h2><p>Find or share a ride on Pathfynder.</p><a class="btn" href="/explore">Find or share a ride</a></div></aside>
${routesHtml}
${moreHtml}
</main>
${footer('post-ftr')}
${share}
<script>${VIDEO_JS}${POST_JS}</script>
</body>
</html>
`;
}

function renderIndex(posts) {
  const url = `${SITE}/blog`;
  const desc = 'News and guides for students and the South Asian community travelling in Ontario: immigration updates, student life, events and travel.';
  const ld = [
    { '@context': 'https://schema.org', '@type': 'Blog', name: 'Pathfynder Blog', url, description: desc, publisher: org, blogPost: posts.slice(0, 30).map((p) => ({ '@type': 'BlogPosting', headline: p.title, url: postUrl(p), datePublished: isoDT(p.date) })) },
    { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: posts.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: postUrl(p), name: p.title })) },
  ];
  const pills = `<div class="pills" role="group" aria-label="Filter by category"><button type="button" class="pill" data-cat="All" aria-pressed="true">All</button>${CATEGORIES.map((c) => `<button type="button" class="pill" data-cat="${c}" aria-pressed="false">${CAT[c].e} ${c}</button>`).join('')}</div>`;
  const body = posts.length
    ? `${pills}
<section id="trending"><h2 class="sec-h">Trending 📈</h2><div class="snap">${posts.slice(0, 5).map(tallCard).join('')}</div></section>
<h2 class="sec-h">Latest</h2>
<div class="feed" id="feed">${posts.map(feedCard).join('')}</div>
<div class="empty" id="none" hidden><b>Nothing here yet 👀</b><span>No <span id="none-cat"></span> posts yet. Check back soon.</span></div>`
    : '<div class="empty"><b>No posts yet</b>Check back soon.</div>';
  return `${head({ title: 'Pathfynder Blog | News and guides for Ontario students', description: desc, canonical: url, image: `${SITE}/api/og`, type: 'website', ld })}
<body>
${header()}
<main class="wrap wide">
<section class="hero"><p class="eyebrow">Pathfynder Blog</p>
<h1><span class="grad">What's happening</span> 🔥</h1>
<p class="lead">News, hacks and guides for students and the desi community in Ontario.</p></section>
${body}
</main>
${footer()}
${posts.length ? `<script>${INDEX_JS}</script>` : ''}
</body>
</html>
`;
}

const rfc822 = (s) => new Date(isoDT(s)).toUTCString();

function renderRss(posts) {
  const items = posts.slice(0, 30).map((p) => `<item><title>${esc(p.title)}</title><link>${postUrl(p)}</link><guid isPermaLink="true">${postUrl(p)}</guid><pubDate>${rfc822(p.date)}</pubDate><category>${esc(p.category)}</category><description>${esc(p.description)}</description></item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Pathfynder Blog</title><link>${SITE}/blog</link><description>News and guides for students and the South Asian community travelling in Ontario</description><language>en-ca</language>
<atom:link href="${SITE}/blog/rss.xml" rel="self" type="application/rss+xml"/>
${items}
</channel></rss>
`;
}

function renderNewsSitemap(posts, today) {
  const cutoff = new Date(today + 'T00:00:00Z'); cutoff.setUTCDate(cutoff.getUTCDate() - 2);
  const min = cutoff.toISOString().slice(0, 10);
  const recent = posts.filter((p) => p.date >= min);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${recent.map((p) => `<url><loc>${postUrl(p)}</loc><news:news><news:publication><news:name>Pathfynder</news:name><news:language>en</news:language></news:publication><news:publication_date>${p.date}</news:publication_date><news:title>${esc(p.title)}</news:title></news:news></url>`).join('\n')}
</urlset>
`;
}

function appendSitemap(posts) {
  const f = path.join(OUT_DIR, 'sitemap.xml');
  if (!fs.existsSync(f)) return;
  let xml = fs.readFileSync(f, 'utf8');
  const entries = [{ loc: `${SITE}/blog`, lastmod: posts[0] ? (posts[0].updated || posts[0].date) : null }, ...posts.map((p) => ({ loc: postUrl(p), lastmod: p.updated || p.date }))];
  const add = entries.filter((u) => !xml.includes(`<loc>${u.loc}</loc>`)).map((u) => `  <url>\n    <loc>${u.loc}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ''}\n  </url>\n`).join('');
  if (add && xml.includes('</urlset>')) fs.writeFileSync(f, xml.replace('</urlset>', add + '</urlset>'));
}

// ---------- main ----------
const { posts, bad, total, today } = loadPosts();
if (CHECK) {
  console.log(`${total - bad}/${total} posts valid`);
  process.exit(bad ? 1 : 0);
}
const dir = path.join(OUT_DIR, 'blog');
fs.mkdirSync(dir, { recursive: true });
for (const p of posts) fs.writeFileSync(path.join(dir, `${p.slug}.html`), renderPost(p, posts));
fs.writeFileSync(path.join(dir, 'index.html'), renderIndex(posts));
fs.writeFileSync(path.join(dir, 'rss.xml'), renderRss(posts));
fs.writeFileSync(path.join(dir, 'news-sitemap.xml'), renderNewsSitemap(posts, today));
appendSitemap(posts);
console.log(`blog: built ${posts.length} post(s), skipped ${bad}, into ${dir}`);
