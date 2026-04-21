import { useEffect, useMemo } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useI18n } from '../../i18n/I18nContext';
import { Footer } from './Footer';
import { GlobalWorkspaceBanner } from './GlobalWorkspaceBanner';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { Toast } from '../Toast';
import './Layout.css';

function routeTitleKey(pathname) {
  switch (pathname) {
    case '/':
      return 'routes.dashboard';
    case '/profile':
      return 'routes.profile';
    case '/guidance':
      return 'routes.guidance';
    case '/alerts':
      return 'routes.alerts';
    case '/schemes':
      return 'routes.schemes';
    case '/loans':
      return 'routes.loans';
    case '/assistant':
      return 'routes.assistant';
    case '/storage':
      return 'routes.storage';
    case '/settings':
      return 'routes.settings';
    default:
      return 'routes.default';
  }
}

export const Layout = () => {
  const location = useLocation();
  const { t } = useI18n();

  const title = useMemo(() => t(routeTitleKey(location.pathname)), [t, location.pathname]);

  useEffect(() => {
    document.title = `${title} · ${t('brand.name')}`;
  }, [title, t]);

  return (
    <div className="layout-container">
      <Sidebar />
      <div className="main-wrapper">
        <Header title={title} />
        <main className="main-content">
          <GlobalWorkspaceBanner />
          <Outlet />
        </main>
        <Footer />
      </div>
      <Toast />
    </div>
  );
};
