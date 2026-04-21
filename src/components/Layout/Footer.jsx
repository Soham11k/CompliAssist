import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n/I18nContext';
import './Footer.css';

export function Footer() {
  const year = new Date().getFullYear();
  const { t } = useI18n();
  return (
    <footer className="app-footer" role="contentinfo">
      <div className="app-footer-inner">
        <span className="app-footer-brand">{t('footer.copyright', { year: String(year) })}</span>
        <nav className="app-footer-links" aria-label="Legal and support">
          <Link to="/privacy">{t('footer.privacy')}</Link>
          <Link to="/terms">{t('footer.terms')}</Link>
          <a href="mailto:support@compliassist.example" className="app-footer-contact">
            {t('footer.support')}
          </a>
        </nav>
      </div>
      <p className="app-footer-tagline">{t('footer.tagline')}</p>
    </footer>
  );
}
