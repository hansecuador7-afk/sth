import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Eye, Pause, Play, Share2, Volume2, VolumeX } from 'lucide-react';
import { useProject } from '../hooks/useProject';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { useStickerPlayback } from '../hooks/useStickerPlayback';
import { formatDuration, formatOffset, formatTime } from '../lib/format';
import { effectiveDuration } from '../lib/projects';
import { StickerStage, Transport } from '../components/StickerPlayer';
import type { AudioKind } from '../types/project';

const AUDIO_LABEL: Record<AudioKind, string> = {
  original: 'Audio original',
  none: 'Sin sonido',
  file: 'Audio importado',
  video: 'Audio de video',
};

export function PreviewPage() {
  const { id } = useParams<{ id: string }>();
  const { project, loading, error } = useProject(id);
  const [monitorMuted, setMonitorMuted] = useState(false);
  const videoUrl = useBlobUrl(project?.videoBlob);
  const audioUrl = useBlobUrl(project?.audioBlob);
  const player = useStickerPlayback({
    project: project ?? emptyProjectPlaceholder,
    videoUrl: videoUrl ?? '',
    audioUrl,
    monitorMuted,
  });

  if (loading) {
    return (
      <div className="boot-screen" role="status">
        <div className="boot-mark" aria-hidden="true" />
        <p>PREPARANDO VISTA PREVIA</p>
      </div>
    );
  }

  if (!project || !project.videoBlob) {
    return (
      <div className="not-found">
        <img src="./icons/icon-192.png" alt="" width={110} height={110} />
        <h1>No pudimos abrir la vista previa.</h1>
        <p>{error ?? 'El proyecto ya no está disponible en este iPhone.'}</p>
        <Link to="/projects" className="btn btn-secondary">
          Ver mis proyectos
        </Link>
      </div>
    );
  }

  const duration = effectiveDuration(project);
  const hasAudio = project.audio.kind !== 'none' && Boolean(player.hasAudio);
  const syncLabel = !hasAudio
    ? 'Sticker sin sonido'
    : monitorMuted
      ? 'Vista previa en silencio'
      : 'Audio listo para comprobar';

  return (
    <div className="preview-page">
      <div className="preview-heading">
        <span className="eyebrow">Paso 2 de 3</span>
        <h1>Así se va a ver.</h1>
        <p>
          Reproduce el bucle completo. Comprueba que el sonido entra a tiempo y que el encuadre te
          convence antes de exportar.
        </p>
      </div>

      <div className="preview-stage-card">
        <div
          className={`sync-pill${!hasAudio || monitorMuted ? ' is-off' : ''}`}
          role="status"
        >
          {hasAudio && !monitorMuted ? <Volume2 size={14} /> : <VolumeX size={14} />}
          {syncLabel}
        </div>

        <StickerStage
          project={project}
          videoUrl={videoUrl ?? ''}
          player={player}
          monitorMuted={monitorMuted}
          onToggleMute={() => setMonitorMuted((current) => !current)}
        />
        <Transport player={player} />

        <div className="preview-meta">
          <div className="meta-item">
            <span>Duración</span>
            <strong>{formatTime(duration, 1)}</strong>
          </div>
          <div className="meta-item">
            <span>Formato</span>
            <strong>512 × 512</strong>
          </div>
          <div className="meta-item">
            <span>Audio</span>
            <strong>{AUDIO_LABEL[project.audio.kind]}</strong>
          </div>
          <div className="meta-item">
            <span>Sincronía</span>
            <strong>{project.audio.kind === 'none' ? '—' : formatOffset(project.audio.offset)}</strong>
          </div>
        </div>
      </div>

      <div
        className="card card-pad"
        style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
          <div>
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: '0.9rem' }}>
              Comprobación de sonido
            </strong>
            <p className="muted" style={{ fontSize: '0.78rem', marginTop: 3 }}>
              Silencia y vuelve a reproducir para revisar el movimiento sin distracciones.
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setMonitorMuted((current) => !current)}
            aria-label={monitorMuted ? 'Activar sonido' : 'Silenciar vista previa'}
            aria-pressed={!monitorMuted}
            title={monitorMuted ? 'Activar sonido' : 'Silenciar'}
          >
            {monitorMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={player.restart}>
            {player.isPlaying ? <Pause size={15} /> : <Play size={15} />}
            Reproducir de nuevo
          </button>
          <Link to={`/editor/${project.id}`} className="btn btn-ghost btn-sm">
            <ArrowLeft size={15} />
            Ajustar sincronía
          </Link>
        </div>
        {project.audio.kind !== 'none' ? (
          <div className="notice" style={{ marginTop: 2 }}>
            <CheckCircle2 size={17} />
            <span>
              El audio se ha recortado de forma independiente. Si algo no encaja, vuelve al editor y
              usa los botones de ±20 ms para afinar.
            </span>
          </div>
        ) : (
          <div className="notice notice-amber">
            <VolumeX size={17} />
            <span>
              Este sticker se exportará sin sonido. WhatsApp lo reproducirá en silencio; para el
              video MP4 no se incluirá pista de audio.
            </span>
          </div>
        )}
      </div>

      <div className="preview-actions">
        <Link to={`/editor/${project.id}`} className="btn btn-secondary">
          <Eye size={17} />
          Volver al editor
        </Link>
        <Link to={`/export/${project.id}`} className="btn btn-primary">
          <Share2 size={17} />
          Exportar y compartir
        </Link>
      </div>

      <p className="muted" style={{ textAlign: 'center', fontSize: '0.74rem', marginTop: 14 }}>
        Bucle de {formatDuration(duration)} · El MP4 conserva el sonido; el WebP animado es la opción
        silenciosa.
      </p>
    </div>
  );
}

const emptyProjectPlaceholder = {
  id: '',
  name: '',
  createdAt: 0,
  updatedAt: 0,
  savedAt: null,
  video: {
    name: '',
    type: 'video/mp4',
    size: 0,
    duration: 1,
    width: 1,
    height: 1,
    thumbnails: [],
  },
  trim: { start: 0, end: 1 },
  fit: 'cover' as const,
  background: '#000000',
  audio: {
    kind: 'none' as const,
    asset: null,
    trim: { start: 0, end: 1 },
    volume: 1,
    muted: false,
    offset: 0,
    loop: false,
  },
  thumbnail: null,
  thumbnails: [],
};
