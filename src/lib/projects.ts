import { DEFAULT_STICKER_SECONDS, DEFAULT_VOLUME, MAX_STICKER_DURATION, MIN_STICKER_DURATION } from './constants';
import { clamp, projectNameFromFile, uid } from './format';
import { saveProject, saveVideoBlob } from './db';
import type { AudioSettings, Project, TrimRange, VideoAsset } from '../types/project';

export function defaultAudioForDuration(duration: number): AudioSettings {
  return {
    kind: 'original',
    asset: null,
    trim: { start: 0, end: duration },
    volume: DEFAULT_VOLUME,
    muted: false,
    offset: 0,
    loop: false,
  };
}

export function effectiveDuration(project: Pick<Project, 'trim'>): number {
  return Math.max(0, project.trim.end - project.trim.start);
}

export function createProjectObject(
  file: File,
  asset: VideoAsset,
  thumbnail: string | null,
): Project {
  const now = Date.now();
  const duration = Math.max(MIN_STICKER_DURATION, Math.min(asset.duration, DEFAULT_STICKER_SECONDS));
  return {
    id: uid(),
    name: projectNameFromFile(file.name),
    createdAt: now,
    updatedAt: now,
    savedAt: null,
    video: asset,
    videoBlob: file,
    trim: { start: 0, end: Math.min(asset.duration, duration) },
    fit: 'cover',
    background: '#000000',
    audio: defaultAudioForDuration(duration),
    audioBlob: undefined,
    thumbnail,
    thumbnails: asset.thumbnails,
  };
}

export async function persistNewProject(project: Project): Promise<Project> {
  if (!project.videoBlob) {
    throw new Error('El proyecto no tiene video.');
  }
  const saved: Project = {
    ...project,
    savedAt: Date.now(),
    updatedAt: Date.now(),
  };
  await saveProject(saved);
  await saveVideoBlob(saved.id, project.videoBlob);
  return saved;
}

export function clampTrim(start: number, end: number, sourceDuration: number): { start: number; end: number } {
  const maxWindow = Math.min(sourceDuration, MAX_STICKER_DURATION);
  let safeStart = clamp(start, 0, Math.max(0, sourceDuration - MIN_STICKER_DURATION));
  let safeEnd = clamp(end, 0, sourceDuration);

  if (safeEnd - safeStart < MIN_STICKER_DURATION) {
    if (safeStart + MIN_STICKER_DURATION <= sourceDuration) {
      safeEnd = safeStart + MIN_STICKER_DURATION;
    } else {
      safeEnd = sourceDuration;
      safeStart = Math.max(0, sourceDuration - MIN_STICKER_DURATION);
    }
  }
  if (safeEnd - safeStart > maxWindow) {
    safeEnd = safeStart + maxWindow;
    if (safeEnd > sourceDuration) {
      safeEnd = sourceDuration;
      safeStart = Math.max(0, sourceDuration - maxWindow);
    }
  }
  return { start: safeStart, end: safeEnd };
}

export function trimFromStart(start: number, end: number, sourceDuration: number): TrimRange {
  const maxWindow = Math.min(sourceDuration, MAX_STICKER_DURATION);
  let nextStart = clamp(start, 0, Math.max(0, sourceDuration - MIN_STICKER_DURATION));
  let nextEnd = end;
  if (nextEnd - nextStart > maxWindow) nextEnd = nextStart + maxWindow;
  if (nextEnd - nextStart < MIN_STICKER_DURATION) {
    nextEnd = Math.min(sourceDuration, nextStart + MIN_STICKER_DURATION);
  }
  if (nextEnd > sourceDuration) {
    nextEnd = sourceDuration;
    nextStart = Math.max(0, sourceDuration - MIN_STICKER_DURATION);
  }
  return { start: nextStart, end: nextEnd };
}

export function trimFromEnd(start: number, end: number, sourceDuration: number): TrimRange {
  const maxWindow = Math.min(sourceDuration, MAX_STICKER_DURATION);
  let nextEnd = clamp(end, MIN_STICKER_DURATION, sourceDuration);
  let nextStart = start;
  if (nextEnd - nextStart > maxWindow) nextStart = nextEnd - maxWindow;
  if (nextEnd - nextStart < MIN_STICKER_DURATION) {
    nextStart = Math.max(0, nextEnd - MIN_STICKER_DURATION);
  }
  if (nextStart < 0) {
    nextStart = 0;
    nextEnd = Math.min(sourceDuration, MIN_STICKER_DURATION);
  }
  return { start: nextStart, end: nextEnd };
}

export function withUpdated(project: Project): Project {
  return { ...project, updatedAt: Date.now() };
}
