const TOKEN_STORAGE_KEY = 'swara_upi_session_token';

/**
 * Base URL for the Express backend server.
 * Defaults to same-origin ('') so `/api/*` connects directly to `server.js` on port 3000,
 * or routes to a standalone `backend/src/server.js` instance when `VITE_API_BASE_URL` is configured
 * (e.g. `VITE_API_BASE_URL=http://localhost:3001`).
 */
function resolveApiBaseUrl() {
  const raw = (import.meta.env?.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  if (typeof window !== 'undefined') {
    try {
      const parsed = new URL(raw, window.location.origin);
      const isLocalTarget =
        parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      const isBrowserLocal =
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      if (isLocalTarget && (!isBrowserLocal || parsed.origin !== window.location.origin)) {
        return '';
      }
    } catch {
      return '';
    }
  }
  return raw;
}

export const API_BASE_URL = resolveApiBaseUrl();

export function buildApiUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

let memoryToken = null;

export function getStoredToken() {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY) || memoryToken;
  } catch {
    return memoryToken;
  }
}

export function setStoredToken(token) {
  memoryToken = token;
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Fallback safely to memoryToken in restricted frames
  }
}

async function apiRequest(path, options = {}) {
  const { timeoutMs = 0, skipRetry = false, ...fetchOptions } = options;
  const token = getStoredToken();
  const headers = new Headers(fetchOptions.headers || {});
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response;
  let lastErr;
  const maxAttempts = skipRetry ? 1 : 3;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    let controller = null;
    let timerId = null;
    try {
      if (timeoutMs > 0 && typeof AbortController !== 'undefined') {
        controller = new AbortController();
        timerId = setTimeout(() => controller.abort(), timeoutMs);
      }
      response = await fetch(buildApiUrl(path), {
        ...fetchOptions,
        headers,
        credentials: 'include',
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (timerId) clearTimeout(timerId);
      lastErr = null;
      break;
    } catch (err) {
      if (timerId) clearTimeout(timerId);
      lastErr = err;
      if (attempt < maxAttempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
      }
    }
  }
  if (!response || lastErr) {
    throw new Error(
      'Unable to reach the SwaraUPI backend server. Please ensure the server is running.'
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status >= 500 && !data.error) {
      throw new Error(
        `Unable to reach the backend service (HTTP ${response.status}). Make sure you run the full app using "npm run dev".`
      );
    }
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export async function checkBackendHealth() {
  return apiRequest('/api/health', {
    method: 'GET',
  });
}

export async function loginUser(email, password) {
  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setStoredToken(res.token);
  return res.user;
}

export async function signupUser(payload) {
  const res = await apiRequest('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setStoredToken(res.token);
  return res.user;
}

export async function loginDemoElder() {
  const res = await apiRequest('/api/auth/demo', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  setStoredToken(res.token);
  return res.user;
}

export async function requestEmailOtp(email) {
  return apiRequest('/api/auth/otp/request', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function verifyEmailOtp(email, otp, language) {
  const res = await apiRequest('/api/auth/otp/verify', {
    method: 'POST',
    body: JSON.stringify({ email, otp, language }),
  });
  setStoredToken(res.token);
  return res.user;
}

export async function loginWithEmailPassword(email, password, language) {
  const res = await apiRequest('/api/auth/email', {
    method: 'POST',
    body: JSON.stringify({ email, password, language }),
  });
  setStoredToken(res.token);
  return res.user;
}

export async function logoutUser() {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST', body: '{}' });
  } finally {
    setStoredToken(null);
  }
}

export async function fetchSession() {
  const res = await apiRequest('/api/auth/session', {
    method: 'GET',
    timeoutMs: 900,
    skipRetry: true,
  });
  if (!res.authenticated || !res.user) {
    setStoredToken(null);
    return null;
  }
  return res.user;
}

export async function fetchAccountSummary() {
  const res = await apiRequest('/api/account/summary', {
    method: 'GET',
  });
  return res.user;
}

export async function updatePreferences(patch) {
  const res = await apiRequest('/api/account/preferences', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return res.user;
}

export async function addTrustedContact(payload) {
  const res = await apiRequest('/api/contacts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.user;
}

export async function deleteTrustedContact(id) {
  const res = await apiRequest(`/api/contacts/${id}`, {
    method: 'DELETE',
  });
  return res.user;
}

export async function simulateTransaction(payload) {
  return apiRequest('/api/transactions/simulate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function addDemoFunds() {
  const res = await apiRequest('/api/account/add-demo-funds', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  return res.user;
}
