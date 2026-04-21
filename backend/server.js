import dotenv from 'dotenv';
import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync, promises as fs } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyCatalogueWorkspace } from './catalogues/applyCatalogueWorkspace.js';
import {
  getComplianceRegion,
  isIndiaMsmeCatalogue,
  normalizeComplianceRegion,
} from '../shared/complianceRegion.js';
import { normalizeStoredTimeZone } from '../shared/timezone.js';
import {
  generateAssistantAnswer,
  isOpenAiConfigured,
  readOpenAiEnvSummary,
} from './assistantLlm.js';
import { analyzeLoansInsights, analyzeSchemesInsights } from './insightsGemini.js';
import {
  assistantLoansDigest,
  assistantSchemesDigest,
  buildCompareLoansMessage,
  findMissingDocs,
  loanEligibilityDecision,
  persistLoanFitFields,
  persistSchemeMatches,
  schemeEligibilityDecision,
  unionSchemeMissingLabels,
} from './recommendations.js';
import { sanitizeAssistantReply } from './assistantSanitize.js';
import { MAX_JSON_UPLOAD, parseJsonBody } from './httpBody.js';
import { getClientIp, hitRateLimit } from './rateLimit.js';
import { log } from './logger.js';
import {
  buildBootstrap,
  DATA_FILE,
  deleteUploadedFile,
  ensureStorage,
  readData,
  saveUploadedFile,
  serializeUser,
  updateData,
  UPLOAD_DIR,
} from './store.js';
import {
  buildOrganizationListPayload,
  canManageOrgMembers,
  createPersonalOrgForNewUser,
  createTeamOrgForUser,
  getWorkspaceMutable,
  membershipFor,
  pickDefaultOrgIdForUser,
  resolveSessionOrgContext,
} from './workspaceModel.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(ROOT_DIR, '.env') });
dotenv.config({ path: path.join(ROOT_DIR, '.env.local'), override: true });
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';

const CONTENT_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
};

const CORS_ALLOW_ORIGIN = String(process.env.COMPLIASSIST_ALLOW_ORIGIN || '*').trim() || '*';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

function withSecurityHeaders(headers) {
  return { ...SECURITY_HEADERS, ...headers };
}

function sendJson(response, statusCode, payload) {
  response.writeHead(
    statusCode,
    withSecurityHeaders({
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Origin': CORS_ALLOW_ORIGIN,
      'Content-Type': 'application/json; charset=utf-8',
    }),
  );

  if (statusCode === 204) {
    response.end();
    return;
  }

  response.end(JSON.stringify(payload));
}

