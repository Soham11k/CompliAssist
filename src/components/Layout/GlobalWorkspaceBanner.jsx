import { Globe, Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { getComplianceRegion, isIndiaMsmeCatalogue } from '../../../shared/complianceRegion.js';
import { useI18n } from '../../i18n/I18nContext';
import './GlobalWorkspaceBanner.css';

export function GlobalWorkspaceBanner() {
  const { data } = useApp();
  const { t } = useI18n();
  const navigate = useNavigate();
  const regionId = data?.settings?.complianceRegion;

  if (!regionId || isIndiaMsmeCatalogue(regionId)) {
    return null;
  }

  const region = getComplianceRegion(regionId);

  return (
    <div className="global-workspace-banner" role="status">
      <Globe size={18} aria-hidden />
      <p className="global-workspace-banner__text">
        {t('workspace.nonIndiaBanner', { region: region.label })}
      </p>
      <button type="button" className="global-workspace-banner__btn" onClick={() => navigate('/settings')}>
        <Settings size={16} aria-hidden /> {t('workspace.settingsLink')}
      </button>
    </div>
  );
}
