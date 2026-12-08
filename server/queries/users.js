// User queries. OWNER: Melike. Baseline contains the reads needed for login and registration.
import { camelRow } from '../lib/rows.js';

/** Remove the password hash and convert to camelCase. Always use this before sending a user to the client. */
export function toPublicUser(row) {
  if (!row) return null;
  const { passwordHash: _passwordHash, ...rest } = camelRow(row);
  return rest;
}

/** Includes password_hash. Only use inside the login flow. The email column is case-insensitive. */
export const findUserByEmail = (db, email) => db.get('SELECT * FROM users WHERE email = ?', [email.trim()]);

export const findUserById = (db, id) => db.get('SELECT * FROM users WHERE id = ?', [id]);

/** Create a customer account, returning null when the case-insensitive e-mail already exists. */
export function createUser(db, { name, email, passwordHash }) {
  return db.write((tx) => {
    if (tx.get('SELECT id FROM users WHERE email = ? COLLATE NOCASE', [email])) return null;
    const { lastInsertRowid } = tx.run(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [name, email, passwordHash, 'customer']
    );
    return tx.get('SELECT * FROM users WHERE id = ?', [lastInsertRowid]);
  });
}

const PROFILE_COLUMNS = Object.freeze({
  name: 'name',
  phone: 'phone',
  vehicleModel: 'vehicle_model',
  vehicleConnector: 'vehicle_connector',
  batteryKwh: 'battery_kwh',
});

/** Update only the editable fields of the signed-in user's profile. */
export function updateUserProfile(db, userId, values) {
  const entries = Object.entries(values).filter(([field]) => Object.hasOwn(PROFILE_COLUMNS, field));
  if (entries.length === 0) return Promise.resolve(findUserById(db, userId));

  const columns = entries.map(([field]) => `${PROFILE_COLUMNS[field]} = ?`).join(', ');
  const parameters = [...entries.map(([, value]) => value), userId];
  return db.write((tx) => {
    tx.run(`UPDATE users SET ${columns} WHERE id = ?`, parameters);
    return tx.get('SELECT * FROM users WHERE id = ?', [userId]);
  });
}

/** Replace the user's password hash and return whether a row was updated. */
export function updateUserPassword(db, userId, passwordHash) {
  return db.write((tx) =>
    tx.run('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]).changes > 0
  );
}

/** Delete the user; database foreign keys cascade to their reservations, sessions and notifications. */
export function deleteUser(db, userId) {
  return db.write((tx) => tx.run('DELETE FROM users WHERE id = ?', [userId]).changes > 0);
}
