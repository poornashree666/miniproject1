# Frontend ↔ Backend Connection Guide

## Architecture
- **Frontend**: React + JavaScript + Vite + Tailwind CSS (`/frontend/`)
- **Backend**: Node.js + Express + MySQL / Encrypted Vault (`/backend/`)
- **Unified Dev Entry**: `/server.js` serves Vite middleware and mounts `/api` on port `3000`.

## API Client (`/frontend/src/api/client.js`)
- Defaults to same-origin `/api/*` requests (`credentials: 'include'`) plus Bearer session token header from `sessionStorage`.
- Set `VITE_API_BASE_URL` in `.env` (for example `http://localhost:3001`) if running the standalone backend (`npm run dev:backend`) separately from Vite (`npm run dev:frontend`).

## Core Endpoints
- `GET /api/health` — Service & active storage mode (`mysql` or `vault`)
- `POST /api/auth/login` — Email + password sign in
- `POST /api/auth/signup` — New user registration
- `POST /api/auth/demo` — Demo elder account login
- `POST /api/auth/logout` — Clear session cookie
- `GET /api/auth/session` — Restore authenticated user profile
- `GET /api/account/summary` — Profile, contacts, balance, and history
- `PATCH /api/account/preferences` — Update language, text size, speech speed, voice toggle
- `POST /api/account/add-demo-funds` — Add ₹5,000 practice funds
- `POST /api/contacts` / `DELETE /api/contacts/:id` — Trusted contacts management
- `POST /api/transactions/simulate` — Simulated UPI / utility bill payment (rejects `pin`/`upiPin`/`otp`/`cvv`)
