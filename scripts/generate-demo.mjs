import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const framesDir = resolve(root, 'scripts/.demo-frames');
const demoDir = resolve(root, 'public/demo');
const audioPath = resolve(scriptsTemp(), 'sth-demo.wav');
const outputPath = resolve(demoDir, 'sth-demo.mp4');

function scriptsTemp() {
  const dir = resolve(root, 'scripts/.demo-temp');
  mkdirSync(dir, { recursive: true });
  return dir;
}

mkdirSync(framesDir, { recursive: true });
mkdirSync(demoDir, { recursive: true });

const icon = readFileSync(resolve(root, 'public/icons/icon-512.png')).toString('base64');
const FPS = 24;
const DURATION = 4;
const FRAMES = FPS * DURATION;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

for (let frame = 0; frame < FRAMES; frame += 1) {
  const t = frame / FPS;
  const bounce = Math.sin(t * Math.PI * 2 * 1.25) * 7;
  const tilt = Math.sin(t * Math.PI * 2 * 0.75) * 2.2;
  const pulse = (t * 0.9) % 1;
  const ringScale = 1 + pulse * 0.55;
  const ringOpacity = 0.32 * (1 - pulse);
  const phase = t * Math.PI * 2;

  const bars = [0.42, 0.72, 0.55, 0.95, 0.62, 0.82, 0.48].map((base, index) => {
    const wave = 0.5 + 0.5 * Math.sin(phase * (1.4 + index * 0.13) + index * 0.9);
    return Math.max(8, (base * 0.55 + wave * 0.45) * 54);
  });

  const barMarkup = bars
    .map((height, index) => {
      const x = 196 + index * 18;
      const y = 428 + (54 - height) / 2;
      const opacity = 0.45 + (height / 54) * 0.5;
      return `<rect x="${x}" y="${y.toFixed(2)}" width="8" height="${height.toFixed(2)}" rx="4" fill="#b9ff66" opacity="${opacity.toFixed(3)}"/>`;
    })
    .join('');

  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <defs>
      <radialGradient id="bg" cx="0" cy="0" r="1" gradientTransform="translate(256 230) rotate(90) scale(330)">
        <stop stop-color="#123a25"/>
        <stop offset="0.55" stop-color="#081a10"/>
        <stop offset="1" stop-color="#040d08"/>
      </radialGradient>
      <radialGradient id="glow" cx="0" cy="0" r="1" gradientTransform="translate(256 220) rotate(90) scale(210)">
        <stop stop-color="#54f2a0" stop-opacity="0.30"/>
        <stop offset="1" stop-color="#54f2a0" stop-opacity="0"/>
      </radialGradient>
      <filter id="shadow" x="-40%" y="-40%" width="180%" height="180%">
        <feDropShadow dx="0" dy="18" stdDeviation="22" flood-color="#000" flood-opacity="0.45"/>
      </filter>
      <filter id="ringBlur" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="1.5"/>
      </filter>
    </defs>
    <rect width="512" height="512" fill="url(#bg)"/>
    <circle cx="256" cy="235" r="235" fill="url(#glow)"/>
    <g opacity="0.12" fill="#d9ffe5">
      <circle cx="80" cy="92" r="2"/><circle cx="112" cy="66" r="1.4"/><circle cx="430" cy="110" r="2.4"/>
      <circle cx="454" cy="86" r="1.4"/><circle cx="58" cy="360" r="1.6"/><circle cx="468" cy="330" r="1.8"/>
      <circle cx="108" cy="452" r="2.2"/><circle cx="410" cy="462" r="1.4"/>
    </g>
    <g transform="translate(256 228)">
      <circle r="${(150 * ringScale).toFixed(2)}" fill="none" stroke="#7df29b" stroke-opacity="${ringOpacity.toFixed(3)}" stroke-width="3" filter="url(#ringBlur)"/>
      <circle r="${(184 * ringScale).toFixed(2)}" fill="none" stroke="#7df29b" stroke-opacity="${(ringOpacity * 0.55).toFixed(3)}" stroke-width="2"/>
    </g>
    <g transform="translate(256 ${(222 + bounce).toFixed(2)}) rotate(${tilt.toFixed(2)})">
      <rect x="-156" y="-156" width="312" height="312" rx="72" fill="#000" opacity="0.25" filter="url(#shadow)"/>
      <image href="data:image/png;base64,${icon}" x="-150" y="-150" width="300" height="300"/>
    </g>
    <g>${barMarkup}</g>
    <text x="256" y="496" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" letter-spacing="4" fill="#a8c4b6" opacity="0.55">STH · SOUND STICKERS</text>
  </svg>`;

  const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 6 }).toBuffer();
  writeFileSync(resolve(framesDir, `frame-${String(frame).padStart(3, '0')}.png`), png);
}

// Audio: un beat suave y cálido, sin samples externos.
const sampleRate = 44100;
const totalSamples = sampleRate * DURATION;
const pcm = Buffer.alloc(totalSamples * 2);
const notes = [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 880.0, 783.99];

for (let i = 0; i < totalSamples; i += 1) {
  const t = i / sampleRate;
  let sample = 0;

  const kickPhase = t % 0.5;
  sample += Math.sin(Math.PI * 2 * (52 + 32 * Math.exp(-18 * kickPhase)) * kickPhase) * Math.exp(-14 * kickPhase) * 0.34;

  const step = Math.floor(t / 0.25) % notes.length;
  const notePhase = t % 0.25;
  const note = notes[step];
  sample += Math.sin(Math.PI * 2 * note * notePhase) * Math.exp(-11 * notePhase) * 0.075;
  sample += Math.sin(Math.PI * 2 * note * 2 * notePhase) * Math.exp(-16 * notePhase) * 0.022;

  const hatPhase = t % 0.125;
  const noise = Math.sin(i * 12.9898) * 43758.5453;
  const noiseValue = (noise - Math.floor(noise)) * 2 - 1;
  sample += noiseValue * Math.exp(-55 * hatPhase) * 0.035;

  const fade = Math.min(1, t / 0.04, (DURATION - t) / 0.12);
  sample = Math.max(-1, Math.min(1, sample * 1.4)) * clamp01(fade);
  pcm.writeInt16LE(Math.round(sample * 32767), i * 2);
}

const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + pcm.length, 4);
header.write('WAVE', 8);
header.write('fmt ', 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22);
header.writeUInt32LE(sampleRate, 24);
header.writeUInt32LE(sampleRate * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(pcm.length, 40);
writeFileSync(audioPath, Buffer.concat([header, pcm]));

const result = spawnSync(
  'ffmpeg',
  [
    '-hide_banner',
    '-loglevel', 'error',
    '-y',
    '-framerate', String(FPS),
    '-i', resolve(framesDir, 'frame-%03d.png'),
    '-i', audioPath,
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '21',
    '-pix_fmt', 'yuv420p',
    '-profile:v', 'main',
    '-level', '3.1',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-ar', '44100',
    '-ac', '1',
    '-shortest',
    '-movflags', '+faststart',
    outputPath,
  ],
  { stdio: 'inherit' },
);

rmSync(framesDir, { recursive: true, force: true });
rmSync(resolve(root, 'scripts/.demo-temp'), { recursive: true, force: true });

if (result.status !== 0) {
  console.error('[demo] FFmpeg falló.');
  process.exit(result.status ?? 1);
}

console.log(`[demo] Listo: ${outputPath}`);
