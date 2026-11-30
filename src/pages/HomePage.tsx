import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  AudioLines,
  FolderOpen,
  Music2,
  Play,
  Plus,
  Scissors,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { listProjectSummaries } from '../lib/db';
import { formatDuration, formatRelativeDate } from '../lib/format';
import { playCroak } from '../lib/audio';
import { useVideoImport } from '../hooks/useVideoImport';
import { useToast } from '../state/ToastContext';
import type { ProjectSummary } from '../types/project';

const FEATURES = [
  {
    icon: Scissors,
    title: 'Recorte al instante',
    text: 'Elige el momento exacto del video con una línea de tiempo táctil. Sin apps de edición.',
  },
  {
    icon: AudioLines,
    title: 'El audio, a tu manera',
    text: 'Usa el sonido original, importa un MP3 o toma el audio de otro video. Ajusta volumen y recorte por separado.',
  },
  {
    icon: SlidersHorizontal,
    title: 'Sincronización fina',
    text: 'Adelanta o retrasa el sonido en milisegundos y compruébalo antes de exportar.',
  },
];

const STEPS = [
  {
    title: 'Elige un video',
    text: 'Abre un MP4 o MOV desde Fotos o Archivos. StH extrae fotogramas y prepara el recorte en tu iPhone.',
  },
  {
    title: 'Dale voz',
    text: 'Conserva el audio original, cámbialo por una canción o usa el sonido de otro clip. Recorta y sincroniza.',
  },
  {
    title: 'Exporta y comparte',
    text: 'Descarga un MP4 con sonido, un WebP animado sin sonido o el audio MP3 para el editor oficial de WhatsApp.',
  },
];

function audioLabel(kind: ProjectSummary['audioKind']): string {
  if (kind === 'original') return 'Audio original';
  if (kind === 'file') return 'Audio importado';
  if (kind === 'video') return 'Audio de video';
  return 'Sin sonido';
}

