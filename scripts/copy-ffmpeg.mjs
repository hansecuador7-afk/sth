import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
// El worker de @ffmpeg/ffmpeg es un módulo, así que necesita el núcleo ESM.
const sourceDir = resolve(root, 'node_modules/@ffmpeg/core/dist/esm');
const targetDir = resolve(root, 'public/ffmpeg');
const files = ['ffmpeg-core.js', 'ffmpeg-core.wasm'];

if (!existsSync(sourceDir)) {
  console.error('[ffmpeg] No se encontró @ffmpeg/core. Ejecuta npm install.');
  process.exit(1);
}

mkdirSync(targetDir, { recursive: true });

let copied = 0;
for (const file of files) {
  const from = resolve(sourceDir, file);
  const to = resolve(targetDir, file);
  const sourceSize = statSync(from).size;
  const upToDate = existsSync(to) && statSync(to).size === sourceSize;
  if (!upToDate) {
    copyFileSync(from, to);
    copied += 1;
  }
}

const versionFile = resolve(targetDir, 'version.txt');
const version = JSON.parse(readFileSync(resolve(root, 'node_modules/@ffmpeg/core/package.json'), 'utf8')).version;
writeFileSync(versionFile, `${version}\n`);

console.log(`[ffmpeg] ${copied === 0 ? 'núcleo ya copiado' : `${copied} archivo(s) copiado(s)`} · @ffmpeg/core ${version}`);
