import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useFavorites } from '../context/FavoritesContext.jsx';

export default function FavoriteButton({ listing, className = '' }) {
  const { user } = useAuth();
  const { isFavorited, toggleFavorite } = useFavorites();
  const navigate = useNavigate();
  const location = useLocation();
  const [popping, setPopping] = useState(false);

  const listingId = typeof listing === 'string' ? listing : listing?.id;
  const saved = listingId ? isFavorited(listingId) : false;

  async function handleClick(e) {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      navigate('/login', { state: { from: location } });
      return;
    }

    setPopping(true);
    setTimeout(() => setPopping(false), 360);

    try {
      await toggleFavorite(listing);
    } catch {
      // Context handles rollback
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={saved ? 'Remove from favorites' : 'Save to favorites'}
      title={saved ? 'Remove from favorites' : 'Save to favorites'}
      className={`p-2 rounded-full bg-white/90 backdrop-blur-xs hover:bg-white shadow-sm border border-slate-200/80 transition-all active:scale-90 cursor-pointer ${
        saved ? 'text-rose-600 border-rose-200' : 'text-slate-500 hover:text-rose-500'
      } ${popping ? 'animate-heart-pop' : ''} ${className}`}
    >
      <svg
        className="w-4 h-4"
        viewBox="0 0 24 24"
        fill={saved ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={2}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
        />
      </svg>
    </button>
  );
}
