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
    <section className="mt-10">
      <div className="flex items-center justify-between gap-4 mb-4">
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
        {viewAllTo && (
          <Link
            to={viewAllTo}
            className="text-sm font-medium text-teal-700 hover:underline shrink-0"
          >
            View all
          </Link>
        )}
      </div>

      <ListingGrid listings={listings} loading={loading} skeletonCount={skeletonCount} />
    </section>
  );
}
