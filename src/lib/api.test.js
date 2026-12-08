// Tests for the fetch wrapper in api.js. OWNER: PM.
// fetch, localStorage and window are replaced by small fakes, so no server or browser is needed.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { api, ApiError, setToken, clearToken } from './api.js';

let calls;

function fakeFetch(status = 200, payload = { ok: true }) {
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: status >= 200 && status < 300, status, json: async () => payload };
  };
}

beforeEach(() => {
  calls = [];
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  globalThis.window = { dispatchEvent: () => {} };
  clearToken();
  fakeFetch();
});

test('api.delete with a body sends it as JSON', async () => {
  setToken('abc');
  await api.delete('/users/profile', { password: 'Secret123!' });
  const { url, options } = calls[0];
  assert.equal(url, '/api/users/profile');
  assert.equal(options.method, 'DELETE');
  assert.equal(options.headers['Content-Type'], 'application/json');
  assert.equal(options.headers.Authorization, 'Bearer abc');
  assert.deepEqual(JSON.parse(options.body), { password: 'Secret123!' });
});

test('api.delete without a body sends no body and no Content-Type', async () => {
  await api.delete('/notifications/3');
  const { options } = calls[0];
  assert.equal(options.method, 'DELETE');
  assert.equal(options.body, undefined);
  assert.equal(options.headers['Content-Type'], undefined);
});

test('a refused DELETE throws ApiError with the server fields', async () => {
  fakeFetch(400, { error: { code: 'WRONG_PASSWORD', message: 'Password is incorrect.', details: { password: 'Wrong' } } });
  await assert.rejects(api.delete('/users/profile', { password: 'x' }), (err) => {
    assert.ok(err instanceof ApiError);
    assert.equal(err.status, 400);
    assert.equal(err.code, 'WRONG_PASSWORD');
    assert.equal(err.details.password, 'Wrong');
    return true;
  });
});
