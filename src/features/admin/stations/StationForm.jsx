// Add / edit station form, shown inside a <Modal> on ManageStationsPage. OWNER: Eda (dev/turkan-eda-ulucay).
// Props:
//   initial       station to edit, or null for a new station
//   onSubmit      async (body) => void, called with the values in the API shape; throw to keep the form open
//   onCancel      closes the form
//   serverErrors  { field: message } from a 400 / 409 answer, shown under the fields
// Example:
//   <StationForm initial={station} onSubmit={save} onCancel={close} serverErrors={errors} />
import { useState } from 'react';
import Button from '../../../components/Button.jsx';
import Input from '../../../components/Input.jsx';
import Select from '../../../components/Select.jsx';
import { hasErrors, requiredError, validateForm } from '../../../lib/validators.js';

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

// Turn a station from the API into form values (inputs always hold text).
function toValues(station) {
  return {
    name: station?.name ?? '',
    address: station?.address ?? '',
    city: station?.city ?? '',
    latitude: station?.latitude ?? '',
    longitude: station?.longitude ?? '',
    description: station?.description ?? '',
    amenities: (station?.amenities ?? []).join(', '),
    openingTime: station?.openingTime ?? '06:00',
    closingTime: station?.closingTime ?? '22:00',
    status: station?.status ?? 'active',
  };
}

// Turn form values into the request body from docs/API_CONTRACTS.md.
function toBody(values) {
  const number = (text) => (String(text).trim() === '' ? null : Number(text));
  return {
    name: values.name.trim(),
    address: values.address.trim(),
    city: values.city.trim(),
    latitude: number(values.latitude),
    longitude: number(values.longitude),
    description: values.description.trim() || null,
    amenities: values.amenities.split(',').map((a) => a.trim()).filter(Boolean),
    openingTime: values.openingTime,
    closingTime: values.closingTime,
    status: values.status,
  };
}

function coordinateError(value, min, max, label) {
  if (String(value).trim() === '') return '';
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? '' : `${label} must be between ${min} and ${max}.`;
}

// Same rules as the server (server/services/admin/stations.js); the server stays the source of truth.
const RULES = {
  name: (v) => {
    const text = v.trim();
    if (text.length < 2 || text.length > 80) return 'Name must be 2 to 80 characters.';
    return '';
  },
  address: (v) => requiredError(v, 'Address'),
  city: (v) => requiredError(v, 'City'),
  latitude: (v) => coordinateError(v, -90, 90, 'Latitude'),
  longitude: (v) => coordinateError(v, -180, 180, 'Longitude'),
  openingTime: (v) => requiredError(v, 'Opening time'),
  closingTime: (v, all) => {
    if (!v) return 'Closing time is required.';
    return all.openingTime && v <= all.openingTime ? 'Closing time must be after opening time.' : '';
  },
};

export default function StationForm({ initial, onSubmit, onCancel, serverErrors = {} }) {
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

  // A message from the browser check wins; otherwise show the server's message for that field.
  const errorFor = (field) => errors[field] || serverErrors[field];

  return (
    <form className="stack" onSubmit={handleSubmit} noValidate>
      <Input label="Name" name="name" value={values.name} onChange={handleChange} error={errorFor('name')} required />
      <div className="grid grid--2">
        <Input label="Address" name="address" value={values.address} onChange={handleChange} error={errorFor('address')} required />
        <Input label="City" name="city" value={values.city} onChange={handleChange} error={errorFor('city')} required />
      </div>
      <div className="grid grid--2">
        <Input label="Latitude" name="latitude" type="number" step="any" value={values.latitude} onChange={handleChange} error={errorFor('latitude')} hint="Optional, -90 to 90" />
        <Input label="Longitude" name="longitude" type="number" step="any" value={values.longitude} onChange={handleChange} error={errorFor('longitude')} hint="Optional, -180 to 180" />
      </div>
      <div className="grid grid--2">
        <Input label="Opens at" name="openingTime" type="time" value={values.openingTime} onChange={handleChange} error={errorFor('openingTime')} required />
        <Input label="Closes at" name="closingTime" type="time" value={values.closingTime} onChange={handleChange} error={errorFor('closingTime')} required />
      </div>
      <Input label="Amenities" name="amenities" value={values.amenities} onChange={handleChange} hint="Separate with commas, for example Cafe, Wi-Fi" />
      <Input label="Description" name="description" value={values.description} onChange={handleChange} />
      <Select label="Status" name="status" value={values.status} onChange={handleChange} options={STATUS_OPTIONS} error={errorFor('status')} />
      <div className="row row--between">
        <Button variant="secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          {initial ? 'Save changes' : 'Add station'}
        </Button>
      </div>
    </form>
  );
}