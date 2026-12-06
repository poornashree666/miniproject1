import crypto from 'node:crypto';
import { ensureMysqlSchema, getMysqlPool, isMysqlConfigured } from '../config/db.js';
import {
  buildNewUser,
  createDemoUser,
  hashPassword,
  readVault,
  writeVault,
} from '../storage/cryptoVault.js';

export function getStorageMode() {
  return isMysqlConfigured() ? 'mysql' : 'vault';
}

function parseAliases(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item));
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

async function hydrateMysqlUser(userRow) {
  const db = getMysqlPool();
  const userId = String(userRow.id);

  const [prefRows] = await db.query(
    'SELECT language, text_size, speech_speed, auto_speak, mic_consent_granted FROM user_preferences WHERE user_id = ? LIMIT 1',
    [userId]
  );

  const [contactRows] = await db.query(
    'SELECT id, name, relation, upi_id, phone_last4, aliases_json, is_biller, biller_category FROM trusted_contacts WHERE user_id = ? ORDER BY created_at DESC',
    [userId]
  );

  const [txRows] = await db.query(
    'SELECT id, reference_id, type, recipient_name, recipient_upi_id, amount, note, status, created_at FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 200',
    [userId]
  );

  const prefRow = prefRows[0];
  const preferences = {
    language: prefRow?.language || 'en',
    textSize: prefRow?.text_size || 'large',
    speechSpeed: prefRow?.speech_speed || 'slow',
    autoSpeak: prefRow ? Boolean(prefRow.auto_speak) : true,
    micConsentGranted: prefRow ? Boolean(prefRow.mic_consent_granted) : false,
  };

  const contacts = contactRows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    relation: String(row.relation),
    upiId: String(row.upi_id),
    phoneLast4: String(row.phone_last4),
    aliases: parseAliases(row.aliases_json),
    isBiller: Boolean(row.is_biller),
    ...(row.biller_category ? { billerCategory: row.biller_category } : {}),
  }));

  const transactions = txRows.map((row) => ({
    id: String(row.id),
    referenceId: String(row.reference_id),
    type: row.type,
    recipientName: String(row.recipient_name),
    recipientUpiId: String(row.recipient_upi_id),
    amount: Number(row.amount),
    note: String(row.note),
    status: 'Completed',
    createdAt: new Date(row.created_at).toISOString(),
  }));

  return {
    id: userId,
    fullName: String(userRow.full_name),
    email: String(userRow.email),
    passwordSalt: String(userRow.password_salt),
    passwordHash: String(userRow.password_hash),
    phoneLast4: String(userRow.phone_last4),
    maskedAccount: String(userRow.masked_account),
    bankName: String(userRow.bank_name),
    balance: Number(userRow.balance),
    preferences,
    contacts,
    transactions,
    createdAt: new Date(userRow.created_at).toISOString(),
  };
}

