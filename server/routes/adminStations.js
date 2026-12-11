// Admin station management. OWNER: Eda (branch dev/turkan-eda-ulucay). Mounted at /api/admin/stations
// behind requireAuth + requireRole('admin') in routes/index.js.
// GET list (all stations, including inactive), POST create, PUT /:id update, DELETE /:id.
// The rules and SQL live in server/services/admin/stations.js; this file only reads the request
// and sends the answer.
import { Router } from 'express';
import { listAllStations } from '../queries/stations.js';
import { parseId } from '../lib/validate.js';
import { createStation, updateStation, deleteStation } from '../services/admin/stations.js';

const router = Router();

router.get('/', async (req, res) => {
  res.json({ stations: await listAllStations(req.db) });
});

router.post('/', async (req, res) => {
  const station = await createStation(req.db, req.body ?? {});
  res.status(201).json({ station });
});

router.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const station = await updateStation(req.db, id, req.body ?? {});
  res.json({ station });
});

router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  await deleteStation(req.db, id);
  res.status(204).end();
});

export default router;