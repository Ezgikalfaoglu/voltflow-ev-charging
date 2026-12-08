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
