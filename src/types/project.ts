export type FitMode = 'cover' | 'contain';
export type AudioKind = 'original' | 'none' | 'file' | 'video';
export type ExportFormat = 'mp4' | 'webp' | 'mp3';
export type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

export interface TrimRange {
  start: number;
  end: number;
}

export interface VideoAsset {
  name: string;
  type: string;
  size: number;
  duration: number;
  width: number;
  height: number;
  thumbnails: string[];
}

export interface AudioAsset {
  name: string;
  type: string;
  size: number;
  duration: number;
  peaks: number[] | null;
}

export interface AudioSettings {
  kind: AudioKind;
  asset: AudioAsset | null;
  trim: TrimRange;
  volume: number;
  muted: boolean;
  /** Positivo = el audio empieza más tarde que el video. */
  offset: number;
  /** Repite el fragmento de audio si es más corto que el sticker. */
  loop: boolean;
}

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  savedAt: number | null;
  video: VideoAsset;
  videoBlob?: Blob;
  trim: TrimRange;
  fit: FitMode;
  background: string;
  audio: AudioSettings;
  audioBlob?: Blob;
  thumbnail: string | null;
  thumbnails: string[];
}

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: number;
  duration: number;
  thumbnail: string | null;
  audioKind: AudioKind;
  size: number;
}

export interface StoredProject extends Omit<Project, 'videoBlob' | 'audioBlob'> {}

export interface MediaBundle {
  video?: Blob;
  audio?: Blob;
}

export interface ExportResult {
  format: ExportFormat;
  blob: Blob;
  url: string;
  mime: string;
  fileName: string;
  size: number;
  warning: string | null;
}

export interface AudioPlan {
  kind: Exclude<AudioKind, 'none'>;
  volume: number;
  muted: boolean;
  duration: number;
  delay: number;
  skip: number;
  sourceStart: number;
  sourceLength: number;
  playLength: number;
  loop: boolean;
}
