// Test helper: starts the real Express app on a random port with its own MySQL database.
// OWNER: PM. Use it in every API test:
//   const t = await startTestServer();
//   const { status, body } = await t.request('GET', '/api/stations');
//   await t.close();
//
// Every call creates a new, empty database (voltflow_test_<number>) on the MySQL server from
// your .env file, fills it with the demo data, and deletes it again in close(). Your own
// development database (DB_NAME) is never touched.
process.env.BCRYPT_ROUNDS = process.env.BCRYPT_ROUNDS || '4'; // fast hashing in tests

import crypto from 'node:crypto';

const { createApp } = await import('../../app.js');
const { DEMO_ACCOUNTS } = await import('../../db/seed.js');
const { dbSettings } = await import('../../config.js');
const { DbService } = await import('../../dbService.js');

export { DEMO_ACCOUNTS };

/** Settings for a brand-new test database with a unique name. */
export function testDatabaseSettings() {
  const suffix = `${process.pid}_${crypto.randomBytes(4).toString('hex')}`;
  return { ...dbSettings, database: `voltflow_test_${suffix}` };
}

export async function startTestServer() {
  const database = testDatabaseSettings();
  let ctx;
  let server;
  let base;

  async function boot() {
    ctx = await createApp({ database, jwtSecret: 'test-secret' });
    server = await new Promise((resolve) => {
      const s = ctx.app.listen(0, '127.0.0.1', () => resolve(s));
    });
    base = `http://127.0.0.1:${server.address().port}`;
  }

  async function shutdown() {
    await new Promise((resolve) => server.close(resolve));
    await ctx.close();
  }

  await boot();

  const api = {
    get db() {
      return ctx.db;
    },
    database,
    /** Returns { status, body }. `token` adds the Authorization header. */
    async request(method, url, { token, body } = {}) {
      const response = await fetch(base + url, {
        method,
        headers: {
          ...(body ? { 'content-type': 'application/json' } : {}),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const text = await response.text();
      return { status: response.status, body: text ? JSON.parse(text) : null };
    },
    /** Log in and return the token. */
    async login(email, password) {
      const { status, body } = await api.request('POST', '/api/auth/login', { body: { email, password } });
      if (status !== 200) throw new Error(`Login failed for ${email}: ${status} ${JSON.stringify(body)}`);
      return body.token;
    },
    loginAdmin: () => api.login(DEMO_ACCOUNTS.admin.email, DEMO_ACCOUNTS.admin.password),
    loginCustomer: (account = DEMO_ACCOUNTS.customer) => api.login(account.email, account.password),
    /** Stop the server and start it again on the same MySQL database (simulates a restart). */
    async restart() {
      await shutdown();
      await boot();
    },
    /** Stop the server and delete its test database. */
    async close() {
      await shutdown();
      await DbService.dropDatabase(database);
    },
  };
  return api;
}
