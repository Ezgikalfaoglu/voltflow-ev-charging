// MySQL access for the whole server, in the style used in the CENG 475 lectures (week 11-14):
// one DbService class, one shared instance (getDbServiceInstance), settings from the .env file.
// OWNER: PM.
//
// It uses the mysql2 package instead of mysql: the API is the same, but mysql2 also supports
// the default sign-in method of MySQL 8 (caching_sha2_password). The old mysql package fails
// there with ER_NOT_SUPPORTED_AUTH_MODE.
//
// Usage in route and query code (every call returns a Promise, so use await):
//   const rows = await db.all('SELECT * FROM stations WHERE city = ?', [city]);   // many rows
//   const row  = await db.get('SELECT * FROM stations WHERE id = ?', [id]);       // one row or undefined
//   const { lastInsertRowid } = await db.write(async (tx) => {                    // changes
//     return tx.run('INSERT INTO stations (name, address, city) VALUES (?, ?, ?)', [a, b, c]);
//   });
// Always pass values as parameters (?), never build SQL by concatenating user input.
//
// Why every change goes through db.write(fn):
//   1. fn runs inside one MySQL transaction (BEGIN ... COMMIT). If fn throws, everything it
//      did is rolled back (ROLLBACK), so the database never keeps half a change.
//   2. Writes from this server run one after another. Checks such as "is this slot still free?"
//      and the INSERT that follows can therefore never be interleaved with another request.
import mysql from 'mysql2';
import { dbSettings } from './config.js';

// Audit timestamps arrive from JavaScript as ISO strings ("2026-12-11T20:15:00.000Z").
// MySQL DATETIME wants "2026-12-11 20:15:00", so such parameters are converted on the way in.
const ISO_UTC = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.\d+)?Z$/;

function cleanParams(params) {
  return params.map((value) => {
    if (value === undefined) return null;
    if (typeof value === 'string') {
      const match = ISO_UTC.exec(value);
      if (match) return `${match[1]} ${match[2]}`;
    }
    return value;
  });
}

// DATETIME columns hold UTC; the API returns them as ISO strings with a trailing Z.
function typeCast(field, next) {
  if (field.type === 'DATETIME' || field.type === 'TIMESTAMP') {
    const text = field.string();
    return text === null ? null : `${text.replace(' ', 'T')}Z`;
  }
  return next();
}

// MySQL 8 signs users in with caching_sha2_password. Over a plain (non-TLS) connection the
// driver then needs the server's public key. Fetching it is only safe when nobody can sit
// between the app and MySQL: on this computer (localhost), or on a private network that you
// switch on explicitly with DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true (for example Railway's
// internal network). Without this, the first sign-in after every MySQL restart fails.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

export function connectionOptions(settings, extra = {}) {
  return {
    host: settings.host,
    port: settings.port,
    user: settings.user,
    password: settings.password,
    charset: 'utf8mb4',
    allowPublicKeyRetrieval: LOCAL_HOSTS.has(settings.host) || settings.allowPublicKeyRetrieval === true,
    ...extra,
  };
}

// Runs one query and returns its result, like the Promise wrapper in the lecture slides.
function runQuery(target, sql, params = []) {
  return new Promise((resolve, reject) => {
    target.query(sql, cleanParams(params), (err, results) => {
      if (err) reject(err);
      else resolve(results);
    });
  });
}

/** Read and change methods for code that runs inside db.write(). */
class Transaction {
  #connection;

  constructor(connection) {
    this.#connection = connection;
  }

