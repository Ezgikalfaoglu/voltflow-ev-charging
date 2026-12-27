// Registration page. OWNER: Melike (dev/melike-sahin).
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import Input from '../../components/Input.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { emailError, hasErrors, nameError, passwordError, validateForm } from '../../lib/validators.js';
import { homePathFor, paths } from '../../lib/paths.js';

const RULES = {
  name: nameError,
  email: emailError,
  password: passwordError,
  confirm: (value, values) => value === values.password ? '' : 'Passwords do not match.',
};

export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [values, setValues] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: '' }));
    setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    const found = validateForm(values, RULES);
    setErrors(found);
    if (hasErrors(found)) return;

    setBusy(true);
    try {
      const user = await register({ name: values.name.trim(), email: values.email.trim(), password: values.password });
      toast.success(`Welcome to VoltFlow, ${user.name.split(' ')[0]}.`);
      navigate(homePathFor(user), { replace: true });
    } catch (err) {
      if (err.details && Object.keys(err.details).length) setErrors((current) => ({ ...current, ...err.details }));
      setFormError(err.message || 'We could not create your account. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1>Create your account</h1>
      <p className="muted" style={{ margin: 'var(--space-2) 0 var(--space-5)' }}>
        Reserve chargers and follow your sessions.
      </p>

      <form className="stack" onSubmit={handleSubmit} noValidate>
        {formError && <div className="form-error" role="alert"><Icon name="alert" size={18} />{formError}</div>}
        <Input label="Full name" name="name" autoComplete="name" value={values.name} onChange={handleChange} error={errors.name} required />
        <Input label="E-mail" name="email" type="email" autoComplete="email" value={values.email} onChange={handleChange} error={errors.email} required />
        <Input label="Password" name="password" type="password" autoComplete="new-password" value={values.password} onChange={handleChange} error={errors.password} hint="At least 8 characters, including a letter and a number." required />
        <Input label="Confirm password" name="confirm" type="password" autoComplete="new-password" value={values.confirm} onChange={handleChange} error={errors.confirm} required />
        <Button type="submit" variant="primary" size="lg" block loading={busy}>
          Create account
        </Button>
      </form>

      <p className="auth__switch">
        Already have an account? <Link to={paths.login}>Sign in</Link>
      </p>
    </>
  );
}
