// Simulated charging sessions. OWNER: Berfin (branch dev/berfin-ozcelik). Mounted at /api/sessions.
// Every session in this project is a SIMULATION: no vehicle or charger hardware is connected.
import { Router } from 'express';
import { forbidden, notFound } from '../lib/errors.js';
import { parseId } from '../lib/validate.js';
import { getActiveSessionForUser, getSession, listSessionsForUser } from '../queries/sessions.js';
import {
  completeExpiredSessions,
  getChargingProgress,
  startChargingSession,
  stopChargingSession,
} from '../services/charging/sessions.js';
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

router.get('/', async (req, res) => {
  await completeExpiredSessions(req.db, { userId: req.user.id });
  res.json({ sessions: (await listSessionsForUser(req.db, req.user.id)).map(sessionResponse) });
});

// Declared before "/:id" so "active" is not read as an id.
router.get('/active', async (req, res) => {
  await completeExpiredSessions(req.db, { userId: req.user.id });
  res.json({ session: sessionResponse(await getActiveSessionForUser(req.db, req.user.id)) });
});

router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  let session = await getSession(req.db, id);
  if (!session) throw notFound('Charging session');
  if (session.userId !== req.user.id && req.user.role !== ROLES.ADMIN) {
    throw forbidden('You can only view your own charging sessions.');
  }
  if (session.status === 'charging') {
    await completeExpiredSessions(req.db, { sessionId: id });
    session = await getSession(req.db, id);
    if (!session) throw notFound('Charging session');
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
