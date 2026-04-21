import { useDeferredValue, useState } from 'react';
import {
  ArrowRightCircle,
  Briefcase,
  ChevronDown,
  ChevronUp,
  FileDown,
  Loader2,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { FormattedMarkdown } from '../components/FormattedMarkdown';
import { useApp } from '../context/AppContext';
import { showToast } from '../utils/toast';
import { downloadCsv } from '../utils/csvExport';
import './LoanRecommendations.css';
import './workspaceInsights.css';

export function LoanRecommendations() {
  const { data, compareLoans, getLoanEligibility, applyForLoan, fetchLoansInsights } = useApp();
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [eligibilityId, setEligibilityId] = useState(null);
  const [eligibilityResults, setEligibilityResults] = useState({});
  const [expandedId, setExpandedId] = useState(null);
  const [isComparing, setIsComparing] = useState(false);
  const [applyingId, setApplyingId] = useState(null);
  const [loansInsight, setLoansInsight] = useState(null);
  const [loansInsightSource, setLoansInsightSource] = useState(null);
  const [isLoansInsightLoading, setIsLoansInsightLoading] = useState(false);
  const loans = data?.loans || [];
  const profile = data?.profile;
  const lastCompared = data?.lastLoansComparedAt;

  const filteredLoans = loans.filter((loan) => {
    const haystack = `${loan.bank} ${loan.type} ${loan.purpose}`.toLowerCase();
    return haystack.includes(deferredSearchTerm.trim().toLowerCase());
  });

  async function handleCompare() {
    setIsComparing(true);
    try {
      const message = await compareLoans();
      showToast(message);
    } catch (error) {
      showToast(error.message);
    } finally {
      setIsComparing(false);
    }
  }

  async function handleLoansInsight() {
    setIsLoansInsightLoading(true);
    try {
      const res = await fetchLoansInsights();
      setLoansInsight(res.analysis || '');
      setLoansInsightSource(res.source || 'rules');
      showToast(res.source === 'openai' ? 'Briefing ready.' : 'Briefing generated from your workspace data.');
    } catch (error) {
      showToast(error.message);
    } finally {
      setIsLoansInsightLoading(false);
    }
  }

  async function handleApply(loanId) {
    setApplyingId(loanId);
    try {
      const message = await applyForLoan(loanId);
      showToast(message);
    } catch (error) {
      showToast(error.message);
    } finally {
      setApplyingId(null);
    }
  }

  async function handleEligibility(loanId) {
    setEligibilityId(loanId);
    try {
      const result = await getLoanEligibility(loanId);
      setEligibilityResults((prev) => ({ ...prev, [loanId]: result }));
      setExpandedId(loanId);
      showToast(result.eligible ? '✅ Eligible!' : '⚠️ Missing documents — see details below.');
    } catch (error) {
      showToast(error.message);
    } finally {
      setEligibilityId(null);
    }
  }

  function toggleExpanded(loanId) {
    setExpandedId((prev) => (prev === loanId ? null : loanId));
  }

  function handleExportCsv() {
    if (loans.length === 0) {
      showToast('Nothing to export yet.');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsv(
      `compliassist-loans-${stamp}.csv`,
      [
        { key: 'bank', label: 'Bank' },
        { key: 'type', label: 'Programme' },
        { key: 'productCode', label: 'Product code' },
        { key: 'purpose', label: 'Purpose' },
        { key: 'interest', label: 'Interest' },
        { key: 'amount', label: 'Amount range' },
        { key: 'tenure', label: 'Tenure' },
        { key: 'fitScore', label: 'Fit score' },
        { key: 'status', label: 'Status' },
      ],
      loans.map((l) => ({
        ...l,
        fitScore: typeof l.fitScore === 'number' ? l.fitScore : '',
      })),
    );
    showToast('Downloading lending programmes as CSV.');
  }

  return (
    <div className="loans-container">
      <div className="loans-header">
        <div>
          <h2 className="text-2xl font-bold mb-2">Lending programmes</h2>
          <p className="text-secondary">
            Fit scores are recomputed from your <strong>MSME profile</strong> (industry, legal form, headcount, MSME
            class, Udyam, PAN, vintage) plus each programme’s purpose and your <strong>document vault</strong>. Click{' '}
            <strong>Compare programmes</strong> after profile edits to refresh ranking.
          </p>
          {profile ? (
            <p className="loan-profile-context" role="status">
              <Briefcase size={16} aria-hidden />
              <span>
                Current ranking context: <strong>{profile.industry || 'Industry not set'}</strong>
                {profile.businessType ? ` · ${profile.businessType}` : ''}
                {typeof profile.employees === 'number' ? ` · ${profile.employees} employees` : ''}
                {profile.companySize ? ` · ${profile.companySize}` : ''}
                {profile.location ? ` · ${profile.location}` : ''}.
              </span>
            </p>
          ) : null}
          {lastCompared && (
            <p className="text-xs text-secondary mt-2">
              Last comparison: <code className="loan-meta-code">{lastCompared}</code>
            </p>
          )}
        </div>
        <div className="loan-actions">
          <div className="search-box">
            <Search size={18} className="text-secondary" />
            <input
              type="text"
              placeholder="Search programmes…"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </div>
          <button className="btn-primary" onClick={handleCompare} disabled={isComparing}>
            {isComparing ? <RefreshCw size={18} className="spinning" /> : <SlidersHorizontal size={18} />}
            {isComparing ? 'Updating…' : 'Compare programmes'}
          </button>
          <button
            type="button"
            className="btn-secondary loans-ai-brief-btn"
            onClick={handleLoansInsight}
            disabled={isLoansInsightLoading || loans.length === 0}
          >
            {isLoansInsightLoading ? (
              <>
                <Loader2 size={16} className="spinning" /> Analyzing…
              </>
            ) : (
              <>
                <Sparkles size={16} /> AI briefing
              </>
            )}
          </button>
          <button type="button" className="btn-secondary" onClick={handleExportCsv} disabled={loans.length === 0}>
            <FileDown size={16} /> Export CSV
          </button>
        </div>
      </div>

      {loansInsight && (
        <section className="workspace-insights-panel" aria-label="AI loan briefing">
          <div className="workspace-insights-panel__toolbar">
            <span className="badge badge-ai" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
              <Sparkles size={12} /> Briefing
            </span>
            <span className="workspace-insights-panel__meta">
              Source: {loansInsightSource === 'openai' ? 'OpenAI · workspace data' : 'CompliAssist · rules engine'}
            </span>
          </div>
          <div className="workspace-insights-panel__body">
            <FormattedMarkdown text={loansInsight} />
          </div>
        </section>
      )}

      <div className="flex-col gap-6">
        {loans.length === 0 ? (
          <div className="card empty-state">
            <Briefcase size={28} />
            <div>
              <strong>No lending programmes in this workspace</strong>
              <p>When programmes are available, compare them, run a briefing, and export a CSV for your credit memo pack.</p>
            </div>
          </div>
        ) : filteredLoans.length === 0 ? (
          <div className="card empty-state">
            <Search size={28} />
            <div>
              <strong>No matches for that search</strong>
              <p>Try a shorter keyword (bank name, purpose, or programme type).</p>
            </div>
          </div>
        ) : null}
        {filteredLoans.map((loan) => {
          const result = eligibilityResults[loan.id];
          const isExpanded = expandedId === loan.id;
          const isChecking = eligibilityId === loan.id;

          return (
            <div key={loan.id} className="card loan-card">
              <div className="loan-grid text-sm">
                <div className="flex items-center gap-4">
                  <div className="bank-logo">{loan.logoText}</div>
                  <div>
                    <h3 className="text-lg font-bold">{loan.bank}</h3>
                    <p className="text-secondary">{loan.type}</p>
                  </div>
                </div>

                <div>
                  <span className="text-secondary font-bold text-xs uppercase letter-spacing">
                    Interest Rate
                  </span>
                  <div className="text-xl font-bold text-primary mt-1">{loan.interest}</div>
                  <div className="loan-fit-pill mt-2">
                    Programme fit <strong>{loan.fitScore ?? '—'}</strong>/100 · Purpose{' '}
                    <strong>{loan.purposeFit || '—'}</strong>
                  </div>
                </div>

                <div>
                  <span className="text-secondary font-bold text-xs uppercase letter-spacing">
                    Max Amount
                  </span>
                  <div className="text-lg font-bold mt-1">{loan.amount}</div>
                </div>

                <div>
                  <span className="text-secondary font-bold text-xs uppercase letter-spacing">
                    Tenure
                  </span>
                  <div className="text-lg font-bold mt-1">{loan.tenure}</div>
                </div>

                <div>
                  <span className="text-secondary font-bold text-xs uppercase letter-spacing">
                    Purpose
                  </span>
                  <div className="text-lg font-bold mt-1">{loan.purpose}</div>
                </div>

                <div className="flex-col items-center gap-2 w-full">
                  <button
                    className="btn-primary w-full"
                    onClick={() => handleEligibility(loan.id)}
                    disabled={isChecking}
                  >
                    {isChecking ? (
                      <><Loader2 size={14} className="spinning" /> Checking...</>
                    ) : (
                      <><ArrowRightCircle size={14} /> Check Eligibility</>
                    )}
                  </button>
                  <button
                    className="btn-secondary w-full"
                    type="button"
                    onClick={() => handleApply(loan.id)}
                    disabled={applyingId === loan.id}
                  >
                    {applyingId === loan.id ? (
                      <><Loader2 size={14} className="spinning" /> Starting…</>
                    ) : (
                      <><Briefcase size={14} /> Start application</>
                    )}
                  </button>
                  <p className="text-xs text-secondary text-center">
                    Marks this programme in your workspace; complete KYC on the bank portal.
                  </p>
                </div>
              </div>

              <div className="loan-meta-row">
                {loan.productCode && (
                  <span>
                    Product <code className="loan-meta-code">{loan.productCode}</code>
                  </span>
                )}
                {loan.processingNote && <span>{loan.processingNote}</span>}
              </div>

              {loan.fitReasons && loan.fitReasons.length > 0 && (
                <div className="loan-reasons">
                  <span className="loan-reasons-label">Why this rank</span>
                  <ul>
                    {loan.fitReasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="loan-footer mt-6 pt-4 border-t">
                <div className="loan-features">
                  {loan.features.map((feature) => (
                    <div key={feature} className="flex items-center gap-2 text-secondary">
                      <span className="bullet"></span>
                      {feature}
                    </div>
                  ))}
                </div>
                {result && (
                  <button
                    className="text-secondary flex items-center gap-1 hover:text-primary"
                    onClick={() => toggleExpanded(loan.id)}
                  >
                    {isExpanded ? (
                      <><ChevronUp size={16} /> Hide eligibility</>
                    ) : (
                      <><ChevronDown size={16} /> Show eligibility</>
                    )}
                  </button>
                )}
              </div>

              {/* Inline eligibility result */}
              {result && isExpanded && (
                <div
                  style={{
                    marginTop: 12,
                    padding: '12px 16px',
                    borderRadius: 8,
                    background: result.eligible
                      ? 'rgba(34,197,94,0.08)'
                      : 'rgba(239,68,68,0.07)',
                    border: `1px solid ${result.eligible ? 'var(--success)' : 'var(--danger)'}`,
                  }}
                >
                  <p style={{ fontWeight: 600, color: result.eligible ? 'var(--success)' : 'var(--danger)', marginBottom: 6 }}>
                    {result.eligible ? '✅ Eligible' : '⚠️ Not yet eligible'}
                    {typeof result.fitScore === 'number' && (
                      <span style={{ fontWeight: 500, marginLeft: 8, color: 'var(--text-secondary)' }}>
                        Fit {result.fitScore}/100 · purpose {result.purposeFit || '—'}
                      </span>
                    )}
                  </p>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{result.message}</p>
                  {!result.eligible && result.missingDocs && result.missingDocs.length > 0 && (
                    <div style={{ marginTop: 8 }}>
                      <strong style={{ fontSize: 12 }}>Missing documents:</strong>
                      <ul style={{ margin: '4px 0 0 16px', fontSize: 13 }}>
                        {result.missingDocs.map((doc) => (
                          <li key={doc}>{doc}</li>
                        ))}
                      </ul>
                      <p style={{ fontSize: 12, marginTop: 6, color: 'var(--text-secondary)' }}>
                        Upload these to the <strong>Document Vault</strong> to complete your eligibility.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
