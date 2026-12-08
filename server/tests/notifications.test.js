// Notification tests. OWNER: Melike (dev/melike-sahin).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers/testServer.js';

let t;
before(async () => {
  t = await startTestServer();
});
after(() => t.close());

test('a user only sees their own notifications, newest first', async () => {
  const token = await t.loginCustomer();
  const { status, body } = await t.request('GET', '/api/notifications', { token });
  assert.equal(status, 200);
  assert.ok(body.notifications.length >= 4);
  const ids = body.notifications.map((n) => n.userId);
  assert.ok(ids.every((id) => id === ids[0]), 'all notifications belong to one user');
  const times = body.notifications.map((n) => n.createdAt);
  assert.deepEqual(times, [...times].sort().reverse());
});

test('unread filter and unread count agree', async () => {
  const token = await t.loginCustomer();
  const unread = await t.request('GET', '/api/notifications?unread=1', { token });
  const count = await t.request('GET', '/api/notifications/unread-count', { token });
  assert.equal(unread.body.notifications.length, count.body.count);
  assert.ok(unread.body.notifications.every((n) => n.isRead === false));
});

test('PATCH /api/notifications/:id/read marks one notification as read and lowers the unread count', async () => {
  const token = await t.loginCustomer();
  const beforeList = await t.request('GET', '/api/notifications?unread=1', { token });
  const unread = beforeList.body.notifications[0];
  assert.ok(unread);
  const beforeCount = (await t.request('GET', '/api/notifications/unread-count', { token })).body.count;

  const { status, body } = await t.request('PATCH', `/api/notifications/${unread.id}/read`, { token, body: {} });
  assert.equal(status, 200);
  assert.equal(body.notification.id, unread.id);
  assert.equal(body.notification.isRead, true);
  assert.equal((await t.request('GET', '/api/notifications/unread-count', { token })).body.count, beforeCount - 1);

  await t.restart();
  const afterReload = await t.request('GET', '/api/notifications', { token });
  assert.equal(afterReload.body.notifications.find((notification) => notification.id === unread.id).isRead, true);
});

test('PATCH /api/notifications/read-all marks everything as read and returns the affected count', async () => {
  const token = await t.loginCustomer();
  const before = (await t.request('GET', '/api/notifications/unread-count', { token })).body.count;
  const { status, body } = await t.request('PATCH', '/api/notifications/read-all', { token, body: {} });
  assert.equal(status, 200);
  assert.equal(body.updated, before);
  assert.equal((await t.request('GET', '/api/notifications/unread-count', { token })).body.count, 0);
  const all = await t.request('GET', '/api/notifications', { token });
  assert.ok(all.body.notifications.every((notification) => notification.isRead));
});

test('a user cannot read or delete another user\'s notification (404)', async () => {
  const ownerToken = await t.loginCustomer();
  const otherToken = await t.loginCustomer({ email: 'can@voltflow.demo', password: 'Customer123!' });
  const owned = (await t.request('GET', '/api/notifications', { token: ownerToken })).body.notifications[0];

  const read = await t.request('PATCH', `/api/notifications/${owned.id}/read`, { token: otherToken, body: {} });
  assert.equal(read.status, 404);
  assert.equal(read.body.error.code, 'NOT_FOUND');
  const removed = await t.request('DELETE', `/api/notifications/${owned.id}`, { token: otherToken });
  assert.equal(removed.status, 404);
  assert.ok(t.db.get('SELECT id FROM notifications WHERE id = ?', [owned.id]));
});

test('DELETE /api/notifications/:id removes an owned notification and updates the unread count', async () => {
  const token = await t.loginCustomer();
  const customerId = t.db.get('SELECT id FROM users WHERE email = ?', ['ayse@voltflow.demo']).id;
  const { lastInsertRowid: notificationId } = await t.db.write((tx) =>
    tx.run('INSERT INTO notifications (user_id, type, title, message) VALUES (?, ?, ?, ?)', [customerId, 'system', 'Delete test', 'Temporary unread notification'])
  );
  const before = (await t.request('GET', '/api/notifications/unread-count', { token })).body.count;
  const { status, body } = await t.request('DELETE', `/api/notifications/${notificationId}`, { token });
  assert.equal(status, 204);
  assert.equal(body, null);
  assert.equal((await t.request('GET', '/api/notifications/unread-count', { token })).body.count, before - 1);
  const list = await t.request('GET', '/api/notifications', { token });
  assert.ok(list.body.notifications.every((notification) => notification.id !== notificationId));
});

test('notification list and write endpoints require authentication', async () => {
  for (const [method, url, options] of [
    ['GET', '/api/notifications'],
    ['GET', '/api/notifications/unread-count'],
    ['PATCH', '/api/notifications/read-all', { body: {} }],
    ['PATCH', '/api/notifications/1/read', { body: {} }],
    ['DELETE', '/api/notifications/1'],
  ]) {
    const { status, body } = await t.request(method, url, options);
    assert.equal(status, 401, `${method} ${url} should require authentication`);
    assert.equal(body.error.code, 'UNAUTHENTICATED');
  }
});

test('notification mutations return 404 for a missing id and 400 for malformed ids', async () => {
  const token = await t.loginCustomer();
  for (const [method, url, options, expectedStatus] of [
    ['PATCH', '/api/notifications/999999/read', { token, body: {} }, 404],
    ['DELETE', '/api/notifications/999999', { token }, 404],
    ['PATCH', '/api/notifications/not-an-id/read', { token, body: {} }, 400],
    ['DELETE', '/api/notifications/0', { token }, 400],
  ]) {
    const { status, body } = await t.request(method, url, options);
    assert.equal(status, expectedStatus, `${method} ${url}`);
    assert.ok(body.error.code);
  }
});

// The reminder scheduler is explicitly outside M3; leave its specification visible for later work.
test.todo('reminder job creates one reservation_reminder notification per upcoming reservation (no duplicates)');
