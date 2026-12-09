import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { formatINR, timeAgo } from '../lib/format.js';

const STATUS_BADGE = {
  active: 'bg-emerald-100 text-emerald-800',
  sold: 'bg-amber-100 text-amber-800',
  hidden: 'bg-red-100 text-red-800',
};

export default function MyListingsPage() {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  useEffect(() => {
    let active = true;
    api
      .get('/api/listings/mine')
      .then((res) => {
        if (active) setListings(res.data || []);
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.error || 'Failed to load your listings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleMarkAsSold(id) {
    setBusyId(id);
    setError('');
    try {
      await api.patch(`/api/listings/${id}`, { status: 'sold' });
      setListings((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status: 'sold' } : item))
      );
    } catch (err) {
      setError(err.response?.data?.error || 'Could not update listing status.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id) {
    setBusyId(id);
    setError('');
    try {
      await api.delete(`/api/listings/${id}`);
      setListings((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not delete listing.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <Helmet>
        <title>My Listings | Shehar Bazaar</title>
      </Helmet>

      <div className="animate-fade-up flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">My Listings</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your active, sold, and hidden ads.
          </p>
        </div>
        <Link
          to="/post"
          className="px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 active:scale-95 transition-all shadow-xs"
        >
          + Post an Ad
        </Link>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 animate-shimmer rounded-2xl" />
          ))}
        </div>
      ) : listings.length === 0 ? (
        <div className="animate-fade-up bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <p className="text-base font-semibold text-slate-700">
            You have not posted any listings yet.
          </p>
          <Link
            to="/post"
            className="mt-4 inline-block px-5 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition-colors"
          >
            Post your first ad
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {listings.map((item, idx) => {
            const isBusy = busyId === item.id;
            const isConfirming = confirmDeleteId === item.id;
            const image = item.images?.[0];

            return (
              <div
                key={item.id}
                style={{ animationDelay: `${Math.min(idx, 6) * 40}ms` }}
                className="animate-fade-up bg-white border border-slate-200/90 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-300 transition-colors shadow-2xs"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-20 h-16 rounded-lg bg-slate-100 overflow-hidden shrink-0">
                    {image ? (
                      <img src={image} alt={item.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-400">
                        No image
                      </div>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/listing/${item.slug}`}
                        className="font-semibold text-slate-900 hover:text-teal-700 truncate"
                      >
                        {item.title}
                      </Link>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                          STATUS_BADGE[item.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-800 mt-0.5">
                      {formatINR(item.price)}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {[item.area?.name, item.city?.name].filter(Boolean).join(', ')} &bull;{' '}
                      {timeAgo(item.created_at)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {item.status === 'active' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleMarkAsSold(item.id)}
                      className="px-3 py-1.5 rounded-lg bg-amber-100 text-amber-900 text-xs font-semibold hover:bg-amber-200 disabled:opacity-50 cursor-pointer"
                    >
                      Mark as Sold
                    </button>
                  )}

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
                      <span className="text-xs text-red-800 font-medium">Delete?</span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(item.id)}
                        className="px-2 py-0.5 rounded bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-0.5 rounded border border-slate-300 bg-white text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
