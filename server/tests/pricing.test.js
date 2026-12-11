// Admin pricing API and database behavior tests. OWNER: Melike (dev/melike-sahin).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers/testServer.js';

let t;
let admin;
before(async () => {
  t = await startTestServer();
  admin = await t.loginAdmin();
});
after(() => t.close());

test('pricing list shows every charger with its price', async () => {
  const { status, body } = await t.request('GET', '/api/admin/pricing', { token: admin });
  assert.equal(status, 200);
  assert.ok(body.chargers.length >= 20);
  assert.ok(body.chargers.every((c) => typeof c.pricePerKwh === 'number' && c.stationName));
});

test('PUT /api/admin/pricing/:chargerId persists the new price and returns the updated charger', async () => {
  const charger = await t.db.get('SELECT id FROM chargers ORDER BY id LIMIT 1');
  const { status, body } = await t.request('PUT', `/api/admin/pricing/${charger.id}`, {
    token: admin,
    body: { pricePerKwh: 1.23 },
  });
  assert.equal(status, 200);
  assert.equal(body.charger.id, charger.id);
  assert.equal(body.charger.pricePerKwh, 1.23);
  assert.equal((await t.db.get('SELECT price_per_kwh FROM chargers WHERE id = ?', [charger.id])).price_per_kwh, 1.23);
});

test('charger price updates reject missing, non-numeric, non-finite and out-of-range prices', async () => {
  const charger = await t.db.get('SELECT id, price_per_kwh FROM chargers ORDER BY id LIMIT 1');
  for (const pricePerKwh of [0, -0.01, 5.01, '1.25', null, 1.234]) {
    const { status, body } = await t.request('PUT', `/api/admin/pricing/${charger.id}`, {
      token: admin,
      body: { pricePerKwh },
    });
    assert.equal(status, 400, `expected ${JSON.stringify(pricePerKwh)} to be rejected`);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  }
  assert.equal((await t.request('PUT', `/api/admin/pricing/${charger.id}`, { token: admin, body: {} })).status, 400);
  assert.equal((await t.db.get('SELECT price_per_kwh FROM chargers WHERE id = ?', [charger.id])).price_per_kwh, charger.price_per_kwh);
});

test('station price update changes every charger atomically and reports the updated count', async () => {
  const station = await t.db.get('SELECT id FROM stations WHERE id = ?', [1]);
  const before = (await t.db.get('SELECT COUNT(*) AS count FROM chargers WHERE station_id = ?', [station.id])).count;
  assert.ok(before > 0);
  const { status, body } = await t.request('PUT', `/api/admin/pricing/station/${station.id}`, {
    token: admin,
    body: { pricePerKwh: 2.45 },
  });
  assert.equal(status, 200);
  assert.equal(body.stationId, station.id);
  assert.equal(body.pricePerKwh, 2.45);
  assert.equal(body.updatedCount, before);
  assert.deepEqual(
    await t.db.all('SELECT DISTINCT price_per_kwh FROM chargers WHERE station_id = ?', [station.id]),
    [{ price_per_kwh: 2.45 }]
  );
});

test('station price updates reject every invalid price without changing charger rows', async () => {
  const stationId = 1;
  const before = await t.db.all('SELECT id, price_per_kwh FROM chargers WHERE station_id = ? ORDER BY id', [stationId]);
  for (const pricePerKwh of [0, -1, 5.01, '2.50', null, 2.555]) {
    assert.equal((await t.request('PUT', `/api/admin/pricing/station/${stationId}`, {
      token: admin,
      body: { pricePerKwh },
    })).status, 400);
  }
  assert.deepEqual(await t.db.all('SELECT id, price_per_kwh FROM chargers WHERE station_id = ? ORDER BY id', [stationId]), before);
});

test('pricing updates require an administrator and existing charger or station', async () => {
  const customer = await t.loginCustomer();
  const charger = await t.db.get('SELECT id FROM chargers ORDER BY id LIMIT 1');
  assert.equal((await t.request('PUT', `/api/admin/pricing/${charger.id}`, { body: { pricePerKwh: 1.5 } })).status, 401);
  assert.equal((await t.request('PUT', `/api/admin/pricing/${charger.id}`, { token: customer, body: { pricePerKwh: 1.5 } })).status, 403);
  assert.equal((await t.request('PUT', '/api/admin/pricing/999999', { token: admin, body: { pricePerKwh: 1.5 } })).status, 404);
  assert.equal((await t.request('PUT', '/api/admin/pricing/station/999999', { token: admin, body: { pricePerKwh: 1.5 } })).status, 404);
  assert.equal((await t.request('PUT', '/api/admin/pricing/not-an-id', { token: admin, body: { pricePerKwh: 1.5 } })).status, 400);
});

test('changing a charger price preserves prices and costs already snapshotted by charging sessions', async () => {
  const snapshot = await t.db.get(
    `SELECT cs.id, cs.price_per_kwh, cs.cost, c.id AS charger_id
       FROM charging_sessions cs JOIN reservations r ON r.id = cs.reservation_id
       JOIN chargers c ON c.id = r.charger_id
      WHERE cs.started_at IS NOT NULL ORDER BY cs.id LIMIT 1`
  );
  assert.ok(snapshot, 'seed data should include a started charging session');
  const { status } = await t.request('PUT', `/api/admin/pricing/${snapshot.charger_id}`, {
    token: admin,
    body: { pricePerKwh: 4.99 },
  });
  assert.equal(status, 200);
  const after = await t.db.get('SELECT price_per_kwh, cost FROM charging_sessions WHERE id = ?', [snapshot.id]);
  assert.equal(after.price_per_kwh, snapshot.price_per_kwh);
  assert.equal(after.cost, snapshot.cost);
});
