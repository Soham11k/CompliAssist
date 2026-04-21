const MAX_ASSISTANT_CHARS = Number(process.env.COMPLIASSIST_MAX_ASSISTANT_CHARS || 40000);

/**
 * Strip obvious script injection and cap length before persisting assistant text.
 */
export function sanitizeAssistantReply(text) {
  let t = String(text ?? '');
  t = t.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  t = t.replace(/<\/script>/gi, '');
  if (t.length > MAX_ASSISTANT_CHARS) {
    t = `${t.slice(0, MAX_ASSISTANT_CHARS)}\n\n_(truncated for storage)_`;
  }
  return t;
}
