import crypto from 'node:crypto';
import express from 'express';
import {
  clearSessionCookie,
  extractToken,
  rejectSensitiveFields,
  setSessionCookie,
} from '../middleware/authMiddleware.js';
import {
  createUser,
  findUserByEmail,
  findUserById,
  getOrCreateDemoUser,
} from '../services/datastoreService.js';
import {
  createSessionToken,
  toPublicProfile,
  verifyPassword,
  verifySessionToken,
} from '../storage/cryptoVault.js';

const ALLOWED_LANGUAGES = ['en', 'kn', 'hi', 'ta', 'te', 'ml', 'mr', 'bn'];
const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const otpStore = new Map();

function deriveNameFromEmail(email) {
  const localPart = String(email.split('@')[0] || '').trim();
  const words = localPart
    .split(/[._-]+/)
    .map((part) => part.replace(/\d+$/g, '').trim())
    .filter((part) => part.length >= 2);
  if (words.length === 0) {
    return 'Voice UPI User';
  }
  return words
    .slice(0, 3)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function hashOtpCode(email, code, salt) {
  return crypto.createHmac('sha256', salt).update(`${email}:${code}`).digest('hex');
}

export function createAuthRouter() {
  const router = express.Router();

  router.post('/otp/request', async (req, res) => {
    try {
      const body = req.body || {};
      const blocked = rejectSensitiveFields(body);
      if (blocked) {
        res.status(400).json({ error: blocked });
        return;
      }

      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length < 3) {
        res.status(400).json({
          error: 'Please enter a valid Gmail or demo UPI ID (e.g. name@gmail.com or demo@upi).',
        });
        return;
      }

      const code = String(crypto.randomInt(1000, 10000));
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashOtpCode(email, code, salt);

      otpStore.set(email, {
        salt,
        hash,
        expiresAt: Date.now() + OTP_TTL_MS,
        attempts: 0,
      });

      res.json({
        ok: true,
        email,
        expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
        demoOtp: code,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to send OTP.' });
    }
  });

  router.post('/otp/verify', async (req, res) => {
    try {
      const body = req.body || {};
      const blocked = rejectSensitiveFields({ ...body, otp: undefined });
      if (blocked) {
        res.status(400).json({ error: blocked });
        return;
      }

      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const otp = typeof body.otp === 'string' ? body.otp.replace(/\D/g, '').trim() : '';
      const rawLang = String(body.language || 'en');
      const language = ALLOWED_LANGUAGES.includes(rawLang) ? rawLang : 'en';

      if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length < 3) {
        res.status(400).json({
          error: 'Please enter a valid Gmail or demo UPI ID (e.g. name@gmail.com or demo@upi).',
        });
        return;
      }
      if (!/^\d{4}$/.test(otp)) {
        res.status(400).json({ error: 'Please enter or say any 4-digit demo OTP.' });
        return;
      }

      otpStore.delete(email);

      let user = await findUserByEmail(email);
      if (!user) {
        user = await createUser({
          fullName: deriveNameFromEmail(email),
          email,
          password: crypto.randomBytes(24).toString('hex'),
          phoneLast4: '3092',
          language,
        });
      }

      const token = createSessionToken(user.id);
      setSessionCookie(req, res, token);
      res.json({ token, user: toPublicProfile(user) });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Unable to verify OTP.' });
    }
  });

  router.post('/email', async (req, res) => {
    try {
      const body = req.body || {};
      const blocked = rejectSensitiveFields(body);
      if (blocked) {
        res.status(400).json({ error: blocked });
        return;
      }

      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password.trim() : '';
      const rawLang = String(body.language || 'en');
      const language = ALLOWED_LANGUAGES.includes(rawLang) ? rawLang : 'en';

      if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length < 3) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (!/^\d{4}$/.test(password)) {
        res.status(400).json({ error: 'Password must be exactly 4 digits.' });
        return;
      }

      let user = await findUserByEmail(email);
      if (user) {
        if (!verifyPassword(password, user.passwordSalt, user.passwordHash)) {
          res.status(401).json({ error: 'Email or password did not match. Please try again.' });
          return;
        }
      } else {
        user = await createUser({
          fullName: deriveNameFromEmail(email),
          email,
          password,
          phoneLast4: '3092',
          language,
        });
      }

      const token = createSessionToken(user.id);
      setSessionCookie(req, res, token);
      res.json({ token, user: toPublicProfile(user) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to sign in.' });
    }
  });

  router.post('/signup', async (req, res) => {
    try {
      const body = req.body || {};
      const blocked = rejectSensitiveFields(body);
      if (blocked) {
        res.status(400).json({ error: blocked });
        return;
      }

      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const phoneLast4 = typeof body.phoneLast4 === 'string' ? body.phoneLast4.trim() : '3092';
      const rawLang = String(body.language);
      const language = ALLOWED_LANGUAGES.includes(rawLang) ? rawLang : 'en';

      if (fullName.length < 2) {
        res.status(400).json({ error: 'Please enter your full name (at least 2 letters).' });
        return;
      }
      if (!email.includes('@') || email.length < 5) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'Please choose a password with at least 6 characters.' });
        return;
      }

      const existing = await findUserByEmail(email);
      if (existing) {
        res
          .status(409)
          .json({ error: 'An account with this email already exists. Please sign in.' });
        return;
      }

      const newUser = await createUser({ fullName, email, password, phoneLast4, language });
      const token = createSessionToken(newUser.id);
      setSessionCookie(req, res, token);
      res.status(201).json({ token, user: toPublicProfile(newUser) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to sign up.' });
    }
  });

  router.post('/login', async (req, res) => {
    try {
      const body = req.body || {};
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (!email || !password) {
        res.status(400).json({ error: 'Please enter both your email and password.' });
        return;
      }

      const user = await findUserByEmail(email);
      if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
        res.status(401).json({ error: 'Email or password did not match. Please try again.' });
        return;
      }

      const token = createSessionToken(user.id);
      setSessionCookie(req, res, token);
      res.json({ token, user: toPublicProfile(user) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to sign in.' });
    }
  });

  router.post('/demo', async (req, res) => {
    try {
      const demoUser = await getOrCreateDemoUser();
      const token = createSessionToken(demoUser.id);
      setSessionCookie(req, res, token);
      res.json({ token, user: toPublicProfile(demoUser) });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Unable to open demo account.' });
    }
  });

  router.post('/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  router.get('/session', async (req, res) => {
    try {
      const token = extractToken(req);
      const userId = verifySessionToken(token);
      if (!userId) {
        res.json({ authenticated: false, user: null });
        return;
      }

      const user = await findUserById(userId);
      if (!user) {
        clearSessionCookie(req, res);
        res.json({ authenticated: false, user: null });
        return;
      }

      res.json({ authenticated: true, user: toPublicProfile(user) });
    } catch {
      res.json({ authenticated: false, user: null });
    }
  });

  return router;
}
