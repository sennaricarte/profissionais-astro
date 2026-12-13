import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readFileSync, readdirSync } from 'node:fs';

const SITE = 'https://profissionais.app.br';

// lastmod real de cada artigo (campo updatedAt do conteúdo)
const lastmod = {};
for (const f of readdirSync('./src/content/articles')) {
  const j = JSON.parse(readFileSync(`./src/content/articles/${f}`, 'utf-8'));
  lastmod[`${SITE}/${f.replace(/\.json$/, '')}`] = j.updatedAt;
}

export default defineConfig({
  site: SITE,
  trailingSlash: 'never',
  build: { format: 'file' },
  compressHTML: true,
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/busca') && !page.includes('/404'),
      serialize(item) {
        const url = item.url.replace(/\/$/, '');
        if (lastmod[url]) item.lastmod = new Date(lastmod[url]).toISOString();
        if (url === SITE) item.priority = 1.0;
        else if (lastmod[url]) item.priority = 0.8;
        else if (/politica|termos/.test(url)) item.priority = 0.2;
        else item.priority = 0.5;
        return item;
      },
    }),
  ],
});
