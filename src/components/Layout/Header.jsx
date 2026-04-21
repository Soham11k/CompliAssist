import { Bell, HelpCircle, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../i18n/I18nContext';
import { useAppFormatting } from '../../hooks/useAppFormatting';
import { showToast } from '../../utils/toast';
import './Header.css';

export function Header({ title }) {
  const navigate = useNavigate();
  const { data, logout } = useApp();
  const { t } = useI18n();
  const { formatInteger } = useAppFormatting();

  async function handleLogout() {
    await logout();
    showToast('Signed out successfully.');
  }

  const score = data?.dashboard?.score ?? 0;

  return (
    <header className="header">
      <div className="header-left">
        <h1>{title}</h1>
        <p>{data?.profile?.companyName || t('header.orgDefault')}</p>
      </div>
      <div className="header-right">
        <button
          className="icon-btn"
          aria-label={t('header.help')}
          onClick={() => navigate('/assistant')}
        >
          <HelpCircle size={20} />
        </button>
        <button
          className="icon-btn relative"
          aria-label={t('header.notifications')}
          onClick={() => navigate('/alerts')}
        >
          <Bell size={20} />
          {Boolean(data?.dashboard?.openAlertCount) && <span className="notification-dot"></span>}
        </button>
        <button className="icon-btn" aria-label={t('header.logout')} onClick={handleLogout}>
          <LogOut size={20} />
        </button>
        <div className="compliance-score">{t('header.complianceScore', { score: formatInteger(score) })}</div>
      </div>
    </header>
  );
}
