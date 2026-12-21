import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './lib/auth';
import HomePage from './pages/HomePage';
import BlogListPage from './pages/BlogListPage';
import BlogPostPage from './pages/BlogPostPage';
import ReferencesPage from './pages/ReferencesPage';
import PrivacyPage from './pages/PrivacyPage';
import DataDeletionPage from './pages/DataDeletionPage';
import PanelLoginPage from './pages/panel/PanelLoginPage';
import PanelLayout from './pages/panel/PanelLayout';
import PanelDashboardPage from './pages/panel/PanelDashboardPage';
import PanelBlogPage from './pages/panel/PanelBlogPage';
import PanelBlogBulkPage from './pages/panel/PanelBlogBulkPage';
import PanelBlogEditorPage from './pages/panel/PanelBlogEditorPage';
import PanelTestimonialsPage from './pages/panel/PanelTestimonialsPage';
import PanelReferencesPage from './pages/panel/PanelReferencesPage';
import PanelLicensesPage from './pages/panel/PanelLicensesPage';
import PanelDemoLeadsPage from './pages/panel/PanelDemoLeadsPage';
import PanelAiPage from './pages/panel/PanelAiPage';

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const element = document.getElementById(hash.slice(1));
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/panel/login" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/blog" element={<BlogListPage />} />
        <Route path="/blog/:slug" element={<BlogPostPage />} />
        <Route path="/referanslar" element={<ReferencesPage />} />
        <Route path="/gizlilik" element={<PrivacyPage />} />
        <Route path="/veri-silme" element={<DataDeletionPage />} />
        <Route path="/panel/login" element={<PanelLoginPage />} />
        <Route
          path="/panel"
          element={
            <RequireAdmin>
              <PanelLayout />
            </RequireAdmin>
          }
        >
          <Route index element={<PanelDashboardPage />} />
          <Route path="blog" element={<PanelBlogPage />} />
          <Route path="blog/bulk" element={<PanelBlogBulkPage />} />
          <Route path="blog/new" element={<PanelBlogEditorPage />} />
          <Route path="blog/:id" element={<PanelBlogEditorPage />} />
          <Route path="deneyimler" element={<PanelTestimonialsPage />} />
          <Route path="referanslar" element={<PanelReferencesPage />} />
          <Route path="lisanslar" element={<PanelLicensesPage />} />
          <Route path="demo-talepleri" element={<PanelDemoLeadsPage />} />
          <Route path="ai" element={<PanelAiPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
