// Admin station rules and SQL (E1). OWNER: Eda (dev/turkan-eda-ulucay).
import { isText, isNumberBetween, assertValid } from '../../lib/validate.js';
import { conflict, notFound } from '../../lib/errors.js';
import { getStation } from '../../queries/stations.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/; // 00:00 - 23:59

export function validateStation(input) {
  const errors = {};
  if (!isText(input.name, { min: 2, max: 80 })) errors.name = 'Name must be 2 to 80 characters.';
  if (!isText(input.address)) errors.address = 'Address is required.';
  if (!isText(input.city, { max: 80 })) errors.city = 'City is required.';
  if (input.latitude != null && !isNumberBetween(input.latitude, -90, 90))
    errors.latitude = 'Latitude must be between -90 and 90.';
  if (input.longitude != null && !isNumberBetween(input.longitude, -180, 180))
    errors.longitude = 'Longitude must be between -180 and 180.';
  if (!TIME.test(input.openingTime ?? '')) errors.openingTime = 'Use the format HH:mm.';
  if (!TIME.test(input.closingTime ?? '')) errors.closingTime = 'Use the format HH:mm.';
  else if (!errors.openingTime && input.openingTime >= input.closingTime)
    errors.closingTime = 'Closing time must be after opening time.';
  if (!['active', 'inactive'].includes(input.status)) errors.status = 'Status must be active or inactive.';
  assertValid(errors);
}

export async function createStation(db, input) {
  validateStation(input);
  const name = input.name.trim();
  const id = await db.write(async (tx) => {
    if (await tx.get('SELECT id FROM stations WHERE name = ?', [name])) {
      throw conflict('A station with this name already exists.', { name: 'This name is already used.' });
    }
    const { lastInsertRowid } = await tx.run(
      `INSERT INTO stations (name, address, city, latitude, longitude, description, amenities,
                             opening_time, closing_time, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, input.address.trim(), input.city.trim(), input.latitude ?? null, input.longitude ?? null,
       input.description ?? null, (input.amenities ?? []).join(','),
       input.openingTime, input.closingTime, input.status]
    );
    return lastInsertRowid;
  });
  return await getStation(db, id);
}


export async function updateStation(db, id, input) {
  validateStation(input);
  const name = input.name.trim();
  await db.write(async (tx) => {
    if (!(await tx.get('SELECT id FROM stations WHERE id = ?', [id]))) throw notFound('Station');
    if (await tx.get('SELECT id FROM stations WHERE name = ? AND id <> ?', [name, id])) {
      throw conflict('A station with this name already exists.', { name: 'This name is already used.' });
    }
    await tx.run(
      `UPDATE stations
          SET name = ?, address = ?, city = ?, latitude = ?, longitude = ?, description = ?,
              amenities = ?, opening_time = ?, closing_time = ?, status = ?
        WHERE id = ?`,
      [name, input.address.trim(), input.city.trim(), input.latitude ?? null, input.longitude ?? null,
       input.description ?? null, (input.amenities ?? []).join(','),
       input.openingTime, input.closingTime, input.status, id]
    );
  });
  return await getStation(db, id);
}

export async function deleteStation(db, id) {
  await db.write(async (tx) => {
    if (!(await tx.get('SELECT id FROM stations WHERE id = ?', [id]))) throw notFound('Station');
    const { count } = await tx.get(
      `SELECT COUNT(*) AS count
         FROM reservations r
         JOIN chargers c ON c.id = r.charger_id
        WHERE c.station_id = ?`,
      [id]
    );
    if (count > 0) {
      throw conflict(
        'This station has reservation history and cannot be deleted. Set it to inactive instead.',
        { suggestion: 'inactive' },
        'HAS_RESERVATIONS'
      );
    }
    await tx.run('DELETE FROM stations WHERE id = ?', [id]);
  });
}