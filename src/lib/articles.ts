import { getCollection, type CollectionEntry } from 'astro:content';
import * as cheerio from 'cheerio';
import categoriesData from '../data/categories.json';
import { SITE } from './site';

export type Article = CollectionEntry<'articles'>;
export const categories = categoriesData as { slug: string; name: string; description: string | null }[];
export const categoryBySlug = (slug: string) => categories.find((c) => c.slug === slug)!;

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

export const fmtDate = (d: Date) =>
  new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(d);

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
    if (!img.attr('width')) img.attr('width', '1200');
    if (!img.attr('height')) img.attr('height', '675');
  });
  $('table').each((_, el) => { $(el).wrap('<div class="table-wrap"></div>'); });
  $('a[href^="http"]').each((_, el) => {
    const a = $(el);
    a.attr('rel', ['noopener', 'noreferrer'].join(' '));
  });
  $('br').each((_, el) => {
    // <br> duplicados dentro de parágrafos vazios geram espaçamento quebrado
    const next = $(el).next();
    if (next.is('br') && $(el).parent().is('p')) $(el).remove();
  });
  return { html: $.html(), toc };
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
