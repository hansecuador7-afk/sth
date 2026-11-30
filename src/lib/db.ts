import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { DB_NAME, DB_VERSION } from './constants';
import type { MediaBundle, Project, ProjectSummary, StoredProject } from '../types/project';

interface StHDB extends DBSchema {
  projects: {
    key: string;
    value: StoredProject;
    indexes: { 'by-updated': number };
  };
  videos: {
    key: string;
    value: Blob;
  };
  audios: {
    key: string;
    value: Blob;
  };
}

let database: Promise<IDBPDatabase<StHDB>> | null = null;

function getDatabase(): Promise<IDBPDatabase<StHDB>> {
  if (!database) {
    database = openDB<StHDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const projects = db.createObjectStore('projects', { keyPath: 'id' });
        projects.createIndex('by-updated', 'updatedAt');
        db.createObjectStore('videos');
        db.createObjectStore('audios');
      },
    });
  }
  return database;
}

function toStored(project: Project): StoredProject {
  const { videoBlob: _videoBlob, audioBlob: _audioBlob, ...stored } = project;
  void _videoBlob;
  void _audioBlob;
  return stored;
}

export async function listProjectSummaries(): Promise<ProjectSummary[]> {
  const db = await getDatabase();
  const stored = await db.getAll('projects');
  return stored
    .map<ProjectSummary>((project) => ({
      id: project.id,
      name: project.name,
      updatedAt: project.updatedAt,
      duration: Math.max(0, project.trim.end - project.trim.start),
      thumbnail: project.thumbnail,
      audioKind: project.audio.kind,
      size: project.video.size + (project.audio.asset?.size ?? 0),
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getProjectById(id: string): Promise<Project | null> {
  const db = await getDatabase();
  const stored = await db.get('projects', id);
  if (!stored) return null;
  const [videoBlob, audioBlob] = await Promise.all([db.get('videos', id), db.get('audios', id)]);
  return {
    ...stored,
    videoBlob: videoBlob ?? undefined,
    audioBlob: audioBlob ?? undefined,
  };
}

export async function saveProject(project: Project): Promise<void> {
  const db = await getDatabase();
  await db.put('projects', toStored(project));
}

export async function saveProjectMeta(project: Project): Promise<void> {
  const db = await getDatabase();
  await db.put('projects', toStored(project));
}

export async function saveVideoBlob(id: string, blob: Blob): Promise<void> {
  const db = await getDatabase();
  await db.put('videos', blob, id);
}

export async function saveAudioBlob(id: string, blob: Blob | null): Promise<void> {
  const db = await getDatabase();
  if (blob) {
    await db.put('audios', blob, id);
  } else {
    await db.delete('audios', id);
  }
}

export async function saveMedia(id: string, bundle: MediaBundle): Promise<void> {
  const db = await getDatabase();
  const tasks: Promise<unknown>[] = [];
  if (bundle.video) tasks.push(db.put('videos', bundle.video, id));
  if (bundle.audio) tasks.push(db.put('audios', bundle.audio, id));
  await Promise.all(tasks);
}

export async function deleteProjectById(id: string): Promise<void> {
  const db = await getDatabase();
  await Promise.all([
    db.delete('projects', id),
    db.delete('videos', id),
    db.delete('audios', id),
  ]);
}

export async function duplicateProjectById(id: string): Promise<Project | null> {
  const project = await getProjectById(id);
  if (!project) return null;
  const now = Date.now();
  const copy: Project = {
    ...project,
    id: crypto.randomUUID(),
    name: `${project.name} copia`,
    createdAt: now,
    updatedAt: now,
    savedAt: now,
  };
  await saveProject(copy);
  if (project.videoBlob) await saveVideoBlob(copy.id, project.videoBlob);
  if (project.audioBlob) await saveAudioBlob(copy.id, project.audioBlob);
  return copy;
}

export interface StorageInfo {
  usage: number;
  quota: number;
  persisted: boolean;
  supported: boolean;
}

export async function getStorageInfo(): Promise<StorageInfo> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
    return { usage: 0, quota: 0, persisted: false, supported: false };
  }
  try {
    const estimate = await navigator.storage.estimate();
    const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    return {
      usage: estimate.usage ?? 0,
      quota: estimate.quota ?? 0,
      persisted,
      supported: true,
    };
  } catch {
    return { usage: 0, quota: 0, persisted: false, supported: false };
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
