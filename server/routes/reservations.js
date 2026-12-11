// Customer reservations. OWNER: Berfin (branch dev/berfin-ozcelik). Mounted at /api/reservations.
// The rules for creating a reservation are in server/services/reservations/createReservation.js.
// POST / answers 409 SLOT_UNAVAILABLE with alternatives in error.details.alternatives (B3).
import { Router } from 'express';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { createNotification } from '../lib/notifications.js';
import { parseId } from '../lib/validate.js';
import { cancelReservation, getReservation, listReservationsForUser } from '../queries/reservations.js';
import { RESERVATION_STATUSES, ROLES } from '../../shared/constants.js';
import { toLocalIso } from '../../shared/time.js';
import { createReservation } from '../services/reservations/createReservation.js';

const router = Router();

router.get('/', async (req, res) => {
  const { status } = req.query;
  if (status && !RESERVATION_STATUSES.includes(status)) {
    throw badRequest('Unknown status filter.', { status: `Use one of: ${RESERVATION_STATUSES.join(', ')}.` });
  }
  res.json({ reservations: await listReservationsForUser(req.db, req.user.id, { status }) });
});

router.get('/:id', async (req, res) => {
  const reservation = await getReservation(req.db, parseId(req.params.id));
  if (!reservation) throw notFound('Reservation');
  // A customer may only read their own reservation.
  if (reservation.userId !== req.user.id && req.user.role !== 'admin') {
    throw forbidden('You can only view your own reservations.');
  }
  res.json({ reservation });
});

// The customer id always comes from the login token (req.user), never from the request body.
router.post('/', async (req, res) => {
  const reservation = await createReservation(req.db, req.user, req.body);
  res.status(201).json({ reservation });
});

router.patch('/:id/cancel', async (req, res) => {
  const id = parseId(req.params.id);
  const { id: userId, role } = req.user;

  const reservation = await req.db.write(async (tx) => {
    const current = await getReservation(tx, id);
    if (!current) throw notFound('Reservation');
    if (role !== ROLES.CUSTOMER || current.userId !== userId) {
      throw forbidden('You can only cancel your own reservations.');
    }

    const now = new Date();
    if (current.status !== 'confirmed' || current.startTime <= toLocalIso(now)) {
      throw conflict('Only confirmed reservations that have not started can be cancelled.');
    }

    await cancelReservation(tx, id, userId, now.toISOString());
    await createNotification(tx, {
      userId,
      type: 'reservation_cancelled',
      title: 'Reservation cancelled',
      message: `Your reservation at ${current.stationName} (Charger ${current.chargerLabel}) was cancelled.`,
      reservationId: id,
    });
    return await getReservation(tx, id);
  });
  res.json({ reservation });
});

export default router;
