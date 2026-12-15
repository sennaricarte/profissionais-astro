# profissionais.app.br — Astro

Migração do site Lovable/React (Supabase) para **Astro 7 estático**, mantendo todas as URLs originais (`/slug`) e adicionando as melhorias de SEO técnico.

## Rodar

```bash
npm install
npm run dev          # desenvolvimento
npm run build        # gera /dist (85 páginas)
npm run check:seo    # valida title, description, canonical, h1, JSON-LD, links internos e sitemap
```

## Passos obrigatórios antes de publicar

1. **Logo:** salve https://profissionais.app.br/assets/logo-Q6EStrXi.webp como `public/logo.webp` (usado no header e no schema Organization).
2. **Imagens:** `npm run images` baixa todas as imagens remotas (Supabase e Unsplash), converte para WebP e reescreve os JSONs. Depois faça commit de `public/img`. Rode de novo sempre que colar uma imagem de outro site.
3. **Contato:** a página `/contato` usa botões de WhatsApp, e-mail e telefone (sem formulário e sem back-end). Os dados ficam em `src/lib/site.ts`.
4. **Medição (opcional, inativa por padrão):** ver seção "Medição e consentimento" abaixo. Não use `PUBLIC_GA_ID` — ele não é mais lido.
5. **Deploy na Vercel:** framework Astro, build `npm run build`, saída `dist`. Mantenha `vercel.json` (cleanUrls, redirects 301, headers).

## Estrutura

| Rota | Origem |
|---|---|
| `/` e `/pagina/N` | listagem (12 por página; antes `/?page=N`) |
| `/categorias`, `/categoria/<slug>[/pagina/N]` | categorias (antes `/?categoria=<slug>`) |
| `/<slug>` | 58 artigos (`src/content/articles/*.json`) |
| `/sobre-nos`, `/contato`, `/politica-de-privacidade`, `/termos-de-servico` | páginas institucionais |
| `/busca` | busca no cliente (noindex), índice em `/search-index.json` |
| `/sitemap-index.xml`, `/robots.txt`, `/rss.xml` | gerados no build |

## Conteúdo

Cada artigo é um JSON com `title`, `excerpt`, `featuredImage`, `category`, `publishedAt`, `updatedAt`, `content` (HTML) e opcionais `seoTitle`, `seoDescription`, `noindex`. Os 2 rascunhos do banco ficam em `src/content/_drafts/` (não publicados).

`seo-titulos-sugeridos.csv` lista o `<title>` curto (≤ 60 caracteres) aplicado em 51 artigos; o H1 continua com o título original. Edite `seoTitle` no JSON para ajustar.

## SEO aplicado

- HTML real no servidor (antes: SPA com `<body>` vazio) e `lang="pt-BR"`.
- Canonical absoluto, `robots` com `max-image-preview:large`, Open Graph e Twitter Card por página.
- JSON-LD: `Organization`, `WebSite` (+SearchAction), `Article`, `BreadcrumbList`, `CollectionPage`, `AboutPage`, `ContactPage`.
- Sitemap só com páginas indexáveis (66 URLs): fora paginação, páginas legais, busca/404, artigos `noindex` e categorias finas. `lastmod` real (`updatedAt`; home/hub/categoria = maior `updatedAt` listado).
- Categorias com menos de 3 artigos são finas: rota acessível com `noindex`, fora do sitemap e do hub `/categorias`; artigos nelas não linkam para a categoria. Paginação tem URL própria, fora do sitemap.
- FAQPage gerado da seção "Perguntas frequentes" visível do artigo (só pares pergunta/resposta reais).
- `/busca` é `noindex` e NÃO é bloqueada no `robots.txt` (o Google precisa rastrear para ler o noindex). 404 sem canonical.
- `llms.txt` e `rss.xml` gerados do conteúdo real, só com páginas/artigos indexáveis.
- `?categoria=` e `?page=` legados redirecionam 301 via middleware edge (`middleware.ts` na raiz — redirect de `vercel.json` preserva a query original e gera loop em `?page=` inválido); destino sempre sem os parâmetros legados, UTM/gclid preservados. Categoria vazia/desconhecida vai para `/categorias`; `page` inválida/1 volta para a home limpa. Ao criar categoria, adicionar o slug à lista do middleware.
- Contagem de guias por categoria tem fonte única (`categoryCount` em `src/lib/articles.ts`, a partir dos artigos reais) e é a mesma na home, no hub, na página da categoria e no `llms.txt`; `check:seo` falha se divergirem.
- Sumário "Neste artigo" com âncoras, imagens com `alt`, `loading=lazy` e `fetchpriority` na capa.
- Verificação do Google Search Console preservada.

