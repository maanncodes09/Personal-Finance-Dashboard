import { NavLink, Outlet } from 'react-router-dom';

export const TOOLS = [
  { to: '/tools/what-if', label: 'What-if simulator' },
  { to: '/tools/challenges', label: 'No-spend challenges' },
  { to: '/tools/subscriptions', label: 'Subscriptions and bills' },
  { to: '/tools/purchase', label: 'Purchase check' },
  { to: '/tools/forecast', label: 'Cash-flow forecast' },
  { to: '/tools/heatmap', label: 'Spending calendar' },
];

export default function ToolsLayout() {
  return (
    <>
      <nav className="pills tabs tools-nav" aria-label="Planning tools">
        {TOOLS.map((t) => <NavLink key={t.to} to={t.to} className={({ isActive }) => `pill${isActive ? ' on' : ''}`}>{t.label}</NavLink>)}
      </nav>
      <Outlet />
    </>
  );
}
