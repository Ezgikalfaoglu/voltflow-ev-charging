// Reservation rules that do not need the database. OWNER: Berfin.
// They only look at the two times of a reservation, so they are easy to test (rules.test.js).
// Times are local text in the format 'YYYY-MM-DDTHH:mm', for example '2026-12-08T10:30'.
import { MAX_RESERVATION_MINUTES, MIN_RESERVATION_MINUTES, SLOT_MINUTES } from '../../../shared/constants.js';
import { dateOf, diffMinutes, isValidLocalIso, timeOf } from '../../../shared/time.js';

/** Slots start on the hour or on the half hour, so the minutes must be 00 or 30. */
function isOnSlotGrid(time) {
  const minutes = Number(time.slice(14, 16));
  return minutes % SLOT_MINUTES === 0;
}

/**
 * Check the start and end time of a new reservation.
 * Returns an object with one message per wrong field. An empty object means the times are fine.
 *   checkReservationTimes('2026-12-08T10:00', '2026-12-08T11:30', '2026-12-07T09:00')   // {}
 *   checkReservationTimes('2026-12-08T10:00', '2026-12-08T10:00', '2026-12-07T09:00')   // { endTime: '...' }
 */
export function checkReservationTimes(startTime, endTime, now) {
  const errors = {};

  // 1. Both times must be real dates in the right format.
  if (!isValidLocalIso(startTime)) errors.startTime = 'Enter a valid start time.';
  if (!isValidLocalIso(endTime)) errors.endTime = 'Enter a valid end time.';
  if (errors.startTime || errors.endTime) return errors;

  // 2. The start must be in the future.
  if (startTime <= now) {
    errors.startTime = 'Choose a start time in the future.';
    return errors;
  }

  // 3. Both times must be on the 30 minute grid.
  if (!isOnSlotGrid(startTime)) errors.startTime = 'Start on the hour or on the half hour.';
  if (!isOnSlotGrid(endTime)) errors.endTime = 'End on the hour or on the half hour.';
  if (errors.startTime || errors.endTime) return errors;

  // 4. The length must be between 30 minutes and 4 hours.
  const minutes = diffMinutes(startTime, endTime);
  if (minutes <= 0) errors.endTime = 'The end time must be after the start time.';
  else if (minutes < MIN_RESERVATION_MINUTES) errors.endTime = `A reservation is at least ${MIN_RESERVATION_MINUTES} minutes long.`;
  else if (minutes > MAX_RESERVATION_MINUTES) errors.endTime = `A reservation can be at most ${MAX_RESERVATION_MINUTES / 60} hours long.`;
  return errors;
}

/** True when the whole reservation is on one day, between the opening and closing time of the station. */
export function isInsideOpeningHours(station, startTime, endTime) {
  const sameDay = dateOf(startTime) === dateOf(endTime);
  const afterOpening = timeOf(startTime) >= station.openingTime;
  const beforeClosing = timeOf(endTime) <= station.closingTime;
  return sameDay && afterOpening && beforeClosing;
}
