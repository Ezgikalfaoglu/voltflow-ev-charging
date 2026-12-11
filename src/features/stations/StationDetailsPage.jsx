// Station details, live-at-request availability and per-charger shortcuts. OWNER: Melike.
import { useParams } from 'react-router-dom';
import Badge, { StatusBadge } from '../../components/Badge.jsx';
import Button from '../../components/Button.jsx';
import DataTable from '../../components/DataTable.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import ErrorState from '../../components/ErrorState.jsx';
import Icon from '../../components/Icon.jsx';
import LoadingState from '../../components/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { api } from '../../lib/api.js';
import { formatPrice } from '../../lib/format.js';
import { paths } from '../../lib/paths.js';

function columnsForStation(stationId) {
  return [
    { key: 'label', header: 'Charger', sortable: true },
    { key: 'connectorType', header: 'Connector', sortable: true },
    { key: 'powerKw', header: 'Power', numeric: true, sortable: true, render: (c) => `${c.powerKw} kW` },
    { key: 'pricePerKwh', header: 'Price', numeric: true, sortable: true, render: (c) => formatPrice(c.pricePerKwh) },
    {
      key: 'status',
      header: 'Status',
      render: (charger) => (
        <div className="stack" style={{ gap: 'var(--space-1)' }}>
          <StatusBadge status={charger.status} />
          <Badge tone={charger.availableNow ? 'success' : 'neutral'}>
            {charger.availableNow ? 'Available now' : 'Not available now'}
          </Badge>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (charger) => (
        <div className="row">
          <Button size="sm" variant="secondary" to={paths.availability(stationId, charger.id)} aria-label={`Check availability for charger ${charger.label}`}>
            Find slots
          </Button>
          <Button
            size="sm"
            variant="accent"
            to={paths.newReservation(`?station=${stationId}&charger=${charger.id}`)}
            aria-label={`Start a reservation for charger ${charger.label}`}
          >
            Reserve
          </Button>
        </div>
      ),
    },
  ];
}

export default function StationDetailsPage() {
  const { id } = useParams();
  const { data, error, loading, reload } = useAsync(() => api.get(`/stations/${id}`), [id]);
  const station = data?.station;

  if (loading) return <LoadingState label="Loading station..." />;
  if (error) {
    return (
      <>
        <PageHeader title="Station" actions={<Button variant="secondary" to={paths.stations} icon="chevronLeft">All stations</Button>} />
        <ErrorState error={error} onRetry={error.status === 404 ? undefined : reload} title={error.status === 404 ? 'This station does not exist' : undefined} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={station.name}
        subtitle={`${station.address}, ${station.city}`}
        actions={
          <>
            <Button variant="secondary" to={paths.stations} icon="chevronLeft">All stations</Button>
            <Button variant="accent" to={paths.availability(station.id)} icon="calendar">Check availability</Button>
          </>
        }
      />

      <div className="grid grid--2" style={{ marginBottom: 'var(--space-5)' }}>
        <section className="card card__body">
          <h2 style={{ marginBottom: 'var(--space-3)' }}>About this station</h2>
          <p className="muted">{station.description}</p>
          <div className="chip-list" style={{ marginTop: 'var(--space-4)' }}>
            {station.amenities.map((item) => (
              <span key={item} className="chip">
                <Icon name="check" size={12} /> {item}
              </span>
            ))}
          </div>
        </section>
        <section className="card card__body">
          <h2 style={{ marginBottom: 'var(--space-3)' }}>Details</h2>
          <dl className="definition">
            <dt>Opening hours</dt>
            <dd>Open {station.openingTime} to {station.closingTime}</dd>
            <dt>Chargers</dt>
            <dd>{station.chargers.filter((charger) => charger.availableNow).length} of {station.chargerCount} available now</dd>
            <dt>Highest power</dt>
            <dd>{station.maxPowerKw} kW</dd>
            <dt>Status</dt>
            <dd><StatusBadge status={station.status} /></dd>
          </dl>
          {Number.isFinite(station.latitude) && Number.isFinite(station.longitude) ? (
            <a
              className="btn btn--secondary"
              href={`https://www.openstreetmap.org/?mlat=${station.latitude}&mlon=${station.longitude}#map=16/${station.latitude}/${station.longitude}`}
              target="_blank"
              rel="noreferrer"
              style={{ marginTop: 'var(--space-4)' }}
            >
              View on map <span className="sr-only">(opens in a new tab)</span>
            </a>
          ) : <p className="muted small" style={{ marginTop: 'var(--space-4)' }}>Map coordinates are not available.</p>}
        </section>
      </div>

      <h2 style={{ marginBottom: 'var(--space-3)' }}>Chargers</h2>
      {station.chargers.length > 0 ? (
        <DataTable columns={columnsForStation(station.id)} rows={station.chargers} caption={`Chargers at ${station.name}`} emptyMessage="This station has no chargers yet." />
      ) : (
        <div className="card"><EmptyState icon="bolt" title="No chargers at this station" message="There are no charging devices to show right now." /></div>
      )}
    </>
  );
}