## Site 100% estático

Sem banco de dados, sem painel e sem servidor: o `npm run build` gera HTML puro em `dist/`. Todo o conteúdo vive em `src/content/articles/*.json` e as imagens em `public/img`. Para publicar ou editar um artigo, altere o arquivo, faça commit e a Vercel publica sozinha. O Supabase do Lovable não é mais usado e pode ser desligado depois de confirmar o site novo no ar.

## Clusters temáticos

`src/data/clusters.json` define os grupos de conteúdo: cada cluster tem um artigo `pillar` e `groups` de satélites. Cada artigo mostra a caixa "Neste tema" (pilar e irmãos), e a página pilar lista todos os satélites. O build falha se o arquivo citar um slug que não existe. Para ligar um artigo novo a um tema, basta incluir o slug em um grupo.

## Medição e consentimento (GTM pós-aceite)

A medição é **inativa por padrão**: sem `PUBLIC_GTM_ID` válido, nenhum script de medição e nenhum banner são renderizados. O antigo `PUBLIC_GA_ID` (GA4 direto, sem consentimento) foi removido e pode ser apagado da Vercel.

Para ativar:

1. Crie (ou reutilize) uma conta/propriedade **GA4** e um contêiner **Google Tag Manager** para profissionais.app.br.
2. No GTM, configure a tag do GA4 (Measurement ID `G-...`) e triggers de evento personalizado para os eventos que o site envia ao `dataLayer` **somente após o aceite**: `click_whatsapp`, `click_telefone`, `click_email` e `click_outbound` (com variáveis `link_url`, `link_domain` e `rel_type` = `sponsored`/`editorial`).
3. **Publique** o contêiner do GTM.
4. Na Vercel (Production), cadastre `PUBLIC_GTM_ID=GTM-XXXXXXX` e faça redeploy. IDs inválidos ou placeholder (`GTM-XXXX`) são rejeitados no build e a medição continua inativa.

Comportamento: banner Aceitar/Recusar, Consent Mode v2 com defaults `denied`, GTM carregado só após o aceite; a revogação (link no rodapé) apaga cookies `_ga*`/`_gid`/`_gat*`, para os eventos e o GTM não volta a carregar sem novo aceite. A Política de Privacidade já descreve esse fluxo e afirma que não há anúncios/AdSense — se publicidade entrar, atualize a política (e publique `ads.txt`) antes.

## Política de links externos e disclosure

Links externos dentro do conteúdo dos artigos são classificados no build (`src/lib/articles.ts`):

- **Editorial/institucional** (`.gov.br`, `.leg.br`, `.jus.br`, `.edu.br`, `.gov`, `.edu`, `abnt.org.br`): dofollow, só `noopener noreferrer` (+ `rel` pré-existente preservado).
- **Todo o resto** (empresas, prestadores, perfis comerciais): default conservador `rel="sponsored nofollow noopener noreferrer"` e `data-rel-type="sponsored"`, até a natureza de cada link ser confirmada. Link confirmado como indicação editorial gratuita deve entrar numa allowlist explícita no código — nunca voltar a dofollow por omissão.
- Artigos com link comercial exibem automaticamente um aviso (disclosure) no topo. Artigos sem link externo comercial não exibem aviso.
- O `rel` pré-existente é preservado (o token inválido `dofollow` é removido). Links internos e para o próprio domínio não são alterados.
