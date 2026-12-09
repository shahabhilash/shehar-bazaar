import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const navLinkClass = ({ isActive }) =>
  `text-sm font-medium transition-colors ${
    isActive ? 'text-teal-700' : 'text-slate-600 hover:text-slate-900'
  }`;

export default function Layout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleLogout() {
    await signOut();
    setMenuOpen(false);
    navigate('/');
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="text-xl font-bold tracking-tight text-teal-700">
            Shehar Bazaar
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Toggle navigation menu"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {menuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>

          <nav className="hidden md:flex items-center gap-6">
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/favorites" className={navLinkClass}>
              Favorites
            </NavLink>
            <NavLink to="/my-listings" className={navLinkClass}>
              My Listings
            </NavLink>
            <Link
              to="/post-ad"
              className="px-3.5 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition-colors"
            >
              Post an Ad
            </Link>

            {user ? (
              <div className="flex items-center gap-3 pl-3 border-l border-slate-200">
                <span className="text-xs text-slate-500 max-w-40 truncate">{user.email}</span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-sm font-medium text-slate-700 hover:text-red-600 transition-colors cursor-pointer"
                >
                  Logout
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-4 pl-3 border-l border-slate-200">
                <NavLink to="/login" className={navLinkClass}>
                  Login
                </NavLink>
                <Link
                  to="/register"
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Register
                </Link>
              </div>
            )}
          </nav>
        </div>

        {menuOpen && (
          <nav className="md:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-col gap-3">
            <NavLink to="/" end onClick={() => setMenuOpen(false)} className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/favorites" onClick={() => setMenuOpen(false)} className={navLinkClass}>
              Favorites
            </NavLink>
            <NavLink to="/my-listings" onClick={() => setMenuOpen(false)} className={navLinkClass}>
              My Listings
            </NavLink>
            <Link
              to="/post-ad"
              onClick={() => setMenuOpen(false)}
              className="inline-block text-center px-3.5 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium"
            >
              Post an Ad
            </Link>
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
              {user ? (
                <>
                  <span className="text-xs text-slate-500 truncate">{user.email}</span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="text-sm font-medium text-red-600 cursor-pointer"
                  >
                    Logout
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-4">
                  <NavLink to="/login" onClick={() => setMenuOpen(false)} className={navLinkClass}>
                    Login
                  </NavLink>
                  <NavLink to="/register" onClick={() => setMenuOpen(false)} className={navLinkClass}>
                    Register
                  </NavLink>
                </div>
              )}
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
