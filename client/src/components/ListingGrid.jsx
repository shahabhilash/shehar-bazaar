import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatINR, timeAgo } from '../lib/format.js';
import FavoriteButton from './FavoriteButton.jsx';

export function ListingGridSkeleton({ count = 8 }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-2xs"
        >
          <div className="aspect-[4/3] animate-shimmer" />
          <div className="p-3 sm:p-4 space-y-2.5">
            <div className="h-5 w-1/2 animate-shimmer rounded-md" />
            <div className="h-4 w-4/5 animate-shimmer rounded-md" />
            <div className="h-3 w-2/3 animate-shimmer rounded-md pt-1" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ListingCard({ item, index }) {
  const [imgFailed, setImgFailed] = useState(false);
  const image = !imgFailed ? item.images?.[0] : null;
  const locationText = [item.area?.name, item.city?.name].filter(Boolean).join(', ');

  return (
    <Link
      to={`/listing/${item.slug}`}
      style={{ animationDelay: `${Math.min(index, 7) * 40}ms` }}
      className="animate-fade-up group bg-white border border-slate-200/90 rounded-2xl overflow-hidden hover:-translate-y-1 hover:shadow-lg hover:border-teal-300/80 transition-all duration-200 flex flex-col"
    >
      <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
        {image ? (
          <img
            src={image}
            alt={item.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-1 bg-slate-100">
            <svg className="w-7 h-7 opacity-60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            <span className="text-[11px]">No photo</span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/15 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
        {item.type === 'service' && (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-slate-900/80 backdrop-blur-xs text-white text-[10px] font-semibold uppercase tracking-wide">
            Service
          </span>
        )}
        {item.deal?.tier === 'great_deal' && (
          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-emerald-600/90 backdrop-blur-xs text-white text-[10px] font-bold tracking-wide shadow-xs">
            Great Deal
          </span>
        )}
        {item.deal?.tier === 'suspiciously_low' && (
          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-amber-500/95 backdrop-blur-xs text-slate-950 text-[10px] font-bold tracking-wide shadow-xs">
            Verify Price
          </span>
        )}
        <FavoriteButton listing={item} className="absolute top-2 right-2" />
      </div>

      <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2">
        <div>
          <p className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            {formatINR(item.price)}
          </p>
          <h3 className="mt-0.5 text-xs sm:text-sm font-medium text-slate-800 line-clamp-2 sm:line-clamp-1 group-hover:text-teal-700 transition-colors">
            {item.title}
          </h3>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 text-[11px] sm:text-xs text-slate-500">
          <span className="truncate">{locationText}</span>
          <span className="shrink-0 text-slate-400 sm:text-slate-500">{timeAgo(item.created_at)}</span>
        </div>
      </div>
    </Link>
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
      <div className="animate-fade-up bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center shadow-2xs">
        <div className="w-12 h-12 rounded-full bg-teal-50 text-teal-600 flex items-center justify-center mx-auto mb-3">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.8}
              d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
            />
          </svg>
        </div>
        <p className="text-base font-semibold text-slate-800">{emptyMessage}</p>
        <Link
          to="/post"
          className="mt-4 inline-flex items-center px-5 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 active:scale-95 transition-all shadow-xs"
        >
          + Post an Ad
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
      {listings.map((item, index) => (
        <ListingCard key={item.id} item={item} index={index} />
      ))}
    </div>
  );
}
