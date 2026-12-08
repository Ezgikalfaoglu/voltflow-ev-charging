// Admin station management. OWNER: Eda (branch dev/turkan-eda-ulucay). Mounted at /api/admin/stations
// behind requireAuth + requireRole('admin') in routes/index.js.
// Baseline: GET list (all stations, including inactive).
// TODO(Eda): POST (create), PUT /:id (update), DELETE /:id.
//   Delete rule: refuse with 409 when the station has any reservation history; the message should
//   suggest setting the station to "inactive" instead. A station without history is deleted together
//   with its chargers (ON DELETE CASCADE).
import { Router } from 'express';
import { notImplemented } from '../lib/errors.js';
import { listAllStations } from '../queries/stations.js';
import { EDA } from '../../shared/owners.js';
import { parseId } from '../lib/validate.js';
import { createStation, updateStation } from '../services/admin/stations.js';

const router = Router();

router.get('/', (req, res) => {
  res.json({ stations: listAllStations(req.db) });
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

router.delete('/:id', () => {
  throw notImplemented(EDA, 'Delete station');
});

export default router;
