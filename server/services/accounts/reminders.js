// Idempotent generation for upcoming in-app reservation reminders. OWNER: Melike.
// The PM-owned server entry point must schedule this job before it runs automatically.
import { createNotification } from '../../lib/notifications.js';
import { addMinutes } from '../../../shared/time.js';

/** Create one in-app reminder for each confirmed reservation starting within the next 24 hours. */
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

    for (const reservation of reservations) {
      await createNotification(tx, {
        userId: reservation.user_id,
        type: 'reservation_reminder',
        title: 'Upcoming reservation',
        message: `Your reservation at ${reservation.station_name} (Charger ${reservation.charger_label}) starts at ${reservation.start_time}.`,
        reservationId: reservation.id,
      });
    }
    return reservations.length;
  });
}
