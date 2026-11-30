import { probeVideoFile } from './media';
import { createProjectObject, persistNewProject } from './projects';
import type { Project } from '../types/project';

export async function projectFromVideoFile(file: File): Promise<Project> {
  const probe = await probeVideoFile(file);
  const project = createProjectObject(file, probe.asset, probe.thumbnail);
  return persistNewProject(project);
}

export async function projectFromDemo(): Promise<Project> {
  const url = new URL('demo/sth-demo.mp4', document.baseURI).href;
  let response: Response;
  try {
    response = await fetch(url, { cache: 'force-cache' });
  } catch {
    throw new Error('No se pudo descargar el clip de prueba. Revisa tu conexión e inténtalo otra vez.');
  }
  if (!response.ok) {
    throw new Error('El clip de prueba no está disponible ahora mismo. Importa tu propio video.');
  }
  const blob = await response.blob();
  const file = new File([blob], 'stH-demo.mp4', { type: 'video/mp4' });
  return projectFromVideoFile(file);
}
