// Reservation queries. OWNER: Berfin. The admin overview (Eda) reads through listAllReservations
// and writes its status changes from server/services/admin/.
// Only SQL lives here. The rules for creating a reservation are in server/services/reservations/.
import { camelRow, camelRows } from '../lib/rows.js';

const RESERVATION_SQL = `
  SELECT r.id, r.user_id, r.charger_id, r.start_time, r.end_time, r.status, r.created_at, r.cancelled_at,
         c.label AS charger_label, c.connector_type, c.power_kw, c.price_per_kwh,
         s.id AS station_id, s.name AS station_name, s.city AS station_city,
         u.name AS user_name, u.email AS user_email,
         cs.id AS session_id, cs.status AS session_status
    FROM reservations r
    JOIN chargers c ON c.id = r.charger_id
    JOIN stations s ON s.id = c.station_id
    JOIN users u ON u.id = r.user_id
    LEFT JOIN charging_sessions cs ON cs.reservation_id = r.id`;

/** Reservations of one customer, optionally filtered by status, newest start first. */
export async function listReservationsForUser(db, userId, { status } = {}) {
  const statusFilter = status ? ' AND r.status = ?' : '';
  const params = status ? [userId, status] : [userId];
  return camelRows(await db.all(`${RESERVATION_SQL} WHERE r.user_id = ?${statusFilter} ORDER BY r.start_time DESC`, params));
}

export const getReservation = async (db, id) => camelRow(await db.get(`${RESERVATION_SQL} WHERE r.id = ?`, [id]));

/**
 * Is there a confirmed reservation on this charger that overlaps the new time?
 * Two time ranges overlap when each one starts before the other one ends. A reservation that ends
 * at 11:00 and one that starts at 11:00 do NOT overlap (see docs/DATABASE.md, "Overlap rule").
 */
export async function hasOverlappingReservation(db, chargerId, startTime, endTime) {
  const row = await db.get(
    "SELECT 1 FROM reservations WHERE charger_id = ? AND status = 'confirmed' AND start_time < ? AND end_time > ?",
    [chargerId, endTime, startTime]
  );
  return Boolean(row);
}

/** Did an administrator block this charger for (a part of) the new time? Same overlap rule. */
export async function hasOverlappingBlock(db, chargerId, startTime, endTime) {
  const row = await db.get(
    'SELECT 1 FROM availability_blocks WHERE charger_id = ? AND start_time < ? AND end_time > ?',
    [chargerId, endTime, startTime]
  );
  return Boolean(row);
}

/** Insert the reservation (status 'confirmed' is the default) and return its new id. */
export async function insertReservation(tx, { userId, chargerId, startTime, endTime }) {
  const result = await tx.run(
    'INSERT INTO reservations (user_id, charger_id, start_time, end_time) VALUES (?, ?, ?, ?)',
    [userId, chargerId, startTime, endTime]
  );
  return result.lastInsertRowid;
}

/** Every reservation gets one charging session. It starts as 'scheduled', battery 20 % to 80 % (schema defaults). */
export async function insertScheduledSession(tx, reservationId) {
  await tx.run("INSERT INTO charging_sessions (reservation_id, status) VALUES (?, 'scheduled')", [reservationId]);
}

export async function cancelReservation(tx, id, userId, cancelledAt) {
  await tx.run(
    "UPDATE reservations SET status = 'cancelled', cancelled_at = ? WHERE id = ? AND user_id = ?",
    [cancelledAt, id, userId]
  );
  await tx.run(
    "UPDATE charging_sessions SET status = 'cancelled', updated_at = ? WHERE reservation_id = ?",
    [cancelledAt, id]
  );
}

/** Admin view: every reservation, optionally filtered by status. */
export async function listAllReservations(db, { status } = {}) {
  const where = status ? 'WHERE r.status = ?' : '';
  return camelRows(await db.all(`${RESERVATION_SQL} ${where} ORDER BY r.start_time DESC`, status ? [status] : []));
}
