// Manage per-charger and station-wide charging prices. OWNER: Melike (dev/melike-sahin).
import { useMemo, useState } from 'react';
import Button from '../../../components/Button.jsx';
import ConfirmDialog from '../../../components/ConfirmDialog.jsx';
import DataTable from '../../../components/DataTable.jsx';
import ErrorState from '../../../components/ErrorState.jsx';
import Input from '../../../components/Input.jsx';
import LoadingState from '../../../components/LoadingState.jsx';
import Modal from '../../../components/Modal.jsx';
import PageHeader from '../../../components/PageHeader.jsx';
import Select from '../../../components/Select.jsx';
import { useToast } from '../../../components/Toast.jsx';
import { useAsync } from '../../../hooks/useAsync.js';
import { api } from '../../../lib/api.js';
import { formatPrice } from '../../../lib/format.js';

const PRICE_PATTERN = /^\d+(?:\.\d{1,2})?$/;

function priceError(value) {
  const price = Number(value);
  if (String(value).trim() === '' || !PRICE_PATTERN.test(String(value)) || !Number.isFinite(price) || price <= 0 || price > 5) {
    return 'Enter a price greater than 0 and at most 5, with up to 2 decimal places.';
  }
  return '';
}

export default function ManagePricingPage() {
  const { data, error, loading, reload } = useAsync(() => api.get('/admin/pricing'), []);
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const [stationId, setStationId] = useState('');
  const [price, setPrice] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [confirmingStationUpdate, setConfirmingStationUpdate] = useState(false);
  const [saving, setSaving] = useState(false);

  const stations = useMemo(() => {
    const byId = new Map();
    for (const charger of data?.chargers ?? []) {
      const station = byId.get(charger.stationId) ?? { id: charger.stationId, name: charger.stationName, chargers: [] };
      station.chargers.push(charger);
      byId.set(charger.stationId, station);
    }
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [data]);
  const selectedStation = stations.find((station) => String(station.id) === stationId);

  const openChargerEditor = (charger) => {
    setEditing(charger);
    setPrice(String(charger.pricePerKwh));
    setFieldError('');
  };

  const openStationEditor = () => {
    setEditing('station');
    setStationId(stations[0] ? String(stations[0].id) : '');
    setPrice('');
    setFieldError('');
  };

  const saveChargerPrice = async (event) => {
    event.preventDefault();
    const invalid = priceError(price);
    setFieldError(invalid);
    if (invalid) return;
    setSaving(true);
    try {
      await api.put(`/admin/pricing/${editing.id}`, { pricePerKwh: Number(price) });
      setEditing(null);
      toast.success(`Price for ${editing.label} was updated.`);
      reload();
    } catch (err) {
      toast.error(err.message || 'Could not update this charger price.');
    } finally {
      setSaving(false);
    }
  };

  const requestStationPriceUpdate = (event) => {
    event.preventDefault();
    const invalid = priceError(price);
    if (!stationId) {
      setFieldError('Choose a station.');
      return;
    }
    setFieldError(invalid);
    if (invalid) return;
    setEditing(null);
    setConfirmingStationUpdate(true);
  };

  const saveStationPrice = async () => {
    if (!selectedStation) return;
    setSaving(true);
    try {
      await api.put(`/admin/pricing/station/${selectedStation.id}`, { pricePerKwh: Number(price) });
      setConfirmingStationUpdate(false);
      toast.success(`Price updated for ${selectedStation.chargers.length} chargers at ${selectedStation.name}.`);
      reload();
    } catch (err) {
      setConfirmingStationUpdate(false);
      toast.error(err.message || 'Could not update the station prices.');
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: 'stationName', header: 'Station', sortable: true },
    { key: 'stationCity', header: 'City', sortable: true },
    { key: 'label', header: 'Charger', sortable: true },
    { key: 'connectorType', header: 'Connector' },
    { key: 'powerKw', header: 'Power', numeric: true, sortable: true, render: (charger) => `${charger.powerKw} kW` },
    { key: 'pricePerKwh', header: 'Price', numeric: true, sortable: true, render: (charger) => formatPrice(charger.pricePerKwh) },
    {
      key: 'actions',
      header: 'Actions',
      render: (charger) => <Button size="sm" variant="secondary" icon="edit" onClick={() => openChargerEditor(charger)}>Change price</Button>,
    },
  ];

  return (
    <>
      <PageHeader
        title="Prices"
        subtitle="Manage the price per kWh for each charger or an entire station."
        actions={<Button variant="accent" onClick={openStationEditor} disabled={!data?.chargers?.length}>Set price for station</Button>}
      />
      {loading && <LoadingState label="Loading prices..." />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && <DataTable columns={columns} rows={data.chargers} caption="Prices per charger" searchable searchPlaceholder="Search chargers..." />}

      <Modal open={editing !== null && editing !== 'station'} title={editing && editing !== 'station' ? `Change price: ${editing.label}` : 'Change charger price'} onClose={() => !saving && setEditing(null)}>
        {editing && editing !== 'station' && (
          <form className="stack" onSubmit={saveChargerPrice} noValidate>
            <p>{editing.stationName} · Current price: {formatPrice(editing.pricePerKwh)}</p>
            <Input label="New price per kWh" name="pricePerKwh" type="number" min="0.01" max="5" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} error={fieldError} hint="Greater than 0 and up to 5, with a maximum of 2 decimal places." required />
            <div className="row row--end">
              <Button variant="secondary" onClick={() => setEditing(null)} disabled={saving}>Cancel</Button>
              <Button type="submit" loading={saving}>Save price</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={editing === 'station'} title="Set price for a whole station" onClose={() => !saving && setEditing(null)}>
        {editing === 'station' && (
          <form className="stack" onSubmit={requestStationPriceUpdate} noValidate>
            <Select label="Station" name="stationId" value={stationId} onChange={(event) => { setStationId(event.target.value); setFieldError(''); }} options={stations.map((station) => ({ value: String(station.id), label: station.name }))} placeholder="Choose a station" error={fieldError && !stationId ? fieldError : ''} required />
            {selectedStation && <p>{selectedStation.chargers.length} charger{selectedStation.chargers.length === 1 ? '' : 's'} will receive the new price.</p>}
            <Input label="New price per kWh" name="pricePerKwh" type="number" min="0.01" max="5" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} error={fieldError && stationId ? fieldError : ''} hint="Greater than 0 and up to 5, with a maximum of 2 decimal places." required />
            <div className="row row--end">
              <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit">Review update</Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmingStationUpdate}
        title="Update station prices?"
        message={selectedStation ? `This will set ${formatPrice(Number(price))} for all ${selectedStation.chargers.length} chargers at ${selectedStation.name}.` : ''}
        confirmLabel="Update prices"
        tone="primary"
        loading={saving}
        onConfirm={saveStationPrice}
        onCancel={() => !saving && setConfirmingStationUpdate(false)}
      />
    </>
  );
}
