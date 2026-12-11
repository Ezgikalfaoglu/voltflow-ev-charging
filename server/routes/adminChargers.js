// Admin charger and availability-block management. OWNER: Eda (branch dev/turkan-eda-ulucay).
// Mounted at /api/admin/chargers behind requireAuth + requireRole('admin').
// Baseline: list chargers (optionally ?stationId=) and list the blocks of one charger.
// E2: POST / (create charger), PUT /:id (update, including status), DELETE /:id (409 with history).
// E3: POST /:id/blocks (409 listing the confirmed reservations inside the window), DELETE /blocks/:blockId.
//   The rules and SQL live in server/services/admin/chargers.js.
import { Router } from 'express';
import { parseId } from '../lib/validate.js';
import { camelRows } from '../lib/rows.js';
import { listBlocksForCharger } from '../queries/availability.js';
import { createCharger, updateCharger, deleteCharger, createBlock, deleteBlock } from '../services/admin/chargers.js';

const router = Router();

router.get('/', async (req, res) => {
  const stationId = req.query.stationId ? parseId(req.query.stationId, 'stationId') : null;
  const chargers = camelRows(
    await req.db.all(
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

router.get('/:id/blocks', async (req, res) => {
  res.json({ blocks: await listBlocksForCharger(req.db, parseId(req.params.id)) });
});

router.post('/', async (req, res) => {
  const charger = await createCharger(req.db, req.body ?? {});
  res.status(201).json({ charger });
});

router.post('/:id/blocks', async (req, res) => {
  const chargerId = parseId(req.params.id);
  const block = await createBlock(req.db, chargerId, req.body ?? {}, req.user.id);
  res.status(201).json({ block });
});

router.delete('/blocks/:blockId', async (req, res) => {
  await deleteBlock(req.db, parseId(req.params.blockId, 'blockId'));
  res.status(204).end();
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