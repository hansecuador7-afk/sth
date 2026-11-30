import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatClock,
  formatDuration,
  formatOffset,
  formatTime,
  safeFileName,
} from './format';

describe('formatTime', () => {
  it('formats minutes and seconds with one decimal', () => {
    expect(formatTime(0)).toBe('0:00.0');
    expect(formatTime(4)).toBe('0:04.0');
    expect(formatTime(65.5)).toBe('1:05.5');
  });

  it('carries rounding into the minute instead of showing 0:60', () => {
    expect(formatTime(59.96)).toBe('1:00.0');
    expect(formatTime(59.999)).toBe('1:00.0');
  });

  it('supports centiseconds and invalid values', () => {
    expect(formatTime(3.456, 2)).toBe('0:03.46');
    expect(formatTime(59.999, 2)).toBe('1:00.00');
    expect(formatTime(-2)).toBe('0:00.0');
    expect(formatTime(Number.NaN)).toBe('0:00.0');
  });
});

describe('formatClock', () => {
  it('floors to whole seconds for the timeline ruler', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(9.99)).toBe('0:09');
    expect(formatClock(61.2)).toBe('1:01');
  });
});

describe('other formatters', () => {
  it('uses readable Spanish units', () => {
    expect(formatDuration(0)).toBe('0 s');
    expect(formatDuration(2.34)).toBe('2.3 s');
    expect(formatDuration(4)).toBe('4 s');
    expect(formatDuration(12.6)).toBe('13 s');
    expect(formatBytes(0)).toBe('0 KB');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(2.5 * 1024 * 1024)).toBe('2.5 MB');
    expect(formatOffset(0)).toBe('0 ms');
    expect(formatOffset(0.02)).toBe('+20 ms');
    expect(formatOffset(-0.1)).toBe('−100 ms');
  });

  it('creates safe file names without accents or path characters', () => {
    expect(safeFileName('Mi Sticker: ¡Hola!')).toBe('mi-sticker-hola');
    expect(safeFileName('***')).toBe('sth-sticker');
    expect(safeFileName('a/b\\c')).toBe('abc');
  });
});
