// Profile routes for the signed-in user. OWNER: Melike (branch dev/melike-sahin).
// Baseline: GET /profile.
// TODO(Melike): PUT /profile (name, phone, vehicle), PUT /password (current + new password),
//               DELETE /profile (delete own account after password confirmation).
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { assertValid, isNumberBetween, isText } from '../lib/validate.js';
import { deleteUser, findUserById, toPublicUser, updateUserPassword, updateUserProfile } from '../queries/users.js';
import { CONNECTOR_TYPES, PASSWORD_MIN_LENGTH, ROLES } from '../../shared/constants.js';

const router = Router();

router.get('/profile', (req, res) => {
  res.json({ user: req.user });
});

router.put('/profile', async (req, res) => {
  const body = req.body ?? {};
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Please provide profile fields to update.', { profile: 'Expected a JSON object.' });
  }

  const allowed = new Set(['name', 'phone', 'vehicleModel', 'vehicleConnector', 'batteryKwh']);
  const errors = {};
  for (const key of Object.keys(body)) {
    if (!allowed.has(key)) errors[key] = 'This field cannot be changed here.';
  }
  if (Object.keys(body).length === 0) errors.profile = 'Provide at least one profile field to update.';

  const values = {};
  if (Object.hasOwn(body, 'name')) {
    if (!isText(body.name, { min: 2, max: 80 })) errors.name = 'Enter a name between 2 and 80 characters.';
    else values.name = body.name.trim();
  }
  if (Object.hasOwn(body, 'phone')) {
    if (body.phone !== null && typeof body.phone !== 'string') errors.phone = 'Enter a valid phone number or leave it blank.';
    else {
      const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
      if (phone.length > 40) errors.phone = 'Phone number must be 40 characters or fewer.';
      else values.phone = phone || null;
    }
  }
  if (Object.hasOwn(body, 'vehicleModel')) {
    if (body.vehicleModel !== null && typeof body.vehicleModel !== 'string') errors.vehicleModel = 'Enter a valid vehicle model or leave it blank.';
    else {
      const model = typeof body.vehicleModel === 'string' ? body.vehicleModel.trim() : '';
      if (model.length > 100) errors.vehicleModel = 'Vehicle model must be 100 characters or fewer.';
      else values.vehicleModel = model || null;
    }
  }
  if (Object.hasOwn(body, 'vehicleConnector')) {
    if (body.vehicleConnector !== null && body.vehicleConnector !== '' && !CONNECTOR_TYPES.includes(body.vehicleConnector)) {
      errors.vehicleConnector = `Choose one of: ${CONNECTOR_TYPES.join(', ')}.`;
    } else {
      values.vehicleConnector = body.vehicleConnector || null;
    }
  }
  if (Object.hasOwn(body, 'batteryKwh')) {
    if (!isNumberBetween(body.batteryKwh, 10, 200)) errors.batteryKwh = 'Battery size must be between 10 and 200 kWh.';
    else values.batteryKwh = body.batteryKwh;
  }
  assertValid(errors);

  const updated = await updateUserProfile(req.db, req.user.id, values);
  if (!updated) throw notFound('User');
  res.json({ user: toPublicUser(updated) });
});

router.put('/password', async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  const errors = {};
  if (typeof currentPassword !== 'string' || currentPassword.length === 0) errors.currentPassword = 'Enter your current password.';
  if (typeof newPassword !== 'string' || newPassword.length < PASSWORD_MIN_LENGTH || !/[a-z]/i.test(newPassword) || !/\d/.test(newPassword)) {
    errors.newPassword = `Use at least ${PASSWORD_MIN_LENGTH} characters, including a letter and a number.`;
  }
  if (typeof currentPassword === 'string' && typeof newPassword === 'string' && currentPassword === newPassword) {
    errors.newPassword = 'Choose a password different from your current one.';
  }
  assertValid(errors);

  const user = findUserById(req.db, req.user.id);
  if (!user) throw notFound('User');
  if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
    throw badRequest('Please fix the highlighted fields.', { currentPassword: 'Current password is incorrect.' });
  }

  const passwordHash = await bcrypt.hash(newPassword, config.bcryptRounds);
  if (!(await updateUserPassword(req.db, req.user.id, passwordHash))) throw notFound('User');
  res.json({ ok: true });
});

router.delete('/profile', async (req, res) => {
  if (req.user.role !== ROLES.CUSTOMER) throw forbidden('Administrator accounts cannot be deleted here.');
  const { password } = req.body ?? {};
  if (typeof password !== 'string' || password.length === 0) {
    throw badRequest('Please confirm your password.', { password: 'Enter your password to delete your account.' });
  }

  const user = findUserById(req.db, req.user.id);
  if (!user) throw notFound('User');
  if (!(await bcrypt.compare(password, user.password_hash))) {
    throw badRequest('Please confirm your password.', { password: 'Password is incorrect.' });
  }
  if (!(await deleteUser(req.db, req.user.id))) throw notFound('User');
  res.status(204).end();
});

export default router;
