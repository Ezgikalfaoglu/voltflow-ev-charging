// Add / edit charger form, shown inside a <Modal> on ManageChargersPage. OWNER: Eda (dev/turkan-eda-ulucay).
// Props:
//   initial       charger to edit, or null for a new charger
//   stations      [{ id, name }] for the station dropdown
//   onSubmit      async (body) => void, called with the values in the API shape; throw to keep the form open
//   onCancel      closes the form
//   serverErrors  { field: message } from a 400 / 409 answer, shown under the fields
// Example:
//   <ChargerForm initial={charger} stations={stations} onSubmit={save} onCancel={close} serverErrors={errors} />
import { useState } from 'react';
import Button from '../../../components/Button.jsx';
import Input from '../../../components/Input.jsx';
import Select from '../../../components/Select.jsx';
import { hasErrors, requiredError, validateForm } from '../../../lib/validators.js';
import { CONNECTOR_TYPES } from '../../../../shared/constants.js';

const CONNECTOR_OPTIONS = CONNECTOR_TYPES.map((type) => ({ value: type, label: type }));
const STATUS_OPTIONS = [
  { value: 'operational', label: 'Operational' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'offline', label: 'Offline' },
];

// Turn a charger from the API into form values (inputs always hold text).
function toValues(charger) {
  return {
    stationId: charger ? String(charger.stationId) : '',
    label: charger?.label ?? '',
    connectorType: charger?.connectorType ?? 'CCS2',
    powerKw: charger?.powerKw ?? '',
    pricePerKwh: charger?.pricePerKwh ?? '',
    status: charger?.status ?? 'operational',
  };
}

// Turn form values into the request body from docs/API_CONTRACTS.md.
function toBody(values) {
  return {
    stationId: Number(values.stationId),
    label: values.label.trim(),
    connectorType: values.connectorType,
    powerKw: Number(values.powerKw),
    pricePerKwh: Number(values.pricePerKwh),
    status: values.status,
  };
}

function numberError(value, min, max, label) {
  if (String(value).trim() === '') return `${label} is required.`;
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? '' : `${label} must be between ${min} and ${max}.`;
}

// Same rules as the server (server/services/admin/chargers.js); the server stays the source of truth.
const RULES = {
  stationId: (v) => requiredError(v, 'Station'),
  label: (v) => {
    const text = v.trim();
    return text.length < 1 || text.length > 10 ? 'Label must be 1 to 10 characters.' : '';
  },
  powerKw: (v) => numberError(v, 1, 400, 'Power'),
  pricePerKwh: (v) => numberError(v, 0, 5, 'Price'),
};

export default function ChargerForm({ initial, stations, onSubmit, onCancel, serverErrors = {} }) {
  const [values, setValues] = useState(() => toValues(initial));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((v) => ({ ...v, [name]: value }));
    if (errors[name]) setErrors((e) => ({ ...e, [name]: '' }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const found = validateForm(values, RULES);
    setErrors(found);
    if (hasErrors(found)) return;
    setSaving(true);
    try {
      await onSubmit(toBody(values));
    } catch {
      // The page shows the server message; keep the form open so the user can fix it.
    } finally {
      setSaving(false);
    }
  };

  const errorFor = (field) => errors[field] || serverErrors[field];
  const stationOptions = stations.map((s) => ({ value: String(s.id), label: s.name }));

  return (
    <form className="stack" onSubmit={handleSubmit} noValidate>
      <Select label="Station" name="stationId" value={values.stationId} onChange={handleChange} options={stationOptions} placeholder="Choose a station" error={errorFor('stationId')} required />
      <div className="grid grid--2">
        <Input label="Label" name="label" value={values.label} onChange={handleChange} error={errorFor('label')} hint="For example A1" required />
        <Select label="Connector" name="connectorType" value={values.connectorType} onChange={handleChange} options={CONNECTOR_OPTIONS} error={errorFor('connectorType')} required />
      </div>
      <div className="grid grid--2">
        <Input label="Power (kW)" name="powerKw" type="number" step="any" value={values.powerKw} onChange={handleChange} error={errorFor('powerKw')} hint="1 to 400" required />
        <Input label="Price per kWh" name="pricePerKwh" type="number" step="0.01" value={values.pricePerKwh} onChange={handleChange} error={errorFor('pricePerKwh')} hint="0 to 5" required />
      </div>
      <Select label="Status" name="status" value={values.status} onChange={handleChange} options={STATUS_OPTIONS} error={errorFor('status')} hint="Maintenance and offline chargers cannot be booked." />
      <div className="row row--between">
        <Button variant="secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          {initial ? 'Save changes' : 'Add charger'}
        </Button>
      </div>
    </form>
  );
}