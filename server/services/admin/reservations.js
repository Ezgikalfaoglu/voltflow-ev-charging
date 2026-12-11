// Admin reservation status changes (E4). OWNER: Eda (dev/turkan-eda-ulucay).
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { createNotification } from '../../lib/notifications.js';
import { getReservation } from '../../queries/reservations.js';
import { nowLocalIso } from '../../../shared/time.js';

const TARGETS = ['cancelled', 'completed'];

/**
 * Admin cancels an upcoming reservation or marks a started one as completed.
 * Only `confirmed` reservations can change; everything happens in one transaction.
 */
export async function changeReservationStatus(db, id, status) {
  if (!TARGETS.includes(status)) {
    throw badRequest('Unknown status.', { status: 'Use cancelled or completed.' });
  }
  await db.write(async (tx) => {
    const current = await getReservation(tx, id);
    if (!current) throw notFound('Reservation');
    if (current.status !== 'confirmed') {
      throw conflict(`This reservation is already ${current.status}.`);
    }
    const now = nowLocalIso();
    const stamp = new Date().toISOString();

    if (status === 'cancelled') {
      if (current.startTime <= now) throw conflict('Only reservations that have not started can be cancelled.');
      await tx.run("UPDATE reservations SET status = 'cancelled', cancelled_at = ? WHERE id = ?", [stamp, id]);
      await tx.run(
        "UPDATE charging_sessions SET status = 'cancelled', updated_at = ? WHERE reservation_id = ? AND status = 'scheduled'",
        [stamp, id]
      );
      await createNotification(tx, {
        userId: current.userId,
        type: 'reservation_cancelled',
        title: 'Reservation cancelled by the operator',
        message: `Your reservation at ${current.stationName} (Charger ${current.chargerLabel}) was cancelled by the operator.`,
        reservationId: id,
      });
    } else {
      if (current.startTime > now) throw conflict('Only reservations that have started can be marked as completed.');
      await tx.run("UPDATE reservations SET status = 'completed' WHERE id = ?", [id]);
    }
  });
  return await getReservation(db, id);
}