// Baixa as imagens do storage do Supabase (Lovable), converte para WebP (máx. 1200px)
// e reescreve os JSONs de conteúdo para usar /img/<arquivo>.webp.
// Uso: npm run images   (precisa de internet; rode uma vez e faça commit de public/img)
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import sharp from 'sharp';

const DIR = 'src/content/articles';
const OUT = 'public/img';
mkdirSync(OUT, { recursive: true });
const RE = /https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/article-images\/[^"'\s)?]+/g;

const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
const urls = new Set();
for (const f of files) {
  const j = JSON.parse(readFileSync(join(DIR, f), 'utf-8'));
  for (const u of [j.featuredImage, ...(j.content.match(RE) ?? [])]) if (u && RE.test(u + ' ') || u?.includes('supabase.co')) urls.add(u.split('?')[0]);
}
console.log(`${urls.size} imagens encontradas`);

const map = new Map();
let ok = 0, fail = 0;
for (const url of urls) {
  const name = basename(url, extname(url)).replace(/[^a-z0-9-_]/gi, '-') + '.webp';
  const dest = join(OUT, name);
  try {
    if (!existsSync(dest)) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await sharp(Buffer.from(await res.arrayBuffer())).resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 78 }).toFile(dest);
    }
    map.set(url, `/img/${name}`); ok++;
  } catch (e) { console.warn(`FALHOU ${url}: ${e.message}`); fail++; }
}

for (const f of files) {
  const p = join(DIR, f);
  let s = readFileSync(p, 'utf-8');
  for (const [from, to] of map) s = s.split(from).join(to);
  writeFileSync(p, s);
}
console.log(`Concluído: ${ok} convertidas, ${fail} falhas. Rode "npm run build" para conferir.`);
