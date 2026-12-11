// Alternative slots for a time that cannot be booked. OWNER: Berfin.
//
// How it works: we start at the requested time and walk away from it in steps of 30 minutes:
// the same time, 30 minutes later, 30 minutes earlier, 60 minutes later, 60 minutes earlier...
// At every step we try the requested charger first and then the other working chargers of the
// same station that have the same connector. Every window that can be booked is added to the
// list. Because we walk from near to far, the list is already sorted by distance, and we stop
// as soon as we have enough.
import { SLOT_MINUTES } from '../../../shared/constants.js';
import { addMinutes, diffMinutes, nowLocalIso } from '../../../shared/time.js';
import { hasOverlappingBlock, hasOverlappingReservation } from '../../queries/reservations.js';
import { getCharger, getStation, listChargersByStation } from '../../queries/stations.js';
import { isInsideOpeningHours } from './rules.js';

const DEFAULT_LIMIT = 5;
const MINUTES_PER_DAY = 24 * 60; // a reservation stays on one day, so we never walk further than this

/** The chargers we may suggest: working, same connector, and the requested charger first. */
async function chargersToTry(db, requested) {
  const usable = (await listChargersByStation(db, requested.stationId)).filter(
    (charger) => charger.status === 'operational' && charger.connectorType === requested.connectorType
  );
  const same = usable.filter((charger) => charger.id === requested.id);
  const others = usable.filter((charger) => charger.id !== requested.id);
  return [...same, ...others];
}

/** The same rules as booking: in the future, inside the opening hours, not blocked, not booked. */
async function canBeBooked(db, station, charger, start, end, now) {
  if (start <= now) return false;
  if (!isInsideOpeningHours(station, start, end)) return false;
  if (await hasOverlappingBlock(db, charger.id, start, end)) return false;
  if (await hasOverlappingReservation(db, charger.id, start, end)) return false;
  return true;
}

/**
 * The nearest free windows of the same length as the requested one.
 * Returns [{ chargerId, chargerLabel, start, end }], nearest first, at most `limit` items.
 */
export async function suggestAlternatives(db, chargerId, startTime, endTime, limit = DEFAULT_LIMIT) {
  const requested = await getCharger(db, chargerId);
  if (!requested) return [];
  const station = await getStation(db, requested.stationId);
  if (station.status !== 'active') return [];

  const chargers = await chargersToTry(db, requested);
  const length = diffMinutes(startTime, endTime);
  const now = nowLocalIso();
  const suggestions = [];

  for (let distance = 0; distance <= MINUTES_PER_DAY; distance += SLOT_MINUTES) {
    // At distance 0 there is only one time to try; after that one later and one earlier.
    const shifts = distance === 0 ? [0] : [distance, -distance];
    for (const shift of shifts) {
      const start = addMinutes(startTime, shift);
      const end = addMinutes(start, length);
      for (const charger of chargers) {
        if (suggestions.length === limit) return suggestions;
        if (await canBeBooked(db, station, charger, start, end, now)) {
          suggestions.push({ chargerId: charger.id, chargerLabel: charger.label, start, end });
        }
      }
    }
  }
  return suggestions;
}
