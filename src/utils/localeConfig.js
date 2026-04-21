import { normalizeStoredTimeZone } from '../../shared/timezone.js';

const LEGACY_LANGUAGE_TO_LOCALE = {
  English: 'en',
  Hindi: 'hi-IN',
  Kannada: 'kn-IN',
};

/** BCP 47 tags offered in Settings (workspace language). */
export const WORKSPACE_LOCALE_OPTIONS = [
  { value: 'en', label: 'English' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'en-IN', label: 'English (India)' },
  { value: 'hi-IN', label: 'Hindi' },
  { value: 'kn-IN', label: 'Kannada' },
  { value: 'de-DE', label: 'Deutsch' },
  { value: 'fr-FR', label: 'Français' },
  { value: 'es-ES', label: 'Español' },
  { value: 'pt-BR', label: 'Português (Brasil)' },
  { value: 'ja-JP', label: '日本語' },
  { value: 'zh-CN', label: '简体中文' },
];

const OPTION_VALUES = new Set(WORKSPACE_LOCALE_OPTIONS.map((o) => o.value));

let cachedTimeZoneIds = null;

const FALLBACK_TIME_ZONE_IDS = [
  'Etc/UTC',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Dubai',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'Australia/Sydney',
  'Africa/Johannesburg',
];

export function getSupportedTimeZoneIds() {
  if (cachedTimeZoneIds) {
    return cachedTimeZoneIds;
  }

  if (typeof Intl !== 'undefined' && typeof Intl.supportedValuesOf === 'function') {
    try {
      cachedTimeZoneIds = [...Intl.supportedValuesOf('timeZone')].sort((a, b) =>
        a.localeCompare(b),
      );
      return cachedTimeZoneIds;
    } catch {
      // Fall through.
    }
  }

  cachedTimeZoneIds = [...FALLBACK_TIME_ZONE_IDS];
  return cachedTimeZoneIds;
}

export function getRegionForTimeZone(timeZoneId) {
  const normalized = normalizeTimeZoneId(timeZoneId);
  if (!normalized.includes('/')) {
    return normalized;
  }

  return normalized.split('/')[0] || 'Etc';
}

export function getTimeZonesForRegion(region) {
  return getSupportedTimeZoneIds()
    .filter((id) => getRegionForTimeZone(id) === region)
    .sort((a, b) => a.localeCompare(b));
}

export function listTimezoneRegions() {
  const regions = new Set();
  for (const id of getSupportedTimeZoneIds()) {
    regions.add(getRegionForTimeZone(id));
  }

  return [...regions].sort((a, b) => a.localeCompare(b));
}

/**
 * Resolve IANA timezone for display; empty stored uses the browser default.
 */
export function normalizeTimeZoneId(stored) {
  const raw = String(stored || '').trim();
  if (!raw) {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Etc/UTC';
    } catch {
      return 'Etc/UTC';
    }
  }

  return normalizeStoredTimeZone(raw, { fallback: 'Etc/UTC' });
}

export function resolveUserLocale(languageSetting) {
  const raw = String(languageSetting || '').trim();

  if (LEGACY_LANGUAGE_TO_LOCALE[raw]) {
    return LEGACY_LANGUAGE_TO_LOCALE[raw];
  }

  if (raw) {
    try {
      const [canonical] = Intl.getCanonicalLocales(raw);
      if (canonical) {
        return canonical;
      }
    } catch {
      // Fall through.
    }
  }

  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language;
  }

  return 'en';
}

export function normalizeLanguageSelectValue(stored) {
  const raw = String(stored || '').trim();
  if (LEGACY_LANGUAGE_TO_LOCALE[raw]) {
    return LEGACY_LANGUAGE_TO_LOCALE[raw];
  }

  if (OPTION_VALUES.has(raw)) {
    return raw;
  }

  if (raw) {
    try {
      const [canonical] = Intl.getCanonicalLocales(raw);
      if (canonical && OPTION_VALUES.has(canonical)) {
        return canonical;
      }
    } catch {
      // Ignore.
    }
  }

  return 'en';
}
