// User profile, vehicle details and account security. OWNER: Melike (dev/melike-sahin).
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Badge from '../../components/Badge.jsx';
import Button from '../../components/Button.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import Input from '../../components/Input.jsx';
import LoadingState from '../../components/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import Select from '../../components/Select.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { emailError, hasErrors, nameError, passwordError, requiredError, validateForm } from '../../lib/validators.js';
import { api } from '../../lib/api.js';
import { paths } from '../../lib/paths.js';
import { CONNECTOR_TYPES } from '../../../shared/constants.js';

const connectorOptions = CONNECTOR_TYPES.map((connector) => ({ value: connector, label: connector }));

const valuesFromUser = (user) => ({
  name: user?.name ?? '',
  phone: user?.phone ?? '',
  vehicleModel: user?.vehicleModel ?? '',
  vehicleConnector: user?.vehicleConnector ?? '',
  batteryKwh: user?.batteryKwh === null || user?.batteryKwh === undefined ? '' : String(user.batteryKwh),
});

const profileRules = {
  name: (value) => {
    const error = nameError(value);
    if (error) return error;
    return value.trim().length <= 80 ? '' : 'Name must be 80 characters or fewer.';
  },
  phone: (value) => value.trim().length <= 40 ? '' : 'Phone number must be 40 characters or fewer.',
  vehicleModel: (value) => value.trim().length <= 100 ? '' : 'Vehicle model must be 100 characters or fewer.',
  vehicleConnector: (value) => !value || CONNECTOR_TYPES.includes(value) ? '' : 'Choose a supported connector.',
  batteryKwh: (value) => {
    const battery = Number(value);
    return value !== '' && Number.isFinite(battery) && battery >= 10 && battery <= 200
      ? ''
      : 'Battery size must be between 10 and 200 kWh.';
  },
};

const passwordRules = {
  currentPassword: (value) => requiredError(value, 'Current password'),
  newPassword: (value, values) => {
    const error = passwordError(value);
    if (error) return error;
    return value === values.currentPassword ? 'Choose a password different from your current one.' : '';
  },
  confirmPassword: (value, values) => value === values.newPassword ? '' : 'Passwords do not match.',
};

const show = (value, suffix = '') => (value ? `${value}${suffix}` : 'Not set');