function sendText(response, statusCode, payload) {
  response.writeHead(
    statusCode,
    withSecurityHeaders({
      'Content-Type': 'text/plain; charset=utf-8',
    }),
  );
  response.end(payload);
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function isValidSignupEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function createSessionRecord(userId, activeOrgId) {
  return {
    token: randomUUID().replace(/-/g, ''),
    userId,
    activeOrgId: activeOrgId || null,
    createdAt: new Date().toISOString(),
  };
}

function extractToken(request, url) {
  const authHeader = request.headers.authorization || '';

  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  return url.searchParams.get('token') || '';
}

async function getAuthenticatedContext(request, url) {
  const token = extractToken(request, url);

  if (!token) {
    return null;
  }

  const store = await readData();
  const session = store.sessions.find((item) => item.token === token);

  if (!session) {
    return null;
  }

  const user = store.users.find((item) => item.id === session.userId);

  if (!user) {
    return null;
  }

  const ctx = resolveSessionOrgContext(store, user, session);
  if (!ctx) {
    return null;
  }

  return {
    token,
    store,
    session,
    user,
    orgId: ctx.orgId,
    role: ctx.role,
    data: ctx.workspace,
  };
}

const LOAN_REQUIRED_DOCS = [
  { keyword: 'pan', label: 'PAN Card' },
  { keyword: 'gst', label: 'GST Certificate / Return' },
  { keyword: 'bank', label: 'Bank Statement (last 6 months)' },
];

function prependRegionAwareness(answer, data) {
  const id = normalizeComplianceRegion(data.settings?.complianceRegion);
  if (isIndiaMsmeCatalogue(id)) {
    return answer;
  }
  const cr = getComplianceRegion(id);
  return `_Workspace: **${cr.label}** (${cr.currency}) — **International SME template** is active (illustrative programmes and checklists; not legal advice)._\n\n${answer}`;
}

function buildAssistantReply(question, data) {
  const prompt = question.toLowerCase().trim();
  const profile = data.profile || {};
  const compliances = data.compliances || [];
  const alerts = data.alerts || [];
  const schemes = data.schemes || [];
  const loans = data.loans || [];
  const documents = data.documents || [];

  const pendingCompliances = compliances.filter((item) => item.status === 'PENDING');
  const overdueCompliances = compliances.filter((item) => item.status === 'OVERDUE');
  const completedCompliances = compliances.filter((item) => item.status === 'COMPLETED');
  const overdueAlerts = alerts.filter((item) => item.type === 'overdue' && item.status === 'OPEN');
  const openAlerts = alerts.filter((item) => item.status === 'OPEN');
  const resolvedAlerts = alerts.filter((item) => item.status === 'RESOLVED');
  const companyName = profile.companyName || 'your company';
  const industry = profile.industry || 'your industry';
  const companySize = profile.companySize || 'MSME';

  // Greetings
  if (prompt.match(/^(hi|hello|hey|good morning|good afternoon|good evening|namaste|hii|helo)[\s!?]*/)) {
    return `Hello! 👋 I'm your CompliAssist AI assistant. I'm here to help **${companyName}** stay compliant and grow.\n\nYou currently have:\n• ${pendingCompliances.length} pending compliance task(s)\n• ${overdueCompliances.length} overdue item(s)\n• ${openAlerts.length} open alert(s)\n\nAsk me about GST, loans, schemes, EPF, TDS, documents, deadlines, or anything compliance-related!`;
  }

  // Help / what can you do
  if (prompt.includes('help') || prompt.includes('what can you do') || prompt.includes('capabilities') || prompt.includes('features')) {
    return `I can help you with a wide range of topics for **${companyName}**:\n\n📋 **Compliance** – GST, EPF, TDS, Professional Tax deadlines and status\n🏦 **Lending** – Compare programmes and check eligibility from your documents\n🏛️ **Government programmes** – Find matches and check eligibility\n📁 **Documents** – Track uploaded files and vault usage\n⚠️ **Alerts** – Check overdue items and upcoming deadlines\n📊 **Dashboard** – Get a summary of your compliance health\n\nAsk a specific question to get started.`;
  }

  // GST filing
  if (prompt.includes('gstr-1') || prompt.includes('gstr1') || (prompt.includes('gst') && prompt.includes('filing'))) {
    const gstCompliance = compliances.find((c) => c.id === 'cmp-gstr1');
    const status = gstCompliance?.status || 'PENDING';
    const docsPending = data.guidance?.requiredDocs?.filter((d) => d.status === 'pending') || [];
    return `📋 **GSTR-1 (Monthly Outward Supplies Return)**\n\nStatus: **${status}** | Due: **${gstCompliance?.date || 'Check dashboard'}**\n\n${docsPending.length > 0 ? `⚠️ ${docsPending.length} document(s) still pending:\n${docsPending.map((d) => `  • ${d.name}`).join('\n')}\n\n` : '✅ All required documents are ready!\n\n'}**Steps to file:**\n1. Gather sales invoices and export records\n2. Validate customer GSTINs\n3. Prepare the portal upload template\n4. Submit on gst.gov.in and archive the acknowledgement\n\nGo to **Compliance Guidance** in the sidebar for the full step-by-step checklist.`;
  }

  // General GST questions
  if (prompt.includes('gst') || prompt.includes('goods and service')) {
    return `💡 **GST Overview for ${companyName}**\n\nAs an MSME in ${industry}, you are required to:\n• File **GSTR-1** monthly for outward supplies\n• File **GSTR-3B** monthly as a summary return\n• Maintain input tax credit (ITC) records\n\nYour current GST status: ${pendingCompliances.find((c) => c.title && c.title.includes('GST')) ? '⚠️ GSTR-1 filing is PENDING' : '✅ No pending GST filings'}\n\nAsk me specifically about "GSTR-1 filing" or "GST status" for more details.`;
  }

  // EPF / Provident Fund
  if (prompt.includes('epf') || prompt.includes('provident fund') || prompt.includes('pf ') || prompt.match(/\bpf\b/)) {
    const epfCompliance = compliances.find((c) => c.id === 'cmp-epf');
    return `🏦 **EPF (Employees' Provident Fund) Status**\n\nStatus: **${epfCompliance?.status || 'PENDING'}** | Due: ${epfCompliance?.date || 'Check dashboard'}\n\n${epfCompliance?.status === 'COMPLETED' ? '✅ Your EPF contribution for this month has been completed.' : '⚠️ EPF contribution is pending. Please file before the due date.'}\n\n**Key Points:**\n• ${companyName} has ${profile.employees || 'N/A'} employees on EPF rolls\n• Employer contribution: 12% of Basic + DA\n• Employee contribution: 12% of Basic + DA\n• File monthly via the EPFO Unified Portal\n\nLate contributions attract interest @18% per annum.`;
  }

  // TDS
  if (prompt.includes('tds') || prompt.includes('tax deducted') || prompt.includes('tcs')) {
    const tdsCompliance = compliances.find((c) => c.id === 'cmp-tds');
    return `💰 **TDS (Tax Deducted at Source) Status**\n\nStatus: **${tdsCompliance?.status || 'PENDING'}** | Due: **${tdsCompliance?.date || 'Check dashboard'}**\n\n${tdsCompliance?.status === 'PENDING' ? '⚠️ TDS payment is due. File before the deadline to avoid interest.' : '✅ TDS payment is up to date.'}\n\n**For ${industry} companies:**\n• Section 194J – Professional/Technical services: 10%\n• Section 194C – Contractor payments: 1-2%\n• Section 192 – Salary TDS (as per slab)\n\nFile via the **NSDL TIN Portal** and deposit using Challan 281.`;
  }

  // Professional Tax
  if (prompt.includes('professional tax') || prompt.includes('ptax') || prompt.includes('p-tax')) {
    const ptaxCompliance = compliances.find((c) => c.id === 'cmp-ptax');
    return `⚠️ **Professional Tax**\n\nStatus: **${ptaxCompliance?.status || 'OVERDUE'}** | Was due: ${ptaxCompliance?.date || 'Check dashboard'}\n\n${ptaxCompliance?.status === 'OVERDUE' ? '🚨 This payment is OVERDUE. Late fees may apply. Please pay immediately via the Karnataka Commercial Taxes portal.' : '✅ Professional Tax is up to date.'}\n\n**PT Slabs (Karnataka):**\n• Salary ₹25,000+: ₹200/month per employee\n• Employer PT (enrolled persons): ₹2,500/year\n\nGo to **Alerts & Deadlines** to resolve this item and update your compliance score.`;
  }

  // Loans / Finance
  if (prompt.includes('loan') || prompt.includes('finance') || prompt.includes('credit') || prompt.includes('borrow') || prompt.includes('fund')) {
    const missingLoanDocs = findMissingDocs(documents, LOAN_REQUIRED_DOCS);
    const loanEligNote =
      missingLoanDocs.length === 0
        ? '✅ Vault keywords for PAN / GST / bank statements look complete for generic checks.'
        : `📎 To improve automated checks, upload filenames containing: ${missingLoanDocs.join(', ')}`;
    return `🏦 **Loan intelligence (workspace-backed)**\n\n${assistantLoansDigest(data)}\n\n${loanEligNote}\n\nOpen **Loan Recommendations** to run eligibility per lender and compare fit scores.`;
  }

  // Schemes / Subsidies / Government support
  if (prompt.includes('scheme') || prompt.includes('subsidy') || prompt.includes('government support') || prompt.includes('ministry') || prompt.includes('grant')) {
    const missingSchemeDocs = unionSchemeMissingLabels(schemes, documents);
    const schemeEligNote =
      missingSchemeDocs.length === 0
        ? '✅ Union of scheme-specific vault checks passes — still verify each programme’s live circular.'
        : `📎 Missing evidence for at least one scheme: ${missingSchemeDocs.join(', ')}`;
    return `🏛️ **Programme intelligence (profile + vault)**\n\n${assistantSchemesDigest(data)}\n\n${schemeEligNote}\n\nOpen **Government programmes** in the sidebar for rationale, portal hints, and per-programme eligibility.`;
  }

  // CLCSS / specific scheme questions
  if (prompt.includes('clcss') || prompt.includes('credit linked capital')) {
    return `🏭 **CLCSS (Credit Linked Capital Subsidy Scheme)**\n\nThis scheme provides upfront capital subsidy of 15% on institutional credit up to ₹1 Crore for upgrading plant & machinery.\n\n**Eligibility:**\n• Valid Udyam Registration (you have: ${profile.udyamRegistration || 'N/A'})\n• Manufacturing or service sector MSME\n• Investment in approved plant & machinery\n\nCheck eligibility under **Government programmes**. Apply through your bank or SIDBI.`;
  }

  // Documents / vault
  if (prompt.includes('document') || prompt.includes('upload') || prompt.includes('vault') || prompt.includes('file') || prompt.includes('storage')) {
    return `📁 **Document Vault Status**\n\nTotal files: **${documents.length}** file(s)\n\n${documents.length === 0 ? 'Your vault is empty. Upload compliance documents to enable accurate eligibility checking for loans and schemes.' : documents.map((d) => `• ${d.name} (${d.type})`).join('\n')}\n\n**Documents needed for eligibility checks:**\n• Udyam Certificate (for schemes)\n• PAN Card (for loans & schemes)\n• GST Certificate (for loans & schemes)\n• Bank Statement (for loans)\n\nGo to **Document Storage** to upload files.`;
  }

  // Alerts / deadlines / overdue
  if (prompt.includes('alert') || prompt.includes('deadline') || prompt.includes('overdue') || prompt.includes('urgent') || prompt.includes('pending')) {
    if (overdueAlerts.length > 0) {
      return `🚨 **Urgent Alerts for ${companyName}**\n\n${overdueAlerts.map((a) => `⛔ **${a.title}**\n   ${a.desc}`).join('\n\n')}\n\nOpen alerts: **${openAlerts.length}** | Resolved: **${resolvedAlerts.length}**\n\n⚡ Resolve overdue items immediately to avoid penalties. Go to **Alerts & Deadlines** in the sidebar.`;
    }
    return `✅ **No overdue alerts right now!**\n\nUpcoming items:\n${openAlerts.map((a) => `• ${a.title} – due ${a.date}`).join('\n') || 'No open alerts.'}\n\nYour compliance score looks healthy. Keep tracking deadlines via the **Alerts & Deadlines** page.`;
  }

  // Compliance status / health
  if (prompt.includes('compliance') || prompt.includes('status') || prompt.includes('health') || prompt.includes('score')) {
    const completionPct = Math.round((completedCompliances.length / Math.max(compliances.length, 1)) * 100);
    return `📊 **Compliance Health: ${companyName}**\n\n• ✅ Completed: ${completedCompliances.length}\n• ⏳ Pending: ${pendingCompliances.length}\n• 🚨 Overdue: ${overdueCompliances.length}\n• Total tracked: ${compliances.length}\n\nCompletion rate: **${completionPct}%**\n\n${overdueCompliances.length > 0 ? '⚠️ You have overdue items. Head to **Alerts & Deadlines** to resolve them and boost your score.' : '👍 Keep up the good work! No overdue items.'}`;
  }

  // Profile / company info
  if (prompt.includes('profile') || prompt.includes('company') || prompt.includes('about') || prompt.includes('business')) {
    return `🏢 **Company Profile: ${companyName}**\n\n• Industry: ${industry}\n• Type: ${profile.businessType || 'N/A'}\n• Size: ${companySize}\n• Employees: ${profile.employees || 'N/A'}\n• Location: ${profile.location || 'N/A'}\n• Founded: ${profile.foundedYear || 'N/A'}\n• Udyam: ${profile.udyamRegistration || 'N/A'}\n• PAN: ${profile.pan || 'N/A'}\n\nTo update these details, go to **MSME Profile** in the sidebar.`;
  }

  // Udyam registration
  if (prompt.includes('udyam') || prompt.includes('registration') || prompt.includes('msme certificate')) {
    return `📜 **Udyam Registration Status**\n\nRegistration No: **${profile.udyamRegistration || 'Not set'}**\nVerification: **${profile.verificationStatus || 'Verified'}**\n\nYour Udyam certificate is required for:\n• Govt scheme eligibility checks\n• Credit Guarantee Fund (CGS)\n• ZED Certification subsidies\n• Collateral-free loans up to ₹10 Crore\n\n💡 Upload your Udyam certificate to the **Document Storage** to enable eligibility checks.`;
  }

  // Settings / notifications
  if (prompt.includes('setting') || prompt.includes('notification') || prompt.includes('email') || prompt.includes('remind')) {
    return `⚙️ **Notification Settings**\n\nCurrent settings:\n• Email alerts: ${data.settings?.notifications?.email ? '✅ Enabled' : '❌ Disabled'}\n• SMS reminders: ${data.settings?.notifications?.sms ? '✅ Enabled' : '❌ Disabled'}\n• Weekly digest: ${data.settings?.notifications?.digest ? '✅ Enabled' : '❌ Disabled'}\n\nTo change these, go to **Settings** > **Notifications** in the sidebar.`;
  }

  // Income tax / ITR
  if (prompt.includes('income tax') || prompt.includes('itr') || prompt.includes('it return')) {
    const isTradingOrPvt = (profile.businessType || '').includes('Private');
    return `🧾 **Income Tax / ITR for MSMEs**\n\n${isTradingOrPvt ? 'As a Private Limited Company, you file **ITR-6** (Companies).' : 'As a Partnership/Proprietorship, you file **ITR-5** or **ITR-3**.'}\n\n**Key dates:**\n• Advance Tax Q4: 15 March\n• ITR Filing (Audit required): 31 October\n• ITR Filing (No audit): 31 July\n\n**Presumptive Taxation (Section 44AD):** Available if turnover ≤ ₹3 Crore (8% of receipts as profit, or 6% for digital transactions).\n\nConsult your CA for tax planning and ensure all TDS deductions are reconciled with Form 26AS.`;
  }

  // Dashboard / summary
  if (prompt.includes('dashboard') || prompt.includes('summary') || prompt.includes('overview')) {
    return `📈 **Workspace Summary: ${companyName}**\n\n**Compliance:** ${completedCompliances.length}/${compliances.length} completed\n**Alerts:** ${overdueAlerts.length} overdue, ${openAlerts.length} open total\n**Schemes:** ${schemes.length} matched\n**Loans:** ${loans.length} offers available\n**Documents:** ${documents.length} files in vault\n\n${overdueAlerts.length > 0 ? '🚨 Priority Action: Resolve overdue alerts to improve your compliance health score.' : '✅ No urgent actions needed!'}`;
  }

  if (
    (prompt.includes('when') || prompt.includes('last')) &&
    (prompt.includes('scan') || prompt.includes('refresh eligibility') || prompt.includes('eligibility scan'))
  ) {
    const stamp = data.lastSchemesScanAt;
    return `🕒 **Eligibility refresh**\n\n${stamp ? `Last refresh: **${stamp}** (server timestamp).` : 'No refresh recorded yet — open **Government programmes** and choose **Refresh eligibility** once to record a timestamp.'}\n\nMatch scores recompute from your MSME profile and vault filenames.`;
  }

  if (prompt.includes('compare') && /loan|lender|bank|sidbi|hdfc|sbi/i.test(prompt)) {
    return `📊 **Lender comparison (workspace ranking)**\n\n${assistantLoansDigest(data)}\n\nUse **Compare All** on Loan Recommendations to log a comparison pass.`;
  }

  // Thank you
  if (prompt.match(/^(thanks|thank you|thank|thx|ty)[\s!?]*/)) {
    return `You're welcome! 😊 Feel free to ask anytime. I'm here to help **${companyName}** stay compliant and grow!\n\nIs there anything else I can assist you with?`;
  }

  return `I synthesise **your live workspace** (profile, compliances, vault filenames, loans, schemes) — not the open web.\n\n**Try asking:**\n• "What is my GST filing status?"\n• "Show me my compliance health"\n• "Compare HDFC and SIDBI loans"\n• "When was my last scheme scan?"\n• "Which government schemes match my profile?"\n• "What documents do I need to upload?"\n• "Are there any overdue alerts?"\n\nTracking **${compliances.length}** compliance items for **${companyName}** (${industry}).`;
}

async function handleLogin(request, response) {
  const body = await parseJsonBody(request);
  const email = normalizeEmail(body.email);
  const password = String(body.password ?? '').trim();

  if (!email || !password) {
    sendJson(response, 400, { message: 'Email and password are required.' });
    return;
  }

  const existingData = await readData();
  const user = existingData.users.find((item) => normalizeEmail(item.email) === email);
  const storedPassword = String(user?.password ?? '').trim();

  if (!user || storedPassword !== password) {
    sendJson(response, 401, { message: 'Invalid email or password.' });
    return;
  }

  const defaultOrgId = pickDefaultOrgIdForUser(existingData, user.id);
  if (!defaultOrgId) {
    sendJson(response, 403, {
      message: 'No workspace is linked to this account. Reset demo data or contact support.',
    });
    return;
  }

  const { data, result } = await updateData((draft) => {
    draft.sessions = draft.sessions.filter((item) => item.userId !== user.id);
    const session = createSessionRecord(user.id, defaultOrgId);
    draft.sessions.push(session);
    return { session };
  });

  const activeOrgId = result.session.activeOrgId;
  const workspace = data.workspaces[activeOrgId];
  const orgPayload = buildOrganizationListPayload(data, user.id, activeOrgId);

  sendJson(response, 200, {
    message: 'Signed in successfully.',
    token: result.session.token,
    user: serializeUser(user),
    ...orgPayload,
    data: buildBootstrap(workspace),
  });
}

async function handleRegister(request, response) {
  const body = await parseJsonBody(request);
  const email = normalizeEmail(body.email);
  const password = String(body.password ?? '').trim();
  const confirmPassword = String(body.confirmPassword ?? '').trim();
  const nameRaw = String(body.name || '').trim();

  if (!email || !password) {
    sendJson(response, 400, { message: 'Email and password are required.' });
    return;
  }

  if (!isValidSignupEmail(email)) {
    sendJson(response, 400, { message: 'Enter a valid email address.' });
    return;
  }

  if (password.length < 8) {
    sendJson(response, 400, { message: 'Password must be at least 8 characters.' });
    return;
  }

  if (password.length > 128) {
    sendJson(response, 400, { message: 'Password is too long.' });
    return;
  }

  if (confirmPassword !== password) {
    sendJson(response, 400, { message: 'Passwords do not match.' });
    return;
  }

  const snapshot = await readData();
  if (snapshot.users.some((u) => normalizeEmail(u.email) === email)) {
    sendJson(response, 409, { message: 'An account with this email already exists.' });
    return;
  }

  const derivedName = email
    .split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
  const displayName = (nameRaw || derivedName).slice(0, 80);
  const userId = `user-${randomUUID().replace(/-/g, '')}`;

  const { data, result } = await updateData((draft) => {
    const user = {
      id: userId,
      name: displayName,
      email,
      password,
      role: 'User',
    };
    draft.users.push(user);
    const orgId = createPersonalOrgForNewUser(draft, { userId, displayName });
    const session = createSessionRecord(user.id, orgId);
    draft.sessions.push(session);
    return { session, user };
  });

  const activeOrgId = result.session.activeOrgId;
  const workspace = data.workspaces[activeOrgId];
  const orgPayload = buildOrganizationListPayload(data, result.user.id, activeOrgId);

  sendJson(response, 201, {
    message: 'Account created. You are signed in.',
    token: result.session.token,
    user: serializeUser(result.user),
    ...orgPayload,
    data: buildBootstrap(workspace),
  });
}

async function handleSession(request, response, url) {
  const auth = await getAuthenticatedContext(request, url);

  if (!auth) {
    sendJson(response, 401, { message: 'Session expired.' });
    return;
  }

  const orgPayload = buildOrganizationListPayload(auth.store, auth.user.id, auth.session.activeOrgId);

  sendJson(response, 200, {
    user: serializeUser(auth.user),
    ...orgPayload,
    data: buildBootstrap(auth.data),
  });
}

async function handleLogout(request, response, url) {
  const token = extractToken(request, url);

  if (!token) {
    sendJson(response, 200, { message: 'Signed out.' });
    return;
  }

  await updateData((draft) => {
    draft.sessions = draft.sessions.filter((item) => item.token !== token);
  });

  sendJson(response, 200, { message: 'Signed out.' });
}

function parseBoolean(value) {
  return value === true || value === 'true';
}

async function handleApi(request, response, url) {
  const method = request.method || 'GET';
  const { pathname } = url;

  if (method === 'OPTIONS') {
    sendJson(response, 204, {});
    return;
  }

  if (pathname === '/api/health' && method === 'GET') {
    const oa = readOpenAiEnvSummary();
    let store = null;
    try {
      const st = await fs.stat(DATA_FILE);
      const d = await readData();
      let documentCount = 0;
      if (d.workspaces && typeof d.workspaces === 'object' && !Array.isArray(d.workspaces)) {
        for (const ws of Object.values(d.workspaces)) {
          documentCount += Array.isArray(ws?.documents) ? ws.documents.length : 0;
        }
      } else if (Array.isArray(d.documents)) {
        documentCount = d.documents.length;
      }
      store = {
        dataFileBytes: st.size,
        dataFileMtimeMs: Math.round(st.mtimeMs),
        users: Array.isArray(d.users) ? d.users.length : 0,
        documents: documentCount,
        organizations: Array.isArray(d.organizations) ? d.organizations.length : 0,
        sessions: Array.isArray(d.sessions) ? d.sessions.length : 0,
      };
    } catch {
      store = { error: 'unavailable' };
    }
    sendJson(response, 200, {
      status: 'ok',
      pid: process.pid,
      uptimeSec: Math.round(process.uptime()),
      store,
      assistantLlm: isOpenAiConfigured() ? 'openai' : null,
      openai: {
        keyPresent: oa.configured,
        disabled: oa.disabled,
        preferredModel: oa.preferredModel,
      },
    });
    return;
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const loginRl = hitRateLimit(`login:${getClientIp(request)}`, { max: 30, windowMs: 15 * 60 * 1000 });
    if (loginRl.limited) {
      sendJson(response, 429, {
        message: `Too many login attempts. Retry in about ${loginRl.retryAfterSec}s.`,
      });
      return;
    }
    await handleLogin(request, response);
    return;
  }

  if (pathname === '/api/auth/register' && method === 'POST') {
    const registerRl = hitRateLimit(`register:${getClientIp(request)}`, { max: 20, windowMs: 60 * 60 * 1000 });
    if (registerRl.limited) {
      sendJson(response, 429, {
        message: `Too many registration attempts. Retry in about ${registerRl.retryAfterSec}s.`,
      });
      return;
    }
    await handleRegister(request, response);
    return;
  }

  if (pathname === '/api/auth/session' && method === 'GET') {
    await handleSession(request, response, url);
    return;
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    await handleLogout(request, response, url);
    return;
  }

  const auth = await getAuthenticatedContext(request, url);

  if (!auth) {
    sendJson(response, 401, { message: 'Authentication required.' });
    return;
  }

  if (pathname === '/api/session/workspace' && method === 'PUT') {
    const body = await parseJsonBody(request);
    const nextOrgId = String(body.orgId || '').trim();
    if (!nextOrgId) {
      sendJson(response, 400, { message: 'orgId is required.' });
      return;
    }
    const snapshot = await readData();
    if (!membershipFor(snapshot, auth.user.id, nextOrgId)) {
      sendJson(response, 403, { message: 'You do not have access to that workspace.' });
      return;
    }
    await updateData((draft) => {
      const s = draft.sessions.find((x) => x.token === auth.token);
      if (s) {
        s.activeOrgId = nextOrgId;
      }
    });
    const fresh = await readData();
    const ws = fresh.workspaces[nextOrgId];
    sendJson(response, 200, {
      message: 'Workspace switched.',
      ...buildOrganizationListPayload(fresh, auth.user.id, nextOrgId),
      data: buildBootstrap(ws),
    });
    return;
  }

  if (pathname === '/api/orgs' && method === 'POST') {
    const orgRl = hitRateLimit(`orgs-create:${getClientIp(request)}`, { max: 20, windowMs: 60 * 60 * 1000 });
    if (orgRl.limited) {
      sendJson(response, 429, {
        message: `Too many workspace creations. Retry in about ${orgRl.retryAfterSec}s.`,
      });
      return;
    }
    const body = await parseJsonBody(request);
    const name = String(body.name || '').trim();
    if (!name) {
      sendJson(response, 400, { message: 'Workspace name is required.' });
      return;
    }
    await updateData((draft) => {
      const orgId = createTeamOrgForUser(draft, { ownerUserId: auth.user.id, name });
      const s = draft.sessions.find((x) => x.token === auth.token);
      if (s) {
        s.activeOrgId = orgId;
      }
    });
    const fresh = await readData();
    const session = fresh.sessions.find((x) => x.token === auth.token);
    const activeOrgId = session?.activeOrgId || auth.orgId;
    const ws = fresh.workspaces[activeOrgId];
    sendJson(response, 201, {
      message: 'Team workspace created.',
      ...buildOrganizationListPayload(fresh, auth.user.id, activeOrgId),
      data: buildBootstrap(ws),
    });
    return;
  }

  const orgMembersMatch = /^\/api\/orgs\/([^/]+)\/members$/.exec(pathname);
  if (orgMembersMatch && method === 'POST') {
    const inviteRl = hitRateLimit(`org-invite:${getClientIp(request)}`, { max: 40, windowMs: 60 * 60 * 1000 });
    if (inviteRl.limited) {
      sendJson(response, 429, {
        message: `Too many invitations. Retry in about ${inviteRl.retryAfterSec}s.`,
      });
      return;
    }
    const orgId = orgMembersMatch[1];
    const body = await parseJsonBody(request);
    const email = normalizeEmail(body.email);
    const role = body.role === 'admin' ? 'admin' : 'member';
    if (!isValidSignupEmail(email)) {
      sendJson(response, 400, { message: 'Enter a valid email address for the invitee.' });
      return;
    }
    const snapshot = await readData();
    const myMembership = membershipFor(snapshot, auth.user.id, orgId);
    if (!myMembership || !canManageOrgMembers(myMembership.role)) {
      sendJson(response, 403, { message: 'Only owners and admins can invite members.' });
      return;
    }
    const org = snapshot.organizations.find((o) => o.id === orgId);
    if (org?.type === 'personal') {
      sendJson(response, 400, {
        message: 'Personal workspaces cannot have additional members. Create a team workspace first.',
      });
      return;
    }
    const target = snapshot.users.find((u) => normalizeEmail(u.email) === email);
    if (!target) {
      sendJson(response, 404, {
        message: 'No account uses that email yet. The person must register before you can add them.',
      });
      return;
    }
    if (target.id === auth.user.id) {
      sendJson(response, 400, { message: 'You are already in this workspace.' });
      return;
    }
    await updateData((draft) => {
      if (!membershipFor(draft, target.id, orgId)) {
        draft.organizationMembers.push({ orgId, userId: target.id, role });
      }
    });
    const fresh = await readData();
    const session = fresh.sessions.find((x) => x.token === auth.token);
    const activeOrgId = session?.activeOrgId || auth.orgId;
    sendJson(response, 200, {
      message: `${email} was added to the workspace.`,
      ...buildOrganizationListPayload(fresh, auth.user.id, activeOrgId),
      data: buildBootstrap(fresh.workspaces[activeOrgId]),
    });
    return;
  }

  if (pathname === '/api/bootstrap' && method === 'GET') {
    sendJson(response, 200, {
      ...buildOrganizationListPayload(auth.store, auth.user.id, auth.session.activeOrgId),
      data: buildBootstrap(auth.data),
    });
    return;
  }

  if (pathname === '/api/profile' && method === 'PUT') {
    const body = await parseJsonBody(request);

    const { data } = await updateData((draft) => {
      const ws = getWorkspaceMutable(draft, auth.orgId);
      ws.profile = {
        ...ws.profile,
        companyName: String(body.companyName || ws.profile.companyName).trim(),
        shortName: String(body.shortName || ws.profile.shortName).trim().slice(0, 6),
        location: String(body.location || ws.profile.location).trim(),
        businessType: String(body.businessType || ws.profile.businessType).trim(),
        industry: String(body.industry || ws.profile.industry).trim(),
        companySize: String(body.companySize || ws.profile.companySize).trim(),
        udyamRegistration: String(
          body.udyamRegistration || ws.profile.udyamRegistration,
        ).trim(),
        employees: Number(body.employees || ws.profile.employees),
        foundedYear: String(body.foundedYear || ws.profile.foundedYear).trim(),
        pan: String(body.pan || ws.profile.pan).trim().toUpperCase(),
        website: String(body.website || ws.profile.website).trim(),
        description: String(body.description || ws.profile.description).trim(),
      };
      ws.settings.companyName = ws.profile.companyName;
    });

    sendJson(response, 200, {
      message: 'Business profile updated.',
      data: buildBootstrap(data.workspaces[auth.orgId]),
    });
    return;
  }

  if (pathname === '/api/settings' && method === 'PUT') {
    const body = await parseJsonBody(request);

    const { data } = await updateData((draft) => {
      const ws = getWorkspaceMutable(draft, auth.orgId);
      const prevRegion = normalizeComplianceRegion(ws.settings?.complianceRegion);
      ws.settings = {
        ...ws.settings,
        companyName: String(body.companyName || ws.settings.companyName).trim(),
        businessEmail: String(body.businessEmail || ws.settings.businessEmail).trim(),
        phone: String(body.phone || ws.settings.phone).trim(),
        timezone: normalizeStoredTimeZone(body.timezone ?? ws.settings.timezone),
        language: String(body.language || ws.settings.language).trim(),
        complianceRegion: normalizeComplianceRegion(
          body.complianceRegion ?? ws.settings.complianceRegion,
        ),
        notifications: {
          email: parseBoolean(body.notifications?.email ?? ws.settings.notifications.email),
          sms: parseBoolean(body.notifications?.sms ?? ws.settings.notifications.sms),
          digest: parseBoolean(body.notifications?.digest ?? ws.settings.notifications.digest),
        },
        security: {
          twoFactor: parseBoolean(
            body.security?.twoFactor ?? ws.settings.security.twoFactor,
          ),
          sessionTimeout: String(
            body.security?.sessionTimeout || ws.settings.security.sessionTimeout,
          ).trim(),
        },
        backup: {
          frequency: String(
            body.backup?.frequency || ws.settings.backup.frequency,
          ).trim(),
          retention: String(body.backup?.retention || ws.settings.backup.retention).trim(),
        },
      };
      const nextRegion = normalizeComplianceRegion(ws.settings.complianceRegion);
      if (prevRegion !== nextRegion) {
        applyCatalogueWorkspace(ws, nextRegion);
      }
    });

    sendJson(response, 200, {
      message: 'Settings saved successfully.',
      data: buildBootstrap(data.workspaces[auth.orgId]),
    });
    return;
  }

  const guidanceDocMatch = /^\/api\/guidance\/documents\/([^/]+)$/.exec(pathname);

  if (guidanceDocMatch && method === 'PUT') {
    const body = await parseJsonBody(request);
    const documentId = guidanceDocMatch[1];

    try {
      const { data, result } = await updateData((draft) => {
        const ws = getWorkspaceMutable(draft, auth.orgId);
        const doc = ws.guidance.requiredDocs.find((item) => item.id === documentId);

        if (!doc) {
          throw new Error('Document checklist item not found.');
        }

        doc.status = body.status === 'ready' ? 'ready' : 'pending';
        return { name: doc.name, status: doc.status };
      });

      sendJson(response, 200, {
        message: `${result.name} marked as ${result.status}.`,
        data: buildBootstrap(data.workspaces[auth.orgId]),
      });
    } catch {
      sendJson(response, 404, { message: 'Document checklist item not found.' });
    }
    return;
  }

  const alertActionMatch = /^\/api\/alerts\/([^/]+)\/action$/.exec(pathname);

  if (alertActionMatch && method === 'POST') {
    const alertId = alertActionMatch[1];

    try {
      const { data, result } = await updateData((draft) => {
        const ws = getWorkspaceMutable(draft, auth.orgId);
        const alert = ws.alerts.find((item) => item.id === alertId);

        if (!alert) {
          throw new Error('Alert not found.');
        }

        alert.status = 'RESOLVED';
        alert.resolvedAt = new Date().toISOString();

        if (alert.relatedComplianceId) {
          const compliance = ws.compliances.find(
            (item) => item.id === alert.relatedComplianceId,
          );

          if (compliance) {
            compliance.status = 'COMPLETED';
          }
        }

        return { title: alert.title };
      });

      sendJson(response, 200, {
        message: `${result.title} resolved.`,
        data: buildBootstrap(data.workspaces[auth.orgId]),
      });
    } catch {
      sendJson(response, 404, { message: 'Alert not found.' });
    }
    return;
  }

  if (pathname === '/api/schemes/scan' && method === 'POST') {
    const { data } = await updateData((draft) => {
      const ws = getWorkspaceMutable(draft, auth.orgId);
      persistSchemeMatches(ws);
    });

    const workspace = data.workspaces[auth.orgId];
    sendJson(response, 200, {
      message: `Eligibility refreshed for ${workspace.schemes.length} programmes using your MSME profile and document vault. Last updated: ${workspace.lastSchemesScanAt}.`,
      data: buildBootstrap(workspace),
    });
    return;
  }

  if (pathname === '/api/schemes/insights' && method === 'POST') {
    const rl = hitRateLimit(`schemes-insights:${getClientIp(request)}`, {
      max: 20,
      windowMs: 60 * 1000,
    });
    if (rl.limited) {
      sendJson(response, 429, {
        message: `Too many scheme briefing requests. Retry in about ${rl.retryAfterSec}s.`,
      });
      return;
    }

    await parseJsonBody(request);
    const { analysis, source } = await analyzeSchemesInsights(auth.data);
    sendJson(response, 200, { analysis, source });
    return;
  }

  const schemeApplyMatch = /^\/api\/schemes\/([^/]+)\/apply$/.exec(pathname);

  if (schemeApplyMatch && method === 'POST') {
    const schemeId = schemeApplyMatch[1];

    try {
      const { data, result } = await updateData((draft) => {
        const ws = getWorkspaceMutable(draft, auth.orgId);
        const scheme = ws.schemes.find((item) => item.id === schemeId);

        if (!scheme) {
          throw new Error('Scheme not found.');
        }

        scheme.status = 'APPLICATION_STARTED';
        scheme.appliedAt = new Date().toISOString();
        return { title: scheme.title };
      });

      sendJson(response, 200, {
        message: `Application started for "${result.title}".`,
        data: buildBootstrap(data.workspaces[auth.orgId]),
      });
    } catch {
      sendJson(response, 404, { message: 'Scheme not found.' });
    }
    return;
  }

  const schemeEligibilityMatch = /^\/api\/schemes\/([^/]+)\/eligibility$/.exec(pathname);

  if (schemeEligibilityMatch && method === 'GET') {
    const schemeId = schemeEligibilityMatch[1];
    const scheme = auth.data.schemes.find((item) => item.id === schemeId);

    if (!scheme) {
      sendJson(response, 404, { message: 'Scheme not found.' });
      return;
    }

    const profile = auth.data.profile || {};
    const decision = schemeEligibilityDecision(scheme, profile, auth.data.documents);
    const isEligible = decision.eligible;
    const missingDocs = decision.missingDocs;
    const matchScore = decision.matchScore;

    let message;
    if (isEligible) {
      message = `✅ Eligible for "${scheme.title}": workspace match **${matchScore}%**, required vault evidence present, and profile (${profile.companySize || 'MSME'}, ${profile.industry || 'your industry'}) aligns. Verify the live circular on the official portal before filing.`;
    } else {
      const reasons = [];
      if (matchScore < 70) reasons.push(`workspace match is ${matchScore}% (engine threshold 70%)`);
      if (missingDocs.length > 0) reasons.push(`missing vault keywords: ${missingDocs.join(', ')}`);
      message = `⚠️ Not yet eligible for "${scheme.title}": ${reasons.join('; ')}. Improve your MSME profile wording, upload clearer filenames (e.g. *udyam-certificate.pdf*), then refresh the scan.`;
    }

    sendJson(response, 200, {
      message,
      eligible: isEligible,
      missingDocs,
      matchScore,
      data: buildBootstrap(auth.data),
    });
    return;
  }

  if (pathname === '/api/loans/compare' && method === 'POST') {
    const { data } = await updateData((draft) => {
      const ws = getWorkspaceMutable(draft, auth.orgId);
      persistLoanFitFields(ws);
    });

    const workspace = data.workspaces[auth.orgId];
    sendJson(response, 200, {
      message: buildCompareLoansMessage(workspace.loans),
      data: buildBootstrap(workspace),
    });
    return;
  }

  if (pathname === '/api/loans/insights' && method === 'POST') {
    const rl = hitRateLimit(`loans-insights:${getClientIp(request)}`, {
      max: 20,
      windowMs: 60 * 1000,
    });
    if (rl.limited) {
      sendJson(response, 429, {
        message: `Too many loan briefing requests. Retry in about ${rl.retryAfterSec}s.`,
      });
      return;
    }

    await parseJsonBody(request);
    const { analysis, source } = await analyzeLoansInsights(auth.data);
    sendJson(response, 200, { analysis, source });
    return;
  }

  const loanApplyMatch = /^\/api\/loans\/([^/]+)\/apply$/.exec(pathname);

  if (loanApplyMatch && method === 'POST') {
    const loanId = loanApplyMatch[1];

    try {
      const { data, result } = await updateData((draft) => {
        const ws = getWorkspaceMutable(draft, auth.orgId);
        const loan = ws.loans.find((item) => item.id === loanId);

        if (!loan) {
          throw new Error('Loan not found.');
        }

        loan.status = 'APPLICATION_STARTED';
        loan.appliedAt = new Date().toISOString();
        return { bank: loan.bank, type: loan.type };
      });

      sendJson(response, 200, {
        message: `Application started for ${result.bank} ${result.type}.`,
        data: buildBootstrap(data.workspaces[auth.orgId]),
      });
    } catch {
      sendJson(response, 404, { message: 'Loan not found.' });
    }
    return;
  }

  const loanEligibilityMatch = /^\/api\/loans\/([^/]+)\/eligibility$/.exec(pathname);

  if (loanEligibilityMatch && method === 'GET') {
    const loanId = loanEligibilityMatch[1];
    const loan = auth.data.loans.find((item) => item.id === loanId);

    if (!loan) {
      sendJson(response, 404, { message: 'Loan not found.' });
      return;
    }

    const profile = auth.data.profile || {};
    const decision = loanEligibilityDecision(loan, profile, auth.data.documents);
    const isEligible = decision.eligible;
    const missingDocs = decision.missingDocs;

    let message;
    if (isEligible) {
      message = `✅ Eligible for ${loan.bank} ${loan.type}: vault checks passed for **${loan.productCode || 'this programme'}** and workspace fit is **${decision.fitScore}/100**. Purpose alignment: **${decision.purposeFit}**.`;
      if (decision.purposeFit === 'weak') {
        message +=
          '\n\n_Note: machinery programmes still expect capex quotations or invoices — upload them even though automated checks passed._';
      }
      message += "\n\nContinue on the lender's authenticated portal; this workspace does not submit credit files.";
    } else {
      message = `⚠️ ${loan.bank} ${loan.type} — missing vault keywords: ${missingDocs.join(', ')}. Upload clearly named PDFs (e.g. *bank-statement.pdf*, *gst-certificate.pdf*) then re-run eligibility.`;
    }

    sendJson(response, 200, {
      message,
      eligible: isEligible,
      missingDocs,
      fitScore: decision.fitScore,
      purposeFit: decision.purposeFit,
      data: buildBootstrap(auth.data),
    });
    return;
  }

  if (pathname === '/api/assistant/query' && method === 'POST') {
    const askRl = hitRateLimit(`assistant:${getClientIp(request)}`, { max: 45, windowMs: 60 * 1000 });
    if (askRl.limited) {
      sendJson(response, 429, {
        message: `Too many assistant requests. Retry in about ${askRl.retryAfterSec}s.`,
      });
      return;
    }

    const body = await parseJsonBody(request);
    const question = String(body.question || '').trim();

    if (!question) {
      sendJson(response, 400, { message: 'Question is required.' });
      return;
    }

    const llm = await generateAssistantAnswer(question, auth.data);
    let answer;
    let assistantSource;
    if (llm.circuitPaused) {
      assistantSource = 'rules';
      answer = prependRegionAwareness(buildAssistantReply(question, auth.data), auth.data);
    } else if (llm.text) {
      answer = prependRegionAwareness(llm.text, auth.data);
      assistantSource = 'openai';
    } else {
      assistantSource = 'rules';
      answer = prependRegionAwareness(buildAssistantReply(question, auth.data), auth.data);
      if (llm.attempted && llm.hint) {
        answer = `**Note:** AI assistant is temporarily unavailable (${llm.hint}). **CompliAssist** continues with your workspace data below.\n\n${answer}`;
      }
    }

    answer = sanitizeAssistantReply(answer);

    const assistantHint = llm.text ? null : llm.hint;

    const { data, result } = await updateData((draft) => {
      const ws = getWorkspaceMutable(draft, auth.orgId);
      if (!Array.isArray(ws.assistantHistory)) {
        ws.assistantHistory = [];
      }
      ws.assistantHistory.push(
        {
          id: `msg-${randomUUID()}`,
          role: 'user',
          text: question,
          timestamp: new Date().toISOString(),
        },
        {
          id: `msg-${randomUUID()}`,
          role: 'assistant',
          text: answer,
          timestamp: new Date().toISOString(),
        },
      );

      ws.assistantHistory = ws.assistantHistory.slice(-20);
      return { answer, assistantSource, assistantHint };
    });

    sendJson(response, 200, {
      message: result.answer,
      assistantSource: result.assistantSource,
      assistantHint: result.assistantHint,
      data: buildBootstrap(data.workspaces[auth.orgId]),
    });
    return;
  }

  if (pathname === '/api/documents/upload' && method === 'POST') {
    const upRl = hitRateLimit(`upload:${getClientIp(request)}`, { max: 40, windowMs: 10 * 60 * 1000 });
    if (upRl.limited) {
      sendJson(response, 429, {
        message: `Too many uploads. Retry in about ${upRl.retryAfterSec}s.`,
      });
      return;
    }

    const body = await parseJsonBody(request, MAX_JSON_UPLOAD);

    if (!body.name || !body.content) {
      sendJson(response, 400, { message: 'Document name and content are required.' });
      return;
    }

    let savedFile;
    try {
      savedFile = await saveUploadedFile(body);
    } catch (err) {
      sendJson(response, 400, { message: err.message || 'Upload failed.' });
      return;
    }
    const uploadedAt = new Date().toISOString();

    const { data } = await updateData((draft) => {
      const ws = getWorkspaceMutable(draft, auth.orgId);
      ws.documents.push({
        id: `doc-${randomUUID()}`,
        name: String(body.name).trim(),
        type: savedFile.mimeType.includes('pdf')
          ? 'PDF'
          : savedFile.mimeType.startsWith('image/')
            ? 'Image'
            : 'File',
        bytes: savedFile.bytes,
        mimeType: savedFile.mimeType,
        uploadedAt,
        storedName: savedFile.storedName,
      });
    });

    sendJson(response, 200, {
      message: `${body.name} uploaded successfully.`,
      data: buildBootstrap(data.workspaces[auth.orgId]),
    });
    return;
  }

  const documentDownloadMatch = /^\/api\/documents\/([^/]+)\/download$/.exec(pathname);

  if (documentDownloadMatch && method === 'GET') {
    const documentId = documentDownloadMatch[1];
    const document = auth.data.documents.find((item) => item.id === documentId);

    if (!document) {
      sendJson(response, 404, { message: 'Document not found.' });
      return;
    }

    const filePath = path.join(UPLOAD_DIR, document.storedName);

    try {
      await fs.access(filePath);
    } catch {
      sendJson(response, 404, { message: 'Stored file not found.' });
      return;
    }

    response.writeHead(200, {
      'Content-Disposition': `attachment; filename="${document.name}"`,
      'Content-Type': document.mimeType || 'application/octet-stream',
    });
    createReadStream(filePath).pipe(response);
    return;
  }

  const documentDeleteMatch = /^\/api\/documents\/([^/]+)$/.exec(pathname);

  if (documentDeleteMatch && method === 'DELETE') {
    const documentId = documentDeleteMatch[1];

    try {
      const { data, result } = await updateData((draft) => {
        const ws = getWorkspaceMutable(draft, auth.orgId);
        const index = ws.documents.findIndex((item) => item.id === documentId);

        if (index === -1) {
          throw new Error('Document not found.');
        }

        const [removed] = ws.documents.splice(index, 1);
        return removed;
      });

      await deleteUploadedFile(result.storedName);

      sendJson(response, 200, {
        message: `${result.name} removed from the vault.`,
        data: buildBootstrap(data.workspaces[auth.orgId]),
      });
    } catch {
      sendJson(response, 404, { message: 'Document not found.' });
    }
    return;
  }

  sendJson(response, 404, { message: 'API route not found.' });
}

async function serveStatic(response, url) {
  if (!existsSync(DIST_DIR)) {
    sendText(
      response,
      503,
      'Frontend build not found. Run "npm run build" and then "npm run start".',
    );
    return;
  }

  const requestPath = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const safePath = path
    .normalize(requestPath)
    .replace(/^([/\\])+/, '')
    .replace(/^(\.\.[/\\])+/, '');
  const assetPath = path.join(DIST_DIR, safePath);

  try {
    const stat = await fs.stat(assetPath);

    if (stat.isFile()) {
      const extension = path.extname(assetPath);
      response.writeHead(
        200,
        withSecurityHeaders({
          'Content-Type': CONTENT_TYPES[extension] || 'application/octet-stream',
        }),
      );
      createReadStream(assetPath).pipe(response);
      return;
    }
  } catch {
    // Fall through to index.html for SPA routes.
  }

  const indexPath = path.join(DIST_DIR, 'index.html');
  response.writeHead(
    200,
    withSecurityHeaders({
      'Content-Type': 'text/html; charset=utf-8',
    }),
  );
  createReadStream(indexPath).pipe(response);
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);

    if (url.pathname.startsWith('/api/')) {
      await handleApi(request, response, url);
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      sendJson(response, 405, { message: 'Method not allowed.' });
      return;
    }

    await serveStatic(response, url);
  } catch (error) {
    if (error?.code === 'BODY_TOO_LARGE') {
      sendJson(response, 413, { message: error.message || 'Request body too large.' });
      return;
    }
    console.error(error);
    sendJson(response, 500, { message: error.message || 'Internal server error.' });
  }
});

ensureStorage().then(() => {
  server.listen(PORT, HOST, () => {
    const openaiReady = isOpenAiConfigured();
    const distReady = existsSync(path.join(DIST_DIR, 'index.html'));
    log('info', 'server_listen', {
      host: HOST,
      port: PORT,
      distReady,
      openaiReady,
    });
    console.log(`CompliAssist server listening on http://${HOST}:${PORT}`);
    console.log(
      openaiReady
        ? '[OpenAI] API key loaded — assistant and briefings will use OpenAI when called.'
        : '[OpenAI] No usable OPENAI_API_KEY (or OPENAI_DISABLE is set). Put OPENAI_API_KEY in .env at project root (not only .env.example), then restart the server.',
    );
  });
});
