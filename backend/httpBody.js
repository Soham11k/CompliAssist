const DEFAULT_MAX_JSON = Number(process.env.COMPLIASSIST_MAX_JSON_BYTES || 262144); // 256 KiB
export const MAX_JSON_UPLOAD = Number(process.env.COMPLIASSIST_MAX_UPLOAD_JSON_BYTES || 20971520); // 20 MiB (base64)

/**
 * Read JSON body with a hard byte cap to avoid memory exhaustion.
 * @param {import('http').IncomingMessage} request
 * @param {number} [maxBytes]
 */
export async function parseJsonBody(request, maxBytes = DEFAULT_MAX_JSON) {
  const chunks = [];
  let total = 0;

  for await (const chunk of request) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error('Request body too large.');
      err.code = 'BODY_TOO_LARGE';
      throw err;
    }
    chunks.push(chunk);
  }

  if (chunks.length === 0) {
    return {};
  }

  const raw = Buffer.concat(chunks).toString('utf8');

  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('Invalid JSON request body.');
  }
}
