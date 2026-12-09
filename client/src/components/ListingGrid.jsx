import { Link } from 'react-router-dom';
import { formatINR, timeAgo } from '../lib/format.js';
import FavoriteButton from './FavoriteButton.jsx';

export function ListingGridSkeleton({ count = 8 }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
        >
          <div className="aspect-[4/3] bg-slate-200" />
          <div className="p-4 space-y-2.5">
            <div className="h-5 w-1/2 bg-slate-200 rounded" />
            <div className="h-4 w-4/5 bg-slate-200 rounded" />
            <div className="h-3 w-2/3 bg-slate-200 rounded pt-1" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ListingGrid({
  listings = [],
  loading = false,
  skeletonCount = 8,
  emptyMessage = 'No listings here yet. Be the first to post!',
}) {
  if (loading) {
    return <ListingGridSkeleton count={skeletonCount} />;
  }

  if (!listings.length) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <p className="text-base font-medium text-slate-700">{emptyMessage}</p>
        <Link
          to="/post"
          className="mt-4 inline-block px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition-colors"
        >
          Post an Ad
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {listings.map((item) => {
        const image = item.images?.[0];
        const locationText = [item.area?.name, item.city?.name].filter(Boolean).join(', ');

        return (
          <Link
            key={item.id}
            to={`/listing/${item.slug}`}
            className="group bg-white border border-slate-200 rounded-xl overflow-hidden hover:shadow-md hover:border-teal-300 transition-all flex flex-col"
          >
            <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
              {image ? (
                <img
                  src={image}
                  alt={item.title}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                  No image
                </div>
              )}
              {item.type === 'service' && (
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-900/75 text-white text-[11px] font-medium uppercase tracking-wide">
                  Service
                </span>
              )}
              <FavoriteButton listing={item} className="absolute top-2 right-2" />
            </div>

            <div className="p-4 flex-1 flex flex-col justify-between gap-2">
              <div>
                <p className="text-lg font-bold text-slate-900">{formatINR(item.price)}</p>
                <h3 className="mt-0.5 text-sm font-medium text-slate-800 line-clamp-1 group-hover:text-teal-700">
                  {item.title}
                </h3>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="truncate">{locationText}</span>
                <span className="shrink-0">{timeAgo(item.created_at)}</span>
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
