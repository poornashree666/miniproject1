import crypto from 'node:crypto';
import express from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  addDemoWalletFunds,
  addUserContact,
  deleteUserContact,
  findUserById,
  updateUserPreferences,
} from '../services/datastoreService.js';
import { toPublicProfile } from '../storage/cryptoVault.js';

const ALLOWED_LANGUAGES = ['en', 'kn', 'hi', 'ta', 'te', 'ml', 'mr', 'bn'];

export function createAccountRouter() {
  const router = express.Router();

  router.get('/account/summary', requireAuth, async (req, res) => {
    const user = req.userId ? await findUserById(req.userId) : null;
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user: toPublicProfile(user) });
  });

  router.patch('/account/preferences', requireAuth, async (req, res) => {
    const body = req.body || {};
    const patch = {};

    if (typeof body.language === 'string' && ALLOWED_LANGUAGES.includes(body.language)) {
      patch.language = body.language;
    }
    if (
      typeof body.textSize === 'string' &&
      ['standard', 'large', 'xlarge'].includes(body.textSize)
    ) {
      patch.textSize = body.textSize;
    }
    if (typeof body.speechSpeed === 'string' && ['slow', 'normal'].includes(body.speechSpeed)) {
      patch.speechSpeed = body.speechSpeed;
    }
    if (typeof body.autoSpeak === 'boolean') {
      patch.autoSpeak = body.autoSpeak;
    }
    if (typeof body.micConsentGranted === 'boolean') {
      patch.micConsentGranted = body.micConsentGranted;
    }

    const updated = req.userId ? await updateUserPreferences(req.userId, patch) : null;
    if (!updated) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user: toPublicProfile(updated) });
  });

  router.post('/account/add-demo-funds', requireAuth, async (req, res) => {
    const result = req.userId ? await addDemoWalletFunds(req.userId) : null;
    if (!result) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ transaction: result.transaction, user: toPublicProfile(result.user) });
  });

  router.post('/contacts', requireAuth, async (req, res) => {
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const relation = typeof body.relation === 'string' ? body.relation.trim() : 'Family';
    const upiId = typeof body.upiId === 'string' ? body.upiId.trim().toLowerCase() : '';
    const phoneLast4 =
      typeof body.phoneLast4 === 'string' ? body.phoneLast4.replace(/\D/g, '').slice(-4) : '0000';

    if (name.length < 2) {
      res.status(400).json({ error: 'Please enter the recipient name.' });
      return;
    }
    if (!upiId.includes('@') || upiId.length < 5) {
      res.status(400).json({ error: 'Please enter a valid UPI ID (example: name@okbank).' });
      return;
    }

    const newContact = {
      id: `c-${crypto.randomUUID().slice(0, 8)}`,
      name,
      relation: relation || 'Trusted Contact',
      upiId,
      phoneLast4: phoneLast4 || '0000',
      aliases: [name.toLowerCase(), relation.toLowerCase()].filter(Boolean),
    };

    const updated = req.userId ? await addUserContact(req.userId, newContact) : null;
    if (!updated) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.status(201).json({ contact: newContact, user: toPublicProfile(updated) });
  });

  router.delete('/contacts/:id', requireAuth, async (req, res) => {
    const contactId = String(req.params.id || '');
    const updated = req.userId ? await deleteUserContact(req.userId, contactId) : null;
    if (!updated) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user: toPublicProfile(updated) });
  });

  return router;
}
