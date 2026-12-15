// Uso: npm run build && npm run check:seo
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as cheerio from 'cheerio';

const DIST = 'dist';
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f).replaceAll('\\', '/'); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(DIST).filter((f) => f.endsWith('.html'));
const paths = new Set(files.map((f) => '/' + f.slice(DIST.length + 1).replace(/index\.html$/, '').replace(/\.html$/, '')).map((p) => (p.length > 1 ? p.replace(/\/$/, '') : p)));
const staticOk = (p) => existsSync(join(DIST, p));
const problems = []; const titles = new Map(); const descs = new Map();
const add = (f, m) => problems.push(`${f.slice(DIST.length)}: ${m}`);

for (const f of files) {
  const $ = cheerio.load(readFileSync(f, 'utf-8'));
  const t = $('title').text().trim(), d = $('meta[name=description]').attr('content')?.trim() ?? '';
  const canon = $('link[rel=canonical]').attr('href');
  if (!t) add(f, 'sem <title>'); if (t.length > 70) add(f, `title longo (${t.length})`);
  if (!d) add(f, 'sem meta description'); else if (d.length > 165) add(f, `description longa (${d.length})`);
  if (!canon && !f.endsWith('/404.html')) add(f, 'sem canonical'); // 404 sem canonical é intencional (PR2)
  if ($('h1').length !== 1) add(f, `${$('h1').length} <h1>`);
  if ($('html').attr('lang') !== 'pt-BR') add(f, 'lang incorreto');
  if (!$('meta[property="og:image"]').attr('content')) add(f, 'sem og:image');
  $('script[type="application/ld+json"]').each((_, s) => { try { JSON.parse($(s).text()); } catch { add(f, 'JSON-LD inválido'); } });
  $('img').each((_, i) => { if ($(i).attr('alt') === undefined) add(f, `img sem alt: ${$(i).attr('src')}`); });
  const noindex = /noindex/.test($('meta[name=robots]').attr('content') ?? '');
  if (!noindex) { titles.set(t, [...(titles.get(t) ?? []), f]); descs.set(d, [...(descs.get(d) ?? []), f]); }
  $('a[href^="/"]').each((_, a) => {
    const h = $(a).attr('href').split('#')[0].split('?')[0]; if (!h || h === '/') return;
    const p = h.replace(/\/$/, '');
    if (!paths.has(p) && !staticOk(p)) add(f, `link interno quebrado → ${h}`);
  });
}
for (const [t, fs] of titles) if (fs.length > 1) problems.push(`title duplicado "${t}" em ${fs.length} páginas`);
for (const [t, fs] of descs) if (fs.length > 1) problems.push(`description duplicada em ${fs.length} páginas: ${fs.slice(0, 3).map((x) => x.slice(DIST.length)).join(', ')}`);
// sitemap x páginas
const sm = readdirSync(DIST).filter((f) => /^sitemap-\d+\.xml$/.test(f)).map((f) => readFileSync(join(DIST, f), 'utf-8')).join('');
const urls = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname.replace(/\/$/, '') || '/');
for (const u of urls) if (!paths.has(u)) problems.push(`sitemap aponta para página inexistente: ${u}`);
// Sitemap só pode listar páginas indexáveis (PR2): nada de noindex, paginação ou legais.
const noindexPaths = new Set(files.filter((f) => /noindex/.test(readFileSync(f, 'utf-8').match(/<meta name="robots" content="([^"]*)"/)?.[1] ?? '')).map((f) => '/' + f.slice(DIST.length + 1).replace(/index\.html$/, '').replace(/\.html$/, '')).map((p) => (p.length > 1 ? p.replace(/\/$/, '') : p)));
for (const u of urls) {
  if (noindexPaths.has(u)) problems.push(`sitemap lista página noindex: ${u}`);
  if (u.startsWith('/pagina/') || /\/pagina\//.test(u)) problems.push(`sitemap lista paginação: ${u}`);
  if (['/busca', '/404', '/politica-de-privacidade', '/termos-de-servico'].includes(u)) problems.push(`sitemap lista página excluída: ${u}`);
}
console.log(`${files.length} páginas HTML · ${urls.length} URLs no sitemap`);
console.log(problems.length ? `\n${problems.length} problema(s):\n- ` + problems.join('\n- ') : '\nNenhum problema encontrado ✔');
process.exit(problems.length ? 1 : 0);
