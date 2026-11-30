import { describe, expect, it } from 'vitest';
import { buildAudioPlan, getAudioPosition, resamplePeaks } from './audio';
import type { AudioSettings, Project } from '../types/project';

const asset = {
  name: 'voz.mp3',
  type: 'audio/mpeg',
  size: 1024,
  duration: 8,
  peaks: [0.1, 0.6, 0.3, 0.9],
};

function makeProject(
  audio: Partial<AudioSettings> = {},
  trim = { start: 0, end: 4 },
): Project {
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
      duration: 8,
      width: 512,
      height: 512,
      thumbnails: [],
    },
    trim,
    fit: 'cover',
    background: '#000000',
    audio: {
      kind: 'original',
      asset: null,
      trim: { start: 0, end: 4 },
      volume: 0.9,
      muted: false,
      offset: 0,
      loop: false,
      ...audio,
    },
    thumbnail: null,
    thumbnails: [],
  };
}

describe('buildAudioPlan', () => {
  it('uses the original track across the whole sticker', () => {
    const plan = buildAudioPlan(makeProject());
    expect(plan).toMatchObject({
      kind: 'original',
      delay: 0,
      skip: 0,
      sourceStart: 0,
      sourceLength: 4,
      playLength: 4,
      volume: 0.9,
    });
  });

  it('adds a positive offset as silence at the start', () => {
    const plan = buildAudioPlan(makeProject({ offset: 1 }));
    expect(plan).toMatchObject({ delay: 1, skip: 0, playLength: 3 });
  });

  it('skips a negative offset from the source', () => {
    const plan = buildAudioPlan(makeProject({ offset: -1 }));
    expect(plan).toMatchObject({
      delay: 0,
      skip: 1,
      sourceStart: 1,
      sourceLength: 3,
      playLength: 3,
    });
  });

  it('returns null when the offset starts after the sticker', () => {
    expect(buildAudioPlan(makeProject({ offset: 4 }))).toBeNull();
  });

  it('honours mute and zero volume', () => {
    expect(buildAudioPlan(makeProject({ muted: true }))).toBeNull();
    expect(buildAudioPlan(makeProject({ volume: 0 }))).toBeNull();
    expect(buildAudioPlan(makeProject({ kind: 'none' }))).toBeNull();
  });

  it('uses an imported track with its own trim', () => {
    const plan = buildAudioPlan(
      makeProject({
        kind: 'file',
        asset,
        trim: { start: 2, end: 6 },
        loop: false,
      }),
    );
    expect(plan).toMatchObject({
      kind: 'file',
      sourceStart: 2,
      sourceLength: 4,
      playLength: 4,
    });
  });

  it('loops a short imported clip to cover the sticker', () => {
    const plan = buildAudioPlan(
      makeProject({
        kind: 'file',
        asset,
        trim: { start: 0, end: 1 },
        loop: true,
      }),
    );
    expect(plan).toMatchObject({ sourceLength: 1, playLength: 4, loop: true });
  });

  it('requires an asset for imported audio', () => {
    expect(buildAudioPlan(makeProject({ kind: 'file', asset: null }))).toBeNull();
  });

  it('rejects a trim without duration', () => {
    expect(buildAudioPlan(makeProject({}, { start: 3, end: 3 }))).toBeNull();
  });
});

describe('getAudioPosition', () => {
  it('maps sticker time to source time and stops at the edge', () => {
    const plan = {
      kind: 'file' as const,
      volume: 1,
      muted: false,
      duration: 4,
      delay: 0,
      skip: 0,
      sourceStart: 2,
      sourceLength: 4,
      playLength: 4,
      loop: false,
    };
    expect(getAudioPosition(plan, 0)).toBe(2);
    expect(getAudioPosition(plan, 3)).toBe(5);
    expect(getAudioPosition(plan, 4.2)).toBeNull();
  });

  it('wraps around when looping', () => {
    const plan = {
      kind: 'file' as const,
      volume: 1,
      muted: false,
      duration: 4,
      delay: 0,
      skip: 0,
      sourceStart: 0,
      sourceLength: 1,
      playLength: 4,
      loop: true,
    };
    expect(getAudioPosition(plan, 0.5)).toBeCloseTo(0.5);
    expect(getAudioPosition(plan, 2.25)).toBeCloseTo(0.25);
    expect(getAudioPosition(plan, 4.2)).toBeNull();
  });

  it('returns null before a positive delay', () => {
    const plan = {
      kind: 'file' as const,
      volume: 1,
      muted: false,
      duration: 4,
      delay: 1,
      skip: 0,
      sourceStart: 0,
      sourceLength: 2,
      playLength: 2,
      loop: false,
    };
    expect(getAudioPosition(plan, 0.5)).toBeNull();
    expect(getAudioPosition(plan, 1.1)).toBeCloseTo(0.1);
  });
});

describe('resamplePeaks', () => {
  it('reduces a waveform to the requested number of bars', () => {
    const result = resamplePeaks([0.1, 0.6, 0.3, 0.9], 2);
    expect(result).toHaveLength(2);
    expect(result[0]).toBeCloseTo(0.6);
    expect(result[1]).toBeCloseTo(0.9);
  });

  it('handles missing data', () => {
    expect(resamplePeaks(null, 10)).toEqual([]);
    expect(resamplePeaks([], 10)).toEqual([]);
    expect(resamplePeaks([0.4], 0)).toEqual([]);
  });
});
