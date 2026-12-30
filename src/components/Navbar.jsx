import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import Avatar from './Avatar';
import { useAuth } from '../hooks/useAuth';

const NAV_ITEMS = [
  { to: '/', label: 'Focus', end: true },
  { to: '/analytics', label: 'Analytics' },
  { to: '/history', label: 'History' },
  { to: '/profile', label: 'Profile' },
];

export default function Navbar() {
  const { user, profile } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const displayName = profile?.displayName || user?.displayName || 'Account';
  const photoURL = profile?.photoURL || user?.photoURL || '';
  const avatarColor = profile?.avatarColor || '#B8D4EA';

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
          {NAV_ITEMS.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="nav-right">
          <Link to="/profile" className="nav-avatar-btn" aria-label="Open profile">
            <Avatar name={displayName} photoURL={photoURL} color={avatarColor} size="sm" />
          </Link>

          <button
            type="button"
            className="mobile-menu-toggle"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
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
        {NAV_ITEMS.map(({ to, label, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMenuOpen(false)}
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            {label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
