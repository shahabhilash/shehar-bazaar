import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';

export default function NotFoundPage({
  title = 'Page Not Found',
  message = 'The page or listing you are looking for does not exist.',
}) {
  return (
    <>
      <Helmet>
        <title>{title} | Shehar Bazaar</title>
      </Helmet>
      <div className="max-w-lg mx-auto my-12 bg-white border border-slate-200 rounded-xl p-8 text-center shadow-xs">
        <p className="text-sm font-semibold text-teal-700">404</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">{title}</h1>
        <p className="mt-2 text-sm text-slate-600">{message}</p>
        <Link
          to="/"
          className="mt-6 inline-block px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition-colors"
        >
          Back to Home
        </Link>
      </div>
    </>
  );
}
