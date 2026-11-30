import { describe, expect, it } from 'vitest';
import { clampTrim, effectiveDuration, trimFromEnd, trimFromStart } from './projects';
import type { Project } from '../types/project';
import { MAX_STICKER_DURATION, MIN_STICKER_DURATION } from './constants';

function projectWithTrim(start: number, end: number): Project {
  return {
    id: 'test',
    name: 'Test',
    createdAt: 0,
    updatedAt: 0,
    savedAt: null,
    video: {
      name: 'test.mp4',
      type: 'video/mp4',
      size: 10,
      duration: 30,
      width: 512,
      height: 512,
      thumbnails: [],
    },
    trim: { start, end },
    fit: 'cover',
    background: '#000000',
    audio: {
      kind: 'original',
      asset: null,
      trim: { start: 0, end: 30 },
      volume: 1,
      muted: false,
      offset: 0,
      loop: false,
    },
    thumbnail: null,
    thumbnails: [],
  };
}

describe('effectiveDuration', () => {
  it('subtracts the trim edges without going negative', () => {
    expect(effectiveDuration(projectWithTrim(2, 6.5))).toBeCloseTo(4.5);
    expect(effectiveDuration(projectWithTrim(4, 2))).toBe(0);
  });
});

describe('trimFromStart', () => {
  it('keeps the current end when the window still fits', () => {
    expect(trimFromStart(2, 6, 30)).toEqual({ start: 2, end: 6 });
  });

  it('clamps a start window to ten seconds', () => {
    expect(trimFromStart(0, 30, 30)).toEqual({ start: 0, end: MAX_STICKER_DURATION });
    expect(trimFromStart(15, 30, 30)).toEqual({ start: 15, end: 25 });
  });

  it('respects the end of the source and the minimum duration', () => {
    expect(trimFromStart(29.9, 30, 30)).toEqual({ start: 29.5, end: 30 });
    expect(trimFromStart(2, 2.1, 30)).toEqual({ start: 2, end: 2.5 });
  });
});

describe('trimFromEnd', () => {
  it('moves the start to keep a ten second window', () => {
    expect(trimFromEnd(0, 30, 30)).toEqual({ start: 20, end: 30 });
    expect(trimFromEnd(2, 6, 30)).toEqual({ start: 2, end: 6 });
  });

  it('enforces the minimum sticker duration', () => {
    expect(trimFromEnd(0, 0.2, 30)).toEqual({ start: 0, end: MIN_STICKER_DURATION });
    const short = trimFromEnd(2, 2.1, 30);
    expect(short.start).toBeCloseTo(1.6);
    expect(short.end).toBeCloseTo(2.1);
  });
});

describe('clampTrim', () => {
  it('normalizes invalid both-edge input', () => {
    expect(clampTrim(0, 30, 30)).toEqual({ start: 0, end: 10 });
    expect(clampTrim(15, 30, 30)).toEqual({ start: 15, end: 25 });
    expect(clampTrim(19.9, 20, 20)).toEqual({ start: 19.5, end: 20 });
    expect(clampTrim(-3, 4, 20)).toEqual({ start: 0, end: 4 });
  });
});
