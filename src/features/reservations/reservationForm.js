// Helpers for the reservation form (plain JavaScript, no React). OWNER: Berfin.
// The form keeps five text values: stationId, chargerId, date ('YYYY-MM-DD'), startTime and
// endTime ('HH:mm'). These checks give quick feedback; the server checks everything again.
import { MAX_RESERVATION_MINUTES, MIN_RESERVATION_MINUTES, SLOT_MINUTES } from '../../../shared/constants.js';
import { addMinutes, combine, dateOf, diffMinutes, timeOf } from '../../../shared/time.js';

/** The form values that come from the URL (the availability page sends station, charger, start, end). */
export function valuesFromUrl(params) {
  const start = params.get('start');
  const end = params.get('end');
  return {
    stationId: params.get('station') ?? '',
    chargerId: params.get('charger') ?? '',
    date: start ? dateOf(start) : '',
    startTime: start ? timeOf(start) : '',
    endTime: end ? timeOf(end) : '',
  };
}

/** Every half hour between two times: halfHourTimes('07:00', '08:30') -> ['07:00', '07:30', '08:00', '08:30'] */
export function halfHourTimes(from, to) {
  const anyDay = '2000-01-01';
  const last = combine(anyDay, to);
  const times = [];
  let current = combine(anyDay, from);
  while (current <= last) {
    times.push(timeOf(current));
    current = addMinutes(current, SLOT_MINUTES);
  }
  return times;
}

/** End times the customer may choose: after the start and at most 4 hours later. */
export function endTimesFor(times, startTime) {
  if (!startTime) return times.slice(1);
  const anyDay = '2000-01-01';
  return times.filter((time) => {
    const minutes = diffMinutes(combine(anyDay, startTime), combine(anyDay, time));
    return minutes >= MIN_RESERVATION_MINUTES && minutes <= MAX_RESERVATION_MINUTES;
  });
}

/**
 * Check the form. Returns one message per wrong field; an empty object means the form is fine.
 * `now` is the current local time ('YYYY-MM-DDTHH:mm').
 */
export function checkReservationForm(values, now) {
  const errors = {};
  if (!values.stationId) errors.stationId = 'Choose a station.';
  if (!values.chargerId) errors.chargerId = 'Choose a charger.';
  if (!values.date) errors.date = 'Choose a date.';
  if (!values.startTime) errors.startTime = 'Choose a start time.';
  if (!values.endTime) errors.endTime = 'Choose an end time.';
  if (!values.date || !values.startTime || !values.endTime) return errors;

  const start = combine(values.date, values.startTime);
  const end = combine(values.date, values.endTime);
  const minutes = diffMinutes(start, end);
  if (start <= now) errors.startTime = 'Choose a start time in the future.';
  else if (minutes <= 0) errors.endTime = 'The end time must be after the start time.';
  else if (minutes < MIN_RESERVATION_MINUTES) errors.endTime = `A reservation is at least ${MIN_RESERVATION_MINUTES} minutes long.`;
  else if (minutes > MAX_RESERVATION_MINUTES) errors.endTime = `A reservation can be at most ${MAX_RESERVATION_MINUTES / 60} hours long.`;
  return errors;
}
