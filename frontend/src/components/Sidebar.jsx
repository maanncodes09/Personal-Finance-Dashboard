import { NavLink, useNavigate } from 'react-router-dom';
import Icon from './Icons';
import { useAuth } from '../context/AuthContext';

export const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/transactions', label: 'Transactions', icon: 'transactions' },
  { to: '/budgets', label: 'Budgets', icon: 'budgets' },
  { to: '/goals', label: 'Savings Goals', icon: 'goals' },
  { to: '/analytics', label: 'Analytics', icon: 'analytics' },
  { to: '/reports', label: 'Reports', icon: 'reports' },
];

export default function Sidebar({ open, onNavigate }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <aside className={`sidebar${open ? ' open' : ''}`} aria-label="Main navigation">
      <div className="auth-brand"><span className="brand-mark" /> Finance Dashboard</div>
      <nav className="nav">
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} onClick={onNavigate}>
            <Icon name={item.icon} /> {item.label}
          </NavLink>
        ))}
        <button type="button" className="nav-logout" onClick={handleLogout}>
          <Icon name="logout" /> Logout
        </button>
      </nav>
      <div className="user-chip"><strong>{user?.name}</strong>{user?.email}</div>
    </aside>
  );
}
