import { NavLink, Link } from 'react-router-dom';
import { FolderOpen, Download, Moon, Sun } from 'lucide-react';
import { useInstall } from '../state/InstallContext';
import { useTheme } from '../state/ThemeContext';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="brand" aria-label="StH, inicio">
      <img className="brand-icon" src="./icons/icon-192.png" alt="" width={40} height={40} />
      <span className="brand-name">
        St<span>H</span>
      </span>
      {!compact ? <span className="brand-tag">Sound stickers</span> : null}
    </Link>
  );
}

export function AppHeader() {
  const { installed, openInstall } = useInstall();
  const { theme, toggleTheme } = useTheme();
  const toLight = theme === 'dark';

  return (
    <header className="app-header">
      <div className="container app-header-inner">
        <Brand />
        <div className="header-actions">
          {!installed ? (
            <button type="button" className="install-chip" onClick={openInstall}>
              <Download size={15} />
              <span>Instalar</span>
            </button>
          ) : null}
          <button
            type="button"
            className="icon-btn theme-toggle"
            onClick={toggleTheme}
            aria-label={toLight ? 'Cambiar al tema claro' : 'Cambiar al tema oscuro'}
            title={toLight ? 'Tema claro' : 'Tema oscuro'}
          >
            {toLight ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <NavLink
            to="/projects"
            className={({ isActive }) => `icon-btn${isActive ? ' is-active' : ''}`}
            aria-label="Mis proyectos"
            title="Mis proyectos"
          >
            <FolderOpen size={18} />
          </NavLink>
        </div>
      </div>
    </header>
  );
}

export function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Navegación principal">
      <div className="bottom-nav-inner">
        <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 10.5 12 3l9 7.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M5 9.5V21h14V9.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Inicio
        </NavLink>
        <Link to="/import" className="nav-create" aria-label="Crear un sticker">
          <svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
            <path d="M12 5v14M5 12h14" strokeLinecap="round" />
          </svg>
        </Link>
        <NavLink
          to="/projects"
          className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
        >
          <FolderOpen size={21} aria-hidden="true" />
          Proyectos
        </NavLink>
      </div>
    </nav>
  );
}
