import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileDown,
  Lightbulb,
  RefreshCw,
  Send,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { FormattedMarkdown } from '../components/FormattedMarkdown';
import { useApp } from '../context/AppContext';
import { showToast } from '../utils/toast';
import { downloadCsv } from '../utils/csvExport';
import './GovtSchemes.css';
import './workspaceInsights.css';

export function GovtSchemes() {
  const { data, scanSchemes, checkSchemeEligibility, applyForScheme, fetchSchemesInsights } = useApp();
  const [isScanning, setIsScanning] = useState(false);
  const [checkingId, setCheckingId] = useState(null);
  const [applyingId, setApplyingId] = useState(null);
  const [eligibilityResults, setEligibilityResults] = useState({});
  const [expandedId, setExpandedId] = useState(null);
  const [schemesInsight, setSchemesInsight] = useState(null);
  const [schemesInsightSource, setSchemesInsightSource] = useState(null);
  const [isInsightLoading, setIsInsightLoading] = useState(false);
  const schemes = data?.schemes || [];
  const eligibleCount = schemes.filter((s) => s.match >= 80).length;
  const lastScan = data?.lastSchemesScanAt;

  async function handleScan() {
    setIsScanning(true);
    try {
      const message = await scanSchemes();
      showToast(message);
    } catch (error) {
      showToast(error.message);
    } finally {
      setIsScanning(false);
    }
  }

  async function handleSchemesInsight() {
    setIsInsightLoading(true);
    try {
      const res = await fetchSchemesInsights();
      setSchemesInsight(res.analysis || '');
      setSchemesInsightSource(res.source || 'rules');
      showToast(res.source === 'openai' ? 'Briefing ready.' : 'Briefing generated from your workspace data.');
    } catch (error) {
      showToast(error.message);
    } finally {
      setIsInsightLoading(false);
    }
  }

  async function handleCheckEligibility(schemeId) {
    setCheckingId(schemeId);
    try {
      const result = await checkSchemeEligibility(schemeId);
      setEligibilityResults((prev) => ({ ...prev, [schemeId]: result }));
      setExpandedId(schemeId);
      showToast(result.eligible ? '✅ Eligible!' : '⚠️ Not yet eligible — see details below.');
    } catch (error) {
      showToast(error.message);
    } finally {
      setCheckingId(null);
    }
  }

  function toggleExpanded(schemeId) {
    setExpandedId((prev) => (prev === schemeId ? null : schemeId));
  }

  async function handleApply(schemeId) {
    setApplyingId(schemeId);
    try {
      const message = await applyForScheme(schemeId);
      showToast(message);
    } catch (error) {
      showToast(error.message);
    } finally {
      setApplyingId(null);
    }
  }

  function statusLabel(scheme) {
    if (scheme.status === 'APPLICATION_STARTED') {
      return 'Application in progress';
    }
    return 'Recommended';
  }

  function handleExportCsv() {
    if (schemes.length === 0) {
      showToast('Nothing to export yet.');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsv(
      `compliassist-schemes-${stamp}.csv`,
      [
        { key: 'title', label: 'Title' },
        { key: 'referenceCode', label: 'Reference code' },
        { key: 'ministry', label: 'Ministry / source' },
        { key: 'match', label: 'Match %' },
        { key: 'status', label: 'Status' },
        { key: 'tagsJoined', label: 'Tags' },
      ],
      schemes.map((s) => ({
        ...s,
        tagsJoined: (s.tags || []).join('; '),
      })),
    );
    showToast('Downloading schemes as CSV.');
  }

  return (
    <div className="schemes-container">
      <div className="schemes-hero">
        <div className="hero-content">
          <span className="badge badge-ai mb-4">
            <Zap size={12} /> PROFILE & DOCUMENT VAULT
          </span>
          <h1 className="hero-title">Government programmes</h1>
          <p className="hero-desc">
            Each programme includes a <strong>reference code</strong>, <strong>portal guidance</strong>, and an
            eligibility score from your MSME profile and securely indexed vault filenames (for example udyam, PAN,
            GST, bank statements). Refresh to update scores and record a timestamp for your records.
          </p>
          {lastScan && (
            <p className="hero-scan-stamp">
              Last eligibility refresh: <code>{lastScan}</code>
            </p>
          )}
          <div className="hero-stats">
            <div className="hero-stat">
              <strong>{schemes.length}</strong>
              <span>Programmes tracked</span>
            </div>
            <div className="hero-stat">
              <strong>{eligibleCount}</strong>
              <span>High Match (80%+)</span>
            </div>
            <div className="hero-stat">
              <strong>{schemes.length - eligibleCount}</strong>
              <span>Need Docs / Profile</span>
            </div>
          </div>
          <div className="schemes-hero-actions mt-6">
            <button className="btn-white" onClick={handleScan} disabled={isScanning}>
              {isScanning ? (
                <>
                  <RefreshCw size={16} className="spinning" /> Scanning...
                </>
              ) : (
                'Refresh eligibility'
              )}
            </button>
            <button
              type="button"
              className="btn-white schemes-ai-brief-btn"
              onClick={handleSchemesInsight}
              disabled={isInsightLoading || schemes.length === 0}
            >
              {isInsightLoading ? (
                <>
                  <RefreshCw size={16} className="spinning" /> Analyzing…
                </>
              ) : (
                <>
                  <Sparkles size={16} /> AI briefing
                </>
              )}
            </button>
            <button type="button" className="btn-white" onClick={handleExportCsv} disabled={schemes.length === 0}>
              <FileDown size={16} /> Export CSV
            </button>
          </div>
        </div>
        <div className="hero-icon">
          <Lightbulb size={120} strokeWidth={1} />
        </div>
      </div>

      {schemesInsight && (
        <section className="workspace-insights-panel" aria-label="AI scheme briefing">
          <div className="workspace-insights-panel__toolbar">
            <span className="badge badge-ai" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
              <Sparkles size={12} /> Briefing
            </span>
            <span className="workspace-insights-panel__meta">
              Source: {schemesInsightSource === 'openai' ? 'OpenAI · workspace data' : 'CompliAssist · rules engine'}
            </span>
          </div>
          <div className="workspace-insights-panel__body">
            <FormattedMarkdown text={schemesInsight} />
          </div>
        </section>
      )}

      {schemes.length === 0 ? (
        <div className="card empty-state" style={{ marginTop: '1rem' }}>
          <Lightbulb size={28} />
          <div>
            <strong>No programmes in this workspace</strong>
            <p>Once schemes are available, you can refresh eligibility, run an AI briefing, and export a CSV for stakeholders.</p>
          </div>
        </div>
      ) : (
      <div className="schemes-grid">
        {schemes.map((scheme) => {
          const result = eligibilityResults[scheme.id];
          const isExpanded = expandedId === scheme.id;
          const isChecking = checkingId === scheme.id;

          return (
            <div key={scheme.id} className="card scheme-card flex-col">
              <div className="flex justify-between items-start gap-4 mb-4">
                <div className="flex gap-2 scheme-tag-row flex-wrap">
                  {scheme.tags.map((tag) => (
                    <span key={tag} className="scheme-tag">
                      {tag}
                    </span>
                  ))}
                </div>
                <div className="match-score">
                  <Award size={16} />
                  {scheme.match}% Match
                </div>
              </div>

              <h3 className="scheme-title">{scheme.title}</h3>
              <p className="scheme-ministry">{scheme.ministry}</p>
              {scheme.referenceCode && (
                <p className="scheme-ref">
                  Reference <code>{scheme.referenceCode}</code>
                </p>
              )}
              {scheme.officialPortal && <p className="scheme-portal">{scheme.officialPortal}</p>}

              {scheme.fitReasons && scheme.fitReasons.length > 0 && (
                <div className="scheme-why">
                  <span className="scheme-why-label">Why this score</span>
                  <ul>
                    {scheme.fitReasons.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="scheme-details mt-4">
                <div className="detail-section">
                  <h4 className="section-label">ELIGIBILITY CRITERIA</h4>
                  <p className="detail-text">{scheme.eligibility}</p>
                </div>

                <div className="detail-section mt-4">
                  <h4 className="section-label">BENEFITS</h4>
                  <p className="detail-text">{scheme.benefits}</p>
                </div>

                {/* Eligibility check result panel */}
                {result && isExpanded && (
                  <div
                    className="detail-section mt-4"
                    style={{
                      background: result.eligible
                        ? 'rgba(34,197,94,0.08)'
                        : 'rgba(239,68,68,0.07)',
                      border: `1px solid ${result.eligible ? 'var(--success)' : 'var(--danger)'}`,
                      borderRadius: 8,
                      padding: '12px 16px',
                    }}
                  >
                    <h4 className="section-label" style={{ color: result.eligible ? 'var(--success)' : 'var(--danger)' }}>
                      {result.eligible ? '✅ ELIGIBLE' : '⚠️ NOT YET ELIGIBLE'}
                    </h4>
                    <p className="detail-text" style={{ marginTop: 6 }}>
                      {result.message}
                    </p>
                    {!result.eligible && result.missingDocs && result.missingDocs.length > 0 && (
                      <div style={{ marginTop: 8 }}>
                        <strong style={{ fontSize: 12 }}>Missing documents:</strong>
                        <ul style={{ margin: '4px 0 0 16px', fontSize: 13 }}>
                          {result.missingDocs.map((doc) => (
                            <li key={doc}>{doc}</li>
                          ))}
                        </ul>
                        <p style={{ fontSize: 12, marginTop: 6, color: 'var(--text-secondary)' }}>
                          Upload these in the <strong>Document Vault</strong> to improve eligibility.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <div className="scheme-footer mt-6">
                  <span className="scheme-status">
                    <CheckCircle2 size={14} />
                    {statusLabel(scheme)}
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
                    <button
                      className="btn-primary w-full"
                      onClick={() => handleCheckEligibility(scheme.id)}
                      disabled={isChecking}
                    >
                      {isChecking ? (
                        <>
                          <RefreshCw size={14} className="spinning" /> Checking...
                        </>
                      ) : (
                        'Check Eligibility →'
                      )}
                    </button>
                    <button
                      className="btn-secondary w-full"
                      type="button"
                      onClick={() => handleApply(scheme.id)}
                      disabled={applyingId === scheme.id}
                    >
                      {applyingId === scheme.id ? (
                        <>
                          <RefreshCw size={14} className="spinning" /> Submitting…
                        </>
                      ) : (
                        <>
                          <Send size={14} /> Start application
                        </>
                      )}
                    </button>
                    {result && (
                      <button
                        className="text-secondary"
                        style={{ fontSize: 12, background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}
                        onClick={() => toggleExpanded(scheme.id)}
                      >
                        {isExpanded ? <><ChevronUp size={14} /> Hide result</> : <><ChevronDown size={14} /> Show result</>}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}
