import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  FileAudio,
  Film,
  Image as ImageIcon,
  MessageCircle,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useProject } from '../hooks/useProject';
import { useToast } from '../state/ToastContext';
import { Sheet } from '../components/Sheet';
import { buildAudioPlan } from '../lib/audio';
import { WHATSAPP_FAQ_URL, WABETAINFO_URL, WEBP_MAX_BYTES } from '../lib/constants';
import { formatDuration, formatBytes } from '../lib/format';
import { effectiveDuration } from '../lib/projects';
import { renderExport, resetEngine, type ExportProgress } from '../lib/ffmpeg';
import type { ExportFormat, Project } from '../types/project';

interface ExportItem {
  blob: Blob;
  url: string;
  size: number;
  mime: string;
  fileName: string;
  warning: string | null;
}

type Results = Partial<Record<ExportFormat, ExportItem>>;

const AUDIO_LABEL = {
  original: 'Audio original',
  none: 'Sin sonido',
  file: 'Audio importado',
  video: 'Audio de video',
} as const;

export function ExportPage() {
  const { id } = useParams<{ id: string }>();
  const { project, loading, error } = useProject(id);

  if (loading) {
    return (
      <div className="boot-screen" role="status">
        <div className="boot-mark" aria-hidden="true" />
        <p>PREPARANDO EXPORTACIÓN</p>
      </div>
    );
  }

  if (!project || !project.videoBlob) {
    return (
      <div className="not-found">
        <img src="./icons/icon-192.png" alt="" width={110} height={110} />
        <h1>No pudimos abrir este proyecto.</h1>
        <p>{error ?? 'El video ya no está disponible en este iPhone.'}</p>
        <Link to="/projects" className="btn btn-secondary">
          Ver mis proyectos
        </Link>
      </div>
    );
  }

  return <ExportWorkspace project={project} />;
}

