// Admin charging price management. OWNER: Melike (branch dev/melike-sahin). Mounted at /api/admin/pricing.
// Price writes affect chargers only; running sessions retain their price_per_kwh snapshot.
import { Router } from 'express';
import { badRequest, notFound } from '../lib/errors.js';
import { parseId } from '../lib/validate.js';
import { camelRows } from '../lib/rows.js';

const router = Router();

router.get('/', async (req, res) => {
  const chargers = camelRows(
    await req.db.all(
      `SELECT c.id, c.station_id, c.label, c.connector_type, c.power_kw, c.status, c.price_per_kwh,
              s.name AS station_name, s.city AS station_city
         FROM chargers c JOIN stations s ON s.id = c.station_id
        ORDER BY s.name, c.label`
    )
  );
  res.json({ chargers });
});

function parsePrice(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 5 || !/^\d+(?:\.\d{1,2})?$/.test(String(value))) {
    throw badRequest('Price must be a number greater than 0 and at most 5, with no more than 2 decimal places.', {
      pricePerKwh: 'Enter a price greater than 0 and at most 5 with up to 2 decimal places.',
    });
  }
  return value;
}

router.put('/station/:stationId', async (req, res) => {
  const stationId = parseId(req.params.stationId, 'stationId');
  const pricePerKwh = parsePrice(req.body?.pricePerKwh);
  const result = await req.db.write(async (tx) => {
    const station = await tx.get('SELECT id FROM stations WHERE id = ?', [stationId]);
    if (!station) throw notFound('Station');
    const { changes: updatedCount } = await tx.run('UPDATE chargers SET price_per_kwh = ? WHERE station_id = ?', [pricePerKwh, stationId]);
    return { updatedCount };
  });
  res.json({ stationId, pricePerKwh, updatedCount: result.updatedCount });
});

router.put('/:chargerId', async (req, res) => {
  const chargerId = parseId(req.params.chargerId, 'chargerId');
  const pricePerKwh = parsePrice(req.body?.pricePerKwh);
  const charger = await req.db.write(async (tx) => {
    const existing = await tx.get('SELECT id FROM chargers WHERE id = ?', [chargerId]);
    if (!existing) throw notFound('Charger');
    await tx.run('UPDATE chargers SET price_per_kwh = ? WHERE id = ?', [pricePerKwh, chargerId]);
    return camelRows(await tx.all(
      `SELECT c.id, c.station_id, c.label, c.connector_type, c.power_kw, c.status, c.price_per_kwh,
              s.name AS station_name, s.city AS station_city
         FROM chargers c JOIN stations s ON s.id = c.station_id
        WHERE c.id = ?`,
      [chargerId]
    ))[0];
  });
  res.json({ charger });
});

export default router;