async function insertMysqlUser(record) {
  await ensureMysqlSchema();
  const db = getMysqlPool();
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      `INSERT INTO users (id, full_name, email, password_salt, password_hash, phone_last4, masked_account, bank_name, balance, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.fullName,
        record.email,
        record.passwordSalt,
        record.passwordHash,
        record.phoneLast4,
        record.maskedAccount,
        record.bankName,
        record.balance,
        new Date(record.createdAt),
      ]
    );

    await conn.query(
      `INSERT INTO user_preferences (user_id, language, text_size, speech_speed, auto_speak, mic_consent_granted)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.preferences.language,
        record.preferences.textSize,
        record.preferences.speechSpeed,
        record.preferences.autoSpeak ? 1 : 0,
        record.preferences.micConsentGranted ? 1 : 0,
      ]
    );

    for (const c of record.contacts) {
      await conn.query(
        `INSERT INTO trusted_contacts (id, user_id, name, relation, upi_id, phone_last4, aliases_json, is_biller, biller_category)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          `${record.id}-${c.id}`,
          record.id,
          c.name,
          c.relation,
          c.upiId,
          c.phoneLast4,
          JSON.stringify(c.aliases),
          c.isBiller ? 1 : 0,
          c.billerCategory || null,
        ]
      );
    }

    for (const tx of record.transactions) {
      await conn.query(
        `INSERT INTO transactions (id, user_id, reference_id, type, recipient_name, recipient_upi_id, amount, note, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          `${record.id}-${tx.id}`,
          record.id,
          tx.referenceId,
          tx.type,
          tx.recipientName,
          tx.recipientUpiId,
          tx.amount,
          tx.note,
          tx.status,
          new Date(tx.createdAt),
        ]
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function initializeDatastore() {
  if (await ensureMysqlSchema()) {
    return;
  }
  readVault();
}

export async function findUserByEmail(email) {
  const normalized = email.trim().toLowerCase();
  if (await ensureMysqlSchema()) {
    await ensureMysqlSchema();
    const db = getMysqlPool();
    const [rows] = await db.query('SELECT * FROM users WHERE email = ? LIMIT 1', [normalized]);
    if (!rows[0]) return null;
    return hydrateMysqlUser(rows[0]);
  }

  const vault = readVault();
  return vault.users.find((u) => u.email === normalized) || null;
}

export async function findUserById(userId) {
  if (await ensureMysqlSchema()) {
    await ensureMysqlSchema();
    const db = getMysqlPool();
    const [rows] = await db.query('SELECT * FROM users WHERE id = ? LIMIT 1', [userId]);
    if (!rows[0]) return null;
    return hydrateMysqlUser(rows[0]);
  }

  const vault = readVault();
  return vault.users.find((u) => u.id === userId) || null;
}

export async function createUser(params) {
  const newUser = buildNewUser(params);
  if (await ensureMysqlSchema()) {
    await insertMysqlUser(newUser);
    return (await findUserById(newUser.id)) || newUser;
  }

  const vault = readVault();
  vault.users.push(newUser);
  writeVault(vault);
  return newUser;
}

export async function getOrCreateDemoUser() {
  if (await ensureMysqlSchema()) {
    const existing = await findUserById('user-demo-elder');
    if (existing) return existing;

    const demo = createDemoUser();
    const { salt, hash } = hashPassword('Swara@2026');
    demo.passwordSalt = salt;
    demo.passwordHash = hash;
    await insertMysqlUser(demo);
    return (await findUserById(demo.id)) || demo;
  }

  const vault = readVault();
  let demoUser = vault.users.find((u) => u.id === 'user-demo-elder');
  if (!demoUser) {
    demoUser = createDemoUser();
    vault.users.push(demoUser);
    writeVault(vault);
  }
  return demoUser;
}

export async function updateUserPreferences(userId, patch) {
  if (await ensureMysqlSchema()) {
    await ensureMysqlSchema();
    const existing = await findUserById(userId);
    if (!existing) return null;

    const next = {
      language: patch.language ?? existing.preferences.language,
      textSize: patch.textSize ?? existing.preferences.textSize,
      speechSpeed: patch.speechSpeed ?? existing.preferences.speechSpeed,
      autoSpeak: patch.autoSpeak ?? existing.preferences.autoSpeak,
      micConsentGranted: patch.micConsentGranted ?? existing.preferences.micConsentGranted,
    };

    const db = getMysqlPool();
    await db.query(
      `UPDATE user_preferences
       SET language = ?, text_size = ?, speech_speed = ?, auto_speak = ?, mic_consent_granted = ?
       WHERE user_id = ?`,
      [
        next.language,
        next.textSize,
        next.speechSpeed,
        next.autoSpeak ? 1 : 0,
        next.micConsentGranted ? 1 : 0,
        userId,
      ]
    );

    return findUserById(userId);
  }

  const vault = readVault();
  const user = vault.users.find((u) => u.id === userId);
  if (!user) return null;

  if (patch.language !== undefined) user.preferences.language = patch.language;
  if (patch.textSize !== undefined) user.preferences.textSize = patch.textSize;
  if (patch.speechSpeed !== undefined) user.preferences.speechSpeed = patch.speechSpeed;
  if (patch.autoSpeak !== undefined) user.preferences.autoSpeak = patch.autoSpeak;
  if (patch.micConsentGranted !== undefined) {
    user.preferences.micConsentGranted = patch.micConsentGranted;
  }

  writeVault(vault);
  return user;
}

export async function addUserContact(userId, contact) {
  if (await ensureMysqlSchema()) {
    await ensureMysqlSchema();
    const existing = await findUserById(userId);
    if (!existing) return null;

    const db = getMysqlPool();
    await db.query(
      `INSERT INTO trusted_contacts (id, user_id, name, relation, upi_id, phone_last4, aliases_json, is_biller, biller_category)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        contact.id,
        userId,
        contact.name,
        contact.relation,
        contact.upiId,
        contact.phoneLast4,
        JSON.stringify(contact.aliases),
        contact.isBiller ? 1 : 0,
        contact.billerCategory || null,
      ]
    );
    return findUserById(userId);
  }

  const vault = readVault();
  const user = vault.users.find((u) => u.id === userId);
  if (!user) return null;
  user.contacts.unshift(contact);
  writeVault(vault);
  return user;
}

export async function deleteUserContact(userId, contactId) {
  if (await ensureMysqlSchema()) {
    await ensureMysqlSchema();
    const existing = await findUserById(userId);
    if (!existing) return null;

    const db = getMysqlPool();
    await db.query('DELETE FROM trusted_contacts WHERE user_id = ? AND id = ?', [userId, contactId]);
    return findUserById(userId);
  }

  const vault = readVault();
  const user = vault.users.find((u) => u.id === userId);
  if (!user) return null;
  user.contacts = user.contacts.filter((c) => c.id !== contactId);
  writeVault(vault);
  return user;
}

export async function recordSimulatedTransaction(userId, params) {
  const tx = {
    id: `tx-${crypto.randomUUID().slice(0, 8)}`,
    referenceId: `SWARA-${Math.floor(100000 + Math.random() * 900000)}`,
    type: params.type,
    recipientName: params.recipientName,
    recipientUpiId: params.recipientUpiId,
    amount: params.amount,
    note: params.note || 'Voice-guided prototype transfer',
    status: 'Completed',
    createdAt: new Date().toISOString(),
  };

  if (await ensureMysqlSchema()) {
    await ensureMysqlSchema();
    const db = getMysqlPool();
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query('SELECT balance FROM users WHERE id = ? FOR UPDATE', [userId]);
      if (!rows[0]) {
        await conn.rollback();
        return { error: 'Account not found.', status: 404 };
      }

      const currentBalance = Number(rows[0].balance);
      if (params.amount > currentBalance) {
        await conn.rollback();
        return {
          error: `Insufficient prototype balance. Available balance is ₹${currentBalance.toLocaleString('en-IN')}.`,
          status: 400,
        };
      }

      const nextBalance = Math.round((currentBalance - params.amount) * 100) / 100;
      await conn.query('UPDATE users SET balance = ? WHERE id = ?', [nextBalance, userId]);
      await conn.query(
        `INSERT INTO transactions (id, user_id, reference_id, type, recipient_name, recipient_upi_id, amount, note, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tx.id,
          userId,
          tx.referenceId,
          tx.type,
          tx.recipientName,
          tx.recipientUpiId,
          tx.amount,
          tx.note,
          tx.status,
          new Date(tx.createdAt),
        ]
      );

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    const updatedUser = await findUserById(userId);
    if (!updatedUser) {
      return { error: 'Account not found.', status: 404 };
    }
    return { transaction: tx, user: updatedUser };
  }

  const vault = readVault();
  const user = vault.users.find((u) => u.id === userId);
  if (!user) {
    return { error: 'Account not found.', status: 404 };
  }

  if (params.amount > user.balance) {
    return {
      error: `Insufficient prototype balance. Available balance is ₹${user.balance.toLocaleString('en-IN')}.`,
      status: 400,
    };
  }

  user.balance = Math.round((user.balance - params.amount) * 100) / 100;
  user.transactions.unshift(tx);
  writeVault(vault);
  return { transaction: tx, user };
}

export async function addDemoWalletFunds(userId) {
  const addedAmount = 5000;
  const tx = {
    id: `tx-${crypto.randomUUID().slice(0, 8)}`,
    referenceId: `SWARA-${Math.floor(100000 + Math.random() * 900000)}`,
    type: 'added',
    recipientName: 'Demo Prototype Wallet',
    recipientUpiId: 'practice@swara',
    amount: addedAmount,
    note: 'Added ₹5,000 practice funds',
    status: 'Completed',
    createdAt: new Date().toISOString(),
  };

  if (await ensureMysqlSchema()) {
    const db = getMysqlPool();
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query('SELECT balance FROM users WHERE id = ? FOR UPDATE', [userId]);
      if (!rows[0]) {
        await conn.rollback();
        return null;
      }

      const nextBalance = Math.round((Number(rows[0].balance) + addedAmount) * 100) / 100;
      await conn.query('UPDATE users SET balance = ? WHERE id = ?', [nextBalance, userId]);
      await conn.query(
        `INSERT INTO transactions (id, user_id, reference_id, type, recipient_name, recipient_upi_id, amount, note, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tx.id,
          userId,
          tx.referenceId,
          tx.type,
          tx.recipientName,
          tx.recipientUpiId,
          tx.amount,
          tx.note,
          tx.status,
          new Date(tx.createdAt),
        ]
      );
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    const updated = await findUserById(userId);
    return updated ? { transaction: tx, user: updated } : null;
  }

  const vault = readVault();
  const user = vault.users.find((u) => u.id === userId);
  if (!user) return null;

  user.balance = Math.round((user.balance + addedAmount) * 100) / 100;
  user.transactions.unshift(tx);
  writeVault(vault);
  return { transaction: tx, user };
}
