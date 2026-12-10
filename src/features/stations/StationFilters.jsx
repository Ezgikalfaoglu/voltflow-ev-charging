// Search and filtering controls for the public station directory. OWNER: Melike.
import { useEffect, useState } from 'react';
import Button from '../../components/Button.jsx';
import Input from '../../components/Input.jsx';
import Select from '../../components/Select.jsx';
import { CONNECTOR_TYPES } from '../../../shared/constants.js';

const POWER_OPTIONS = [50, 100, 150, 200, 250, 300, 350, 400];
const SORT_OPTIONS = [
  { value: 'name', label: 'Name (A to Z)' },
  { value: 'power', label: 'Power (highest first)' },
  { value: 'price', label: 'Price (lowest first)' },
  { value: 'availability', label: 'Availability (most first)' },
];

export default function StationFilters({ filters, cities = [], searchKey, navigationType, onChange, onClear, hasFilters }) {
  const [searchDraft, setSearchDraft] = useState(filters.q ?? '');
  const cityOptions = filters.city && !cities.includes(filters.city)
    ? [...cities, filters.city].sort((a, b) => a.localeCompare(b))
    : cities;

  // URL navigation (including back/forward) is the source of truth for the controls.
  useEffect(() => {
    setSearchDraft(filters.q ?? '');
  }, [filters.q]);

  useEffect(() => {
    if (navigationType === 'POP') setSearchDraft(filters.q ?? '');
  }, [searchKey, navigationType, filters.q]);

  useEffect(() => {
    const timer = setTimeout(() => onChange('q', searchDraft, { replace: true }), 300);
    return () => clearTimeout(timer);
  }, [searchDraft, onChange]);

  const reset = () => {
    setSearchDraft('');
    onClear();
  };

  return (
    <section className="card card__body" aria-label="Filter stations" style={{ marginBottom: 'var(--space-5)' }}>
      <div className="filters">
        <Input
          label="Search name or address"
          name="q"
          type="search"
          placeholder="For example, Kızılay"
          value={searchDraft}
          onChange={(event) => setSearchDraft(event.target.value)}
        />
        <Select
          label="City"
          name="city"
          value={filters.city ?? ''}
          onChange={(event) => onChange('city', event.target.value)}
          options={cityOptions.map((city) => ({ value: city, label: city }))}
          placeholder="All cities"
        />
        <Select
          label="Connector"
          name="connector"
          value={filters.connector ?? ''}
          onChange={(event) => onChange('connector', event.target.value)}
          options={CONNECTOR_TYPES.map((connector) => ({ value: connector, label: connector }))}
          placeholder="All connectors"
        />
        <Select
          label="Minimum power"
          name="minPower"
          value={filters.minPower ?? ''}
          onChange={(event) => onChange('minPower', event.target.value)}
          options={POWER_OPTIONS.map((power) => ({ value: String(power), label: `${power} kW or more` }))}
          placeholder="Any power"
        />
        <Select
          label="Sort by"
          name="sort"
          value={filters.sort ?? ''}
          onChange={(event) => onChange('sort', event.target.value)}
          options={SORT_OPTIONS}
          placeholder="Recommended"
        />
        <label className="row" style={{ minHeight: 44, gap: 'var(--space-2)' }}>
          <input
            type="checkbox"
            name="available"
            checked={filters.available === '1'}
            onChange={(event) => onChange('available', event.target.checked ? '1' : '')}
          />
          Available now
        </label>
        <Button variant="secondary" size="sm" onClick={reset} disabled={!hasFilters && !searchDraft.trim()}>Reset filters</Button>
      </div>
    </section>
  );
}
