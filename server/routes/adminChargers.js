// Admin charger and availability-block management. OWNER: Eda (branch dev/turkan-eda-ulucay).
// Mounted at /api/admin/chargers behind requireAuth + requireRole('admin').
// Baseline: list chargers (optionally ?stationId=) and list the blocks of one charger.
// E2: POST / (create charger), PUT /:id (update, including status), DELETE /:id (409 with history).
//   The rules and SQL live in server/services/admin/chargers.js.
// TODO(Eda): POST /:id/blocks, DELETE /blocks/:blockId (E3).
//   Creating a block over a confirmed reservation must answer 409 and name the reservation.
import { Router } from 'express';
import { notImplemented } from '../lib/errors.js';
import { parseId } from '../lib/validate.js';
import { camelRows } from '../lib/rows.js';
import { listBlocksForCharger } from '../queries/availability.js';
import { EDA } from '../../shared/owners.js';
import { createCharger, updateCharger, deleteCharger } from '../services/admin/chargers.js';

const router = Router();

router.get('/', (req, res) => {
  const stationId = req.query.stationId ? parseId(req.query.stationId, 'stationId') : null;
  const chargers = camelRows(
    req.db.all(
      `SELECT c.id, c.station_id, c.label, c.connector_type, c.power_kw, c.status, c.price_per_kwh,
              s.name AS station_name
         FROM chargers c JOIN stations s ON s.id = c.station_id
        ${stationId ? 'WHERE c.station_id = ?' : ''}
        ORDER BY s.name, c.label`,
      stationId ? [stationId] : []
    )
  );
  res.json({ chargers });
});

router.get('/:id/blocks', (req, res) => {
  res.json({ blocks: listBlocksForCharger(req.db, parseId(req.params.id)) });
});

router.post('/', async (req, res) => {
  const charger = await createCharger(req.db, req.body ?? {});
  res.status(201).json({ charger });
});

router.post('/:id/blocks', () => {
  throw notImplemented(EDA, 'Block a time window');
});

router.delete('/blocks/:blockId', () => {
  throw notImplemented(EDA, 'Remove availability block');
});

router.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const charger = await updateCharger(req.db, id, req.body ?? {});
  res.json({ charger });
});

router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  await deleteCharger(req.db, id);
  res.status(204).end();
});

export default router;