-- SwaraUPI / Voice UPI Demo MySQL Schema (MySQL 8+)

CREATE DATABASE IF NOT EXISTS voice_upi_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE voice_upi_db;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id VARCHAR(64) PRIMARY KEY,
  language VARCHAR(8) NOT NULL DEFAULT 'en',
  text_size VARCHAR(16) NOT NULL DEFAULT 'large',
  speech_speed VARCHAR(16) NOT NULL DEFAULT 'slow',
  auto_speak TINYINT(1) NOT NULL DEFAULT 1,
  mic_consent_granted TINYINT(1) NOT NULL DEFAULT 0,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_pref_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
