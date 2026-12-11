// Station and charger queries.
// OWNER: Melike (customer-facing reads and filters). The admin create/update/delete SQL lives in
// server/services/admin/ (Eda), see docs/API_CONTRACTS.md for the rules.
import { camelRow, camelRows } from '../lib/rows.js';

const STATION_LIST_SQL = `
  SELECT s.*,
         COUNT(c.id)                                                  AS charger_count,
         COALESCE(SUM(CASE WHEN c.status = 'operational' THEN 1 ELSE 0 END), 0) AS operational_count,
         COALESCE(MAX(c.power_kw), 0)                                 AS max_power_kw,
         MIN(c.price_per_kwh)                                         AS min_price,
         COALESCE(GROUP_CONCAT(DISTINCT c.connector_type), '')        AS connector_types
    FROM stations s
    LEFT JOIN chargers c ON c.station_id = s.id`;

// Text columns use MySQL's case-insensitive utf8mb4 collation, so ORDER BY name ignores letter case.
const LIST_ORDER_BY = {
  name: 's.name ASC, s.city ASC',
  power: 'max_power_kw DESC, s.name ASC',
  price: 'min_price ASC, s.name ASC',
};

function normalizeSearchText(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('tr-TR')
    .replaceAll('ı', 'i');
}

function shapeStation(row) {
  const station = camelRow(row);
  station.connectorTypes = station.connectorTypes ? station.connectorTypes.split(',').sort() : [];
  station.amenities = station.amenities ? station.amenities.split(',') : [];
  return station;
}

/** Active stations for customers (public), filtered using only parameterized values. */
export async function listActiveStations(db, { q, city, connector, minPower, sort } = {}) {
  const conditions = ["s.status = 'active'"];
  const params = [];

  if (city) {
    conditions.push('s.city = ?'); // case-insensitive collation
    params.push(city);
  }
  if (connector || minPower !== undefined) {
    const chargerConditions = [];
    if (connector) {
      chargerConditions.push('filtered_charger.connector_type = ?');
      params.push(connector);
    }
    if (minPower !== undefined) {
      chargerConditions.push('filtered_charger.power_kw >= ?');
      params.push(minPower);
    }
    conditions.push(`EXISTS (
      SELECT 1 FROM chargers filtered_charger
       WHERE filtered_charger.station_id = s.id AND ${chargerConditions.join(' AND ')}
    )`);
  }

  const orderBy = LIST_ORDER_BY[sort] ?? 's.city ASC, s.name ASC';
  const rows = await db.all(`${STATION_LIST_SQL} WHERE ${conditions.join(' AND ')} GROUP BY s.id ORDER BY ${orderBy}`, params);
  let stations = rows.map(shapeStation);

  if (q) {
    const needle = normalizeSearchText(q);
    stations = stations.filter((station) =>
      normalizeSearchText(`${station.name} ${station.address}`).includes(needle)
    );
  }
  return stations;
}

/** Every station, including inactive ones (admin screens). */
export async function listAllStations(db) {
  return (await db.all(`${STATION_LIST_SQL} GROUP BY s.id ORDER BY s.city, s.name`)).map(shapeStation);
}

export async function getStation(db, id) {
  const row = await db.get(`${STATION_LIST_SQL} WHERE s.id = ? GROUP BY s.id`, [id]);
  return row ? shapeStation(row) : null;
}

export const listChargersByStation = async (db, stationId) =>
  camelRows(await db.all('SELECT * FROM chargers WHERE station_id = ? ORDER BY label', [stationId]));

export const getCharger = async (db, id) => camelRow(await db.get('SELECT * FROM chargers WHERE id = ?', [id]));
