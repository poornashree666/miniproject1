import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApiServer } from '../src/server.js';

let server;
let baseUrl = '';
let authToken = '';

describe('SwaraUPI Backend API', () => {
  before(async () => {
    const app = createApiServer();
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it('returns health status', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.service, 'swara-upi-backend');
  });

  it('signs in demo elder account and fetches session', async () => {
    const res = await fetch(`${baseUrl}/api/auth/demo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.token);
    assert.equal(body.user.id, 'user-demo-elder');
    authToken = body.token;

    const sessionRes = await fetch(`${baseUrl}/api/auth/session`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const sessionBody = await sessionRes.json();
    assert.equal(sessionBody.authenticated, true);
  });

  it('rejects sensitive fields like upiPin', async () => {
    const res = await fetch(`${baseUrl}/api/transactions/simulate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        recipientName: 'Ramesh Rao',
        recipientUpiId: 'ramesh.rao@okicici',
        amount: 10,
        note: 'Test',
        type: 'sent',
        upiPin: '1234',
      }),
    });
    assert.equal(res.status, 400);
  });

  it('authenticates with Gmail or demo UPI and any 4-digit OTP', async () => {
    const email = `elder.${Date.now()}@upi`;
    const reqRes = await fetch(`${baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    assert.equal(reqRes.status, 200);
    const reqBody = await reqRes.json();
    assert.equal(reqBody.ok, true);
    assert.match(String(reqBody.demoOtp), /^\d{4}$/);

    const verifyRes = await fetch(`${baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp: '1234', language: 'kn' }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyBody = await verifyRes.json();
    assert.ok(verifyBody.token);
    assert.equal(verifyBody.user.email, email);
  });

  it('authenticates and registers cleanly with email and 4-digit password', async () => {
    const email = `member.${Date.now()}@gmail.com`;
    const invalidRes = await fetch(`${baseUrl}/api/auth/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'abcd', language: 'en' }),
    });
    assert.equal(invalidRes.status, 400);

    const firstRes = await fetch(`${baseUrl}/api/auth/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: '1234', language: 'en' }),
    });
    assert.equal(firstRes.status, 200);
    const firstBody = await firstRes.json();
    assert.ok(firstBody.token);
    assert.equal(firstBody.user.email, email);

    const secondRes = await fetch(`${baseUrl}/api/auth/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: '1234', language: 'en' }),
    });
    assert.equal(secondRes.status, 200);

    const wrongRes = await fetch(`${baseUrl}/api/auth/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: '9999', language: 'en' }),
    });
    assert.equal(wrongRes.status, 401);
  });
});
