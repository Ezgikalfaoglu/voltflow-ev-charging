// Browse a station's availability by day and pick a charging range. OWNER: Berfin.
// Reads station, date and charger from the URL and passes the chosen range to the reservation form.
// The station page sends ?station=1&charger=2 ("Find slots"): that charger's row is highlighted.
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import AvailabilityCalendar from '../../components/AvailabilityCalendar.jsx';
import Button from '../../components/Button.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import ErrorState from '../../components/ErrorState.jsx';
import Input from '../../components/Input.jsx';
import LoadingState from '../../components/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import Select from '../../components/Select.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { api, qs } from '../../lib/api.js';
import { durationBetween, formatPrice, formatTimeRange } from '../../lib/format.js';
import { paths } from '../../lib/paths.js';
import { MAX_RESERVATION_MINUTES, SLOT_MINUTES } from '../../../shared/constants.js';
import { diffMinutes, isValidLocalIso, nowLocalIso, todayLocal } from '../../../shared/time.js';
import DayNavigator from './DayNavigator.jsx';
import './availability.css';

export default function SlotAvailabilityPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [selection, setSelection] = useState(null);

  const stationId = params.get('station') ?? '';
  const chargerParam = params.get('charger') ?? '';
  const requestedDate = params.get('date');
  const date = requestedDate && isValidLocalIso(`${requestedDate}T00:00`) ? requestedDate : todayLocal();
  const calendarKey = `${stationId}:${date}`;
  const selected = selection?.calendarKey === calendarKey ? selection : null;

  const stations = useAsync(() => api.get('/stations'), []);
  const grid = useAsync(() => (stationId ? api.get(`/availability${qs({ stationId, date })}`) : Promise.resolve(null)), [stationId, date]);
  const stationOptions = (stations.data?.stations ?? []).map(({ id, name, city }) => ({
    value: String(id),
    label: `${name} (${city})`,
  }));
  const calendar = grid.data?.stationId === Number(stationId) && grid.data?.date === date ? grid.data : null;
  const calendarReady = calendar && !grid.loading && !grid.error;
  const hasSlots = calendar?.chargers.some((charger) => charger.slots.length > 0);
  const selectedCharger = calendar?.chargers.find((charger) => charger.id === selected?.chargerId);
  // Highlight only a charger that really belongs to this station.
  const highlightedCharger = calendar?.chargers.find((charger) => String(charger.id) === chargerParam);

  // Change station or date in the URL. The highlighted charger stays while the station stays the same.
  const update = (changes) => {
    setSelection(null);
    const next = { station: stationId, date, ...changes };
    if (chargerParam && next.station === stationId) next.charger = chargerParam;
    setParams(next);
  };

  const refreshExpiredSelection = () => {
    setSelection(null);
    grid.reload();
    toast.warning('That slot has already started. Choose a future time.');
  };

  // Range selection works with two clicks on the same charger:
  //   first click   chooses the start slot (awaitingEnd: true)
  //   second click  chooses the end slot and completes the range (awaitingEnd: false)

  // First click: remember this one slot and wait for the end slot.
  const startSelection = (slot, charger) => {
    setSelection({ calendarKey, chargerId: charger.id, start: slot.start, end: slot.end, awaitingEnd: true });
  };

  // Second click: the range goes from the earlier slot to the later one (the order of the clicks does not matter).
  const finishSelection = (slot, charger) => {
    const start = slot.start < selected.start ? slot.start : selected.start;
    const end = slot.end > selected.end ? slot.end : selected.end;
    const duration = diffMinutes(start, end);
    if (duration > MAX_RESERVATION_MINUTES) {
      toast.warning('Choose a range of up to 4 hours.');
      return;
    }

    const slotsInRange = charger.slots.filter((candidate) => start <= candidate.start && candidate.end <= end);
    const noSlotMissing = slotsInRange.length * SLOT_MINUTES === duration;
    const allFree = slotsInRange.every((candidate) => candidate.state === 'free');
    if (!noSlotMissing || !allFree) {
      toast.warning('Every slot in the range must be free. Choose another end time.');
      return;
    }
    setSelection({ calendarKey, chargerId: charger.id, start, end, awaitingEnd: false });
  };

  const handleSelect = (slot, charger) => {
    const now = nowLocalIso();
    // The page may have been open for a while: the clicked slot can be in the past by now.
    if (slot.start <= now) {
      refreshExpiredSelection();
      return;
    }

    const waitingForEnd = selected?.awaitingEnd && selected.chargerId === charger.id && selected.start > now;
    if (waitingForEnd) finishSelection(slot, charger);
    else startSelection(slot, charger);
  };

  const goReserve = () => {
    if (!selected || !selectedCharger) return;
    if (selected.start <= nowLocalIso()) {
      refreshExpiredSelection();
      return;
    }
    navigate(paths.newReservation(qs({ station: stationId, charger: selected.chargerId, start: selected.start, end: selected.end })));
  };

  return (
    <>
      <PageHeader title="Slot availability" subtitle="Pick a station and a day to see available charging times." />

      <div className="filters availability-filters">
        <Select
          label="Station"
          name="station"
          value={stationId}
          onChange={(event) => update({ station: event.target.value })}
          options={stationOptions}
          placeholder="Choose a station"
          disabled={stations.loading}
        />
        <Input
          label="Date"
          name="date"
          type="date"
          value={date}
          onChange={(event) => event.target.value && update({ date: event.target.value })}
        />
        <DayNavigator date={date} onChange={(nextDate) => update({ date: nextDate })} />
      </div>

      {stations.error && <ErrorState error={stations.error} onRetry={stations.reload} />}
      {!stationId && stations.loading && <LoadingState label="Loading stations..." />}
      {!stationId && !stations.loading && !stations.error && (
        <div className="card">
          <EmptyState
            icon="pin"
            title={stationOptions.length ? 'Choose a station' : 'No stations available'}
            message={stationOptions.length ? 'Select a station above to see its chargers and time slots.' : 'No active stations are listed right now.'}
          />
        </div>
      )}
      {stationId && (grid.loading || (!calendar && !grid.error)) && <LoadingState label="Loading availability..." />}
      {stationId && grid.error && <ErrorState error={grid.error} onRetry={grid.reload} />}
      {calendarReady && !hasSlots && (
        <div className="card">
          <EmptyState icon="calendar" title="No charging slots" message="Choose another station or day." />
        </div>
      )}
      {calendarReady && hasSlots && (
        <section className="card card__body stack" aria-label="Availability calendar">
          <p className="muted small">
            Choose a free slot, then another on the same charger to extend the time. Use the arrow keys and Enter to select by keyboard.
          </p>
          {highlightedCharger && (
            <p className="small">Showing the slots of <strong>Charger {highlightedCharger.label}</strong>, chosen on the station page. Other chargers are listed too.</p>
          )}
          <AvailabilityCalendar
            key={calendarKey}
            chargers={calendar.chargers}
            selected={selected}
            onSelect={handleSelect}
            highlightChargerId={highlightedCharger?.id ?? null}
          />
          <div className="row row--between">
            <div aria-live="polite">
              {selected && selectedCharger ? (
                <>
                  <p><strong>{formatTimeRange(selected.start, selected.end)}</strong></p>
                  <p className="muted small">
                    Charger {selectedCharger.label} · {durationBetween(selected.start, selected.end)} · {formatPrice(selectedCharger.pricePerKwh)}
                  </p>
                </>
              ) : <p className="muted">No slot selected yet.</p>}
            </div>
            <Button variant="accent" icon="calendar" onClick={goReserve} disabled={!selectedCharger}>
              Reserve this slot
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
