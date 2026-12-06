// Create a reservation. OWNER: Berfin (dev/berfin-ozcelik).
// A form with station, charger, date, start time and end time. The availability page can prefill
// it through the URL (?station=1&charger=2&start=...&end=...).
// State: `values` (the five fields), `errors` (one message per wrong field) and `submitting`
// (true while the request is running, so the button cannot be pressed twice).
// TODO(Berfin, B3): on 409 SLOT_UNAVAILABLE show the alternatives from err.details.alternatives as buttons.
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import ErrorState from '../../components/ErrorState.jsx';
import Input from '../../components/Input.jsx';
import LoadingState from '../../components/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import Select from '../../components/Select.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { notifyNotificationsChanged } from '../../hooks/useUnreadCount.js';
import { api } from '../../lib/api.js';
import { durationBetween, formatPrice } from '../../lib/format.js';
import { paths } from '../../lib/paths.js';
import { combine, nowLocalIso, todayLocal } from '../../../shared/time.js';
import { checkReservationForm, endTimesFor, halfHourTimes, valuesFromUrl } from './reservationForm.js';

export default function CreateReservationPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [values, setValues] = useState(() => valuesFromUrl(params));
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // The station list fills the first dropdown; the chosen station gives the chargers and opening hours.
  const stations = useAsync(() => api.get('/stations'), []);
  const details = useAsync(
    () => (values.stationId ? api.get(`/stations/${values.stationId}`) : Promise.resolve(null)),
    [values.stationId]
  );

  const loadedStation = details.data?.station;
  const station = loadedStation && String(loadedStation.id) === values.stationId ? loadedStation : null;
  const chargers = station?.chargers ?? [];
  const charger = chargers.find((item) => String(item.id) === values.chargerId);

  // Time dropdowns: every half hour inside the opening hours of the station.
  const times = station ? halfHourTimes(station.openingTime, station.closingTime) : [];
  const startTimes = times.slice(0, -1);
  const endTimes = endTimesFor(times, values.startTime);

  // Change one field and remove its error message.
  const setField = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  // A new station has other chargers and other opening hours, so those fields start again.
  const changeStation = (stationId) => {
    setValues((current) => ({ ...current, stationId, chargerId: '', startTime: '', endTime: '' }));
    setErrors({});
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    // 1. Check the form here first, for quick feedback.
    const found = checkReservationForm(values, nowLocalIso());
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    // 2. Send it. The server checks everything again and decides.
    setSubmitting(true);
    try {
      await api.post('/reservations', {
        chargerId: Number(values.chargerId),
        startTime: combine(values.date, values.startTime),
        endTime: combine(values.date, values.endTime),
      });
      toast.success('Reservation confirmed.');
      notifyNotificationsChanged(); // the bell shows the new "Reservation confirmed" notification
      navigate(paths.reservations);
    } catch (err) {
      // 3. The server refused. Its field messages use the same names as our fields.
      if (err.code === 'VALIDATION_ERROR') setErrors(err.details);
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const stationOptions = (stations.data?.stations ?? []).map((item) => ({ value: String(item.id), label: `${item.name} (${item.city})` }));
  const chargerOptions = chargers.map((item) => ({
    value: String(item.id),
    label: `${item.label} · ${item.connectorType} · ${item.powerKw} kW${item.status === 'operational' ? '' : ' (out of service)'}`,
  }));
  const timeOptions = (list) => list.map((time) => ({ value: time, label: time }));
  const hasTimes = values.date && values.startTime && values.endTime && values.endTime > values.startTime;

  return (
    <>
      <PageHeader title="New reservation" subtitle="Choose a charger and a time, then confirm." />

      {stations.loading && <LoadingState label="Loading stations..." />}
      {stations.error && <ErrorState error={stations.error} onRetry={stations.reload} />}
      {details.error && <ErrorState error={details.error} onRetry={details.reload} />}

      {!stations.loading && !stations.error && (
        <form className="card card__body stack" onSubmit={handleSubmit} noValidate aria-label="Reservation form">
          <div className="form-grid">
            <Select
              label="Station"
              name="stationId"
              value={values.stationId}
              onChange={(event) => changeStation(event.target.value)}
              options={stationOptions}
              placeholder="Choose a station"
              error={errors.stationId}
              required
            />
            <Select
              label="Charger"
              name="chargerId"
              value={values.chargerId}
              onChange={(event) => setField('chargerId', event.target.value)}
              options={chargerOptions}
              placeholder={station ? 'Choose a charger' : 'Choose a station first'}
              disabled={!station}
              error={errors.chargerId}
              required
            />
            <Input
              className="full"
              label="Date"
              name="date"
              type="date"
              min={todayLocal()}
              value={values.date}
              onChange={(event) => setField('date', event.target.value)}
              error={errors.date}
              required
            />
            <Select
              label="Start time"
              name="startTime"
              value={values.startTime}
              onChange={(event) => setField('startTime', event.target.value)}
              options={timeOptions(startTimes)}
              placeholder={station ? 'Choose a start time' : 'Choose a station first'}
              disabled={!station}
              error={errors.startTime}
              hint={station ? `Open from ${station.openingTime} to ${station.closingTime}` : undefined}
              required
            />
            <Select
              label="End time"
              name="endTime"
              value={values.endTime}
              onChange={(event) => setField('endTime', event.target.value)}
              options={timeOptions(endTimes)}
              placeholder={station ? 'Choose an end time' : 'Choose a station first'}
              disabled={!station}
              error={errors.endTime}
              hint="30 minutes to 4 hours"
              required
            />
          </div>

          <dl className="definition" aria-live="polite">
            <dt>Duration</dt>
            <dd>{hasTimes ? durationBetween(combine(values.date, values.startTime), combine(values.date, values.endTime)) : '-'}</dd>
            <dt>Price</dt>
            <dd>{charger ? `${formatPrice(charger.pricePerKwh)} (you pay for the energy delivered)` : '-'}</dd>
          </dl>

          <div className="row">
            <Button type="submit" variant="accent" icon="check" loading={submitting}>Confirm reservation</Button>
            <Button variant="secondary" to={paths.availability(values.stationId || undefined)}>Choose on the calendar</Button>
          </div>
        </form>
      )}
    </>
  );
}
