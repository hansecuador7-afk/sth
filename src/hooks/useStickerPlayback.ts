import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildAudioPlan, getAudioPosition } from '../lib/audio';
import { clamp } from '../lib/format';
import { effectiveDuration } from '../lib/projects';
import type { Project } from '../types/project';

interface PlaybackOptions {
  project: Project;
  videoUrl: string;
  audioUrl: string | null;
  monitorMuted?: boolean;
  loop?: boolean;
}

export interface PlaybackState {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  audioSrc: string | null;
  isPlaying: boolean;
  time: number;
  duration: number;
  hasAudio: boolean;
  error: string | null;
  toggle: () => void;
  play: () => void;
  pause: () => void;
  restart: () => void;
  seek: (relativeSeconds: number) => void;
  seekBy: (deltaSeconds: number) => void;
}

type AudioContextConstructor = typeof AudioContext;

function absoluteAudioTime(
  plan: NonNullable<ReturnType<typeof buildAudioPlan>>,
  relative: number,
  trimStart: number,
): number | null {
  const position = getAudioPosition(plan, relative);
  if (position === null) return null;
  return plan.kind === 'original' ? trimStart + position : position;
}

export function useStickerPlayback({
  project,
  videoUrl,
  audioUrl,
  monitorMuted = false,
  loop = true,
}: PlaybackOptions): PlaybackState {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const duration = effectiveDuration(project);
  const plan = useMemo(() => buildAudioPlan(project), [project]);
  const audioSrc = useMemo(() => {
    const settings = project.audio;
    if (settings.kind === 'none' || settings.muted) return null;
    if (settings.kind === 'original') return videoUrl || null;
    return audioUrl || null;
  }, [project.audio, videoUrl, audioUrl]);

  const framesRef = useRef(0);
  const playingRef = useRef(false);
  const timeRef = useRef(0);
  const lastUiRef = useRef(0);
  const planRef = useRef(plan);
  const durationRef = useRef(duration);
  const trimStartRef = useRef(project.trim.start);
  const trimEndRef = useRef(project.trim.end);
  const loopRef = useRef(loop);
  const mutedRef = useRef(monitorMuted);
  const contextRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const graphReadyRef = useRef(false);

  planRef.current = plan;
  durationRef.current = duration;
  trimStartRef.current = project.trim.start;
  trimEndRef.current = project.trim.end;
  loopRef.current = loop;
  mutedRef.current = monitorMuted;

  const updateGain = useCallback((relative: number) => {
    const gain = gainRef.current;
    if (!gain) return;
    const currentPlan = planRef.current;
    const audible = Boolean(currentPlan) && !mutedRef.current && relative >= (currentPlan?.delay ?? 0) - 0.015;
    const target = audible && currentPlan ? currentPlan.volume : 0;
    const context = contextRef.current;
    if (context) {
      gain.gain.setTargetAtTime(target, context.currentTime, 0.012);
    } else {
      gain.gain.value = target;
    }
  }, []);

  const ensureGraph = useCallback(async () => {
    const audio = audioRef.current;
    const AudioContextClass =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
    if (!audio || !AudioContextClass) {
      graphReadyRef.current = false;
      return;
    }
    try {
      if (!contextRef.current) {
        contextRef.current = new AudioContextClass();
      }
      const context = contextRef.current;
      if (context.state === 'suspended') {
        await context.resume();
      }
      if (!sourceRef.current) {
        const source = context.createMediaElementSource(audio);
        const gain = context.createGain();
        gain.gain.value = 0;
        source.connect(gain);
        gain.connect(context.destination);
        sourceRef.current = source;
        gainRef.current = gain;
      }
      graphReadyRef.current = true;
      audio.volume = 1;
      audio.muted = false;
    } catch {
      graphReadyRef.current = false;
    }
  }, []);

  const syncAudioAt = useCallback(
    (relative: number, force: boolean) => {
      const audio = audioRef.current;
      const currentPlan = planRef.current;
      if (!audio || !currentPlan) return;
      const desired = absoluteAudioTime(currentPlan, relative, trimStartRef.current);
      if (desired === null) {
        updateGain(relative);
        return;
      }
      try {
        if (force || Math.abs(audio.currentTime - desired) > 0.22) {
          audio.currentTime = desired;
        }
      } catch {
        // El audio todavía no tiene metadatos; se corrige en el siguiente frame.
      }
      updateGain(relative);
      if (playingRef.current && audio.paused) {
        void audio.play().catch(() => undefined);
      }
    },
    [updateGain],
  );

  const stopFrames = useCallback(() => {
    if (framesRef.current) {
      cancelAnimationFrame(framesRef.current);
      framesRef.current = 0;
    }
  }, []);

  const tick = useCallback(
    (now: number) => {
      const video = videoRef.current;
      if (!video || !playingRef.current) return;
      const relative = clamp(video.currentTime - trimStartRef.current, 0, durationRef.current);
      timeRef.current = relative;

      if (planRef.current) {
        syncAudioAt(relative, false);
      }

      if (now - lastUiRef.current > 48) {
        setTime(relative);
        lastUiRef.current = now;
      }

      if (relative >= durationRef.current - 0.035) {
        const audio = audioRef.current;
        if (loopRef.current) {
          try {
            video.currentTime = trimStartRef.current;
          } catch {
            // Ignorar mientras el video carga.
          }
          timeRef.current = 0;
          if (audio && planRef.current) syncAudioAt(0, true);
          setTime(0);
          framesRef.current = requestAnimationFrame(tick);
          return;
        }
        playingRef.current = false;
        video.pause();
        audio?.pause();
        updateGain(0);
        setIsPlaying(false);
        setTime(durationRef.current);
        return;
      }
      framesRef.current = requestAnimationFrame(tick);
    },
    [syncAudioAt, updateGain],
  );

  const startFrames = useCallback(() => {
    stopFrames();
    lastUiRef.current = 0;
    framesRef.current = requestAnimationFrame(tick);
  }, [stopFrames, tick]);

  const seekTo = useCallback(
    (relativeSeconds: number, resumeAudio = true) => {
      const target = clamp(relativeSeconds, 0, durationRef.current);
      timeRef.current = target;
      setTime(target);
      const video = videoRef.current;
      if (video) {
        try {
          video.currentTime = trimStartRef.current + target;
        } catch {
          // Ignorar hasta que el video esté listo.
        }
      }
      if (resumeAudio) syncAudioAt(target, true);
    },
    [syncAudioAt],
  );

  const play = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setError(null);
    if (timeRef.current >= durationRef.current - 0.04) {
      seekTo(0, false);
    }
    const audio = audioRef.current;
    video.muted = true;
    playingRef.current = true;
    setIsPlaying(true);
    void ensureGraph().then(() => {
      if (!playingRef.current) return;
      syncAudioAt(timeRef.current, true);
      const activeAudio = audioRef.current;
      if (activeAudio && planRef.current) {
        void activeAudio.play().catch(() => undefined);
      }
    });
    if (audio && planRef.current) {
      void audio.play().catch(() => undefined);
    }
    const playPromise = video.play();
    if (playPromise) {
      void playPromise.catch(() => {
        playingRef.current = false;
        setIsPlaying(false);
        setError('Toca el botón de reproducir para activar el video. Safari necesita un toque.');
      });
    }
    startFrames();
  }, [ensureGraph, seekTo, startFrames, syncAudioAt]);

  const pause = useCallback(() => {
    playingRef.current = false;
    stopFrames();
    videoRef.current?.pause();
    audioRef.current?.pause();
    updateGain(0);
    const video = videoRef.current;
    if (video) {
      const relative = clamp(video.currentTime - trimStartRef.current, 0, durationRef.current);
      timeRef.current = relative;
      setTime(relative);
    }
    setIsPlaying(false);
  }, [stopFrames, updateGain]);

  const toggle = useCallback(() => {
    if (playingRef.current) pause();
    else play();
  }, [pause, play]);

  const restart = useCallback(() => {
    const wasPlaying = playingRef.current;
    seekTo(0, true);
    if (wasPlaying) {
      startFrames();
    } else {
      play();
    }
  }, [play, seekTo, startFrames]);

  const seek = useCallback(
    (relativeSeconds: number) => {
      seekTo(relativeSeconds);
      if (playingRef.current) startFrames();
    },
    [seekTo, startFrames],
  );

  const seekBy = useCallback(
    (deltaSeconds: number) => {
      seek(timeRef.current + deltaSeconds);
    },
    [seek],
  );

  useEffect(() => {
    if (mutedRef.current === monitorMuted) {
      // El valor ya se refleja en el ref; actualiza la ganancia sin reiniciar.
    }
    updateGain(timeRef.current);
  }, [monitorMuted, plan, updateGain]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onLoaded = () => {
      try {
        video.currentTime = trimStartRef.current;
      } catch {
        // Ignorar mientras el video carga.
      }
      if (!playingRef.current) {
        timeRef.current = 0;
        setTime(0);
      }
    };
    video.addEventListener('loadedmetadata', onLoaded);
    return () => video.removeEventListener('loadedmetadata', onLoaded);
  }, [videoUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onLoaded = () => {
      if (playingRef.current) syncAudioAt(timeRef.current, true);
    };
    audio.addEventListener('loadedmetadata', onLoaded);
    return () => audio.removeEventListener('loadedmetadata', onLoaded);
  }, [audioSrc, syncAudioAt]);

  useEffect(() => {
    if (!playingRef.current) {
      timeRef.current = 0;
      setTime(0);
      const video = videoRef.current;
      if (video) {
        try {
          video.currentTime = project.trim.start;
        } catch {
          // Ignorar.
        }
      }
    }
  }, [project.trim.start, project.trim.end, project.audio.kind, project.audio.asset?.name, project.audio.trim.start, project.audio.trim.end]);

  useEffect(() => {
    if (!playingRef.current) {
      const video = videoRef.current;
      if (!video) return;
      const current = clamp(video.currentTime - trimStartRef.current, 0, durationRef.current);
      if (current > durationRef.current) {
        seekTo(0);
      }
    }
  }, [duration, seekTo]);

  useEffect(() => {
    return () => {
      playingRef.current = false;
      if (framesRef.current) cancelAnimationFrame(framesRef.current);
      videoRef.current?.pause();
      audioRef.current?.pause();
      const context = contextRef.current;
      contextRef.current = null;
      if (context) void context.close().catch(() => undefined);
    };
  }, []);

  return {
    videoRef,
    audioRef,
    audioSrc,
    isPlaying,
    time,
    duration,
    hasAudio: Boolean(plan),
    error,
    toggle,
    play,
    pause,
    restart,
    seek,
    seekBy,
  };
}
