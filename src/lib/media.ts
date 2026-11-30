import {
  AUDIO_EXTENSIONS,
  AUDIO_TYPES,
  MAX_AUDIO_BYTES,
  MAX_AUDIO_DURATION,
  MAX_SOURCE_DURATION,
  MAX_VIDEO_BYTES,
  VIDEO_EXTENSIONS,
  VIDEO_TYPES,
} from './constants';
import type { AudioAsset, VideoAsset } from '../types/project';
import { clamp } from './format';

export class MediaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MediaError';
  }
}

function extensionOf(name: string): string {
  const index = name.lastIndexOf('.');
  return index >= 0 ? name.slice(index).toLowerCase() : '';
}

function isKnownType(type: string, allowed: string[]): boolean {
  if (!type) return false;
  return allowed.some((item) => type === item || type.startsWith(`${item}/`));
}

export function assertVideoFile(file: File): void {
  if (!file || file.size === 0) {
    throw new MediaError('El archivo está vacío. Elige otro video.');
  }
  const extension = extensionOf(file.name);
  const isVideo = isKnownType(file.type, VIDEO_TYPES) || (file.type.startsWith('video/') && file.type !== 'video/');
  if (!isVideo && !VIDEO_EXTENSIONS.includes(extension)) {
    throw new MediaError('Ese archivo no parece ser un video. Usa MP4, MOV o WebM.');
  }
  if (file.size > MAX_VIDEO_BYTES) {
    throw new MediaError(
      `El video pesa ${(file.size / 1024 / 1024).toFixed(1)} MB. El límite es 150 MB. Recórtalo en Fotos y vuelve a intentarlo.`,
    );
  }
}

export function assertAudioFile(file: File): void {
  if (!file || file.size === 0) {
    throw new MediaError('El archivo está vacío. Elige otro audio.');
  }
  const extension = extensionOf(file.name);
  const isAudio =
    isKnownType(file.type, AUDIO_TYPES) ||
    (file.type.startsWith('audio/') && file.type !== 'audio/') ||
    AUDIO_EXTENSIONS.includes(extension);
  if (!isAudio) {
    throw new MediaError('Ese archivo no es un audio compatible. Usa MP3, M4A, WAV u OGG.');
  }
  if (file.size > MAX_AUDIO_BYTES) {
    throw new MediaError(
      `El audio pesa ${(file.size / 1024 / 1024).toFixed(1)} MB. El límite es 40 MB.`,
    );
  }
}

function waitForEvent(target: HTMLMediaElement, event: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new MediaError('El archivo tardó demasiado en cargar. Prueba con otro video.'));
    }, timeoutMs);
    const onEvent = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const onError = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new MediaError('No se pudo leer el archivo. Puede estar dañado o usar un códec no compatible.'));
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      target.removeEventListener(event, onEvent);
      target.removeEventListener('error', onError);
    };
    target.addEventListener(event, onEvent, { once: true });
    target.addEventListener('error', onError, { once: true });
  });
}

async function loadVideoMetadata(url: string): Promise<HTMLVideoElement> {
  const video = document.createElement('video');
  video.src = url;
  video.preload = 'metadata';
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.load();
  await waitForEvent(video, 'loadedmetadata', 20_000);
  if (!Number.isFinite(video.duration) || video.duration <= 0.01) {
    throw new MediaError('No se pudo leer la duración del video. Prueba con otro archivo.');
  }
  return video;
}

async function loadAudioMetadata(url: string): Promise<HTMLAudioElement> {
  const audio = document.createElement('audio');
  audio.src = url;
  audio.preload = 'metadata';
  audio.load();
  await waitForEvent(audio, 'loadedmetadata', 20_000);
  if (!Number.isFinite(audio.duration) || audio.duration <= 0.01) {
    throw new MediaError('No se pudo leer la duración del audio. Prueba con otro archivo.');
  }
  return audio;
}

function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('seeked', finish);
      window.clearTimeout(timer);
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    };
    const timer = window.setTimeout(finish, 1600);
    video.addEventListener('seeked', finish, { once: true });
    try {
      video.currentTime = clamp(time, 0, Math.max(0.01, video.duration - 0.04));
    } catch {
      finish();
    }
  });
}

function drawCover(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  size: number,
  quality = 0.72,
): string {
  const width = video.videoWidth || 1;
  const height = video.videoHeight || 1;
  const scale = Math.max(size / width, size / height);
  const drawWidth = width * scale;
  const drawHeight = height * scale;
  const context = canvas.getContext('2d');
  if (!context) return '';
  canvas.width = size;
  canvas.height = size;
  context.fillStyle = '#07170f';
  context.fillRect(0, 0, size, size);
  context.drawImage(video, (size - drawWidth) / 2, (size - drawHeight) / 2, drawWidth, drawHeight);
  return canvas.toDataURL('image/jpeg', quality);
}

