import { buildBootstrap } from './store.js';

/** After all models fail, pause external calls to avoid log / quota storms. */
let llmPauseUntil = 0;
const OPENAI_TIMEOUT_MS = Number(
  process.env.OPENAI_TIMEOUT_MS || process.env.GEMINI_TIMEOUT_MS || 45000,
);
const OPENAI_PAUSE_MS = Number(
  process.env.OPENAI_PAUSE_AFTER_FAILURE_MS || process.env.GEMINI_PAUSE_AFTER_FAILURE_MS || 90000,
);

const OPENAI_CHAT_URL = `${String(process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')}/chat/completions`;

function resolveApiKey() {
  let key = process.env.OPENAI_API_KEY;
  if (!key) return '';
  key = String(key).trim();
  if (key.charCodeAt(0) === 0xfeff) {
    key = key.slice(1);
  }
  key = key.replace(/^["']|["']$/g, '').trim();
  return key;
}

function isOpenAiDisabled() {
  const v = String(process.env.OPENAI_DISABLE || process.env.GEMINI_DISABLE || '').toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

const MODEL_FALLBACK_CHAIN = ['gpt-4o-mini', 'gpt-4o', 'gpt-3.5-turbo'];

function resolvePreferredModelName() {
  return String(process.env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL).trim() || DEFAULT_OPENAI_MODEL;
}

function modelCandidates() {
  const preferred = resolvePreferredModelName();
  const extra = String(process.env.OPENAI_MODEL_FALLBACKS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set([preferred, ...extra, ...MODEL_FALLBACK_CHAIN])];
}

function truncate(text, max) {
  const s = String(text || '');
  if (s.length <= max) return s;
  return `${s.slice(0, max)}…`;
}

/**
 * Smaller JSON than full bootstrap — fewer tokens, fewer quota spikes, same factual signals.
 */
function buildSlimWorkspacePayload(storeData) {
  const boot = buildBootstrap(storeData);
  return {
    profile: {
      companyName: boot.profile?.companyName,
      industry: boot.profile?.industry,
      businessType: boot.profile?.businessType,
      companySize: boot.profile?.companySize,
      location: boot.profile?.location,
      employees: boot.profile?.employees,
      udyamRegistration: boot.profile?.udyamRegistration,
      verificationStatus: boot.profile?.verificationStatus,
      description: truncate(boot.profile?.description, 900),
    },
    settings: {
      timezone: boot.settings?.timezone,
      language: boot.settings?.language,
    },
    compliances: (boot.compliances || []).map((c) => ({
      id: c.id,
      title: c.title,
      status: c.status,
      date: c.date,
    })),
    alerts: (boot.alerts || []).slice(0, 20).map((a) => ({
      id: a.id,
      title: a.title,
      type: a.type,
      status: a.status,
      date: a.date,
    })),
    schemes: (boot.schemes || []).map((s) => ({
      id: s.id,
      title: s.title,
      ministry: s.ministry,
      match: s.match,
      tags: s.tags,
      referenceCode: s.referenceCode,
    })),
    loans: (boot.loans || []).map((l) => ({
      id: l.id,
      bank: l.bank,
      type: l.type,
      purpose: l.purpose,
      interest: l.interest,
      fitScore: l.fitScore,
      purposeFit: l.purposeFit,
    })),
    documents: (boot.documents || []).map((d) => ({
      name: d.name,
      type: d.type,
      bytes: d.bytes,
    })),
    dashboard: boot.dashboard
      ? {
          score: boot.dashboard.score,
          healthLabel: boot.dashboard.healthLabel,
          openAlertCount: boot.dashboard.openAlertCount,
        }
      : null,
    lastSchemesScanAt: boot.lastSchemesScanAt,
    lastLoansComparedAt: boot.lastLoansComparedAt,
    chatTail: (storeData.assistantHistory || []).slice(-4).map((m) => ({
      role: m.role,
      text: truncate(m.text, 500),
    })),
  };
}

function formatPriorTurns(assistantHistory) {
  const prior = (assistantHistory || []).slice(-6);
  if (prior.length === 0) {
    return '(no prior messages in this session)';
  }
  return prior
    .map((m) => `**${String(m.role || '').toUpperCase()}:** ${truncate(m.text, 600)}`)
    .join('\n\n');
}

function isLikelyAccountQuotaExhausted(message, providerCode) {
  const m = String(message || '').toLowerCase();
  const c = String(providerCode || '').toLowerCase();
  if (c === 'insufficient_quota' || c === 'billing_hard_limit') {
    return true;
  }
  if (!m.includes('429') && !m.includes('quota') && !m.includes('insufficient')) {
    return false;
  }
  return (
    m.includes('exceeded your current quota') ||
    m.includes('billing') ||
    m.includes('quota exceeded') ||
    m.includes('insufficient_quota') ||
    m.includes('resource has been exhausted')
  );
}

function shortFailureHint(error) {
  const msg = error?.message || String(error);
  if (msg.includes('429') || msg.includes('rate limit') || msg.includes('quota')) {
    return 'OpenAI quota or rate limit (check billing or retry later).';
  }
  if (msg.includes('404') || msg.includes('not found') || msg.includes('model')) {
    return 'Model name not available for this API key.';
  }
  if (msg.includes('401') || msg.includes('403') || msg.includes('invalid_api_key')) {
    return 'API key rejected or lacks permission.';
  }
  if (msg.includes('fetch') || msg.includes('network') || msg.includes('ECONNREFUSED')) {
    return 'Network error reaching OpenAI.';
  }
  return truncate(msg.replace(/\s+/g, ' '), 120);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * @param {{ apiKey: string, model: string, systemInstruction: string, userPrompt: string, maxOutputTokens?: number, temperature?: number, signal?: AbortSignal }} opts
 */
async function openaiChatCompletion(opts) {
  const { apiKey, model, systemInstruction, userPrompt, maxOutputTokens = 2048, temperature = 0.35, signal } = opts;
  const maxTokens = Math.min(Math.max(1, Number(maxOutputTokens) || 2048), 16384);
  const res = await fetch(OPENAI_CHAT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: maxTokens,
      temperature,
    }),
    signal,
  });
  const raw = await res.text();
  let data;
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    const err = new Error(raw.slice(0, 240) || `HTTP ${res.status}`);
    err.httpStatus = res.status;
    throw err;
  }
  if (!res.ok) {
    const msg = data?.error?.message || raw || `HTTP ${res.status}`;
    const err = new Error(`OpenAI ${res.status}: ${msg}`);
    err.httpStatus = res.status;
    err.providerCode = data?.error?.code || data?.error?.type;
    throw err;
  }
  const text = data?.choices?.[0]?.message?.content;
  return String(text || '').trim();
}

