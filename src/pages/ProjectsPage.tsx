import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Copy,
  FolderOpen,
  HardDrive,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  deleteProjectById,
  duplicateProjectById,
  getStorageInfo,
  listProjectSummaries,
  requestPersistentStorage,
  type StorageInfo,
} from '../lib/db';
import { formatBytes, formatDuration, formatRelativeDate } from '../lib/format';
import { Sheet } from '../components/Sheet';
import { useToast } from '../state/ToastContext';
import type { ProjectSummary } from '../types/project';

type ConfirmState = { kind: 'one'; project: ProjectSummary } | { kind: 'all' } | null;

export function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [working, setWorking] = useState(false);
  const toast = useToast();

  const refresh = useCallback(async () => {
    try {
      const [nextProjects, nextStorage] = await Promise.all([
        listProjectSummaries(),
        getStorageInfo(),
      ]);
      setProjects(nextProjects);
      setStorage(nextStorage);
      setError(null);
    } catch {
      setError('No se pudo leer el almacenamiento del navegador. Revisa que no estés en una ventana privada.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const askPersist = async () => {
    const granted = await requestPersistentStorage();
    await refresh();
    toast.push(
      granted
        ? 'Almacenamiento protegido. iOS intentará no borrar tus proyectos.'
        : 'Safari no concedió la protección. Descarga los stickers que quieras conservar.',
      granted ? 'success' : 'info',
    );
  };

  const removeProject = async () => {
    if (!confirm || working) return;
    setWorking(true);
    try {
      if (confirm.kind === 'one') {
        await deleteProjectById(confirm.project.id);
        toast.push(`«${confirm.project.name}» se borró del dispositivo.`);
      } else {
        await Promise.all(projects.map((project) => deleteProjectById(project.id)));
        toast.push('Se borraron todos los proyectos de este dispositivo.');
      }
      setConfirm(null);
      await refresh();
    } catch {
      toast.push('No se pudo borrar el proyecto. Inténtalo otra vez.', 'error');
    } finally {
      setWorking(false);
    }
  };

  const duplicateProject = async (project: ProjectSummary) => {
    if (working) return;
    setWorking(true);
    try {
      const copy = await duplicateProjectById(project.id);
      if (!copy) throw new Error('No encontrado');
      setConfirm(null);
      await refresh();
      toast.push('Proyecto duplicado.');
    } catch {
      toast.push('No se pudo duplicar el proyecto.', 'error');
    } finally {
      setWorking(false);
    }
  };

  const usedPercent =
    storage && storage.quota > 0 ? Math.min(100, (storage.usage / storage.quota) * 100) : 0;

  return (
    <div className="projects-page">
      <div className="projects-head">
        <div>
          <span className="eyebrow">Tu estudio</span>
          <h1>Mis proyectos</h1>
          <p>Se guardan en este iPhone. Nada viaja a la nube.</p>
        </div>
        <Link to="/import" className="btn btn-primary btn-sm">
          <Plus size={16} />
          Nuevo
        </Link>
      </div>

      <div className="storage-card">
        <div className="storage-top">
          <strong>
            <HardDrive size={15} />
            Almacenamiento local
          </strong>
          <span>
            {storage?.supported
              ? `${formatBytes(storage.usage)} de ${formatBytes(storage.quota)}`
              : 'No disponible'}
          </span>
        </div>
        <div
          className="progress"
          role="progressbar"
          aria-label="Espacio usado por StH"
          aria-valuenow={Math.round(usedPercent)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="progress-bar" style={{ width: `${Math.max(2, usedPercent)}%` }} />
        </div>
        <div className="storage-actions">
          {storage?.persisted ? (
            <span className="chip chip-lime">
              <ShieldCheck size={13} />
              Protegido del borrado automático
            </span>
          ) : (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void askPersist()}>
              <Lock size={14} />
              Proteger mis proyectos
            </button>
          )}
          {projects.length > 0 ? (
            <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirm({ kind: 'all' })}>
              <Trash2 size={14} />
              Borrar todo
            </button>
          ) : null}
        </div>
        <p className="storage-note">
          iOS puede liberar espacio de sitios web que no usa. Descarga los stickers que quieras
          conservar; los archivos ya descargados no dependen de StH.
        </p>
      </div>

      {error ? (
        <div className="notice notice-red" role="alert" style={{ marginTop: 14 }}>
          <AlertTriangle size={17} />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="loading-block">
          <span className="spinner" aria-hidden="true" />
          Leyendo tus proyectos…
        </div>
      ) : projects.length === 0 ? (
        <div className="empty-state" style={{ marginTop: 18 }}>
          <img src="./icons/icon-192.png" alt="" width={92} height={92} />
          <h3>Aquí vivirán tus stickers.</h3>
          <p>Importa un video y crea el primero. Se guardará en tu iPhone, no en una cuenta.</p>
          <Link to="/import" className="btn btn-primary">
            <Plus size={17} />
            Crear mi primer sticker
          </Link>
        </div>
      ) : (
        <div className="project-grid">
          {projects.map((project) => (
            <article className="project-card" key={project.id}>
              <div className="project-thumb">
                {project.thumbnail ? (
                  <img src={project.thumbnail} alt="" loading="lazy" />
                ) : (
                  <span className="project-thumb-fallback">
                    <FolderOpen />
                  </span>
                )}
                <span className="project-duration">{formatDuration(project.duration)}</span>
                <button
                  type="button"
                  className="project-delete"
                  aria-label={`Borrar ${project.name}`}
                  onClick={() => setConfirm({ kind: 'one', project })}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="project-body">
                <strong>{project.name}</strong>
                <div className="project-meta">
                  <span>{formatRelativeDate(project.updatedAt)}</span>
                  <span>
                    {project.audioKind === 'none'
                      ? 'Sin sonido'
                      : project.audioKind === 'original'
                        ? 'Audio original'
                        : 'Audio propio'}
                  </span>
                </div>
              </div>
              <Link
                to={`/editor/${project.id}`}
                className="project-open"
                aria-label={`Abrir ${project.name} en el editor`}
              />
            </article>
          ))}
        </div>
      )}

      <Sheet
        open={confirm !== null}
        onClose={() => {
          if (!working) setConfirm(null);
        }}
        title={confirm?.kind === 'all' ? '¿Borrar todos los proyectos?' : '¿Borrar este proyecto?'}
        subtitle={
          confirm?.kind === 'all'
            ? 'Se eliminarán los videos, audios y miniaturas guardados por StH en este dispositivo.'
            : confirm?.kind === 'one'
              ? `«${confirm.project.name}» y su video se quitarán de este iPhone.`
              : undefined
        }
      >
        {confirm?.kind === 'one' ? (
          <div className="notice notice-amber">
            <AlertTriangle size={17} />
            <span>
              Si ya descargaste un sticker, el archivo descargado no se borra. Solo se elimina el
              proyecto editable.
            </span>
          </div>
        ) : (
          <div className="notice notice-amber">
            <AlertTriangle size={17} />
            <span>
              Esta acción no se puede deshacer. Los stickers que ya hayas descargado no se verán
              afectados.
            </span>
          </div>
        )}
        <div className="sheet-foot" style={{ position: 'static', background: 'none' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirm(null)} disabled={working}>
            Cancelar
          </button>
          {confirm?.kind === 'one' ? (
            <button
              type="button"
              className="btn btn-lime-soft"
              onClick={() => void duplicateProject(confirm.project)}
              disabled={working}
            >
              <Copy size={15} />
              Duplicar
            </button>
          ) : null}
          <button type="button" className="btn btn-danger" onClick={() => void removeProject()} disabled={working}>
            {working ? <span className="spinner" /> : <Trash2 size={15} />}
            Borrar
          </button>
        </div>
      </Sheet>
    </div>
  );
}
