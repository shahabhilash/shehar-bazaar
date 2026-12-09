import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useFavorites } from '../context/FavoritesContext.jsx';

const desktopNavClass = ({ isActive }) =>
  `px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
    isActive
      ? 'bg-teal-50 text-teal-700'
      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
  }`;

const mobileDrawerLinkClass = ({ isActive }) =>
  `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
    isActive ? 'bg-teal-50 text-teal-700' : 'text-slate-700 hover:bg-slate-100'
  }`;

const bottomNavClass = ({ isActive }) =>
  `flex flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium transition-colors ${
    isActive ? 'text-teal-700' : 'text-slate-500'
  }`;

export default function Layout() {
  const { user, signOut } = useAuth();
  const { favoriteIds } = useFavorites();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [navQuery, setNavQuery] = useState('');
  const favCount = favoriteIds?.size || 0;

  function handleNavSearch(e) {
    e.preventDefault();
    const q = navQuery.trim();
    if (!q) return;
    setMenuOpen(false);
    navigate(`/search?q=${encodeURIComponent(q)}`);
  }

  async function handleLogout() {
    await signOut();
    setMenuOpen(false);
    navigate('/');
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white/85 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="flex items-center gap-2 text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 group"
          >
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-600 to-emerald-500 text-white flex items-center justify-center text-sm font-black shadow-xs group-hover:scale-105 transition-transform">
              SB
            </span>
            <span>
              Shehar <span className="text-teal-700">Bazaar</span>
            </span>
          </Link>

          <form onSubmit={handleNavSearch} className="hidden lg:flex items-center flex-1 max-w-xs mx-2">
            <input
              type="search"
              value={navQuery}
              onChange={(e) => setNavQuery(e.target.value)}
              placeholder="Search bikes, phones, repairs..."
              aria-label="Quick search"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </form>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 active:scale-95 transition-all"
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

          <nav className="hidden md:flex items-center gap-2">
            <NavLink to="/" end className={desktopNavClass}>
              Home
            </NavLink>
            <NavLink to="/favorites" className={desktopNavClass}>
              <span className="inline-flex items-center gap-1.5">
                Favorites
                {favCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-bold leading-none">
                    {favCount}
                  </span>
                )}
              </span>
            </NavLink>
            <NavLink to="/my-listings" className={desktopNavClass}>
              My Listings
            </NavLink>
            <Link
              to="/post"
              className="ml-1 px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 active:scale-95 transition-all shadow-xs"
            >
              + Post an Ad
            </Link>

            {user ? (
              <div className="flex items-center gap-3 ml-2 pl-3 border-l border-slate-200">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-full bg-teal-100 text-teal-800 text-xs font-bold flex items-center justify-center uppercase">
                    {user.email?.[0] || 'U'}
                  </span>
                  <span className="text-xs font-medium text-slate-600 max-w-36 truncate">
                    {user.email}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  Logout
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 ml-2 pl-3 border-l border-slate-200">
                <NavLink to="/login" className={desktopNavClass}>
                  Login
                </NavLink>
                <Link
                  to="/register"
                  className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-100 active:scale-95 transition-all"
                >
                  Register
                </Link>
              </div>
            )}
          </nav>
        </div>

        {menuOpen && (
          <nav className="animate-fade-up md:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-col gap-1.5 shadow-md">
            <NavLink to="/" end onClick={() => setMenuOpen(false)} className={mobileDrawerLinkClass}>
              Home
            </NavLink>
            <NavLink to="/favorites" onClick={() => setMenuOpen(false)} className={mobileDrawerLinkClass}>
              Favorites {favCount > 0 ? `(${favCount})` : ''}
            </NavLink>
            <NavLink to="/my-listings" onClick={() => setMenuOpen(false)} className={mobileDrawerLinkClass}>
              My Listings
            </NavLink>
            <Link
              to="/post"
              onClick={() => setMenuOpen(false)}
              className="mt-1 inline-block text-center px-3.5 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold"
            >
              + Post an Ad
            </Link>
            <div className="mt-2 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-3">
              {user ? (
                <>
                  <span className="text-xs text-slate-500 truncate">{user.email}</span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="text-sm font-semibold text-red-600 cursor-pointer"
                  >
                    Logout
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-4">
                  <NavLink to="/login" onClick={() => setMenuOpen(false)} className={mobileDrawerLinkClass}>
                    Login
                  </NavLink>
                  <NavLink to="/register" onClick={() => setMenuOpen(false)} className={mobileDrawerLinkClass}>
                    Register
                  </NavLink>
                </div>
              )}
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-8 pb-24 md:pb-10">
        <Outlet />
      </main>

      <footer className="hidden md:block border-t border-slate-200/80 bg-white py-5 text-center text-xs text-slate-500">
        Shehar Bazaar &mdash; Local classifieds marketplace across Indian cities
      </footer>

      {/* Mobile sticky bottom navigation bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 h-16 px-1"
      >
        <NavLink to="/" end className={bottomNavClass}>
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.9} d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" />
          </svg>
          <span>Home</span>
        </NavLink>
        <NavLink to="/favorites" className={bottomNavClass}>
          <div className="relative">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.9} d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
            {favCount > 0 && (
              <span className="absolute -top-1 -right-2 px-1 min-w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                {favCount}
              </span>
            )}
          </div>
          <span>Saved</span>
        </NavLink>
        <NavLink to="/post" className={bottomNavClass}>
          <svg className="w-5 h-5 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 4v16m8-8H4" />
          </svg>
          <span className="text-teal-700 font-semibold">Sell</span>
        </NavLink>
        <NavLink to="/my-listings" className={bottomNavClass}>
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.9} d="M4 6h16M4 12h16M4 18h10" />
          </svg>
          <span>My Ads</span>
        </NavLink>
      </nav>
    </div>
  );
}
