// Torna o site 100% autônomo: baixa TODAS as imagens remotas (Supabase/Lovable, Unsplash etc.)
// usadas na capa e dentro dos artigos, converte para WebP (máx. 1200px) em public/img
// e reescreve os JSONs para /img/<arquivo>.webp.
// Uso: npm run images   (precisa de internet; rode, confira com "npm run build" e faça commit de public/img)
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, extname, join } from 'node:path';
import sharp from 'sharp';

const DIR = 'src/content/articles';
const OUT = 'public/img';
mkdirSync(OUT, { recursive: true });

const IMG_SRC = /<img[^>]*?\ssrc="(https?:\/\/[^"]+)"/g;
const isRemote = (u) => /^https?:\/\//.test(u ?? '') && !/^https?:\/\/(www\.)?profissionais\.app\.br\//.test(u);

const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
const docs = files.map((f) => ({ p: join(DIR, f), j: JSON.parse(readFileSync(join(DIR, f), 'utf-8')) }));

const urls = new Set();
for (const { j } of docs) {
  if (isRemote(j.featuredImage)) urls.add(j.featuredImage);
  for (const m of j.content.matchAll(IMG_SRC)) if (isRemote(m[1])) urls.add(m[1]);
}
console.log(`${urls.size} imagens remotas encontradas`);

const nameFor = (url) => {
  const u = new URL(url);
  const base = basename(u.pathname, extname(u.pathname)).replace(/[^a-z0-9-_]/gi, '-').slice(0, 60) || 'img';
  const hash = createHash('sha1').update(url).digest('hex').slice(0, 6);
  return u.hostname.includes('supabase.co') ? `${base}.webp` : `${base}-${hash}.webp`;
};

const map = new Map();
let ok = 0, fail = 0;
for (const url of urls) {
  const name = nameFor(url);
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

for (const { p, j } of docs) {
  if (map.has(j.featuredImage)) j.featuredImage = map.get(j.featuredImage);
  for (const [from, to] of map) j.content = j.content.split(from).join(to);
  writeFileSync(p, JSON.stringify(j, null, 1) + '\n');
}
console.log(`Concluído: ${ok} convertidas, ${fail} falhas. Rode "npm run build" e "npm run check:seo".`);