function ExportWorkspace({ project }: { project: Project }) {
  const videoBlob = project.videoBlob;
  const [results, setResults] = useState<Results>({});
  const resultsRef = useRef<Results>({});
  const urlsRef = useRef<string[]>([]);
  const generatingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const [kitBusy, setKitBusy] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const toast = useToast();

  const duration = effectiveDuration(project);
  const hasAudio = Boolean(buildAudioPlan(project));

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current = [];
    };
  }, []);

  const toastForFormat = (format: ExportFormat) => {
    if (format === 'mp4') return 'MP4 listo. Ya puedes guardarlo o compartirlo.';
    if (format === 'webp') return 'Sticker WebP animado listo.';
    return 'Audio MP3 listo.';
  };

  const generate = useCallback(
    async (format: ExportFormat, quiet = false): Promise<ExportItem | null> => {
      if (generatingRef.current) {
        if (!quiet) toast.push('Ya hay una exportación en curso. Espera a que termine.', 'info');
        return null;
      }
      const cached = resultsRef.current[format];
      if (cached) return cached;
      if (!videoBlob) {
        toast.push('El video ya no está disponible en este iPhone.', 'error');
        return null;
      }
      if (format === 'mp3' && !hasAudio) {
        if (!quiet) toast.push('Este proyecto no tiene audio para exportar.', 'info');
        return null;
      }

      generatingRef.current = true;
      setBusy(format);
      setError(null);
      setProgress({ stage: 'Preparando archivos', ratio: 0 });
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const result = await renderExport({
          project,
          videoBlob,
          audioBlob: project.audioBlob,
          format,
          onProgress: setProgress,
          signal: controller.signal,
        });
        const item: ExportItem = {
          blob: result.blob,
          url: URL.createObjectURL(result.blob),
          size: result.size,
          mime: result.mime,
          fileName: result.fileName,
          warning: result.warning,
        };
        urlsRef.current.push(item.url);
        const next = { ...resultsRef.current, [format]: item };
        resultsRef.current = next;
        setResults(next);
        if (!quiet) toast.push(toastForFormat(format));
        return item;
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === 'AbortError') {
          toast.push('Exportación cancelada. No se generó ningún archivo.', 'info');
        } else {
          const message =
            cause instanceof Error
              ? cause.message
              : 'La exportación falló. Prueba con un clip más corto.';
          setError(message);
          toast.push(message, 'error');
        }
        return null;
      } finally {
        generatingRef.current = false;
        setBusy(null);
        setProgress(null);
        abortRef.current = null;
      }
    },
    [hasAudio, project, toast, videoBlob],
  );

  const prepareKit = useCallback(async () => {
    if (generatingRef.current || kitBusy) return;
    setKitBusy(true);
    try {
      const mp4 = await generate('mp4', true);
      if (!mp4) return;
      let mp3: ExportItem | null = null;
      if (hasAudio) {
        mp3 = await generate('mp3', true);
      }
      if (hasAudio && !mp3) {
        toast.push('El MP4 está listo, pero el MP3 no se pudo generar.', 'error');
        return;
      }
      toast.push(
        hasAudio
          ? 'Kit listo: MP4 con sonido y MP3. Compártelos con WhatsApp.'
          : 'MP4 listo. Este sticker no tiene audio.',
      );
    } finally {
      setKitBusy(false);
    }
  }, [generate, hasAudio, kitBusy, toast]);

  const download = (item: ExportItem) => {
    const anchor = document.createElement('a');
    anchor.href = item.url;
    anchor.download = item.fileName;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    toast.push('Archivo preparado. Si Safari solo lo abre, usa Compartir > Guardar en Archivos.', 'info', 5200);
  };

  const share = async (item: ExportItem) => {
    const file = new File([item.blob], item.fileName, { type: item.mime });
    try {
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({
          files: [file],
          title: project.name,
          text: 'Sticker creado con StH',
        });
        return;
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
    }
    download(item);
    toast.push(
      'Tu navegador no permite compartir archivos. Se descargó: ábrelo y usa Compartir para enviarlo por WhatsApp.',
      'info',
      5600,
    );
  };

  const cancel = () => {
    abortRef.current?.abort();
    setProgress((current) => ({
      stage: 'Cancelando…',
      ratio: current?.ratio ?? 0,
    }));
    void resetEngine();
    window.setTimeout(() => {
      if (generatingRef.current) {
        generatingRef.current = false;
        setBusy(null);
        setProgress(null);
      }
    }, 1800);
    toast.push('Cancelando la exportación…', 'info');
  };

  const mp4 = results.mp4;
  const webp = results.webp;
  const mp3 = results.mp3;
  const anyBusy = busy !== null || kitBusy;

  const cardStatus = (format: ExportFormat, item: ExportItem | undefined, unavailable?: string) => {
    if (unavailable) {
      return <div className="export-status">{unavailable}</div>;
    }
    if (busy === format) {
      return (
        <div className="export-status ready">
          <span className="spinner" aria-hidden="true" />
          {progress?.stage ?? 'Exportando…'}
        </div>
      );
    }
    if (item) {
      const overLimit = format === 'webp' && item.size > WEBP_MAX_BYTES;
      return (
        <div className={`export-status ${overLimit ? 'warn' : 'ready'}`}>
          {overLimit ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
          {overLimit ? 'Listo, pero supera 500 KB' : `Listo · ${formatBytes(item.size)}`}
        </div>
      );
    }
    return <div className="export-status">Aún no generado</div>;
  };

  const percent = progress ? Math.round(progress.ratio * 100) : 0;
  const guideFiles = [
    { format: 'mp4' as const, item: mp4, label: 'Video MP4 con sonido', icon: Film },
    { format: 'mp3' as const, item: mp3, label: 'Audio MP3 (pista separada)', icon: FileAudio },
    { format: 'webp' as const, item: webp, label: 'Sticker WebP sin sonido', icon: ImageIcon },
  ].filter((file) => file.item);

  return (
    <div className="export-page">
      <Link to={`/preview/${project.id}`} className="btn btn-ghost btn-sm" style={{ marginBottom: 10 }}>
        <ArrowLeft size={15} />
        Volver a la vista previa
      </Link>

      <div className="page-heading">
        <span className="eyebrow">Paso 3 de 3</span>
        <h1>Tu sticker está listo.</h1>
        <p>
          Elige el formato que necesitas. El MP4 conserva el sonido; el WebP animado es el sticker
          silencioso de WhatsApp. Todo se genera en tu iPhone.
        </p>
      </div>

      <div className="export-summary">
        <div className="export-summary-thumb">
          {project.thumbnail ? (
            <img src={project.thumbnail} alt="" width={74} height={74} />
          ) : (
            <ImageIcon size={26} aria-hidden="true" />
          )}
        </div>
        <div className="export-summary-info">
          <h2>{project.name}</h2>
          <p>512 × 512 · {formatDuration(duration)} · {AUDIO_LABEL[project.audio.kind]}</p>
          <div className="export-summary-chips">
            <span className="chip chip-lime">Listo para exportar</span>
            <span className="chip">{project.fit === 'cover' ? 'Llenar' : 'Encajar'}</span>
            {hasAudio ? <span className="chip">Con sonido</span> : <span className="chip chip-amber">Sin sonido</span>}
          </div>
        </div>
      </div>

      <section className="whatsapp-card" aria-labelledby="whatsapp-title">
        <div className="whatsapp-card-head">
          <span className="whatsapp-icon" aria-hidden="true">
            <MessageCircle size={23} />
          </span>
          <div>
            <h2 id="whatsapp-title">Agregar a WhatsApp</h2>
            <p>
              Preparamos el video con sonido y su audio por separado. Abre la guía para usar el
              editor oficial de stickers de WhatsApp, sin promesas falsas.
            </p>
          </div>
        </div>
        <div className="whatsapp-actions">
          <button type="button" className="btn btn-primary" onClick={() => setGuideOpen(true)}>
            <MessageCircle size={17} />
            Agregar a WhatsApp
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void prepareKit()}
            disabled={anyBusy}
          >
            {kitBusy ? <span className="spinner" /> : <Sparkles size={17} />}
            {kitBusy ? 'Preparando…' : 'Preparar archivos'}
          </button>
        </div>
      </section>

      {error ? (
        <div className="notice notice-red" role="alert" style={{ marginTop: 14 }}>
          <AlertTriangle size={17} />
          <span style={{ flex: 1 }}>{error}</span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setError(null)}
            aria-label="Cerrar error"
          >
            <X size={15} />
          </button>
        </div>
      ) : null}

      <div className="export-grid">
        <article className="export-card">
          <div className="export-card-head">
            <div>
              <span className="export-card-sub">Video</span>
              <h3>MP4 con sonido</h3>
            </div>
            <span className="export-card-icon" aria-hidden="true">
              <Film size={19} />
            </span>
          </div>
          <div className="export-specs">
            <span className="chip">512 × 512</span>
            <span className="chip">H.264</span>
            <span className="chip">AAC</span>
            <span className="chip">30 fps</span>
          </div>
          <p className="export-desc">
            Movimiento y audio en un solo archivo. Es el formato que usa el editor oficial de
            stickers con sonido y también se puede enviar como video normal.
          </p>
          {mp4?.warning ? <div className="notice notice-amber">{mp4.warning}</div> : null}
          {cardStatus('mp4', mp4)}
          <div className="export-actions">
            {mp4 ? (
              <>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => download(mp4)}>
                  <Download size={15} />
                  Guardar MP4
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => void share(mp4)}
                  aria-label="Compartir MP4"
                  title="Compartir MP4"
                >
                  <Share2 size={16} />
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void generate('mp4')}
                disabled={anyBusy}
              >
                {busy === 'mp4' ? <span className="spinner" /> : <Film size={15} />}
                Generar MP4
              </button>
            )}
          </div>
        </article>

        <article className="export-card">
          <div className="export-card-head">
            <div>
              <span className="export-card-sub">Sticker oficial</span>
              <h3>WebP animado</h3>
            </div>
            <span className="export-card-icon" aria-hidden="true">
              <ImageIcon size={19} />
            </span>
          </div>
          <div className="export-specs">
            <span className="chip">512 × 512</span>
            <span className="chip">Animado</span>
            <span className="chip">≤ 500 KB</span>
            <span className="chip">Sin audio</span>
          </div>
          <p className="export-desc">
            El formato de sticker silencioso que documenta WhatsApp. StH intenta bajar la calidad
            automáticamente hasta caber en 500 KB.
          </p>
          {webp?.warning ? <div className="notice notice-amber">{webp.warning}</div> : null}
          {cardStatus('webp', webp)}
          <div className="export-actions">
            {webp ? (
              <>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => download(webp)}>
                  <Download size={15} />
                  Guardar WebP
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => void share(webp)}
                  aria-label="Compartir WebP"
                  title="Compartir WebP"
                >
                  <Share2 size={16} />
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void generate('webp')}
                disabled={anyBusy}
              >
                {busy === 'webp' ? <span className="spinner" /> : <ImageIcon size={15} />}
                Generar WebP
              </button>
            )}
          </div>
        </article>

        <article className="export-card">
          <div className="export-card-head">
            <div>
              <span className="export-card-sub">Audio</span>
              <h3>MP3 para el editor</h3>
            </div>
            <span className="export-card-icon" aria-hidden="true">
              <FileAudio size={19} />
            </span>
          </div>
          <div className="export-specs">
            <span className="chip">44.1 kHz</span>
            <span className="chip">Mono</span>
            <span className="chip">128 kbps</span>
          </div>
          <p className="export-desc">
            La pista de audio recortada y sincronizada, por separado. Útil para el creador de
            stickers con sonido de WhatsApp y para apps de stickers compatibles.
          </p>
          {cardStatus('mp3', mp3, hasAudio ? undefined : 'Sin audio en este proyecto')}
          <div className="export-actions">
            {mp3 ? (
              <>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => download(mp3)}>
                  <Download size={15} />
                  Guardar MP3
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => void share(mp3)}
                  aria-label="Compartir MP3"
                  title="Compartir MP3"
                >
                  <Share2 size={16} />
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void generate('mp3')}
                disabled={anyBusy || !hasAudio}
              >
                {busy === 'mp3' ? <span className="spinner" /> : <FileAudio size={15} />}
                Generar MP3
              </button>
            )}
          </div>
        </article>
      </div>

      <section className="limitations" aria-labelledby="limits-title">
        <h2 id="limits-title">Lo que StH puede y no puede hacer</h2>
        <div className="limit-list">
          <div className="limit-item yes">
            <ShieldCheck size={15} />
            <span>
              <strong>Sí:</strong> procesar tu video y tu audio en el iPhone, sin subirlos a un
              servidor, y generar MP4, WebP animado y MP3.
            </span>
          </div>
          <div className="limit-item yes">
            <CheckCircle2 size={15} />
            <span>
              <strong>Sí:</strong> recortar el audio de forma independiente, cambiar su volumen y
              adelantarlo o retrasarlo al milisegundo.
            </span>
          </div>
          <div className="limit-item no">
            <AlertTriangle size={15} />
            <span>
              <strong>No:</strong> una página web no puede instalar stickers dentro de WhatsApp ni
              saltarse el editor de stickers de iOS. El botón de WhatsApp abre una guía, no una
              integración simulada.
            </span>
          </div>
          <div className="limit-item no">
            <AlertTriangle size={15} />
            <span>
              <strong>Importante:</strong> el WebP animado no lleva sonido. Si compartes el MP4
              directamente, WhatsApp lo trata como un video, no como un sticker.
            </span>
          </div>
          <div className="limit-item no">
            <AlertTriangle size={15} />
            <span>
              <strong>Depende de WhatsApp:</strong> los stickers con audio solo se crean con su
              editor oficial y su disponibilidad varía según la versión y el país. StH no controla
              esa función.
            </span>
          </div>
          <div className="limit-item yes">
            <Smartphone size={15} />
            <span>
              <strong>Consejo:</strong> si tu WhatsApp todavía no acepta audio en stickers, envía el
              MP4 como video o guarda el MP3 para otra app de stickers.
            </span>
          </div>
        </div>
        <div className="sources">
          <span>Fuentes:</span>
          <a href={WHATSAPP_FAQ_URL} target="_blank" rel="noreferrer">
            Ayuda oficial de WhatsApp <ExternalLink size={11} style={{ display: 'inline' }} />
          </a>
          <a href={WABETAINFO_URL} target="_blank" rel="noreferrer">
            WABetaInfo: stickers con audio en iOS <ExternalLink size={11} style={{ display: 'inline' }} />
          </a>
        </div>
      </section>

      <Sheet
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="Agregar a WhatsApp"
        subtitle="Una guía honesta: WhatsApp decide dónde y cómo se instalan sus stickers."
      >
        <div className="wa-intro">
          <AlertTriangle size={17} />
          <span>
            <strong>No podemos añadir el sticker por ti.</strong> En iPhone, WhatsApp no permite que
            una web instale stickers. StH prepara los archivos y te acompaña hasta su editor oficial.
          </span>
        </div>

        <div className="wa-steps">
          <div className="wa-step">
            <span className="wa-step-num">1</span>
            <div className="wa-step-body">
              <strong>Prepara el MP4 con sonido</strong>
              <p>
                Pulsa «Preparar archivos». También generamos el MP3 separado para el creador de
                stickers con audio cuando esté disponible en tu WhatsApp.
              </p>
            </div>
          </div>
          <div className="wa-step">
            <span className="wa-step-num">2</span>
            <div className="wa-step-body">
              <strong>Guárdalo o compártelo</strong>
              <p>
                Usa «Compartir MP4» y elige WhatsApp o Guardar en Archivos/Fotos. Compartir abre la
                hoja oficial de iOS; no es una integración falsa.
              </p>
            </div>
          </div>
          <div className="wa-step">
            <span className="wa-step-num">3</span>
            <div className="wa-step-body">
              <strong>Créalo con el editor de WhatsApp</strong>
              <p>
                En un chat, abre el panel de stickers y busca «Crear sticker» o «Agregar sticker».
                Si tu versión admite audio, selecciona el video y ajusta el sonido ahí.
              </p>
            </div>
          </div>
          <div className="wa-step">
            <span className="wa-step-num">4</span>
            <div className="wa-step-body">
              <strong>Si aún no hay sonido</strong>
              <p>
                Envía el MP4 como video o usa el MP3 con una app de stickers compatible. WhatsApp
                está desplegando los stickers con audio poco a poco.
              </p>
            </div>
          </div>
        </div>

        {guideFiles.length > 0 ? (
          <div className="wa-files">
            {guideFiles.map(({ format, item, label, icon: Icon }) => (
              <div className="wa-file" key={format}>
                <Icon size={13} />
                {label}
                <span>{formatBytes(item?.size ?? 0)}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="notice">
            <Sparkles size={17} />
            <span>Aún no hay archivos generados. Pulsa «Preparar archivos» para crear el kit.</span>
          </div>
        )}

        <div className="wa-share-grid">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void prepareKit()}
            disabled={anyBusy}
          >
            {kitBusy ? <span className="spinner" /> : <Sparkles size={15} />}
            {kitBusy ? 'Preparando…' : 'Preparar archivos'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => mp4 && void share(mp4)}
            disabled={!mp4}
          >
            <Share2 size={15} />
            Compartir MP4
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => mp3 && void share(mp3)}
            disabled={!mp3}
          >
            <Share2 size={15} />
            Compartir MP3
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => mp4 && download(mp4)}
            disabled={!mp4}
          >
            <Download size={15} />
            Guardar MP4
          </button>
        </div>

        <div className="notice notice-lime">
          <CheckCircle2 size={17} />
          <span>
            <strong>El kit completo:</strong> MP4 con sonido + MP3 sincronizado. El WebP animado se
            guarda aparte y nunca lleva audio.
          </span>
        </div>

        <div className="sources">
          <a href={WHATSAPP_FAQ_URL} target="_blank" rel="noreferrer">
            Cómo funcionan los stickers en WhatsApp
          </a>
          <a href={WABETAINFO_URL} target="_blank" rel="noreferrer">
            Novedades de stickers con audio
          </a>
        </div>
      </Sheet>

      <Sheet
        open={busy !== null}
        onClose={() => undefined}
        title="Creando tu sticker"
        subtitle="El procesamiento ocurre en este iPhone. No cierres la pestaña; puede tardar unos minutos."
        dismissible={false}
        closeOnBackdrop={false}
      >
        <div className="export-modal">
          <div className="export-modal-stage">
            <span className="export-modal-orb" aria-hidden="true">
              <span className="spinner" />
            </span>
            <div>
              <strong>{progress?.stage ?? 'Preparando exportación'}</strong>
              <span>{progress?.detail ?? 'La primera vez se descarga el motor de video.'}</span>
            </div>
            <span className="export-modal-percent">{percent}%</span>
          </div>
          <div
            className={`progress${percent <= 0 ? ' is-indeterminate' : ''}`}
            role="progressbar"
            aria-label="Progreso de exportación"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <div className="progress-bar" style={{ width: `${Math.max(2, percent)}%` }} />
          </div>
          <div className="notice notice-amber">
            <Smartphone size={17} />
            <span>
              Mantén StH en primer plano. Si el iPhone se calienta o se queda sin memoria, cancela y
              prueba con un recorte más corto.
            </span>
          </div>
        </div>
        <div className="sheet-foot">
          <button type="button" className="btn btn-danger" onClick={cancel}>
            <X size={15} />
            Cancelar exportación
          </button>
        </div>
      </Sheet>
    </div>
  );
}
