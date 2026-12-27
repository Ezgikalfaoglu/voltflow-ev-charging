// Usage statistics (E5). OWNER: Eda (dev/turkan-eda-ulucay).
// The admin picks a date range (default: the last 30 days) and sees, from GET /admin/analytics/usage:
// totals for the range, usage per station (utilisation %), busiest hours, revenue per day and
// usage per charger. The station table can be downloaded as a CSV file.
import { useState } from 'react';
import BarChart from '../../../components/BarChart.jsx';
import Button from '../../../components/Button.jsx';
import DataTable from '../../../components/DataTable.jsx';
import ErrorState from '../../../components/ErrorState.jsx';
import Input from '../../../components/Input.jsx';
import LoadingState from '../../../components/LoadingState.jsx';
import PageHeader from '../../../components/PageHeader.jsx';
import StatCard from '../../../components/StatCard.jsx';
import { useAsync } from '../../../hooks/useAsync.js';
import { api, qs } from '../../../lib/api.js';
import { formatKwh, formatMoney } from '../../../lib/format.js';
import { addDays, todayLocal } from '../../../../shared/time.js';
import { downloadCsv, toCsv } from './usageCsv.js';
import { rangeError } from './usageRange.js';

const STATION_COLUMNS = [
  { key: 'name', header: 'Station', sortable: true },
  { key: 'reservations', header: 'Reservations', numeric: true, sortable: true },
  { key: 'energyKwh', header: 'Energy', numeric: true, sortable: true, render: (s) => formatKwh(s.energyKwh) },
  { key: 'revenue', header: 'Revenue', numeric: true, sortable: true, render: (s) => formatMoney(s.revenue) },
  { key: 'utilisationPct', header: 'Utilisation', numeric: true, sortable: true, render: (s) => `${s.utilisationPct}%` },
];

const CHARGER_COLUMNS = [
  { key: 'stationName', header: 'Station', sortable: true },
  { key: 'label', header: 'Charger' },
  { key: 'reservations', header: 'Reservations', numeric: true, sortable: true },
  { key: 'energyKwh', header: 'Energy', numeric: true, sortable: true, render: (c) => formatKwh(c.energyKwh) },
  { key: 'utilisationPct', header: 'Utilisation', numeric: true, sortable: true, render: (c) => `${c.utilisationPct}%` },
];

const CSV_COLUMNS = [
  { key: 'name', header: 'Station' },
  { key: 'reservations', header: 'Reservations' },
  { key: 'energyKwh', header: 'Energy (kWh)' },
  { key: 'revenue', header: 'Revenue (EUR)' },
  { key: 'utilisationPct', header: 'Utilisation (%)' },
];

export default function UsageStatisticsPage() {
  const [range, setRange] = useState(() => ({ from: addDays(todayLocal(), -29), to: todayLocal() }));
  // A start date after the end date is refused here with a message, and no request is sent (SS-02).
  const fromError = rangeError(range);
  const { data, error, loading, reload } = useAsync(
    () => (fromError ? Promise.resolve(null) : api.get(`/admin/analytics/usage${qs(range)}`)),
    [range.from, range.to]
  );

  const changeRange = (event) => {
    const { name, value } = event.target;
    if (value) setRange((r) => ({ ...r, [name]: value }));
  };

  // Totals for the range, derived from the per-day rows.
  const totals = (data?.perDay ?? []).reduce(
    (sum, d) => ({ reservations: sum.reservations + d.reservations, energyKwh: sum.energyKwh + d.energyKwh, revenue: sum.revenue + d.revenue }),
    { reservations: 0, energyKwh: 0, revenue: 0 }
  );

  const exportCsv = () => downloadCsv(`voltflow-usage-${range.from}-to-${range.to}.csv`, toCsv(data.perStation, CSV_COLUMNS));

  return (
    <>
      <PageHeader
        title="Usage statistics"
        subtitle="How the network is used in the chosen period."
        actions={
          <Button variant="secondary" icon="list" onClick={exportCsv} disabled={!data}>
            Export CSV
          </Button>
        }
      />
      <div className="filters">
        <Input label="From" name="from" type="date" value={range.from} onChange={changeRange} error={fromError} />
        <Input label="To" name="to" type="date" value={range.to} onChange={changeRange} />
      </div>
      {loading && !fromError && <LoadingState label="Loading statistics..." />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && (
        <>
          <div className="grid grid--3" style={{ margin: 'var(--space-5) 0 var(--space-6)' }}>
            <StatCard label="Reservations" value={totals.reservations} icon="calendar" tone="navy" />
            <StatCard label="Energy delivered" value={formatKwh(totals.energyKwh)} icon="battery" hint="Completed sessions" />
            <StatCard label="Revenue" value={formatMoney(totals.revenue)} icon="euro" />
          </div>

          <h2 style={{ marginBottom: 'var(--space-3)' }}>Usage per station</h2>
          <DataTable columns={STATION_COLUMNS} rows={data.perStation} rowKey="stationId" caption="Usage per station" emptyMessage="No stations yet." />

          <div className="grid grid--2" style={{ margin: 'var(--space-6) 0' }}>
            <section className="card card__body">
              <h2 style={{ marginBottom: 'var(--space-3)' }}>Busiest hours</h2>
              <BarChart
                data={data.perHour.map((h) => ({ label: String(h.hour).padStart(2, '0'), value: h.count }))}
                ariaLabel="Bar chart of reservations by start hour"
                tickEvery={3}
              />
            </section>
            <section className="card card__body">
              <h2 style={{ marginBottom: 'var(--space-3)' }}>Revenue per day</h2>
              <BarChart
                data={data.perDay.map((d) => ({ label: d.day.slice(5), value: d.revenue }))}
                ariaLabel="Bar chart of revenue per day"
                formatValue={(v) => formatMoney(v)}
                tickEvery={Math.max(1, Math.ceil(data.perDay.length / 8))}
              />
            </section>
          </div>

          <h2 style={{ marginBottom: 'var(--space-3)' }}>Usage per charger</h2>
          <DataTable columns={CHARGER_COLUMNS} rows={data.perCharger} rowKey="chargerId" caption="Usage per charger" searchable searchPlaceholder="Search chargers..." />
        </>
      )}
    </>
  );
}
