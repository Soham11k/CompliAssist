import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileDown,
  FileText,
  RefreshCw,
  Trophy,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAppFormatting } from '../hooks/useAppFormatting';
import { showToast } from '../utils/toast';
import { downloadCsv } from '../utils/csvExport';
import './ComplianceGuidance.css';

function portalHostname(portalUrl) {
  try {
    return new URL(portalUrl).hostname.replace(/^www\./, '');
  } catch {
    return 'official portal';
  }
}

function docMatchesVault(doc, documents) {
  const hints = doc.vaultHints;
  if (!Array.isArray(hints) || hints.length === 0) {
    return false;
  }
  const names = (documents || []).map((d) => String(d.name || '').toLowerCase());
  return hints.some((hint) => names.some((n) => n.includes(String(hint).toLowerCase())));
}

export function ComplianceGuidance() {
  const navigate = useNavigate();
  const { data, updateGuidanceDocument } = useApp();
  const { formatDisplayDate } = useAppFormatting();
  const guidance = data?.guidance;
  const [loadingDocId, setLoadingDocId] = useState(null);

  const relatedCompliance = useMemo(() => {
    if (!guidance?.relatedComplianceId || !data?.dashboard?.compliances) {
      return null;
    }
    return data.dashboard.compliances.find((c) => c.id === guidance.relatedComplianceId) || null;
  }, [data, guidance]);

  const vaultMatchByDocId = useMemo(() => {
    if (!guidance?.requiredDocs) {
      return {};
    }
    const vaultFiles = data?.documents || [];
    return Object.fromEntries(
      guidance.requiredDocs.map((doc) => [doc.id, docMatchesVault(doc, vaultFiles)]),
    );
  }, [guidance, data?.documents]);

  if (!guidance) {
    return null;
  }

  const totalDocs = guidance.requiredDocs.length;
  const readyDocs = guidance.requiredDocs.filter((d) => d.status === 'ready').length;
  const progressPct = Math.round((readyDocs / Math.max(totalDocs, 1)) * 100);
  const allReady = readyDocs === totalDocs;

  const portalTitle = guidance.portalTitle || 'Official filing portal';
  const portalDescription =
    guidance.portalDescription ||
    'Open the government filing site when your internal checklist is complete.';

  async function toggleDocument(documentId, currentStatus) {
    const nextStatus = currentStatus === 'ready' ? 'pending' : 'ready';
    setLoadingDocId(documentId);
    try {
      const message = await updateGuidanceDocument(documentId, nextStatus);
      showToast(message);
    } catch (error) {
      showToast(error.message);
    } finally {
      setLoadingDocId(null);
    }
  }

  function handleExportChecklist() {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsv(
      `compliassist-guidance-checklist-${stamp}.csv`,
      [
        { key: 'name', label: 'Document' },
        { key: 'status', label: 'Checklist status' },
        { key: 'vaultMatch', label: 'Vault filename match (hint)' },
      ],
      guidance.requiredDocs.map((d) => ({
        name: d.name,
        status: d.status === 'ready' ? 'ready' : 'pending',
        vaultMatch: vaultMatchByDocId[d.id] ? 'yes' : 'no',
      })),
    );
    showToast('Checklist exported as CSV.');
  }

  return (
    <div className="guidance-container">
      <div className="card stepper-section">
        <div className="mb-6">
          <h2 className="text-xl font-bold mb-2">Step-by-step filing: {guidance.topic}</h2>
          <p className="text-secondary">{guidance.description}</p>
          <p className="guidance-disclaimer text-secondary">
            This workspace guide is for operational preparation only. It is not legal or tax advice; confirm
            requirements with your CA and the latest portal notices.
          </p>
          {relatedCompliance && (
            <div className="guidance-due-strip" role="status">
              <Calendar size={18} aria-hidden />
              <span>
                Linked compliance: <strong>{relatedCompliance.title}</strong>
                {' · '}
                Due {formatDisplayDate(relatedCompliance.date)}
                {relatedCompliance.status ? ` · ${relatedCompliance.status}` : ''}
              </span>
            </div>
          )}
        </div>

        <div className="stepper">
          {guidance.steps.map((step, index) => (
            <div key={step.id} className={`step-item ${index < guidance.steps.length - 1 ? 'has-connector' : ''}`}>
              <div className="step-number">{step.num}</div>
              <div className="step-content">
                <h3 className="step-title">{step.title}</h3>
                <p className="step-desc">{step.desc}</p>
                <div className="step-docs flex gap-3 mt-3">
                  {step.docs.map((doc) => (
                    <span key={doc} className="doc-tag">
                      <FileText size={14} />
                      {doc}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex-col gap-6">
        <div className="card quick-link-card">
          <h3 className="text-lg font-bold flex items-center gap-2 mb-2 text-inverse">{portalTitle}</h3>
          <p className="mb-6 text-sm text-primary-light">{portalDescription}</p>
          <button
            type="button"
            className="btn-portal whitespace-nowrap"
            onClick={() => window.open(guidance.portalUrl, '_blank', 'noopener,noreferrer')}
          >
            Open {portalHostname(guidance.portalUrl)} <ExternalLink size={16} />
          </button>
        </div>

        <div className="card">
          <div className="doc-checklist-header">
            <h3 className="text-lg font-bold">Required documents</h3>
            <div className="doc-progress-info">
              <span className={`doc-badge ${allReady ? 'badge-success' : 'badge-warning'}`}>
                {readyDocs}/{totalDocs} ready
              </span>
              <button
                type="button"
                className="guidance-export-btn"
                onClick={handleExportChecklist}
                disabled={totalDocs === 0}
              >
                <FileDown size={16} /> CSV
              </button>
            </div>
          </div>

          <div className="doc-progress-bar mt-3 mb-5">
            <div
              className={`doc-progress-fill ${allReady ? 'fill-success' : ''}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {allReady && (
            <div className="all-ready-banner">
              <Trophy size={18} aria-hidden />
              All documents are marked ready. You can proceed to file <strong>{guidance.topic}</strong> on the
              official portal.
            </div>
          )}

          <div className="flex-col gap-4">
            {guidance.requiredDocs.map((doc) => {
              const inVault = vaultMatchByDocId[doc.id];
              const isLoading = loadingDocId === doc.id;
              return (
                <button
                  key={doc.id}
                  type="button"
                  className={`doc-check-item ${doc.status === 'ready' ? 'doc-ready' : ''}`}
                  onClick={() => toggleDocument(doc.id, doc.status)}
                  disabled={isLoading}
                  aria-pressed={doc.status === 'ready'}
                  aria-busy={isLoading}
                >
                  <div className="doc-check-left">
                    <FileText className="text-secondary doc-check-icon" size={18} aria-hidden />
                    <div className="doc-check-text">
                      <span className="font-medium text-sm">{doc.name}</span>
                      {doc.vaultHints?.length ? (
                        <p className="doc-vault-hint text-secondary">
                          Filename tips (vault): {doc.vaultHints.join(', ')}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="doc-check-right">
                    {inVault ? (
                      <span className="vault-found-pill">Matches vault</span>
                    ) : doc.vaultHints?.length ? (
                      <span className="vault-miss-pill">Not detected</span>
                    ) : null}
                    <span className={`status-chip ${doc.status === 'ready' ? 'chip-ready' : 'chip-pending'}`}>
                      {doc.status === 'ready' ? '✓ Ready' : 'Pending'}
                    </span>
                    {isLoading ? (
                      <RefreshCw className="text-primary spinning" size={20} aria-hidden />
                    ) : doc.status === 'ready' ? (
                      <CheckCircle2 className="text-success" size={20} aria-hidden />
                    ) : (
                      <AlertCircle className="text-warning" size={20} aria-hidden />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="mt-6 pt-4 border-t border-color flex justify-between items-center flex-wrap gap-3">
            <span className="text-sm text-secondary">
              Click a row to toggle readiness. “Matches vault” uses loose filename matching — verify the correct
              file yourself.
            </span>
            <button
              type="button"
              className="text-primary font-medium text-sm flex items-center gap-1"
              onClick={() => navigate('/storage')}
            >
              Open document vault →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
