// Create a reservation. OWNER: Berfin.
//
// The checks run in this order (docs/API_CONTRACTS.md):
//   1. only customers may book                                   403
//   2. charger id and times are valid (rules.js)                 400
//   3. the charger exists                                        404
//   4. the station is active                                     409
//   5. the times are inside the opening hours                    400
//   6. the charger works, is not blocked and is not booked       409 SLOT_UNAVAILABLE
//      (this answer also carries the nearest free alternatives, see suggestAlternatives.js)
// Checks 3 to 6 and the INSERT are inside ONE db.write(). The database runs writes one after
// another, so when two customers ask for the same slot at the same moment, the second request
// already sees the first reservation and is refused. That is why double booking is impossible.
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { createNotification } from '../../lib/notifications.js';
import { assertValid } from '../../lib/validate.js';
import { ROLES } from '../../../shared/constants.js';
import { dateOf, nowLocalIso, timeOf } from '../../../shared/time.js';
import {
  getReservation,
  hasOverlappingBlock,
  hasOverlappingReservation,
  insertReservation,
  insertScheduledSession,
} from '../../queries/reservations.js';
import { getCharger, getStation } from '../../queries/stations.js';
import { checkReservationTimes, isInsideOpeningHours } from './rules.js';
import { suggestAlternatives } from './suggestAlternatives.js';

/**
 * 409 for a slot that cannot be booked. The page reacts to the code SLOT_UNAVAILABLE and shows
 * the alternatives from error.details.alternatives.
 */
async function slotUnavailable(db, message, chargerId, startTime, endTime) {
  const alternatives = await suggestAlternatives(db, chargerId, startTime, endTime);
  return conflict(message, { alternatives }, 'SLOT_UNAVAILABLE');
}

export async function createReservation(db, user, body) {
  // 1. Only customers may book.
  if (user.role !== ROLES.CUSTOMER) throw forbidden('Only customers can book a charging slot.');

  // 2. The request itself must be valid.
  const { chargerId, startTime, endTime } = body ?? {};
  const errors = checkReservationTimes(startTime, endTime, nowLocalIso());
  if (!Number.isInteger(chargerId) || chargerId < 1) errors.chargerId = 'Choose a charger.';
  assertValid(errors);

  const reservationId = await db.write(async (tx) => {
    // 3. and 4. The charger must exist and its station must be active.
    const charger = await getCharger(tx, chargerId);
    if (!charger) throw notFound('Charger');
    const station = await getStation(tx, charger.stationId);
    if (station.status !== 'active') throw conflict('This station is not open for bookings.');

    // 5. Inside the opening hours.
    if (!isInsideOpeningHours(station, startTime, endTime)) {
      throw badRequest('Please fix the highlighted fields.', {
        startTime: `Choose a time inside the opening hours (${station.openingTime} to ${station.closingTime}).`,
      });
    }

    // 6. The slot must be bookable. If it is not, the answer includes the nearest free alternatives.
    const refuse = (message) => slotUnavailable(tx, message, chargerId, startTime, endTime);
    if (charger.status !== 'operational') throw await refuse(`Charger ${charger.label} is out of service.`);
    if (await hasOverlappingBlock(tx, chargerId, startTime, endTime)) throw await refuse('The operator has blocked this charger for that time.');
    if (await hasOverlappingReservation(tx, chargerId, startTime, endTime)) throw await refuse('That time is already booked on this charger.');

    // Everything is fine: save the reservation, its charging session and the notification together.
    const id = await insertReservation(tx, { userId: user.id, chargerId, startTime, endTime });
    await insertScheduledSession(tx, id);
    await createNotification(tx, {
      userId: user.id,
      type: 'reservation_confirmed',
      title: 'Reservation confirmed',
      message: `Your slot at ${station.name} (Charger ${charger.label}) on ${dateOf(startTime)} from ${timeOf(startTime)} to ${timeOf(endTime)} is confirmed.`,
      reservationId: id,
    });
    return id;
  });

  return await getReservation(db, reservationId);
}
