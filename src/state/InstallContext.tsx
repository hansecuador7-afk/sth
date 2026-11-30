import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Download, Share, Smartphone, SquarePlus } from 'lucide-react';
import { Sheet } from '../components/Sheet';

interface InstallContextValue {
  installed: boolean;
  canPrompt: boolean;
  isIOS: boolean;
  openInstall: () => void;
  promptInstall: () => Promise<boolean>;
}

const InstallContext = createContext<InstallContextValue | null>(null);

export function useInstall(): InstallContextValue {
  const value = useContext(InstallContext);
  if (!value) throw new Error('useInstall debe usarse dentro de InstallProvider');
  return value;
}

function detectIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const userAgent = navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    navigator.standalone === true
  );
}

export function InstallProvider({ children }: { children: ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(detectStandalone);
  const [sheetOpen, setSheetOpen] = useState(false);
  const isIOS = useMemo(detectIOS, []);

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      window.__sthInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      window.__sthInstallPrompt = null;
    };
    const media = window.matchMedia('(display-mode: standalone)');
    const onDisplayChange = () => setInstalled(detectStandalone());

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    media.addEventListener?.('change', onDisplayChange);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      media.removeEventListener?.('change', onDisplayChange);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    const promptEvent = deferredPrompt ?? window.__sthInstallPrompt ?? null;
    if (!promptEvent) return false;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
        setDeferredPrompt(null);
        window.__sthInstallPrompt = null;
        return true;
      }
    } catch {
      // El navegador puede rechazar la instalación; las instrucciones siguen disponibles.
    }
    return false;
  }, [deferredPrompt]);

  const canPrompt = Boolean(
    deferredPrompt ?? (typeof window !== 'undefined' && window.__sthInstallPrompt),
  );

  const value = useMemo(
    () => ({
      installed,
      canPrompt,
      isIOS,
      openInstall: () => setSheetOpen(true),
      promptInstall,
    }),
    [installed, canPrompt, isIOS, promptInstall],
  );

  return (
    <InstallContext.Provider value={value}>
      {children}
      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Lleva StH a tu pantalla de inicio"
        subtitle="Se abre como una app, sin barra del navegador y lista para tus videos."
      >
        <div className="install-hero">
          <img src="./icons/icon-192.png" alt="" width={60} height={60} />
          <div>
            <strong>StH</strong>
            <span>Stickers animados con sonido. Todo se procesa en tu dispositivo.</span>
          </div>
        </div>

        {installed ? (
          <div className="notice notice-lime">
            <Smartphone size={17} />
            <span>
              <strong>Ya está instalada.</strong> Abre StH desde el icono de tu pantalla de inicio.
            </span>
          </div>
        ) : isIOS ? (
          <>
            <div className="install-steps">
              <div className="install-step">
                <span className="install-step-num">1</span>
                <p>
                  Abre esta página en <strong>Safari</strong> y toca el botón <strong>Compartir</strong>{' '}
                  <Share size={14} aria-hidden="true" /> de la barra inferior.
                </p>
              </div>
              <div className="install-step">
                <span className="install-step-num">2</span>
                <p>
                  Desliza y elige <strong>Añadir a pantalla de inicio</strong>{' '}
                  <SquarePlus size={14} aria-hidden="true" />.
                </p>
              </div>
              <div className="install-step">
                <span className="install-step-num">3</span>
                <p>
                  Confirma con <strong>Añadir</strong>. StH aparecerá junto a tus demás apps.
                </p>
              </div>
            </div>
            <div className="notice">
              <Smartphone size={17} />
              <span>
                En iPhone, la instalación debe hacerse desde Safari. Chrome y otros navegadores de
                iOS no permiten añadir apps web a la pantalla de inicio.
              </span>
            </div>
          </>
        ) : canPrompt ? (
          <>
            <div className="notice">
              <Download size={17} />
              <span>
                Tu navegador permite instalar StH directamente. Se abrirá en su propia ventana y
                quedará disponible sin conexión.
              </span>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => {
                void promptInstall().then((accepted) => {
                  if (accepted) setSheetOpen(false);
                });
              }}
            >
              <Download size={18} />
              Instalar ahora
            </button>
          </>
        ) : (
          <div className="install-steps">
            <div className="install-step">
              <span className="install-step-num">1</span>
              <p>
                En Chrome o Edge, abre el menú del navegador y elige{' '}
                <strong>Instalar aplicación</strong> o <strong>Añadir a pantalla de inicio</strong>.
              </p>
            </div>
            <div className="install-step">
              <span className="install-step-num">2</span>
              <p>
                En Safari de Mac, usa <strong>Archivo &gt; Añadir al Dock</strong>.
              </p>
            </div>
          </div>
        )}

        <div className="notice notice-amber">
          <Smartphone size={17} />
          <span>
            StH no instala stickers dentro de WhatsApp: esa función la controla WhatsApp. StH crea
            los archivos y te guía para usarlos con las herramientas oficiales.
          </span>
        </div>
      </Sheet>
    </InstallContext.Provider>
  );
}
