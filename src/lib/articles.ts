import { getCollection, type CollectionEntry } from 'astro:content';
import * as cheerio from 'cheerio';
import categoriesData from '../data/categories.json';
import imageDimensions from '../data/image-dimensions.json';
import { SITE } from './site';

export type Article = CollectionEntry<'articles'>;
export const categories = categoriesData as { slug: string; name: string; description: string | null; seoTitle?: string }[];
export const categoryBySlug = (slug: string) => categories.find((c) => c.slug === slug)!;

/** Categoria com menos de 3 artigos é fina: noindex, fora do sitemap e do hub (PR2).
 *  Manter em sincronia com MIN_CATEGORY_ARTICLES em astro.config.mjs. */
export const MIN_CATEGORY_ARTICLES = 3;
const articleFiles = import.meta.glob<{ default: { category: string; noindex?: boolean } }>(
  '../content/articles/*.json', { eager: true },
);
const categoryCounts = new Map<string, number>();
for (const mod of Object.values(articleFiles)) {
  const c = mod.default.category;
  categoryCounts.set(c, (categoryCounts.get(c) ?? 0) + 1);
}
export const categoryCount = (slug: string) => categoryCounts.get(slug) ?? 0;
export const isIndexableCategory = (slug: string) => categoryCount(slug) >= MIN_CATEGORY_ARTICLES;
export const indexableCategories = categories.filter((c) => isIndexableCategory(c.slug));

/** Todos os artigos, destaque primeiro e depois por data decrescente. */
export async function getSorted(): Promise<Article[]> {
  const all = await getCollection('articles');
  const byDate = all.sort((a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime());
  const featured = byDate.find((a) => a.id === SITE.featuredSlug);
  return featured ? [featured, ...byDate.filter((a) => a !== featured)] : byDate;
}

export async function byCategory(slug: string) {
  return (await getSorted()).filter((a) => a.data.category === slug);
}

/**
 * Data de exibição (artigo e cards).
 * - Datetime com hora real: instante de verdade, exibido em America/Sao_Paulo.
 * - Meia-noite UTC exata (00:00:00.000Z): é uma data sem hora — ex. updatedAt
 *   "2026-12-14" coagido por z.coerce.date(), ou gravado como
 *   "2026-12-14T00:00:00.000Z" (PR3). Formatar em UTC para não exibir o dia
 *   anterior em UTC-3 ("13 de dezembro" para uma revisão de 14/12).
 * Schema (datePublished/dateModified), RSS (pubDate) e sitemap (lastmod)
 * emitem o instante ISO/UTC como está no JSON, sem conversão de fuso, então
 * a parte da data já é a correta e não muda aqui.
 */
export const fmtDate = (d: Date) => {
  const dateOnly = d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;
  return new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric', month: 'long', year: 'numeric',
    timeZone: dateOnly ? 'UTC' : 'America/Sao_Paulo',
  }).format(d);
};

export const readingMinutes = (html: string) =>
  Math.max(1, Math.round(html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length / 200));

const slugify = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/** Meta description ≤ 160 caracteres, cortada em fim de palavra. */
export function metaDescription(text: string, max = 158) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return t.slice(0, max - 1).replace(/\s+\S*$/, '').replace(/[,;:.\-–—]+$/, '') + '…';
}

/** Título SEO: usa o seoTitle manual, ou o título completo. Marca só entra se couber em ~60 caracteres. */
export function seoTitle(a: Article) {
  const t = a.data.seoTitle ?? a.data.title;
  const withBrand = `${t} | ${SITE.name}`;
  return withBrand.length <= 62 ? withBrand : t;
}

/**
 * Política de links externos no conteúdo dos artigos (PR1, default conservador):
 * - Editorial/institucional: domínios oficiais de governo, legislativo, judiciário
 *   e ensino (.gov.br, .leg.br, .jus.br, .edu.br, .gov, .edu) e normas técnicas
 *   (abnt.org.br). Ficam dofollow (só noopener/noreferrer + rel pré-existente).
 * - Todo o resto (empresas, prestadores, perfis comerciais, plataformas) é tratado
 *   como comercial até confirmação em contrário: rel="sponsored nofollow ...".
 *   Se um link for confirmado como indicação editorial gratuita, ele deve entrar
 *   numa allowlist explícita aqui — nunca voltar a ser dofollow por omissão.
 * - rel pré-existente é preservado (exceto o token inválido "dofollow").
 * - Links para o próprio domínio não são externos e não são alterados.
 */
