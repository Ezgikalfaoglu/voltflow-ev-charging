// Admin station tests. OWNER: Eda (dev/turkan-eda-ulucay).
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

test('admin station list includes inactive stations and charger counts', async () => {
  await t.db.write(async (tx) => await tx.run("UPDATE stations SET status = 'inactive' WHERE id = 2"));
  const { status, body } = await t.request('GET', '/api/admin/stations', { token: admin });
  assert.equal(status, 200);
  const inactive = body.stations.find((s) => s.id === 2);
  assert.equal(inactive.status, 'inactive');
  assert.equal(inactive.chargerCount, 3);
});

// ---- Eda: E1 Manage stations ---------------------------------------------------------------
test('POST /api/admin/stations creates a station (201) and the new station appears in the directory', async () => {
  const body = {
    name: 'Test Station Izmir',
    address: 'Alsancak Cd. 1',
    city: 'Izmir',
    latitude: 38.43,
    longitude: 27.14,
    description: 'Test',
    amenities: ['Cafe', 'Wi-Fi'],
    openingTime: '07:00',
    closingTime: '23:00',
    status: 'active',
  };
  const created = await t.request('POST', '/api/admin/stations', { token: admin, body });
  assert.equal(created.status, 201);
  assert.equal(created.body.station.name, 'Test Station Izmir');

  const list = await t.request('GET', '/api/stations');
  assert.ok(list.body.stations.some((s) => s.id === created.body.station.id));
});

test('POST /api/admin/stations validates name, address, city, coordinates and opening hours (400 with details)', async () => {
  const body = {
    name: 'A',
    address: '',
    city: '',
    latitude: 200,
    longitude: 27,
    openingTime: '23:00',
    closingTime: '07:00',
    status: 'active',
  };
  const { status, body: res } = await t.request('POST', '/api/admin/stations', { token: admin, body });
  assert.equal(status, 400);
  assert.equal(res.error.code, 'VALIDATION_ERROR');
  for (const field of ['name', 'address', 'city', 'latitude', 'closingTime']) {
    assert.ok(res.error.details[field], `expected an error for ${field}`);
  }
});

test('POST /api/admin/stations rejects a duplicate station name (409)', async () => {
  const body = {
    name: 'Duplicate Test Station',
    address: 'Test Sk. 5',
    city: 'Ankara',
    openingTime: '06:00',
    closingTime: '22:00',
    status: 'active',
  };
  const first = await t.request('POST', '/api/admin/stations', { token: admin, body });
  assert.equal(first.status, 201);
  const second = await t.request('POST', '/api/admin/stations', { token: admin, body });
  assert.equal(second.status, 409);
  assert.equal(second.body.error.code, 'CONFLICT');
});

test('PUT /api/admin/stations/:id updates the fields and can set the station inactive', async () => {
  const body = {
    name: 'Update Test Station',
    address: 'Eski Sk. 1',
    city: 'Bursa',
    openingTime: '06:00',
    closingTime: '22:00',
    status: 'active',
  };
  const created = await t.request('POST', '/api/admin/stations', { token: admin, body });
  const id = created.body.station.id;

  const changes = { ...body, address: 'Yeni Sk. 2', closingTime: '23:30', status: 'inactive' };
  const updated = await t.request('PUT', `/api/admin/stations/${id}`, { token: admin, body: changes });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.station.address, 'Yeni Sk. 2');
  assert.equal(updated.body.station.closingTime, '23:30');
  assert.equal(updated.body.station.status, 'inactive');

  const directory = await t.request('GET', '/api/stations');
  assert.ok(!directory.body.stations.some((s) => s.id === id), 'inactive station must not be listed for customers');

  const missing = await t.request('PUT', '/api/admin/stations/99999', { token: admin, body: changes });
  assert.equal(missing.status, 404);
});

test('DELETE /api/admin/stations/:id removes a station without history together with its chargers', async () => {
  const body = {
    name: 'Delete Test Station',
    address: 'Sil Sk. 3',
    city: 'Eskisehir',
    openingTime: '06:00',
    closingTime: '22:00',
    status: 'active',
  };
  const created = await t.request('POST', '/api/admin/stations', { token: admin, body });
  const id = created.body.station.id;
  await t.db.write(async (tx) =>
    await tx.run(
      "INSERT INTO chargers (station_id, label, connector_type, power_kw, price_per_kwh) VALUES (?, 'Z1', 'CCS2', 50, 0.4)",
      [id]
    )
  );

  const deleted = await t.request('DELETE', `/api/admin/stations/${id}`, { token: admin });
  assert.equal(deleted.status, 204);
  assert.equal((await t.db.get('SELECT COUNT(*) AS n FROM stations WHERE id = ?', [id])).n, 0);
  assert.equal((await t.db.get('SELECT COUNT(*) AS n FROM chargers WHERE station_id = ?', [id])).n, 0);
});

test('DELETE /api/admin/stations/:id answers 409 for a station with reservation history and suggests "inactive"', async () => {
  const row = await t.db.get(
    'SELECT c.station_id AS stationId FROM reservations r JOIN chargers c ON c.id = r.charger_id LIMIT 1'
  );
  const { status, body } = await t.request('DELETE', `/api/admin/stations/${row.stationId}`, { token: admin });
  assert.equal(status, 409);
  assert.equal(body.error.code, 'HAS_RESERVATIONS');
  assert.match(body.error.message, /inactive/);
  assert.equal((await t.db.get('SELECT COUNT(*) AS n FROM stations WHERE id = ?', [row.stationId])).n, 1);
});