  async all(sql, params = []) {
    return runQuery(this.#connection, sql, params);
  }

  async get(sql, params = []) {
    return (await this.all(sql, params))[0];
  }

  /** INSERT / UPDATE / DELETE. Returns { changes, lastInsertRowid }. */
  async run(sql, params = []) {
    const result = await runQuery(this.#connection, sql, params);
    return { changes: result.affectedRows, lastInsertRowid: result.insertId };
  }
}

let instance = null;

export class DbService {
  #pool;
  #queue = Promise.resolve();
  #closed = false;
  #closing = null;
  settings;

  /** Usually you do not call this yourself: use DbService.getDbServiceInstance(). */
  constructor(settings = dbSettings) {
    this.settings = { ...settings };
    this.#pool = mysql.createPool(
      connectionOptions(this.settings, {
        database: this.settings.database,
        connectionLimit: 10,
        decimalNumbers: true, // SUM() and AVG() come back as numbers, not strings
        typeCast,
      })
    );
  }

  /** The one shared instance for the running server (settings from .env). */
  static getDbServiceInstance() {
    if (!instance || instance.#closed) instance = new DbService();
    return instance;
  }

  /**
   * Creates the database itself if it does not exist yet (CREATE DATABASE IF NOT EXISTS).
   * Connects without choosing a database, because the database may not be there yet.
   */
  static async createDatabaseIfMissing(settings = dbSettings) {
    const connection = await DbService.#connectWithoutDatabase(settings);
    try {
      await runQuery(connection, `CREATE DATABASE IF NOT EXISTS ${mysql.escapeId(settings.database)} CHARACTER SET utf8mb4`);
    } finally {
      connection.end();
    }
  }

  /** Deletes the whole database (used by npm run db:reset and by the tests). */
  static async dropDatabase(settings = dbSettings) {
    const connection = await DbService.#connectWithoutDatabase(settings);
    try {
      await runQuery(connection, `DROP DATABASE IF EXISTS ${mysql.escapeId(settings.database)}`);
    } finally {
      connection.end();
    }
  }

  static #connectWithoutDatabase(settings) {
    const connection = mysql.createConnection(connectionOptions(settings));
    return new Promise((resolve, reject) => {
      connection.connect((err) => (err ? reject(friendlyConnectionError(err, settings)) : resolve(connection)));
    });
  }

  /** Checks that MySQL answers. Throws an error with a clear message when it does not. */
  async ping() {
    try {
      await runQuery(this.#pool, 'SELECT 1');
    } catch (err) {
      throw friendlyConnectionError(err, this.settings);
    }
  }

  /** SELECT many rows. Returns an array of plain objects (snake_case column names). */
  async all(sql, params = []) {
    this.#assertOpen();
    return runQuery(this.#pool, sql, params);
  }

  /** SELECT one row (or undefined). */
  async get(sql, params = []) {
    return (await this.all(sql, params))[0];
  }

  /** Changes are only allowed inside db.write(), so they always run in a transaction. */
  async run() {
    throw new Error('db.run() must be called inside db.write(async (tx) => { ... }) as tx.run().');
  }

  /**
   * Runs `fn(tx)` as one transaction. Writes are queued, so they never overlap.
   * Use await inside fn for every tx.all / tx.get / tx.run. Throwing inside fn rolls back.
   */
  write(fn) {
    const task = this.#queue.then(async () => {
      this.#assertOpen();
      const connection = await new Promise((resolve, reject) => {
        this.#pool.getConnection((err, conn) => (err ? reject(friendlyConnectionError(err, this.settings)) : resolve(conn)));
      });
      try {
        await runQuery(connection, 'START TRANSACTION');
        try {
          const result = await fn(new Transaction(connection));
          await runQuery(connection, 'COMMIT');
          return result;
        } catch (err) {
          await runQuery(connection, 'ROLLBACK').catch(() => {});
          throw err;
        }
      } finally {
        connection.release();
      }
    });
    this.#queue = task.catch(() => {}); // a failed write must not block later writes
    return task;
  }

  /** Runs a file with many statements (the schema). Separate connection with multipleStatements. */
  async execScript(sql) {
    this.#assertOpen();
    const connection = mysql.createConnection(
      connectionOptions(this.settings, { database: this.settings.database, multipleStatements: true })
    );
    try {
      await runQuery(connection, sql);
    } finally {
      connection.end();
    }
  }

  /** Waits for queued writes, then closes every connection. Safe to call twice. */
  close() {
    if (!this.#closing) {
      this.#closing = (async () => {
        await this.#queue;
        this.#closed = true;
        await new Promise((resolve) => this.#pool.end(() => resolve()));
      })();
    }
    return this.#closing;
  }

  #assertOpen() {
    if (this.#closed) throw new Error('Database is closed.');
  }
}

function friendlyConnectionError(err, settings) {
  const where = `${settings.user}@${settings.host}:${settings.port}`;
  const hints = {
    ECONNREFUSED: `MySQL is not running at ${settings.host}:${settings.port}. Start it (XAMPP: Start next to MySQL, Workbench/Homebrew: start the MySQL service) and try again.`,
    ER_ACCESS_DENIED_ERROR: `MySQL refused the user name or password for ${where}. Check DB_USER and DB_PASSWORD in your .env file.`,
    ER_NOT_SUPPORTED_AUTH_MODE: 'This MySQL account uses a sign-in method the driver cannot use. See docs/DATABASE.md, section "Troubleshooting".',
    ENOTFOUND: `The host "${settings.host}" was not found. Use DB_HOST=localhost in your .env file.`,
  };
  let hint = hints[err.code];
  if (!hint && /RSA public key/.test(err.message ?? '')) {
    hint =
      `MySQL at ${settings.host} needs its public key for the first sign-in. If the app and MySQL are on the same ` +
      'private network (for example on Railway), set DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true. See docs/DEPLOY_RAILWAY.md.';
  }
  if (!hint) return err;
  const friendly = new Error(hint);
  friendly.code = err.code;
  friendly.cause = err;
  return friendly;
}
