// Database initialisation: creates the MySQL database, its tables and the demo data when the
// database is empty. OWNER: PM.
//   npm run db:init     creates the database (DB_NAME in .env) if it does not exist yet
//   npm run db:reset    deletes it and creates it again with fresh demo data
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dbSettings } from '../config.js';
import { DbService } from '../dbService.js';
import { seedDatabase } from './seed.js';

/** Bump this whenever schema.sql changes. Old databases are rejected with a clear message. */
export const SCHEMA_VERSION = 2; // 2 = MySQL schema (1 was the earlier SQLite version)

const schemaPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'schema.sql');

/** Create tables (and seed data) when the database is new; verify the version otherwise. */
export async function ensureDatabase(db, { seed = true } = {}) {
  const tables = await db.all(
    'SELECT table_name AS name FROM information_schema.tables WHERE table_schema = ?',
    [db.settings.database]
  );
  const names = new Set(tables.map((table) => table.name));

  if (names.size === 0) {
    await db.execScript(fs.readFileSync(schemaPath, 'utf8'));
    await db.write((tx) => tx.run('INSERT INTO schema_meta (id, version) VALUES (1, ?)', [SCHEMA_VERSION]));
    if (seed) await seedDatabase(db);
    return { created: true };
  }

  const meta = names.has('schema_meta') ? await db.get('SELECT version FROM schema_meta WHERE id = 1') : undefined;
  if (meta?.version !== SCHEMA_VERSION) {
    throw new Error(
      `The MySQL database "${db.settings.database}" has schema version ${meta?.version ?? 'unknown'}, ` +
        `but the code expects ${SCHEMA_VERSION}. Run "npm run db:reset" to recreate it with the current schema and demo data.`
    );
  }
  return { created: false };
}

/** Make sure the database exists, connect, and create tables when needed. Returns the DbService. */
export async function openDatabase(settings = dbSettings, { seed = true } = {}) {
  await DbService.createDatabaseIfMissing(settings);
  const db = new DbService(settings);
  try {
    await db.ping();
    await ensureDatabase(db, { seed });
    return db;
  } catch (err) {
    await db.close();
    throw err;
  }
}

// Allow "node server/db/init.js" from the command line.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await DbService.createDatabaseIfMissing(dbSettings);
    const db = new DbService(dbSettings);
    try {
      const { created } = await ensureDatabase(db);
      console.log(
        created
          ? `MySQL database "${dbSettings.database}" created with demo data.`
          : `MySQL database "${dbSettings.database}" already exists and is up to date.`
      );
    } finally {
      await db.close();
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
