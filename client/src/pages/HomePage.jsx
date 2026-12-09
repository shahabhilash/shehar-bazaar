import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import ListingGrid from '../components/ListingGrid.jsx';
import RecommendationRow from '../components/RecommendationRow.jsx';

export default function HomePage() {
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [cities, setCities] = useState([]);
  const [latest, setLatest] = useState([]);
  const [trendingCity, setTrendingCity] = useState(null);
  const [trending, setTrending] = useState([]);
  const [trendingLoading, setTrendingLoading] = useState(true);
  const [selectedCity, setSelectedCity] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setError('');

    Promise.all([
      api.get('/api/categories'),
      api.get('/api/locations/cities'),
      api.get('/api/listings', { params: { sort: 'newest', limit: 8 } }),
    ])
      .then(([catRes, cityRes, listRes]) => {
        if (!active) return;
        const loadedCities = cityRes.data || [];
        setCategories(catRes.data || []);
        setCities(loadedCities);
        setLatest(listRes.data.items || []);

        const defaultCity =
          loadedCities.find((c) => c.slug === 'indore') || loadedCities[0] || null;
        if (defaultCity) {
          setTrendingCity(defaultCity);
          return api
            .get('/api/recommendations/trending', {
              params: { city: defaultCity.slug, limit: 4 },
            })
            .then((trendRes) => {
              if (active) setTrending(trendRes.data.items || []);
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.error || 'Unable to load marketplace data.');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setTrendingLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  function handleCitySelect(slug) {
    setSelectedCity(slug);
    if (slug) {
      navigate(`/city/${slug}`);
    }
  }

  return (
    <>
      <Helmet>
        <title>Shehar Bazaar | Buy & Sell Locally in India</title>
      </Helmet>

      <section className="bg-gradient-to-r from-teal-700 to-teal-600 text-white rounded-2xl p-6 sm:p-8 mb-8 shadow-sm">
        <div className="max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Buy & sell across your city
          </h1>
          <p className="mt-2 text-sm sm:text-base text-teal-100">
            Browse local deals on bikes, electronics, furniture, real estate, and services.
          </p>

          <div className="mt-5 flex flex-col sm:flex-row gap-3">
            <select
              aria-label="Pick a city"
              value={selectedCity}
              onChange={(e) => handleCitySelect(e.target.value)}
              className="rounded-lg bg-white text-slate-900 px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-teal-300 sm:w-72"
            >
              <option value="">Choose a city...</option>
              {cities.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>

            <Link
              to="/post"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-amber-400 text-slate-900 text-sm font-semibold hover:bg-amber-300 transition-colors"
            >
              + Post an Ad
            </Link>
          </div>

          {cities.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {cities.slice(0, 6).map((c) => (
                <Link
                  key={c.id}
                  to={`/city/${c.slug}`}
                  className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-medium transition-colors"
                >
                  {c.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="text-lg font-bold text-slate-900 mb-4">Browse by Category</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="bg-white border border-slate-200 rounded-xl p-4 hover:border-teal-400 hover:shadow-xs transition-all"
            >
              <Link
                to={`/category/${cat.slug}`}
                className="font-semibold text-sm text-slate-900 hover:text-teal-700 block"
              >
                {cat.name}
              </Link>
              <div className="mt-2 flex flex-col gap-1">
                {(cat.subcategories || []).map((sub) => (
                  <Link
                    key={sub.id}
                    to={`/category/${cat.slug}?subcategory=${sub.slug}`}
                    className="text-xs text-slate-500 hover:text-teal-700"
                  >
                    {sub.name}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900">Latest Listings</h2>
        </div>
        {error ? (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        ) : (
          <ListingGrid listings={latest} loading={loading} skeletonCount={8} />
        )}
      </section>

      {trendingCity && (
        <RecommendationRow
          title={`Trending in ${trendingCity.name}`}
          listings={trending}
          loading={trendingLoading}
          viewAllTo={`/city/${trendingCity.slug}`}
          skeletonCount={4}
        />
      )}
    </>
  );
}
