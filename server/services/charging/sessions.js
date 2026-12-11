// Rules for simulated charging sessions. OWNER: Berfin.
//
// A session goes through these states:  scheduled -> charging -> completed
//   1. startChargingSession     scheduled -> charging   (the customer presses Start)
//   2. getChargingProgress      calculates the numbers again on every request and saves them
//   3. stopChargingSession      charging -> completed   (the customer presses Stop)
//   4. completeExpiredSessions  charging -> completed   (the reservation time is over)
// The maths (energy, progress, cost) is in simulate.js. This file decides WHEN it is used.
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

// ---- Helpers ------------------------------------------------------------------------------------

/** Find the session. 404 when it does not exist, 403 when it belongs to somebody else. */
async function requireOwnedSession(db, id, userId) {
  const session = await getSession(db, id);
  if (!session) throw notFound('Charging session');
  if (session.userId !== userId) throw forbidden('You can only manage your own charging sessions.');
  return session;
}

/**
 * Local time with seconds and milliseconds, for example '2026-12-04T22:30:15.250'.
 * One real second is one simulated minute, so a start time rounded to the minute would be wrong
 * by up to 59 simulated minutes. We store the exact time; the routes show it to the minute.
 */
function exactLocalTime(date) {
  const seconds = String(date.getSeconds()).padStart(2, '0');
  const milliseconds = String(date.getMilliseconds()).padStart(3, '0');
  return `${toLocalIso(date)}:${seconds}.${milliseconds}`;
}

// ---- 1. Start -----------------------------------------------------------------------------------

export function startChargingSession(db, id, userId) {
  return db.write(async (tx) => {
    const session = await requireOwnedSession(tx, id, userId);
    const now = new Date();
    const nowText = toLocalIso(now);

    if (session.status !== 'scheduled') throw conflict('Only a scheduled session can be started.');
    const insideReservation = nowText >= session.reservationStart && nowText < session.reservationEnd;
    if (!insideReservation) throw conflict('Charging can only start during the reservation window.');

    // Price snapshot: the session keeps today's price, also when the admin changes it later.
    const charger = await getCharger(tx, session.chargerId);
    const started = await saveSessionStart(tx, id, {
      startedAt: exactLocalTime(now),
      pricePerKwh: charger.pricePerKwh,
      updatedAt: now.toISOString(),
    });
    if (!started) throw conflict('Only a confirmed reservation can start charging.');
    return await getSession(tx, id);
  });
}

// ---- 2. Progress --------------------------------------------------------------------------------

/** The numbers of a charging session at the moment `now`. Nothing is saved here. */
function calculateProgress(session, now) {
  const startMs = Date.parse(session.startedAt);
  const reservationEndMs = Date.parse(session.reservationEnd);
  const nowMs = now.getTime();

  // Charging never continues after the reservation has ended.
  const chargingUntilMs = Math.min(nowMs, reservationEndMs);

  const numbers = simulateCharging({
    elapsedSeconds: (chargingUntilMs - startMs) / 1_000,
    simSpeed: config.simSpeed,
    chargerPowerKw: session.powerKw,
    vehiclePowerLimitKw: VEHICLE_POWER_LIMIT_KW,
    batteryKwh: session.batteryKwh,
    startSoc: session.startSoc,
    targetSoc: session.targetSoc,
    pricePerKwh: session.pricePerKwh,
  });

  const targetReached = numbers.progressPct === 100;
  const reservationOver = nowMs >= reservationEndMs;

  // When did (or will) the charging end, in real time?
  //   target reached: at the moment the battery reached the target
  //   otherwise:      now (or the end of the reservation)
  const realMsOfCharging = Math.round((numbers.durationMinutes * 60_000) / config.simSpeed);
  const endedMs = targetReached ? startMs + realMsOfCharging : Math.max(startMs, chargingUntilMs);
  const estimatedEndMs = Math.min(reservationEndMs, chargingUntilMs + numbers.secondsToTarget * 1_000);

  return {
    ...numbers,
    complete: targetReached || reservationOver,
    endedAt: exactLocalTime(new Date(endedMs)),
    estimatedCompletion: toLocalIso(new Date(estimatedEndMs)),
  };
}

