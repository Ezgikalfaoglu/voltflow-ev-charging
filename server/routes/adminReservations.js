// Admin reservation overview. OWNER: Eda (branch dev/turkan-eda-ulucay). Mounted at /api/admin/reservations.
// Baseline: GET list of all reservations (optional ?status=).
// E4: PATCH /:id/status lets the admin cancel an upcoming reservation (the customer is notified) or
//     mark a started one as completed. The rules and SQL live in server/services/admin/reservations.js.
import { Router } from 'express';
import { badRequest } from '../lib/errors.js';
import { parseId } from '../lib/validate.js';
import { RESERVATION_STATUSES } from '../../shared/constants.js';
import { listAllReservations } from '../queries/reservations.js';
import { changeReservationStatus } from '../services/admin/reservations.js';

const router = Router();

router.get('/', async (req, res) => {
  const { status } = req.query;
  if (status && !RESERVATION_STATUSES.includes(status)) {
    throw badRequest('Unknown status filter.', { status: `Use one of: ${RESERVATION_STATUSES.join(', ')}.` });
  }
  res.json({ reservations: await listAllReservations(req.db, { status }) });
});

router.patch('/:id/status', async (req, res) => {
  const id = parseId(req.params.id);
  const reservation = await changeReservationStatus(req.db, id, req.body?.status);
  res.json({ reservation });
});

export default router;