const API_BASE = '/api';

export const SESSION_STORAGE_KEY = 'compliassist-session';

function httpStatusMessage(status) {
  if (status === 401) {
    return 'Your session has expired. Please sign in again.';
  }
  if (status === 403) {
    return 'You do not have permission to do that.';
  }
  if (status === 404) {
    return 'The requested resource was not found.';
  }
  if (status === 413) {
    return 'The request is too large. Try a smaller file or shorter message.';
  }
  if (status === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (status >= 500) {
    return 'The server is temporarily unavailable. Please try again shortly.';
  }
  return 'Something went wrong. Please try again.';
}

export async function apiRequest(
  path,
  { token, method = 'GET', body, headers = {}, responseType = 'json' } = {},
) {
  const config = {
    method,
    headers: { ...headers },
  };

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  if (body !== undefined) {
    config.headers['Content-Type'] = 'application/json';
    config.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, config);
  } catch {
    const error = new Error(
      'Cannot reach the server. Check your connection, VPN, or that the app is running.',
    );
    error.status = 0;
    error.network = true;
    throw error;
  }

  if (responseType === 'blob') {
    if (!response.ok) {
      let errorMessage = httpStatusMessage(response.status);

      try {
        const payload = await response.json();
        errorMessage = payload.message || errorMessage;
      } catch {
        // Ignore JSON parsing failure for blob responses.
      }

      const error = new Error(errorMessage);
      error.status = response.status;
      throw error;
    }

    return response.blob();
  }

  const raw = await response.text();
  let payload = {};
  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      const error = new Error('Invalid response from the server. Please try again.');
      error.status = response.status;
      throw error;
    }
  }

  if (!response.ok) {
    const fallback = httpStatusMessage(response.status);
    const message =
      typeof payload.message === 'string' && payload.message.trim() ? payload.message : fallback;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return payload;
}
