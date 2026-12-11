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
const SITE = 'https://www.pathfynder.ca';
const CATEGORIES = ['Immigration', 'Students', 'Community', 'Travel', 'Jobs', 'Housing', 'Weather', 'Events'];
const COVER_HOSTS = ['upload.wikimedia.org', 'images.unsplash.com', 'images.pexels.com'];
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
  if (!body) e.push('body is empty');
  // No phone-number-like strings (links and ISO dates are removed first; need >= 10 digits)
  const scrub = (t) => String(t).replace(/\]\([^)]*\)/g, ']').replace(/https?:\/\/\S+/g, ' ').replace(/\d{4}-\d{2}-\d{2}/g, ' ');
  const texts = [body, fm.title, fm.description, ...(Array.isArray(fm.faq) ? fm.faq.flatMap((f) => [f && f.q, f && f.a]) : [])];
  for (const t of texts) {
    for (const hit of scrub(t || '').match(/\+?\d[\d\s().-]{8,}\d/g) || []) {
      if (hit.replace(/\D/g, '').length >= 10) { e.push(`phone-number-like string found: "${hit.trim()}"`); break; }
    }
  }
  return e;
}

function loadPosts() {
  const today = torontoToday();
  const files = fs.existsSync(POSTS_DIR) ? fs.readdirSync(POSTS_DIR).filter((f) => f.endsWith('.md')).sort() : [];
  const ok = []; let bad = 0;
  for (const file of files) {
    const p = parseFile(file);
    const errors = p.errors || validate(file, p.fm, p.body, today);
    if (errors.length) { bad++; console.warn(`${CHECK ? 'INVALID' : 'SKIPPED'} ${file}:\n  - ${errors.join('\n  - ')}`); continue; }
    const wc = wordCount(p.body);
    if (wc < 400 || wc > 1400) console.warn(`note ${file}: body is ${wc} words (target 600-1000)`);
    ok.push({ ...p.fm, body: p.body, file, html: marked.parse(p.body), mins: readMins(p.body) });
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
const CSS = `
:root{--hdr:#008069;--hdr-t:#fff;--cta:#25D366;--bg:#F0F2F5;--card:#fff;--text:#111B21;--sec:#667781;--line:#E9EDEF;--accent:#008069;--chip:#E7F6F1;--chip-t:#006B57}
@media(prefers-color-scheme:dark){:root{--hdr:#202C33;--bg:#0B141A;--card:#202C33;--text:#E9EDEF;--sec:#8696A0;--line:#2A3942;--accent:#00A884;--chip:#0B3B33;--chip-t:#7FE0C9}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:17px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
a{color:var(--accent)}
img{max-width:100%}
.hdr{position:sticky;top:0;z-index:10;background:var(--hdr);color:var(--hdr-t)}
.hdr-in{max-width:960px;margin:0 auto;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px}
.brand{display:flex;align-items:center;gap:8px;color:#fff;text-decoration:none;font-weight:700;font-size:18px}
.brand img{width:30px;height:30px;border-radius:8px;object-fit:cover}
.nav{display:flex;gap:4px;align-items:center}
.nav a{color:#fff;text-decoration:none;font-size:14px;font-weight:600;padding:8px 10px;border-radius:8px;opacity:.92}
.nav a:hover{background:rgba(255,255,255,.14)}
.wrap{max-width:720px;margin:0 auto;padding:20px 16px 40px}
.wrap.wide{max-width:960px}
.chip{display:inline-block;background:var(--chip);color:var(--chip-t);font-size:12px;font-weight:700;letter-spacing:.3px;text-transform:uppercase;padding:4px 10px;border-radius:999px;text-decoration:none}
h1{font-size:28px;line-height:1.2;margin:12px 0 8px;letter-spacing:-.3px}
.meta{color:var(--sec);font-size:14px;margin:0 0 18px}
.cover{margin:0 0 22px}
.cover img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:12px;background:var(--line)}
.cover figcaption{font-size:12.5px;color:var(--sec);margin-top:6px;line-height:1.4}
.body h2{font-size:22px;line-height:1.3;margin:32px 0 8px}
.body h3{font-size:18px;line-height:1.3;margin:24px 0 6px}
.body p{margin:0 0 16px}
.body ul,.body ol{margin:0 0 16px;padding-left:22px}
.body li{margin:0 0 6px}
.body blockquote{margin:0 0 16px;padding:4px 16px;border-left:4px solid var(--accent);color:var(--sec);background:var(--card);border-radius:0 8px 8px 0}
.body a{text-underline-offset:2px;overflow-wrap:anywhere}
.body table{border-collapse:collapse;width:100%;margin:0 0 16px;font-size:15px;display:block;overflow-x:auto}
.body th,.body td{border:1px solid var(--line);padding:6px 10px;text-align:left}
.body code{background:var(--line);padding:1px 5px;border-radius:4px;font-size:.92em}
.yt{margin:28px 0}
.yt-box{position:relative;display:block;width:100%;aspect-ratio:16/9;border:0;padding:0;border-radius:12px;overflow:hidden;background:#000 center/cover no-repeat;cursor:pointer}
.yt-box iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.yt-play{position:absolute;left:50%;top:50%;width:64px;height:44px;margin:-22px 0 0 -32px;background:#e62117;border-radius:12px}
.yt-play:after{content:"";position:absolute;left:26px;top:13px;border-left:16px solid #fff;border-top:9px solid transparent;border-bottom:9px solid transparent}
.yt p{font-size:13px;color:var(--sec);margin:6px 0 0}
.faq,.sources{margin-top:32px}
.faq h2,.sources h2,.more h2{font-size:22px;margin:0 0 10px}
.faq h3{font-size:17px;margin:16px 0 4px}
.faq p{margin:0}
.sources ol{padding-left:22px;margin:0}
.sources li{margin:0 0 8px;font-size:15px;overflow-wrap:anywhere}
.sources .pub{color:var(--sec)}
.cta{margin:36px 0;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px;text-align:center}
.cta h2{font-size:20px;margin:0 0 6px}
.cta p{margin:0 0 14px;color:var(--sec);font-size:15px}
.btn{display:inline-block;background:var(--cta);color:#06310f;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:999px;font-size:16px}
.more{margin-top:32px}
.cards{display:grid;gap:12px;grid-template-columns:1fr}
.card{display:flex;gap:12px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;text-decoration:none;color:var(--text)}
.card:hover{border-color:var(--accent)}
.card img{width:96px;height:72px;object-fit:cover;border-radius:8px;flex:none;background:var(--line)}
.card .t{font-weight:700;font-size:16px;line-height:1.3;margin:4px 0 2px}
.card .d{font-size:14px;color:var(--sec);line-height:1.4;margin:0}
.card .m{font-size:12.5px;color:var(--sec)}
.rt-links{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.rt-links a{display:inline-block;background:var(--card);border:1px solid var(--line);color:var(--text);text-decoration:none;font-size:14.5px;padding:8px 14px;border-radius:999px}
.rt-links a:hover{border-color:var(--accent)}
.lead{color:var(--sec);margin:0 0 20px}
.empty{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:24px;text-align:center;color:var(--sec)}
.ftr{background:var(--card);border-top:1px solid var(--line);color:var(--sec);font-size:13px}
.ftr-in{max-width:960px;margin:0 auto;padding:18px 16px;display:flex;flex-wrap:wrap;gap:8px 16px;justify-content:space-between}
.ftr a{color:var(--sec)}
@media(min-width:700px){h1{font-size:34px}.cards.grid{grid-template-columns:1fr 1fr}}
`;

const header = () => `<header class="hdr"><div class="hdr-in"><a class="brand" href="/"><img src="/logo.png" alt="" width="30" height="30">Pathfynder</a><nav class="nav" aria-label="Main"><a href="/blog">Blog</a><a href="/explore">Find a ride</a></nav></div></header>`;
const footer = () => `<footer class="ftr"><div class="ftr-in"><span>&copy; Pathfynder Car Pool Inc.</span><span><a href="/terms">Terms</a> &middot; <a href="/privacy">Privacy</a></span></div></footer>`;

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
${ld.map((o) => `<script type="application/ld+json">${jsonLd(o)}</script>`).join('\n')}
</head>`;
}

const org = { '@type': 'Organization', name: 'Pathfynder', url: SITE, logo: { '@type': 'ImageObject', url: `${SITE}/logo.png` } };
const postUrl = (p) => `${SITE}/blog/${p.slug}`;
const cardHtml = (p) => `<a class="card" href="/blog/${esc(p.slug)}">${p.cover ? `<img src="${esc(p.cover.url)}" alt="" loading="lazy" width="96" height="72">` : ''}<span><span class="chip">${esc(p.category)}</span><div class="t">${esc(p.title)}</div><p class="m">${fmtDate(p.date)}</p><p class="d">${esc(p.description)}</p></span></a>`;

const VIDEO_JS = `document.addEventListener('click',function(e){var b=e.target.closest('.yt-box');if(!b||b.querySelector('iframe'))return;var f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+b.getAttribute('data-id')+'?autoplay=1';f.title=b.getAttribute('data-title');f.allow='autoplay; encrypted-media; picture-in-picture';f.allowFullscreen=true;b.textContent='';b.appendChild(f)});`;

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
  const cover = p.cover ? `<figure class="cover"><img src="${esc(p.cover.url)}" alt="${esc(p.cover.alt)}" width="1280" height="720"><figcaption>${p.cover.credit_url ? `<a href="${esc(p.cover.credit_url)}" target="_blank" rel="noopener">${esc(p.cover.credit)}</a>` : esc(p.cover.credit)}${p.cover.license ? ` &middot; ${esc(p.cover.license)}` : ''}</figcaption></figure>` : '';
  const v = p.video;
  const video = v ? `<div class="yt"><button type="button" class="yt-box" data-id="${esc(v.youtube_id)}" data-title="${esc(v.title)}" style="background-image:url('https://i.ytimg.com/vi/${esc(v.youtube_id)}/hqdefault.jpg')" aria-label="Play video: ${esc(v.title)}"><span class="yt-play"></span></button><p>Video: ${esc(v.title)} &mdash; ${esc(v.channel)}</p></div>` : '';
  const faq = p.faq ? `<section class="faq"><h2>Frequently asked questions</h2>${p.faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}</section>` : '';
  const sources = `<section class="sources"><h2>Sources</h2><ol>${p.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a> <span class="pub">&mdash; ${esc(s.publisher)}${s.date ? `, ${fmtDate(s.date)}` : ''}</span></li>`).join('')}</ol></section>`;
  const more = all.filter((x) => x.slug !== p.slug).slice(0, 3);
  const moreHtml = more.length ? `<section class="more"><h2>More from the blog</h2><div class="cards">${more.map(cardHtml).join('')}</div></section>` : '';
  const routesHtml = TOP_ROUTES.length ? `<section class="more"><h2>Popular routes</h2><ul class="rt-links">${TOP_ROUTES.map((r) => `<li><a href="/rides/${routeSlugOf(r.from)}-to-${routeSlugOf(r.to)}">${esc(r.from)} to ${esc(r.to)}</a></li>`).join('')}</ul></section>` : '';
  const extra = `<meta property="article:published_time" content="${isoDT(p.date)}">\n${p.updated ? `<meta property="article:modified_time" content="${isoDT(p.updated)}">\n` : ''}<meta property="article:section" content="${esc(p.category)}">\n`;
  return `${head({ title: `${p.title} | Pathfynder`, description: p.description, canonical: url, image, type: 'article', extra, ld })}
<body>
${header()}
<main class="wrap"><article>
<a class="chip" href="/blog">${esc(p.category)}</a>
<h1>${esc(p.title)}</h1>
<p class="meta"><time datetime="${esc(p.date)}">${fmtDate(p.date)}</time>${p.updated && p.updated !== p.date ? ` &middot; Updated ${fmtDate(p.updated)}` : ''} &middot; ${p.mins} min read</p>
${cover}
<div class="body">${p.html}</div>
${video}
${faq}
${sources}
</article>
<aside class="cta"><h2>Travelling in Ontario?</h2><p>Find or share a ride on Pathfynder.</p><a class="btn" href="/explore">Find or share a ride</a></aside>
${moreHtml}
${routesHtml}
</main>
${footer()}
<script>${VIDEO_JS}</script>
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
  return `${head({ title: 'Pathfynder Blog | News and guides for Ontario students', description: desc, canonical: url, image: `${SITE}/api/og`, type: 'website', ld })}
<body>
${header()}
<main class="wrap wide">
<h1>Pathfynder Blog</h1>
<p class="lead">News and guides for students and the South Asian community travelling in Ontario</p>
${posts.length ? `<div class="cards grid">${posts.map(cardHtml).join('')}</div>` : '<div class="empty">No posts yet. Check back soon.</div>'}
</main>
${footer()}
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
