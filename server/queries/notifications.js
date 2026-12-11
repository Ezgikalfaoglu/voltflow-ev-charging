// Notification queries. OWNER: Melike.
// Reminder generation and "slot available" fan-out are outside the notification-centre scope.
import { camelRow, camelRows } from '../lib/rows.js';

const shape = (row) => ({ ...row, is_read: Boolean(row.is_read) });

export async function listNotifications(db, userId, { unreadOnly = false } = {}) {
  const where = unreadOnly ? 'AND is_read = 0' : '';
  const rows = await db.all(`SELECT * FROM notifications WHERE user_id = ? ${where} ORDER BY created_at DESC, id DESC`, [userId]);
  return camelRows(rows.map(shape));
}

export const countUnread = async (db, userId) =>
  (await db.get('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0', [userId])).count;

/** Mark one of the user's notifications as read; return null when it is not theirs or missing. */
export function markNotificationRead(db, userId, notificationId) {
  return db.write(async (tx) => {
    const existing = await tx.get('SELECT * FROM notifications WHERE id = ? AND user_id = ?', [notificationId, userId]);
    if (!existing) return null;
    if (!existing.is_read) {
      await tx.run('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [notificationId, userId]);
    }
    const updated = await tx.get('SELECT * FROM notifications WHERE id = ? AND user_id = ?', [notificationId, userId]);
    return { ...camelRow(shape(updated)), isRead: true };
  });
}

/** Mark every unread notification belonging to the user as read and return the affected count. */
export function markAllNotificationsRead(db, userId) {
  return db.write(async (tx) =>
    (await tx.run('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0', [userId])).changes
  );
}

/** Delete one of the user's notifications; return false when it is not theirs or missing. */
export function deleteNotification(db, userId, notificationId) {
  return db.write(async (tx) =>
    (await tx.run('DELETE FROM notifications WHERE id = ? AND user_id = ?', [notificationId, userId])).changes > 0
  );
}
