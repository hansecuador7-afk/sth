import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'public/brand/og.png');
const WIDTH = 1200;
const HEIGHT = 630;

const background = `
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0a1f14"/>
      <stop offset="0.55" stop-color="#06120b"/>
      <stop offset="1" stop-color="#030a06"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.24" cy="0.42" r="0.62">
      <stop offset="0" stop-color="rgba(88, 242, 164, 0.30)"/>
      <stop offset="0.6" stop-color="rgba(88, 242, 164, 0.07)"/>
      <stop offset="1" stop-color="rgba(88, 242, 164, 0)"/>
    </radialGradient>
    <radialGradient id="glow-2" cx="0.92" cy="0.1" r="0.5">
      <stop offset="0" stop-color="rgba(185, 255, 102, 0.14)"/>
      <stop offset="1" stop-color="rgba(185, 255, 102, 0)"/>
    </radialGradient>
    <linearGradient id="word" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#d8ff82"/>
      <stop offset="0.55" stop-color="#a8fa7d"/>
      <stop offset="1" stop-color="#4eeb9b"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect width="1200" height="630" fill="url(#glow-2)"/>

  <g opacity="0.5" stroke="rgba(220, 255, 235, 0.07)" stroke-width="1">
    ${Array.from({ length: 11 }, (_, i) => `<line x1="${i * 120}" y1="0" x2="${i * 120}" y2="630"/>`).join('')}
    ${Array.from({ length: 6 }, (_, i) => `<line x1="0" y1="${i * 120}" x2="1200" y2="${i * 120}"/>`).join('')}
  </g>

  <g transform="translate(88 85)">
    <circle cx="230" cy="230" r="250" fill="none" stroke="rgba(185, 255, 102, 0.2)" stroke-width="2"/>
    <circle cx="230" cy="230" r="316" fill="none" stroke="rgba(88, 242, 164, 0.12)" stroke-width="2"/>
  </g>

  <g font-family="'Space Grotesk','Segoe UI',system-ui,sans-serif" text-anchor="start">
    <text x="636" y="148" fill="#b9ff66" font-size="25" font-weight="700" letter-spacing="9">STH · SOUND STICKERS</text>
    <text x="632" y="252" fill="#effff7" font-size="62" font-weight="700" textLength="540" lengthAdjust="spacingAndGlyphs">Stickers animados</text>
    <text x="632" y="330" fill="url(#word)" font-size="62" font-weight="700">con sonido.</text>
    <text x="636" y="406" fill="#a9c4b6" font-size="27" font-weight="500" textLength="528" lengthAdjust="spacingAndGlyphs">Recorta el video, cambia el audio y sincroniza</text>
    <text x="636" y="446" fill="#a9c4b6" font-size="27" font-weight="500" textLength="470" lengthAdjust="spacingAndGlyphs">en tu iPhone, sin subir nada a internet.</text>
  </g>

  <g font-family="'Space Grotesk','Segoe UI',system-ui,sans-serif" fill="#7fa391" font-size="23" font-weight="600">
    <text x="636" y="556">MP4 con sonido</text>
    <circle cx="822" cy="548" r="4" fill="rgba(185,255,102,0.55)"/>
    <text x="846" y="556">WebP animado</text>
    <circle cx="1028" cy="548" r="4" fill="rgba(185,255,102,0.55)"/>
    <text x="1052" y="556">MP3</text>
  </g>
</svg>
`;

const iconBuffer = await sharp(resolve(root, 'public/icons/icon-512.png')).resize(460, 460).png().toBuffer();

mkdirSync(resolve(root, 'public/brand'), { recursive: true });
await sharp(Buffer.from(background))
  .composite([{ input: iconBuffer, top: 85, left: 88 }])
  .png({ compressionLevel: 9 })
  .toFile(output);

console.log('[og] public/brand/og.png listo.');
