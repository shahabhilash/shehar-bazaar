import { useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { formatINR, timeAgo } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import Breadcrumbs from '../components/Breadcrumbs.jsx';
import FavoriteButton from '../components/FavoriteButton.jsx';
import RecommendationRow from '../components/RecommendationRow.jsx';
import ReportDialog from '../components/ReportDialog.jsx';
import NotFoundPage from './NotFoundPage.jsx';

export default function ListingDetailPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const location = useLocation();

  const [listing, setListing] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [similarLoading, setSimilarLoading] = useState(false);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [showPhone, setShowPhone] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const loggedViewIdRef = useRef(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setNotFound(false);
    setSimilar([]);
    setActiveImageIdx(0);
    setShowPhone(false);

    api
      .get(`/api/listings/${slug}`)
      .then((res) => {
        if (!active) return;
        const item = res.data;
        setListing(item);

        if (loggedViewIdRef.current !== item.id) {
          loggedViewIdRef.current = item.id;
          api.post('/api/events', { listingId: item.id, type: 'view' }).catch(() => {});
        }

        setSimilarLoading(true);
        api
          .get(`/api/recommendations/similar/${item.id}`, { params: { limit: 6 } })
          .then((simRes) => {
            if (active) setSimilar(simRes.data.items || []);
          })
          .catch(() => {})
          .finally(() => {
            if (active) setSimilarLoading(false);
          });
      })
      .catch((err) => {
        if (!active) return;
        if (err.response?.status === 404) {
          setNotFound(true);
        } else {
          setError(err.response?.data?.error || 'Failed to load listing.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, user?.id]);

  function handleContactClick() {
    setShowPhone(true);
    if (listing?.id) {
      api.post('/api/events', { listingId: listing.id, type: 'contact' }).catch(() => {});
    }
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="aspect-[16/10] animate-shimmer rounded-2xl" />
          <div className="h-36 animate-shimmer rounded-2xl" />
        </div>
        <div className="space-y-4">
          <div className="h-44 animate-shimmer rounded-2xl" />
          <div className="h-36 animate-shimmer rounded-2xl" />
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <NotFoundPage
        title="Listing Not Found"
        message="This ad may have been removed or marked hidden."
      />
    );
  }

  if (error || !listing) {
    return (
      <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700">
        {error || 'Unable to display listing.'}
      </div>
    );
  }

  const images = listing.images?.length ? listing.images : [];
  const mainImage = images[activeImageIdx] || null;
  const fullLocation = [
    listing.area?.name,
    listing.city?.name,
    listing.state?.name,
    listing.country?.name,
  ]
    .filter(Boolean)
    .join(', ');

  const breadcrumbs = [{ label: 'Home', to: '/' }];
  if (listing.city) {
    breadcrumbs.push({ label: listing.city.name, to: `/city/${listing.city.slug}` });
  }
  if (listing.category && listing.city) {
    breadcrumbs.push({
      label: listing.category.name,
      to: `/city/${listing.city.slug}/${listing.category.slug}`,
    });
  } else if (listing.category) {
    breadcrumbs.push({
      label: listing.category.name,
      to: `/category/${listing.category.slug}`,
    });
  }
  if (listing.subcategory) {
    const subLink = listing.city
      ? `/city/${listing.city.slug}/${listing.category?.slug}?subcategory=${listing.subcategory.slug}`
      : `/category/${listing.category?.slug}?subcategory=${listing.subcategory.slug}`;
    breadcrumbs.push({ label: listing.subcategory.name, to: subLink });
  }

  const pageTitle = listing.city?.name
    ? `${listing.title} in ${listing.city.name} | Shehar Bazaar`
    : `${listing.title} | Shehar Bazaar`;

  return (
    <>
      <Helmet>
        <title>{pageTitle}</title>
      </Helmet>

      <Breadcrumbs items={breadcrumbs} />

      <div className="animate-fade-up grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-5">
          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
            <div className="relative aspect-[16/10] bg-slate-900/5 flex items-center justify-center">
              {mainImage ? (
                <img
                  key={mainImage}
                  src={mainImage}
                  alt={listing.title}
                  className="animate-scale-in w-full h-full object-contain"
                />
              ) : (
                <span className="text-sm text-slate-400">No photos provided</span>
              )}

              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={() =>
                      setActiveImageIdx((prev) => (prev - 1 + images.length) % images.length)
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white shadow-md flex items-center justify-center text-slate-700 active:scale-90 transition-all cursor-pointer"
                  >
                    &lsaquo;
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={() => setActiveImageIdx((prev) => (prev + 1) % images.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white shadow-md flex items-center justify-center text-slate-700 active:scale-90 transition-all cursor-pointer"
                  >
                    &rsaquo;
                  </button>
                  <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-slate-900/75 text-white text-xs font-medium">
                    {activeImageIdx + 1} / {images.length}
                  </span>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="p-3 border-t border-slate-200 flex gap-2 overflow-x-auto">
                {images.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                      idx === activeImageIdx
                        ? 'border-teal-600 scale-102 shadow-xs'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={imgUrl} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-xs">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 text-xs font-semibold capitalize">
                {listing.type}
              </span>
              {listing.category && listing.subcategory && (
                <span className="text-xs text-slate-500">
                  {listing.category.name} &rsaquo; {listing.subcategory.name}
                </span>
              )}
              {listing.status !== 'active' && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold uppercase">
                  {listing.status}
                </span>
              )}
            </div>

            <h2 className="text-lg font-bold text-slate-900">Description</h2>
            <p className="mt-2 text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
              {listing.description}
            </p>
          </div>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-22">
          {listing.riskWarning && (
            <div className="animate-scale-in p-4 rounded-2xl bg-amber-50 border border-amber-300 text-xs sm:text-sm text-amber-900 shadow-xs">
              <p className="font-bold">Buyer Safety Notice</p>
              <p className="mt-1 leading-relaxed">{listing.riskWarning}</p>
            </div>
          )}

          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-3xl font-extrabold text-slate-900 tracking-tight">
                  {formatINR(listing.price)}
                </p>
                {listing.deal && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        listing.deal.tier === 'great_deal'
                          ? 'bg-emerald-100 text-emerald-800'
                          : listing.deal.tier === 'fair'
                            ? 'bg-teal-50 text-teal-700'
                            : listing.deal.tier === 'suspiciously_low'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {listing.deal.label}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Avg: {formatINR(listing.deal.median)}
                    </span>
                  </div>
                )}
              </div>
              <FavoriteButton listing={listing} />
            </div>
            <h1 className="mt-2 text-lg sm:text-xl font-bold text-slate-900 leading-snug">
              {listing.title}
            </h1>

            <div className="mt-4 pt-4 border-t border-slate-100 space-y-1.5 text-sm text-slate-600">
              <p>{fullLocation}</p>
              <p className="text-xs text-slate-400">Posted {timeAgo(listing.created_at)}</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">Seller Information</h2>
            <div className="mt-3 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-teal-500 to-emerald-500 text-white font-bold flex items-center justify-center shadow-2xs">
                S
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {listing.seller?.label || 'Verified Seller'}
                </p>
                <p className="text-xs text-slate-500">Shehar Bazaar Member</p>
              </div>
            </div>

            <div className="mt-4">
              {user ? (
                showPhone ? (
                  <div className="animate-scale-in p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-center">
                    <p className="text-xs text-teal-700 font-semibold">Seller Phone</p>
                    <p className="mt-0.5 text-base font-extrabold text-teal-900 tracking-wide">
                      {listing.seller?.phone || '+91 98765 43210'}
                    </p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleContactClick}
                    className="w-full py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 active:scale-98 transition-all shadow-xs cursor-pointer"
                  >
                    Contact Seller
                  </button>
                )
              ) : (
                <Link
                  to="/login"
                  state={{ from: location }}
                  className="block w-full text-center py-2.5 rounded-xl border border-teal-600 text-teal-700 text-sm font-semibold hover:bg-teal-50 transition-colors"
                >
                  Login to Contact Seller
                </Link>
              )}
            </div>
          </div>

          {!listing.isOwner && <ReportDialog listingId={listing.id} />}
        </aside>
      </div>

      <RecommendationRow
        title="Similar listings"
        listings={similar}
        loading={similarLoading}
        skeletonCount={4}
      />
    </>
  );
}
