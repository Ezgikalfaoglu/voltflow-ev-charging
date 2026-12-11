// Slot availability. OWNER: Berfin.
// Uses the station's opening hours, charger status, bookings and operator blocks for one day.
import { SLOT_MINUTES } from '../../shared/constants.js';
import { addDays, combine, nowLocalIso, overlaps } from '../../shared/time.js';
import { camelRows } from '../lib/rows.js';

/** Slot states used by the API and the AvailabilityCalendar component. */
export const SLOT_STATES = ['free', 'booked', 'blocked', 'past', 'unavailable'];

const MINUTES_PER_DAY = 24 * 60;

function slotTime(date, minute) {
  const hours = String(Math.floor(minute / 60)).padStart(2, '0');
  const minutes = String(minute % 60).padStart(2, '0');
  return combine(date, `${hours}:${minutes}`);
}

export async function buildDayGrid(db, station, chargers, date) {
  const dayStart = combine(date, '00:00');
  const dayEnd = combine(addDays(date, 1), '00:00');
  const reservations = await db.all(
    `SELECT r.charger_id, r.start_time, r.end_time
       FROM reservations r JOIN chargers c ON c.id = r.charger_id
      WHERE c.station_id = ? AND r.status = 'confirmed' AND r.start_time < ? AND r.end_time > ?`,
    [station.id, dayEnd, dayStart]
  );
  const blocks = await db.all(
    `SELECT b.charger_id, b.start_time, b.end_time
       FROM availability_blocks b JOIN chargers c ON c.id = b.charger_id
      WHERE c.station_id = ? AND b.start_time < ? AND b.end_time > ?`,
    [station.id, dayEnd, dayStart]
  );

  const opening = combine(date, station.openingTime);
  const closing = combine(date, station.closingTime);
  const now = nowLocalIso();
  const slots = [];
  for (let minute = 0; minute < MINUTES_PER_DAY; minute += SLOT_MINUTES) {
    const start = slotTime(date, minute);
    const endMinute = minute + SLOT_MINUTES;
    const end = endMinute === MINUTES_PER_DAY ? dayEnd : slotTime(date, endMinute);
    if (overlaps(start, end, opening, closing)) slots.push({ start, end });
  }

  return chargers.map((charger) => {
    const chargerReservations = reservations.filter((row) => row.charger_id === charger.id);
    const chargerBlocks = blocks.filter((row) => row.charger_id === charger.id);
    return {
      id: charger.id,
      label: charger.label,
      connectorType: charger.connectorType,
      powerKw: charger.powerKw,
      status: charger.status,
      pricePerKwh: charger.pricePerKwh,
      slots: slots.map(({ start, end }) => {
        const intersects = (row) => overlaps(start, end, row.start_time, row.end_time);
        let state = 'free';
        if (charger.status !== 'operational' || start < opening || end > closing) state = 'unavailable';
        else if (start <= now) state = 'past';
        else if (chargerBlocks.some(intersects)) state = 'blocked';
        else if (chargerReservations.some(intersects)) state = 'booked';
        return { start, end, state };
      }),
    };
  });
}

export const listBlocksForCharger = async (db, chargerId) =>
  camelRows(await db.all('SELECT * FROM availability_blocks WHERE charger_id = ? ORDER BY start_time', [chargerId]));