const EDITORIAL_SUFFIXES = ['.gov.br', '.leg.br', '.jus.br', '.edu.br', '.gov', '.edu'];
const EDITORIAL_HOSTS = new Set([
  'abnt.org.br', 'www.abnt.org.br',
  // Fontes públicas de preço consultadas e citadas editorialmente (PR3,
  // 14/12/2026): plataformas de orçamento usadas como referência de
  // mercado, não como indicação comercial. Allowlist explícita e fechada.
  'cronoshare.com.br', 'www.cronoshare.com.br',
  'getninjas.com.br', 'www.getninjas.com.br',
  'triider.com.br', 'www.triider.com.br',
]);
const OWN_HOST = new URL(SITE.url).hostname;

/** Exceções editoriais por URL exata (não por domínio): link citado
 *  editorialmente, sem pagamento, conforme declaração do editor.
 *  Qualquer outra URL do mesmo domínio continua comercial. */
const EDITORIAL_URLS = new Set([
  // Comparação de ferramentas de GEO citada no artigo do profissional de
  // SEO (29/12/2026): editorial, sem pagamento, declaração do Senna.
  'https://mindmention.com/pt/blog/melhores-ferramentas-de-geo-para-agencias',
  // Defesa trabalhista patronal citada no artigo do advogado trabalhista
  // (30/12/2026): editorial, sem pagamento, declaração do Senna.
  'https://www.defesatrabalhistapatronal.com.br',
]);

export function classifyExternalLink(href: string): 'internal' | 'editorial' | 'sponsored' {
  let host: string;
  try { host = new URL(href).hostname.toLowerCase(); } catch { return 'internal'; }
  if (EDITORIAL_URLS.has(href.replace(/\/$/, ''))) return 'editorial';
  if (host === OWN_HOST || host === `www.${OWN_HOST}`) return 'internal';
  if (EDITORIAL_HOSTS.has(host) || EDITORIAL_SUFFIXES.some((s) => host.endsWith(s))) return 'editorial';
  return 'sponsored';
}

