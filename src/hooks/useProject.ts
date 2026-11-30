import { useCallback, useEffect, useState } from 'react';
import { getProjectById } from '../lib/db';
import type { Project } from '../types/project';

export function useProject(projectId: string | undefined) {
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!projectId) {
      setProject(null);
      setError('No encontramos ese proyecto.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const stored = await getProjectById(projectId);
      if (!stored) {
        setProject(null);
        setError('Este proyecto ya no existe. Puede que lo hayas borrado o que iOS haya liberado el almacenamiento.');
      } else {
        setProject(stored);
      }
    } catch {
      setProject(null);
      setError('No se pudo abrir el proyecto. Recarga la página e inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  return { project, setProject, loading, error, reload: load };
}
