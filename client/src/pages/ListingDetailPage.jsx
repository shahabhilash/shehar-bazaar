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
      <div className="animate-pulse grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="aspect-[16/10] bg-slate-200 rounded-xl" />
          <div className="h-32 bg-slate-200 rounded-xl" />
        </div>
        <div className="space-y-4">
          <div className="h-44 bg-slate-200 rounded-xl" />
          <div className="h-36 bg-slate-200 rounded-xl" />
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
      <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="aspect-[16/10] bg-slate-100 flex items-center justify-center">
              {mainImage ? (
                <img
                  src={mainImage}
                  alt={listing.title}
                  className="w-full h-full object-contain bg-slate-950/5"
                />
              ) : (
                <span className="text-sm text-slate-400">No photos provided</span>
              )}
            </div>

            {images.length > 1 && (
              <div className="p-3 border-t border-slate-200 flex gap-2 overflow-x-auto">
                {images.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`w-20 h-16 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                      idx === activeImageIdx ? 'border-teal-600' : 'border-transparent opacity-75'
                    }`}
                  >
                    <img src={imgUrl} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 text-xs font-medium capitalize">
                {listing.type}
              </span>
              {listing.category && listing.subcategory && (
                <span className="text-xs text-slate-500">
                  {listing.category.name} &rsaquo; {listing.subcategory.name}
                </span>
              )}
              {listing.status !== 'active' && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-medium uppercase">
                  {listing.status}
                </span>
              )}
            </div>

            <h2 className="text-lg font-semibold text-slate-900">Description</h2>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {listing.description}
            </p>
          </div>
        </div>

        <aside className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-start justify-between gap-3">
              <p className="text-3xl font-bold text-slate-900">{formatINR(listing.price)}</p>
              <FavoriteButton listing={listing} />
            </div>
            <h1 className="mt-2 text-xl font-semibold text-slate-900">{listing.title}</h1>

            <div className="mt-4 pt-4 border-t border-slate-100 space-y-1.5 text-sm text-slate-600">
              <p>{fullLocation}</p>
              <p className="text-xs text-slate-400">Posted {timeAgo(listing.created_at)}</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-sm font-semibold text-slate-900">Seller Information</h2>
            <div className="mt-3 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-teal-100 text-teal-700 font-bold flex items-center justify-center">
                S
              </div>
              <div>
                <p className="text-sm font-medium text-slate-900">
                  {listing.seller?.label || 'Verified Seller'}
                </p>
                <p className="text-xs text-slate-500">Shehar Bazaar Member</p>
              </div>
            </div>

            <div className="mt-4">
              {user ? (
                showPhone ? (
                  <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-center">
                    <p className="text-xs text-teal-700 font-medium">Seller Phone</p>
                    <p className="mt-0.5 text-base font-bold text-teal-900">
                      {listing.seller?.phone || '+91 98765 43210'}
                    </p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleContactClick}
                    className="w-full py-2.5 rounded-lg bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition-colors cursor-pointer"
                  >
                    Contact Seller
                  </button>
                )
              ) : (
                <Link
                  to="/login"
                  state={{ from: location }}
                  className="block w-full text-center py-2.5 rounded-lg border border-teal-600 text-teal-700 text-sm font-semibold hover:bg-teal-50 transition-colors"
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
