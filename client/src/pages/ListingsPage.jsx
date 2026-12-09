import { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import Breadcrumbs from '../components/Breadcrumbs.jsx';
import ListingGrid from '../components/ListingGrid.jsx';
import RecommendationRow from '../components/RecommendationRow.jsx';
import NotFoundPage from './NotFoundPage.jsx';

export default function ListingsPage() {
  const { category, city } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const qParam = searchParams.get('q') || '';
  const subcategory = searchParams.get('subcategory') || '';
  const minPriceParam = searchParams.get('minPrice') || '';
  const maxPriceParam = searchParams.get('maxPrice') || '';
  const sort = searchParams.get('sort') || (qParam ? 'relevance' : 'newest');
  const page = Math.max(1, Number(searchParams.get('page') || 1));

  const [minInput, setMinInput] = useState(minPriceParam);
  const [maxInput, setMaxInput] = useState(maxPriceParam);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [categories, setCategories] = useState([]);
  const [cities, setCities] = useState([]);
  const [listings, setListings] = useState([]);
  const [meta, setMeta] = useState({ city: null, category: null, subcategory: null });
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [trending, setTrending] = useState([]);
  const [trendingLoading, setTrendingLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setMinInput(minPriceParam);
    setMaxInput(maxPriceParam);
  }, [minPriceParam, maxPriceParam]);

  useEffect(() => {
    Promise.all([api.get('/api/categories'), api.get('/api/locations/cities')])
      .then(([catRes, cityRes]) => {
        setCategories(catRes.data || []);
        setCities(cityRes.data || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setNotFound(false);

    api
      .get('/api/listings', {
        params: {
          q: qParam || undefined,
          category: category || undefined,
          city: city || undefined,
          subcategory: subcategory || undefined,
          minPrice: minPriceParam || undefined,
          maxPrice: maxPriceParam || undefined,
          sort,
          page,
          limit: 12,
        },
      })
      .then((res) => {
        if (!active) return;
        setListings(res.data.items || []);
        setTotal(res.data.total || 0);
        setTotalPages(res.data.totalPages || 1);
        setMeta(res.data.meta || {});
      })
      .catch((err) => {
        if (!active) return;
        if (err.response?.status === 404) {
          setNotFound(true);
        } else {
          setError(err.response?.data?.error || 'Failed to load listings.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [qParam, category, city, subcategory, minPriceParam, maxPriceParam, sort, page]);

  useEffect(() => {
    if (!city) {
      setTrending([]);
      return;
    }

    let active = true;
    setTrendingLoading(true);
    api
      .get('/api/recommendations/trending', { params: { city, limit: 4 } })
      .then((res) => {
        if (active) setTrending(res.data.items || []);
      })
      .catch(() => {
        if (active) setTrending([]);
      })
      .finally(() => {
        if (active) setTrendingLoading(false);
      });

    return () => {
      active = false;
    };
  }, [city]);

  const subcategoryOptions = useMemo(() => {
    if (category) {
      const parent = categories.find((c) => c.slug === category);
      return parent?.subcategories || [];
    }
    return categories.flatMap((c) =>
      (c.subcategories || []).map((s) => ({ ...s, groupName: c.name }))
    );
  }, [categories, category]);

  function updateParams(updates, resetPage = true) {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, val]) => {
      if (val === '' || val === null || val === undefined) {
        next.delete(key);
      } else {
        next.set(key, String(val));
      }
    });
    if (resetPage) {
      next.delete('page');
    }
    setSearchParams(next);
  }

  function handlePriceSubmit(e) {
    e.preventDefault();
    const min = minInput.trim();
    const max = maxInput.trim();
    if (min !== '' && max !== '' && Number(min) > Number(max)) {
      setError('Min price cannot be greater than max price.');
      return;
    }
    setError('');
    updateParams({
      minPrice: min,
      maxPrice: max,
    });
  }

  function handleResetFilters() {
    setMinInput('');
    setMaxInput('');
    setError('');
    setSearchParams({});
  }

  if (notFound) {
    return (
      <NotFoundPage
        title="Category or City Not Found"
        message="We could not find that city or category on Shehar Bazaar."
      />
    );
  }

  const cityName = meta.city?.name || (city ? city.replace(/-/g, ' ') : '');
  const categoryName = meta.category?.name || (category ? category.replace(/-/g, ' ') : '');
  const subName = meta.subcategory?.name || '';

  const subjectLabel = qParam
    ? `Search "${qParam}"`
    : subName
      ? `Used ${subName}`
      : categoryName || 'Classifieds';
  const pageHeading = cityName ? `${subjectLabel} in ${cityName}` : subjectLabel;
  const pageTitle = `${pageHeading} | Shehar Bazaar`;

  const breadcrumbs = [{ label: 'Home', to: '/' }];
  if (qParam) {
    breadcrumbs.push({ label: `Search: ${qParam}` });
  } else if (cityName && categoryName) {
    breadcrumbs.push({ label: cityName, to: `/city/${city}` });
    breadcrumbs.push({ label: categoryName, to: `/city/${city}/${category}` });
  } else if (cityName) {
    breadcrumbs.push({ label: cityName, to: `/city/${city}` });
  } else if (categoryName) {
    breadcrumbs.push({ label: categoryName, to: `/category/${category}` });
  }
  if (subName) {
    breadcrumbs.push({ label: subName });
  }

  function handleCitySwitch(nextCity) {
    if (!nextCity) {
      navigate(category ? `/category/${category}` : '/');
      return;
    }
    navigate(category ? `/city/${nextCity}/${category}` : `/city/${nextCity}`);
  }

  const hasActiveFilters = Boolean(
    subcategory || minPriceParam || maxPriceParam || sort !== 'newest'
  );

  return (
    <>
      <Helmet>
        <title>{pageTitle}</title>
      </Helmet>

      <Breadcrumbs items={breadcrumbs} />

      <div className="animate-fade-up flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 capitalize tracking-tight">
            {pageHeading}
          </h1>
          {!loading && (
            <p className="text-sm text-slate-500 mt-1">
              {total} {total === 1 ? 'listing' : 'listings'} available
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setFiltersOpen((prev) => !prev)}
          className="sm:hidden inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 active:scale-95 transition-all self-start"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h18M6 12h12m-9 8h6" />
          </svg>
          {filtersOpen ? 'Hide Filters' : 'Filters & Sort'}
          {hasActiveFilters && <span className="w-2 h-2 rounded-full bg-teal-600" />}
        </button>
      </div>

      {categories.length > 0 && (
        <div className="mb-5 flex items-center gap-2 overflow-x-auto pb-1">
          {city && (
            <Link
              to={`/city/${city}`}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                !category
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-teal-300 hover:text-teal-700'
              }`}
            >
              All in {cityName}
            </Link>
          )}
          {categories.map((cat) => {
            const target = city ? `/city/${city}/${cat.slug}` : `/category/${cat.slug}`;
            const active = category === cat.slug;
            return (
              <Link
                key={cat.id}
                to={target}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                  active
                    ? 'bg-teal-600 text-white border-teal-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-teal-300 hover:text-teal-700'
                }`}
              >
                {cat.name}
              </Link>
            );
          })}
        </div>
      )}

      <div
        className={`${
          filtersOpen ? 'block animate-fade-up' : 'hidden'
        } sm:block bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 mb-6 shadow-xs`}
      >
        <div className="flex flex-col lg:flex-row lg:items-end gap-3 justify-between">
          <form
            onSubmit={handlePriceSubmit}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 flex-1"
          >
            <div>
              <label
                htmlFor="filter-sub"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Subcategory
              </label>
              <select
                id="filter-sub"
                value={subcategory}
                onChange={(e) => updateParams({ subcategory: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="">All subcategories</option>
                {subcategoryOptions.map((sub) => (
                  <option key={sub.id} value={sub.slug}>
                    {sub.groupName ? `${sub.groupName} — ${sub.name}` : sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-min"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Min Price (₹)
              </label>
              <input
                id="filter-min"
                type="number"
                min="0"
                value={minInput}
                onChange={(e) => setMinInput(e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="filter-max"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Max Price (₹)
              </label>
              <input
                id="filter-max"
                type="number"
                min="0"
                value={maxInput}
                onChange={(e) => setMaxInput(e.target.value)}
                placeholder="Any"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 active:scale-95 transition-all cursor-pointer"
              >
                Apply
              </button>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:w-80">
            <div>
              <label htmlFor="city-switch" className="block text-xs font-semibold text-slate-600 mb-1">
                City
              </label>
              <select
                id="city-switch"
                value={city || ''}
                onChange={(e) => handleCitySwitch(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="">{category ? 'All cities' : 'Choose city...'}</option>
                {cities.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sort-select" className="block text-xs font-semibold text-slate-600 mb-1">
                Sort by
              </label>
              <select
                id="sort-select"
                value={sort}
                onChange={(e) => updateParams({ sort: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                {qParam && <option value="relevance">Best match (AI)</option>}
                <option value="newest">Newest first</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      <ListingGrid listings={listings} loading={loading} skeletonCount={8} />

      {!loading && totalPages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => updateParams({ page: page - 1 }, false)}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 active:scale-95 disabled:opacity-40 transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            &larr; Prev
          </button>
          <span className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs sm:text-sm font-medium text-slate-600">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => updateParams({ page: page + 1 }, false)}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 active:scale-95 disabled:opacity-40 transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            Next &rarr;
          </button>
        </div>
      )}

      {city && (
        <RecommendationRow
          title={`Trending in ${cityName}`}
          listings={trending}
          loading={trendingLoading}
          skeletonCount={4}
        />
      )}
    </>
  );
}
