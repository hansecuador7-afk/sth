import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { ShieldCheck, Smartphone } from 'lucide-react';
import { AppHeader, BottomNav } from './AppChrome';
import { Sheet } from './Sheet';
import { useInstall } from '../state/InstallContext';

function PrivacySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Tu video no sale de tu iPhone"
      subtitle="StH funciona en el navegador y guarda tus proyectos en el dispositivo."
    >
      <div className="notice notice-lime">
        <ShieldCheck size={17} />
        <span>
          <strong>Sin subidas.</strong> El video, el audio y los stickers se procesan localmente con
          WebAssembly. No hay servidor de StH que reciba tus archivos.
        </span>
      </div>
      <div className="notice">
        <Smartphone size={17} />
        <span>
          <strong>Guardado local.</strong> Los proyectos viven en IndexedDB dentro de Safari. Si
          borras los datos del sitio, desinstalas la app o iOS libera espacio, pueden desaparecer.
          Descarga los stickers que quieras conservar.
        </span>
      </div>
      <div className="notice">
        <ShieldCheck size={17} />
        <span>
          <strong>Sin cuentas ni analítica.</strong> StH no pide registro, no usa cookies de
          seguimiento y no incluye publicidad. GitHub Pages puede registrar la petición de la página
          como cualquier sitio web; tus videos nunca forman parte de esa petición.
        </span>
      </div>
      <div className="notice">
        <ShieldCheck size={17} />
        <span>
          <strong>Tú decides qué compartir.</strong> Solo cuando pulsas Descargar o Compartir se
          crea un archivo y sale del navegador. WhatsApp y las demás apps aplican sus propias
          políticas cuando reciben ese archivo.
        </span>
      </div>
    </Sheet>
  );
}

function SiteFooter({ onPrivacy, compact }: { onPrivacy: () => void; compact: boolean }) {
  const { openInstall } = useInstall();
  return (
    <footer className={`site-footer container${compact ? ' is-compact' : ''}`}>
      <span>StH · Hecho para iPhone, sin subir tus videos.</span>
      <div className="site-footer-links">
        <button type="button" onClick={openInstall}>
          Instalar
        </button>
        <button type="button" onClick={onPrivacy}>
          Privacidad
        </button>
        <a href="https://faq.whatsapp.com/1056840314992666?cms_platform=iphone&lang=en" target="_blank" rel="noreferrer">
          Ayuda de WhatsApp
        </a>
      </div>
    </footer>
  );
}

export function SiteLayout() {
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const location = useLocation();
  const focusedFlow =
    location.pathname.startsWith('/preview/') || location.pathname.startsWith('/export/');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.pathname]);

  return (
    <>
      <AppHeader />
      <main className="container">
        <Outlet />
      </main>
      <SiteFooter onPrivacy={() => setPrivacyOpen(true)} compact={focusedFlow} />
      {focusedFlow ? null : <BottomNav />}
      <PrivacySheet open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </>
  );
}
