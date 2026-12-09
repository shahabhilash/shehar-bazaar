import { Link } from 'react-router-dom';
import ListingGrid from './ListingGrid.jsx';

export default function RecommendationRow({
  title,
  listings = [],
  loading = false,
  viewAllTo = '',
  skeletonCount = 4,
}) {
  if (!loading && listings.length === 0) {
    return null;
  }

  return (
    <section className="mt-10 sm:mt-12 animate-fade-up">
      <div className="flex items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-6 rounded-full bg-teal-600" />
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">{title}</h2>
        </div>
        {viewAllTo && (
          <Link
            to={viewAllTo}
            className="text-sm font-semibold text-teal-700 hover:text-teal-800 hover:translate-x-0.5 transition-all shrink-0 inline-flex items-center gap-1"
          >
            View all
            <span aria-hidden="true">&rarr;</span>
          </Link>
        )}
      </div>

      <ListingGrid listings={listings} loading={loading} skeletonCount={skeletonCount} />
    </section>
  );
}
