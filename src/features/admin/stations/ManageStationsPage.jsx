// Manage charging stations (E1). OWNER: Eda (dev/turkan-eda-ulucay).
// Admin can add and edit stations in a <Modal> with <StationForm>, and delete them after a
// <ConfirmDialog>. A station with reservation history cannot be deleted (409 HAS_RESERVATIONS):
// the page then offers to set it inactive instead. Every change shows a toast and reloads the list.
import { useState } from 'react';
import Button from '../../../components/Button.jsx';
import ConfirmDialog from '../../../components/ConfirmDialog.jsx';
import DataTable from '../../../components/DataTable.jsx';
import ErrorState from '../../../components/ErrorState.jsx';
import LoadingState from '../../../components/LoadingState.jsx';
import Modal from '../../../components/Modal.jsx';
import PageHeader from '../../../components/PageHeader.jsx';
import { StatusBadge } from '../../../components/Badge.jsx';
import { useToast } from '../../../components/Toast.jsx';
import { useAsync } from '../../../hooks/useAsync.js';
import { api } from '../../../lib/api.js';
import StationForm from './StationForm.jsx';

export default function ManageStationsPage() {
  const { data, error, loading, reload } = useAsync(() => api.get('/admin/stations'), []);
  const toast = useToast();
  const [editing, setEditing] = useState(null); // null = closed, 'new' = add form, station = edit form
  const [serverErrors, setServerErrors] = useState({});
  const [toDelete, setToDelete] = useState(null); // station waiting for delete confirmation
  const [toDeactivate, setToDeactivate] = useState(null); // station that could not be deleted
  const [busy, setBusy] = useState(false);

  const openForm = (station) => {
    setServerErrors({});
    setEditing(station);
  };

  const saveStation = async (body) => {
    try {
      if (editing === 'new') {
        await api.post('/admin/stations', body);
        toast.success(`Station "${body.name}" was added.`);
      } else {
        await api.put(`/admin/stations/${editing.id}`, body);
        toast.success(`Station "${body.name}" was saved.`);
      }
      setEditing(null);
      reload();
    } catch (err) {
      setServerErrors(err.details ?? {});
      toast.error(err.message);
      throw err; // tells StationForm to stay open
    }
  };

  const deleteStation = async () => {
    setBusy(true);
    try {
      await api.delete(`/admin/stations/${toDelete.id}`);
      toast.success(`Station "${toDelete.name}" was deleted.`);
      reload();
    } catch (err) {
      if (err.code === 'HAS_RESERVATIONS') setToDeactivate(toDelete);
      else toast.error(err.message);
    } finally {
      setBusy(false);
      setToDelete(null);
    }
  };

  const setInactive = async () => {
    const s = toDeactivate;
    setBusy(true);
    try {
      await api.put(`/admin/stations/${s.id}`, {
        name: s.name,
        address: s.address,
        city: s.city,
        latitude: s.latitude,
        longitude: s.longitude,
        description: s.description,
        amenities: s.amenities,
        openingTime: s.openingTime,
        closingTime: s.closingTime,
        status: 'inactive',
      });
      toast.success(`Station "${s.name}" is now inactive.`);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
      setToDeactivate(null);
    }
  };

  const columns = [
    { key: 'name', header: 'Station', sortable: true },
    { key: 'city', header: 'City', sortable: true },
    { key: 'address', header: 'Address' },
    { key: 'chargerCount', header: 'Chargers', numeric: true, sortable: true },
    { key: 'status', header: 'Status', render: (s) => <StatusBadge status={s.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (s) => (
        <span className="row">
          <Button size="sm" variant="secondary" icon="edit" onClick={() => openForm(s)} aria-label={`Edit ${s.name}`}>
            Edit
          </Button>
          <Button size="sm" variant="secondary" icon="trash" onClick={() => setToDelete(s)} aria-label={`Delete ${s.name}`}>
            Delete
          </Button>
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Stations"
        subtitle="Create and maintain charging stations."
        actions={<Button variant="accent" icon="plus" onClick={() => openForm('new')}>Add station</Button>}
      />
      {loading && <LoadingState label="Loading stations..." />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && <DataTable columns={columns} rows={data.stations} caption="All stations" searchable searchPlaceholder="Search stations..." />}

      <Modal open={editing !== null} title={editing === 'new' ? 'Add station' : 'Edit station'} onClose={() => setEditing(null)} size="lg">
        {editing !== null && (
          <StationForm
            key={editing === 'new' ? 'new' : editing.id}
            initial={editing === 'new' ? null : editing}
            onSubmit={saveStation}
            onCancel={() => setEditing(null)}
            serverErrors={serverErrors}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete station?"
        message={toDelete ? `"${toDelete.name}" and its chargers will be removed. This cannot be undone.` : ''}
        confirmLabel="Delete"
        loading={busy}
        onConfirm={deleteStation}
        onCancel={() => setToDelete(null)}
      />

      <ConfirmDialog
        open={toDeactivate !== null}
        title="This station cannot be deleted"
        message={toDeactivate ? `"${toDeactivate.name}" has reservation history, so it must stay in the system. Set it to inactive instead? Customers will no longer see it.` : ''}
        confirmLabel="Set inactive"
        cancelLabel="Close"
        tone="primary"
        loading={busy}
        onConfirm={setInactive}
        onCancel={() => setToDeactivate(null)}
      />
    </>
  );
}