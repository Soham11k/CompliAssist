/** Simple sliding-window style counters per key (in-memory; resets per window). */

const buckets = new Map();

/**
 * @param {string} key
 * @param {{ max: number, windowMs: number }} opts
 * @returns {{ limited: boolean, retryAfterSec?: number }}
 */
export function hitRateLimit(key, { max, windowMs }) {
  const now = Date.now();
  let entry = buckets.get(key);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + windowMs };
    buckets.set(key, entry);
  }
  entry.count += 1;
  if (entry.count > max) {
    return { limited: true, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { limited: false };
}

export function getClientIp(request) {
  const forwarded = request.headers['x-forwarded-for'];
  if (forwarded) {
    const first = String(forwarded).split(',')[0].trim();
    if (first) return first.slice(0, 64);
  }
  const raw = request.socket?.remoteAddress || '';
  return String(raw).replace(/^::ffff:/, '').slice(0, 64) || 'unknown';
}
