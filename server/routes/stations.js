// Customer-facing station directory and detail reads. OWNER: Melike (branch dev/melike-sahin).
import { Router } from 'express';
import { badRequest, notFound } from '../lib/errors.js';
import { parseId } from '../lib/validate.js';
import { CONNECTOR_TYPES } from '../../shared/constants.js';
import { nowLocalIso } from '../../shared/time.js';
import { buildDayGrid } from '../queries/availability.js';
import { getStation, listActiveStations, listChargersByStation } from '../queries/stations.js';

const router = Router();

const SORT_OPTIONS = new Set(['name', 'power', 'price', 'availability']);

function readOptionalText(query, key, maxLength = 100) {
  if (!Object.hasOwn(query, key)) return undefined;
  const value = query[key];
  if (typeof value !== 'string') {
    throw badRequest(`"${key}" must be a single text value.`, { [key]: 'Enter one value.' });
  }
  const text = value.trim();
  if (!text) return undefined;
  if (text.length > maxLength) {
    throw badRequest(`"${key}" is too long.`, { [key]: `Use at most ${maxLength} characters.` });
  }
  return text;
}

function parseFilters(query) {
  const q = readOptionalText(query, 'q');
  const city = readOptionalText(query, 'city');
  const connector = readOptionalText(query, 'connector', 20);
  const minPowerText = readOptionalText(query, 'minPower', 20);
  const sort = readOptionalText(query, 'sort', 20);

  if (connector && !CONNECTOR_TYPES.includes(connector)) {
    throw badRequest('Choose a supported connector type.', { connector: `Use one of: ${CONNECTOR_TYPES.join(', ')}.` });
  }
  let minPower;
  if (minPowerText !== undefined) {
    minPower = Number(minPowerText);
    if (!Number.isFinite(minPower) || minPower < 0) {
      throw badRequest('Minimum power must be a non-negative number.', { minPower: 'Enter a valid minimum power in kW.' });
    }
  }
  if (sort && !SORT_OPTIONS.has(sort)) {
    throw badRequest('Choose a supported station sort order.', { sort: `Use one of: ${[...SORT_OPTIONS].join(', ')}.` });
  }

  const availabilityValues = ['available', 'availability']
    .filter((key) => Object.hasOwn(query, key))
    .map((key) => {
      const value = query[key];
      if (typeof value !== 'string' || !['1', '0', 'true', 'false'].includes(value.toLowerCase())) {
        throw badRequest('Availability must be true or false.', { [key]: 'Use 1 or 0.' });
      }
      return value === '1' || value.toLowerCase() === 'true';
    });
  if (availabilityValues.length > 1 && availabilityValues.some((value) => value !== availabilityValues[0])) {
    throw badRequest('Use either "available" or "availability", not conflicting values.', { availability: 'Conflicting values.' });
  }

  return { q, city, connector, minPower, sort, available: availabilityValues[0] ?? false };
}

async function chargersWithCurrentAvailability(db, station, chargers, date, now) {
  const dayGrid = await buildDayGrid(db, station, chargers, date);
  const currentTime = now.slice(11, 16);
  if (currentTime < station.openingTime || currentTime >= station.closingTime) {
    return chargers.map((charger) => ({ ...charger, availableNow: false }));
  }

  // buildDayGrid marks every slot already in progress as "past". Keep its slot boundaries,
  // opening-hours and charger-status rules, then check current reservation/block overlaps below.
  const currentGrid = dayGrid.filter((charger) => {
    const slot = charger.slots.find(({ start, end }) => start <= now && now < end);
    return charger.status === 'operational' && slot && slot.state !== 'unavailable';
  });
  if (currentGrid.length === 0) return chargers.map((charger) => ({ ...charger, availableNow: false }));

  const activeState = await db.all(
    `SELECT c.id,
            EXISTS (
              SELECT 1 FROM reservations r
               WHERE r.charger_id = c.id AND r.status = 'confirmed'
                 AND r.start_time <= ? AND r.end_time > ?
            ) AS reserved_now,
            EXISTS (
              SELECT 1 FROM availability_blocks b
               WHERE b.charger_id = c.id AND b.start_time <= ? AND b.end_time > ?
            ) AS blocked_now
       FROM chargers c
      WHERE c.station_id = ?`,
    [now, now, now, now, station.id]
  );
  const busyIds = new Set(activeState
    .filter((charger) => charger.reserved_now || charger.blocked_now)
    .map((charger) => charger.id));
  const eligibleIds = new Set(currentGrid.map((charger) => charger.id));
  return chargers.map((charger) => ({
    ...charger,
    availableNow: eligibleIds.has(charger.id) && !busyIds.has(charger.id),
  }));
}

router.get('/', async (req, res) => {
  const filters = parseFilters(req.query);
  const listed = await listActiveStations(req.db, filters);
  const now = nowLocalIso();
  const today = now.slice(0, 10);
  let stations = await Promise.all(
    listed.map(async (station) => {
      const chargers = await listChargersByStation(req.db, station.id);
      const currentChargers = await chargersWithCurrentAvailability(req.db, station, chargers, today, now);
      const availableNowCount = currentChargers.filter((charger) => charger.availableNow).length;
      return { ...station, availableNowCount };
    })
  );

  if (filters.available) stations = stations.filter((station) => station.availableNowCount > 0);
  if (filters.sort === 'availability') {
    stations.sort((a, b) => b.availableNowCount - a.availableNowCount || a.name.localeCompare(b.name));
  }
  res.json({ stations });
});

router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const station = await getStation(req.db, id);
  if (!station || station.status !== 'active') throw notFound('Station');
  const now = nowLocalIso();
  const chargers = await chargersWithCurrentAvailability(
    req.db,
    station,
    await listChargersByStation(req.db, id),
    now.slice(0, 10),
    now
  );
  res.json({ station: { ...station, chargers } });
});

export default router;
