// Admin analytics. OWNER: Eda (branch dev/turkan-eda-ulucay). Mounted at /api/admin/analytics.
// GET /summary: headline numbers, reservations per day and the sessions charging now (dashboard).
// GET /usage?from=&to=: usage per station and charger, utilisation %, peak hours and energy and
//   revenue per day for the Usage Statistics page (E5). Without dates: the last 30 days.
import { Router } from 'express';
import { badRequest } from '../lib/errors.js';
import { assertValid } from '../lib/validate.js';
import { chargingNow, getSummary, reservationsPerDay, usageReport } from '../queries/analytics.js';
import { addDays, todayLocal } from '../../shared/time.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 366;

const router = Router();

router.get('/summary', async (req, res) => {
  res.json({
    summary: await getSummary(req.db),
    reservationsPerDay: await reservationsPerDay(req.db, 14),
    chargingNow: await chargingNow(req.db),
  });
});

router.get('/usage', async (req, res) => {
  const to = req.query.to || todayLocal();
  const from = req.query.from || addDays(to, -29);
  const errors = {};
  if (!DATE.test(from)) errors.from = 'Use the format YYYY-MM-DD.';
  if (!DATE.test(to)) errors.to = 'Use the format YYYY-MM-DD.';
  assertValid(errors);
  if (from > to) throw badRequest('The start date cannot be later than the end date.', { from: 'The start date cannot be later than the end date.' });
  if (addDays(from, MAX_DAYS - 1) < to) {
    throw badRequest(`Choose at most ${MAX_DAYS} days.`, { to: `At most ${MAX_DAYS} days after the start date.` });
  }
  res.json(await usageReport(req.db, from, to));
});

export default router;
