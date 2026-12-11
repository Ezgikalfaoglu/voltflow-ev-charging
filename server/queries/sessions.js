// Reads and writes for simulated charging sessions. OWNER: Berfin.
import { camelRow, camelRows } from '../lib/rows.js';

const SESSION_SQL = `
  SELECT cs.*, r.user_id, r.start_time AS reservation_start, r.end_time AS reservation_end,
         c.id AS charger_id, c.label AS charger_label, c.connector_type, c.power_kw,
         s.id AS station_id, s.name AS station_name,
         u.battery_kwh
    FROM charging_sessions cs
    JOIN reservations r ON r.id = cs.reservation_id
    JOIN chargers c ON c.id = r.charger_id
    JOIN stations s ON s.id = c.station_id
    JOIN users u ON u.id = r.user_id`;

const shape = (row) => {
  const session = camelRow(row);
  if (session) session.isSimulated = Boolean(session.isSimulated);
  return session;
};

export const listSessionsForUser = async (db, userId) =>
  (await db.all(`${SESSION_SQL} WHERE r.user_id = ? ORDER BY r.start_time DESC`, [userId])).map(shape);

export const getSession = async (db, id) => shape(await db.get(`${SESSION_SQL} WHERE cs.id = ?`, [id]));

export const getActiveSessionForUser = async (db, userId) =>
  shape(await db.get(`${SESSION_SQL} WHERE r.user_id = ? AND cs.status = 'charging' ORDER BY cs.started_at DESC LIMIT 1`, [userId]));

export async function listExpiredChargingSessions(db, cutoff, { userId = null, sessionId = null } = {}) {
  const rows = await db.all(
    `${SESSION_SQL}
      WHERE cs.status = 'charging' AND r.end_time <= ?
        AND (? IS NULL OR r.user_id = ?)
        AND (? IS NULL OR cs.id = ?)`,
    [cutoff, userId, userId, sessionId, sessionId]
  );
  return rows.map(shape);
}

export const countSessionsByStatus = async (db) => camelRows(await db.all('SELECT status, COUNT(*) AS count FROM charging_sessions GROUP BY status'));

export async function saveSessionStart(tx, id, { startedAt, pricePerKwh, updatedAt }) {
  const { changes } = await tx.run(
    `UPDATE charging_sessions
        SET status = 'charging', started_at = ?, price_per_kwh = ?, updated_at = ?
      WHERE id = ? AND EXISTS (
        SELECT 1 FROM reservations
         WHERE id = charging_sessions.reservation_id AND status = 'confirmed'
      )`,
    [startedAt, pricePerKwh, updatedAt, id]
  );
  return changes === 1;
}

export async function saveSessionProgress(tx, id, { status, endedAt, energyKwh, progressPct, cost, updatedAt }) {
  await tx.run(
    `UPDATE charging_sessions
        SET status = ?, ended_at = ?, energy_kwh = ?, progress_pct = ?, cost = ?, updated_at = ?
      WHERE id = ?`,
    [status, endedAt, energyKwh, progressPct, cost, updatedAt, id]
  );
}

export async function completeSessionReservation(tx, reservationId) {
  await tx.run("UPDATE reservations SET status = 'completed' WHERE id = ? AND status = 'confirmed'", [reservationId]);
}
