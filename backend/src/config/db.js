import mysql from 'mysql2/promise';

let pool = null;
let schemaReady = false;
let mysqlReachable = null;

function normalizeMysqlUrl(rawUrl) {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('jdbc:mysql://') ? trimmed.slice(5) : trimmed;
}

export function isMysqlConfigured() {
  const url = normalizeMysqlUrl(process.env.MYSQL_URL);
  return Boolean(
    (url && url.startsWith('mysql://')) ||
      (process.env.MYSQL_HOST && process.env.MYSQL_USER)
  );
}

export function isMysqlAvailable() {
  return isMysqlConfigured() && mysqlReachable === true;
}

function isLocalMysqlHost(hostname) {
  const clean = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  return clean === 'localhost' || clean === '127.0.0.1' || clean === '::1';
}

export function getMysqlPool() {
  if (pool) {
    return pool;
  }

  const allowExplicit = process.env.MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true';
  const mysqlUrl = normalizeMysqlUrl(process.env.MYSQL_URL);
  if (mysqlUrl && mysqlUrl.startsWith('mysql://') && !process.env.MYSQL_USER) {
    let urlHostname = '';
    try {
      urlHostname = new URL(mysqlUrl).hostname;
    } catch {
      urlHostname = '';
    }
    pool = mysql.createPool({
      uri: mysqlUrl,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      connectTimeout: 2000,
      ...(allowExplicit || isLocalMysqlHost(urlHostname)
        ? { allowPublicKeyRetrieval: true }
        : {}),
    });
    return pool;
  }

  const host = process.env.MYSQL_HOST || '127.0.0.1';
  pool = mysql.createPool({
    host,
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'voice_upi_db',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    connectTimeout: 2000,
    ...(allowExplicit || isLocalMysqlHost(host)
      ? { allowPublicKeyRetrieval: true }
      : {}),
  });

  return pool;
}

export async function ensureMysqlSchema() {
  if (!isMysqlConfigured()) {
    mysqlReachable = false;
    return false;
  }
  if (schemaReady && mysqlReachable === true) {
    return true;
  }
  if (mysqlReachable === false) {
    return false;
  }

  try {
    const db = getMysqlPool();
    await db.query('SELECT 1');

    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(64) PRIMARY KEY,
        full_name VARCHAR(150) NOT NULL,
        email VARCHAR(190) NOT NULL UNIQUE,
        password_salt VARCHAR(128) NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        phone_last4 VARCHAR(4) NOT NULL,
        masked_account VARCHAR(32) NOT NULL,
        bank_name VARCHAR(150) NOT NULL,
        balance DECIMAL(12, 2) NOT NULL DEFAULT 15000.00,
        created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS user_preferences (
        user_id VARCHAR(64) PRIMARY KEY,
        language VARCHAR(8) NOT NULL DEFAULT 'en',
        text_size VARCHAR(16) NOT NULL DEFAULT 'large',
        speech_speed VARCHAR(16) NOT NULL DEFAULT 'slow',
        auto_speak TINYINT(1) NOT NULL DEFAULT 1,
        mic_consent_granted TINYINT(1) NOT NULL DEFAULT 0,
        updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        CONSTRAINT fk_pref_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS trusted_contacts (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL,
        name VARCHAR(150) NOT NULL,
        relation VARCHAR(80) NOT NULL,
        upi_id VARCHAR(190) NOT NULL,
        phone_last4 VARCHAR(4) NOT NULL,
        aliases_json JSON NOT NULL,
        is_biller TINYINT(1) NOT NULL DEFAULT 0,
        biller_category VARCHAR(32) NULL,
        created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        INDEX idx_contacts_user (user_id),
        CONSTRAINT fk_contact_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS transactions (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL,
        reference_id VARCHAR(64) NOT NULL,
        type ENUM('sent', 'bill', 'added') NOT NULL,
        recipient_name VARCHAR(150) NOT NULL,
        recipient_upi_id VARCHAR(190) NOT NULL,
        amount DECIMAL(12, 2) NOT NULL,
        note VARCHAR(160) NOT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'Completed',
        created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        INDEX idx_tx_user_created (user_id, created_at),
        CONSTRAINT fk_tx_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    schemaReady = true;
    mysqlReachable = true;
    return true;
  } catch (err) {
    mysqlReachable = false;
    console.warn(
      'MySQL server unreachable; using encrypted local vault (/data/swara_vault.enc):',
      err instanceof Error ? err.message : err
    );
    return false;
  }
}
