import { Helmet } from 'react-helmet-async';
import { useFavorites } from '../context/FavoritesContext.jsx';
import ListingGrid from '../components/ListingGrid.jsx';

export default function FavoritesPage() {
  const { favorites, loading, error } = useFavorites();

  return (
    <>
      <Helmet>
        <title>Favorites | Shehar Bazaar</title>
      </Helmet>

      <div className="animate-fade-up mb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Favorites</h1>
        <p className="mt-1 text-sm text-slate-600">
          Ads you have saved for later.
        </p>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      <ListingGrid
        listings={favorites}
        loading={loading}
        skeletonCount={4}
        emptyMessage="No saved favorites yet. Tap the heart on any listing to save it!"
      />
    </>
  );
}