/** Processa o HTML do artigo: ids nos títulos, sumário, imagens lazy, tabelas responsivas, links externos seguros. */
export function processContent(html: string, title: string) {
  const $ = cheerio.load(html, null, false);
  const used = new Set<string>();
  const toc: { id: string; text: string }[] = [];
  $('h2, h3').each((_, el) => {
    const text = $(el).text().trim();
    let id = slugify(text) || 'secao';
    let n = 2;
    while (used.has(id)) id = `${slugify(text)}-${n++}`;
    used.add(id);
    $(el).attr('id', id);
    if (el.tagName === 'h2') toc.push({ id, text });
  });
  $('img').each((i, el) => {
    const img = $(el);
    if (!img.attr('alt')?.trim()) img.attr('alt', `${title} — imagem ${i + 1}`);
    img.attr('loading', 'lazy').attr('decoding', 'async');
    // Dimensões reais do arquivo (src/data/image-dimensions.json, gerado por
    // `npm run images:dims`): reservar a proporção certa evita CLS. Forçar
    // 1200x675 errava na maioria (arquivos são 1000x800/800x600). Imagem
    // fora do mapa mantém width/height do HTML ou cai no 16/9.
    const dims = (imageDimensions as Record<string, [number, number]>)[img.attr('src') ?? ''];
    if (dims) { img.attr('width', String(dims[0])); img.attr('height', String(dims[1])); }
    else {
      if (!img.attr('width')) img.attr('width', '1200');
      if (!img.attr('height')) img.attr('height', '675');
    }
  });
  $('table').each((_, el) => { $(el).wrap('<div class="table-wrap"></div>'); });
  // Links internos sem barra final (padrão canônico do site): corrige na
  // fonte e normaliza aqui para nenhum 308 desnecessário voltar.
  $('a[href^="/"]').each((_, el) => {
    const a = $(el); const href = a.attr('href') ?? '';
    const m = href.match(/^(\/[^?#]*?)\/(\?[^#]*)?(#.*)?$/);
    if (m && m[1]) a.attr('href', `${m[1]}${m[2] ?? ''}${m[3] ?? ''}`);
  });
  let hasCommercialLinks = false;
  $('a[href^="http"]').each((_, el) => {
    const a = $(el);
    const kind = classifyExternalLink(a.attr('href') ?? '');
    if (kind === 'internal') return;
    const rel = new Set(
      (a.attr('rel') ?? '').toLowerCase().split(/\s+/).filter((t) => t && t !== 'dofollow'),
    );
    rel.add('noopener'); rel.add('noreferrer');
    if (kind === 'sponsored') { rel.add('sponsored'); rel.add('nofollow'); hasCommercialLinks = true; }
    a.attr('rel', [...rel].join(' '));
    a.attr('data-rel-type', kind);
  });
  $('br').each((_, el) => {
    // <br> duplicados dentro de parágrafos vazios geram espaçamento quebrado
    const next = $(el).next();
    if (next.is('br') && $(el).parent().is('p')) $(el).remove();
  });
  return { html: $.html(), toc, hasCommercialLinks };
}

// ───── Clusters temáticos (src/data/clusters.json) ─────
import clustersData from '../data/clusters.json';
type Cluster = { name: string; pillar: string; groups: { name: string; slugs: string[] }[] };
export const clusters = clustersData as Record<string, Cluster>;

export function clusterOf(slug: string) {
  for (const [key, c] of Object.entries(clusters)) {
    if (c.pillar === slug) return { key, cluster: c, role: 'pilar' as const, group: null };
    const g = c.groups.find((x) => x.slugs.includes(slug));
    if (g) return { key, cluster: c, role: 'satelite' as const, group: g };
  }
  return null;
}

/** Falha o build se clusters.json citar um artigo que não existe (evita link quebrado). */
export function validateClusters(ids: string[]) {
  const set = new Set(ids);
  for (const c of Object.values(clusters))
    for (const s of [c.pillar, ...c.groups.flatMap((g) => g.slugs)])
      if (!set.has(s)) throw new Error(`clusters.json: artigo inexistente "${s}"`);
}

/**
 * FAQ visível -> pares pergunta/resposta para FAQPage (PR2).
 * Só entra o que está na seção "Perguntas frequentes" do próprio artigo:
 * pergunta em h3/h4 terminada em "?" e resposta nos elementos seguintes até
 * o próximo título. Menos de 2 pares válidos = sem FAQPage (nada inventado).
 */
export function extractFaq(html: string): { question: string; answer: string }[] {
  const $ = cheerio.load(html, null, false);
  const heading = $('h2, h3').filter((_, el) => /perguntas frequentes/i.test($(el).text())).first();
  if (!heading.length) return [];
  const level = Number(heading.prop('tagName')?.slice(1) ?? 2);
  const faqs: { question: string; answer: string }[] = [];
  let current: { question: string; parts: string[] } | null = null;
  const flush = () => {
    if (!current) return;
    const answer = current.parts.join(' ').replace(/\s+/g, ' ').trim();
    if (current.question.endsWith('?') && answer.length >= 20) faqs.push({ question: current.question, answer });
    current = null;
  };
  let el = heading.next();
  while (el.length) {
    const tag = (el.prop('tagName') ?? '').toLowerCase();
    const tagLevel = /^h[1-6]$/.test(tag) ? Number(tag[1]) : 0;
    if (tagLevel && tagLevel <= level) break;
    if (tagLevel && tagLevel > level) {
      flush();
      current = { question: el.text().replace(/\s+/g, ' ').trim(), parts: [] };
    } else if (current) {
      const text = el.text().replace(/\s+/g, ' ').trim();
      if (text) current.parts.push(text);
    }
    el = el.next();
  }
  flush();
  return faqs.length >= 2 ? faqs : [];
}
