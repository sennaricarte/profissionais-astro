import { SITE, abs } from '../lib/site';
import { categoryCount, getSorted, indexableCategories } from '../lib/articles';

// llms.txt gerado do conteúdo real (PR2): só páginas indexáveis.
const PRIORITY = [
  'limpa-fossa-sp-guia-completo', 'fossa-septica-como-funciona',
  'pia-de-cozinha-entupida-como-desentupir', 'ar-condicionado-pingando',
  'descubra-quanto-cobra-um-montador-de-moveis', 'limpeza-da-caixa-de-gordura',
  'desentupidora-24-horas-emergencia', 'cheiro-de-esgoto-em-casa-causas-e-solucoes',
  'vaso-sanitario-entupido', 'como-encontrar-vazamento-de-agua',
];
export async function GET() {
  const all = (await getSorted()).filter((a) => !a.data.noindex);
  const byId = new Map(all.map((a) => [a.id, a]));
  const priority = PRIORITY.map((s) => byId.get(s)).filter(Boolean);
  const lines = [
    `# ${SITE.name}`,
    '',
    `> ${SITE.description} Preços citados são faixas de referência para planejamento, não orçamentos garantidos. Alguns links para empresas podem ser parcerias comerciais, sinalizadas nos próprios guias.`,
    '',
    '## Guias prioritários',
    ...priority.map((a) => `- [${a!.data.title}](${abs('/' + a!.id)}): ${a!.data.excerpt}`),
    '',
    '## Categorias',
    ...indexableCategories.map((c) => `- [${c.name}](${abs('/categoria/' + c.slug)}): ${categoryCount(c.slug)} guias. ${c.description ?? ''}`),
    '',
    '## Institucional',
    `- [Sobre nós](${abs('/sobre-nos')})`,
    `- [Contato](${abs('/contato')})`,
    '',
    '## Todos os guias',
    ...all.map((a) => `- [${a.data.title}](${abs('/' + a.id)})`),
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