export function HomePage() {
  const [recent, setRecent] = useState<ProjectSummary[]>([]);
  const { busy, importDemo, error } = useVideoImport();
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    void listProjectSummaries()
      .then((projects) => {
        if (active) setRecent(projects.slice(0, 3));
      })
      .catch(() => {
        // La página de inicio funciona aunque IndexedDB no esté disponible.
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="home-page">
      <section className="hero">
        <div className="hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">Stickers animados con sonido</span>
            <h1 className="hero-title">
              Tus videos,
              <br />
              <em>ahora suenan.</em>
            </h1>
            <p className="hero-sub">
              Convierte un momento de tu carrete en un sticker que se mueve y se escucha. Recorta,
              cambia el audio y sincronízalo <strong>sin subir nada a internet</strong>.
            </p>
            <div className="hero-actions">
              <Link to="/import" className="btn btn-primary btn-lg">
                <Plus size={19} />
                Crear mi sticker
              </Link>
              <button
                type="button"
                className="btn btn-secondary btn-lg"
                onClick={() => void importDemo()}
                disabled={busy}
              >
                {busy ? <span className="spinner" aria-hidden="true" /> : <Play size={17} />}
                {busy ? 'Preparando…' : 'Probar con un clip'}
              </button>
            </div>
            <div className="hero-trust">
              <span>
                <ShieldCheck size={14} aria-hidden="true" />
                100% en tu dispositivo
              </span>
              <span>
                <Smartphone size={14} aria-hidden="true" />
                Pensado para iPhone
              </span>
              <span>
                <Sparkles size={14} aria-hidden="true" />
                Sin marca de agua
              </span>
            </div>
            {error ? (
              <div className="notice notice-red" role="alert" style={{ marginTop: 16 }}>
                <Wand2 size={17} />
                <span>{error}</span>
              </div>
            ) : null}
          </div>

          <div className="hero-art">
            <div className="hero-glow" aria-hidden="true" />
            <div className="hero-ring" aria-hidden="true" />
            <div className="hero-ring ring-2" aria-hidden="true" />
            <div className="hero-frog">
              <img src="./icons/icon-512.png" alt="StH, la rana con auriculares" width={512} height={512} />
            </div>
            <div className="hero-chat" aria-hidden="true">
              <span>Nuevo sticker</span>
              <p>Se mueve. Y además se escucha.</p>
            </div>
            <button
              type="button"
              className="hero-sound"
              onClick={() => {
                void playCroak();
                toast.push('Ese croac es la firma de StH. Tu sticker puede sonar aún mejor.', 'info');
              }}
              aria-label="Escuchar el sonido de StH"
            >
              <span className="hero-sound-orb">
                <Music2 size={13} />
              </span>
              Toca y escucha
            </button>
            <div className="hero-badge">
              <Sparkles size={12} />
              512 × 512
            </div>
          </div>
        </div>
      </section>

      <section className="home-section" aria-labelledby="features-title">
        <div className="section-head">
          <div>
            <span className="eyebrow">Hecho para el momento</span>
            <h2 id="features-title">Menos app. Más sticker.</h2>
            <p className="section-sub">
              Todo lo que necesitas para que un clip se convierta en algo que quieras enviar.
            </p>
          </div>
        </div>
        <div className="home-features">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <article className="feature" key={feature.title}>
                <span className="feature-icon" aria-hidden="true">
                  <Icon size={18} />
                </span>
                <div>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="home-section" id="como-funciona" aria-labelledby="how-title">
        <div className="section-head">
          <div>
            <span className="eyebrow">Tres pasos</span>
            <h2 id="how-title">Del carrete al chat.</h2>
            <p className="section-sub">
              Sin cuentas, sin subidas y sin esperar a que un servidor procese tus recuerdos.
            </p>
          </div>
        </div>
        <div className="how-grid">
          {STEPS.map((step) => (
            <article className="how-step" key={step.title}>
              <div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
            </article>
          ))}
        </div>
        <div className="notice notice-amber" style={{ marginTop: 14 }}>
          <Smartphone size={17} />
          <span>
            <strong>Una nota honesta:</strong> WhatsApp decide cómo se instalan los stickers con
            sonido. StH prepara los archivos y te explica cómo usar su editor oficial; no puede
            instalarlos por ti desde una web.
          </span>
        </div>
      </section>

      {recent.length > 0 ? (
        <section className="recent-section" aria-labelledby="recent-title">
          <div className="section-head">
            <div>
              <span className="eyebrow">Tu estudio</span>
              <h2 id="recent-title">Sigue donde lo dejaste.</h2>
            </div>
            <Link to="/projects" className="btn btn-ghost btn-sm">
              Ver todos
              <ArrowRight size={15} />
            </Link>
          </div>
          <div className="recent-grid">
            {recent.map((project) => (
              <Link to={`/editor/${project.id}`} className="recent-card" key={project.id}>
                <span className="recent-thumb">
                  {project.thumbnail ? (
                    <img src={project.thumbnail} alt="" loading="lazy" />
                  ) : (
                    <FolderOpen size={20} aria-hidden="true" />
                  )}
                </span>
                <span style={{ minWidth: 0 }}>
                  <strong>{project.name}</strong>
                  <small>
                    {formatDuration(project.duration)} · {audioLabel(project.audioKind)} ·{' '}
                    {formatRelativeDate(project.updatedAt)}
                  </small>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : (
        <section className="recent-section" aria-labelledby="recent-empty-title">
          <div className="empty-state">
            <img src="./icons/icon-192.png" alt="" width={92} height={92} />
            <h3 id="recent-empty-title">Tu primer sticker está a un video de distancia.</h3>
            <p>
              Cuando crees un proyecto aparecerá aquí. Se guarda en tu iPhone, no en la nube.
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate('/import')}
            >
              <Plus size={17} />
              Importar un video
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
