import { SITE } from '../lib/site';
// /busca NÃO é bloqueada aqui de propósito (PR2): ela é noindex no HTML e o
// Google precisa rastrear a página para ler esse noindex. Bloquear no robots
// impediria a leitura e a URL poderia ser indexada só pelos links.
export function GET() {
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${SITE.url}/sitemap-index.xml\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