export default function ProfilePage() {
  const { user, setUser, logout, loading: authLoading } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [profileValues, setProfileValues] = useState(() => valuesFromUser(user));
  const [profileErrors, setProfileErrors] = useState({});
  const [savingProfile, setSavingProfile] = useState(false);
  const [passwordValues, setPasswordValues] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [passwordErrors, setPasswordErrors] = useState({});
  const [savingPassword, setSavingPassword] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setProfileValues(valuesFromUser(user));
  }, [user]);

  const handleProfileChange = (event) => {
    const { name, value } = event.target;
    setProfileValues((current) => ({ ...current, [name]: value }));
    if (profileErrors[name]) setProfileErrors((current) => ({ ...current, [name]: '' }));
  };

  const handlePasswordChange = (event) => {
    const { name, value } = event.target;
    setPasswordValues((current) => ({ ...current, [name]: value }));
    if (passwordErrors[name]) setPasswordErrors((current) => ({ ...current, [name]: '' }));
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    const errors = validateForm(profileValues, profileRules);
    setProfileErrors(errors);
    if (hasErrors(errors)) return;

    setSavingProfile(true);
    try {
      const { user: updatedUser } = await api.put('/users/profile', {
        name: profileValues.name.trim(),
        phone: profileValues.phone.trim() || null,
        vehicleModel: profileValues.vehicleModel.trim() || null,
        vehicleConnector: profileValues.vehicleConnector || null,
        batteryKwh: Number(profileValues.batteryKwh),
      });
      setUser(updatedUser);
      setEditing(false);
      toast.success('Your profile has been saved.');
    } catch (error) {
      if (error.details) setProfileErrors((current) => ({ ...current, ...error.details }));
      toast.error(error.message || 'Could not save your profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    const errors = validateForm(passwordValues, passwordRules);
    setPasswordErrors(errors);
    if (hasErrors(errors)) return;

    setSavingPassword(true);
    try {
      await api.put('/users/password', {
        currentPassword: passwordValues.currentPassword,
        newPassword: passwordValues.newPassword,
      });
      setPasswordValues({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordErrors({});
      toast.success('Your password has been changed.');
    } catch (error) {
      if (error.details) setPasswordErrors((current) => ({ ...current, ...error.details }));
      toast.error(error.message || 'Could not change your password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const requestDelete = (event) => {
    event.preventDefault();
    if (!deletePassword) {
      setDeleteError('Enter your password to continue.');
      return;
    }
    setDeleteError('');
    setConfirmDelete(true);
  };

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      await api.delete('/users/profile', { password: deletePassword });
      toast.success('Your account has been deleted.');
      logout();
      navigate(paths.login, { replace: true });
    } catch (error) {
      setConfirmDelete(false);
      setDeleteError(error.details?.password || error.message || 'Could not delete your account.');
      toast.error(error.message || 'Could not delete your account.');
    } finally {
      setDeleting(false);
    }
  };

  if (authLoading || !user) return <LoadingState label="Loading your profile..." />;

  return (
    <>
      <PageHeader
        title="My profile"
        subtitle="Manage your account and vehicle details."
        actions={!editing ? <Button icon="edit" onClick={() => setEditing(true)}>Edit profile</Button> : undefined}
      />

      {editing ? (
        <form className="grid grid--2" onSubmit={saveProfile} noValidate>
          <section className="card card__body" aria-labelledby="edit-account-title">
            <h2 id="edit-account-title" style={{ marginBottom: 'var(--space-4)' }}>Account details</h2>
            <div className="stack">
              <Input label="Full name" name="name" autoComplete="name" value={profileValues.name} onChange={handleProfileChange} error={profileErrors.name} required />
              <Input label="E-mail" name="email" type="email" value={user.email} readOnly hint="E-mail cannot be changed here." />
              <Input label="Phone" name="phone" type="tel" autoComplete="tel" maxLength={40} value={profileValues.phone} onChange={handleProfileChange} error={profileErrors.phone} />
              <Badge tone={user.role === 'admin' ? 'accent' : 'info'}>{user.role}</Badge>
            </div>
          </section>
          <section className="card card__body" aria-labelledby="edit-vehicle-title">
            <h2 id="edit-vehicle-title" style={{ marginBottom: 'var(--space-4)' }}>Vehicle details</h2>
            <div className="stack">
              <Input label="Vehicle model" name="vehicleModel" maxLength={100} value={profileValues.vehicleModel} onChange={handleProfileChange} error={profileErrors.vehicleModel} />
              <Select label="Vehicle connector" name="vehicleConnector" value={profileValues.vehicleConnector} onChange={handleProfileChange} options={connectorOptions} placeholder="Select a connector" error={profileErrors.vehicleConnector} />
              <Input label="Battery size (kWh)" name="batteryKwh" type="number" min="10" max="200" step="0.1" value={profileValues.batteryKwh} onChange={handleProfileChange} error={profileErrors.batteryKwh} required />
              <div className="row">
                <Button type="submit" variant="primary" icon="check" loading={savingProfile}>Save changes</Button>
                <Button type="button" variant="secondary" disabled={savingProfile} onClick={() => { setProfileValues(valuesFromUser(user)); setProfileErrors({}); setEditing(false); }}>Cancel</Button>
              </div>
            </div>
          </section>
        </form>
      ) : (
        <div className="grid grid--2">
          <section className="card card__body" aria-labelledby="account-title">
            <h2 id="account-title" style={{ marginBottom: 'var(--space-4)' }}>Account</h2>
            <dl className="definition">
              <dt>Name</dt><dd>{user.name}</dd>
              <dt>E-mail</dt><dd>{user.email}</dd>
              <dt>Phone</dt><dd>{show(user.phone)}</dd>
              <dt>Role</dt><dd><Badge tone={user.role === 'admin' ? 'accent' : 'info'}>{user.role}</Badge></dd>
            </dl>
          </section>
          <section className="card card__body" aria-labelledby="vehicle-title">
            <h2 id="vehicle-title" style={{ marginBottom: 'var(--space-4)' }}>Vehicle</h2>
            <dl className="definition">
              <dt>Model</dt><dd>{show(user.vehicleModel)}</dd>
              <dt>Connector</dt><dd>{show(user.vehicleConnector)}</dd>
              <dt>Battery size</dt><dd>{show(user.batteryKwh, ' kWh')}</dd>
            </dl>
          </section>
        </div>
      )}

      <section className="card card__body" style={{ marginTop: 'var(--space-5)' }} aria-labelledby="password-title">
        <h2 id="password-title" style={{ marginBottom: 'var(--space-2)' }}>Change password</h2>
        <p className="muted" style={{ marginBottom: 'var(--space-4)' }}>Use your current password to set a new one.</p>
        <form className="grid grid--2" onSubmit={changePassword} noValidate>
          <Input label="Current password" name="currentPassword" type="password" autoComplete="current-password" value={passwordValues.currentPassword} onChange={handlePasswordChange} error={passwordErrors.currentPassword} required />
          <Input label="New password" name="newPassword" type="password" autoComplete="new-password" hint="At least 8 characters, including a letter and a number." value={passwordValues.newPassword} onChange={handlePasswordChange} error={passwordErrors.newPassword} required />
          <Input label="Confirm new password" name="confirmPassword" type="password" autoComplete="new-password" value={passwordValues.confirmPassword} onChange={handlePasswordChange} error={passwordErrors.confirmPassword} required />
          <div className="row" style={{ alignItems: 'end' }}>
            <Button type="submit" variant="primary" icon="lock" loading={savingPassword}>Change password</Button>
          </div>
        </form>
      </section>

      {user.role === 'customer' && (
        <section className="card card__body" style={{ marginTop: 'var(--space-5)' }} aria-labelledby="delete-account-title">
          <h2 id="delete-account-title" style={{ marginBottom: 'var(--space-2)' }}>Delete account</h2>
          <p className="muted" style={{ marginBottom: 'var(--space-4)' }}>Deleting your account also removes your reservations, sessions and notifications. This cannot be undone.</p>
          <form className="stack" onSubmit={requestDelete} noValidate>
            <Input label="Current password" name="deletePassword" type="password" autoComplete="current-password" value={deletePassword} onChange={(event) => { setDeletePassword(event.target.value); setDeleteError(''); }} error={deleteError} required />
            <div>
              <Button type="submit" variant="danger" icon="trash">Delete my account</Button>
            </div>
          </form>
        </section>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete your account?"
        message="Your profile and associated reservations, charging sessions and notifications will be permanently deleted."
        confirmLabel="Delete my account"
        loading={deleting}
        onConfirm={deleteAccount}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
