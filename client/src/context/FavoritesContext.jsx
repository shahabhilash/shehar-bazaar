import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from './AuthContext.jsx';

const FavoritesContext = createContext(null);

export function FavoritesProvider({ children }) {
  const { user } = useAuth();
  const [favorites, setFavorites] = useState([]);
  const [favoriteIds, setFavoriteIds] = useState(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refreshFavorites = useCallback(async () => {
    if (!user) {
      setFavorites([]);
      setFavoriteIds(new Set());
      setError('');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/api/favorites');
      const items = data || [];
      setFavorites(items);
      setFavoriteIds(new Set(items.map((item) => item.id)));
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load favorites.');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    refreshFavorites();
  }, [refreshFavorites]);

  function isFavorited(listingId) {
    return favoriteIds.has(listingId);
  }

  async function toggleFavorite(listing) {
    const listingId = typeof listing === 'string' ? listing : listing.id;
    const currentlyFav = favoriteIds.has(listingId);

    // Optimistic update
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (currentlyFav) next.delete(listingId);
      else next.add(listingId);
      return next;
    });

    if (currentlyFav) {
      setFavorites((prev) => prev.filter((item) => item.id !== listingId));
    } else if (typeof listing === 'object' && listing.id) {
      setFavorites((prev) => [listing, ...prev.filter((item) => item.id !== listingId)]);
    }

    try {
      if (currentlyFav) {
        await api.delete(`/api/favorites/${listingId}`);
      } else {
        await api.post(`/api/favorites/${listingId}`);
        api.post('/api/events', { listingId, type: 'favorite' }).catch(() => {});
      }
    } catch (err) {
      // Roll back on failure
      await refreshFavorites();
      throw err;
    }
  }

  return (
    <FavoritesContext.Provider
      value={{
        favorites,
        favoriteIds,
        loading,
        error,
        isFavorited,
        toggleFavorite,
        refreshFavorites,
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  const ctx = useContext(FavoritesContext);
  if (!ctx) {
    throw new Error('useFavorites must be used inside FavoritesProvider');
  }
  return ctx;
}
