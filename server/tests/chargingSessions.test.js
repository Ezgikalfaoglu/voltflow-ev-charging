// Charging session tests. OWNER: Berfin (dev/berfin-ozcelik).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_ACCOUNTS, startTestServer } from './helpers/testServer.js';
import { completeExpiredSessions } from '../services/charging/sessions.js';
import { addMinutes, nowLocalIso } from '../../shared/time.js';

let t;
before(async () => {
  t = await startTestServer();
});
after(() => t.close());

test('the demo customer has one active simulated session', async () => {
  const token = await t.loginCustomer();
  const { status, body } = await t.request('GET', '/api/sessions/active', { token });
  assert.equal(status, 200);
  assert.equal(body.session.status, 'charging');
  assert.equal(body.session.isSimulated, true);
  assert.ok(body.session.progressPct >= 0 && body.session.progressPct < 100);
});

test('a customer without a live session gets null', async () => {
  const token = await t.loginCustomer({ email: 'can@voltflow.demo', password: 'Customer123!' });
  const { body } = await t.request('GET', '/api/sessions/active', { token });
  assert.equal(body.session, null);
});

test('session history lists completed sessions with energy and cost', async () => {
  const token = await t.loginCustomer();
  const { body } = await t.request('GET', '/api/sessions', { token });
  const completed = body.sessions.filter((s) => s.status === 'completed');
  assert.ok(completed.length > 0);
  assert.ok(completed.every((s) => s.energyKwh > 0 && s.cost > 0 && s.progressPct === 100));
});

function useSessionClock(context) {
  context.mock.timers.enable({ apis: ['Date'], now: new Date(2030, 5, 15, 12, 0, 25, 250) });
}

function makeScheduledSession({
  startsIn = 0,
  endsIn = 30,
  customerEmail = DEMO_ACCOUNTS.customer.email,
  chargerLabel = 'A1',
} = {}) {
  const now = nowLocalIso();
  return t.db.write(async (tx) => {
    const customer = await tx.get('SELECT id FROM users WHERE email = ?', [customerEmail]);
    const charger = await tx.get('SELECT id FROM chargers WHERE station_id = ? AND label = ?', [1, chargerLabel]);
    const { lastInsertRowid: reservationId } = await tx.run(
      'INSERT INTO reservations (user_id, charger_id, start_time, end_time) VALUES (?, ?, ?, ?)',
      [customer.id, charger.id, addMinutes(now, startsIn), addMinutes(now, endsIn)]
    );
    const { lastInsertRowid: id } = await tx.run(
      'INSERT INTO charging_sessions (reservation_id) VALUES (?)',
      [reservationId]
    );
    return { id, chargerId: charger.id, reservationId };
  });
}

const start = (id, token) => t.request('POST', `/api/sessions/${id}/start`, { token });
const progress = (id, token) => t.request('GET', `/api/sessions/${id}/progress`, { token });
const stop = (id, token) => t.request('POST', `/api/sessions/${id}/stop`, { token });

const completionCount = async (reservationId) => (await t.db.get(
  "SELECT COUNT(*) AS count FROM notifications WHERE reservation_id = ? AND type = 'session_completed'",
  [reservationId]
)).count;

test('POST /api/sessions/:id/start moves a scheduled session to "charging" only inside its reservation window', async (context) => {
  useSessionClock(context);
  const token = await t.loginCustomer();
  const upcoming = await makeScheduledSession({ startsIn: 1 });
  const expired = await makeScheduledSession({ startsIn: -30, endsIn: 0 });

  assert.equal((await start(upcoming.id, token)).status, 409);
  assert.equal((await start(expired.id, token)).status, 409);
  assert.equal((await start(99999, token)).status, 404);
  assert.equal((await stop(upcoming.id, token)).status, 409);

  context.mock.timers.tick(34_750);
  const { status, body } = await start(upcoming.id, token);
  assert.equal(status, 200);
  assert.equal(body.session.status, 'charging');
  assert.equal(body.session.startedAt, nowLocalIso());
  assert.equal(body.session.pricePerKwh, 0.55);
  assert.equal(body.session.isSimulated, true);
  assert.equal((await start(upcoming.id, token)).status, 409);
});

