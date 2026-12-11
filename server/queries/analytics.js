// Admin analytics and admin charger queries. OWNER: Eda (admin write logic can also go to server/services/admin/).
// Headline numbers, a per-day reservation count and the usage report for a date range (E5).
import { addDays, diffMinutes, nowLocalIso, todayLocal } from '../../shared/time.js';
import { camelRows } from '../lib/rows.js';

export async function getSummary(db) {
  const today = todayLocal();
  const now = nowLocalIso();
  const one = async (sql, params = []) => (await db.get(sql, params)).value;
  return {
    customers: await one("SELECT COUNT(*) AS value FROM users WHERE role = 'customer'"),
    stations: await one("SELECT COUNT(*) AS value FROM stations WHERE status = 'active'"),
    chargers: await one('SELECT COUNT(*) AS value FROM chargers'),
    operationalChargers: await one("SELECT COUNT(*) AS value FROM chargers WHERE status = 'operational'"),
    reservationsToday: await one("SELECT COUNT(*) AS value FROM reservations WHERE status != 'cancelled' AND LEFT(start_time, 10) = ?", [today]),
    upcomingReservations: await one("SELECT COUNT(*) AS value FROM reservations WHERE status = 'confirmed' AND start_time > ?", [now]),
    activeSessions: await one("SELECT COUNT(*) AS value FROM charging_sessions WHERE status = 'charging'"),
    energyKwh: Math.round((await one("SELECT COALESCE(SUM(energy_kwh), 0) AS value FROM charging_sessions WHERE status IN ('completed', 'charging')")) * 10) / 10,
    revenue: Math.round((await one("SELECT COALESCE(SUM(cost), 0) AS value FROM charging_sessions WHERE status IN ('completed', 'charging')")) * 100) / 100,
  };
}

/** Sessions that are charging right now, for the admin dashboard (E7). */
export async function chargingNow(db) {
  return camelRows(
    await db.all(
      `SELECT cs.id, cs.started_at, cs.energy_kwh, r.end_time AS reservation_end,
              u.name AS customer_name, s.name AS station_name, c.label AS charger_label
         FROM charging_sessions cs
         JOIN reservations r ON r.id = cs.reservation_id
         JOIN users u ON u.id = r.user_id
         JOIN chargers c ON c.id = r.charger_id
         JOIN stations s ON s.id = c.station_id
        WHERE cs.status = 'charging'
        ORDER BY r.end_time`
    )
  );
}

/** Reservations per day for the last `days` days (cancelled ones excluded). */
export async function reservationsPerDay(db, days = 14) {
  const from = addDays(todayLocal(), -(days - 1));
  const rows = camelRows(
    await db.all(
      `SELECT LEFT(start_time, 10) AS day, COUNT(*) AS count
         FROM reservations
        WHERE status != 'cancelled' AND LEFT(start_time, 10) >= ? AND LEFT(start_time, 10) <= ?
        GROUP BY day`,
      [from, todayLocal()]
    )
  );
  const byDay = new Map(rows.map((r) => [r.day, r.count]));
  return Array.from({ length: days }, (_, i) => {
    const day = addDays(from, i);
    return { day, count: byDay.get(day) ?? 0 };
  });
}

// ---- E5: usage report -------------------------------------------------------------------------

const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;
const minutesOf = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Every day from `from` to `to` (both 'YYYY-MM-DD', inclusive). */
function daysBetween(from, to) {
  const days = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

/**
 * Usage of the network between two dates (inclusive). Cancelled reservations do not count.
 * Energy and revenue come from completed sessions only, so they match what customers paid.
 * Utilisation % = reserved minutes / minutes the charger was open in the range.
 */
export async function usageReport(db, from, to) {
  const days = daysBetween(from, to);
  const reservations = camelRows(
    await db.all(
      `SELECT r.id, r.charger_id, r.start_time, r.end_time, c.station_id,
              CASE WHEN cs.status = 'completed' THEN cs.energy_kwh ELSE 0 END AS energy_kwh,
              CASE WHEN cs.status = 'completed' THEN cs.cost ELSE 0 END AS revenue
         FROM reservations r
         JOIN chargers c ON c.id = r.charger_id
         LEFT JOIN charging_sessions cs ON cs.reservation_id = r.id
        WHERE r.status != 'cancelled' AND LEFT(r.start_time, 10) BETWEEN ? AND ?`,
      [from, to]
    )
  );
  const chargers = camelRows(
    await db.all(
      `SELECT c.id, c.label, c.station_id, s.name AS station_name, s.opening_time, s.closing_time
         FROM chargers c JOIN stations s ON s.id = c.station_id
        ORDER BY s.name, c.label`
    )
  );

  // One running total per charger, per station, per hour and per day.
  const empty = () => ({ reservations: 0, energyKwh: 0, revenue: 0, reservedMinutes: 0, openMinutes: 0 });
  const perCharger = new Map(chargers.map((c) => [c.id, { ...empty(), chargerId: c.id, label: c.label, stationName: c.stationName }]));
  const perStation = new Map();
  for (const c of chargers) {
    if (!perStation.has(c.stationId)) perStation.set(c.stationId, { ...empty(), stationId: c.stationId, name: c.stationName });
    const open = (minutesOf(c.closingTime) - minutesOf(c.openingTime)) * days.length;
    perCharger.get(c.id).openMinutes = open;
    perStation.get(c.stationId).openMinutes += open;
  }
  const perHour = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
  const perDay = new Map(days.map((day) => [day, { day, reservations: 0, energyKwh: 0, revenue: 0 }]));

  for (const r of reservations) {
    const minutes = diffMinutes(r.startTime, r.endTime);
    for (const total of [perCharger.get(r.chargerId), perStation.get(r.stationId)]) {
      total.reservations += 1;
      total.energyKwh += r.energyKwh;
      total.revenue += r.revenue;
      total.reservedMinutes += minutes;
    }
    perHour[Number(r.startTime.slice(11, 13))].count += 1;
    const day = perDay.get(r.startTime.slice(0, 10));
    day.reservations += 1;
    day.energyKwh += r.energyKwh;
    day.revenue += r.revenue;
  }

  const finish = ({ reservedMinutes, openMinutes, ...rest }) => ({
    ...rest,
    energyKwh: round1(rest.energyKwh),
    revenue: round2(rest.revenue),
    utilisationPct: openMinutes > 0 ? round1((reservedMinutes / openMinutes) * 100) : 0,
  });
  return {
    from,
    to,
    perStation: [...perStation.values()].map(finish),
    perCharger: [...perCharger.values()].map(finish),
    perHour,
    perDay: [...perDay.values()].map((d) => ({ ...d, energyKwh: round1(d.energyKwh), revenue: round2(d.revenue) })),
  };
}
