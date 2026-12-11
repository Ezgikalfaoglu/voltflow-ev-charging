// Deletes the MySQL database (DB_NAME in .env) and creates it again with fresh demo data.
// Use this after pulling a schema change or when the demo dates have gone stale.
// Stop the server first (Ctrl+C), so it does not keep using the old tables.
import { dbSettings } from '../server/config.js';
import { DbService } from '../server/dbService.js';
import { ensureDatabase } from '../server/db/init.js';

try {
  await DbService.dropDatabase(dbSettings);
  console.log(`Old MySQL database "${dbSettings.database}" removed. Creating a fresh one...`);
  await DbService.createDatabaseIfMissing(dbSettings);
  const db = new DbService(dbSettings);
  try {
    await ensureDatabase(db);
  } finally {
    await db.close();
  }
  console.log(`MySQL database "${dbSettings.database}" created with demo data.`);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
