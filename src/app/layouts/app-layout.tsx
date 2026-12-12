import { useEffect, useRef } from 'react';
import {
  Boxes,
  HardDrive,
  House,
  Settings2,
  ShieldCheck,
  BookOpen,
  Info,
} from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { StorageStatus } from '@/features/storage/storage-status';
import { useOffline } from '@/features/offline/offline-store';
import { cn } from '@/shared/lib/utils';

const navigation = [
  { to: '/', label: 'Overview', icon: House },
  { to: '/projects', label: 'Projects', icon: Boxes },
  { to: '/settings', label: 'Settings', icon: Settings2 },
  { to: '/getting-started', label: 'Getting started', icon: BookOpen },
  { to: '/about', label: 'About', icon: Info },
  { to: '/settings/storage', label: 'Storage', icon: HardDrive },
];

export function AppLayout() {
  const offlineStatus = useOffline((state) => state.status);
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const previousPath = useRef(pathname);

  useEffect(() => {
    if (previousPath.current !== pathname) {
      mainRef.current?.focus();
      previousPath.current = pathname;
      window.scrollTo(0, 0);
    }
  }, [pathname]);

  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="app-header">
        <NavLink to="/" className="brand" aria-label="Mindsprite home">
          <img
            src={`${import.meta.env.BASE_URL}images/mindsprite-64x64.png`}
            alt=""
            width="32"
            height="32"
          />
          <span>Mindsprite</span>
        </NavLink>
        <span className="version">v{import.meta.env.VITE_APP_VERSION}</span>
      </header>
      <aside className="app-sidebar">
        <nav
          aria-label="Main navigation"
          className="flex min-w-0 gap-1 overflow-x-auto md:flex-col"
        >
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to !== '/projects'}
              className={({ isActive }) =>
                cn('nav-item', isActive && 'nav-item-active')
              }
            >
              <Icon size={17} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-note">
          <ShieldCheck size={18} aria-hidden="true" />
          <p>
            Built for your browser.
            <br />
            <span>Your assets stay with you.</span>
          </p>
        </div>
      </aside>
      <main id="main-content" ref={mainRef} tabIndex={-1} className="app-main">
        <Outlet />
      </main>
      <footer className="app-footer">
        <span className="hidden sm:inline" title={offlineStatus}>
          {offlineStatus.startsWith('Ready')
            ? 'Offline ready'
            : 'Slice. Animate. Export.'}
        </span>
        <StorageStatus />
      </footer>
    </div>
  );
}
