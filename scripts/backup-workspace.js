/**
 * Copies store.json and uploads/ into ./backups/<timestamp>/ (for quick recovery).
 * Respects COMPLIASSIST_DATA_DIR and COMPLIASSIST_UPLOAD_DIR like the server.
 */
import { cp, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATA_DIR, DATA_FILE, ensureStorage, UPLOAD_DIR } from '../backend/store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BACKUPS = path.join(ROOT, 'backups');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const dest = path.join(BACKUPS, stamp);

await ensureStorage();
await mkdir(dest, { recursive: true });
await cp(DATA_FILE, path.join(dest, 'store.json'));
await cp(UPLOAD_DIR, path.join(dest, 'uploads'), { recursive: true });

console.log(`Backup written to ${dest}`);
console.log(`Data dir was: ${DATA_DIR}`);
console.log(`Upload dir was: ${UPLOAD_DIR}`);
