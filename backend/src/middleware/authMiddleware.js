import { verifySessionToken } from '../storage/cryptoVault.js';

export const SESSION_COOKIE_NAME = 'swara_session';

export function parseCookies(cookieHeader) {
  if (!cookieHeader) {
    return {};
  }
  const out = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      out[key] = val;
    }
  }
  return out;
}

export function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME];
}

export function requireAuth(req, res, next) {
  const token = extractToken(req);
  const userId = verifySessionToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  req.userId = userId;
  next();
}

export function cookieOptionsForRequest(req) {
  const proto = req.headers['x-forwarded-proto'];
  const isHttps =
    req.secure || (typeof proto === 'string' && proto.split(',')[0].trim() === 'https');
  return {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    path: '/',
  };
}

export function setSessionCookie(req, res, token) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    ...cookieOptionsForRequest(req),
    maxAge: 1000 * 60 * 60 * 24 * 7,
  });
}

export function clearSessionCookie(req, res) {
  res.clearCookie(SESSION_COOKIE_NAME, cookieOptionsForRequest(req));
}

export function rejectSensitiveFields(body) {
  const forbiddenKeys = ['upiPin', 'pin', 'otp', 'cvv', 'mpin', 'voiceTranscript', 'audioData'];
  for (const key of forbiddenKeys) {
    if (key in body && body[key] !== undefined && body[key] !== '') {
      return `For your safety, SwaraUPI never accepts or stores sensitive fields like ${key}.`;
    }
  }
  return null;
}

export function createCorsMiddleware() {
  return (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };
}
