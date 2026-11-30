import clsx from 'clsx';
import { Clock3, Music2, Pause, Play, Repeat2, RotateCcw, VolumeX } from 'lucide-react';
import { formatTime } from '../lib/format';
import type { PlaybackState } from '../hooks/useStickerPlayback';
import type { Project } from '../types/project';

interface StickerStageProps {
  project: Project;
  videoUrl: string;
  player: PlaybackState;
  monitorMuted: boolean;
  onToggleMute: () => void;
  loop?: boolean;
}

export function StickerStage({
  project,
  videoUrl,
  player,
  monitorMuted,
  onToggleMute,
  loop = true,
}: StickerStageProps) {
  const hasSound = player.hasAudio && !monitorMuted;

  return (
    <div className="stage-wrap">
      <div className={clsx('stage', project.fit === 'contain' && 'is-contain')}>
        <video
          ref={player.videoRef}
          className="stage-video"
          src={videoUrl || undefined}
          poster={project.thumbnail ?? undefined}
          playsInline
          muted
          preload="auto"
          aria-label={`Vista previa de ${project.name}`}
        />
        <audio ref={player.audioRef} src={player.audioSrc ?? undefined} preload="auto" aria-hidden="true" />
        <div className="stage-top">
          <span className="glass-chip">
            <Clock3 size={13} aria-hidden="true" />
            {formatTime(player.time, 1)} / {formatTime(player.duration, 1)}
          </span>
          <span className="glass-chip">512 × 512</span>
        </div>
        <div className="stage-bottom">
          {player.hasAudio ? (
            <button
              type="button"
              className={clsx('glass-chip', !hasSound && 'is-off')}
              onClick={onToggleMute}
              aria-pressed={!monitorMuted}
              aria-label={monitorMuted ? 'Activar sonido de la vista previa' : 'Silenciar vista previa'}
            >
              {hasSound ? <Music2 size={13} /> : <VolumeX size={13} />}
              <span className={clsx('sound-bars', !player.isPlaying && 'is-paused')} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              {hasSound ? 'Con sonido' : 'Silencio'}
            </button>
          ) : (
            <span className="glass-chip is-off">
              <VolumeX size={13} aria-hidden="true" />
              Sin sonido
            </span>
          )}
          {loop ? (
            <span className="glass-chip">
              <Repeat2 size={13} aria-hidden="true" />
              Bucle
            </span>
          ) : null}
        </div>
        <button
          type="button"
          className={clsx('stage-overlay', player.isPlaying && 'is-playing')}
          onClick={player.toggle}
          aria-label={player.isPlaying ? 'Pausar vista previa' : 'Reproducir vista previa'}
        >
          <span className="play-orb" aria-hidden="true">
            {player.isPlaying ? <Pause size={28} fill="currentColor" /> : <Play size={28} fill="currentColor" />}
          </span>
        </button>
      </div>
      {player.error ? (
        <div className="notice notice-amber" role="alert">
          <VolumeX size={17} />
          <span>{player.error}</span>
        </div>
      ) : null}
    </div>
  );
}

export function Transport({ player }: { player: PlaybackState }) {
  return (
    <div className="transport" aria-label="Controles de reproducción">
      <button
        type="button"
        className="transport-btn"
        onClick={player.restart}
        aria-label="Reiniciar desde el principio"
        title="Reiniciar"
      >
        <RotateCcw size={18} />
      </button>
      <button
        type="button"
        className="transport-btn is-main"
        onClick={player.toggle}
        aria-label={player.isPlaying ? 'Pausar' : 'Reproducir'}
      >
        {player.isPlaying ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}
      </button>
      <span className="transport-time">
        {formatTime(player.time, 1)} <span>/ {formatTime(player.duration, 1)}</span>
      </span>
    </div>
  );
}
