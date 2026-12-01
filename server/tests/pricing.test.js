// Admin pricing tests. OWNER: Melike (dev/melike-sahin).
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

// ---- Melike: implement these on dev/melike-sahin ---------------------------------------------
test.todo('PUT /api/admin/pricing/:chargerId changes the price and rejects negative or non-numeric values');
test.todo('PUT /api/admin/pricing/station/:stationId updates all chargers of a station in one transaction');
test.todo('a price change does not alter the cost of sessions that already started');
