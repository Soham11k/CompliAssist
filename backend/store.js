import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enrichLoans, enrichSchemes } from './recommendations.js';
import { seedData } from './seedData.js';
import { migrateStoreIfNeeded } from './workspaceModel.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DATA_DIR = process.env.COMPLIASSIST_DATA_DIR
  ? path.resolve(process.env.COMPLIASSIST_DATA_DIR)
  : path.join(__dirname, 'data');
export const DATA_FILE = path.join(DATA_DIR, 'store.json');
export const UPLOAD_DIR = process.env.COMPLIASSIST_UPLOAD_DIR
  ? path.resolve(process.env.COMPLIASSIST_UPLOAD_DIR)
  : path.join(__dirname, 'uploads');

let writeQueue = Promise.resolve();

function cloneSeed() {
  return JSON.parse(JSON.stringify(seedData));
}

export async function ensureStorage() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(UPLOAD_DIR, { recursive: true });

  try {
    await fs.access(DATA_FILE);
  } catch {
    await fs.writeFile(DATA_FILE, JSON.stringify(cloneSeed(), null, 2), 'utf8');
  }
}

export async function readData() {
  await ensureStorage();
  const raw = await fs.readFile(DATA_FILE, 'utf8');
  const data = JSON.parse(raw);
  if (migrateStoreIfNeeded(data)) {
    await writeData(data);
  }
  return data;
}

export async function writeData(nextData) {
  await ensureStorage();
  writeQueue = writeQueue.then(() =>
    fs.writeFile(DATA_FILE, JSON.stringify(nextData, null, 2), 'utf8'),
  );
  return writeQueue;
}

export async function updateData(mutator) {
  const current = await readData();
  const next = JSON.parse(JSON.stringify(current));
  const result = await mutator(next);
  await writeData(next);
  return { data: next, result };
}

export function sanitizeFileName(fileName) {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-');
}

const UPLOAD_MAX_BYTES = Number(process.env.COMPLIASSIST_MAX_UPLOAD_BYTES || 15 * 1024 * 1024);

const UPLOAD_MIME_EXACT = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/csv',
]);

function normalizeMime(m) {
  return String(m || '').split(';')[0].trim().toLowerCase();
}

function isAllowedUploadMime(mime) {
  const m = normalizeMime(mime);
  if (!m) return false;
  if (m === 'image/svg+xml') return false;
  if (m.startsWith('image/')) return true;
  return UPLOAD_MIME_EXACT.has(m);
}

export async function saveUploadedFile({ name, mimeType, content }) {
  const match = /^data:(.+);base64,(.+)$/.exec(content || '');

  if (!match) {
    throw new Error('Invalid file payload.');
  }

  const detectedMimeType = mimeType || match[1];
  const buffer = Buffer.from(match[2], 'base64');

  if (buffer.length > UPLOAD_MAX_BYTES) {
    throw new Error(
      `File exceeds maximum size (${Math.round(UPLOAD_MAX_BYTES / (1024 * 1024))} MB).`,
    );
  }

  if (!isAllowedUploadMime(detectedMimeType)) {
    throw new Error(
      `File type not allowed (${normalizeMime(detectedMimeType)}). Use PDF, images, Word, CSV, or plain text.`,
    );
  }

  const storedName = `${Date.now()}-${randomUUID()}-${sanitizeFileName(name)}`;
  const uploadPath = path.join(UPLOAD_DIR, storedName);

  await fs.writeFile(uploadPath, buffer);

  return {
    storedName,
    mimeType: detectedMimeType,
    bytes: buffer.length,
  };
}

export async function deleteUploadedFile(storedName) {
  if (!storedName) {
    return;
  }

  const uploadPath = path.join(UPLOAD_DIR, storedName);

  try {
    await fs.unlink(uploadPath);
  } catch {
    // Ignore missing file cleanup errors.
  }
}

export function serializeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function sortByDate(items, field = 'date') {
  const list = Array.isArray(items) ? items : [];
  return [...list].sort((left, right) => {
    const leftValue = left[field] || '';
    const rightValue = right[field] || '';
    return leftValue.localeCompare(rightValue);
  });
}

function healthLabel(score) {
  if (score >= 85) {
    return 'Excellent';
  }

  if (score >= 70) {
    return 'Good';
  }

  return 'Needs Attention';
}

export function formatBytes(bytes) {
  if (!bytes) {
    return '0 B';
  }

  const units = ['B', 'KB', 'MB', 'GB'];
  let index = 0;
  let value = bytes;

  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }

  const display = value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1);
  return `${display} ${units[index]}`;
}

export function buildBootstrap(data) {
  const raw = data && typeof data === 'object' ? data : {};
  const compliances = sortByDate(raw.compliances);
  const documents = [...(Array.isArray(raw.documents) ? raw.documents : [])].sort((left, right) =>
    (right.uploadedAt || '').localeCompare(left.uploadedAt || ''),
  );
  const alerts = [...(Array.isArray(raw.alerts) ? raw.alerts : [])].sort((left, right) =>
    (right.date || '').localeCompare(left.date || ''),
  );

  const completed = compliances.filter((item) => item.status === 'COMPLETED').length;
  const pending = compliances.filter((item) => item.status === 'PENDING').length;
  const overdue = compliances.filter((item) => item.status === 'OVERDUE').length;
  const total = compliances.length || 1;
  const score = Math.round((completed / total) * 100);
  const storageUsedBytes = documents.reduce((sum, doc) => sum + (doc.bytes || 0), 0);
  const openAlerts = alerts.filter((alert) => alert.status === 'OPEN');
  const profile = raw.profile || {};
  const schemesList = Array.isArray(raw.schemes) ? raw.schemes : [];
  const loansList = Array.isArray(raw.loans) ? raw.loans : [];
  const enrichedSchemes = enrichSchemes(schemesList, profile, documents).sort(
    (left, right) => right.match - left.match,
  );
  const enrichedLoans = enrichLoans(loansList, profile, documents).sort(
    (left, right) => (right.fitScore || 0) - (left.fitScore || 0),
  );

  return {
    profile: raw.profile,
    settings: raw.settings,
    guidance: raw.guidance,
    alerts,
    schemes: enrichedSchemes,
    loans: enrichedLoans,
    documents,
    assistantHistory: (Array.isArray(raw.assistantHistory) ? raw.assistantHistory : []).slice(-20),
    lastSchemesScanAt: raw.lastSchemesScanAt || null,
    lastLoansComparedAt: raw.lastLoansComparedAt || null,
    dashboard: {
      score,
      healthLabel: healthLabel(score),
      completedCount: completed,
      pendingCount: pending,
      overdueCount: overdue,
      openAlertCount: openAlerts.length,
      upcomingDeadlines: pending + overdue,
      compliances,
      chartData: [
        { name: 'Completed', value: completed, color: 'var(--success)' },
        { name: 'Pending', value: pending, color: 'var(--warning)' },
        { name: 'Overdue', value: overdue, color: 'var(--danger)' },
      ],
      storage: {
        usedBytes: storageUsedBytes,
        usedLabel: formatBytes(storageUsedBytes),
        limitBytes: raw.storageLimitBytes,
        limitLabel: formatBytes(raw.storageLimitBytes),
        percentage: Math.min(
          100,
          Math.round((storageUsedBytes / (raw.storageLimitBytes || 1)) * 100),
        ),
      },
    },
  };
}
