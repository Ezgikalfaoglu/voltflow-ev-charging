// Summary card shown when a simulated charging session has finished (E6). OWNER: Eda (dev/turkan-eda-ulucay).
// Props:
//   session          the completed session from the API ({ stationName, chargerLabel, energyKwh, cost, startedAt, endedAt })
//   durationMinutes  simulated duration from the last progress answer; when missing, the real time
//                    between startedAt and endedAt is shown instead
// Example:
//   <SessionSummary session={finished} durationMinutes={42} />
import { formatDateTime, formatDuration, formatKwh, formatMoney, durationBetween } from '../../lib/format.js';

export default function SessionSummary({ session, durationMinutes }) {
  let duration = '-';
  if (durationMinutes != null) duration = formatDuration(durationMinutes);
  else if (session.startedAt && session.endedAt) duration = durationBetween(session.startedAt, session.endedAt);
  return (
    <section className="card card__body stack" aria-label="Charging summary" style={{ marginBottom: 'var(--space-5)' }}>
      <div className="row">
        <h2>Charging finished</h2>
        <span className="sim-chip">Simulation</span>
      </div>
      <p className="muted">
        {session.stationName} · Charger {session.chargerLabel}
        {session.endedAt && ` · ended ${formatDateTime(session.endedAt)}`}
      </p>
      <div className="charge__metrics">
        <div className="charge__metric">
          <span>Energy delivered</span>
          <strong>{formatKwh(session.energyKwh)}</strong>
        </div>
        <div className="charge__metric">
          <span>Total cost</span>
          <strong>{formatMoney(session.cost)}</strong>
        </div>
        <div className="charge__metric">
          <span>Duration</span>
          <strong>{duration}</strong>
        </div>
      </div>
      <p className="charge__note">Simulated values for demonstration. No vehicle or charger hardware was connected.</p>
    </section>
  );
}