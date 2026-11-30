import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const svg = readFileSync(resolve(root, 'public/brand/frog-icon.svg'));
const outputDir = resolve(root, 'public/icons');
mkdirSync(outputDir, { recursive: true });

const targets = [
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'maskable-512.png', size: 512 },
  { file: 'apple-touch-icon.png', size: 180 },
  { file: 'favicon-32.png', size: 32 },
  { file: 'favicon-16.png', size: 16 },
];

for (const target of targets) {
  await sharp(svg, { density: 384 })
    .resize(target.size, target.size, { fit: 'cover' })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toFile(resolve(outputDir, target.file));
  console.log(`[icons] ${target.file}`);
}

console.log('[icons] Listo.');
