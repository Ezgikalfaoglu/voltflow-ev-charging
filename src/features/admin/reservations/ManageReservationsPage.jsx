// Manage reservations (administrator, E4). OWNER: Eda (dev/turkan-eda-ulucay).
// Every reservation with a status filter (sent to the server) and a date range filter (done in the
// browser), plus the table's own search by customer. The admin can cancel an upcoming confirmed
// reservation (the customer gets a notification) or mark a started one as completed; both ask
// for confirmation with a <ConfirmDialog>.
import { useState } from 'react';
import Button from '../../../components/Button.jsx';
import ConfirmDialog from '../../../components/ConfirmDialog.jsx';
import DataTable from '../../../components/DataTable.jsx';
import ErrorState from '../../../components/ErrorState.jsx';
import Input from '../../../components/Input.jsx';
import LoadingState from '../../../components/LoadingState.jsx';
import PageHeader from '../../../components/PageHeader.jsx';
import Select from '../../../components/Select.jsx';
import { StatusBadge } from '../../../components/Badge.jsx';
import { useToast } from '../../../components/Toast.jsx';
import { useAsync } from '../../../hooks/useAsync.js';
import { api, qs } from '../../../lib/api.js';
import { formatTimeRange } from '../../../lib/format.js';
import { RESERVATION_STATUSES } from '../../../../shared/constants.js';
import { nowLocalIso } from '../../../../shared/time.js';

// What the admin may do with a reservation right now (the server checks the same rules).
function actionFor(reservation, now) {
  if (reservation.status !== 'confirmed') return null;
  return reservation.startTime > now ? 'cancelled' : 'completed';
}

const ACTION_TEXT = {
  cancelled: { button: 'Cancel', title: 'Cancel this reservation?', confirm: 'Cancel reservation', done: 'The reservation was cancelled and the customer was notified.' },
  completed: { button: 'Mark completed', title: 'Mark this reservation as completed?', confirm: 'Mark completed', done: 'The reservation was marked as completed.' },
};

export default function ManageReservationsPage() {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [target, setTarget] = useState(null); // { reservation, next } waiting for confirmation
  const [busy, setBusy] = useState(false);
  const { data, error, loading, reload } = useAsync(() => api.get(`/admin/reservations${qs({ status })}`), [status]);

  const now = nowLocalIso();
  // Date range filter, derived from the loaded list: compare the YYYY-MM-DD part of the start time.
  const rows = (data?.reservations ?? []).filter((r) => {
    const day = r.startTime.slice(0, 10);
    return (!range.from || day >= range.from) && (!range.to || day <= range.to);
  });

  const changeRange = (event) => setRange((r) => ({ ...r, [event.target.name]: event.target.value }));

  const applyChange = async () => {
    const { reservation, next } = target;
    setBusy(true);
    try {
      await api.patch(`/admin/reservations/${reservation.id}/status`, { status: next });
      toast.success(ACTION_TEXT[next].done);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
      setTarget(null);
    }
  };

  const columns = [
    { key: 'id', header: '#', numeric: true, sortable: true },
    { key: 'userName', header: 'Customer', sortable: true },
    { key: 'stationName', header: 'Station', sortable: true },
    { key: 'chargerLabel', header: 'Charger' },
    { key: 'startTime', header: 'Time', sortable: true, render: (r) => formatTimeRange(r.startTime, r.endTime) },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => {
        const next = actionFor(r, now);
        if (!next) return <span className="muted">-</span>;
        return (
          <Button
            size="sm"
            variant="secondary"
            icon={next === 'cancelled' ? 'x' : 'check'}
            onClick={() => setTarget({ reservation: r, next })}
            aria-label={`${ACTION_TEXT[next].button} reservation ${r.id}`}
          >
            {ACTION_TEXT[next].button}
          </Button>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader title="Reservations" subtitle="All customer reservations." />
      <div className="filters">
        <Select
          label="Status"
          name="status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          options={RESERVATION_STATUSES.map((value) => ({ value, label: value }))}
          placeholder="All statuses"
        />
        <Input label="From" name="from" type="date" value={range.from} onChange={changeRange} />
        <Input label="To" name="to" type="date" value={range.to} onChange={changeRange} />
        {(range.from || range.to) && (
          <Button variant="ghost" onClick={() => setRange({ from: '', to: '' })}>
            Clear dates
          </Button>
        )}
      </div>
      {loading && <LoadingState label="Loading reservations..." />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && <DataTable columns={columns} rows={rows} caption="All reservations" searchable searchPlaceholder="Search by customer, station..." />}

      <ConfirmDialog
        open={target !== null}
        title={target ? ACTION_TEXT[target.next].title : ''}
        message={
          target
            ? `#${target.reservation.id}, ${target.reservation.userName}, ${target.reservation.stationName} ${target.reservation.chargerLabel}, ${formatTimeRange(target.reservation.startTime, target.reservation.endTime)}.${target.next === 'cancelled' ? ' The customer will get a notification.' : ''}`
            : ''
        }
        confirmLabel={target ? ACTION_TEXT[target.next].confirm : 'Confirm'}
        cancelLabel="Keep it"
        tone={target?.next === 'cancelled' ? 'danger' : 'primary'}
        loading={busy}
        onConfirm={applyChange}
        onCancel={() => setTarget(null)}
      />
    </>
  );
}