/**
 * Shared OpenAI HTTP runner (chat, insights, etc.).
 * @param {{ systemInstruction: string, userPrompt: string, generationConfig: object, logPrefix?: string, coolDownOnFailure?: boolean, abortModelFallbackOnAccountQuota?: boolean }} opts
 * @returns {Promise<
 *   | { ok: true, text: string, modelUsed: string }
 *   | { ok: false, skipped?: boolean, circuitPaused?: boolean, attempted: boolean, hint?: string }
 * >}
 */
export async function runLlmCompletion({
  systemInstruction,
  userPrompt,
  generationConfig,
  logPrefix = '[OpenAI]',
  coolDownOnFailure = true,
  abortModelFallbackOnAccountQuota = false,
}) {
  if (isOpenAiDisabled()) {
    return { ok: false, skipped: true, attempted: false };
  }

  const apiKey = resolveApiKey();
  if (!apiKey) {
    return { ok: false, attempted: false };
  }

  if (Date.now() < llmPauseUntil) {
    return { ok: false, circuitPaused: true, attempted: false };
  }

  const candidates = modelCandidates();
  let lastError = null;
  let stoppedEarlyForQuota = false;
  const maxOutputTokens = generationConfig?.maxOutputTokens ?? generationConfig?.max_tokens;
  const temperature = generationConfig?.temperature ?? 0.35;

  for (let i = 0; i < candidates.length; i += 1) {
    const modelName = candidates[i];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), OPENAI_TIMEOUT_MS);
    try {
      const text = await openaiChatCompletion({
        apiKey,
        model: modelName,
        systemInstruction,
        userPrompt,
        maxOutputTokens,
        temperature,
        signal: controller.signal,
      });
      if (text.length > 0) {
        llmPauseUntil = 0;
        if (i > 0) {
          console.warn(`${logPrefix} OK using "${modelName}" (after earlier model(s) failed).`);
        }
        return { ok: true, text, modelUsed: modelName };
      }
    } catch (error) {
      const normalizedError =
        error?.name === 'AbortError'
          ? Object.assign(new Error(`OpenAI request timed out after ${OPENAI_TIMEOUT_MS}ms`), {
              httpStatus: error.httpStatus,
              providerCode: error.providerCode,
            })
          : error;
      lastError = normalizedError;
      const msg = normalizedError?.message || String(normalizedError);
      const providerCode = normalizedError?.providerCode;
      const is429 = error?.httpStatus === 429 || msg.includes('429') || msg.includes('rate limit');
      if (
        abortModelFallbackOnAccountQuota &&
        isLikelyAccountQuotaExhausted(msg, providerCode)
      ) {
        console.warn(
          `${logPrefix} Account quota / billing limit on "${modelName}" — skipping other models for this request.`,
        );
        stoppedEarlyForQuota = true;
        break;
      }
      if (i < candidates.length - 1) {
        console.warn(`${logPrefix} "${modelName}" failed${is429 ? ' (quota/rate)' : ''}, trying next…`);
        if (is429) {
          await delay(900);
        }
      } else {
        console.error(logPrefix, truncate(msg, 400));
      }
    } finally {
      clearTimeout(timer);
    }
  }

  if (lastError && stoppedEarlyForQuota) {
    console.warn(`${logPrefix} Built-in model fallback (${shortFailureHint(lastError)}).`);
  } else if (lastError) {
    console.error(`${logPrefix} All models failed. Last:`, truncate(lastError?.message || String(lastError), 300));
  }

  if (coolDownOnFailure) {
    llmPauseUntil = Date.now() + OPENAI_PAUSE_MS;
    console.warn(
      `${logPrefix} Cooling down for ${Math.round(OPENAI_PAUSE_MS / 1000)}s (built-in assistant will answer meanwhile).`,
    );
  }

  return {
    ok: false,
    attempted: true,
    hint: lastError ? shortFailureHint(lastError) : 'Unknown error.',
  };
}

