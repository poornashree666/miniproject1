import express from 'express';
import { rejectSensitiveFields, requireAuth } from '../middleware/authMiddleware.js';
import { findUserById, recordSimulatedTransaction } from '../services/datastoreService.js';
import { toPublicProfile } from '../storage/cryptoVault.js';

export function createTransactionRouter() {
  const router = express.Router();

  router.get('/', requireAuth, async (req, res) => {
    const user = req.userId ? await findUserById(req.userId) : null;
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ transactions: user.transactions });
  });

  router.post('/simulate', requireAuth, async (req, res) => {
    const body = req.body || {};
    const blocked = rejectSensitiveFields(body);
    if (blocked) {
      res.status(400).json({ error: blocked });
      return;
    }

    const recipientName =
      typeof body.recipientName === 'string' ? body.recipientName.trim() : '';
    const recipientUpiId =
      typeof body.recipientUpiId === 'string' ? body.recipientUpiId.trim() : '';
    const note =
      typeof body.note === 'string'
        ? body.note.trim().slice(0, 80)
        : 'Guided UPI practice payment';
    const type = body.type === 'bill' ? 'bill' : 'sent';
    const amount = Number(body.amount);

    if (!recipientName || !recipientUpiId) {
      res.status(400).json({ error: 'Recipient details are required.' });
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
      res.status(400).json({ error: 'Please enter a valid amount between ₹1 and ₹1,00,000.' });
      return;
    }

    if (!req.userId) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }

    const result = await recordSimulatedTransaction(req.userId, {
      recipientName,
      recipientUpiId,
      amount,
      note,
      type,
    });

    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(201).json({
      transaction: result.transaction,
      user: toPublicProfile(result.user),
    });
  });

  return router;
}