/** The answer of GET /sessions/:id/progress. */
function progressResponse(session, durationMinutes, estimatedCompletion) {
  const { status, progressPct, energyKwh, cost, isSimulated } = session;
  return { status, progressPct, energyKwh, cost, durationMinutes, estimatedCompletion, isSimulated };
}

/** Progress of a session that is not charging: the numbers come straight from the database. */
function savedProgress(session) {
  const wasCharged = session.startedAt && session.endedAt;
  const realMs = wasCharged ? Math.max(0, Date.parse(session.endedAt) - Date.parse(session.startedAt)) : 0;
  const simulatedMinutes = (realMs * config.simSpeed) / 60_000;
  const finishedAt = session.endedAt ? session.endedAt.slice(0, 16) : null;
  return progressResponse(session, simulatedMinutes, finishedAt);
}

export async function getChargingProgress(db, id, userId) {
  // Nothing to calculate (and nothing to save) when the session is not charging.
  const session = await requireOwnedSession(db, id, userId);
  if (session.status !== 'charging') return savedProgress(session);

  return db.write(async (tx) => {
    // Read again inside the transaction: another request may have completed it a moment ago.
    const current = await requireOwnedSession(tx, id, userId);
    if (current.status !== 'charging') return savedProgress(current);

    const now = new Date();
    const progress = calculateProgress(current, now);
    if (progress.complete) return savedProgress(await completeSession(tx, current, progress, now));

    // Still charging: save the numbers, so they survive a server restart.
    await saveSessionProgress(tx, id, { ...progress, status: 'charging', endedAt: null, updatedAt: now.toISOString() });
    return progressResponse({ ...current, ...progress }, progress.durationMinutes, progress.estimatedCompletion);
  });
}

// ---- 3. Stop and completion ---------------------------------------------------------------------

/**
 * Finish a session: save the final numbers, complete the reservation and notify the customer.
 * Always called inside db.write, so the three changes succeed or fail together.
 */
async function completeSession(tx, session, progress, now) {
  await saveSessionProgress(tx, session.id, { ...progress, status: 'completed', updatedAt: now.toISOString() });
  await completeSessionReservation(tx, session.reservationId);
  await createNotification(tx, {
    userId: session.userId,
    type: 'session_completed',
    title: 'Charging completed (simulation)',
    message: `Charging finished: ${progress.energyKwh.toFixed(1)} kWh, ${progress.cost.toFixed(2)} EUR (simulation).`,
    reservationId: session.reservationId,
  });
  return await getSession(tx, session.id);
}

export function stopChargingSession(db, id, userId) {
  return db.write(async (tx) => {
    const session = await requireOwnedSession(tx, id, userId);
    if (session.status !== 'charging') throw conflict('Only an active charging session can be stopped.');
    const now = new Date();
    return await completeSession(tx, session, calculateProgress(session, now), now);
  });
}

// ---- 4. Sessions whose reservation time is over -------------------------------------------------

/**
 * Complete sessions that are still "charging" although their reservation has ended (nobody had
 * the page open). `filters` limits the work to one customer ({ userId }) or one session
 * ({ sessionId }); without filters every session is checked.
 */
export async function completeExpiredSessions(db, filters) {
  const now = new Date();
  const nowText = toLocalIso(now);
  const nothingToDo = (await listExpiredChargingSessions(db, nowText, filters)).length === 0;
  if (nothingToDo) return;

  return db.write(async (tx) => {
    // Read the list again inside the transaction: a stop or progress request may have completed
    // one of them in the meantime, and it must not get a second notification.
    for (const session of await listExpiredChargingSessions(tx, nowText, filters)) {
      await completeSession(tx, session, calculateProgress(session, now), now);
    }
  });
}
