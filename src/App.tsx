import { Component, type ErrorInfo, type ReactNode, useEffect, useState } from 'react';
import { HashRouter, Route, Routes, Link } from 'react-router-dom';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { SiteLayout } from './components/SiteLayout';
import { InstallProvider } from './state/InstallContext';
import { ThemeProvider } from './state/ThemeContext';
import { ToastProvider } from './state/ToastContext';
import { HomePage } from './pages/HomePage';
import { ImportPage } from './pages/ImportPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { EditorPage } from './pages/EditorPage';
import { PreviewPage } from './pages/PreviewPage';
import { ExportPage } from './pages/ExportPage';
import { NotFoundPage } from './pages/NotFoundPage';

interface BoundaryState {
  failed: boolean;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('StH no pudo continuar:', error, info.componentStack);
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="not-found">
          <span className="error-orb" aria-hidden="true">
            <TriangleAlert size={30} />
          </span>
          <span className="eyebrow">Algo se atascó</span>
          <h1>StH necesita recargar.</h1>
          <p>
            Tus proyectos siguen guardados en este iPhone. Recarga la página para volver al inicio.
          </p>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.location.reload()}
            >
              <RefreshCw size={16} />
              Recargar StH
            </button>
            <Link to="/projects" className="btn btn-secondary" onClick={() => this.setState({ failed: false })}>
              Ir a mis proyectos
            </Link>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function UpdateNotice() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const onReady = () => setReady(true);
    window.addEventListener('sth:update-ready', onReady);
    return () => window.removeEventListener('sth:update-ready', onReady);
  }, []);

  if (!ready) return null;

  return (
    <div className="update-banner" role="status">
      <span>Hay una versión nueva de StH.</span>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={() => window.dispatchEvent(new CustomEvent('sth:apply-update'))}
      >
        Actualizar
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReady(false)}>
        Ahora no
      </button>
    </div>
  );
}

export function App() {
  return (
    <AppErrorBoundary>
      <ThemeProvider>
        <HashRouter>
          <InstallProvider>
            <ToastProvider>
              <Routes>
                <Route element={<SiteLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/import" element={<ImportPage />} />
                  <Route path="/projects" element={<ProjectsPage />} />
                  <Route path="/preview/:id" element={<PreviewPage />} />
                  <Route path="/export/:id" element={<ExportPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
                <Route path="/editor/:id" element={<EditorPage />} />
              </Routes>
              <UpdateNotice />
            </ToastProvider>
          </InstallProvider>
        </HashRouter>
      </ThemeProvider>
    </AppErrorBoundary>
  );
}
