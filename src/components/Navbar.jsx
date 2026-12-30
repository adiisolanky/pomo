import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { LayoutDashboard, BarChart3, History, User, Menu, X } from 'lucide-react';
import Avatar from './Avatar';
import { useAuth } from '../hooks/useAuth';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/history', label: 'History', icon: History },
  { to: '/profile', label: 'Profile', icon: User },
];

export default function Navbar() {
  const { user, profile } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const displayName = profile?.displayName || user?.displayName || 'Account';
  const photoURL = profile?.photoURL || user?.photoURL || '';
  const avatarColor = profile?.avatarColor || '#B8A5FF';

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand-mark" aria-label="Parallel home">
          <span className="brand-bars" aria-hidden="true">
            <span />
            <span />
          </span>
          <span>Parallel</span>
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <Icon size={15} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="nav-right">
          <Link to="/profile" className="nav-avatar-btn" aria-label="Open profile">
            <Avatar name={displayName} photoURL={photoURL} color={avatarColor} size="sm" />
            <span className="nav-avatar-name">{displayName}</span>
          </Link>

          <button
            type="button"
            className="mobile-menu-toggle"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      <nav
        className={`mobile-nav-drawer ${menuOpen ? 'open' : ''}`}
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMenuOpen(false)}
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <Icon size={16} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
