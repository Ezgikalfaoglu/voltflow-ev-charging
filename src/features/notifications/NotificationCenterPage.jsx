// Notification centre. OWNER: Melike (dev/melike-sahin).
// Notifications are in-app only. Nothing is e-mailed or pushed, and the UI must not claim otherwise.
import { useState } from 'react';
import Button from '../../components/Button.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import ErrorState from '../../components/ErrorState.jsx';
import Icon from '../../components/Icon.jsx';
import LoadingState from '../../components/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import { useToast } from '../../components/Toast.jsx';
import { notifyNotificationsChanged } from '../../hooks/useUnreadCount.js';
import { useAsync } from '../../hooks/useAsync.js';
import { api } from '../../lib/api.js';
import { formatRelative } from '../../lib/format.js';

const TYPE_ICON = {
  reservation_confirmed: 'check',
  reservation_cancelled: 'x',
  reservation_reminder: 'clock',
  session_completed: 'bolt',
  slot_available: 'calendar',
  system: 'info',
};

export default function NotificationCenterPage() {
  const { data, error, loading, reload } = useAsync(() => api.get('/notifications'), []);
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const toast = useToast();

  const all = data?.notifications ?? [];
  const shown = filter === 'unread' ? all.filter((n) => !n.isRead) : all;
  const unread = all.filter((n) => !n.isRead).length;

  const markRead = async (id) => {
    setBusy(`read-${id}`);
    try {
      await api.patch(`/notifications/${id}/read`, {});
      notifyNotificationsChanged();
      toast.success('Notification marked as read.');
      reload();
    } catch (err) {
      toast.error(err.message || 'Could not update this notification.');
    } finally {
      setBusy('');
    }
  };

  const markAllRead = async () => {
    setBusy('read-all');
    try {
      await api.patch('/notifications/read-all', {});
      notifyNotificationsChanged();
      toast.success('All notifications marked as read.');
      reload();
    } catch (err) {
      toast.error(err.message || 'Could not update your notifications.');
    } finally {
      setBusy('');
    }
  };

  const deleteSelected = async () => {
    if (pendingDelete === null) return;
    setBusy('delete');
    try {
      await api.delete(`/notifications/${pendingDelete}`);
      notifyNotificationsChanged();
      setPendingDelete(null);
      toast.success('Notification deleted.');
      reload();
    } catch (err) {
      toast.error(err.message || 'Could not delete this notification.');
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <PageHeader title="Notifications" subtitle="Confirmations, reminders and session updates." />

      <div className="row" style={{ marginBottom: 'var(--space-4)', justifyContent: 'space-between' }}>
        <div className="tabs" role="tablist" aria-label="Filter notifications">
          <button type="button" role="tab" aria-selected={filter === 'all'} onClick={() => setFilter('all')}>
            All ({all.length})
          </button>
          <button type="button" role="tab" aria-selected={filter === 'unread'} onClick={() => setFilter('unread')}>
            Unread ({unread})
          </button>
        </div>
        {unread > 0 && (
          <Button variant="secondary" size="sm" icon="check" onClick={markAllRead} loading={busy === 'read-all'} disabled={Boolean(busy)}>
            Mark all read
          </Button>
        )}
      </div>

      {loading && <LoadingState label="Loading notifications..." />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {!loading && !error && shown.length === 0 && (
        <div className="card">
          <EmptyState icon="bell" title={filter === 'unread' ? 'You are all caught up' : 'No notifications yet'} message="New confirmations and reminders will show up here." />
        </div>
      )}
      {!loading && !error && shown.length > 0 && (
        <ul className="card list" aria-label="Notifications">
          {shown.map((n) => (
            <li key={n.id} className={`list__item ${n.isRead ? '' : 'is-unread'}`}>
              <div className="list__icon">
                <Icon name={TYPE_ICON[n.type] ?? 'bell'} size={20} />
              </div>
              <div className="list__main">
                <strong>
                  {n.title}
                  {!n.isRead && <span className="sr-only"> (unread)</span>}
                </strong>
                <span className="muted">{n.message}</span>
              </div>
              <time className="list__time" dateTime={n.createdAt}>
                {formatRelative(n.createdAt)}
              </time>
              <div className="row" aria-label={`Actions for ${n.title}`}>
                {!n.isRead && (
                  <Button variant="ghost" size="sm" icon="check" onClick={() => markRead(n.id)} disabled={Boolean(busy)} loading={busy === `read-${n.id}`}>
                    Mark read
                  </Button>
                )}
                <Button variant="ghost" size="sm" icon="trash" onClick={() => setPendingDelete(n.id)} disabled={Boolean(busy)}>
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete notification?"
        message="This notification will be permanently removed from your account."
        confirmLabel="Delete notification"
        loading={busy === 'delete'}
        onConfirm={deleteSelected}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
