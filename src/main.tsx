import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/manrope';
import '@fontsource-variable/space-grotesk';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/pages.css';
import './styles/theme-light.css';
import { App } from './App';

const root = document.getElementById('root');

if (!root) {
  throw new Error('No se encontró el contenedor principal de StH.');
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const updateSW = registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      window.setInterval(() => {
        void registration.update();
      }, 60 * 60 * 1000);
    },
    onNeedRefresh() {
      window.dispatchEvent(new CustomEvent('sth:update-ready'));
    },
  });

  window.addEventListener('sth:apply-update', () => {
    void updateSW(true);
  });
}
