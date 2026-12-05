// State changes and progress for simulated charging sessions. OWNER: Berfin.
import { toLocalIso } from '../../../shared/time.js';
import { config } from '../../config.js';
import { conflict, forbidden, notFound } from '../../lib/errors.js';
import { createNotification } from '../../lib/notifications.js';
import { getCharger } from '../../queries/stations.js';
import {
  completeSessionReservation,
  getSession,
  listExpiredChargingSessions,
  saveSessionProgress,
  saveSessionStart,
} from '../../queries/sessions.js';
import { simulateCharging } from './simulate.js';

// The demo has one vehicle power limit, as in the seeded live session.
const VEHICLE_POWER_LIMIT_KW = 100;

function requireOwnedSession(db, id, userId) {
  const session = getSession(db, id);
  if (!session) throw notFound('Charging session');
  if (session.userId !== userId) throw forbidden('You can only manage your own charging sessions.');
  return session;
}

// Keep exact elapsed time across restarts. Routes display these times to the minute.
function localTimestamp(date) {
  const seconds = String(date.getSeconds()).padStart(2, '0');
  const milliseconds = String(date.getMilliseconds()).padStart(3, '0');
  return `${toLocalIso(date)}:${seconds}.${milliseconds}`;
}

export function startChargingSession(db, id, userId) {
  return db.write((tx) => {
    const session = requireOwnedSession(tx, id, userId);
    const now = new Date();
    const localNow = toLocalIso(now);
    if (session.status !== 'scheduled') throw conflict('Only a scheduled session can be started.');
    if (localNow < session.reservationStart || localNow >= session.reservationEnd) {
      throw conflict('Charging can only start during the reservation window.');
    }

    const { pricePerKwh } = getCharger(tx, session.chargerId);
    const started = saveSessionStart(tx, id, {
      startedAt: localTimestamp(now),
      pricePerKwh,
      updatedAt: now.toISOString(),
    });
    if (!started) throw conflict('Only a confirmed reservation can start charging.');
    return getSession(tx, id);
  });
}

function calculateProgress(session, now) {
  const startedAt = Date.parse(session.startedAt);
  const reservationEnd = Date.parse(session.reservationEnd);
  const sampledAt = Math.min(now.getTime(), reservationEnd);
  const metrics = simulateCharging({
    elapsedSeconds: (sampledAt - startedAt) / 1_000,
    simSpeed: config.simSpeed,
    chargerPowerKw: session.powerKw,
    vehiclePowerLimitKw: VEHICLE_POWER_LIMIT_KW,
    batteryKwh: session.batteryKwh,
    startSoc: session.startSoc,
    targetSoc: session.targetSoc,
    pricePerKwh: session.pricePerKwh,
  });
  const reachedTarget = metrics.progressPct === 100;
  const chargedUntil = reachedTarget
    ? startedAt + Math.round(metrics.durationMinutes * 60_000 / config.simSpeed)
    : Math.max(startedAt, sampledAt);
  const estimatedEnd = Math.min(reservationEnd, sampledAt + metrics.secondsToTarget * 1_000);
  return {
    ...metrics,
    complete: reachedTarget || now.getTime() >= reservationEnd,
    endedAt: localTimestamp(new Date(chargedUntil)),
    estimatedCompletion: toLocalIso(new Date(estimatedEnd)),
  };
}

function completeSession(tx, session, progress, now) {
  saveSessionProgress(tx, session.id, { ...progress, status: 'completed', updatedAt: now.toISOString() });
  completeSessionReservation(tx, session.reservationId);
  createNotification(tx, {
    userId: session.userId,
    type: 'session_completed',
    title: 'Charging completed (simulation)',
    message: `Charging finished: ${progress.energyKwh.toFixed(1)} kWh, ${progress.cost.toFixed(2)} EUR (simulation).`,
    reservationId: session.reservationId,
  });
  return getSession(tx, session.id);
}

// Startup sweeps all sessions. Session reads pass an owner or a session ID.
export function completeExpiredSessions(db, filters) {
  const now = new Date();
  const cutoff = toLocalIso(now);
  if (listExpiredChargingSessions(db, cutoff, filters).length === 0) return;

  return db.write((tx) => {
    // Check again in the transaction in case a stop or progress request completed a session.
    for (const session of listExpiredChargingSessions(tx, cutoff, filters)) {
      completeSession(tx, session, calculateProgress(session, now), now);
    }
  });
}

function progressResponse({ status, progressPct, energyKwh, cost, isSimulated }, durationMinutes, estimatedCompletion) {
  return { status, progressPct, energyKwh, cost, durationMinutes, estimatedCompletion, isSimulated };
}

function savedProgress(session) {
  const elapsedMs = session.startedAt && session.endedAt
    ? Math.max(0, Date.parse(session.endedAt) - Date.parse(session.startedAt))
    : 0;
  return progressResponse(session, elapsedMs * config.simSpeed / 60_000, session.endedAt?.slice(0, 16) ?? null);
}

export function getChargingProgress(db, id, userId) {
  const session = requireOwnedSession(db, id, userId);
  if (session.status !== 'charging') return savedProgress(session);

  return db.write((tx) => {
    const current = requireOwnedSession(tx, id, userId);
    if (current.status !== 'charging') return savedProgress(current);

    const now = new Date();
    const progress = calculateProgress(current, now);
    if (progress.complete) return savedProgress(completeSession(tx, current, progress, now));

    saveSessionProgress(tx, id, { ...progress, status: 'charging', endedAt: null, updatedAt: now.toISOString() });
    return progressResponse({ ...current, ...progress }, progress.durationMinutes, progress.estimatedCompletion);
  });
}

export function stopChargingSession(db, id, userId) {
  return db.write((tx) => {
    const session = requireOwnedSession(tx, id, userId);
    if (session.status !== 'charging') throw conflict('Only an active charging session can be stopped.');
    const now = new Date();
    return completeSession(tx, session, calculateProgress(session, now), now);
  });
}
