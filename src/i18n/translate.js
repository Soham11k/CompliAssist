/**
 * Lightweight ICU-ish {{var}} interpolation; no runtime dependency.
 * @param {string} template
 * @param {Record<string, string | number>} [vars]
 */
export function interpolate(template, vars = {}) {
  if (!template) {
    return '';
  }
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name) => {
    const v = vars[name];
    return v === undefined || v === null ? '' : String(v);
  });
}

/** @param {Record<string, unknown>} messages */
export function lookup(messages, key) {
  const parts = String(key).split('.');
  let cur = messages;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') {
      return undefined;
    }
    cur = cur[p];
  }
  return typeof cur === 'string' ? cur : undefined;
}

/**
 * @param {Record<string, unknown>} primary
 * @param {Record<string, unknown>} fallback
 */
export function makeTranslator(primary, fallback) {
  return function t(key, vars) {
    const raw = lookup(primary, key) ?? lookup(fallback, key) ?? key;
    return interpolate(raw, vars);
  };
}