export interface VideoProbe {
  asset: VideoAsset;
  thumbnail: string | null;
}

export async function probeVideoFile(file: File): Promise<VideoProbe> {
  assertVideoFile(file);
  const url = URL.createObjectURL(file);
  let video: HTMLVideoElement | null = null;
  try {
    video = await loadVideoMetadata(url);
    if (video.duration > MAX_SOURCE_DURATION) {
      throw new MediaError(
        'El video dura más de 10 minutos. Recórtalo primero en Fotos para que podamos procesarlo en el iPhone.',
      );
    }
    if (video.duration < 0.5) {
      throw new MediaError('El video es demasiado corto. Necesitamos al menos medio segundo.');
    }

    const thumbnails: string[] = [];
    let thumbnail: string | null = null;
    const canvas = document.createElement('canvas');
    const count = 10;
    try {
      for (let index = 0; index < count; index += 1) {
        const time = (video.duration * (index + 0.5)) / count;
        await seekVideo(video, time);
        const dataUrl = drawCover(video, canvas, 168, 0.64);
        if (dataUrl) thumbnails.push(dataUrl);
        if (index === Math.floor(count / 2)) {
          thumbnail = drawCover(video, canvas, 512, 0.78);
        }
      }
    } catch {
      // Las miniaturas son una ayuda visual; el video sigue siendo procesable.
    }

    const asset: VideoAsset = {
      name: file.name,
      type: file.type || 'video/mp4',
      size: file.size,
      duration: video.duration,
      width: video.videoWidth,
      height: video.videoHeight,
      thumbnails,
    };
    return { asset, thumbnail: thumbnail ?? thumbnails[0] ?? null };
  } finally {
    if (video) {
      video.removeAttribute('src');
      video.load();
    }
    URL.revokeObjectURL(url);
  }
}

export function computePeaks(buffer: AudioBuffer, buckets = 180): number[] {
  const channel = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(channel.length / buckets));
  const peaks: number[] = [];
  let max = 0;
  for (let bucket = 0; bucket < buckets; bucket += 1) {
    const start = bucket * step;
    const end = Math.min(channel.length, start + step);
    let value = 0;
    for (let index = start; index < end; index += 1) {
      const sample = Math.abs(channel[index]);
      if (sample > value) value = sample;
    }
    peaks.push(value);
    if (value > max) max = value;
  }
  if (max <= 0) return peaks.map(() => 0);
  return peaks.map((value) => Math.min(1, value / max));
}

async function decodePeaks(file: File): Promise<{ peaks: number[]; duration: number } | null> {
  if (file.size > 30 * 1024 * 1024) return null;
  let context: AudioContext | null = null;
  try {
    context = new AudioContext();
    const data = await file.arrayBuffer();
    const buffer = await context.decodeAudioData(data.slice(0));
    const peaks = computePeaks(buffer, 180);
    return { peaks, duration: buffer.duration };
  } catch {
    return null;
  } finally {
    if (context) {
      void context.close().catch(() => undefined);
    }
  }
}

export async function probeAudioFile(file: File): Promise<AudioAsset> {
  assertAudioFile(file);
  const url = URL.createObjectURL(file);
  let audio: HTMLAudioElement | null = null;
  try {
    audio = await loadAudioMetadata(url);
    const duration = audio.duration;
    if (duration > MAX_AUDIO_DURATION) {
      throw new MediaError('El audio dura más de 10 minutos. Usa un fragmento más corto.');
    }
    const decoded = await decodePeaks(file);
    return {
      name: file.name,
      type: file.type || 'audio/mpeg',
      size: file.size,
      duration: decoded?.duration ?? duration,
      peaks: decoded?.peaks ?? null,
    };
  } finally {
    if (audio) {
      audio.removeAttribute('src');
      audio.load();
    }
    URL.revokeObjectURL(url);
  }
}

export async function probeVideoAsAudio(file: File): Promise<AudioAsset> {
  assertVideoFile(file);
  const url = URL.createObjectURL(file);
  let video: HTMLVideoElement | null = null;
  try {
    video = await loadVideoMetadata(url);
    if (video.duration > MAX_AUDIO_DURATION) {
      throw new MediaError('El video dura más de 10 minutos. Usa un fragmento más corto.');
    }
    const decoded = await decodePeaks(file);
    return {
      name: file.name,
      type: file.type || 'video/mp4',
      size: file.size,
      duration: decoded?.duration ?? video.duration,
      peaks: decoded?.peaks ?? null,
    };
  } finally {
    if (video) {
      video.removeAttribute('src');
      video.load();
    }
    URL.revokeObjectURL(url);
  }
}

export function estimateStickerFrames(duration: number): number {
  return Math.max(1, Math.round(duration * 15));
}
