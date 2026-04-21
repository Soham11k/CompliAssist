import {
  Banknote,
  Bell,
  BookOpen,
  Folder,
  LayoutDashboard,
  Lightbulb,
  MessageSquare,
  Settings,
  UserCircle,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../i18n/I18nContext';
import { getInitials } from '../../utils/formatters';
import './Sidebar.css';

const navItems = [
  { path: '/', key: 'sidebar.dashboard', icon: LayoutDashboard },
  { path: '/profile', key: 'sidebar.profile', icon: UserCircle },
  { path: '/guidance', key: 'sidebar.guidance', icon: BookOpen },
  { path: '/alerts', key: 'sidebar.alerts', icon: Bell },
  { path: '/schemes', key: 'sidebar.schemes', icon: Lightbulb },
  { path: '/loans', key: 'sidebar.loans', icon: Banknote },
  { path: '/assistant', key: 'sidebar.assistant', icon: MessageSquare },
  { path: '/storage', key: 'sidebar.storage', icon: Folder },
  { path: '/settings', key: 'sidebar.settings', icon: Settings },
];

export function Sidebar() {
  const { session, data } = useApp();
  const { t } = useI18n();
  const companyName = data?.profile?.companyName || 'CompliAssist';
  const initials = getInitials(companyName);
  const roleLabel =
    session?.user?.role === 'Administrator' ? t('sidebar.administrator') : t('sidebar.member');

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="logo">
          <div className="logo-mark">{initials || 'CA'}</div>
          <div>
            <h2>{t('brand.name')}</h2>
            <p>{roleLabel}</p>
          </div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <Icon size={20} />
              <span>{t(item.key)}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="workspace-card">
          <strong>{companyName}</strong>
          <span>{data?.profile?.location || t('sidebar.workspacePending')}</span>
        </div>
      </div>
    </aside>
  );
}
