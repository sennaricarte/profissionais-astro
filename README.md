# profissionais.app.br — Astro

Migração do site Lovable/React (Supabase) para **Astro 7 estático**, mantendo todas as URLs originais (`/slug`) e adicionando as melhorias de SEO técnico.

## Rodar

```bash
npm install
npm run dev          # desenvolvimento
npm run build        # gera /dist (82 páginas)
npm run check:seo    # valida title, description, canonical, h1, JSON-LD, links internos e sitemap
```

## Passos obrigatórios antes de publicar

1. **Logo:** salve https://profissionais.app.br/assets/logo-Q6EStrXi.webp como `public/logo.webp` (usado no header e no schema Organization).
2. **Imagens:** `npm run images` baixa todas as imagens remotas (Supabase e Unsplash), converte para WebP e reescreve os JSONs. Depois faça commit de `public/img`. Rode de novo sempre que colar uma imagem de outro site.
3. **Formulário de contato:** crie `.env` a partir de `.env.example` e informe `PUBLIC_FORM_ENDPOINT` (Formspree, Getform etc.). Sem isso o formulário abre o cliente de e-mail do visitante.
4. **GA4 (opcional):** `PUBLIC_GA_ID=G-XXXXXXXXXX`. A política de privacidade já menciona Google Analytics.
5. **Deploy na Vercel:** framework Astro, build `npm run build`, saída `dist`. Mantenha `vercel.json` (cleanUrls, redirects 301, headers).

## Estrutura

| Rota | Origem |
|---|---|
| `/` e `/pagina/N` | listagem (12 por página; antes `/?page=N`) |
| `/categorias`, `/categoria/<slug>[/pagina/N]` | categorias (antes `/?categoria=<slug>`) |
| `/<slug>` | 55 artigos (`src/content/articles/*.json`) |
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
- Sitemap com `lastmod` real (campo `updated_at`), `robots.txt` apontando para o sitemap do próprio domínio.
- Categorias e paginação com URLs próprias e indexáveis; `?categoria=` e `?page=` redirecionam 301.
- Sumário "Neste artigo" com âncoras, imagens com `alt`, `loading=lazy` e `fetchpriority` na capa.
- Verificação do Google Search Console preservada.

## Site 100% estático

Sem banco de dados, sem painel e sem servidor: o `npm run build` gera HTML puro em `dist/`. Todo o conteúdo vive em `src/content/articles/*.json` e as imagens em `public/img`. Para publicar ou editar um artigo, altere o arquivo, faça commit e a Vercel publica sozinha. O Supabase do Lovable não é mais usado e pode ser desligado depois de confirmar o site novo no ar.

## Clusters temáticos

`src/data/clusters.json` define os grupos de conteúdo: cada cluster tem um artigo `pillar` e `groups` de satélites. Cada artigo mostra a caixa "Neste tema" (pilar e irmãos), e a página pilar lista todos os satélites. O build falha se o arquivo citar um slug que não existe. Para ligar um artigo novo a um tema, basta incluir o slug em um grupo.