export { buildSlimWorkspacePayload };

/**
 * @returns {Promise<{ text: string | null, attempted: boolean, skipped: boolean, hint: string | null, modelUsed: string | null, circuitPaused?: boolean }>}
 */
export async function generateAssistantAnswer(question, storeData) {
  if (isOpenAiDisabled()) {
    return {
      text: null,
      attempted: false,
      skipped: true,
      hint: null,
      modelUsed: null,
      circuitPaused: false,
    };
  }

  const apiKey = resolveApiKey();
  if (!apiKey) {
    return {
      text: null,
      attempted: false,
      skipped: false,
      hint: null,
      modelUsed: null,
      circuitPaused: false,
    };
  }

  if (Date.now() < llmPauseUntil) {
    return {
      text: null,
      attempted: false,
      skipped: false,
      hint: null,
      modelUsed: null,
      circuitPaused: true,
    };
  }

  const slim = buildSlimWorkspacePayload(storeData);
  const contextJson = JSON.stringify(slim, null, 2);
  const historyBlock = formatPriorTurns(storeData.assistantHistory);

  const userPrompt = `You are answering for a single MSME workspace. Use ONLY the JSON below for factual claims about this company (filings, counts, loan rows, scheme rows, file names). If the JSON does not contain an answer, say what is missing and suggest which app page to open (e.g. Document Storage, Govt Schemes, Loan Recommendations).

**Style:** Use clear Markdown: short headings, **bold** labels, bullet lists where helpful. Do not invent portal URLs or circular dates.

**Prior conversation (for tone only — JSON wins on facts):**
${historyBlock}

**Workspace JSON:**
\`\`\`json
${contextJson}
\`\`\`

**User question:**
${question}`;

  const systemInstruction = `You are **CompliAssist**, an MSME compliance and financing copilot. You must:
- Ground every factual statement in the provided workspace JSON.
- Never give legal, tax, or regulated financial advice; suggest consulting a CA/CS or the official portal when appropriate.
- Keep answers concise but actionable (roughly 150–600 words unless the user asks for brevity).
- Never output API keys, tokens, or passwords.`;

  const generationConfig = {
    maxOutputTokens: 2048,
    temperature: 0.35,
  };

  const run = await runLlmCompletion({
    systemInstruction,
    userPrompt,
    generationConfig,
    logPrefix: '[OpenAI assistant]',
    coolDownOnFailure: true,
  });

  if (run.ok) {
    return {
      text: run.text,
      attempted: true,
      skipped: false,
      hint: null,
      modelUsed: run.modelUsed,
      circuitPaused: false,
    };
  }

  if (run.skipped) {
    return {
      text: null,
      attempted: false,
      skipped: true,
      hint: null,
      modelUsed: null,
      circuitPaused: false,
    };
  }

  if (run.circuitPaused) {
    return {
      text: null,
      attempted: false,
      skipped: false,
      hint: null,
      modelUsed: null,
      circuitPaused: true,
    };
  }

  return {
    text: null,
    attempted: run.attempted,
    skipped: false,
    hint: run.hint || 'Unknown error.',
    modelUsed: null,
    circuitPaused: false,
  };
}

export function isOpenAiConfigured() {
  return Boolean(resolveApiKey()) && !isOpenAiDisabled();
}

export function readOpenAiEnvSummary() {
  return {
    configured: Boolean(resolveApiKey()),
    disabled: isOpenAiDisabled(),
    preferredModel: resolvePreferredModelName(),
  };
}
