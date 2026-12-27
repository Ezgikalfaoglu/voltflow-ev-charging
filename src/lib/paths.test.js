// Tests for the link builders in paths.js. OWNER: PM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterLoginPath, paths } from './paths.js';

test('paths.availability without a station opens the empty page', () => {
  assert.equal(paths.availability(), '/app/availability');
});

test('paths.availability with a station opens that station', () => {
  assert.equal(paths.availability(3), '/app/availability?station=3');
});

test('paths.availability with a station and a charger asks the grid to highlight that charger', () => {
  assert.equal(paths.availability(3, 7), '/app/availability?station=3&charger=7');
});

test('paths.availability ignores an empty charger', () => {
  assert.equal(paths.availability(3, null), '/app/availability?station=3');
  assert.equal(paths.availability(3, ''), '/app/availability?station=3');
});

test('afterLoginPath sends a customer back to the customer page asked for', () => {
  const customer = { role: 'customer' };
  assert.equal(afterLoginPath(customer, '/app/reservations'), '/app/reservations');
  assert.equal(afterLoginPath(customer, '/app/availability?station=3'), '/app/availability?station=3');
});

test('afterLoginPath sends an admin back to the admin page asked for', () => {
  assert.equal(afterLoginPath({ role: 'admin' }, '/admin/stations'), '/admin/stations');
});

test('afterLoginPath opens shared pages for both roles', () => {
  assert.equal(afterLoginPath({ role: 'admin' }, '/app/notifications'), '/app/notifications');
  assert.equal(afterLoginPath({ role: 'customer' }, '/app/profile'), '/app/profile');
});

test('afterLoginPath goes home when the role may not open the page', () => {
  assert.equal(afterLoginPath({ role: 'admin' }, '/app/reservations'), paths.admin.dashboard);
  assert.equal(afterLoginPath({ role: 'customer' }, '/admin/stations'), paths.dashboard);
});

test('afterLoginPath goes home without a page or with an outside address', () => {
  assert.equal(afterLoginPath({ role: 'customer' }), paths.dashboard);
  assert.equal(afterLoginPath({ role: 'customer' }, '//evil.example/app/x'), paths.dashboard);
  assert.equal(afterLoginPath({ role: 'customer' }, 'https://evil.example'), paths.dashboard);
  assert.equal(afterLoginPath({ role: 'admin' }, '/login'), paths.admin.dashboard);
});
