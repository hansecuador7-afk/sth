import { clamp } from './format';
import { effectiveDuration } from './projects';
import type { AudioPlan, Project } from '../types/project';

export function buildAudioPlan(project: Project): AudioPlan | null {
  const duration = effectiveDuration(project);
  if (duration <= 0) return null;
  const settings = project.audio;
  if (settings.kind === 'none' || settings.muted || settings.volume <= 0) return null;

  const delay = Math.max(0, settings.offset);
  const skip = Math.max(0, -settings.offset);
  if (delay >= duration) return null;

  if (settings.kind === 'original') {
    const sourceLength = Math.max(0, duration - skip);
    if (sourceLength <= 0.02) return null;
    const available = duration - delay;
    const playLength = settings.loop ? available : Math.min(sourceLength, available);
    if (playLength <= 0.02) return null;
    return {
      kind: 'original',
      volume: clamp(settings.volume, 0, 1),
      muted: false,
      duration,
      delay,
      skip,
      sourceStart: skip,
      sourceLength,
      playLength,
      loop: settings.loop,
    };
  }

  const asset = settings.asset;
  if (!asset) return null;
  const assetStart = clamp(settings.trim.start, 0, Math.max(0, asset.duration - 0.02));
  const assetEnd = clamp(settings.trim.end, assetStart + 0.02, asset.duration);
  const sourceLength = Math.max(0, assetEnd - assetStart - skip);
  if (sourceLength <= 0.02) return null;
  const available = duration - delay;
  const playLength = settings.loop ? available : Math.min(sourceLength, available);
  if (playLength <= 0.02) return null;

  return {
    kind: settings.kind,
    volume: clamp(settings.volume, 0, 1),
    muted: false,
    duration,
    delay,
    skip,
    sourceStart: assetStart + skip,
    sourceLength,
    playLength,
    loop: settings.loop,
  };
}

export function getAudioPosition(plan: AudioPlan | null, relativeTime: number): number | null {
  if (!plan || plan.sourceLength <= 0) return null;
  if (relativeTime < plan.delay - 0.02) return null;
  const local = relativeTime - plan.delay;
  if (local < 0) return null;
  if (!plan.loop) {
    if (local > plan.sourceLength + 0.05) return null;
    return plan.sourceStart + Math.min(local, plan.sourceLength);
  }
  if (local > plan.playLength + 0.05) return null;
  const within = local % plan.sourceLength;
  return plan.sourceStart + within;
}

export function resamplePeaks(peaks: number[] | null, count: number): number[] {
  if (!peaks || peaks.length === 0) return [];
  if (count <= 0) return [];
  const result: number[] = [];
  const ratio = peaks.length / count;
  for (let index = 0; index < count; index += 1) {
    const start = Math.floor(index * ratio);
    const end = Math.max(start + 1, Math.floor((index + 1) * ratio));
    let value = 0;
    for (let cursor = start; cursor < end && cursor < peaks.length; cursor += 1) {
      value = Math.max(value, peaks[cursor]);
    }
    result.push(value);
  }
  return result;
}

export function peaksFromFakeSeed(seed: string, count = 80): number[] {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) | 0;
  }
  const peaks: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const wave = Math.abs(Math.sin((index + Math.abs(hash) % 17) * 0.47));
    const wave2 = Math.abs(Math.sin((index + 11) * 0.19));
    peaks.push(0.18 + wave * 0.42 + wave2 * 0.22);
  }
  return peaks;
}

export async function playCroak(): Promise<void> {
  const AudioContextClass =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return;

  let context: AudioContext | null = null;
  try {
    context = new AudioContextClass();
    await context.resume();
    const master = context.createGain();
    master.gain.value = 0.12;
    master.connect(context.destination);

    const croak = (start: number, pitch: number) => {
      const now = context!.currentTime + start;
      const oscillator = context!.createOscillator();
      const oscillator2 = context!.createOscillator();
      const filter = context!.createBiquadFilter();
      const gain = context!.createGain();

      oscillator.type = 'sawtooth';
      oscillator2.type = 'square';
      oscillator.frequency.setValueAtTime(pitch, now);
      oscillator.frequency.exponentialRampToValueAtTime(pitch * 0.55, now + 0.16);
      oscillator2.frequency.setValueAtTime(pitch * 0.5, now);
      oscillator2.frequency.exponentialRampToValueAtTime(pitch * 0.32, now + 0.16);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.17);
      filter.Q.value = 5;

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.9, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

      oscillator.connect(filter);
      oscillator2.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      oscillator.start(now);
      oscillator2.start(now);
      oscillator.stop(now + 0.2);
      oscillator2.stop(now + 0.2);
    };

    croak(0, 155);
    croak(0.19, 132);
  } catch {
    // El sonido de marca es opcional; no bloquea la aplicación.
  } finally {
    if (context) {
      window.setTimeout(() => {
        void context?.close().catch(() => undefined);
      }, 1500);
    }
  }
}
