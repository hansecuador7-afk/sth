import { useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Film,
  FileVideo,
  Lightbulb,
  Smartphone,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useVideoImport } from '../hooks/useVideoImport';

const MAX_LABEL = '150 MB';
const DURATION_LABEL = '10 minutos';

export function ImportPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const { busy, error, setError, importFile, importDemo } = useVideoImport();

  const chooseFile = () => {
    if (busy) return;
    inputRef.current?.click();
  };

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) void importFile(file);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    handleFiles(event.dataTransfer.files);
  };

  return (
    <div className="import-page">
      <div className="page-heading">
        <span className="eyebrow">Paso 1 de 3</span>
        <h1>Tu video, listo para sonar.</h1>
        <p>
          Elige un clip de tu carrete. StH lo lee en tu iPhone, extrae los fotogramas y abre el
          estudio. Tus archivos no se suben a ningún servidor.
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="video/*,.mp4,.mov,.m4v,.webm,.3gp"
        className="sr-only"
        onChange={(event) => {
          handleFiles(event.target.files);
          event.target.value = '';
        }}
      />

      <div
        className={`drop-zone${dragging ? ' is-dragging' : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        role="button"
        tabIndex={0}
        aria-label="Elegir un video para importar"
        aria-busy={busy}
        onClick={chooseFile}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            chooseFile();
          }
        }}
      >
        <span className="drop-orb" aria-hidden="true">
          {busy ? <span className="spinner" /> : <Upload size={32} />}
        </span>
        <h2>{busy ? 'Leyendo tu video…' : 'Elige un video'}</h2>
        <p>
          {busy
            ? 'Estamos preparando la vista previa y los fotogramas. En videos largos puede tardar unos segundos.'
            : 'Arrástralo aquí o ábrelo desde Fotos o Archivos. Mantendremos el fondo y el movimiento originales.'}
        </p>
        <span className={`btn btn-primary${busy ? ' is-loading' : ''}`} aria-hidden="true">
          {busy ? <span className="spinner" /> : <FileVideo size={18} />}
          {busy ? 'Preparando…' : 'Seleccionar video'}
        </span>
        <span className="drop-detail">MP4, MOV, M4V o WebM · hasta {MAX_LABEL}</span>
      </div>

      {busy ? (
        <div className="import-status" role="status">
          <div className="progress is-indeterminate" aria-label="Preparando video">
            <div className="progress-bar" />
          </div>
          <p>No cierres esta pestaña. El video se queda en tu dispositivo.</p>
        </div>
      ) : null}

      {error ? (
        <div className="notice notice-red" role="alert" style={{ marginTop: 14 }}>
          <AlertTriangle size={17} />
          <span style={{ flex: 1 }}>{error}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setError(null)}
            aria-label="Cerrar error"
          >
            <X size={14} />
          </button>
        </div>
      ) : null}

      <div className="import-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void importDemo()} disabled={busy}>
          <Sparkles size={15} />
          Usar el clip de prueba
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
        >
          <Film size={15} />
          Elegir otro
        </button>
      </div>

      <div className="import-limits" aria-label="Límites de importación">
        <span className="chip">
          <Smartphone size={13} /> iPhone primero
        </span>
        <span className="chip">
          <CheckCircle2 size={13} /> Hasta {DURATION_LABEL}
        </span>
        <span className="chip">
          <CheckCircle2 size={13} /> Hasta {MAX_LABEL}
        </span>
      </div>

      <div className="tip-grid">
        <div className="tip">
          <Lightbulb size={15} />
          <span>
            <strong>Si el video está en Fotos:</strong> el selector de iOS te deja abrirlo directamente.
            No necesitas pasarlo antes a Archivos.
          </span>
        </div>
        <div className="tip">
          <Lightbulb size={15} />
          <span>
            <strong>Mejor un clip corto:</strong> para WhatsApp conviene que el sticker dure entre 2
            y 6 segundos. Puedes recortar hasta 10 segundos.
          </span>
        </div>
        <div className="tip">
          <AlertTriangle size={15} />
          <span>
            <strong>¿Grabado en HEVC?</strong> Si la exportación falla, en Ajustes &gt; Cámara &gt;
            Formatos elige «Más compatible» y vuelve a importar.
          </span>
        </div>
      </div>
    </div>
  );
}
