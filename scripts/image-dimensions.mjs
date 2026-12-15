// Gera src/data/image-dimensions.json com as dimensões REAIS (px) de cada
// imagem em public/img (+ logo), lendo o cabeçalho WebP — sem dependências.
// Uso: npm run images:dims  (rode ao adicionar/trocar imagem em public/img)
// O build usa esse mapa para width/height corretos nas imagens inline dos
// artigos (antes era forçado 1200x675, mas a maioria dos arquivos é
// 1000x800/800x600: a reserva de espaço errava a proporção e gerava CLS).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function webpDims(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const type = buf.toString('ascii', 12, 16);
  if (type === 'VP8X') return [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1];
  if (type === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1];
  }
  if (type === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  return null;
}

const dims = {};
const files = [
  ...readdirSync('public/img').filter((f) => f.endsWith('.webp')).map((f) => [`/img/${f}`, join('public/img', f)]),
  ['/logo.webp', 'public/logo.webp'],
];
for (const [src, file] of files.sort(([a], [b]) => a.localeCompare(b))) {
  const d = webpDims(readFileSync(file));
  if (!d) { console.error(`sem dimensões legíveis: ${file}`); process.exit(1); }
  dims[src] = d;
}
const body = Object.entries(dims).map(([k, [w, h]]) => ` ${JSON.stringify(k)}: [${w}, ${h}]`).join(',\n');
writeFileSync('src/data/image-dimensions.json', `{\n${body}\n}\n`);
console.log(`${Object.keys(dims).length} imagens -> src/data/image-dimensions.json`);
