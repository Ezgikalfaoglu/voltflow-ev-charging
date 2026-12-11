// Customer dashboard (E7). OWNER: Eda (dev/turkan-eda-ulucay).
// Greeting, headline numbers (this month's energy and spending from completed sessions), a shortcut
// to the session that is charging now, the next reservation and the three latest notifications.
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import Button from '../../components/Button.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import ErrorState from '../../components/ErrorState.jsx';
import LoadingState from '../../components/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import ReservationCard from '../../components/ReservationCard.jsx';
import StatCard from '../../components/StatCard.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { api } from '../../lib/api.js';
import { formatKwh, formatMoney, formatRelative } from '../../lib/format.js';
import { paths } from '../../lib/paths.js';
import { nowLocalIso } from '../../../shared/time.js';

export default function CustomerDashboardPage() {
  const { user } = useAuth();
  const reservations = useAsync(() => api.get('/reservations'), []);
  const sessions = useAsync(() => api.get('/sessions'), []);
  const notifications = useAsync(() => api.get('/notifications'), []);
  const requests = [reservations, sessions, notifications];
  const loading = requests.some((r) => r.loading);
  const error = requests.find((r) => r.error)?.error;
  const reloadAll = () => requests.forEach((r) => r.reload());

  const now = nowLocalIso();
  const month = now.slice(0, 7); // 'YYYY-MM'
  const all = reservations.data?.reservations ?? [];
  const upcoming = all.filter((r) => r.status === 'confirmed' && r.endTime > now).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const mySessions = sessions.data?.sessions ?? [];
  const active = mySessions.find((s) => s.status === 'charging');
  const done = mySessions.filter((s) => s.status === 'completed');
  const thisMonth = done.filter((s) => s.reservationStart.startsWith(month));
  const energy = thisMonth.reduce((sum, s) => sum + s.energyKwh, 0);
  const spent = thisMonth.reduce((sum, s) => sum + s.cost, 0);
  const latest = (notifications.data?.notifications ?? []).slice(0, 3);

  return (
    <>
      <PageHeader
        title={`Welcome back, ${user.name.split(' ')[0]}`}
        subtitle="Here is what is happening with your charging."
        actions={<Button variant="accent" icon="plus" to={paths.availability()}>Book a slot</Button>}
      />
      {loading && !reservations.data && <LoadingState label="Loading your dashboard..." />}
      {error && <ErrorState error={error} onRetry={reloadAll} />}
      {!error && reservations.data && sessions.data && (
        <>
          {active && (
            <section className="card card__body row row--between" style={{ marginBottom: 'var(--space-5)' }} aria-label="Charging now">
              <div>
                <h2>Charging now</h2>
                <p className="muted">
                  {active.stationName} · Charger {active.chargerLabel} · {formatKwh(active.energyKwh)} so far <span className="sim-chip">Simulation</span>
                </p>
              </div>
              <Button variant="accent" icon="bolt" to={paths.chargingSession(active.id)}>
                Open charging page
              </Button>
            </section>
          )}
          <div className="grid grid--4" style={{ marginBottom: 'var(--space-6)' }}>
            <StatCard label="Upcoming reservations" value={upcoming.length} icon="calendar" tone="navy" />
            <StatCard label="Completed sessions" value={done.length} icon="check" />
            <StatCard label="Energy this month" value={formatKwh(energy)} icon="battery" />
            <StatCard label="Spent this month" value={formatMoney(spent)} icon="euro" />
          </div>
          <div className="grid grid--2">
            <section>
              <h2 style={{ marginBottom: 'var(--space-3)' }}>Next reservation</h2>
              {upcoming.length > 0 ? (
                <ReservationCard reservation={upcoming[0]} />
              ) : (
                <div className="card">
                  <EmptyState icon="calendar" title="Nothing booked yet" message="Find a station and reserve a free slot." action={<Button variant="accent" to={paths.stations}>Find a station</Button>} />
                </div>
              )}
            </section>
            <section>
              <h2 style={{ marginBottom: 'var(--space-3)' }}>Latest notifications</h2>
              <div className="card card__body">
                {latest.length === 0 ? (
                  <p className="muted">No notifications yet.</p>
                ) : (
                  <ul className="stack" style={{ listStyle: 'none', padding: 0 }}>
                    {latest.map((n) => (
                      <li key={n.id}>
                        <strong>{n.title}</strong>
                        <div className="muted">{formatRelative(n.createdAt)}</div>
                      </li>
                    ))}
                  </ul>
                )}
                <p style={{ marginTop: 'var(--space-3)' }}>
                  <Link to={paths.notifications}>All notifications</Link>
                </p>
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
