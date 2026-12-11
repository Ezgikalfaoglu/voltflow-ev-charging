// Database layer tests (MySQL, server/dbService.js). OWNER: PM.
// Covers: schema + seed, constraints, foreign keys, case-insensitive e-mail, serialized writes,
// rollback, timestamps, schema version check. Each test uses its own temporary database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { testDatabaseSettings } from './helpers/testServer.js';
import { DbService } from '../dbService.js';
import { ensureDatabase, openDatabase } from '../db/init.js';

/** Opens a fresh database with schema and demo data, runs fn, then deletes it. */
async function withDatabase(fn, { seed = true } = {}) {
  const settings = testDatabaseSettings();
  const db = await openDatabase(settings, { seed });
  try {
    await fn(db);
  } finally {
    await db.close();
    await DbService.dropDatabase(settings);
  }
}

const count = async (db, sql, params) => (await db.get(sql, params)).n;

test('a new database gets the schema and demo data', () =>
  withDatabase(async (db) => {
    assert.equal(await count(db, 'SELECT COUNT(*) AS n FROM users'), 5);
    assert.ok((await count(db, 'SELECT COUNT(*) AS n FROM stations')) >= 6);
    assert.ok((await count(db, 'SELECT COUNT(*) AS n FROM chargers')) >= 15);
    assert.ok((await count(db, 'SELECT COUNT(*) AS n FROM reservations')) > 20);
    assert.equal(await count(db, 'SELECT COUNT(*) AS n FROM charging_sessions WHERE status = ?', ['charging']), 1);
    const tables = await db.all(
      "SELECT table_name AS name, engine AS engine FROM information_schema.tables WHERE table_schema = ? ORDER BY table_name",
      [db.settings.database]
    );
    assert.deepEqual(
      tables.map((t) => t.name),
      ['availability_blocks', 'chargers', 'charging_sessions', 'notifications', 'reservations', 'schema_meta', 'stations', 'users']
    );
    assert.ok(tables.every((t) => t.engine === 'InnoDB'), 'every table uses InnoDB (foreign keys and transactions)');
  }));

test('db.run() outside db.write() is refused', () =>
  withDatabase(
    async (db) => {
      await assert.rejects(db.run('SELECT 1'), /inside db\.write/);
    },
    { seed: false }
  ));

test('CHECK constraints, foreign keys and the case-insensitive unique e-mail are enforced', () =>
  withDatabase(async (db) => {
    await assert.rejects(
      db.write(async (tx) => await tx.run("INSERT INTO users (name, email, password_hash, role) VALUES ('Bad', 'bad@x.io', 'h', 'superuser')")),
      // Error number 3819 on MySQL 8 (ER_CHECK_CONSTRAINT_VIOLATED), 4025 on MariaDB / XAMPP (ER_CONSTRAINT_FAILED)
      (err) => [3819, 4025].includes(err.errno)
    );
    await assert.rejects(
      db.write(async (tx) => await tx.run("INSERT INTO chargers (station_id, label, connector_type, power_kw, price_per_kwh) VALUES (9999, 'Z', 'CCS2', 50, 0.4)")),
      (err) => err.code === 'ER_NO_REFERENCED_ROW_2'
    );
    await assert.rejects(
      db.write(async (tx) => await tx.run("INSERT INTO users (name, email, password_hash) VALUES ('Dup', 'AYSE@voltflow.demo', 'h')")),
      (err) => err.code === 'ER_DUP_ENTRY' // e-mail is unique and case-insensitive
    );
    // A charger with reservation history cannot be deleted (ON DELETE RESTRICT).
    await assert.rejects(
      db.write(async (tx) => await tx.run('DELETE FROM chargers WHERE id = 1')),
      (err) => err.code === 'ER_ROW_IS_REFERENCED_2'
    );
  }));

