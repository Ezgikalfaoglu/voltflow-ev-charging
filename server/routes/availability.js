// Slot availability and alternative suggestions. OWNER: Berfin (branch dev/berfin-ozcelik).
// GET / returns charger and slot states for one station and day.
// GET /suggestions returns the nearest free alternatives for a time the customer asked for.
import { Router } from 'express';
import { badRequest, notFound } from '../lib/errors.js';
import { isValidLocalIso, nowLocalIso, todayLocal } from '../../shared/time.js';
import { SLOT_MINUTES } from '../../shared/constants.js';
import { assertValid, parseId } from '../lib/validate.js';
import { getCharger, getStation, listChargersByStation } from '../queries/stations.js';
import { buildDayGrid } from '../queries/availability.js';
import { checkReservationTimes } from '../services/reservations/rules.js';
import { suggestAlternatives } from '../services/reservations/suggestAlternatives.js';

const router = Router();

router.get('/', async (req, res) => {
  const stationId = parseId(req.query.stationId, 'stationId');
  const date = req.query.date ?? todayLocal();
  if (typeof date !== 'string' || !isValidLocalIso(`${date}T00:00`)) {
    throw badRequest('Choose a valid date.', { date: 'Use the format YYYY-MM-DD.' });
  }
  const station = await getStation(req.db, stationId);
  if (!station || station.status !== 'active') throw notFound('Station');

  const chargers = await buildDayGrid(req.db, station, await listChargersByStation(req.db, stationId), date);
  res.json({
    stationId,
    date,
    slotMinutes: SLOT_MINUTES,
    openingTime: station.openingTime,
    closingTime: station.closingTime,
    chargers,
  });
});

// Example: GET /api/availability/suggestions?chargerId=1&start=2026-12-08T09:00&end=2026-12-08T10:00
router.get('/suggestions', async (req, res) => {
  const chargerId = parseId(req.query.chargerId, 'chargerId');
  const { start, end } = req.query;

  // The requested time must follow the same rules as a reservation (rules.js).
  assertValid(checkReservationTimes(start, end, nowLocalIso()));
  if (!(await getCharger(req.db, chargerId))) throw notFound('Charger');

  res.json({ suggestions: await suggestAlternatives(req.db, chargerId, start, end) });
});

export default router;
