import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const VAULT_FILE = path.join(DATA_DIR, 'swara_vault.enc');
const SECRET_SEED =
  process.env.VAULT_SECRET || 'swara-upi-elder-guide-aes-256-gcm-prototype-secret';

function getEncryptionKey() {
  return crypto.scryptSync(SECRET_SEED, 'swara-upi-vault-salt-v1', 32);
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password, salt, expectedHash) {
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function createSessionToken(userId) {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SECRET_SEED)
    .update(payload)
    .digest('base64url');
  return `${payload}.${signature}`;
}

export function verifySessionToken(token) {
  if (!token || !token.includes('.')) {
    return null;
  }
  const [payload, signature] = token.split('.');
  if (!payload || !signature) {
    return null;
  }
  const expectedSig = crypto
    .createHmac('sha256', SECRET_SEED)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed.uid;
  } catch {
    return null;
  }
}

export function buildDefaultContacts() {
  return [
    {
      id: 'c-ramesh',
      name: 'Ramesh Rao',
      relation: 'Son',
      upiId: 'ramesh.rao@okicici',
      phoneLast4: '7821',
      aliases: [
        'ramesh',
        'son',
        'ಮಗ',
        'ರಮೇಶ್',
        'बेटा',
        'रमेश',
        'ரமேஷ்',
        'மகன்',
        'రమేష్',
        'కొడుకు',
        'രമേഷ്',
        'മകൻ',
        'मुलगा',
        'রমেশ',
        'ছেলে',
      ],
    },
    {
      id: 'c-kavitha',
      name: 'Kavitha Sharma',
      relation: 'Daughter',
      upiId: 'kavitha.s@oksbi',
      phoneLast4: '3394',
      aliases: [
        'kavitha',
        'kavita',
        'daughter',
        'ಮಗಳು',
        'ಕವಿತಾ',
        'बेटी',
        'कविता',
        'கவிதா',
        'மகள்',
        'కవిత',
        'కూతురు',
        'കവിത',
        'മകൾ',
        'मुलगी',
        'কবিতা',
        'মেয়ে',
      ],
    },
    {
      id: 'c-lakshmi',
      name: 'Dr. Lakshmi Clinic',
      relation: 'Family Doctor',
      upiId: 'lakshmiclinic@okhdfcbank',
      phoneLast4: '9104',
      aliases: [
        'lakshmi',
        'doctor',
        'clinic',
        'ವೈದ್ಯರು',
        'ಲಕ್ಷ್ಮಿ',
        'डॉक्टर',
        'लक्ष्मी',
        'லக்ஷ்மி',
        'மருத்துவர்',
        'లక్ష్మి',
        'డాక్టర్',
        'ലക്ഷ്മി',
        'ഡോക്ടർ',
        'লক্ষ্মী',
        'ডাক্তার',
      ],
    },
    {
      id: 'c-nandini',
      name: 'Nandini Milk Booth',
      relation: 'Daily Groceries',
      upiId: 'nandinibooth@okaxis',
      phoneLast4: '5512',
      aliases: [
        'nandini',
        'milk',
        'dairy',
        'grocery',
        'ಹಾಲು',
        'ನಂದಿನಿ',
        'दूध',
        'नंदिनी',
        'நந்தினி',
        'பால்',
        'నందిని',
        'పాలు',
        'നന്ദിനി',
        'പാൽ',
        'নন্দিনী',
        'দুধ',
      ],
    },
    {
      id: 'c-bescom',
      name: 'BESCOM Electricity',
      relation: 'Electricity Bill',
      upiId: 'bescom.bills@sbi',
      phoneLast4: '1001',
      aliases: [
        'bescom',
        'electricity',
        'power',
        'current',
        'ವಿದ್ಯುತ್',
        'ಕರೆಂಟ್',
        'बिजली',
        'மின்சாரம்',
        'కరెంట్',
        'విద్యుత్',
        'വൈദ്യുതി',
        'वीज',
        'বিদ্যুৎ',
      ],
      isBiller: true,
      billerCategory: 'electricity',
    },
    {
      id: 'c-bwssb',
      name: 'BWSSB Water Board',
      relation: 'Water Bill',
      upiId: 'bwssb.water@okaxis',
      phoneLast4: '1002',
      aliases: ['bwssb', 'water', 'ನೀರು', 'पानी', 'தண்ணீர்', 'నీరు', 'വെള്ളം', 'जल', 'জল'],
      isBiller: true,
      billerCategory: 'water',
    },
  ];
}