test('deleting a user cascades to reservations, sessions and notifications', () =>
  withDatabase(async (db) => {
    const user = await db.get("SELECT id FROM users WHERE email = 'can@voltflow.demo'");
    assert.ok((await count(db, 'SELECT COUNT(*) AS n FROM reservations WHERE user_id = ?', [user.id])) > 0);
    await db.write(async (tx) => await tx.run('DELETE FROM users WHERE id = ?', [user.id]));
    assert.equal(await count(db, 'SELECT COUNT(*) AS n FROM reservations WHERE user_id = ?', [user.id]), 0);
    assert.equal(await count(db, 'SELECT COUNT(*) AS n FROM notifications WHERE user_id = ?', [user.id]), 0);
    assert.equal(
      await count(db, 'SELECT COUNT(*) AS n FROM charging_sessions cs LEFT JOIN reservations r ON r.id = cs.reservation_id WHERE r.id IS NULL'),
      0
    );
  }));

test('a failed write is rolled back completely', () =>
  withDatabase(async (db) => {
    const before = await count(db, 'SELECT COUNT(*) AS n FROM stations');
    await assert.rejects(
      db.write(async (tx) => {
        await tx.run("INSERT INTO stations (name, address, city) VALUES ('Temp', 'x', 'y')");
        throw new Error('boom');
      }),
      /boom/
    );
    assert.equal(await count(db, 'SELECT COUNT(*) AS n FROM stations'), before);
    // The queue keeps working after a failed write.
    await db.write(async (tx) => await tx.run("INSERT INTO stations (name, address, city) VALUES ('After', 'x', 'y')"));
    assert.equal(await count(db, 'SELECT COUNT(*) AS n FROM stations'), before + 1);
  }));

test('many parallel writes are serialized and none is lost', () =>
  withDatabase(async (db) => {
    const before = await count(db, 'SELECT COUNT(*) AS n FROM stations');
    // Each write reads the current count and inserts a name based on it. If two writes ran at
    // the same time they would read the same count and the UNIQUE name would clash.
    await Promise.all(
      Array.from({ length: 40 }, () =>
        db.write(async (tx) => {
          const { n } = await tx.get('SELECT COUNT(*) AS n FROM stations');
          await tx.run("INSERT INTO stations (name, address, city) VALUES (?, 'addr', 'Ankara')", [`Parallel ${n}`]);
        })
      )
    );
    assert.equal(await count(db, 'SELECT COUNT(*) AS n FROM stations'), before + 40);
  }));

test('audit timestamps are stored in UTC and returned as ISO strings with Z', () =>
  withDatabase(async (db) => {
    const stamp = '2026-12-11T20:15:42.123Z';
    await db.write(async (tx) =>
      await tx.run("INSERT INTO notifications (user_id, type, title, message, created_at) VALUES (1, 'system', 't', 'm', ?)", [stamp])
    );
    const row = await db.get("SELECT created_at FROM notifications WHERE title = 't'");
    assert.equal(row.created_at, '2026-12-11T20:15:42Z');
    const fresh = await db.get('SELECT created_at FROM users WHERE id = 1');
    assert.match(fresh.created_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    assert.ok(Math.abs(Date.parse(fresh.created_at) - Date.now()) < 5 * 60_000, 'default is the current UTC time');
  }));

test('an old schema version is rejected with a helpful message', () =>
  withDatabase(async (db) => {
    await db.write(async (tx) => await tx.run('UPDATE schema_meta SET version = 1'));
    await assert.rejects(ensureDatabase(db), /npm run db:reset/);
  }));

test('a wrong password gives a clear message', async () => {
  const settings = { ...testDatabaseSettings(), password: 'certainly-not-the-password' };
  await assert.rejects(DbService.createDatabaseIfMissing(settings), /DB_USER and DB_PASSWORD/);
});

test('every seeded confirmed or cancelled reservation has a charging session, like bookings made in the app', () =>
  withDatabase(async (db) => {
    const missing = await count(
      db,
      `SELECT COUNT(*) AS n FROM reservations r LEFT JOIN charging_sessions cs ON cs.reservation_id = r.id
        WHERE cs.id IS NULL`
    );
    assert.equal(missing, 0);
    const wrong = await count(
      db,
      `SELECT COUNT(*) AS n FROM reservations r JOIN charging_sessions cs ON cs.reservation_id = r.id
        WHERE (r.status = 'cancelled' AND cs.status <> 'cancelled')
           OR (r.status = 'confirmed' AND cs.status NOT IN ('scheduled', 'charging'))`
    );
    assert.equal(wrong, 0);
  }));
