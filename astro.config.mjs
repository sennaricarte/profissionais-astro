import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readFileSync, readdirSync } from 'node:fs';

const SITE = 'https://profissionais.app.br';
// Categoria com menos de 3 artigos é fina: noindex e fora do sitemap (PR2).
// Manter em sincronia com MIN_CATEGORY_ARTICLES em src/lib/articles.ts.
const MIN_CATEGORY_ARTICLES = 3;

const articles = readdirSync('./src/content/articles')
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({ slug: f.replace(/\.json$/, ''), ...JSON.parse(readFileSync(`./src/content/articles/${f}`, 'utf-8')) }));
const categories = JSON.parse(readFileSync('./src/data/categories.json', 'utf-8'));
const countByCategory = {};
for (const a of articles) countByCategory[a.category] = (countByCategory[a.category] ?? 0) + 1;
const thinCategories = new Set(categories.filter((c) => (countByCategory[c.slug] ?? 0) < MIN_CATEGORY_ARTICLES).map((c) => c.slug));
const noindexArticles = new Set(articles.filter((a) => a.noindex).map((a) => a.slug));

// lastmod honesto: updatedAt do artigo; home/hub/categoria = maior updatedAt
// dos artigos que a página lista. Sem fonte de data, sem lastmod.
const maxUpdated = (list) => list.reduce((m, a) => (a.updatedAt > m ? a.updatedAt : m), '');
const lastmod = {};
for (const a of articles) if (!a.noindex) lastmod[`${SITE}/${a.slug}`] = a.updatedAt;
lastmod[SITE] = maxUpdated(articles.filter((a) => !a.noindex));
lastmod[`${SITE}/categorias`] = lastmod[SITE];
for (const c of categories) {
  if (thinCategories.has(c.slug)) continue;
  lastmod[`${SITE}/categoria/${c.slug}`] = maxUpdated(articles.filter((a) => a.category === c.slug && !a.noindex));
}

const EXCLUDED = new Set(['/busca', '/404', '/politica-de-privacidade', '/termos-de-servico']);
function isIndexable(page) {
  const path = new URL(page).pathname.replace(/\/$/, '') || '/';
  if (EXCLUDED.has(path)) return false;
  if (path === '/pagina' || path.startsWith('/pagina/')) return false;
  if (/^\/categoria\/[^/]+\/pagina\//.test(path)) return false;
  const cat = path.match(/^\/categoria\/([^/]+)$/);
  if (cat && thinCategories.has(cat[1])) return false;
  if (noindexArticles.has(path.slice(1))) return false;
  return true;
}

export default defineConfig({
  site: SITE,
  trailingSlash: 'never',
  build: { format: 'file' },
  compressHTML: true,
  integrations: [
    sitemap({
      filter: isIndexable,
      serialize(item) {
        const url = item.url.replace(/\/$/, '');
        if (lastmod[url]) item.lastmod = new Date(lastmod[url]).toISOString();
        delete item.priority;
        return item;
      },
    }),
  ],
});
