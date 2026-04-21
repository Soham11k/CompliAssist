import { BookOpen, Check, Circle, FolderOpen, UserCircle, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import './OnboardingBanner.css';

const STORAGE_KEY = 'compliassist-onboarding-dismissed';

function profileBasicsDone(profile) {
  if (!profile) return false;
  return Boolean(
    String(profile.companyName || '').trim() &&
      String(profile.industry || '').trim() &&
      String(profile.businessType || '').trim(),
  );
}

export function OnboardingBanner() {
  const navigate = useNavigate();
  const { data } = useApp();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return true;
    }
  });

  const checklist = useMemo(() => {
    const profile = data?.profile;
    const documents = data?.documents || [];
    return [
      {
        id: 'profile',
        label: 'MSME profile has company, industry, and business type',
        done: profileBasicsDone(profile),
        action: () => navigate('/profile'),
      },
      {
        id: 'vault',
        label: 'At least one document in the vault',
        done: documents.length > 0,
        action: () => navigate('/storage'),
      },
      {
        id: 'schemes',
        label: 'Government programmes refreshed at least once',
        done: Boolean(data?.lastSchemesScanAt),
        action: () => navigate('/schemes'),
      },
      {
        id: 'loans',
        label: 'Lending programmes compared at least once',
        done: Boolean(data?.lastLoansComparedAt),
        action: () => navigate('/loans'),
      },
    ];
  }, [data, navigate]);

  if (dismissed) {
    return null;
  }

  function dismiss() {
    try {
      window.localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // ignore
    }
    setDismissed(true);
  }

  return (
    <div className="onboarding-banner card" role="region" aria-label="Getting started">
      <button type="button" className="onboarding-dismiss" onClick={dismiss} aria-label="Dismiss checklist">
        <X size={18} />
      </button>
      <h2 className="onboarding-title">Get the most accurate recommendations</h2>
      <p className="onboarding-desc text-secondary">
        Loans and schemes score from your <strong>MSME profile</strong> and <strong>vault filenames</strong> (e.g.{' '}
        <em>pan</em>, <em>gst</em>, <em>udyam</em>, <em>bank</em>). Complete these once, then refresh scans.
      </p>
      <ul className="onboarding-checklist">
        {checklist.map((item) => (
          <li key={item.id} className={`onboarding-checkitem ${item.done ? 'done' : ''}`}>
            {item.done ? (
              <Check size={18} className="onboarding-checkicon done" aria-hidden />
            ) : (
              <Circle size={18} className="onboarding-checkicon todo" aria-hidden />
            )}
            <button type="button" className="onboarding-checklabel" onClick={item.action}>
              {item.label}
            </button>
          </li>
        ))}
      </ul>
      <div className="onboarding-actions">
        <button type="button" className="btn-secondary" onClick={() => navigate('/profile')}>
          <UserCircle size={16} /> MSME profile
        </button>
        <button type="button" className="btn-secondary" onClick={() => navigate('/storage')}>
          <FolderOpen size={16} /> Document vault
        </button>
        <button type="button" className="btn-secondary" onClick={() => navigate('/guidance')}>
          <BookOpen size={16} /> Compliance guidance
        </button>
      </div>
    </div>
  );
}
