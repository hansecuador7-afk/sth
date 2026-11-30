export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function formatTime(seconds: number, decimals = 1): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00.0';
  const factor = 10 ** decimals;
  // Redondeamos antes de dividir para que 59.96 s no se muestre como «0:60.0».
  const total = Math.round(Math.max(0, seconds) * factor) / factor;
  const minutes = Math.floor(total / 60);
  const rest = total - minutes * 60;
  const secondsText = rest.toFixed(decimals).padStart(decimals > 0 ? 3 + decimals : 2, '0');
  return `${minutes}:${secondsText}`;
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0 s';
  if (seconds < 10) return `${round(seconds, 1)} s`;
  return `${round(seconds, 0)} s`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatOffset(seconds: number): string {
  const ms = Math.round(seconds * 1000);
  if (ms === 0) return '0 ms';
  return `${ms > 0 ? '+' : '−'}${Math.abs(ms)} ms`;
}

export function formatRelativeDate(timestamp: number): string {
  const diff = timestamp - Date.now();
  const abs = Math.abs(diff);
  const formatter = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  if (abs < 60_000) return 'hace un momento';
  if (abs < 3_600_000) return formatter.format(Math.round(diff / 60_000), 'minute');
  if (abs < 86_400_000) return formatter.format(Math.round(diff / 3_600_000), 'hour');
  if (abs < 2_592_000_000) return formatter.format(Math.round(diff / 86_400_000), 'day');
  return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }).format(timestamp);
}

export function safeFileName(name: string, fallback = 'sth-sticker'): string {
  const cleaned = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9-_ ]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 48)
    .toLowerCase();
  return cleaned || fallback;
}

export function projectNameFromFile(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  if (!base) return 'Mi sticker';
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `sth-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function mimeFromFormat(format: 'mp4' | 'webp' | 'mp3'): string {
  if (format === 'mp4') return 'video/mp4';
  if (format === 'webp') return 'image/webp';
  return 'audio/mpeg';
}

export function extensionFromFormat(format: 'mp4' | 'webp' | 'mp3'): string {
  if (format === 'mp4') return 'mp4';
  if (format === 'webp') return 'webp';
  return 'mp3';
}