test('GET /api/sessions/:id/progress returns progress, duration, energy, cost and estimated completion', async (context) => {
  useSessionClock(context);
  const token = await t.loginCustomer();
  const { id } = await makeScheduledSession();
  assert.equal((await start(id, token)).status, 200);

  const initial = await progress(id, token);
  assert.equal(initial.body.energyKwh, 0);
  assert.equal(initial.body.progressPct, 0);

  context.mock.timers.tick(12_000);
  const { status, body } = await progress(id, token);
  assert.equal(status, 200);
  assert.deepEqual(body, {
    status: 'charging',
    progressPct: 50,
    energyKwh: 18,
    cost: 9.9,
    durationMinutes: 12,
    estimatedCompletion: nowLocalIso(),
    isSimulated: true,
  });
  const stored = await t.db.get('SELECT energy_kwh, progress_pct FROM charging_sessions WHERE id = ?', [id]);
  assert.equal(stored.energy_kwh, 18);
  assert.equal(stored.progress_pct, 50);
});

test('progress grows with elapsed time and never exceeds 100 after a server restart', async (context) => {
  useSessionClock(context);
  const token = await t.loginCustomer();
  const { id } = await makeScheduledSession();
  assert.equal((await start(id, token)).status, 200);

  context.mock.timers.tick(6_000);
  assert.equal((await progress(id, token)).body.progressPct, 25);
  await t.restart();
  context.mock.timers.tick(6_000);
  assert.equal((await progress(id, token)).body.progressPct, 50);
  context.mock.timers.tick(60_000);

  const { body } = await progress(id, token);
  assert.equal(body.progressPct, 100);
  assert.equal(body.energyKwh, 36);
});

test('reaching the target marks the session "completed" and creates a session_completed notification', async (context) => {
  useSessionClock(context);
  const token = await t.loginCustomer();
  const { id, reservationId } = await makeScheduledSession();
  assert.equal((await start(id, token)).status, 200);

  context.mock.timers.tick(24_000);
  const results = await Promise.all([progress(id, token), progress(id, token)]);
  assert.ok(results.every(({ status, body }) => status === 200 && body.status === 'completed'));
  assert.equal(await completionCount(reservationId), 1);
  assert.equal((await t.db.get('SELECT status FROM reservations WHERE id = ?', [reservationId])).status, 'completed');

  await t.restart();
  assert.equal((await progress(id, token)).body.progressPct, 100);
  assert.equal(await completionCount(reservationId), 1);
});

test('POST /api/sessions/:id/stop ends the session early and stores partial energy and cost', async (context) => {
  useSessionClock(context);
  const token = await t.loginCustomer();
  const { id, reservationId } = await makeScheduledSession();
  assert.equal((await start(id, token)).status, 200);

  context.mock.timers.tick(12_000);
  const { status, body } = await stop(id, token);
  assert.equal(status, 200);
  assert.equal(body.session.status, 'completed');
  assert.equal(body.session.energyKwh, 18);
  assert.equal(body.session.cost, 9.9);
  assert.equal(body.session.progressPct, 50);
  assert.equal(body.session.endedAt, nowLocalIso());
  assert.equal(body.session.isSimulated, true);
  assert.equal((await stop(id, token)).status, 409);
  assert.equal(await completionCount(reservationId), 1);
  assert.equal((await t.db.get('SELECT status FROM reservations WHERE id = ?', [reservationId])).status, 'completed');
});

test('progress stops counting energy at the end of the reservation window', async (context) => {
  useSessionClock(context);
  const token = await t.loginCustomer();
  const { id } = await makeScheduledSession({ endsIn: 1 });
  context.mock.timers.tick(30_000);
  assert.equal((await start(id, token)).status, 200);

  context.mock.timers.tick(60_000);
  const { status, body } = await progress(id, token);
  assert.equal(status, 200);
  assert.equal(body.status, 'completed');
  assert.equal(body.energyKwh, 7.125);
  assert.equal(body.durationMinutes, 4.75);
});

