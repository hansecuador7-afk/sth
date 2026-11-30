import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import {
  AlertTriangle,
  ArrowLeft,
  AudioLines,
  Check,
  Eye,
  FileAudio,
  Film,
  Music2,
  Save,
  Scissors,
  SlidersHorizontal,
  Upload,
  VolumeX,
  Waves,
} from 'lucide-react';
import { BACKGROUND_OPTIONS, MIN_STICKER_DURATION } from '../lib/constants';
import { saveAudioBlob, saveProject } from '../lib/db';
import {
  clamp,
  formatDuration,
  formatOffset,
  formatTime,
} from '../lib/format';
import {
  effectiveDuration,
  trimFromEnd,
  trimFromStart,
  withUpdated,
} from '../lib/projects';
import { probeAudioFile, probeVideoAsAudio } from '../lib/media';
import { resamplePeaks } from '../lib/audio';
import { useProject } from '../hooks/useProject';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { useStickerPlayback } from '../hooks/useStickerPlayback';
import { useToast } from '../state/ToastContext';
import { StickerStage, Transport } from '../components/StickerPlayer';
import { Timeline } from '../components/Timeline';
import { Brand } from '../components/AppChrome';
import type {
  AudioKind,
  AudioSettings,
  Project,
  SaveState,
  TrimRange,
} from '../types/project';

type EditorTab = 'clip' | 'audio' | 'style';

const SAVE_LABEL: Record<SaveState, string> = {
  saved: 'Guardado en este iPhone',
  dirty: 'Cambios sin guardar',
  saving: 'Guardando…',
  error: 'No se pudo guardar',
};

const AUDIO_LABEL: Record<AudioKind, string> = {
  original: 'Audio original',
  none: 'Sin sonido',
  file: 'Audio importado',
  video: 'Audio de video',
};

function rangeStyle(fill: number): CSSProperties {
  return { '--range-fill': `${clamp(fill, 0, 100)}%` } as CSSProperties;
}

export function EditorPage() {
  const { id } = useParams<{ id: string }>();
  const { project, loading, error } = useProject(id);

  if (loading) {
    return (
      <div className="boot-screen" role="status">
        <div className="boot-mark" aria-hidden="true" />
        <p>ABRIENDO ESTUDIO</p>
      </div>
    );
  }

  if (!project || !project.videoBlob) {
    return (
      <div className="not-found">
        <img src="./icons/icon-192.png" alt="" width={110} height={110} />
        <span className="eyebrow">Proyecto no disponible</span>
        <h1>No encontramos este video.</h1>
        <p>
          {error ??
            'Puede que el proyecto se haya borrado o que iOS haya liberado el espacio. Los stickers ya descargados siguen a salvo.'}
        </p>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Link to="/projects" className="btn btn-secondary">
            Ver mis proyectos
          </Link>
          <Link to="/import" className="btn btn-primary">
            Importar otro video
          </Link>
        </div>
      </div>
    );
  }

  return <EditorWorkspace key={project.id} initialProject={project} />;
}

