// Admin charger rules and SQL (E2). OWNER: Eda (dev/turkan-eda-ulucay).
import { isText, isNumberBetween, assertValid } from '../../lib/validate.js';
import { conflict, notFound } from '../../lib/errors.js';
import { camelRow, camelRows } from '../../lib/rows.js';
import { getCharger } from '../../queries/stations.js';
import { CONNECTOR_TYPES } from '../../../shared/constants.js';
import { isValidLocalIso } from '../../../shared/time.js';

const STATUSES = ['operational', 'maintenance', 'offline'];

export async function validateCharger(db, input) {
  const errors = {};
  if (!Number.isInteger(input.stationId) || !(await db.get('SELECT id FROM stations WHERE id = ?', [input.stationId])))
    errors.stationId = 'Choose an existing station.';
  if (!isText(input.label, { min: 1, max: 10 })) errors.label = 'Label must be 1 to 10 characters.';
  if (!CONNECTOR_TYPES.includes(input.connectorType))
    errors.connectorType = `Connector must be one of ${CONNECTOR_TYPES.join(', ')}.`;
  if (!isNumberBetween(input.powerKw, 1, 400)) errors.powerKw = 'Power must be between 1 and 400 kW.';
  if (!isNumberBetween(input.pricePerKwh, 0, 5)) errors.pricePerKwh = 'Price must be between 0 and 5 per kWh.';
  if (!STATUSES.includes(input.status)) errors.status = 'Status must be operational, maintenance or offline.';
  assertValid(errors);
}

async function assertLabelFree(tx, stationId, label, exceptId = 0) {
  const taken = await tx.get('SELECT id FROM chargers WHERE station_id = ? AND label = ? AND id <> ?', [stationId, label, exceptId]);
  if (taken) throw conflict('This station already has a charger with this label.', { label: 'This label is already used.' });
}

export async function createCharger(db, input) {
  await validateCharger(db, input);
  const label = input.label.trim();
  const id = await db.write(async (tx) => {
    await assertLabelFree(tx, input.stationId, label);
    const { lastInsertRowid } = await tx.run(
      `INSERT INTO chargers (station_id, label, connector_type, power_kw, price_per_kwh, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [input.stationId, label, input.connectorType, input.powerKw, input.pricePerKwh, input.status]
    );
    return lastInsertRowid;
  });
  return await getCharger(db, id);
}

export async function updateCharger(db, id, input) {
  await validateCharger(db, input);
  const label = input.label.trim();
  await db.write(async (tx) => {
    if (!(await tx.get('SELECT id FROM chargers WHERE id = ?', [id]))) throw notFound('Charger');
    await assertLabelFree(tx, input.stationId, label, id);
    await tx.run(
      `UPDATE chargers
          SET station_id = ?, label = ?, connector_type = ?, power_kw = ?, price_per_kwh = ?, status = ?
        WHERE id = ?`,
      [input.stationId, label, input.connectorType, input.powerKw, input.pricePerKwh, input.status, id]
    );
  });
  return await getCharger(db, id);
}

export async function deleteCharger(db, id) {
  await db.write(async (tx) => {
    if (!(await tx.get('SELECT id FROM chargers WHERE id = ?', [id]))) throw notFound('Charger');
    const { count } = await tx.get('SELECT COUNT(*) AS count FROM reservations WHERE charger_id = ?', [id]);
    if (count > 0) {
      throw conflict(
        'This charger has reservation history and cannot be deleted. Set it to offline instead.',
        { suggestion: 'offline' },
        'HAS_RESERVATIONS'
      );
    }
    await tx.run('DELETE FROM chargers WHERE id = ?', [id]);
  });
}


// ---- E3: time slot blocks ---------------------------------------------------------------------

export function validateBlock(input) {
  const errors = {};
  if (!isValidLocalIso(input.startTime)) errors.startTime = 'Use the format YYYY-MM-DDTHH:mm.';
  if (!isValidLocalIso(input.endTime)) errors.endTime = 'Use the format YYYY-MM-DDTHH:mm.';
  else if (!errors.startTime && input.endTime <= input.startTime) errors.endTime = 'End must be after start.';
  if (input.reason != null && !isText(input.reason, { min: 0, max: 200 }))
    errors.reason = 'Reason can have at most 200 characters.';
  assertValid(errors);
}

export async function createBlock(db, chargerId, input, adminId) {
  validateBlock(input);
  const reason = input.reason?.trim() || 'Maintenance';
  const id = await db.write(async (tx) => {
    if (!(await tx.get('SELECT id FROM chargers WHERE id = ?', [chargerId]))) throw notFound('Charger');
    // A block must never hide a booking: refuse when a confirmed reservation overlaps the window.
    const clashes = camelRows(
      await tx.all(
        `SELECT r.id, r.start_time, r.end_time, u.name AS customer_name
           FROM reservations r JOIN users u ON u.id = r.user_id
          WHERE r.charger_id = ? AND r.status = 'confirmed' AND r.start_time < ? AND r.end_time > ?
          ORDER BY r.start_time`,
        [chargerId, input.endTime, input.startTime]
      )
    );
    if (clashes.length > 0) {
      throw conflict('Confirmed reservations are inside this time window.', { reservations: clashes });
    }
    const { lastInsertRowid } = await tx.run(
      'INSERT INTO availability_blocks (charger_id, start_time, end_time, reason, created_by) VALUES (?, ?, ?, ?, ?)',
      [chargerId, input.startTime, input.endTime, reason, adminId]
    );
    return lastInsertRowid;
  });
  return camelRow(await db.get('SELECT * FROM availability_blocks WHERE id = ?', [id]));
}

export async function deleteBlock(db, blockId) {
  await db.write(async (tx) => {
    const { changes } = await tx.run('DELETE FROM availability_blocks WHERE id = ?', [blockId]);
    if (changes === 0) throw notFound('Block');
  });
}