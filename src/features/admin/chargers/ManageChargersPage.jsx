// Manage chargers and time slots. OWNER: Eda (dev/turkan-eda-ulucay).
// E2: admin can add and edit chargers (including the status operational / maintenance / offline) in a
// <Modal> with <ChargerForm>, filter the list by station and delete a charger after a <ConfirmDialog>.
// A charger with reservation history cannot be deleted (409 HAS_RESERVATIONS): the page then offers
// to set it offline instead. Every change shows a toast and reloads the list.
// E3: "Block time" opens <BlockTimeDialog> to block and unblock time windows for one charger.
import { useState } from 'react';
import Button from '../../../components/Button.jsx';
import ConfirmDialog from '../../../components/ConfirmDialog.jsx';
import DataTable from '../../../components/DataTable.jsx';
import ErrorState from '../../../components/ErrorState.jsx';
import LoadingState from '../../../components/LoadingState.jsx';
import Modal from '../../../components/Modal.jsx';
import PageHeader from '../../../components/PageHeader.jsx';
import Select from '../../../components/Select.jsx';
import { StatusBadge } from '../../../components/Badge.jsx';
import { useToast } from '../../../components/Toast.jsx';
import { useAsync } from '../../../hooks/useAsync.js';
import { api } from '../../../lib/api.js';
import { formatPrice } from '../../../lib/format.js';
import BlockTimeDialog from './BlockTimeDialog.jsx';
import ChargerForm from './ChargerForm.jsx';

// The fields PUT /admin/chargers/:id expects, taken from a charger in the list.
const bodyFrom = (c) => ({
  stationId: c.stationId,
  label: c.label,
  connectorType: c.connectorType,
  powerKw: c.powerKw,
  pricePerKwh: c.pricePerKwh,
  status: c.status,
});

export default function ManageChargersPage() {
  const chargersReq = useAsync(() => api.get('/admin/chargers'), []);
  const stationsReq = useAsync(() => api.get('/admin/stations'), []);
  const toast = useToast();
  const [stationFilter, setStationFilter] = useState('');
  const [editing, setEditing] = useState(null); // null = closed, 'new' = add form, charger = edit form
  const [serverErrors, setServerErrors] = useState({});
  const [toDelete, setToDelete] = useState(null);
  const [toOffline, setToOffline] = useState(null); // charger that could not be deleted
  const [blockFor, setBlockFor] = useState(null); // charger whose time blocks are open
  const [busy, setBusy] = useState(false);

  const { data, error, loading, reload } = chargersReq;
  const stations = stationsReq.data?.stations ?? [];
  // Derived from state, not stored: the list shown is the full list filtered by the chosen station.
  const rows = (data?.chargers ?? []).filter((c) => !stationFilter || String(c.stationId) === stationFilter);

  const openForm = (charger) => {
    setServerErrors({});
    setEditing(charger);
  };

  const saveCharger = async (body) => {
    try {
      if (editing === 'new') {
        await api.post('/admin/chargers', body);
        toast.success(`Charger ${body.label} was added.`);
      } else {
        await api.put(`/admin/chargers/${editing.id}`, body);
        toast.success(`Charger ${body.label} was saved.`);
      }
      setEditing(null);
      reload();
    } catch (err) {
      setServerErrors(err.details ?? {});
      toast.error(err.message);
      throw err; // tells ChargerForm to stay open
    }
  };

  const deleteCharger = async () => {
    setBusy(true);
    try {
      await api.delete(`/admin/chargers/${toDelete.id}`);
      toast.success(`Charger ${toDelete.label} was deleted.`);
      reload();
    } catch (err) {
      if (err.code === 'HAS_RESERVATIONS') setToOffline(toDelete);
      else toast.error(err.message);
    } finally {
      setBusy(false);
      setToDelete(null);
    }
  };

  const setOffline = async () => {
    setBusy(true);
    try {
      await api.put(`/admin/chargers/${toOffline.id}`, { ...bodyFrom(toOffline), status: 'offline' });
      toast.success(`Charger ${toOffline.label} is now offline.`);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
      setToOffline(null);
    }
  };

  const columns = [
    { key: 'stationName', header: 'Station', sortable: true },
    { key: 'label', header: 'Charger', sortable: true },
    { key: 'connectorType', header: 'Connector', sortable: true },
    { key: 'powerKw', header: 'Power', numeric: true, sortable: true, render: (c) => `${c.powerKw} kW` },
    { key: 'pricePerKwh', header: 'Price', numeric: true, sortable: true, render: (c) => formatPrice(c.pricePerKwh) },
    { key: 'status', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (c) => (
        <span className="row">
          <Button size="sm" variant="secondary" icon="edit" onClick={() => openForm(c)} aria-label={`Edit ${c.stationName} ${c.label}`}>
            Edit
          </Button>
          <Button size="sm" variant="secondary" icon="trash" onClick={() => setToDelete(c)} aria-label={`Delete ${c.stationName} ${c.label}`}>
            Delete
          </Button>
                    <Button size="sm" variant="secondary" icon="clock" onClick={() => setBlockFor(c)} aria-label={`Block time for ${c.stationName} ${c.label}`}>
            Block time
          </Button>
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Chargers and time slots"
        subtitle="Keep chargers up to date and block time windows for maintenance."
        actions={<Button variant="accent" icon="plus" onClick={() => openForm('new')}>Add charger</Button>}
      />
      <div style={{ maxWidth: 360 }}>
        <Select
          label="Station"
          name="stationFilter"
          value={stationFilter}
          onChange={(e) => setStationFilter(e.target.value)}
          options={stations.map((s) => ({ value: String(s.id), label: s.name }))}
          placeholder="All stations"
        />
      </div>
      {loading && <LoadingState label="Loading chargers..." />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && <DataTable columns={columns} rows={rows} caption="All chargers" searchable searchPlaceholder="Search chargers..." />}

      <Modal open={editing !== null} title={editing === 'new' ? 'Add charger' : 'Edit charger'} onClose={() => setEditing(null)}>
        {editing !== null && (
          <ChargerForm
            key={editing === 'new' ? 'new' : editing.id}
            initial={editing === 'new' ? null : editing}
            stations={stations}
            onSubmit={saveCharger}
            onCancel={() => setEditing(null)}
            serverErrors={serverErrors}
          />
        )}
      </Modal>
      <BlockTimeDialog charger={blockFor} open={blockFor !== null} onClose={() => setBlockFor(null)} />

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete charger?"
        message={toDelete ? `Charger ${toDelete.label} at ${toDelete.stationName} will be removed. This cannot be undone.` : ''}
        confirmLabel="Delete"
        loading={busy}
        onConfirm={deleteCharger}
        onCancel={() => setToDelete(null)}
      />

      <ConfirmDialog
        open={toOffline !== null}
        title="This charger cannot be deleted"
        message={toOffline ? `Charger ${toOffline.label} has reservation history, so it must stay in the system. Set it to offline instead? Customers will no longer be able to book it.` : ''}
        confirmLabel="Set offline"
        cancelLabel="Close"
        tone="primary"
        loading={busy}
        onConfirm={setOffline}
        onCancel={() => setToOffline(null)}
      />
    </>
  );
}