export function buildSeedTransactions() {
  const now = Date.now();
  return [
    {
      id: 'tx-seed-1',
      referenceId: 'SWARA-849201',
      type: 'sent',
      recipientName: 'Ramesh Rao',
      recipientUpiId: 'ramesh.rao@okicici',
      amount: 1500,
      note: 'Weekly groceries share',
      status: 'Completed',
      createdAt: new Date(now - 1000 * 60 * 60 * 18).toISOString(),
    },
    {
      id: 'tx-seed-2',
      referenceId: 'SWARA-731942',
      type: 'bill',
      recipientName: 'BESCOM Electricity',
      recipientUpiId: 'bescom.bills@sbi',
      amount: 840,
      note: 'Monthly home electricity bill',
      status: 'Completed',
      createdAt: new Date(now - 1000 * 60 * 60 * 52).toISOString(),
    },
    {
      id: 'tx-seed-3',
      referenceId: 'SWARA-618405',
      type: 'sent',
      recipientName: 'Dr. Lakshmi Clinic',
      recipientUpiId: 'lakshmiclinic@okhdfcbank',
      amount: 500,
      note: 'Health checkup consultation',
      status: 'Completed',
      createdAt: new Date(now - 1000 * 60 * 60 * 120).toISOString(),
    },
    {
      id: 'tx-seed-4',
      referenceId: 'SWARA-502319',
      type: 'added',
      recipientName: 'Demo Prototype Wallet',
      recipientUpiId: 'mahantesh.rao@swara',
      amount: 5000,
      note: 'Prototype practice balance added',
      status: 'Completed',
      createdAt: new Date(now - 1000 * 60 * 60 * 168).toISOString(),
    },
  ];
}

export function createDemoUser() {
  const { salt, hash } = hashPassword('Swara@2026');
  return {
    id: 'user-demo-elder',
    fullName: 'Mahantesh Rao',
    email: 'mahantesh.rao@example.in',
    passwordSalt: salt,
    passwordHash: hash,
    phoneLast4: '4821',
    maskedAccount: '•••• 4821',
    bankName: 'State Senior Citizen Prototype Bank',
    balance: 24500,
    preferences: {
      language: 'en',
      textSize: 'large',
      speechSpeed: 'slow',
      autoSpeak: true,
      micConsentGranted: false,
    },
    contacts: buildDefaultContacts(),
    transactions: buildSeedTransactions(),
    createdAt: new Date().toISOString(),
  };
}

function encryptVault(payload) {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return JSON.stringify({
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: authTag.toString('base64'),
    data: encrypted.toString('base64'),
  });
}

function decryptVault(raw) {
  const parsed = JSON.parse(raw);
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(parsed.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(parsed.data, 'base64')),
    decipher.final(),
  ]).toString('utf8');
  return JSON.parse(decrypted);
}

export function readVault() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(VAULT_FILE)) {
    const initial = {
      version: 1,
      users: [createDemoUser()],
    };
    fs.writeFileSync(VAULT_FILE, encryptVault(initial), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(VAULT_FILE, 'utf8');
    const payload = decryptVault(raw);
    let migrated = false;
    for (const user of payload.users) {
      if (user.id === 'user-demo-elder') {
        if (user.fullName === 'Aravind Rao') {
          user.fullName = 'Mahantesh Rao';
          migrated = true;
        }
        if (user.email === 'aravind.rao@example.in') {
          user.email = 'mahantesh.rao@example.in';
          migrated = true;
        }
        for (const tx of user.transactions) {
          if (tx.recipientUpiId === 'aravind.rao@swara') {
            tx.recipientUpiId = 'mahantesh.rao@swara';
            migrated = true;
          }
        }
      }
    }
    if (migrated) {
      fs.writeFileSync(VAULT_FILE, encryptVault(payload), 'utf8');
    }
    return payload;
  } catch {
    const reset = {
      version: 1,
      users: [createDemoUser()],
    };
    fs.writeFileSync(VAULT_FILE, encryptVault(reset), 'utf8');
    return reset;
  }
}

export function writeVault(payload) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(VAULT_FILE, encryptVault(payload), 'utf8');
}

export function toPublicProfile(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phoneLast4: user.phoneLast4,
    maskedAccount: user.maskedAccount,
    bankName: user.bankName,
    balance: user.balance,
    preferences: user.preferences,
    contacts: user.contacts,
    transactions: user.transactions,
    createdAt: user.createdAt,
  };
}

export function buildNewUser(params) {
  const { salt, hash } = hashPassword(params.password);
  const cleanDigits = params.phoneLast4.replace(/\D/g, '').slice(-4) || '3092';
  const id = `user-${crypto.randomUUID()}`;
  return {
    id,
    fullName: params.fullName.trim(),
    email: params.email.trim().toLowerCase(),
    passwordSalt: salt,
    passwordHash: hash,
    phoneLast4: cleanDigits,
    maskedAccount: `•••• ${cleanDigits}`,
    bankName: 'State Senior Citizen Prototype Bank',
    balance: 15000,
    preferences: {
      language: params.language,
      textSize: 'large',
      speechSpeed: 'slow',
      autoSpeak: true,
      micConsentGranted: false,
    },
    contacts: buildDefaultContacts(),
    transactions: [
      {
        id: `tx-init-${Date.now()}`,
        referenceId: `SWARA-${Math.floor(100000 + Math.random() * 900000)}`,
        type: 'added',
        recipientName: 'Opening Prototype Balance',
        recipientUpiId: 'welcome@swara',
        amount: 15000,
        note: 'Initial safe learning balance',
        status: 'Completed',
        createdAt: new Date().toISOString(),
      },
    ],
    createdAt: new Date().toISOString(),
  };
}
