// Administrator dashboard (E7). OWNER: Eda (dev/turkan-eda-ulucay).
// Headline numbers, the sessions charging now, the chargers that need attention (maintenance or
// offline) and reservations per day. The page refreshes itself every 30 seconds; the interval is
// cleared when the page is left. All charging is simulated.
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import BarChart from '../../../components/BarChart.jsx';
import Button from '../../../components/Button.jsx';
import DataTable from '../../../components/DataTable.jsx';
import ErrorState from '../../../components/ErrorState.jsx';
import LoadingState from '../../../components/LoadingState.jsx';
import PageHeader from '../../../components/PageHeader.jsx';
import StatCard from '../../../components/StatCard.jsx';
import { StatusBadge } from '../../../components/Badge.jsx';
import { useAsync } from '../../../hooks/useAsync.js';
import { api } from '../../../lib/api.js';
import { formatKwh, formatMoney } from '../../../lib/format.js';
import { paths } from '../../../lib/paths.js';

const REFRESH_MS = 30000;

const CHARGING_COLUMNS = [
  { key: 'customerName', header: 'Customer' },
  { key: 'stationName', header: 'Station' },
  { key: 'chargerLabel', header: 'Charger' },
  { key: 'reservationEnd', header: 'Until', render: (s) => s.reservationEnd.slice(11, 16) },
];

const ATTENTION_COLUMNS = [
  { key: 'stationName', header: 'Station' },
  { key: 'label', header: 'Charger' },
  { key: 'status', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
];

export default function AdminDashboardPage() {
  const overview = useAsync(() => api.get('/admin/analytics/summary'), []);
  const chargers = useAsync(() => api.get('/admin/chargers'), []);
  const { data, error } = overview;
  const s = data?.summary;
  const attention = (chargers.data?.chargers ?? []).filter((c) => c.status !== 'operational');

  const reloadAll = () => {
    overview.reload();
    chargers.reload();
  };

  // Auto refresh every 30 seconds. The cleanup clears the interval when the page is left.
  useEffect(() => {
    const id = setInterval(reloadAll, REFRESH_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <PageHeader
        title="Administration"
        subtitle="Overview of the whole charging network. Refreshes every 30 seconds."
        actions={
          <Button variant="secondary" icon="refresh" onClick={reloadAll} loading={overview.loading && Boolean(data)}>
            Refresh
          </Button>
        }
      />
      {!data && overview.loading && <LoadingState label="Loading overview..." />}
      {error && <ErrorState error={error} onRetry={reloadAll} />}
      {s && (
        <>
          <div className="grid grid--4" style={{ marginBottom: 'var(--space-6)' }}>
            <StatCard label="Active stations" value={s.stations} icon="pin" tone="navy" />
            <StatCard label="Chargers ready" value={`${s.operationalChargers} / ${s.chargers}`} icon="plug" />
            <StatCard label="Reservations today" value={s.reservationsToday} icon="calendar" />
            <StatCard label="Charging now" value={s.activeSessions} icon="bolt" hint="Simulated sessions" />
            <StatCard label="Customers" value={s.customers} icon="user" />
            <StatCard label="Upcoming reservations" value={s.upcomingReservations} icon="clock" />
            <StatCard label="Energy delivered" value={formatKwh(s.energyKwh)} icon="battery" />
            <StatCard label="Revenue" value={formatMoney(s.revenue)} icon="euro" />
          </div>

          <div className="grid grid--2" style={{ marginBottom: 'var(--space-6)' }}>
            <section>
              <h2 style={{ marginBottom: 'var(--space-3)' }}>Charging now</h2>
              <DataTable columns={CHARGING_COLUMNS} rows={data.chargingNow} caption="Sessions charging now" emptyMessage="No simulated session is charging right now." pageSize={5} />
            </section>
            <section>
              <h2 style={{ marginBottom: 'var(--space-3)' }}>Chargers that need attention</h2>
              <DataTable columns={ATTENTION_COLUMNS} rows={attention} caption="Chargers in maintenance or offline" emptyMessage="All chargers are operational." pageSize={5} />
              <p className="muted" style={{ marginTop: 'var(--space-2)' }}>
                <Link to={paths.admin.chargers}>Manage chargers</Link>
              </p>
            </section>
          </div>

          <section className="card card__body">
            <h2 style={{ marginBottom: 'var(--space-3)' }}>Reservations per day (last 14 days)</h2>
            <BarChart
              data={data.reservationsPerDay.map((d) => ({ label: d.day.slice(5), value: d.count }))}
              ariaLabel="Bar chart of reservations per day for the last 14 days"
              tickEvery={2}
            />
          </section>
        </>
      )}
    </>
  );
}
