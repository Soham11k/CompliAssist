import { sanitizeAssistantReply } from './assistantSanitize.js';
import { buildSlimWorkspacePayload, runLlmCompletion } from './assistantLlm.js';
import {
  enrichLoans,
  enrichSchemes,
  schemeEligibilityDecision,
  loanEligibilityDecision,
} from './recommendations.js';

const INSIGHTS_MAX_OUT = 1536;

function buildSchemesPayload(storeData) {
  const profile = storeData.profile || {};
  const docs = storeData.documents || [];
  const schemes = enrichSchemes(storeData.schemes, profile, docs);
  return {
    company: profile.companyName,
    industry: profile.industry,
    employees: profile.employees,
    udyam: profile.udyamRegistration,
    lastSchemesScanAt: storeData.lastSchemesScanAt,
    documentNames: docs.map((d) => d.name),
    schemes: schemes.map((s) => ({
      id: s.id,
      title: s.title,
      ministry: s.ministry,
      referenceCode: s.referenceCode,
      match: s.match,
      tags: s.tags,
      fitReasons: s.fitReasons,
      missingVaultKeywords: s.docGapLabels,
      eligibility: String(s.eligibility || '').slice(0, 400),
      benefits: String(s.benefits || '').slice(0, 400),
      decision: schemeEligibilityDecision(s, profile, docs),
    })),
  };
}

function buildLoansPayload(storeData) {
  const profile = storeData.profile || {};
  const docs = storeData.documents || [];
  const loans = enrichLoans(storeData.loans, profile, docs);
  return {
    company: profile.companyName,
    industry: profile.industry,
    employees: profile.employees,
    lastLoansComparedAt: storeData.lastLoansComparedAt,
    documentNames: docs.map((d) => d.name),
    loans: loans.map((l) => ({
      id: l.id,
      bank: l.bank,
      type: l.type,
      productCode: l.productCode,
      purpose: l.purpose,
      interest: l.interest,
      fitScore: l.fitScore,
      purposeFit: l.purposeFit,
      fitReasons: l.fitReasons,
      missingVaultKeywords: l.docGapLabels,
      decision: loanEligibilityDecision(l, profile, docs),
    })),
  };
}

function deterministicSchemesBrief(storeData) {
  const payload = buildSchemesPayload(storeData);
  const lines = payload.schemes.map(
    (s) =>
      `• **${s.title}** — match **${s.match}%**${s.decision.eligible ? ' (meets doc+threshold gate)' : ' (gaps remain)'}\n  _${(s.fitReasons && s.fitReasons[0]) || 'Open card for rationale.'}_`,
  );
  return `## Programme summary\n\n${lines.join('\n\n')}\n\n**Next steps:** upload clearly named files (for example **udyam**, **pan**, **gst**, **bank**) where required, then choose **Refresh eligibility**.`;
}

function deterministicLoansBrief(storeData) {
  const payload = buildLoansPayload(storeData);
  const ranked = [...payload.loans].sort((a, b) => (b.fitScore || 0) - (a.fitScore || 0));
  const lines = ranked.map(
    (l) =>
      `• **${l.bank}** — ${l.type} · fit **${l.fitScore}/100** · purpose **${l.purposeFit}**${l.decision.eligible ? ' · docs OK' : ' · missing vault keywords'}\n  _${(l.fitReasons && l.fitReasons[0]) || 'See card for rationale.'}_`,
  );
  return `## Lending summary\n\n${lines.join('\n\n')}\n\n**Next steps:** upload **PAN**, **GST**, and **bank** evidence with clear filenames, then run **Compare programmes**.`;
}

/**
 * @returns {Promise<{ analysis: string, source: 'openai' | 'rules' }>}
 */
export async function analyzeSchemesInsights(storeData) {
  const payload = buildSchemesPayload(storeData);
  const slim = buildSlimWorkspacePayload(storeData);
  const userPrompt = `You are producing a **Government schemes briefing** for one MSME workspace.

**Scoring payload (authoritative numbers and reasons):**
\`\`\`json
${JSON.stringify(payload, null, 2)}
\`\`\`

**Extra workspace context (summary):**
\`\`\`json
${JSON.stringify(
    {
      profile: slim.profile,
      documents: slim.documents,
      dashboard: slim.dashboard,
    },
    null,
    2,
  )}
\`\`\`

**Task:** Write 4–8 short sections in Markdown:
1. Executive summary (2–3 sentences)
2. Ranked priorities (which scheme to pursue first and why — use match % and fitReasons)
3. Documentation gaps (use missingVaultKeywords / decision)
4. Risks / caveats (programmes change; verify official portals)
5. Concrete next actions inside this app (Document Storage, refresh scan)

Do not invent ministry URLs or circular dates. If data is thin, say so.`;

  const systemInstruction = `You are **CompliAssist — Govt schemes analyst**. Ground every numeric claim in the JSON. No legal advice; encourage verifying circulars with a CA or consultant.`;

  const run = await runLlmCompletion({
    systemInstruction,
    userPrompt,
    generationConfig: {
      maxOutputTokens: INSIGHTS_MAX_OUT,
      temperature: 0.3,
    },
    logPrefix: '[OpenAI schemes insights]',
    coolDownOnFailure: false,
    abortModelFallbackOnAccountQuota: true,
  });

  if (run.ok) {
    return { analysis: sanitizeAssistantReply(run.text), source: 'openai' };
  }

  return {
    analysis: sanitizeAssistantReply(deterministicSchemesBrief(storeData)),
    source: 'rules',
  };
}

/**
 * @returns {Promise<{ analysis: string, source: 'openai' | 'rules' }>}
 */
export async function analyzeLoansInsights(storeData) {
  const payload = buildLoansPayload(storeData);
  const slim = buildSlimWorkspacePayload(storeData);
  const userPrompt = `You are producing a **MSME lending briefing** for one workspace.

**Lending payload (authoritative fit scores and reasons):**
\`\`\`json
${JSON.stringify(payload, null, 2)}
\`\`\`

**Extra workspace context:**
\`\`\`json
${JSON.stringify(
    {
      profile: slim.profile,
      documents: slim.documents,
      dashboard: slim.dashboard,
    },
    null,
    2,
  )}
\`\`\`

**Task:** Write 4–8 short sections in Markdown:
1. Executive summary — best-fit lender and why
2. Comparison table in prose (rates are ranges from JSON only)
3. Purpose alignment (purposeFit) and when to strengthen with capex evidence
4. Documentation gaps from missingVaultKeywords
5. Suggested sequence (which eligibility check first)

Do not promise approval. No invented bank URLs.`;

  const systemInstruction = `You are **CompliAssist — lending analyst**. Use only JSON facts. Not regulated financial advice; borrower must complete KYC on the lender channel.`;

  const run = await runLlmCompletion({
    systemInstruction,
    userPrompt,
    generationConfig: {
      maxOutputTokens: INSIGHTS_MAX_OUT,
      temperature: 0.3,
    },
    logPrefix: '[OpenAI loans insights]',
    coolDownOnFailure: false,
    abortModelFallbackOnAccountQuota: true,
  });

  if (run.ok) {
    return { analysis: sanitizeAssistantReply(run.text), source: 'openai' };
  }

  return {
    analysis: sanitizeAssistantReply(deterministicLoansBrief(storeData)),
    source: 'rules',
  };
}
