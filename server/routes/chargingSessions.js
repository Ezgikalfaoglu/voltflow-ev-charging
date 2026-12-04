// Simulated charging sessions. OWNER: Berfin (branch dev/berfin-ozcelik). Mounted at /api/sessions.
// Every session in this project is a SIMULATION: no vehicle or charger hardware is connected.
import { Router } from 'express';
import { forbidden, notFound } from '../lib/errors.js';
import { parseId } from '../lib/validate.js';
import { getActiveSessionForUser, getSession, listSessionsForUser } from '../queries/sessions.js';
import { getChargingProgress, startChargingSession, stopChargingSession } from '../services/charging/sessions.js';
import { ROLES } from '../../shared/constants.js';

const router = Router();

function sessionResponse(session) {
  if (!session) return null;
  return {
    ...session,
    startedAt: session.startedAt?.slice(0, 16) ?? null,
    endedAt: session.endedAt?.slice(0, 16) ?? null,
  };
}

function requireChargingCustomer(req, res, next) {
  if (req.user.role !== ROLES.CUSTOMER) throw forbidden('Only customers can start or stop charging.');
  next();
}

router.get('/', (req, res) => {
  res.json({ sessions: listSessionsForUser(req.db, req.user.id).map(sessionResponse) });
});

// Declared before "/:id" so "active" is not read as an id.
router.get('/active', (req, res) => {
  res.json({ session: sessionResponse(getActiveSessionForUser(req.db, req.user.id)) });
});

router.get('/:id', (req, res) => {
  const session = getSession(req.db, parseId(req.params.id));
  if (!session) throw notFound('Charging session');
  if (session.userId !== req.user.id && req.user.role !== 'admin') {
    throw forbidden('You can only view your own charging sessions.');
  }
  res.json({ session: sessionResponse(session) });
});

router.post('/:id/start', requireChargingCustomer, async (req, res) => {
  const session = await startChargingSession(req.db, parseId(req.params.id), req.user.id);
  res.json({ session: sessionResponse(session) });
});

router.post('/:id/stop', requireChargingCustomer, async (req, res) => {
  const session = await stopChargingSession(req.db, parseId(req.params.id), req.user.id);
  res.json({ session: sessionResponse(session) });
});

router.get('/:id/progress', async (req, res) => {
  const progress = await getChargingProgress(req.db, parseId(req.params.id), req.user.id);
  res.json(progress);
});

export default router;
