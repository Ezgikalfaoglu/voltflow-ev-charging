// Unit tests for the charging calculation. OWNER: Berfin (dev/berfin-ozcelik).
import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateCharging } from './simulate.js';

const simulate = (overrides = {}) => simulateCharging({
  elapsedSeconds: 24,
  simSpeed: 60,
  chargerPowerKw: 150,
  vehiclePowerLimitKw: 50,
  batteryKwh: 60,
  startSoc: 20,
  targetSoc: 80,
  pricePerKwh: 0.55,
  ...overrides,
});

test('calculates energy, progress and cost using the vehicle limit and charging efficiency', () => {
  assert.deepEqual(simulate(), {
    energyKwh: 18,
    progressPct: 50,
    cost: 9.90,
    durationMinutes: 24,
    secondsToTarget: 24,
  });
});

test('uses the charger limit when it is lower and scales elapsed time by the simulation speed', () => {
  assert.deepEqual(simulate({ chargerPowerKw: 25, simSpeed: 120 }), {
    energyKwh: 18,
    progressPct: 50,
    cost: 9.90,
    durationMinutes: 48,
    secondsToTarget: 24,
  });
});

test('halves power for the part of a charge above 80 percent battery', () => {
  const atThreshold = simulate({ startSoc: 65, targetSoc: 95, elapsedSeconds: 12 });
  const afterThreshold = simulate({ startSoc: 65, targetSoc: 95 });

  assert.equal(atThreshold.energyKwh, 9);
  assert.equal(afterThreshold.energyKwh, 13.5);
  assert.equal(afterThreshold.progressPct, 75);
  assert.equal(afterThreshold.secondsToTarget, 12);
});

test('uses half power from the start when the battery is already above 80 percent', () => {
  const result = simulate({ startSoc: 85, targetSoc: 95, elapsedSeconds: 8 });

  assert.equal(result.energyKwh, 3);
  assert.equal(result.progressPct, 50);
  assert.equal(result.secondsToTarget, 8);
});

test('caps energy, cost and simulated duration at the target', () => {
  const complete = {
    energyKwh: 36,
    progressPct: 100,
    cost: 19.80,
    durationMinutes: 48,
    secondsToTarget: 0,
  };

  assert.deepEqual(simulate({ elapsedSeconds: 48 }), complete);
  assert.deepEqual(simulate({ elapsedSeconds: 600 }), complete);
});

test('reports 100 percent only once the full target is reached', () => {
  const beforeTarget = simulate({ elapsedSeconds: 47.99 });

  assert.equal(beforeTarget.progressPct, 99);
  assert.ok(beforeTarget.energyKwh < 36);
  assert.ok(beforeTarget.secondsToTarget > 0);
});

test('keeps energy at or below the target despite floating-point rounding', () => {
  const beforeTarget = simulate({
    batteryKwh: 28.9,
    vehiclePowerLimitKw: 120,
    startSoc: 30,
    targetSoc: 85,
    elapsedSeconds: 9.633333333333333,
  });

  assert.ok(beforeTarget.energyKwh <= 15.895);
  assert.equal(beforeTarget.progressPct, 99);
});

test('rounds the charging cost to cents', () => {
  const result = simulate({ elapsedSeconds: 23, pricePerKwh: 0.37 });

  assert.equal(result.energyKwh, 17.25);
  assert.equal(result.cost, 6.38);
});

test('treats a negative elapsed time as zero', () => {
  assert.deepEqual(simulate({ elapsedSeconds: -1 }), {
    energyKwh: 0,
    progressPct: 0,
    cost: 0,
    durationMinutes: 0,
    secondsToTarget: 48,
  });
});

test('finishes with no charge or cost when the battery is already at or above the target', () => {
  const complete = {
    energyKwh: 0,
    progressPct: 100,
    cost: 0,
    durationMinutes: 0,
    secondsToTarget: 0,
  };

  assert.deepEqual(simulate({ startSoc: 80 }), complete);
  assert.deepEqual(simulate({ startSoc: 90 }), complete);
});
