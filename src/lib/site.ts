export const SITE = {
  url: 'https://profissionais.app.br',
  name: 'Profissionais.app.br',
  tagline: 'Seu guia definitivo de serviços profissionais',
  description:
    'Guias detalhados sobre o que cada profissional faz, quando contratar, preços médios e como evitar golpes na hora de contratar serviços.',
  phone: '11 9 6148-5763',
  phoneHref: 'tel:+5511961485763',
  email: 'contato@profissionais.app.br',
  locale: 'pt-BR',
  city: 'São Paulo',
  region: 'SP',
  logo: '/logo.webp',
  ogDefault: '/og-default.png',
  gscVerification: 'zylEfgnIV3HHmLUbj-NRU-qvrODw9Kuuiv7XXXUh7k8',
  featuredSlug: 'plataforma-de-servicos-encontrar-profissionais-seguranca',
  pageSize: 12,
};

export const abs = (path: string) => new URL(path, SITE.url).toString();
