// Charging session tracking (E6). OWNER: Eda (dev/turkan-eda-ulucay).
// Charging is ALWAYS a simulation: no car or charger hardware is involved, and the page says so.
// The page shows one session: the one in the URL (/app/charging/:id), otherwise the running one,
// otherwise a scheduled session whose reservation window is open now (so it can be started).
// - Start / Stop buttons call Berfin's API (POST /sessions/:id/start and /stop); Stop asks first.
// - While the status is "charging" the page polls GET /sessions/:id/progress every 2 seconds.
//   The interval id lives in a ref and is cleared when the session ends or the page is left.
// - When the session completes, a summary card and a toast appear and the bell counter refreshes.
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import ChargingProgress from '../../components/ChargingProgress.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import DataTable from '../../components/DataTable.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import ErrorState from '../../components/ErrorState.jsx';
import LoadingState from '../../components/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import { StatusBadge } from '../../components/Badge.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { notifyNotificationsChanged } from '../../hooks/useUnreadCount.js';
import { api } from '../../lib/api.js';
import { formatDateTime, formatKwh, formatMoney } from '../../lib/format.js';
import { paths } from '../../lib/paths.js';
import { nowLocalIso } from '../../../shared/time.js';
import SessionSummary from './SessionSummary.jsx';

const POLL_MS = 2000;

const HISTORY_COLUMNS = [
  { key: 'reservationStart', header: 'Date', sortable: true, render: (s) => formatDateTime(s.reservationStart) },
  { key: 'stationName', header: 'Station', sortable: true },
  { key: 'chargerLabel', header: 'Charger' },
  { key: 'energyKwh', header: 'Energy', numeric: true, sortable: true, render: (s) => formatKwh(s.energyKwh) },
  { key: 'cost', header: 'Cost', numeric: true, sortable: true, render: (s) => formatMoney(s.cost) },
  { key: 'status', header: 'Status', render: (s) => <StatusBadge status={s.status} /> },
  { key: 'open', header: '', render: (s) => <Link to={paths.chargingSession(s.id)}>Open</Link> },
];

// A scheduled session can be started while its reservation window is open.
const isReadyToStart = (s, now) => s.status === 'scheduled' && s.reservationStart <= now && now < s.reservationEnd;

export default function ChargingSessionPage() {
  const { id } = useParams();
  const toast = useToast();
  const sessions = useAsync(() => api.get('/sessions'), []);
  const current = useAsync(() => (id ? api.get(`/sessions/${id}`) : api.get('/sessions/active')), [id]);
  const [live, setLive] = useState(null); // latest numbers from /progress, tagged with the session id
  const [finished, setFinished] = useState(null); // completed session for the summary card
  const [busy, setBusy] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const intervalRef = useRef(null);

  const now = nowLocalIso();
  const session =
    current.data?.session ?? (id ? null : (sessions.data?.sessions ?? []).find((s) => isReadyToStart(s, now)) ?? null);
  // Live numbers only count for the session they were fetched for.
  const liveNow = live && session && live.sessionId === session.id ? live : null;
  const status = liveNow?.status ?? session?.status;
  const loading = sessions.loading || current.loading;
  const error = sessions.error || current.error;

  const reloadAll = () => {
    sessions.reload();
    current.reload();
  };

  // The session has finished: show the summary, tell the user and refresh the bell counter.
  const showFinished = async (sessionId) => {
    const { session: done } = await api.get(`/sessions/${sessionId}`);
    setFinished(done);
    toast.success('Charging finished. See the summary above the history.');
    notifyNotificationsChanged();
    reloadAll();
  };

  // Poll the progress every 2 seconds while the session is charging. The cleanup function runs when
  // the status changes or the page is left, so no timer keeps running in the background.
  const sessionId = session?.id;
  useEffect(() => {
    if (!sessionId || status !== 'charging') return undefined;
    const tick = async () => {
      try {
        const progress = await api.get(`/sessions/${sessionId}/progress`);
        setLive({ ...progress, sessionId });
        if (progress.status === 'completed') {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
          showFinished(sessionId);
        }
      } catch (err) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
        toast.error(err.message);
      }
    };
    tick();
    intervalRef.current = setInterval(tick, POLL_MS);
    return () => {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, status]);

  const start = async () => {
    setBusy(true);
    try {
      await api.post(`/sessions/${session.id}/start`);
      toast.success('Charging started (simulation).');
      setFinished(null);
      reloadAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      const { session: done } = await api.post(`/sessions/${session.id}/stop`);
      setFinished(done);
      setLive((last) => ({ ...last, status: 'completed', sessionId: done.id }));
      toast.success('Charging stopped. See the summary above the history.');
      notifyNotificationsChanged();
      reloadAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
      setConfirmStop(false);
    }
  };

  // Values on the ring: live numbers while charging, otherwise the stored ones.
  const shown = { ...session, ...liveNow };

  return (
    <>
      <PageHeader
        title="Charging"
        subtitle="Follow your charging session and see past sessions."
        actions={<Button variant="secondary" to={paths.reservations} icon="calendar">My reservations</Button>}
      />
      {loading && !session && <LoadingState label="Loading charging sessions..." />}
      {error && <ErrorState error={error} onRetry={reloadAll} />}
      {!error && (session || !loading) && (
        <>
          {finished && (
            <SessionSummary session={finished} durationMinutes={live?.sessionId === finished.id ? live.durationMinutes : undefined} />
          )}
          {session && !(finished && finished.id === session.id) ? (
            <>
              <ChargingProgress
                status={shown.status}
                progressPct={shown.progressPct ?? 0}
                energyKwh={shown.energyKwh}
                cost={shown.cost}
                durationMinutes={shown.durationMinutes ?? 0}
                estimatedCompletion={shown.estimatedCompletion ?? (shown.status === 'completed' ? shown.endedAt : null)}
                powerKw={shown.powerKw}
                stationName={shown.stationName}
                chargerLabel={shown.chargerLabel}
              />
              <div className="row" style={{ marginTop: 'var(--space-4)' }}>
                {status === 'scheduled' && isReadyToStart(session, now) && (
                  <Button variant="accent" icon="bolt" loading={busy} onClick={start}>
                    Start charging
                  </Button>
                )}
                {status === 'scheduled' && !isReadyToStart(session, now) && (
                  <span className="muted">Charging can start during the reservation ({formatDateTime(session.reservationStart)}).</span>
                )}
                {status === 'charging' && (
                  <Button variant="danger" icon="x" onClick={() => setConfirmStop(true)}>
                    Stop charging
                  </Button>
                )}
              </div>
            </>
          ) : (
            !finished && (
              <div className="card">
                <EmptyState
                  icon="bolt"
                  title="No active charging session"
                  message="When you start charging during a reservation, the progress appears here."
                  action={<Button variant="accent" to={paths.stations}>Find a station</Button>}
                />
              </div>
            )
          )}
          <h2 style={{ margin: 'var(--space-6) 0 var(--space-3)' }}>Session history</h2>
          <DataTable columns={HISTORY_COLUMNS} rows={sessions.data?.sessions ?? []} caption="Your charging sessions" emptyMessage="You have no charging sessions yet." />
        </>
      )}

      <ConfirmDialog
        open={confirmStop}
        title="Stop charging?"
        message="The simulated session ends now. You pay for the energy delivered so far."
        confirmLabel="Stop charging"
        cancelLabel="Keep charging"
        loading={busy}
        onConfirm={stop}
        onCancel={() => setConfirmStop(false)}
      />
    </>
  );
}