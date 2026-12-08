// Block and unblock time windows for one charger (E3). OWNER: Eda (dev/turkan-eda-ulucay).
// Props:
//   charger    the charger whose blocks are shown ({ id, label, stationName }), or null when closed
//   open       whether the dialog is visible
//   onClose    closes the dialog
//   onChanged  called after a block was added or removed (the page can reload if it wants to)
// A window over a confirmed reservation is refused by the server (409); the dialog then lists
// those reservations so the admin knows which bookings are in the way.
// Example:
//   <BlockTimeDialog charger={blockFor} open={Boolean(blockFor)} onClose={() => setBlockFor(null)} />
import { useState } from 'react';
import Button from '../../../components/Button.jsx';
import EmptyState from '../../../components/EmptyState.jsx';
import ErrorState from '../../../components/ErrorState.jsx';
import Input from '../../../components/Input.jsx';
import LoadingState from '../../../components/LoadingState.jsx';
import Modal from '../../../components/Modal.jsx';
import { useToast } from '../../../components/Toast.jsx';
import { useAsync } from '../../../hooks/useAsync.js';
import { api } from '../../../lib/api.js';
import { formatTimeRange } from '../../../lib/format.js';
import { hasErrors, requiredError, validateForm } from '../../../lib/validators.js';
import { todayLocal } from '../../../../shared/time.js';

const EMPTY = { date: todayLocal(), start: '', end: '', reason: '' };

const RULES = {
  date: (v) => requiredError(v, 'Date'),
  start: (v) => requiredError(v, 'Start time'),
  end: (v, all) => {
    if (!v) return 'End time is required.';
    return all.start && v <= all.start ? 'End must be after start.' : '';
  },
};

export default function BlockTimeDialog({ charger, open, onClose, onChanged }) {
  const toast = useToast();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [clashes, setClashes] = useState([]); // confirmed reservations that stopped the last attempt
  const [saving, setSaving] = useState(false);
  const chargerId = charger?.id;
  const { data, error, loading, reload } = useAsync(
    () => (chargerId ? api.get(`/admin/chargers/${chargerId}/blocks`) : Promise.resolve({ blocks: [] })),
    [chargerId]
  );
  const blocks = data?.blocks ?? [];

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((v) => ({ ...v, [name]: value }));
    if (errors[name]) setErrors((e) => ({ ...e, [name]: '' }));
  };

  const close = () => {
    setValues(EMPTY);
    setErrors({});
    setClashes([]);
    onClose();
  };

  const addBlock = async (event) => {
    event.preventDefault();
    setClashes([]);
    const found = validateForm(values, RULES);
    setErrors(found);
    if (hasErrors(found)) return;
    setSaving(true);
    try {
      await api.post(`/admin/chargers/${chargerId}/blocks`, {
        startTime: `${values.date}T${values.start}`,
        endTime: `${values.date}T${values.end}`,
        reason: values.reason,
      });
      toast.success('The time window is blocked.');
      setValues(EMPTY);
      reload();
      onChanged?.();
    } catch (err) {
      if (err.status === 409) setClashes(err.details.reservations ?? []);
      else if (err.details) setErrors({ start: err.details.startTime, end: err.details.endTime, reason: err.details.reason });
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const removeBlock = async (block) => {
    try {
      await api.delete(`/admin/chargers/blocks/${block.id}`);
      toast.success('The block was removed.');
      reload();
      onChanged?.();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Modal open={open} title={charger ? `Block time: ${charger.stationName} ${charger.label}` : 'Block time'} onClose={close} size="lg">
      <form className="stack" onSubmit={addBlock} noValidate>
        <div className="grid grid--3">
          <Input label="Date" name="date" type="date" value={values.date} onChange={handleChange} error={errors.date} required />
          <Input label="From" name="start" type="time" value={values.start} onChange={handleChange} error={errors.start} required />
          <Input label="To" name="end" type="time" value={values.end} onChange={handleChange} error={errors.end} required />
        </div>
        <Input label="Reason" name="reason" value={values.reason} onChange={handleChange} error={errors.reason} hint="For example Scheduled maintenance" />

        {clashes.length > 0 && (
          <div className="form-error" role="alert">
            <div>
              <strong>These confirmed reservations are inside the window:</strong>
              <ul>
                {clashes.map((r) => (
                  <li key={r.id}>
                    {formatTimeRange(r.startTime, r.endTime)} ({r.customerName})
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <div className="row">
          <Button type="submit" variant="primary" icon="clock" loading={saving}>
            Block this window
          </Button>
        </div>
      </form>

      <h3 style={{ marginTop: 'var(--space-5)' }}>Existing blocks</h3>
      {loading && <LoadingState label="Loading blocks..." />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && blocks.length === 0 && <EmptyState title="No blocks" message="This charger has no blocked time windows." />}
      {blocks.length > 0 && (
        <ul className="stack">
          {blocks.map((b) => (
            <li key={b.id} className="row row--between">
              <span>
                {formatTimeRange(b.startTime, b.endTime)} · {b.reason}
              </span>
              <Button size="sm" variant="secondary" icon="trash" onClick={() => removeBlock(b)} aria-label={`Remove block ${formatTimeRange(b.startTime, b.endTime)}`}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}