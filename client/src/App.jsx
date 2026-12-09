import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import HomePage from './pages/HomePage.jsx';
import ListingsPage from './pages/ListingsPage.jsx';
import ListingDetailPage from './pages/ListingDetailPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import PostPage from './pages/PostPage.jsx';
import PlaceholderPage from './pages/PlaceholderPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route path="/category/:category" element={<ListingsPage />} />
        <Route path="/city/:city" element={<ListingsPage />} />
        <Route path="/city/:city/:category" element={<ListingsPage />} />
        <Route path="/listing/:slug" element={<ListingDetailPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/post" element={<PostPage />} />
          <Route
            path="/favorites"
            element={
              <PlaceholderPage
                title="Favorites"
                description="Your saved listings."
              />
            }
          />
          <Route
            path="/my-listings"
            element={
              <PlaceholderPage
                title="My Listings"
                description="Manage your active, sold, and hidden ads."
              />
            }
          />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
