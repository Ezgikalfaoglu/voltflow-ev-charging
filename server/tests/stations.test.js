// Station directory tests. OWNER: Melike (dev/melike-sahin).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers/testServer.js';
import { todayLocal } from '../../shared/time.js';

let t;
before(async () => {
  t = await startTestServer();
});
after(() => t.close());

test('station listing returns active stations with charger summaries', async () => {
  const { status, body } = await t.request('GET', '/api/stations');
  assert.equal(status, 200);
  assert.ok(body.stations.length >= 6);
  const hub = body.stations.find((s) => s.name === 'VoltFlow Kızılay Hub');
  assert.equal(hub.chargerCount, 4);
  assert.deepEqual(hub.connectorTypes, ['CCS2', 'CHAdeMO', 'Type2']);
  assert.equal(hub.maxPowerKw, 150);
  assert.ok(Array.isArray(hub.amenities));
});

test('inactive stations are hidden from customers', async () => {
  await t.db.write(async (tx) => await tx.run("UPDATE stations SET status = 'inactive' WHERE name = 'VoltFlow Pilot Point'"));
  const list = await t.request('GET', '/api/stations');
  assert.ok(!list.body.stations.some((s) => s.name === 'VoltFlow Pilot Point'));
  const id = (await t.db.get("SELECT id FROM stations WHERE name = 'VoltFlow Pilot Point'")).id;
  assert.equal((await t.request('GET', `/api/stations/${id}`)).status, 404);
});

test('station details include the chargers', async () => {
  const { status, body } = await t.request('GET', '/api/stations/1');
  assert.equal(status, 200);
  assert.equal(body.station.chargers.length, 4);
  assert.deepEqual(Object.keys(body.station.chargers[0]).sort(), ['availableNow', 'connectorType', 'createdAt', 'id', 'label', 'powerKw', 'pricePerKwh', 'stationId', 'status']);
  assert.ok(body.station.chargers.every((charger) => typeof charger.availableNow === 'boolean'));
});

test('station details return an empty charger list for an active station without devices', async () => {
  const stationId = await t.db.write(async (tx) => (await tx.run(
    `INSERT INTO stations (name, address, city, opening_time, closing_time, status)
     VALUES ('M7 Empty Charger Station', 'Test Road 1', 'Test City', '06:00', '22:00', 'active')`
  )).lastInsertRowid);
  const { status, body } = await t.request('GET', `/api/stations/${stationId}`);
  assert.equal(status, 200);
  assert.deepEqual(body.station.chargers, []);
});

test('unknown and malformed ids give 404 and 400', async () => {
  assert.equal((await t.request('GET', '/api/stations/99999')).status, 404);
  const bad = await t.request('GET', '/api/stations/abc');
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, 'VALIDATION_ERROR');
});

test('q searches station names case and accent insensitively', async () => {
  const { status, body } = await t.request('GET', '/api/stations?q=kizilay');
  assert.equal(status, 200);
  assert.deepEqual(body.stations.map((station) => station.name), ['VoltFlow Kızılay Hub']);
});

test('q searches station addresses case and accent insensitively', async () => {
  const { status, body } = await t.request('GET', '/api/stations?q=Ataturk%20Bulvari');
  assert.equal(status, 200);
  assert.deepEqual(body.stations.map((station) => station.name), ['VoltFlow Kızılay Hub']);
});

test('city filter returns only matching active stations', async () => {
  const { status, body } = await t.request('GET', '/api/stations?city=istanbul');
  assert.equal(status, 200);
  assert.ok(body.stations.length > 0);
  assert.ok(body.stations.every((station) => station.city === 'Istanbul'));
});

test('connector and minimum power filters apply to charger data', async () => {
  const { status, body } = await t.request('GET', '/api/stations?connector=CHAdeMO&minPower=50');
  assert.equal(status, 200);
  assert.ok(body.stations.length > 0);
  assert.ok(body.stations.every((station) => station.connectorTypes.includes('CHAdeMO') && station.maxPowerKw >= 50));
});

test('minimum power filter can select high-power stations', async () => {
  const { status, body } = await t.request('GET', '/api/stations?minPower=200');
  assert.ok(body.stations.length > 0);
  assert.ok(body.stations.every((station) => station.maxPowerKw >= 200));
});

