// Idempotent generation for upcoming in-app reservation reminders. OWNER: Melike.
// The PM-owned server entry point must schedule this job before it runs automatically.
import { createNotification } from '../../lib/notifications.js';
import { addMinutes } from '../../../shared/time.js';

/** Create one in-app reminder for each confirmed reservation starting within the next 24 hours.
 * Lock each reservation before the final reminder check so independent DbService instances
 * serialize on that row without taking a broad lock over the reservation table.
 */
export function createUpcomingReservationReminders(db, now) {
  const until = addMinutes(now, 24 * 60);
  return db.write(async (tx) => {
    const reservations = await tx.all(
      `SELECT r.id, r.user_id, r.start_time, s.name AS station_name, c.label AS charger_label
         FROM reservations r
         JOIN chargers c ON c.id = r.charger_id
         JOIN stations s ON s.id = c.station_id
        WHERE r.status = 'confirmed' AND r.start_time > ? AND r.start_time <= ?
          AND NOT EXISTS (
            SELECT 1 FROM notifications n
             WHERE n.reservation_id = r.id AND n.type = 'reservation_reminder'
          )
        ORDER BY r.start_time, r.id`,
      [now, until]
    );

    let created = 0;
    for (const reservation of reservations) {
      const lockedReservation = await tx.get(
        `SELECT r.id, r.user_id, r.start_time, s.name AS station_name, c.label AS charger_label
           FROM reservations r
           JOIN chargers c ON c.id = r.charger_id
           JOIN stations s ON s.id = c.station_id
          WHERE r.id = ? AND r.status = 'confirmed' AND r.start_time > ? AND r.start_time <= ?
          FOR UPDATE`,
        [reservation.id, now, until]
      );
      if (!lockedReservation) continue;

      // Locking read sees a reminder committed by another backend while this transaction waited.
      const existingReminder = await tx.get(
        `SELECT id FROM notifications
          WHERE reservation_id = ? AND type = 'reservation_reminder'
          LIMIT 1 FOR UPDATE`,
        [lockedReservation.id]
      );
      if (existingReminder) continue;

      await createNotification(tx, {
        userId: lockedReservation.user_id,
        type: 'reservation_reminder',
        title: 'Upcoming reservation',
        message: `Your reservation at ${lockedReservation.station_name} (Charger ${lockedReservation.charger_label}) starts at ${lockedReservation.start_time}.`,
        reservationId: lockedReservation.id,
      });
      created += 1;
    }
    return created;
  });
}
