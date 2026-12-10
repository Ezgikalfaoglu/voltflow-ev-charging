// Searchable, URL-addressable public charging station directory. OWNER: Melike (dev/melike-sahin).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigationType, useSearchParams } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import ErrorState from '../../components/ErrorState.jsx';
import LoadingState from '../../components/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import StationCard from '../../components/StationCard.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { api } from '../../lib/api.js';
import StationFilters from './StationFilters.jsx';

const FILTER_KEYS = ['q', 'city', 'connector', 'minPower', 'available', 'availability', 'sort'];
const API_FILTER_KEYS = ['q', 'city', 'connector', 'minPower', 'available', 'sort'];

function valuesFromParams(params) {
  const availableValue = (params.get('available') ?? params.get('availability') ?? '').toLowerCase();
  return {
    q: params.get('q') ?? '',
    city: params.get('city') ?? '',
    connector: params.get('connector') ?? '',
    minPower: params.get('minPower') ?? '',
    available: ['1', 'true'].includes(availableValue) ? '1' : '',
    sort: params.get('sort') ?? '',
  };
}

function queryFromParams(params) {
  const canonical = new URLSearchParams();
  for (const key of API_FILTER_KEYS) {
    const value = params.get(key) ?? (key === 'available' ? params.get('availability') : null);
    if (value?.trim()) canonical.set(key, value.trim());
  }
  return canonical.toString();
}

function cityNames(stations = []) {
  return [...new Set(stations.map((station) => station.city).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export default function StationDirectoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigationType = useNavigationType();
  const urlKey = searchParams.toString();
  const currentUrlRef = useRef(urlKey);
  currentUrlRef.current = urlKey;
  const filters = useMemo(() => valuesFromParams(searchParams), [urlKey]);
  const apiQuery = useMemo(() => queryFromParams(searchParams), [urlKey]);
  const initialApiQuery = useRef(apiQuery);
  const cityRequestStarted = useRef(false);
  const [cities, setCities] = useState([]);
  const [citiesLoaded, setCitiesLoaded] = useState(false);
  const { data, error, loading, reload } = useAsync(
    () => api.get(`/stations${apiQuery ? `?${apiQuery}` : ''}`),
    [apiQuery]
  );
  const stations = data?.stations ?? [];

  useEffect(() => {
    if (citiesLoaded) return undefined;
    if (initialApiQuery.current === '' && apiQuery === '') {
      if (data) {
        setCities(cityNames(data.stations));
        setCitiesLoaded(true);
      }
      return undefined;
    }

    if (cityRequestStarted.current) return undefined;
    cityRequestStarted.current = true;
    api.get('/stations')
      .then((result) => {
        setCities(cityNames(result.stations));
        setCitiesLoaded(true);
      })
      .catch(() => {
        setCities(cityNames(data?.stations));
        setCitiesLoaded(true);
      });
    return undefined;
  }, [apiQuery, citiesLoaded, data]);

  const changeFilter = useCallback((key, value, { replace = false } = {}) => {
    const next = new URLSearchParams(currentUrlRef.current);
    if (key === 'available') next.delete('availability');
    if (value === '') next.delete(key);
    else next.set(key, value);
    const nextKey = next.toString();
    if (nextKey === currentUrlRef.current) return;
    currentUrlRef.current = nextKey;
    setSearchParams(next, { replace });
  }, [setSearchParams]);

  const clearFilters = useCallback(() => {
    const next = new URLSearchParams(currentUrlRef.current);
    FILTER_KEYS.forEach((key) => next.delete(key));
    const nextKey = next.toString();
    if (nextKey === currentUrlRef.current) return;
    currentUrlRef.current = nextKey;
    setSearchParams(next);
  }, [setSearchParams]);

  const hasFilters = FILTER_KEYS.some((key) => searchParams.has(key));

  return (
    <>
      <PageHeader title="Find a charging station" subtitle="Search stations and compare their chargers, power and prices." />
      <StationFilters
        filters={filters}
        cities={cities}
        searchKey={urlKey}
        navigationType={navigationType}
        onChange={changeFilter}
        onClear={clearFilters}
        hasFilters={hasFilters}
      />
      {loading && <LoadingState label="Loading stations..." />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {!loading && !error && (
        <>
          <p className="muted" aria-live="polite" style={{ marginBottom: 'var(--space-4)' }}>
            {stations.length} {stations.length === 1 ? 'station' : 'stations'} found
          </p>
          {stations.length === 0 ? (
            <EmptyState
              icon="pin"
              title="No stations match your filters"
              message="Try changing your search or reset all filters."
              action={<Button variant="secondary" onClick={clearFilters}>Reset filters</Button>}
            />
          ) : (
            <div className="grid grid--auto">
              {stations.map((station) => <StationCard key={station.id} station={station} />)}
            </div>
          )}
        </>
      )}
    </>
  );
}
