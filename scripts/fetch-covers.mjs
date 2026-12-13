// Troca as capas ruins (prints de tela) por fotos do Pexels, 100% estático: a foto é baixada,
// convertida para WebP e salva em public/img. A chave NUNCA vai para o repositório.
//
// Uso (cmd do Windows):
//   set PEXELS_API_KEY=sua_chave
//   npm run covers
// ou coloque PEXELS_API_KEY=... no arquivo .env (já ignorado pelo git).
//
// Para trocar uma foto: edite a frase em scripts/covers.config.json, apague o campo "coverCredit"
// daquele artigo (ou rode com --force) e rode de novo. Use --pick=2 para pegar o 2º resultado.
import { readFileSync, writeFileSync, existsSync, unlinkSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const KEY = process.env.PEXELS_API_KEY;
const BASE = process.env.PEXELS_API_BASE ?? 'https://api.pexels.com';
if (!KEY) { console.error('Defina PEXELS_API_KEY (veja o topo deste arquivo).'); process.exit(1); }

const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const PICK = Number((args.find((a) => a.startsWith('--pick=')) ?? '--pick=1').split('=')[1]) - 1;
const cfg = JSON.parse(readFileSync('scripts/covers.config.json', 'utf-8'));
const DIR = 'src/content/articles';
const used = new Set();
const report = [['slug', 'consulta', 'pagina_pexels', 'fotografo', 'arquivo']];
let ok = 0, fail = 0;

for (const [slug, query] of Object.entries(cfg.queries)) {
  const p = join(DIR, `${slug}.json`);
  if (!existsSync(p)) { console.warn(`Sem artigo: ${slug}`); continue; }
  const j = JSON.parse(readFileSync(p, 'utf-8'));
  if (j.coverCredit && !FORCE) { console.log(`= ${slug}: já tem foto do Pexels (use --force para trocar)`); continue; }
  try {
    const url = `${BASE}/v1/search?query=${encodeURIComponent(query)}&orientation=landscape&size=large&per_page=15&locale=en-US`;
    const res = await fetch(url, { headers: { Authorization: KEY } });
    if (!res.ok) throw new Error(`API ${res.status}`);
    const { photos = [] } = await res.json();
    const candidates = photos.filter((x) => !used.has(x.id));
    const photo = candidates[Math.min(PICK, candidates.length - 1)];
    if (!photo) throw new Error('nenhum resultado');
    used.add(photo.id);
    const img = await fetch(photo.src.large2x ?? photo.src.large);
    if (!img.ok) throw new Error(`download ${img.status}`);
    const file = `capa-${slug}.webp`;
    await sharp(Buffer.from(await img.arrayBuffer())).resize({ width: 1200, height: 675, fit: 'cover' }).webp({ quality: 78 }).toFile(join('public/img', file));
    j.featuredImage = `/img/${file}`;
    j.coverCredit = { photographer: photo.photographer, photographerUrl: photo.photographer_url, source: 'Pexels', url: photo.url };
    writeFileSync(p, JSON.stringify(j, null, 1) + '\n');
    report.push([slug, query, photo.url, photo.photographer, file]);
    console.log(`✔ ${slug}  ←  ${photo.url}`); ok++;
  } catch (e) { console.warn(`✘ ${slug}: ${e.message}`); fail++; }
}

// remove os prints antigos que não são mais usados por nenhum artigo
const refs = readdirSync(DIR).map((f) => readFileSync(join(DIR, f), 'utf-8')).join('\n');
for (const n of cfg.removerArquivos) {
  const f = join('public/img', `${n}.webp`);
  if (existsSync(f) && !refs.includes(`/img/${n}.webp`)) { unlinkSync(f); console.log(`- removido ${f}`); }
}
writeFileSync('capas-pexels.csv', '﻿' + report.map((r) => r.join(';')).join('\n') + '\n');
console.log(`\nConcluído: ${ok} capas trocadas, ${fail} falhas. Confira capas-pexels.csv, rode "npm run build" e olhe o site.`);
