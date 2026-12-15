/**
 * Middleware edge (Vercel) — query legada da era Lovable (`?categoria=`,
 * `?page=`) na home.
 *
 * Por que não vercel.json: redirect de vercel.json PRESERVA a query
 * original (mescla com a do destino). Era isso que produzia
 * `/categoria/desentupidoras?categoria=desentupidoras` e, no catch-all
 * de `?page=` inválido -> `/`, um loop infinito
 * (`/?page=abc` -> `/?page=abc`, ERR_TOO_MANY_REDIRECTS em produção
 * 2026-12-14). Aqui o destino é montado sem os parâmetros legados.
 *
 * Regras (só `/` e `/index`; nenhuma outra rota é tocada):
 * - `?categoria=<slug válido>` -> `/categoria/<slug>`
 * - `?categoria=` vazio ou slug desconhecido -> `/categorias`
 * - `?page=N` (N >= 2) -> `/pagina/N`
 * - `?page=1`, `0`, vazio ou não numérico -> `/` (home limpa, sem loop)
 * - `categoria` tem precedência se os dois vierem; ambos são removidos.
 * - Demais parâmetros (UTM, gclid etc.) são preservados. Busca
 *   (`/busca?q=`) nem passa pelo matcher.
 */

// Slugs de src/data/categories.json — manter em sincronia ao criar categoria.
const CATEGORIAS = new Set([
  'assistencia-tecnica-especializada',
  'decoracao-e-moveis',
  'dedetizadoras',
  'desentupidoras',
  'diversos',
  'eletrodomesticos',
  'manutencao-e-reparos-domesticos',
  'marketing',
  'profissoes-tecnicas',
  'servicos-automotivos',
  'servicos-eletricos',
  'servicos-de-eletronicos',
  'transporte',
  'turismo',
]);

export const config = {
  matcher: ['/', '/index'],
};

export default function middleware(request: Request): Response | undefined {
  const url = new URL(request.url);
  const categoria = url.searchParams.get('categoria');
  const page = url.searchParams.get('page');
  if (categoria === null && page === null) return undefined;

  let destino = '/';
  if (categoria !== null) {
    const slug = categoria.trim().toLowerCase();
    destino = CATEGORIAS.has(slug) ? `/categoria/${slug}` : '/categorias';
  } else if (page !== null && /^[0-9]+$/.test(page.trim())) {
    const n = Number(page.trim());
    if (n >= 2) destino = `/pagina/${n}`;
  }

  const final = new URL(destino, url.origin);
  for (const [key, value] of url.searchParams) {
    if (key !== 'categoria' && key !== 'page') final.searchParams.append(key, value);
  }
  return Response.redirect(final, 301);
}
