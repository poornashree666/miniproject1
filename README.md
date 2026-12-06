# Voice UPI (SwaraUPI) — Multilingual Voice-First UPI Guidance & Prototype Payments

Voice UPI is an accessible, voice-first Indian UPI guidance and prototype payment application built with **React (JavaScript)**, **Tailwind CSS**, **Node.js (Express)**, and **MySQL** (with automatic AES-256-GCM encrypted local vault fallback).

## Project Structure

```text
├── backend/
│   ├── src/
│   │   ├── config/db.js              # MySQL connection pool & schema bootstrap
│   │   ├── middleware/authMiddleware.js
│   │   ├── routes/                   # authRoutes.js, accountRoutes.js, transactionRoutes.js
│   │   ├── services/datastoreService.js
│   │   ├── storage/cryptoVault.js    # AES-256-GCM fallback store & token/password crypto
│   │   └── server.js                 # Express API router & standalone server
│   ├── tests/api.test.js             # Backend API test suite (node --test)
│   ├── schema.sql                    # MySQL 8+ schema
│   ├── seed.sql                      # Optional MySQL seed script
│   ├── test_db.js                    # MySQL connectivity verification script
│   └── package.json
├── data/
│   ├── README.md
│   └── swara_vault.enc               # Local encrypted fallback datastore
├── frontend/
│   ├── src/
│   │   ├── api/client.js
│   │   ├── components/               # Screens.jsx & SecondaryScreens.jsx
│   │   ├── engines/                  # commandEngine.js & speechEngine.js
│   │   ├── i18n/appStrings.js        # 8-language translations
│   │   ├── utils/speech.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   └── FRONTEND-CONNECTION.md
├── server.js                         # Unified dev/prod server (port 3000)
├── vite.config.js
└── package.json
```

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.
