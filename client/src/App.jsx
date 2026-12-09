import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import PlaceholderPage from './pages/PlaceholderPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route
          path="/"
          element={
            <PlaceholderPage
              title="Shehar Bazaar"
              description="Home marketplace feed coming next."
            />
          }
        />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route
          path="/category/:categorySlug"
          element={
            <PlaceholderPage
              title="Category Listings"
              description="Browse listings by category."
            />
          }
        />
        <Route
          path="/city/:citySlug"
          element={
            <PlaceholderPage
              title="City Listings"
              description="Browse listings in your city."
            />
          }
        />
        <Route
          path="/city/:citySlug/:categorySlug"
          element={
            <PlaceholderPage
              title="City & Category Listings"
              description="Browse category listings filtered by city."
            />
          }
        />
        <Route
          path="/listing/:slug"
          element={
            <PlaceholderPage
              title="Listing Details"
              description="Single listing details page."
            />
          }
        />

        <Route element={<ProtectedRoute />}>
          <Route
            path="/post-ad"
            element={
              <PlaceholderPage
                title="Post an Ad"
                description="Create a new product or service listing."
              />
            }
          />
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

        <Route
          path="*"
          element={
            <PlaceholderPage
              title="Page Not Found"
              description="The page you are looking for does not exist."
            />
          }
        />
      </Route>
    </Routes>
  );
}
