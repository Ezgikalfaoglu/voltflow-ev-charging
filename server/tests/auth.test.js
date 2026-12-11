// Authentication and registration API tests. OWNER: Melike (dev/melike-sahin).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { startTestServer, DEMO_ACCOUNTS } from './helpers/testServer.js';

let t;
before(async () => {
  t = await startTestServer();
});
after(() => t.close());

test('login succeeds with the demo customer account and never returns the password hash', async () => {
  const { status, body } = await t.request('POST', '/api/auth/login', { body: DEMO_ACCOUNTS.customer });
  assert.equal(status, 200);
  assert.ok(body.token.length > 20);
  assert.equal(body.user.email, DEMO_ACCOUNTS.customer.email);
  assert.equal(body.user.role, 'customer');
  assert.equal(body.user.passwordHash, undefined);
  assert.equal(body.user.password_hash, undefined);
});

test('login is case-insensitive for the e-mail address', async () => {
  const { status } = await t.request('POST', '/api/auth/login', {
    body: { email: 'AYSE@VoltFlow.demo', password: DEMO_ACCOUNTS.customer.password },
  });
  assert.equal(status, 200);
});

test('login fails with a wrong password and gives the same message as an unknown e-mail', async () => {
  const wrong = await t.request('POST', '/api/auth/login', { body: { email: DEMO_ACCOUNTS.customer.email, password: 'WrongPass1!' } });
  const unknown = await t.request('POST', '/api/auth/login', { body: { email: 'nobody@voltflow.demo', password: 'WrongPass1!' } });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(wrong.body.error.code, 'INVALID_CREDENTIALS');
  assert.equal(wrong.body.error.message, unknown.body.error.message);
});

test('login validates its input and reports which fields are wrong', async () => {
  const { status, body } = await t.request('POST', '/api/auth/login', { body: { email: 'not-an-email', password: '' } });
  assert.equal(status, 400);
  assert.equal(body.error.code, 'VALIDATION_ERROR');
  assert.ok(body.error.details.email);
  assert.ok(body.error.details.password);
});

test('GET /api/auth/me returns the signed-in user', async () => {
  const token = await t.loginAdmin();
  const { status, body } = await t.request('GET', '/api/auth/me', { token });
  assert.equal(status, 200);
  assert.equal(body.user.role, 'admin');
});

test('register creates a customer account and returns a token', async () => {
  const { status, body } = await t.request('POST', '/api/auth/register', {
    body: { name: 'New Customer', email: 'new.customer@example.com', password: 'SecurePass1!' },
  });
  assert.equal(status, 201);
  assert.ok(body.token.length > 20);
  assert.equal(body.user.name, 'New Customer');
  assert.equal(body.user.email, 'new.customer@example.com');
  assert.equal(body.user.role, 'customer');
  assert.equal(body.user.passwordHash, undefined);
  assert.equal(body.user.password_hash, undefined);
  const { status: loginStatus } = await t.request('POST', '/api/auth/login', {
    body: { email: 'new.customer@example.com', password: 'SecurePass1!' },
  });
  assert.equal(loginStatus, 200);
});

test('register rejects an e-mail that is already used (409) regardless of letter case', async () => {
  const { status, body } = await t.request('POST', '/api/auth/register', {
    body: { name: 'Duplicate Customer', email: 'AYSE@VoltFlow.demo', password: 'SecurePass1!' },
  });
  assert.equal(status, 409);
  assert.equal(body.error.code, 'EMAIL_TAKEN');
  assert.ok(body.error.details.email);
});

test('register rejects a weak password and an invalid e-mail with field messages (400)', async () => {
  const { status, body } = await t.request('POST', '/api/auth/register', {
    body: { name: 'New Customer', email: 'invalid-email', password: 'weak' },
  });
  assert.equal(status, 400);
  assert.equal(body.error.code, 'VALIDATION_ERROR');
  assert.ok(body.error.details.email);
  assert.ok(body.error.details.password);
});

test('register never lets the client choose the role (always "customer")', async () => {
  const { status, body } = await t.request('POST', '/api/auth/register', {
    body: { name: 'Would Be Admin', email: 'would-be-admin@example.com', password: 'SecurePass1!', role: 'admin' },
  });
  assert.equal(status, 201);
  assert.equal(body.user.role, 'customer');
  assert.equal((await t.db.get('SELECT role FROM users WHERE email = ?', ['would-be-admin@example.com'])).role, 'customer');
});

test('registered password is stored as a bcrypt hash, not as plain text', async () => {
  const password = 'SecurePass1!';
  await t.request('POST', '/api/auth/register', {
    body: { name: 'Hashed Customer', email: 'hashed.customer@example.com', password },
  });
  const user = await t.db.get('SELECT password_hash FROM users WHERE email = ?', ['hashed.customer@example.com']);
  assert.notEqual(user.password_hash, password);
  assert.equal(await bcrypt.compare(password, user.password_hash), true);
});

test('register rejects a missing name and a password without a letter or number', async () => {
  const { status, body } = await t.request('POST', '/api/auth/register', {
    body: { name: ' ', email: 'valid@example.com', password: '12345678' },
  });
  assert.equal(status, 400);
  assert.ok(body.error.details.name);
  assert.ok(body.error.details.password);
});

test('register rejects names outside 2 to 80 characters and passwords without a digit', async () => {
  const tooShort = await t.request('POST', '/api/auth/register', {
    body: { name: 'A', email: 'short.name@example.com', password: 'SecurePass1!' },
  });
  assert.equal(tooShort.status, 400);
  assert.ok(tooShort.body.error.details.name);

  const tooLong = await t.request('POST', '/api/auth/register', {
    body: { name: 'N'.repeat(81), email: 'long.name@example.com', password: 'SecurePass1!' },
  });
  assert.equal(tooLong.status, 400);
  assert.ok(tooLong.body.error.details.name);

  const noDigit = await t.request('POST', '/api/auth/register', {
    body: { name: 'No Digit', email: 'no.digit@example.com', password: 'SecurePassword!' },
  });
  assert.equal(noDigit.status, 400);
  assert.ok(noDigit.body.error.details.password);
});

test('repeated failed logins are throttled (429) and recover after the lock window', async (context) => {
  context.mock.timers.enable({ apis: ['Date'], now: new Date(2030, 5, 15, 12, 0, 0) });
  const credentials = { email: DEMO_ACCOUNTS.customer.email, password: 'WrongPassword1!' };
  for (let attempt = 0; attempt < 4; attempt += 1) {
    assert.equal((await t.request('POST', '/api/auth/login', { body: credentials })).status, 401);
  }
  const limited = await t.request('POST', '/api/auth/login', { body: credentials });
  assert.equal(limited.status, 429);
  assert.equal(limited.body.error.code, 'LOGIN_RATE_LIMITED');

  context.mock.timers.tick(15 * 60 * 1000 + 1);
  const recovered = await t.request('POST', '/api/auth/login', {
    body: { email: DEMO_ACCOUNTS.customer.email, password: DEMO_ACCOUNTS.customer.password },
  });
  assert.equal(recovered.status, 200);
});
