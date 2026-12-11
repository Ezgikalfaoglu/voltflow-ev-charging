// Profile tests. OWNER: Melike (dev/melike-sahin).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { startTestServer } from './helpers/testServer.js';

let t;
before(async () => {
  t = await startTestServer();
});
after(() => t.close());

test('GET /api/users/profile returns the signed-in user', async () => {
  const token = await t.loginCustomer();
  const { status, body } = await t.request('GET', '/api/users/profile', { token });
  assert.equal(status, 200);
  assert.equal(body.user.name, 'Ayşe Demir');
  assert.equal(body.user.vehicleConnector, 'CCS2');
});

test('PUT /api/users/profile updates the signed-in user profile and returns public fields only', async () => {
  const token = await t.loginCustomer();
  const before = (await t.request('GET', '/api/users/profile', { token })).body.user;
  const { status, body } = await t.request('PUT', '/api/users/profile', {
    token,
    body: {
      name: 'Ayse Updated',
      phone: '+90 555 123 4567',
      vehicleModel: 'VoltFlow EV',
      vehicleConnector: 'Type2',
      batteryKwh: 72.5,
    },
  });
  assert.equal(status, 200);
  assert.equal(body.user.id, before.id);
  assert.equal(body.user.name, 'Ayse Updated');
  assert.equal(body.user.phone, '+90 555 123 4567');
  assert.equal(body.user.vehicleModel, 'VoltFlow EV');
  assert.equal(body.user.vehicleConnector, 'Type2');
  assert.equal(body.user.batteryKwh, 72.5);
  assert.equal(body.user.email, before.email);
  assert.equal(body.user.role, before.role);
  assert.equal(body.user.passwordHash, undefined);
  assert.equal(body.user.password_hash, undefined);

  await t.restart();
  const reloaded = await t.request('GET', '/api/users/profile', { token });
  assert.equal(reloaded.body.user.name, 'Ayse Updated');
  assert.equal(reloaded.body.user.batteryKwh, 72.5);
});

test('PUT /api/users/profile supports partial changes and clears optional vehicle and phone fields', async () => {
  const token = await t.loginCustomer();
  const { status, body } = await t.request('PUT', '/api/users/profile', {
    token,
    body: { phone: '', vehicleModel: null, vehicleConnector: '', batteryKwh: 60 },
  });
  assert.equal(status, 200);
  assert.equal(body.user.phone, null);
  assert.equal(body.user.vehicleModel, null);
  assert.equal(body.user.vehicleConnector, null);
  assert.equal(body.user.batteryKwh, 60);
});

test('PUT /api/users/profile validates name, phone, vehicle, connector and battery fields', async () => {
  const token = await t.loginCustomer();
  const { status, body } = await t.request('PUT', '/api/users/profile', {
    token,
    body: { name: 'A', phone: 42, vehicleModel: 'x'.repeat(101), vehicleConnector: 'Supercharger', batteryKwh: 201 },
  });
  assert.equal(status, 400);
  assert.equal(body.error.code, 'VALIDATION_ERROR');
  for (const field of ['name', 'phone', 'vehicleModel', 'vehicleConnector', 'batteryKwh']) {
    assert.ok(body.error.details[field], `expected a validation message for ${field}`);
  }
});

test('PUT /api/users/profile rejects empty updates and attempts to change e-mail, role or another user', async () => {
  const token = await t.loginCustomer();
  const before = (await t.request('GET', '/api/users/profile', { token })).body.user;
  const other = await t.db.get('SELECT id, name, email, role FROM users WHERE email = ?', ['can@voltflow.demo']);

  const empty = await t.request('PUT', '/api/users/profile', { token, body: {} });
  assert.equal(empty.status, 400);
  assert.ok(empty.body.error.details.profile);

  const forbiddenFields = await t.request('PUT', '/api/users/profile', {
    token,
    body: { name: 'Impersonated', email: 'can@voltflow.demo', role: 'admin', userId: other.id },
  });
  assert.equal(forbiddenFields.status, 400);
  assert.ok(forbiddenFields.body.error.details.email);
  assert.ok(forbiddenFields.body.error.details.role);
  assert.ok(forbiddenFields.body.error.details.userId);
  assert.equal((await t.db.get('SELECT name FROM users WHERE id = ?', [other.id])).name, other.name);
  const after = (await t.request('GET', '/api/users/profile', { token })).body.user;
  assert.equal(after.id, before.id);
  assert.equal(after.email, before.email);
  assert.equal(after.role, before.role);
  assert.equal(after.name, before.name);
});

test('profile, password and account deletion endpoints require authentication', async () => {
  for (const [method, url, options] of [
    ['GET', '/api/users/profile'],
    ['PUT', '/api/users/profile', { body: { name: 'Unauthorized Update' } }],
    ['PUT', '/api/users/password', { body: { currentPassword: 'x', newPassword: 'NewPassword1' } }],
    ['DELETE', '/api/users/profile', { body: { password: 'Customer123!' } }],
  ]) {
    const { status, body } = await t.request(method, url, options);
    assert.equal(status, 401, `${method} ${url} should require authentication`);
    assert.equal(body.error.code, 'UNAUTHENTICATED');
  }
});

