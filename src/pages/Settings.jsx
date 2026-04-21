import { Bell, Building2, Database, Globe, Lock, Save, User } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n/I18nContext';
import { COMPLIANCE_REGIONS } from '../../shared/complianceRegion.js';
import {
  getRegionForTimeZone,
  getTimeZonesForRegion,
  listTimezoneRegions,
  normalizeLanguageSelectValue,
  normalizeTimeZoneId,
  WORKSPACE_LOCALE_OPTIONS,
} from '../utils/localeConfig';
import { showToast } from '../utils/toast';
import './Settings.css';

const SECTIONS = [
  { id: 'account', label: 'Account Profile', icon: User },
  { id: 'workspace', label: 'Workspaces & team', icon: Building2 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Security', icon: Lock },
  { id: 'backup', label: 'Data Backup', icon: Database },
  { id: 'language', label: 'Language', icon: Globe },
];

export function Settings() {
  const {
    data,
    session,
    saveSettings,
    switchWorkspace,
    createTeamWorkspace,
    inviteWorkspaceMember,
  } = useApp();
  const { t } = useI18n();
  const [activeSection, setActiveSection] = useState('account');
  const [formState, setFormState] = useState(data?.settings);
  const [isSaving, setIsSaving] = useState(false);
  const [teamNameInput, setTeamNameInput] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const timezoneRegions = useMemo(() => listTimezoneRegions(), []);

  useEffect(() => {
    setFormState(data?.settings);
  }, [data?.settings]);

  if (!formState) {
    return null;
  }

  function updateField(field, value) {
    setFormState((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function updateNestedField(section, field, value) {
    setFormState((current) => ({
      ...current,
      [section]: {
        ...current[section],
        [field]: value,
      },
    }));
  }

  async function handleSave() {
    setIsSaving(true);

    try {
      const message = await saveSettings(formState);
      showToast(message);
    } catch (error) {
      showToast(error.message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="settings-container">
      <div className="settings-topbar">
        <div>
          <h1 className="text-2xl font-bold">Settings & Preferences</h1>
          <p className="text-secondary mt-1">
            Every change is persisted to the backend store and reused across recommendations.
          </p>
        </div>
        <button className="btn-primary" onClick={handleSave} disabled={isSaving}>
          <Save size={16} />
          {isSaving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      <div className="settings-grid">
        <div className="settings-sidebar card">
          {SECTIONS.map((section) => {
            const Icon = section.icon;
            return (
              <button
                key={section.id}
                className={`settings-nav-item ${activeSection === section.id ? 'active' : ''}`}
                onClick={() => setActiveSection(section.id)}
              >
                <Icon size={18} /> {section.label}
              </button>
            );
          })}
        </div>

        <div className="settings-content card">
          {activeSection === 'account' && (
            <>
              <h2 className="text-xl font-bold mb-4">Account Profile</h2>
              <div className="form-grid">
                <div className="form-group">
                  <label>Company Name</label>
                  <input
                    type="text"
                    className="input-field"
                    value={formState.companyName}
                    onChange={(event) => updateField('companyName', event.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Business Email</label>
                  <input
                    type="email"
                    className="input-field"
                    value={formState.businessEmail}
                    onChange={(event) => updateField('businessEmail', event.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Phone Number</label>
                  <input
                    type="tel"
                    className="input-field"
                    value={formState.phone}
                    onChange={(event) => updateField('phone', event.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Timezone region</label>
                  <select
                    className="input-field"
                    value={getRegionForTimeZone(formState.timezone)}
                    onChange={(event) => {
                      const region = event.target.value;
                      const zones = getTimeZonesForRegion(region);
                      updateField('timezone', zones[0] || 'Etc/UTC');
                    }}
                  >
                    {timezoneRegions.map((region) => (
                      <option key={region} value={region}>
                        {region}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>IANA timezone</label>
                  <select
                    className="input-field"
                    value={normalizeTimeZoneId(formState.timezone)}
                    onChange={(event) => updateField('timezone', event.target.value)}
                  >
                    {getTimeZonesForRegion(getRegionForTimeZone(formState.timezone)).map((zone) => (
                      <option key={zone} value={zone}>
                        {zone}
                      </option>
                    ))}
                  </select>
                  <p className="text-secondary text-sm mt-1">
                    Dates and deadlines follow this zone, like most global SaaS products.
                  </p>
                </div>
                <div className="form-group full-width">
                  <label>Compliance data pack (region)</label>
                  <select
                    className="input-field"
                    value={formState.complianceRegion || 'IN'}
                    onChange={(event) => updateField('complianceRegion', event.target.value)}
                  >
                    {COMPLIANCE_REGIONS.map((region) => (
                      <option key={region.id} value={region.id}>
                        {region.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-secondary text-sm mt-1">{t('settings.regionHelp')}</p>
                </div>
              </div>
            </>
          )}

          {activeSection === 'workspace' && (
            <>
              <h2 className="text-xl font-bold mb-4">{t('workspace.title')}</h2>
              <p className="text-secondary mb-4">{t('workspace.intro')}</p>
              {(session?.organizations?.length || 0) > 1 && (
                <div className="form-group full-width mb-4">
                  <label>{t('workspace.activeLabel')}</label>
                  <select
                    className="input-field"
                    value={session?.activeOrgId || ''}
                    onChange={async (event) => {
                      const orgId = event.target.value;
                      if (!orgId || orgId === session?.activeOrgId) {
                        return;
                      }
                      setWorkspaceBusy(true);
                      try {
                        await switchWorkspace(orgId);
                        showToast(t('workspace.switched'));
                      } catch (error) {
                        showToast(error.message);
                      } finally {
                        setWorkspaceBusy(false);
                      }
                    }}
                    disabled={workspaceBusy}
                  >
                    {(session?.organizations || []).map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name}
                        {org.type === 'personal' ? ` (${t('workspace.personal')})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="form-grid mb-6">
                <div className="form-group full-width">
                  <label>{t('workspace.createTeamLabel')}</label>
                  <div className="flex gap-2 flex-wrap">
                    <input
                      type="text"
                      className="input-field flex-1"
                      value={teamNameInput}
                      onChange={(event) => setTeamNameInput(event.target.value)}
                      placeholder={t('workspace.createTeamPlaceholder')}
                    />
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={workspaceBusy || !teamNameInput.trim()}
                      onClick={async () => {
                        setWorkspaceBusy(true);
                        try {
                          await createTeamWorkspace(teamNameInput.trim());
                          setTeamNameInput('');
                          showToast(t('workspace.teamCreated'));
                        } catch (error) {
                          showToast(error.message);
                        } finally {
                          setWorkspaceBusy(false);
                        }
                      }}
                    >
                      {t('workspace.createTeamAction')}
                    </button>
                  </div>
                </div>
              </div>
              {session?.activeOrganization?.type === 'team' &&
                (session.activeOrganization.role === 'owner' ||
                  session.activeOrganization.role === 'admin') && (
                  <div className="form-grid">
                    <h3 className="text-lg font-semibold full-width">{t('workspace.inviteTitle')}</h3>
                    <p className="text-secondary text-sm full-width">{t('workspace.inviteHint')}</p>
                    <div className="form-group">
                      <label>{t('workspace.inviteEmail')}</label>
                      <input
                        type="email"
                        className="input-field"
                        value={inviteEmail}
                        onChange={(event) => setInviteEmail(event.target.value)}
                        placeholder="name@company.com"
                      />
                    </div>
                    <div className="form-group">
                      <label>{t('workspace.inviteRole')}</label>
                      <select
                        className="input-field"
                        value={inviteRole}
                        onChange={(event) => setInviteRole(event.target.value)}
                      >
                        <option value="member">{t('workspace.roleMember')}</option>
                        <option value="admin">{t('workspace.roleAdmin')}</option>
                      </select>
                    </div>
                    <div className="form-group full-width">
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={workspaceBusy || !inviteEmail.trim()}
                        onClick={async () => {
                          if (!session?.activeOrgId) {
                            return;
                          }
                          setWorkspaceBusy(true);
                          try {
                            await inviteWorkspaceMember(
                              session.activeOrgId,
                              inviteEmail.trim(),
                              inviteRole,
                            );
                            setInviteEmail('');
                            showToast(t('workspace.inviteSent'));
                          } catch (error) {
                            showToast(error.message);
                          } finally {
                            setWorkspaceBusy(false);
                          }
                        }}
                      >
                        {t('workspace.inviteAction')}
                      </button>
                    </div>
                  </div>
                )}
            </>
          )}

          {activeSection === 'notifications' && (
            <>
              <h2 className="text-xl font-bold mb-4">Notifications</h2>
              <div className="toggle-list">
                <label className="toggle-item">
                  <span>Email alerts for deadlines</span>
                  <input
                    type="checkbox"
                    checked={formState.notifications.email}
                    onChange={(event) =>
                      updateNestedField('notifications', 'email', event.target.checked)
                    }
                  />
                </label>
                <label className="toggle-item">
                  <span>SMS reminders for overdue items</span>
                  <input
                    type="checkbox"
                    checked={formState.notifications.sms}
                    onChange={(event) =>
                      updateNestedField('notifications', 'sms', event.target.checked)
                    }
                  />
                </label>
                <label className="toggle-item">
                  <span>Weekly digest summary</span>
                  <input
                    type="checkbox"
                    checked={formState.notifications.digest}
                    onChange={(event) =>
                      updateNestedField('notifications', 'digest', event.target.checked)
                    }
                  />
                </label>
              </div>
            </>
          )}

          {activeSection === 'security' && (
            <>
              <h2 className="text-xl font-bold mb-4">Security</h2>
              <div className="toggle-list">
                <label className="toggle-item">
                  <span>Enable two-factor authentication</span>
                  <input
                    type="checkbox"
                    checked={formState.security.twoFactor}
                    onChange={(event) =>
                      updateNestedField('security', 'twoFactor', event.target.checked)
                    }
                  />
                </label>
              </div>
              <div className="form-group mt-4">
                <label>Session Timeout</label>
                <select
                  className="input-field"
                  value={formState.security.sessionTimeout}
                  onChange={(event) =>
                    updateNestedField('security', 'sessionTimeout', event.target.value)
                  }
                >
                  <option>15 minutes</option>
                  <option>30 minutes</option>
                  <option>1 hour</option>
                  <option>4 hours</option>
                </select>
              </div>
            </>
          )}

          {activeSection === 'backup' && (
            <>
              <h2 className="text-xl font-bold mb-4">Data Backup</h2>
              <div className="form-grid">
                <div className="form-group">
                  <label>Backup Frequency</label>
                  <select
                    className="input-field"
                    value={formState.backup.frequency}
                    onChange={(event) =>
                      updateNestedField('backup', 'frequency', event.target.value)
                    }
                  >
                    <option>Daily</option>
                    <option>Weekly</option>
                    <option>Monthly</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Retention Policy</label>
                  <select
                    className="input-field"
                    value={formState.backup.retention}
                    onChange={(event) =>
                      updateNestedField('backup', 'retention', event.target.value)
                    }
                  >
                    <option>30 days</option>
                    <option>90 days</option>
                    <option>180 days</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {activeSection === 'language' && (
            <>
              <h2 className="text-xl font-bold mb-4">Language</h2>
              <div className="form-group">
                <label>Workspace language (locale)</label>
                <select
                  className="input-field"
                  value={normalizeLanguageSelectValue(formState.language)}
                  onChange={(event) => updateField('language', event.target.value)}
                >
                  {WORKSPACE_LOCALE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <p className="text-secondary text-sm mt-1">
                  Controls number and date formatting across the workspace.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