test('price changes after the session started do not change its cost (price snapshot)', async (context) => {
  useSessionClock(context);
  const token = await t.loginCustomer();
  const { id, chargerId } = await makeScheduledSession();
  assert.equal((await start(id, token)).status, 200);
  context.after(() => t.db.write(async (tx) => await tx.run('UPDATE chargers SET price_per_kwh = ? WHERE id = ?', [0.55, chargerId])));

  await t.db.write(async (tx) => await tx.run('UPDATE chargers SET price_per_kwh = ? WHERE id = ?', [0.99, chargerId]));
  context.mock.timers.tick(12_000);
  const { status, body } = await progress(id, token);
  assert.equal(status, 200);
  assert.equal(body.cost, 9.9);
});

test('admin price changes during a running session do not change what the session is billed', async (context) => {
  useSessionClock(context);
  const token = await t.loginCustomer();
  const admin = await t.loginAdmin();
  const { id, chargerId } = await makeScheduledSession();
  const { station_id: stationId } = await t.db.get('SELECT station_id FROM chargers WHERE id = ?', [chargerId]);
  const pricesBefore = await t.db.all('SELECT id, price_per_kwh FROM chargers WHERE station_id = ?', [stationId]);
  context.after(() => t.db.write(async (tx) => {
    for (const row of pricesBefore) await tx.run('UPDATE chargers SET price_per_kwh = ? WHERE id = ?', [row.price_per_kwh, row.id]);
  }));

  const started = await start(id, token);
  assert.equal(started.status, 200);
  const snapshot = started.body.session.pricePerKwh;

  // Both price screens of the admin, while the car is charging.
  context.mock.timers.tick(4_000);
  const one = await t.request('PUT', `/api/admin/pricing/${chargerId}`, { token: admin, body: { pricePerKwh: 0.99 } });
  assert.equal(one.status, 200);
  context.mock.timers.tick(4_000);
  const all = await t.request('PUT', `/api/admin/pricing/station/${stationId}`, { token: admin, body: { pricePerKwh: 1.5 } });
  assert.equal(all.status, 200);
  context.mock.timers.tick(4_000);

  const live = await progress(id, token);
  assert.equal(live.body.status, 'charging');
  assert.equal(live.body.cost, Math.round(live.body.energyKwh * snapshot * 100) / 100);

  const stopped = await stop(id, token);
  assert.equal(stopped.status, 200);
  assert.equal(stopped.body.session.pricePerKwh, snapshot);
  assert.equal(stopped.body.session.cost, Math.round(stopped.body.session.energyKwh * snapshot * 100) / 100);
  const saved = await t.db.get('SELECT price_per_kwh, cost FROM charging_sessions WHERE id = ?', [id]);
  assert.equal(saved.price_per_kwh, snapshot);
  assert.equal(saved.cost, stopped.body.session.cost);

  // A session that starts after the change pays the new price.
  const next = await makeScheduledSession({ chargerLabel: 'A2' });
  const nextStarted = await start(next.id, token);
  assert.equal(nextStarted.status, 200);
  assert.equal(nextStarted.body.session.pricePerKwh, 1.5);
  await stop(next.id, token);
});

test('only the owner can start, stop or request progress for a charging session', async (context) => {
  useSessionClock(context);
  const owner = await t.loginCustomer();
  const otherCustomer = await t.loginCustomer({ email: 'can@voltflow.demo', password: DEMO_ACCOUNTS.customer.password });
  const admin = await t.loginAdmin();
  const { id } = await makeScheduledSession();

  assert.equal((await start(id, otherCustomer)).status, 403);
  assert.equal((await start(id, admin)).status, 403);
  assert.equal((await start(id, owner)).status, 200);

  assert.equal((await stop(id, otherCustomer)).status, 403);
  assert.equal((await stop(id, admin)).status, 403);
  assert.equal((await progress(id, otherCustomer)).status, 403);
  assert.equal((await progress(id, admin)).status, 403);
  assert.equal((await t.request('GET', `/api/sessions/${id}`, { token: admin })).status, 200);
});

