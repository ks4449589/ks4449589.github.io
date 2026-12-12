#!/usr/bin/env node
/**
 * Generate crawlable static article pages from the Owner panel's JSON export.
 *
 * Usage:
 *   node scripts/generate-static-articles.mjs sarkari-setu-articles-export.json
 *
 * Optional:
 *   --out articles
 *   --sitemap sitemap.xml
 *
 * Only run with an Owner-generated export. No Firebase credentials are needed.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const input = args.find((arg) => !arg.startsWith('--')) || 'sarkari-setu-articles-export.json';
function option(name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}
const outputDir = option('--out', 'articles');
const sitemapPath = option('--sitemap', 'sitemap.xml');
const SITE_URL = 'https://ks4449589.github.io';
const FIXED_SLUGS = {
  'art-rtps-bihar': 'bihar-jati-aay-niwas-online-apply-2026',
  'art-ayushman-card': 'ayushman-card-download-online-apply-2026',
  'art-bihar-scholarship': 'bihar-board-scholarship-2026',
  'art-pm-kisan': 'pm-kisan-samman-nidhi-ekyc',
  'art-pan-card': 'pan-card-correction-online-2026',
  'art-bssc-admit': 'bssc-inter-level-admit-card-2026'
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}
function slugify(value) {
  return String(value || '').toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'article';
}
function safeUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}
function cleanArticleHtml(html, idToPath) {
  let value = String(html || '');
  // Article content is Owner-authored, but exported HTML is still treated as untrusted.
  value = value.replace(/<!--[\\s\\S]*?-->/g, '');
  value = value.replace(/<(script|style|iframe|object|embed|form|input|button|textarea|select|svg|math|template|base|meta|link|audio|video|source|portal)\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>/gi, '');
  value = value.replace(/<(script|style|iframe|object|embed|form|input|button|textarea|select|svg|math|template|base|meta|link|audio|video|source|portal)\\b[^>]*\\/?>/gi, '');
  value = value.replace(/\\s+on[a-z]+\\s*=\\s*("[^"]*"|'[^']*'|[^\\s>]+)/gi, '');
  value = value.replace(/\\s+(srcdoc|style)\\s*=\\s*("[^"]*"|'[^']*'|[^\\s>]+)/gi, '');
  // Remove dangerous URL schemes in quoted or unquoted URL-bearing attributes.
  value = value.replace(/\\s+(href|src|xlink:href|action|formaction)\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))/gi,
    (match, attr, whole, doubleValue, singleValue, bareValue) => {
      const raw = doubleValue ?? singleValue ?? bareValue ?? '';
      const normalized = raw.replace(/[\\u0000-\\u0020]+/g, '').toLowerCase();
      if (/^(javascript|vbscript|data):/.test(normalized)) return '';
      return ' ' + attr + '="' + escapeHtml(raw) + '"';
    });
  value = value.replace(/<(a)\\b([^>]*?)data-article-id=(["'])([^"']+)\\3([^>]*)>/gi, (match, tag, before, quote, targetId, after) => {
    const target = idToPath.get(targetId);
    if (!target) return '<span>';
    return '<a' + before.replace(/\\s+href\\s*=\\s*("[^"]*"|'[^']*'|[^\\s>]+)/gi, '') +
      ' href="' + escapeHtml(target) + '"' + after.replace(/\\s+href\\s*=\\s*("[^"]*"|'[^']*'|[^\\s>]+)/gi, '') + '>';
  });
  return value;
}
function pageHtml(article, canonical, idToPath) {
  const title = escapeHtml(article.title);
  const description = escapeHtml(article.summary || article.title);
  const category = escapeHtml(article.category || 'Latest Update');
  const date = escapeHtml(article.date || '');
  const readTime = escapeHtml(article.readTime || '3 Min Read');
  const image = safeUrl(article.image);
  const body = cleanArticleHtml(article.content, idToPath);
  const links = (Array.isArray(article.links) ? article.links : []).map((link) => {
    const url = String(link.url || '');
    const internalId = url.startsWith('#article/') ? url.slice(9) : '';
    const href = internalId ? (idToPath.get(internalId) || '') : safeUrl(url);
    if (!href) return '';
    return '<li><strong>' + escapeHtml(link.label || 'Link') + ':</strong> <a href="' +
      escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">' +
      escapeHtml(link.text || 'Open') + '</a></li>';
  }).filter(Boolean).join('\n');
  const imageMeta = image ? '<meta property="og:image" content="' + escapeHtml(image) + '">' : '';
  const imageTag = image ? '<img class="hero" src="' + escapeHtml(image) + '" alt="' + title + '" loading="lazy">' : '';
  const parsedPublishedDate = new Date(String(article.date || ''));
  const publishedDate = Number.isNaN(parsedPublishedDate.getTime())
    ? undefined : parsedPublishedDate.toISOString().slice(0, 10);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: String(article.title || ''),
    description: String(article.summary || ''),
    ...(publishedDate ? { datePublished: publishedDate } : {}),
    inLanguage: 'hi-IN',
    mainEntityOfPage: canonical,
    author: { '@type': 'Organization', name: 'Sarkari Setu' },
    publisher: { '@type': 'Organization', name: 'Sarkari Setu' }
  };
  return `<!doctype html>
<html lang="hi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} | सरकारी सेतु</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${canonical}">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:type" content="article">
<meta property="og:site_name" content="सरकारी सेतु">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${canonical}">
${imageMeta}
<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
*{box-sizing:border-box}body{margin:0;background:#f1f5f9;color:#0f172a;font-family:Arial,"Noto Sans Devanagari",sans-serif;line-height:1.75}
main{max-width:850px;margin:28px auto;padding:28px;background:#fff;border:1px solid #e2e8f0;border-radius:16px}
header{border-bottom:1px solid #e2e8f0;padding-bottom:18px;margin-bottom:22px}.brand{font-weight:800;color:#1e3a8a;text-decoration:none}
h1{font-size:clamp(1.55rem,4vw,2.2rem);line-height:1.35;margin:14px 0}
.meta{color:#64748b;font-size:.9rem}.category{color:#1d4ed8;font-weight:700}.hero{width:100%;height:auto;max-height:420px;object-fit:cover;border-radius:12px;margin:18px 0}
.article-content h2{font-size:1.35rem;color:#1e3a8a;margin-top:1.6rem;border-left:4px solid #dc2626;padding-left:.7rem}
.article-content h3{font-size:1.15rem;margin-top:1.3rem}.article-content p{margin:0 0 1rem}
.article-content ul,.article-content ol{padding-left:1.5rem}.article-content li{margin:.4rem 0}
.article-content a{color:#1d4ed8;overflow-wrap:anywhere}.sarkari-table{width:100%;border-collapse:collapse;display:block;overflow-x:auto}
.sarkari-table th{background:#1e3a8a;color:#fff}.sarkari-table th,.sarkari-table td{padding:9px;border:1px solid #cbd5e1}
.box-blue,.box-yellow,.box-green{padding:14px;margin:16px 0;border-radius:10px}
.box-blue{background:#eff6ff;border-left:4px solid #2563eb}.box-yellow{background:#fefce8;border-left:4px solid #d97706}.box-green{background:#ecfdf5;border-left:4px solid #059669}
footer{margin-top:28px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:.9rem}
@media(max-width:600px){main{margin:0;padding:18px 14px;border-radius:0;border-left:0;border-right:0}.article-content p{font-size:1rem}}
</style>
</head>
<body><main>
<header><a class="brand" href="/">सरकारी सेतु • Sarkari Setu</a><div class="meta"><span class="category">${category}</span> · ${date} · ${readTime}</div>
<h1>${title}</h1><p>${description}</p>${imageTag}</header>
<article class="article-content">${body}</article>
${links ? '<section><h2>महत्वपूर्ण लिंक</h2><ul>' + links + '</ul></section>' : ''}
<footer><a href="/">← सरकारी सेतु के होमपेज पर वापस जाएँ</a><p>जानकारी में बदलाव संभव है। आवेदन करने से पहले संबंधित आधिकारिक पोर्टल पर विवरण अवश्य जाँचें।</p></footer>
</main></body></html>`;
}

if (!fs.existsSync(input)) {
  console.error('Export file not found: ' + input);
  console.error('Owner panel में login करके SEO Export बटन से JSON डाउनलोड करें।');
  process.exit(1);
}
const data = JSON.parse(fs.readFileSync(input, 'utf8'));
if (data.schemaVersion !== 1 || !Array.isArray(data.articles)) {
  throw new Error('Unsupported export format. Expected schemaVersion 1 and articles[].');
}
const valid = data.articles.filter((article) => article && article.id && article.title && article.content);
const idToPath = new Map();
const usedSlugs = new Set();
for (const article of valid) {
  let slug = FIXED_SLUGS[article.id] || slugify(article.title);
  if (usedSlugs.has(slug)) slug += '-' + slugify(article.id).slice(0, 18);
  usedSlugs.add(slug);
  idToPath.set(article.id, '/articles/' + slug + '/');
}
fs.mkdirSync(outputDir, { recursive: true });
for (const article of valid) {
  const urlPath = idToPath.get(article.id);
  const slug = urlPath.split('/').filter(Boolean).at(-1);
  const folder = path.join(outputDir, slug);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'index.html'), pageHtml(article, SITE_URL + urlPath, idToPath), 'utf8');
}
const urls = [SITE_URL + '/', ...[...idToPath.values()].map((url) => SITE_URL + url)];
const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((url) => '  <url><loc>' + escapeHtml(url) + '</loc></url>').join('\n') +
  '\n</urlset>\n';
fs.writeFileSync(sitemapPath, sitemap, 'utf8');
console.log('Generated ' + valid.length + ' static article pages and updated ' + sitemapPath + '.');