test('available filter means free at the current time, respecting reservations, blocks, hours and status', async (context) => {
  context.mock.timers.enable({ apis: ['Date'], now: new Date(2030, 5, 15, 12, 10, 0) });
  const today = todayLocal();
  const now = `${today}T12:10`;
  const ids = await t.db.write(async (tx) => {
    const addStation = async (name, openingTime = '00:00', closingTime = '23:30') => (await tx.run(
      `INSERT INTO stations (name, address, city, opening_time, closing_time, status)
       VALUES (?, ?, 'M5 Filter Town', ?, ?, 'active')`,
      [name, `${name} Street`, openingTime, closingTime]
    )).lastInsertRowid;
    const readyId = await addStation('M5 Available Now');
    const reservedId = await addStation('M5 Reserved Now');
    const blockedId = await addStation('M5 Blocked Now');
    const closedId = await addStation('M5 Closed Now', '06:00', '12:00');
    const opensLaterId = await addStation('M5 Opens Later', '13:00', '23:30');
    const offlineId = await addStation('M5 Offline Now');
    const addCharger = async (stationId, status = 'operational') => (await tx.run(
      'INSERT INTO chargers (station_id, label, connector_type, power_kw, status, price_per_kwh) VALUES (?, ?, ?, ?, ?, ?)',
      [stationId, 'A1', 'Type2', 50, status, 0.5]
    )).lastInsertRowid;
    await addCharger(readyId);
    const reservedCharger = await addCharger(reservedId);
    const blockedCharger = await addCharger(blockedId);
    await addCharger(closedId);
    await addCharger(opensLaterId);
    await addCharger(offlineId, 'offline');

    const customerId = (await tx.get("SELECT id FROM users WHERE role = 'customer' ORDER BY id LIMIT 1")).id;
    const adminId = (await tx.get("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1")).id;
    await tx.run(
      'INSERT INTO reservations (user_id, charger_id, start_time, end_time) VALUES (?, ?, ?, ?)',
      [customerId, reservedCharger, `${today}T12:00`, `${today}T12:30`]
    );
    await tx.run(
      'INSERT INTO availability_blocks (charger_id, start_time, end_time, reason, created_by) VALUES (?, ?, ?, ?, ?)',
      [blockedCharger, `${today}T12:00`, `${today}T12:30`, 'M5 test block', adminId]
    );
    return { readyId, reservedId, blockedId, closedId, opensLaterId, offlineId };
  });

  const { status, body } = await t.request('GET', '/api/stations?city=M5%20Filter%20Town&available=1');
  assert.equal(status, 200);
  assert.deepEqual(body.stations.map((station) => station.id), [ids.readyId]);
  assert.equal(body.stations[0].availableNowCount, 1);

  for (const booleanQuery of ['available=1', 'available=true', 'availability=true']) {
    const alias = await t.request('GET', `/api/stations?city=M5%20Filter%20Town&${booleanQuery}`);
    assert.equal(alias.status, 200);
    assert.deepEqual(alias.body.stations.map((station) => station.id), [ids.readyId]);
  }

  const all = await t.request('GET', '/api/stations?city=M5%20Filter%20Town&available=0');
  const byId = new Map(all.body.stations.map((station) => [station.id, station]));
  for (const id of [ids.reservedId, ids.blockedId, ids.closedId, ids.opensLaterId, ids.offlineId]) {
    assert.equal(byId.get(id).availableNowCount, 0);
  }

  // Prove the reserved charger becomes free later today, yet is correctly excluded "now".
  const token = await t.loginCustomer();
  const laterGrid = await t.request('GET', `/api/availability?stationId=${ids.reservedId}&date=${today}`, { token });
  assert.equal(laterGrid.status, 200);
  assert.ok(laterGrid.body.chargers[0].slots.some((slot) => slot.start > now && slot.state === 'free'));

  for (const [stationId, expected] of [
    [ids.readyId, true],
    [ids.reservedId, false],
    [ids.blockedId, false],
    [ids.closedId, false],
    [ids.opensLaterId, false],
    [ids.offlineId, false],
  ]) {
    const detail = await t.request('GET', `/api/stations/${stationId}`);
    assert.equal(detail.body.station.chargers[0].availableNow, expected);
  }
});

test('sort options order stations by name, power, price and availability', async () => {
  const byName = await t.request('GET', '/api/stations?sort=name');
  // MySQL sorts letters such as Ç and Ö next to C and O (alphabetical order), like Turkish does.
  const names = byName.body.stations.map((station) => station.name);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'tr')));

  const byPower = await t.request('GET', '/api/stations?sort=power');
  assert.ok(byPower.body.stations[0].maxPowerKw >= byPower.body.stations.at(-1).maxPowerKw);

  const byPrice = await t.request('GET', '/api/stations?sort=price');
  assert.ok(byPrice.body.stations[0].minPrice <= byPrice.body.stations.at(-1).minPrice);

  const byAvailability = await t.request('GET', '/api/stations?sort=availability');
  assert.ok(byAvailability.body.stations[0].availableNowCount >= byAvailability.body.stations.at(-1).availableNowCount);
});

test('station filters combine and SQL-like search input is treated as plain text', async () => {
  const { status, body } = await t.request('GET', '/api/stations?q=voltflow&city=Ankara&connector=CCS2&minPower=150');
  assert.equal(status, 200);
  assert.ok(body.stations.length > 0);
  assert.ok(body.stations.every((station) => station.city === 'Ankara' && station.connectorTypes.includes('CCS2') && station.maxPowerKw >= 150));

  const injection = await t.request('GET', '/api/stations?q=%27%20OR%201%3D1--');
  assert.equal(injection.status, 200);
  assert.deepEqual(injection.body.stations, []);
});

test('empty filter results are returned as an empty station list', async () => {
  const { status, body } = await t.request('GET', '/api/stations?q=no-such-station-should-exist');
  assert.equal(status, 200);
  assert.deepEqual(body.stations, []);
});

test('invalid station filter values return a validation error', async () => {
  for (const query of [
    '?connector=Schuko',
    '?connector=CCS2&connector=Type2',
    '?city=Ankara&city=Istanbul',
    '?q=one&q=two',
    `?q=${'x'.repeat(101)}`,
    `?city=${'x'.repeat(101)}`,
    '?minPower=not-a-number',
    '?minPower=NaN',
    '?minPower=-10',
    '?minPower=Infinity',
    '?available=yes',
    '?availability=maybe',
    '?sort=price;DROP%20TABLE%20stations',
  ]) {
    const { status, body } = await t.request('GET', `/api/stations${query}`);
    assert.equal(status, 400, `${query} should be rejected`);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  }
});
