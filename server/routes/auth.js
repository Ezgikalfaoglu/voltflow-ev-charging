// Authentication routes. OWNER: Melike (branch dev/melike-sahin).
//
// Login, registration and session identity. OWNER: Melike (dev/melike-sahin).
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { requireAuth, signToken } from '../lib/auth.js';
import { assertValid, isEmail, isText } from '../lib/validate.js';
import { ApiError, conflict, unauthorized } from '../lib/errors.js';
import { createUser, findUserByEmail, toPublicUser } from '../queries/users.js';

const router = Router();

// Compared against when the e-mail is unknown, so "unknown user" and "wrong password" take the
// same time and give the same message (prevents account enumeration).
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', config.bcryptRounds);
const LOGIN_FAILURE_LIMIT = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const loginFailures = new Map();

function loginAttemptKey(req, email) {
  return `${req.ip ?? req.socket.remoteAddress}:${email.trim().toLowerCase()}`;
}

function assertNotRateLimited(key, now) {
  const attempt = loginFailures.get(key);
  if (!attempt) return;
  if (attempt.lockedUntil > now) {
    throw new ApiError(429, 'LOGIN_RATE_LIMITED', 'Too many unsuccessful sign-in attempts. Please try again in 15 minutes.');
  }
  if (attempt.lockedUntil || now - attempt.windowStartedAt >= LOGIN_WINDOW_MS) loginFailures.delete(key);
}

function recordFailedLogin(key, now) {
  for (const [storedKey, storedAttempt] of loginFailures) {
    if (now - storedAttempt.windowStartedAt >= LOGIN_WINDOW_MS || (storedAttempt.lockedUntil && storedAttempt.lockedUntil <= now)) {
      loginFailures.delete(storedKey);
    }
  }
  const existing = loginFailures.get(key);
  const attempt = existing && now - existing.windowStartedAt < LOGIN_WINDOW_MS
    ? existing
    : { windowStartedAt: now, failures: 0, lockedUntil: 0 };
  attempt.failures += 1;
  if (attempt.failures >= LOGIN_FAILURE_LIMIT) attempt.lockedUntil = now + LOGIN_WINDOW_MS;
  if (!loginFailures.has(key) && loginFailures.size >= 5000) loginFailures.delete(loginFailures.keys().next().value);
  loginFailures.set(key, attempt);
  return attempt.lockedUntil > now;
}

router.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  const errors = {};
  if (!isEmail(email)) errors.email = 'Enter a valid e-mail address.';
  if (typeof password !== 'string' || password.length === 0) errors.password = 'Enter your password.';
  assertValid(errors);

  const attemptKey = loginAttemptKey(req, email);
  const now = Date.now();
  assertNotRateLimited(attemptKey, now);
  const user = await findUserByEmail(req.db, email);
  const passwordOk = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !passwordOk) {
    if (recordFailedLogin(attemptKey, now)) {
      throw new ApiError(429, 'LOGIN_RATE_LIMITED', 'Too many unsuccessful sign-in attempts. Please try again in 15 minutes.');
    }
    throw unauthorized('E-mail or password is incorrect.', 'INVALID_CREDENTIALS');
  }

  loginFailures.delete(attemptKey);
  const token = signToken(user, req.app.locals.jwtSecret, config.tokenTtl);
  res.json({ token, user: toPublicUser(user) });
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: req.user });
});

router.post('/register', async (req, res) => {
  const { name, email, password } = req.body ?? {};
  const errors = {};
  if (!isText(name, { min: 2, max: 80 })) errors.name = 'Enter a name between 2 and 80 characters.';
  if (!isEmail(email)) errors.email = 'Enter a valid e-mail address.';
  if (typeof password !== 'string' || password.length < 8 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
    errors.password = 'Use at least 8 characters, including a letter and a number.';
  }
  assertValid(errors);

  const normalizedEmail = email.trim();
  const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
  const user = await createUser(req.db, { name: name.trim(), email: normalizedEmail, passwordHash });
  if (!user) throw conflict('An account with this e-mail address already exists.', { email: 'This e-mail address is already registered.' }, 'EMAIL_TAKEN');

  const token = signToken(user, req.app.locals.jwtSecret, config.tokenTtl);
  res.status(201).json({ token, user: toPublicUser(user) });
});

export default router;
