import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import ListingGrid from '../components/ListingGrid.jsx';
import RecommendationRow from '../components/RecommendationRow.jsx';

const CATEGORY_ICONS = {
  vehicles: (
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M5 17h14M6 12l2-5h8l2 5M7.5 17a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm9 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3z" />
  ),
  electronics: (
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 17h6m-7 3h8a2 2 0 002-2V6a2 2 0 00-2-2H8a2 2 0 00-2 2v12a2 2 0 002 2z" />
  ),
  'real-estate': (
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" />
  ),
  services: (
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
  ),
  furniture: (
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 12V7a2 2 0 012-2h12a2 2 0 012 2v5m-16 0h16v5H4v-5zm2 5v2m12-2v2" />
  ),
};

export default function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [categories, setCategories] = useState([]);
  const [cities, setCities] = useState([]);
  const [latest, setLatest] = useState([]);
  const [forYou, setForYou] = useState([]);
  const [forYouLoading, setForYouLoading] = useState(false);
  const [trendingCity, setTrendingCity] = useState(null);
  const [trending, setTrending] = useState([]);
  const [trendingLoading, setTrendingLoading] = useState(true);
  const [selectedCity, setSelectedCity] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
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

  function handleSearchSubmit(e) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    navigate(`/search?q=${encodeURIComponent(q)}`);
  }

  useEffect(() => {
    if (!user) {
      setForYou([]);
      return;
    }

    let active = true;
    setForYouLoading(true);
    api
      .get('/api/recommendations/for-you', { params: { limit: 4 } })
      .then((res) => {
        if (active) setForYou(res.data.items || []);
      })
      .catch(() => {
        if (active) setForYou([]);
      })
      .finally(() => {
        if (active) setForYouLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id]);

  return (
    <>
      <Helmet>
        <title>Shehar Bazaar | Buy & Sell Locally in India</title>
      </Helmet>

      <section className="animate-fade-up relative overflow-hidden bg-gradient-to-br from-teal-800 via-teal-700 to-emerald-600 text-white rounded-3xl p-6 sm:p-10 mb-8 shadow-md">
        <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-20 right-1/4 w-56 h-56 rounded-full bg-amber-300/10 blur-2xl" />

        <div className="relative max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-xs text-xs font-semibold tracking-wide text-teal-50 mb-3">
            Hyperlocal Classifieds &bull; India
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Buy &amp; sell across your city
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-teal-50/90 max-w-xl">
            Discover verified local deals on bikes, cars, electronics, tutoring, rentals, and furniture right in your neighbourhood.
          </p>

          <form onSubmit={handleSearchSubmit} className="mt-6 flex flex-col sm:flex-row gap-2.5">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder='Search "bullet", "scooty", "ac repair", "iphone"...'
              aria-label="Search listings"
              className="flex-1 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 px-4 py-3 text-sm font-medium shadow-sm focus:outline-none focus:ring-2 focus:ring-amber-300"
            />
            <button
              type="submit"
              className="px-5 py-3 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 active:scale-95 transition-all shadow-sm cursor-pointer"
            >
              Search
            </button>
          </form>

          <div className="mt-3 flex flex-col sm:flex-row gap-3">
            <select
              aria-label="Pick a city"
              value={selectedCity}
              onChange={(e) => handleCitySelect(e.target.value)}
              className="rounded-xl bg-white text-slate-900 px-4 py-3 text-sm font-semibold shadow-sm focus:outline-none focus:ring-2 focus:ring-amber-300 sm:w-72 cursor-pointer"
            >
              <option value="">Choose a city to explore...</option>
              {cities.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>

            <Link
              to="/post"
              className="inline-flex items-center justify-center px-6 py-3 rounded-xl bg-amber-400 text-slate-950 text-sm font-bold hover:bg-amber-300 active:scale-95 transition-all shadow-sm"
            >
              + Post an Ad
            </Link>
          </div>

          {cities.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="text-xs text-teal-100/80 font-medium mr-1">Popular:</span>
              {cities.slice(0, 6).map((c) => (
                <Link
                  key={c.id}
                  to={`/city/${c.slug}`}
                  className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 hover:-translate-y-0.5 text-xs font-medium transition-all"
                >
                  {c.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="mb-10 animate-fade-up">
        <div className="flex items-center gap-2 mb-4">
          <span className="w-1.5 h-6 rounded-full bg-teal-600" />
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">Browse by Category</h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          {categories.map((cat, idx) => (
            <div
              key={cat.id}
              style={{ animationDelay: `${idx * 45}ms` }}
              className="animate-fade-up bg-white border border-slate-200/90 rounded-2xl p-4 hover:-translate-y-1 hover:border-teal-300 hover:shadow-md transition-all duration-200"
            >
              <Link to={`/category/${cat.slug}`} className="group block">
                <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center mb-2.5 group-hover:bg-teal-600 group-hover:text-white transition-colors">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    {CATEGORY_ICONS[cat.slug] || CATEGORY_ICONS.services}
                  </svg>
                </div>
                <span className="font-bold text-sm text-slate-900 group-hover:text-teal-700 transition-colors block">
                  {cat.name}
                </span>
              </Link>
              <div className="mt-2 flex flex-col gap-1">
                {(cat.subcategories || []).map((sub) => (
                  <Link
                    key={sub.id}
                    to={`/category/${cat.slug}?subcategory=${sub.slug}`}
                    className="text-xs text-slate-500 hover:text-teal-700 transition-colors"
                  >
                    {sub.name}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="animate-fade-up">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-6 rounded-full bg-teal-600" />
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">Latest Listings</h2>
          </div>
        </div>
        {error ? (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        ) : (
          <ListingGrid listings={latest} loading={loading} skeletonCount={8} />
        )}
      </section>

      {user && (
        <RecommendationRow
          title="Recommended for you"
          listings={forYou}
          loading={forYouLoading}
          skeletonCount={4}
        />
      )}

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
