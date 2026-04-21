/**
 * Shared IANA timezone helpers for backend and frontend.
 */

export function isValidIanaTimeZone(tz) {
  if (!tz || typeof tz !== 'string') {
    return false;
  }

  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz }).format();
    return true;
  } catch {
    return false;
  }
}

/**
 * Normalize stored values (e.g. legacy "Asia/Kolkata (IST)") to a valid IANA id.
 */
export function normalizeStoredTimeZone(input, { fallback = 'Etc/UTC' } = {}) {
  const raw = String(input ?? '').trim();
  if (!raw) {
    return fallback;
  }

  const stripped = raw.replace(/\s*\([^)]+\)\s*$/, '').trim();
  if (isValidIanaTimeZone(stripped)) {
    return stripped;
  }

  if (isValidIanaTimeZone(raw)) {
    return raw;
  }

  return fallback;
}
