import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Icon from '../components/Icons';

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <Sidebar open={open} onNavigate={() => setOpen(false)} />
      <div className={`scrim${open ? ' open' : ''}`} onClick={() => setOpen(false)} />
      <div>
        <header className="topbar">
          <button type="button" aria-label="Open navigation" aria-expanded={open} onClick={() => setOpen(true)}><Icon name="menu" /></button>
          <strong>Finance Dashboard</strong>
        </header>
        <main className="main" id="main" tabIndex={-1}><Outlet /></main>
      </div>
    </div>
  );
}
