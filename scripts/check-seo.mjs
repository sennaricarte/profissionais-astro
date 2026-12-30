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
// Política de links externos (PR1 + trava do PR7): comercial = sponsored
// nofollow, sem exceção silenciosa. Allowlist editorial espelha
// classifyExternalLink em src/lib/articles.ts (governo/ensino/ABNT/fontes de
// preço citadas) + crédito de foto do Pexels e WhatsApp próprio, que vivem
// fora do pipeline de conteúdo. Link editorial novo entra aqui E em
// articles.ts, de forma explícita — nunca dofollow por omissão.
const EDITORIAL_SUFFIXES = ['.gov.br', '.leg.br', '.jus.br', '.edu.br', '.gov', '.edu'];
const EDITORIAL_HOSTS = new Set([
  'abnt.org.br', 'www.abnt.org.br',
  'cronoshare.com.br', 'www.cronoshare.com.br',
  'getninjas.com.br', 'www.getninjas.com.br',
  'triider.com.br', 'www.triider.com.br',
  'pexels.com', 'www.pexels.com', // crédito de foto da capa
  'commons.wikimedia.org', 'www.flickr.com', // crédito de foto da capa (Commons/Flickr)
  'wa.me', // WhatsApp do próprio portal (contato)
]);
const isEditorialHost = (host) => EDITORIAL_HOSTS.has(host) || EDITORIAL_SUFFIXES.some((s) => host.endsWith(s));
// Exceções editoriais por URL exata (espelha EDITORIAL_URLS em articles.ts):
// link citado editorialmente, sem pagamento. Outras URLs do domínio seguem comerciais.
const EDITORIAL_URLS = new Set([
  'https://mindmention.com/pt/blog/melhores-ferramentas-de-geo-para-agencias',
  'https://www.defesatrabalhistapatronal.com.br',
]);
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
  $('img').each((_, i) => {
    const img = $(i), src = img.attr('src') ?? '';
    if (img.attr('alt') === undefined) add(f, `img sem alt: ${src}`);
    // width/height sempre (reserva de proporção contra CLS; card/capa são
    // recorte 16/9 via CSS, inline usa a dimensão real do arquivo).
    if (!img.attr('width') || !img.attr('height')) add(f, `img sem width/height: ${src}`);
    if (src.startsWith('/') && !staticOk(src)) add(f, `img local inexistente: ${src}`);
  });
  if (!$('a.skip[href="#conteudo"]').length) add(f, 'sem skip link para #conteudo');
  const noindex = /noindex/.test($('meta[name=robots]').attr('content') ?? '');
  if (!noindex) { titles.set(t, [...(titles.get(t) ?? []), f]); descs.set(d, [...(descs.get(d) ?? []), f]); }
  $('a[href^="/"]').each((_, a) => {
    const h = $(a).attr('href').split('#')[0].split('?')[0]; if (!h || h === '/') return;
    const p = h.replace(/\/$/, '');
    if (!paths.has(p) && !staticOk(p)) add(f, `link interno quebrado → ${h}`);
  });
  $('a[href^="http"]').each((_, a) => {
    let host; try { host = new URL($(a).attr('href')).hostname.toLowerCase(); } catch { return; }
    if (host === 'profissionais.app.br' || host === 'www.profissionais.app.br') return;
    if (EDITORIAL_URLS.has($(a).attr('href').replace(/\/$/, ''))) return;
    if (isEditorialHost(host)) return;
    const rel = new Set(($(a).attr('rel') ?? '').toLowerCase().split(/\s+/).filter(Boolean));
    if (!rel.has('sponsored') || !rel.has('nofollow')) {
      add(f, `link comercial externo sem sponsored nofollow → ${$(a).attr('href')}`);
    }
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
// Contagens de categoria: fonte única = artigos reais por categoria.
// Home, hub, página da categoria e llms.txt têm de mostrar o mesmo número.
const realCounts = {};
for (const f of readdirSync('src/content/articles').filter((f) => f.endsWith('.json'))) {
  const a = JSON.parse(readFileSync(join('src/content/articles', f), 'utf-8'));
  realCounts[a.category] = (realCounts[a.category] ?? 0) + 1;
}
const checkCounts = (label, html) => {
  const $ = cheerio.load(html);
  $('a.cat-card[href^="/categoria/"]').each((_, a) => {
    const slug = $(a).attr('href').replace('/categoria/', '');
    const shown = Number($(a).attr('data-category-count'));
    if (shown !== (realCounts[slug] ?? 0)) problems.push(`${label}: contagem de ${slug} = ${shown}, real = ${realCounts[slug] ?? 0}`);
  });
};
checkCounts('home', readFileSync(join(DIST, 'index.html'), 'utf-8'));
checkCounts('hub /categorias', readFileSync(join(DIST, 'categorias.html'), 'utf-8'));
for (const [slug, real] of Object.entries(realCounts)) {
  const f = join(DIST, 'categoria', `${slug}.html`);
  if (!existsSync(f)) { problems.push(`categoria sem página: ${slug}`); continue; }
  const shown = Number(cheerio.load(readFileSync(f, 'utf-8'))('[data-category-count]').first().attr('data-category-count'));
  if (shown !== real) problems.push(`página da categoria ${slug}: contagem = ${shown}, real = ${real}`);
}
if (existsSync(join(DIST, 'llms.txt'))) {
  for (const m of readFileSync(join(DIST, 'llms.txt'), 'utf-8').matchAll(/\/categoria\/([a-z0-9-]+)\): (\d+) guias/g)) {
    if (Number(m[2]) !== (realCounts[m[1]] ?? 0)) problems.push(`llms.txt: contagem de ${m[1]} = ${m[2]}, real = ${realCounts[m[1]] ?? 0}`);
  }
}
// Redirects de query legada são do middleware edge (vercel.json preserva a
// query e gera loop em ?page= inválido): nenhuma regra com `has` query aqui.
const vercel = JSON.parse(readFileSync('vercel.json', 'utf-8'));
for (const r of vercel.redirects ?? []) {
  if ((r.has ?? []).some((h) => h.type === 'query')) problems.push(`vercel.json: redirect com has=query (${r.source}) — usar middleware.ts`);
}
if (!existsSync('middleware.ts')) problems.push('middleware.ts ausente (redirects ?categoria=/?page= legados)');
// /sitemap.xml é o endereço que todo mundo chuta: 301 para o índice real.
if (!(vercel.redirects ?? []).some((r) => r.source === '/sitemap.xml' && r.destination === '/sitemap-index.xml')) {
  problems.push('vercel.json: falta redirect 301 /sitemap.xml -> /sitemap-index.xml');
}
// Atalhos legais que o visitante e o Google chutam (PR7): 301 explícito,
// com e sem barra final, para as páginas legais reais.
for (const [source, destination] of [
  ['/privacidade', '/politica-de-privacidade'], ['/privacidade/', '/politica-de-privacidade'],
  ['/termos', '/termos-de-servico'], ['/termos/', '/termos-de-servico'],
]) {
  if (!(vercel.redirects ?? []).some((r) => r.source === source && r.destination === destination && r.statusCode === 301)) {
    problems.push(`vercel.json: falta redirect 301 ${source} -> ${destination}`);
  }
}
// Paginação (home e categoria) é navegação, não destino de busca (PR7):
// noindex,follow sempre, além de fora do sitemap (regra acima).
for (const f of files) {
  const p = '/' + f.slice(DIST.length + 1).replace(/\.html$/, '');
  if (/^\/pagina\/\d+$/.test(p) || /\/pagina\/\d+$/.test(p)) {
    const robots = readFileSync(f, 'utf-8').match(/<meta name="robots" content="([^"]*)"/)?.[1] ?? '';
    if (!/noindex/.test(robots)) problems.push(`paginação indexável (deve ser noindex,follow): ${p}`);
  }
}
// Mapa de dimensões tem de cobrir public/img (senão imagem inline volta ao
// 1200x675 forçado e a proporção reservada erra -> CLS). Rode images:dims.
if (existsSync('src/data/image-dimensions.json')) {
  const dims = JSON.parse(readFileSync('src/data/image-dimensions.json', 'utf-8'));
  for (const f of readdirSync('public/img').filter((x) => x.endsWith('.webp'))) {
    if (!dims[`/img/${f}`]) problems.push(`image-dimensions.json sem /img/${f} — rode npm run images:dims`);
  }
  // Imagem inline (.prose) tem de declarar a dimensão real do arquivo.
  for (const f of files) {
    const $ = cheerio.load(readFileSync(f, 'utf-8'));
    $('.prose img').each((_, i) => {
      const img = $(i), real = dims[img.attr('src') ?? ''];
      if (real && (Number(img.attr('width')) !== real[0] || Number(img.attr('height')) !== real[1])) {
        add(f, `img inline com dimensão ${img.attr('width')}x${img.attr('height')} != real ${real[0]}x${real[1]}: ${img.attr('src')}`);
      }
    });
  }
} else problems.push('src/data/image-dimensions.json ausente — rode npm run images:dims');
// Datas exibidas (<time>): meia-noite UTC exata é data sem hora e tem de
// aparecer como esse dia (UTC); datetime com hora aparece em Sao_Paulo.
// Sem isso, updatedAt "2026-12-14" era exibido como 13 de dezembro (UTC-3).
const fmtExpected = (d) => {
  const dateOnly = d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: dateOnly ? 'UTC' : 'America/Sao_Paulo' }).format(d);
};
for (const f of files) {
  const $ = cheerio.load(readFileSync(f, 'utf-8'));
  $('time[datetime]').each((_, t) => {
    const iso = $(t).attr('datetime'), shown = $(t).text().trim(), d = new Date(iso);
    if (Number.isNaN(d.getTime())) { add(f, `<time> com datetime inválido: ${iso}`); return; }
    const expected = fmtExpected(d);
    if (shown !== expected) add(f, `data exibida "${shown}" != esperada "${expected}" para ${iso}`);
  });
}
console.log(`${files.length} páginas HTML · ${urls.length} URLs no sitemap`);
console.log(problems.length ? `\n${problems.length} problema(s):\n- ` + problems.join('\n- ') : '\nNenhum problema encontrado ✔');
process.exit(problems.length ? 1 : 0);