test('a token for a nonexistent user cannot read or modify a profile', async () => {
  const token = jwt.sign({ sub: '999999', role: 'customer' }, 'test-secret');
  for (const [method, url, options] of [
    ['GET', '/api/users/profile'],
    ['PUT', '/api/users/profile', { body: { name: 'Missing User' } }],
    ['PUT', '/api/users/password', { body: { currentPassword: 'x', newPassword: 'NewPassword1' } }],
    ['DELETE', '/api/users/profile', { body: { password: 'x' } }],
  ]) {
    const { status } = await t.request(method, url, { ...options, token });
    assert.equal(status, 401, `${method} ${url} should reject a token whose user no longer exists`);
  }
});

test('PUT /api/users/password changes the password only after checking the current one', async () => {
  const email = 'mert@voltflow.demo';
  const currentPassword = 'Customer123!';
  const newPassword = 'UpdatedPassword8!';
  const token = await t.login(email, currentPassword);
  const { status, body } = await t.request('PUT', '/api/users/password', {
    token,
    body: { currentPassword, newPassword },
  });
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  await t.restart();
  await t.login(email, newPassword);
  const oldPassword = await t.request('POST', '/api/auth/login', { body: { email, password: currentPassword } });
  assert.equal(oldPassword.status, 401);
});

test('PUT /api/users/password rejects a wrong current password, weak password and unchanged password', async () => {
  const token = await t.loginCustomer();
  const wrongCurrent = await t.request('PUT', '/api/users/password', {
    token,
    body: { currentPassword: 'wrong', newPassword: 'UpdatedPassword8!' },
  });
  assert.equal(wrongCurrent.status, 400);
  assert.ok(wrongCurrent.body.error.details.currentPassword);

  const weak = await t.request('PUT', '/api/users/password', {
    token,
    body: { currentPassword: 'Customer123!', newPassword: 'short' },
  });
  assert.equal(weak.status, 400);
  assert.ok(weak.body.error.details.newPassword);

  const unchanged = await t.request('PUT', '/api/users/password', {
    token,
    body: { currentPassword: 'Customer123!', newPassword: 'Customer123!' },
  });
  assert.equal(unchanged.status, 400);
  assert.ok(unchanged.body.error.details.newPassword);

  const missing = await t.request('PUT', '/api/users/password', { token, body: {} });
  assert.equal(missing.status, 400);
  assert.ok(missing.body.error.details.currentPassword);
  assert.ok(missing.body.error.details.newPassword);
});

test('DELETE /api/users/profile requires the correct password and cascades account data', async () => {
  const token = await t.loginCustomer();
  const user = await t.db.get('SELECT id FROM users WHERE email = ?', ['ayse@voltflow.demo']);
  const relatedBefore = {
    reservations: (await t.db.get('SELECT COUNT(*) AS count FROM reservations WHERE user_id = ?', [user.id])).count,
    notifications: (await t.db.get('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ?', [user.id])).count,
    sessions: (await t.db.get('SELECT COUNT(*) AS count FROM charging_sessions s JOIN reservations r ON r.id = s.reservation_id WHERE r.user_id = ?', [user.id])).count,
  };
  const wrongPassword = await t.request('DELETE', '/api/users/profile', { token, body: { password: 'wrong' } });
  assert.equal(wrongPassword.status, 400);
  assert.ok(wrongPassword.body.error.details.password);
  assert.ok(await t.db.get('SELECT id FROM users WHERE id = ?', [user.id]));

  const { status, body } = await t.request('DELETE', '/api/users/profile', { token, body: { password: 'Customer123!' } });
  assert.equal(status, 204);
  assert.equal(body, null);
  assert.equal(await t.db.get('SELECT id FROM users WHERE id = ?', [user.id]), undefined);
  assert.equal((await t.db.get('SELECT COUNT(*) AS count FROM reservations WHERE user_id = ?', [user.id])).count, 0);
  assert.equal((await t.db.get('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ?', [user.id])).count, 0);
  assert.equal((await t.db.get('SELECT COUNT(*) AS count FROM charging_sessions s JOIN reservations r ON r.id = s.reservation_id WHERE r.user_id = ?', [user.id])).count, 0);
  assert.ok(relatedBefore.reservations > 0);
  assert.ok(relatedBefore.notifications > 0);
  assert.ok(relatedBefore.sessions > 0);

  const login = await t.request('POST', '/api/auth/login', { body: { email: 'ayse@voltflow.demo', password: 'Customer123!' } });
  assert.equal(login.status, 401);
});

test('DELETE /api/users/profile rejects administrator accounts and missing passwords', async () => {
  const adminToken = await t.loginAdmin();
  const forbidden = await t.request('DELETE', '/api/users/profile', { token: adminToken, body: { password: 'Admin123!' } });
  assert.equal(forbidden.status, 403);
  const admin = await t.db.get('SELECT id FROM users WHERE email = ?', ['admin@voltflow.demo']);
  assert.ok(await t.db.get('SELECT id FROM users WHERE id = ?', [admin.id]));

  const customerToken = await t.loginCustomer({ email: 'can@voltflow.demo', password: 'Customer123!' });
  const missingPassword = await t.request('DELETE', '/api/users/profile', { token: customerToken, body: {} });
  assert.equal(missingPassword.status, 400);
  assert.ok(missingPassword.body.error.details.password);
});
