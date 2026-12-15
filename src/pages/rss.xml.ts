import { SITE, abs } from '../lib/site';
import { getSorted } from '../lib/articles';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export async function GET() {
  const items = (await getSorted()).filter((a) => !a.data.noindex).sort((a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime()).slice(0, 30);
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(SITE.name)}</title><link>${SITE.url}</link><description>${esc(SITE.description)}</description><language>pt-BR</language>${items.map((a) => `<item><title>${esc(a.data.title)}</title><link>${abs('/' + a.id)}</link><guid>${abs('/' + a.id)}</guid><pubDate>${a.data.publishedAt.toUTCString()}</pubDate><description>${esc(a.data.excerpt)}</description></item>`).join('')}</channel></rss>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
