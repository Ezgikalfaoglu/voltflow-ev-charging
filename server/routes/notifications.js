// Notification routes (always scoped to the signed-in user). OWNER: Melike (branch dev/melike-sahin).
// Mutations use the authenticated user's id and answer 404 for another user's notification.
import { Router } from 'express';
import { notFound } from '../lib/errors.js';
import { parseId } from '../lib/validate.js';
import { countUnread, deleteNotification, listNotifications, markAllNotificationsRead, markNotificationRead } from '../queries/notifications.js';

const router = Router();

router.get('/', async (req, res) => {
  const unreadOnly = req.query.unread === '1' || req.query.unread === 'true';
  res.json({ notifications: await listNotifications(req.db, req.user.id, { unreadOnly }) });
});

// Declared before "/:id" routes so "unread-count" is not read as an id.
router.get('/unread-count', async (req, res) => {
  res.json({ count: await countUnread(req.db, req.user.id) });
});

router.patch('/read-all', async (req, res) => {
  const updated = await markAllNotificationsRead(req.db, req.user.id);
  res.json({ updated });
});

router.patch('/:id/read', async (req, res) => {
  const id = parseId(req.params.id, 'notificationId');
  const notification = await markNotificationRead(req.db, req.user.id, id);
  if (!notification) throw notFound('Notification');
  res.json({ notification });
});

router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id, 'notificationId');
  const deleted = await deleteNotification(req.db, req.user.id, id);
  if (!deleted) throw notFound('Notification');
  res.status(204).end();
});

export default router;