function EditorWorkspace({ initialProject }: { initialProject: Project }) {
  const [project, setProject] = useState(initialProject);
  const [tab, setTab] = useState<EditorTab>('clip');
  const [monitorMuted, setMonitorMuted] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>(initialProject.savedAt ? 'saved' : 'dirty');
  const [audioBusy, setAudioBusy] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const navigate = useNavigate();
  const toast = useToast();

  const projectRef = useRef(project);
  projectRef.current = project;
  const versionRef = useRef(0);
  const savedVersionRef = useRef(initialProject.savedAt ? 0 : -1);
  const audioSavedRef = useRef<Blob | null>(initialProject.audioBlob ?? null);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const saveTimerRef = useRef<number | null>(null);
  const skipAutoRef = useRef(true);

  const audioInputRef = useRef<HTMLInputElement>(null);
  const videoAudioInputRef = useRef<HTMLInputElement>(null);

  const videoUrl = useBlobUrl(project.videoBlob);
  const audioUrl = useBlobUrl(project.audioBlob);
  const player = useStickerPlayback({
    project,
    videoUrl: videoUrl ?? '',
    audioUrl,
    monitorMuted,
  });

  const duration = effectiveDuration(project);
  const sourceDuration = project.video.duration;

  const updateProject = useCallback((updater: (current: Project) => Project) => {
    const next = withUpdated(updater(projectRef.current));
    projectRef.current = next;
    versionRef.current += 1;
    setProject(next);
  }, []);

  const runSave = useCallback(
    (showToast: boolean) => {
      const versionAtStart = versionRef.current;
      setSaveState('saving');
      const job = saveChainRef.current.then(async () => {
        try {
          const snapshot = { ...projectRef.current, savedAt: Date.now() };
          await saveProject(snapshot);
          if (snapshot.audioBlob !== audioSavedRef.current) {
            await saveAudioBlob(snapshot.id, snapshot.audioBlob ?? null);
            audioSavedRef.current = snapshot.audioBlob ?? null;
          }
          savedVersionRef.current = Math.max(savedVersionRef.current, versionAtStart);
          if (versionRef.current === versionAtStart) {
            setSaveState('saved');
          } else {
            setSaveState('dirty');
          }
          if (showToast) {
            toast.push('Proyecto guardado en este iPhone.');
          }
        } catch {
          setSaveState('error');
          toast.push(
            'No se pudo guardar. Comprueba el espacio libre o vuelve a intentarlo.',
            'error',
          );
        }
      });
      saveChainRef.current = job;
      return job;
    },
    [toast],
  );

  const flushSave = useCallback(
    async (showToast: boolean) => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      await runSave(showToast);
    },
    [runSave],
  );

  useEffect(() => {
    if (skipAutoRef.current) {
      skipAutoRef.current = false;
      return;
    }
    setSaveState('dirty');
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void runSave(false);
    }, 900);
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [project, runSave]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      if (versionRef.current <= savedVersionRef.current) return;
      const snapshot = projectRef.current;
      const audioWasSaved = audioSavedRef.current;
      void saveChainRef.current
        .then(async () => {
          await saveProject({ ...snapshot, savedAt: Date.now() });
          if (snapshot.audioBlob !== audioWasSaved) {
            await saveAudioBlob(snapshot.id, snapshot.audioBlob ?? null);
          }
        })
        .catch(() => undefined);
    };
  }, []);

  const goTo = async (path: string) => {
    player.pause();
    await flushSave(false);
    navigate(path);
  };

  const applyTrim = (trim: TrimRange) => {
    player.pause();
    updateProject((current) => ({ ...current, trim }));
  };

  const changeTrimEdge = (edge: 'start' | 'end', seconds: number) => {
    const current = projectRef.current;
    const trim =
      edge === 'start'
        ? trimFromStart(seconds, current.trim.end, current.video.duration)
        : trimFromEnd(current.trim.start, seconds, current.video.duration);
    applyTrim(trim);
  };

  const setAudioKind = (kind: AudioKind) => {
    setAudioError(null);
    if (kind === 'none') {
      updateProject((current) => ({
        ...current,
        audioBlob: undefined,
        audio: {
          ...current.audio,
          kind: 'none',
          asset: null,
          muted: false,
          offset: 0,
          trim: { start: 0, end: effectiveDuration(current) },
        },
      }));
      return;
    }
    if (kind === 'original') {
      updateProject((current) => ({
        ...current,
        audioBlob: undefined,
        audio: {
          ...current.audio,
          kind: 'original',
          asset: null,
          muted: false,
          offset: 0,
          trim: { start: 0, end: effectiveDuration(current) },
          loop: false,
        },
      }));
      return;
    }
    if (kind === 'file') {
      audioInputRef.current?.click();
    } else {
      videoAudioInputRef.current?.click();
    }
  };

  const handleAudioFile = async (file: File, kind: 'file' | 'video') => {
    if (audioBusy) return;
    setAudioBusy(true);
    setAudioError(null);
    try {
      const asset = kind === 'file' ? await probeAudioFile(file) : await probeVideoAsAudio(file);
      const stickerDuration = effectiveDuration(projectRef.current);
      const end = Math.min(asset.duration, Math.max(stickerDuration, 0.2));
      updateProject((current) => ({
        ...current,
        audioBlob: file,
        audio: {
          ...current.audio,
          kind,
          asset,
          trim: { start: 0, end },
          muted: false,
          offset: 0,
          loop: false,
        },
      }));
      toast.push(kind === 'file' ? 'Audio importado. Ajusta el volumen y la sincronización.' : 'Audio del video listo para usar.');
    } catch (cause) {
      setAudioError(
        cause instanceof Error ? cause.message : 'No se pudo leer el audio. Prueba con otro archivo.',
      );
    } finally {
      setAudioBusy(false);
    }
  };

  const patchAudio = (updater: (audio: AudioSettings) => AudioSettings) => {
    updateProject((current) => ({ ...current, audio: updater(current.audio) }));
  };

  const setOffset = (value: number) => {
    patchAudio((audio) => ({ ...audio, offset: clamp(value, -2, 2) }));
  };

  const changeAudioTrim = (edge: 'start' | 'end', value: number) => {
    const current = projectRef.current;
    const asset = current.audio.asset;
    if (!asset) return;
    const gap = Math.min(0.2, asset.duration);
    let { start, end } = current.audio.trim;
    if (edge === 'start') {
      start = clamp(value, 0, Math.max(0, end - gap));
    } else {
      end = clamp(value, Math.min(asset.duration, start + gap), asset.duration);
    }
    patchAudio((audio) => ({ ...audio, trim: { start, end } }));
  };

  const activeAsset = project.audio.asset;
  const hasAudioSource =
    project.audio.kind === 'original' ||
    ((project.audio.kind === 'file' || project.audio.kind === 'video') &&
      Boolean(project.audio.asset) &&
      Boolean(project.audioBlob));

  const peaks = activeAsset?.peaks ? resamplePeaks(activeAsset.peaks, 96) : [];
  const audioTrim = project.audio.trim;
  const audioDuration = activeAsset?.duration ?? 0;
  const audioSelectionLeft = audioDuration > 0 ? (audioTrim.start / audioDuration) * 100 : 0;
  const audioSelectionWidth =
    audioDuration > 0 ? ((audioTrim.end - audioTrim.start) / audioDuration) * 100 : 0;

  return (
    <div className="studio">
      <header className="studio-header">
        <div className="container studio-header-inner">
          <button
            type="button"
            className="icon-btn"
            onClick={() => void goTo('/projects')}
            aria-label="Volver a mis proyectos"
          >
            <ArrowLeft size={19} />
          </button>
          <div className="studio-title-group">
            <strong>{project.name}</strong>
            <span className={`save-state is-${saveState}`}>{SAVE_LABEL[saveState]}</span>
          </div>
          <div className="studio-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => void goTo(`/preview/${project.id}`)}
              aria-label="Abrir vista previa"
              title="Vista previa"
            >
              <Eye size={18} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => void flushSave(true)}
              aria-label="Guardar proyecto"
              title="Guardar"
              disabled={saveState === 'saving'}
            >
              {saveState === 'saving' ? <span className="spinner" /> : <Save size={18} />}
            </button>
          </div>
        </div>
      </header>

      <main className="studio-main">
        <div className="editor-grid">
          <div className="editor-left">
            <div className="card editor-stage-card">
              <StickerStage
                project={project}
                videoUrl={videoUrl ?? ''}
                player={player}
                monitorMuted={monitorMuted}
                onToggleMute={() => setMonitorMuted((current) => !current)}
              />
              <Transport player={player} />
              <div className="editor-info-row">
                <span className="chip">512 × 512</span>
                <span className="chip">{formatDuration(duration)}</span>
                <span className={clsx('chip', project.audio.kind === 'none' && 'chip-neutral')}>
                  {project.audio.kind === 'none' ? <VolumeX size={13} /> : <Music2 size={13} />}
                  {AUDIO_LABEL[project.audio.kind]}
                </span>
              </div>
            </div>

            <div style={{ marginTop: 14 }}>
              <Timeline
                project={project}
                time={player.time}
                onSeek={player.seek}
                onTrimChange={applyTrim}
                onInteractStart={player.pause}
              />
            </div>
          </div>

          <div className="editor-panel">
            <div className="segmented editor-tabs" role="tablist" aria-label="Ajustes del sticker">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'clip'}
                className={clsx('segmented-item', tab === 'clip' && 'active')}
                onClick={() => setTab('clip')}
              >
                <Scissors size={17} />
                Clip
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'audio'}
                className={clsx('segmented-item', tab === 'audio' && 'active')}
                onClick={() => setTab('audio')}
              >
                <AudioLines size={17} />
                Audio
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'style'}
                className={clsx('segmented-item', tab === 'style' && 'active')}
                onClick={() => setTab('style')}
              >
                <SlidersHorizontal size={17} />
                Estilo
              </button>
            </div>

            {tab === 'clip' ? (
              <>
                <section className="editor-section" aria-labelledby="trim-title">
                  <div className="editor-section-head">
                    <span className="editor-section-title" id="trim-title">
                      <Scissors size={16} />
                      Recorte del video
                    </span>
                    <span className="editor-section-sub">{formatTime(duration, 1)}</span>
                  </div>
                  <div className="trim-summary">
                    <strong>
                      {formatTime(project.trim.start, 2)} → {formatTime(project.trim.end, 2)}
                    </strong>
                    <span>Máximo 10 s</span>
                  </div>

                  <div className="field" style={{ marginTop: 16 }}>
                    <label className="field-label" htmlFor="trim-start">
                      <span>Inicio</span>
                      <span className="field-value">{formatTime(project.trim.start, 2)}</span>
                    </label>
                    <input
                      id="trim-start"
                      className="range"
                      type="range"
                      min={0}
                      max={Math.max(0, sourceDuration - MIN_STICKER_DURATION)}
                      step={0.05}
                      value={project.trim.start}
                      style={rangeStyle(sourceDuration > 0 ? (project.trim.start / sourceDuration) * 100 : 0)}
                      onChange={(event) => changeTrimEdge('start', Number(event.target.value))}
                      aria-valuetext={formatTime(project.trim.start, 2)}
                    />
                    <div className="range-labels">
                      <span>0:00</span>
                      <span>{formatTime(sourceDuration, 0)}</span>
                    </div>
                  </div>

                  <div className="field" style={{ marginTop: 14 }}>
                    <label className="field-label" htmlFor="trim-end">
                      <span>Final</span>
                      <span className="field-value">{formatTime(project.trim.end, 2)}</span>
                    </label>
                    <input
                      id="trim-end"
                      className="range"
                      type="range"
                      min={Math.min(sourceDuration, project.trim.start + MIN_STICKER_DURATION)}
                      max={sourceDuration}
                      step={0.05}
                      value={project.trim.end}
                      style={rangeStyle(sourceDuration > 0 ? (project.trim.end / sourceDuration) * 100 : 0)}
                      onChange={(event) => changeTrimEdge('end', Number(event.target.value))}
                      aria-valuetext={formatTime(project.trim.end, 2)}
                    />
                    <div className="range-labels">
                      <span>{formatTime(project.trim.start, 1)}</span>
                      <span>{formatTime(sourceDuration, 0)}</span>
                    </div>
                  </div>

                  <div className="notice" style={{ marginTop: 16 }}>
                    <Scissors size={17} />
                    <span>
                      Arrastra los tiradores de la línea de tiempo para ajustar con el dedo. El
                      fondo y el movimiento originales se conservan.
                    </span>
                  </div>
                </section>

                <section className="editor-section">
                  <div className="editor-section-head">
                    <span className="editor-section-title">
                      <Film size={16} />
                      Clip de origen
                    </span>
                    <span className="chip">{project.video.width} × {project.video.height}</span>
                  </div>
                  <div className="audio-file-row">
                    <span className="audio-file-icon">
                      <Film size={18} />
                    </span>
                    <div className="audio-file-meta">
                      <strong>{project.video.name}</strong>
                      <span>
                        {formatDuration(project.video.duration)} · {formatBytesLabel(project.video.size)}
                      </span>
                    </div>
                  </div>
                </section>
              </>
            ) : null}

            {tab === 'audio' ? (
              <>
                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void handleAudioFile(file, 'file');
                    event.target.value = '';
                  }}
                />
                <input
                  ref={videoAudioInputRef}
                  type="file"
                  accept="video/*,.mp4,.mov,.m4v,.webm"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void handleAudioFile(file, 'video');
                    event.target.value = '';
                  }}
                />

                <section className="editor-section" aria-labelledby="audio-source-title">
                  <div className="editor-section-head">
                    <span className="editor-section-title" id="audio-source-title">
                      <AudioLines size={16} />
                      Fuente de audio
                    </span>
                    {audioBusy ? <span className="spinner" aria-label="Leyendo audio" /> : null}
                  </div>

                  <div className="audio-source-grid">
                    <button
                      type="button"
                      className={clsx('audio-source', project.audio.kind === 'original' && 'active')}
                      onClick={() => setAudioKind('original')}
                      disabled={audioBusy}
                    >
                      <Music2 size={17} />
                      <strong>Original</strong>
                      <span>El sonido del video</span>
                    </button>
                    <button
                      type="button"
                      className={clsx('audio-source', project.audio.kind === 'video' && 'active')}
                      onClick={() => setAudioKind('video')}
                      disabled={audioBusy}
                    >
                      <Film size={17} />
                      <strong>Otro video</strong>
                      <span>Toma su pista de audio</span>
                    </button>
                    <button
                      type="button"
                      className={clsx('audio-source', project.audio.kind === 'file' && 'active')}
                      onClick={() => setAudioKind('file')}
                      disabled={audioBusy}
                    >
                      <FileAudio size={17} />
                      <strong>Archivo</strong>
                      <span>MP3, M4A, WAV…</span>
                    </button>
                    <button
                      type="button"
                      className={clsx('audio-source', project.audio.kind === 'none' && 'active')}
                      onClick={() => setAudioKind('none')}
                      disabled={audioBusy}
                    >
                      <VolumeX size={17} />
                      <strong>Sin sonido</strong>
                      <span>Sticker en silencio</span>
                    </button>
                  </div>

                  {project.audio.kind === 'original' ? (
                    <div className="audio-file-row" style={{ marginTop: 12 }}>
                      <span className="audio-file-icon">
                        <Music2 size={18} />
                      </span>
                      <div className="audio-file-meta">
                        <strong>{project.video.name}</strong>
                        <span>Pista original · {formatDuration(project.video.duration)}</span>
                      </div>
                    </div>
                  ) : null}

                  {activeAsset && (project.audio.kind === 'file' || project.audio.kind === 'video') ? (
                    <div className="audio-file-row" style={{ marginTop: 12 }}>
                      <span className="audio-file-icon">
                        <FileAudio size={18} />
                      </span>
                      <div className="audio-file-meta">
                        <strong>{activeAsset.name}</strong>
                        <span>
                          {formatDuration(activeAsset.duration)} · {formatBytesLabel(activeAsset.size)}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() =>
                          project.audio.kind === 'file'
                            ? audioInputRef.current?.click()
                            : videoAudioInputRef.current?.click()
                        }
                        aria-label="Cambiar archivo de audio"
                        title="Cambiar audio"
                      >
                        <Upload size={16} />
                      </button>
                    </div>
                  ) : null}

                  {project.audio.kind === 'none' ? (
                    <div className="notice" style={{ marginTop: 12 }}>
                      <VolumeX size={17} />
                      <span>
                        Tu sticker se exportará sin pista de audio. En WhatsApp se reproducirá en
                        silencio.
                      </span>
                    </div>
                  ) : null}

                  {(project.audio.kind === 'file' || project.audio.kind === 'video') && !hasAudioSource ? (
                    <div className="notice notice-amber" style={{ marginTop: 12 }}>
                      <AlertTriangle size={17} />
                      <span>Elige un archivo de audio para completar esta fuente.</span>
                    </div>
                  ) : null}

                  {audioError ? (
                    <div className="notice notice-red" role="alert" style={{ marginTop: 12 }}>
                      <AlertTriangle size={17} />
                      <span>{audioError}</span>
                    </div>
                  ) : null}
                </section>

                {project.audio.kind !== 'none' ? (
                  <>
                    <section className="editor-section" aria-labelledby="audio-level-title">
                      <div className="editor-section-head">
                        <span className="editor-section-title" id="audio-level-title">
                          <Waves size={16} />
                          Nivel y sincronización
                        </span>
                        <button
                          type="button"
                          className={clsx('switch', project.audio.muted && 'is-muted')}
                          aria-checked={project.audio.muted}
                          role="switch"
                          onClick={() => patchAudio((audio) => ({ ...audio, muted: !audio.muted }))}
                          style={{ minHeight: 0 }}
                        >
                          <span className="switch-label">
                            <strong>Silenciar</strong>
                          </span>
                          <span className="switch-track" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="volume-row">
                        <span className="field-label" style={{ minWidth: 64 }}>
                          Volumen
                        </span>
                        <input
                          className="range"
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={Math.round(project.audio.volume * 100)}
                          style={rangeStyle(project.audio.volume * 100)}
                          onChange={(event) =>
                            patchAudio((audio) => ({
                              ...audio,
                              volume: Number(event.target.value) / 100,
                            }))
                          }
                          aria-label="Volumen del audio"
                        />
                        <span className="volume-value">{Math.round(project.audio.volume * 100)}%</span>
                      </div>

                      <div className="field" style={{ marginTop: 16 }}>
                        <div className="field-label">
                          <span>Ajuste de sincronía</span>
                          <span className="field-value">{formatOffset(project.audio.offset)}</span>
                        </div>
                        <div className="sync-controls">
                          <button
                            type="button"
                            className="sync-nudge"
                            onClick={() => setOffset(project.audio.offset - 0.1)}
                            aria-label="Adelantar el audio 100 milisegundos"
                          >
                            −100
                          </button>
                          <button
                            type="button"
                            className="sync-nudge"
                            onClick={() => setOffset(project.audio.offset - 0.02)}
                            aria-label="Adelantar el audio 20 milisegundos"
                          >
                            −20
                          </button>
                          <span className="sync-value">{formatOffset(project.audio.offset)}</span>
                          <button
                            type="button"
                            className="sync-nudge"
                            onClick={() => setOffset(project.audio.offset + 0.02)}
                            aria-label="Retrasar el audio 20 milisegundos"
                          >
                            +20
                          </button>
                          <button
                            type="button"
                            className="sync-nudge"
                            onClick={() => setOffset(project.audio.offset + 0.1)}
                            aria-label="Retrasar el audio 100 milisegundos"
                          >
                            +100
                          </button>
                        </div>
                        <input
                          className="range"
                          type="range"
                          min={-2}
                          max={2}
                          step={0.01}
                          value={project.audio.offset}
                          style={rangeStyle(((project.audio.offset + 2) / 4) * 100)}
                          onChange={(event) => setOffset(Number(event.target.value))}
                          aria-label="Desplazamiento del audio en segundos"
                        />
                        <div className="range-labels">
                          <span>Se adelanta</span>
                          <span>Se retrasa</span>
                        </div>
                        <span className="field-hint">
                          Un valor positivo retrasa el audio; uno negativo lo adelanta. Escúchalo en
                          la vista previa antes de exportar.
                        </span>
                      </div>

                      {project.audio.kind !== 'original' ? (
                        <button
                          type="button"
                          className="switch"
                          aria-checked={project.audio.loop}
                          role="switch"
                          onClick={() => patchAudio((audio) => ({ ...audio, loop: !audio.loop }))}
                          style={{ marginTop: 10, width: '100%' }}
                        >
                          <span className="switch-label">
                            <strong>Repetir si es más corto</strong>
                            <span>El audio vuelve a empezar hasta cubrir el sticker.</span>
                          </span>
                          <span className="switch-track" aria-hidden="true" />
                        </button>
                      ) : null}
                    </section>

                    {activeAsset && (project.audio.kind === 'file' || project.audio.kind === 'video') ? (
                      <section className="editor-section" aria-labelledby="audio-trim-title">
                        <div className="editor-section-head">
                          <span className="editor-section-title" id="audio-trim-title">
                            <Scissors size={16} />
                            Recorte del audio
                          </span>
                          <span className="editor-section-sub">
                            {formatTime(audioTrim.start, 1)} – {formatTime(audioTrim.end, 1)}
                          </span>
                        </div>
                        <div className="audio-editor">
                          <div className="audio-wave-wrap">
                            {peaks.length > 0 ? (
                              <div className="waveform" aria-hidden="true">
                                {peaks.map((peak, index) => (
                                  <span
                                    className="waveform-bar"
                                    key={index}
                                    style={{ height: `${Math.max(6, Math.round(peak * 100))}%` }}
                                  />
                                ))}
                              </div>
                            ) : (
                              <div className="waveform-empty">
                                <AudioLines size={14} />
                                Sin forma de onda disponible
                              </div>
                            )}
                            <span
                              className="audio-wave-selection"
                              style={{
                                left: `${audioSelectionLeft}%`,
                                width: `${audioSelectionWidth}%`,
                              }}
                              aria-hidden="true"
                            />
                          </div>
                          <div className="trim-values">
                            <span>{formatTime(audioTrim.start, 2)}</span>
                            <span>{formatTime(audioTrim.end, 2)}</span>
                          </div>

                          <div className="field" style={{ marginTop: 12 }}>
                            <label className="field-label" htmlFor="audio-start">
                              <span>Entrada</span>
                              <span className="field-value">{formatTime(audioTrim.start, 2)}</span>
                            </label>
                            <input
                              id="audio-start"
                              className="range"
                              type="range"
                              min={0}
                              max={Math.max(0, audioDuration - 0.05)}
                              step={0.05}
                              value={audioTrim.start}
                              style={rangeStyle(audioDuration > 0 ? (audioTrim.start / audioDuration) * 100 : 0)}
                              onChange={(event) => changeAudioTrim('start', Number(event.target.value))}
                              aria-valuetext={formatTime(audioTrim.start, 2)}
                            />
                          </div>
                          <div className="field" style={{ marginTop: 8 }}>
                            <label className="field-label" htmlFor="audio-end">
                              <span>Salida</span>
                              <span className="field-value">{formatTime(audioTrim.end, 2)}</span>
                            </label>
                            <input
                              id="audio-end"
                              className="range"
                              type="range"
                              min={Math.min(audioDuration, audioTrim.start + Math.min(0.2, audioDuration))}
                              max={audioDuration}
                              step={0.05}
                              value={audioTrim.end}
                              style={rangeStyle(audioDuration > 0 ? (audioTrim.end / audioDuration) * 100 : 0)}
                              onChange={(event) => changeAudioTrim('end', Number(event.target.value))}
                              aria-valuetext={formatTime(audioTrim.end, 2)}
                            />
                          </div>

                          <div className="row" style={{ gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                patchAudio((audio) => ({
                                  ...audio,
                                  trim: { start: 0, end: audioDuration },
                                }))
                              }
                            >
                              <Check size={14} />
                              Audio completo
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                patchAudio((audio) => ({
                                  ...audio,
                                  trim: {
                                    start: 0,
                                    end: Math.min(audioDuration, Math.max(duration, 0.2)),
                                  },
                                }))
                              }
                            >
                              <Waves size={14} />
                              Ajustar al sticker
                            </button>
                          </div>
                        </div>
                      </section>
                    ) : null}
                  </>
                ) : null}
              </>
            ) : null}

            {tab === 'style' ? (
              <>
                <section className="editor-section">
                  <div className="editor-section-head">
                    <span className="editor-section-title">
                      <SlidersHorizontal size={16} />
                      Nombre
                    </span>
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="project-name">
                      <span>Nombre del proyecto</span>
                    </label>
                    <input
                      id="project-name"
                      className="input"
                      type="text"
                      value={project.name}
                      maxLength={48}
                      onChange={(event) =>
                        updateProject((current) => ({ ...current, name: event.target.value }))
                      }
                      placeholder="Mi sticker"
                    />
                    <span className="field-hint">Se usa como nombre del archivo al exportar.</span>
                  </div>
                </section>

                <section className="editor-section">
                  <div className="editor-section-head">
                    <span className="editor-section-title">
                      <SlidersHorizontal size={16} />
                      Encuadre
                    </span>
                  </div>
                  <div className="fit-grid">
                    <button
                      type="button"
                      className={clsx('fit-option', project.fit === 'cover' && 'active')}
                      onClick={() => updateProject((current) => ({ ...current, fit: 'cover' }))}
                      aria-pressed={project.fit === 'cover'}
                    >
                      <span className="fit-preview" aria-hidden="true" />
                      <strong>Llenar</strong>
                      <span>Recorta los bordes para llenar el cuadrado.</span>
                    </button>
                    <button
                      type="button"
                      className={clsx('fit-option contain', project.fit === 'contain' && 'active')}
                      onClick={() => updateProject((current) => ({ ...current, fit: 'contain' }))}
                      aria-pressed={project.fit === 'contain'}
                    >
                      <span className="fit-preview" aria-hidden="true" />
                      <strong>Encajar</strong>
                      <span>Muestra todo el video sobre un fondo.</span>
                    </button>
                  </div>
                </section>

                <section className="editor-section">
                  <div className="editor-section-head">
                    <span className="editor-section-title">Fondo</span>
                    <span className="editor-section-sub">Solo al encajar</span>
                  </div>
                  <div className="background-row">
                    {BACKGROUND_OPTIONS.map((option) => (
                      <button
                        type="button"
                        key={option.value}
                        className={clsx(
                          'background-swatch',
                          project.background === option.value && 'active',
                        )}
                        style={{ backgroundColor: option.value }}
                        onClick={() =>
                          updateProject((current) => ({ ...current, background: option.value }))
                        }
                        aria-label={`Fondo ${option.label}`}
                        title={option.label}
                      />
                    ))}
                  </div>
                  <p className="field-hint" style={{ marginTop: 10 }}>
                    El fondo rellena el cuadrado cuando el video no es vertical. No borra ni recorta
                    personas.
                  </p>
                </section>

                <section className="editor-section">
                  <div className="editor-section-head">
                    <span className="editor-section-title">Resumen</span>
                  </div>
                  <div className="editor-info-row" style={{ justifyContent: 'flex-start' }}>
                    <span className="chip">512 × 512</span>
                    <span className="chip">{formatDuration(duration)}</span>
                    <span className="chip">{AUDIO_LABEL[project.audio.kind]}</span>
                    <span className="chip">{project.fit === 'cover' ? 'Llenar' : 'Encajar'}</span>
                  </div>
                </section>
              </>
            ) : null}
          </div>
        </div>
      </main>

      <div className="editor-actionbar">
        <div className="editor-actionbar-inner">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void flushSave(true)}
            disabled={saveState === 'saving'}
          >
            {saveState === 'saving' ? <span className="spinner" /> : <Save size={17} />}
            Guardar
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void goTo(`/preview/${project.id}`)}
          >
            <Eye size={18} />
            Vista previa
          </button>
        </div>
      </div>
    </div>
  );
}

function formatBytesLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MissingProject() {
  return (
    <div className="not-found">
      <Brand compact />
      <img src="./icons/icon-192.png" alt="" width={110} height={110} />
      <h1>Proyecto no encontrado</h1>
      <Link to="/projects" className="btn btn-secondary">
        Volver a mis proyectos
      </Link>
    </div>
  );
}
