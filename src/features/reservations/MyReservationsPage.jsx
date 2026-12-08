// The customer's own reservations. OWNER: Berfin (dev/berfin-ozcelik).
import { useState } from 'react';
import Button from '../../components/Button.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import ErrorState from '../../components/ErrorState.jsx';
import LoadingState from '../../components/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import ReservationCard from '../../components/ReservationCard.jsx';
import Select from '../../components/Select.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { notifyNotificationsChanged } from '../../hooks/useUnreadCount.js';
import { api } from '../../lib/api.js';
import { capitalize, formatTimeRange } from '../../lib/format.js';
import { paths } from '../../lib/paths.js';
import { RESERVATION_STATUSES } from '../../../shared/constants.js';
import { nowLocalIso } from '../../../shared/time.js';

const statusOptions = RESERVATION_STATUSES.map((status) => ({ value: status, label: capitalize(status) }));
const isPastStatus = (status) => status === 'cancelled' || status === 'completed';

export default function MyReservationsPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get('/reservations'), []);
  const [tab, setTab] = useState('upcoming');
  const [status, setStatus] = useState('');
  const [toCancel, setToCancel] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const now = nowLocalIso();
  const all = data?.reservations ?? [];
  const upcoming = all.filter((r) => r.status === 'confirmed' && r.endTime > now).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const past = all.filter((r) => !(r.status === 'confirmed' && r.endTime > now));
  const selectedTab = tab === 'upcoming' ? upcoming : past;
  const shown = status ? selectedTab.filter((r) => r.status === status) : selectedTab;

  function changeTab(nextTab) {
    setTab(nextTab);
    if (nextTab === 'upcoming' && isPastStatus(status)) setStatus('');
  }

  function changeStatus(event) {
    const nextStatus = event.target.value;
    setStatus(nextStatus);
    if (isPastStatus(nextStatus)) setTab('past');
  }

  async function confirmCancellation() {
    setCancelling(true);
    try {
      await api.patch(`/reservations/${toCancel.id}/cancel`);
      setToCancel(null);
      toast.success('Reservation cancelled.');
      reload();
      notifyNotificationsChanged();
    } catch (err) {
      toast.error(err.message);
      if (err.status === 404 || err.status === 409) {
        setToCancel(null);
        reload();
      }
    } finally {
      setCancelling(false);
    }
  }

  return (
    <>
      <PageHeader title="My reservations" subtitle="Your upcoming and past charging slots." actions={<Button variant="accent" icon="plus" to={paths.availability()}>Book a slot</Button>} />
      <div className="filters">
        <div className="tabs" role="tablist" aria-label="Reservation history">
          <button type="button" role="tab" aria-selected={tab === 'upcoming'} onClick={() => changeTab('upcoming')}>
            Upcoming ({upcoming.length})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'past'} onClick={() => changeTab('past')}>
            Past and cancelled ({past.length})
          </button>
        </div>
        <Select label="Status" value={status} options={statusOptions} placeholder="All statuses" onChange={changeStatus} />
      </div>

      {loading && <LoadingState label="Loading reservations..." />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {!loading && !error && shown.length === 0 && (
        <div className="card">
          <EmptyState
            icon="calendar"
            title={status ? 'No matching reservations' : tab === 'upcoming' ? 'No upcoming reservations' : 'Nothing here yet'}
            message={tab === 'upcoming' ? 'Find a station and book your next charge.' : undefined}
            action={tab === 'upcoming' ? <Button variant="accent" to={paths.availability()}>Book a slot</Button> : undefined}
          />
        </div>
      )}
      {!loading && !error && shown.length > 0 && (
        <div className="stack">
          {shown.map((reservation) => (
            <ReservationCard key={reservation.id} reservation={reservation} onCancel={setToCancel} />
          ))}
        </div>
      )}
      <ConfirmDialog
        open={Boolean(toCancel)}
        title="Cancel this reservation?"
        message={toCancel && `${toCancel.stationName} · ${formatTimeRange(toCancel.startTime, toCancel.endTime)}`}
        confirmLabel="Cancel reservation"
        cancelLabel="Keep reservation"
        loading={cancelling}
        onConfirm={confirmCancellation}
        onCancel={() => setToCancel(null)}
      />
    </>
  );
}
