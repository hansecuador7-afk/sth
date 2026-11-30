import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { projectFromDemo, projectFromVideoFile } from '../lib/import';
import { useToast } from '../state/ToastContext';

export function useVideoImport() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const toast = useToast();
  const activeRef = useRef(false);

  const importFile = useCallback(
    async (file: File) => {
      if (activeRef.current) return;
      activeRef.current = true;
      setBusy(true);
      setError(null);
      try {
        const project = await projectFromVideoFile(file);
        toast.push('Proyecto creado. Ahora recorta y ajusta el audio.');
        navigate(`/editor/${project.id}`);
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : 'No se pudo importar el video. Inténtalo con otro archivo.';
        setError(message);
      } finally {
        activeRef.current = false;
        setBusy(false);
      }
    },
    [navigate, toast],
  );

  const importDemo = useCallback(async () => {
    if (activeRef.current) return;
    activeRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const project = await projectFromDemo();
      toast.push('Clip de prueba listo. Prueba a recortarlo y cambiarle el audio.');
      navigate(`/editor/${project.id}`);
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : 'No se pudo cargar el clip de prueba.';
      setError(message);
    } finally {
      activeRef.current = false;
      setBusy(false);
    }
  }, [navigate, toast]);

  return { busy, error, setError, importFile, importDemo };
}
