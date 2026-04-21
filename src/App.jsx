import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout/Layout';
import { AppProvider, useApp } from './context/AppContext';
import { I18nProvider, useI18n } from './i18n/I18nContext.jsx';
import { Login } from './pages/Login';
import { Register } from './pages/Register';

const Dashboard = lazy(() =>
  import('./pages/Dashboard').then((module) => ({ default: module.Dashboard })),
);
const MSMEProfile = lazy(() =>
  import('./pages/MSMEProfile').then((module) => ({ default: module.MSMEProfile })),
);
const ComplianceGuidance = lazy(() =>
  import('./pages/ComplianceGuidance').then((module) => ({
    default: module.ComplianceGuidance,
  })),
);
const AlertsDeadlines = lazy(() =>
  import('./pages/AlertsDeadlines').then((module) => ({ default: module.AlertsDeadlines })),
);
const GovtSchemes = lazy(() =>
  import('./pages/GovtSchemes').then((module) => ({ default: module.GovtSchemes })),
);
const LoanRecommendations = lazy(() =>
  import('./pages/LoanRecommendations').then((module) => ({
    default: module.LoanRecommendations,
  })),
);
const AIQueryAssistant = lazy(() =>
  import('./pages/AIQueryAssistant').then((module) => ({
    default: module.AIQueryAssistant,
  })),
);
const DocumentStorage = lazy(() =>
  import('./pages/DocumentStorage').then((module) => ({
    default: module.DocumentStorage,
  })),
);
const Settings = lazy(() =>
  import('./pages/Settings').then((module) => ({ default: module.Settings })),
);
const PrivacyPolicy = lazy(() =>
  import('./pages/LegalPages').then((module) => ({ default: module.PrivacyPolicy })),
);
const TermsOfService = lazy(() =>
  import('./pages/LegalPages').then((module) => ({ default: module.TermsOfService })),
);
const NotFound = lazy(() => import('./pages/NotFound').then((module) => ({ default: module.NotFound })));

function AppLoader() {
  const { t } = useI18n();
  return (
    <div className="app-loader">
      <div className="app-loader-card card">
        <h1>CompliAssist</h1>
        <p>{t('app.loading')}</p>
      </div>
    </div>
  );
}

function ProtectedLayout() {
  const { isReady, isAuthenticated } = useApp();

  if (!isReady) {
    return <AppLoader />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Layout />;
}

function PublicOnlyLogin() {
  const { isReady, isAuthenticated } = useApp();

  if (!isReady) {
    return <AppLoader />;
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return <Login />;
}

function PublicOnlyRegister() {
  const { isReady, isAuthenticated } = useApp();

  if (!isReady) {
    return <AppLoader />;
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return <Register />;
}

function AppRoutes() {
  return (
    <Suspense fallback={<AppLoader />}>
      <Routes>
        <Route path="/login" element={<PublicOnlyLogin />} />
        <Route path="/register" element={<PublicOnlyRegister />} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<TermsOfService />} />
        <Route path="/" element={<ProtectedLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="profile" element={<MSMEProfile />} />
          <Route path="guidance" element={<ComplianceGuidance />} />
          <Route path="alerts" element={<AlertsDeadlines />} />
          <Route path="schemes" element={<GovtSchemes />} />
          <Route path="loans" element={<LoanRecommendations />} />
          <Route path="assistant" element={<AIQueryAssistant />} />
          <Route path="storage" element={<DocumentStorage />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <AppProvider>
      <I18nProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </I18nProvider>
    </AppProvider>
  );
}

export default App;
