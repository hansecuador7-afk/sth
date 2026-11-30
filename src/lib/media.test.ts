import { describe, expect, it } from 'vitest';
import { assertAudioFile, assertVideoFile, MediaError } from './media';
import { MAX_AUDIO_BYTES, MAX_VIDEO_BYTES } from './constants';

describe('assertVideoFile', () => {
  it('accepts MP4 and MOV files', () => {
    expect(() => assertVideoFile(new File(['x'], 'clip.mp4', { type: 'video/mp4' }))).not.toThrow();
    expect(() => assertVideoFile(new File(['x'], 'clip.mov', { type: 'video/quicktime' }))).not.toThrow();
  });

  it('rejects empty files, wrong types and oversized files', () => {
    expect(() => assertVideoFile(new File([], 'vacio.mp4', { type: 'video/mp4' }))).toThrow(MediaError);
    expect(() => assertVideoFile(new File(['x'], 'notas.txt', { type: 'text/plain' }))).toThrow(
      /no parece ser un video/,
    );
    const oversized = { size: MAX_VIDEO_BYTES + 1, name: 'grande.mp4', type: 'video/mp4' } as File;
    expect(() => assertVideoFile(oversized)).toThrow(/límite es 150 MB/);
  });
});

describe('assertAudioFile', () => {
  it('accepts common audio files and rejects videos', () => {
    expect(() => assertAudioFile(new File(['x'], 'voz.mp3', { type: 'audio/mpeg' }))).not.toThrow();
    expect(() => assertAudioFile(new File(['x'], 'voz.m4a', { type: '' }))).not.toThrow();
    expect(() => assertAudioFile(new File(['x'], 'clip.mp4', { type: 'video/mp4' }))).toThrow(
      /no es un audio compatible/,
    );
  });

  it('rejects oversized audio', () => {
    const oversized = { size: MAX_AUDIO_BYTES + 1, name: 'largo.mp3', type: 'audio/mpeg' } as File;
    expect(() => assertAudioFile(oversized)).toThrow(/límite es 40 MB/);
  });
});