test('reading an expired session finalizes its energy, reservation and notification once', async (context) => {
  useSessionClock(context);
  const token = await t.loginCustomer();
  const other = await t.loginCustomer({ email: 'can@voltflow.demo', password: DEMO_ACCOUNTS.customer.password });
  const { id, reservationId } = await makeScheduledSession({ endsIn: 1 });
  const reservationEnd = addMinutes(nowLocalIso(), 1);
  context.mock.timers.tick(30_000);
  assert.equal((await start(id, token)).status, 200);

  context.mock.timers.tick(60_000);
  assert.equal((await t.request('GET', `/api/sessions/${id}`, { token: other })).status, 403);
  assert.equal(await completionCount(reservationId), 0);
  const reads = await Promise.all([
    t.request('GET', `/api/sessions/${id}`, { token }),
    t.request('GET', `/api/sessions/${id}`, { token }),
  ]);
  for (const { status, body } of reads) {
    assert.equal(status, 200);
    assert.equal(body.session.status, 'completed');
    assert.equal(body.session.endedAt, reservationEnd);
    assert.equal(body.session.energyKwh, 7.125);
    assert.equal(body.session.cost, 3.92);
  }
  assert.equal((await t.db.get('SELECT status FROM reservations WHERE id = ?', [reservationId])).status, 'completed');
  assert.equal(await completionCount(reservationId), 1);
});

test('session history closes expired charging sessions only for the signed-in customer', async (context) => {
  useSessionClock(context);
  const otherAccount = { email: 'can@voltflow.demo', password: DEMO_ACCOUNTS.customer.password };
  const owner = await t.loginCustomer();
  const other = await t.loginCustomer(otherAccount);
  const expired = await makeScheduledSession({ endsIn: 1 });
  const missed = await makeScheduledSession({ endsIn: 1, chargerLabel: 'B1' });
  const otherExpired = await makeScheduledSession({ endsIn: 1, chargerLabel: 'A2', customerEmail: otherAccount.email });
  assert.equal((await start(expired.id, owner)).status, 200);
  assert.equal((await start(otherExpired.id, other)).status, 200);

  context.mock.timers.tick(34_750);
  const { status, body } = await t.request('GET', '/api/sessions', { token: owner });
  assert.equal(status, 200);
  assert.equal(body.sessions.find((session) => session.id === expired.id).status, 'completed');
  assert.equal(body.sessions.find((session) => session.id === missed.id).status, 'scheduled');
  assert.equal((await t.db.get('SELECT status FROM charging_sessions WHERE id = ?', [otherExpired.id])).status, 'charging');
  assert.equal(await completionCount(expired.reservationId), 1);
  assert.equal(await completionCount(missed.reservationId), 0);
  assert.equal(await completionCount(otherExpired.reservationId), 0);

  const active = await t.request('GET', '/api/sessions/active', { token: other });
  assert.equal(active.status, 200);
  assert.equal(active.body.session, null);
  assert.equal(await completionCount(otherExpired.reservationId), 1);
});

test('the expiry sweep works across customers on a reopened database before any API read', async (context) => {
  useSessionClock(context);
  const otherAccount = { email: 'can@voltflow.demo', password: DEMO_ACCOUNTS.customer.password };
  const owner = await t.loginCustomer();
  const other = await t.loginCustomer(otherAccount);
  const first = await makeScheduledSession({ endsIn: 1 });
  const second = await makeScheduledSession({ endsIn: 1, chargerLabel: 'A2', customerEmail: otherAccount.email });
  const ongoing = await makeScheduledSession({ chargerLabel: 'B1' });
  assert.equal((await start(first.id, owner)).status, 200);
  assert.equal((await start(second.id, other)).status, 200);
  assert.equal((await start(ongoing.id, owner)).status, 200);

  context.mock.timers.tick(60_000);
  await t.restart();
  await completeExpiredSessions(t.db);
  await completeExpiredSessions(t.db);

  for (const { id, reservationId } of [first, second]) {
    assert.equal((await t.db.get('SELECT status FROM charging_sessions WHERE id = ?', [id])).status, 'completed');
    assert.equal((await t.db.get('SELECT status FROM reservations WHERE id = ?', [reservationId])).status, 'completed');
    assert.equal(await completionCount(reservationId), 1);
  }
  assert.equal((await t.db.get('SELECT status FROM charging_sessions WHERE id = ?', [ongoing.id])).status, 'charging');
  assert.equal(await completionCount(ongoing.reservationId), 0);
});
