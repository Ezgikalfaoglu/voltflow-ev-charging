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
  await t.db.write((tx) => tx.run("UPDATE stations SET status = 'inactive' WHERE id = 2"));
  const { status, body } = await t.request('GET', '/api/admin/stations', { token: admin });
  assert.equal(status, 200);
  const inactive = body.stations.find((s) => s.id === 2);
  assert.equal(inactive.status, 'inactive');
  assert.equal(inactive.chargerCount, 3);
});

// ---- Eda: implement these on dev/turkan-eda-ulucay ---------------------------------------------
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
test.todo('POST /api/admin/stations validates name, address, city, coordinates and opening hours (400 with details)');
test.todo('POST /api/admin/stations rejects a duplicate station name (409)');
test.todo('PUT /api/admin/stations/:id updates the fields and can set the station inactive');
test.todo('DELETE /api/admin/stations/:id removes a station without history together with its chargers');
test.todo('DELETE /api/admin/stations/:id answers 409 for a station with reservation history and suggests "inactive"');
