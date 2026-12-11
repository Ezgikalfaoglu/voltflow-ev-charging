// Day view of charger slots with keyboard navigation. OWNER: Berfin.
//
// Props:
//   chargers   array from GET /api/availability: [{ id, label, connectorType, powerKw, status, slots: [{ start, end, state }] }]
//   selected   { chargerId, start, end } | null   highlighted range
//   onSelect   (slot, charger) => void             called when a free slot is activated
//   highlightChargerId  id | null   the charger chosen on the station page ("Find slots"); its row is
//                                   highlighted and the keyboard starts on it
//   interactive  false renders a read-only view
// Slot states: free | booked | blocked | past | unavailable. Only "free" slots can be clicked.
import { useRef, useState } from 'react';
import { timeOf } from '../../shared/time.js';
import Attendant from './Attendant.jsx';

// Pose of a charger's attendant: asleep when the charger is out of service, plugging in when one of
// its slots is selected, waving otherwise. Purely visual.
const poseFor = (charger, hasSelection) =>
  charger.status !== 'operational' ? 'out' : hasSelection ? 'work' : 'idle';

const STATE_LABEL = { free: 'free', booked: 'already booked', blocked: 'blocked by the operator', past: 'in the past', unavailable: 'not available' };
const ARROW_STEPS = {
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
};
const isFree = (slot) => slot.state === 'free';

export default function AvailabilityCalendar({ chargers, selected = null, onSelect, interactive = true, highlightChargerId = null }) {
  const grid = useRef(null);
  const [focused, setFocused] = useState(null);
  if (!chargers?.length) return null;

  const slotCount = chargers[0].slots.length;
  const firstStart = chargers[0].slots[0]?.start;
  // The keyboard starts on the highlighted charger when it has a free slot, otherwise on the first free one.
  const highlightedCharger = chargers.find((charger) => charger.id === highlightChargerId && charger.slots.some(isFree));
  const firstFreeCharger = highlightedCharger ?? chargers.find((charger) => charger.slots.some(isFree));
  const focusedCharger = chargers.find((charger) => charger.id === focused?.chargerId);
  const hasFocusedSlot = focusedCharger?.slots.some((slot) => slot.start === focused.start && isFree(slot));
  const tabStop = hasFocusedSlot ? focused : {
    chargerId: firstFreeCharger?.id,
    start: firstFreeCharger?.slots.find(isFree)?.start,
  };

  // Hour labels above the grid: two 30-minute slots per label.
  const hourLabels = [];
  for (let i = 0; i < slotCount; i += 2) hourLabels.push(timeOf(chargers[0].slots[i].start));

  const isSelected = (charger, slot) =>
    Boolean(selected && selected.chargerId === charger.id && slot.start >= selected.start && slot.end <= selected.end);

  function moveFocus(event, row, column) {
    const step = ARROW_STEPS[event.key];
    if (!step) return;
    event.preventDefault();

    const [rowStep, columnStep] = step;
    let nextRow = row + rowStep;
    let nextColumn = column + columnStep;
    while (chargers[nextRow]?.slots[nextColumn]) {
      if (isFree(chargers[nextRow].slots[nextColumn])) {
        const button = grid.current?.querySelector(`[data-slot-row="${nextRow}"][data-slot-column="${nextColumn}"]`);
        button?.focus({ preventScroll: true });
        button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        return;
      }
      nextRow += rowStep;
      nextColumn += columnStep;
    }
  }

  return (
    <div className="availability-calendar" role="group" aria-label="Charger availability for the selected day">
      <div className="avail avail__grid" ref={grid}>
        {firstStart && (
          <div className="avail__hours" aria-hidden="true">
            {hourLabels.map((label) => (
              <div key={label} className="avail__hour">
                {label}
              </div>
            ))}
          </div>
        )}
        {chargers.map((charger, index) => (
          <div key={charger.id} className={`avail__row ${charger.id === highlightChargerId ? 'avail__row--highlighted' : ''}`}>
            <div className="avail__label">
              <div className="avail__who">
                <Attendant pose={poseFor(charger, selected?.chargerId === charger.id)} look={index} delay={-index * 0.5} />
              </div>
              <div>
                <strong>Charger {charger.label}</strong>
                <span>
                  {charger.connectorType} · {charger.powerKw} kW
                </span>
                {charger.id === highlightChargerId && <span className="avail__chosen">Your chosen charger</span>}
              </div>
            </div>
            {charger.slots.map((slot, column) => {
              const chosen = isSelected(charger, slot);
              const clickable = interactive && isFree(slot);
              const isTabStop = tabStop.chargerId === charger.id && tabStop.start === slot.start;
              return (
                <button
                  key={slot.start}
                  type="button"
                  className={`slot slot--${slot.state} ${chosen ? 'slot--selected' : ''}`}
                  disabled={!clickable}
                  tabIndex={clickable && isTabStop ? 0 : -1}
                  data-slot-row={index}
                  data-slot-column={column}
                  aria-pressed={chosen}
                  aria-label={`Charger ${charger.label}, ${timeOf(slot.start)} to ${timeOf(slot.end)}, ${STATE_LABEL[slot.state]}`}
                  title={`${timeOf(slot.start)} to ${timeOf(slot.end)} · ${STATE_LABEL[slot.state]}`}
                  onFocus={() => setFocused({ chargerId: charger.id, start: slot.start })}
                  onKeyDown={(event) => moveFocus(event, index, column)}
                  onClick={() => onSelect?.(slot, charger)}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="avail__legend" aria-hidden="true">
        <span><i style={{ background: 'var(--slot-free)', borderColor: 'var(--slot-free-border)' }} /> Free</span>
        <span><i className="is-selected" /> Selected</span>
        <span><i className="is-booked" /> Booked</span>
        <span><i style={{ background: 'var(--slot-blocked)', borderColor: 'var(--warning)' }} /> Blocked</span>
        <span><i style={{ background: 'var(--slot-past)', borderColor: 'var(--grey-200)' }} /> Past</span>
        <span><i className="is-out" /> Not available</span>
      </div>
    </div>
  );
}
