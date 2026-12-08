// Admin charger rules and SQL (E2). OWNER: Eda (dev/turkan-eda-ulucay).
import { isText, isNumberBetween, assertValid } from '../../lib/validate.js';
import { conflict, notFound } from '../../lib/errors.js';
import { getCharger } from '../../queries/stations.js';
import { CONNECTOR_TYPES } from '../../../shared/constants.js';

const STATUSES = ['operational', 'maintenance', 'offline'];

export function validateCharger(db, input) {
  const errors = {};
  if (!Number.isInteger(input.stationId) || !db.get('SELECT id FROM stations WHERE id = ?', [input.stationId]))
    errors.stationId = 'Choose an existing station.';
  if (!isText(input.label, { min: 1, max: 10 })) errors.label = 'Label must be 1 to 10 characters.';
  if (!CONNECTOR_TYPES.includes(input.connectorType))
    errors.connectorType = `Connector must be one of ${CONNECTOR_TYPES.join(', ')}.`;
  if (!isNumberBetween(input.powerKw, 1, 400)) errors.powerKw = 'Power must be between 1 and 400 kW.';
  if (!isNumberBetween(input.pricePerKwh, 0, 5)) errors.pricePerKwh = 'Price must be between 0 and 5 per kWh.';
  if (!STATUSES.includes(input.status)) errors.status = 'Status must be operational, maintenance or offline.';
  assertValid(errors);
}

function assertLabelFree(tx, stationId, label, exceptId = 0) {
  const taken = tx.get('SELECT id FROM chargers WHERE station_id = ? AND label = ? AND id <> ?', [stationId, label, exceptId]);
  if (taken) throw conflict('This station already has a charger with this label.', { label: 'This label is already used.' });
}

export async function createCharger(db, input) {
  validateCharger(db, input);
  const label = input.label.trim();
  const id = await db.write((tx) => {
    assertLabelFree(tx, input.stationId, label);
    const { lastInsertRowid } = tx.run(
      `INSERT INTO chargers (station_id, label, connector_type, power_kw, price_per_kwh, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [input.stationId, label, input.connectorType, input.powerKw, input.pricePerKwh, input.status]
    );
    return lastInsertRowid;
  });
  return getCharger(db, id);
}

export async function updateCharger(db, id, input) {
  validateCharger(db, input);
  const label = input.label.trim();
  await db.write((tx) => {
    if (!tx.get('SELECT id FROM chargers WHERE id = ?', [id])) throw notFound('Charger');
    assertLabelFree(tx, input.stationId, label, id);
    tx.run(
      `UPDATE chargers
          SET station_id = ?, label = ?, connector_type = ?, power_kw = ?, price_per_kwh = ?, status = ?
        WHERE id = ?`,
      [input.stationId, label, input.connectorType, input.powerKw, input.pricePerKwh, input.status, id]
    );
  });
  return getCharger(db, id);
}

export async function deleteCharger(db, id) {
  await db.write((tx) => {
    if (!tx.get('SELECT id FROM chargers WHERE id = ?', [id])) throw notFound('Charger');
    const { count } = tx.get('SELECT COUNT(*) AS count FROM reservations WHERE charger_id = ?', [id]);
    if (count > 0) {
      throw conflict(
        'This charger has reservation history and cannot be deleted. Set it to offline instead.',
        { suggestion: 'offline' },
        'HAS_RESERVATIONS'
      );
    }
    tx.run('DELETE FROM chargers WHERE id = ?', [id]);
  });
}