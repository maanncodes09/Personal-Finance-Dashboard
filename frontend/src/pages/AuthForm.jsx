import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import FormField from '../components/FormField';
import { useAuth } from '../context/AuthContext';
import { parseError } from '../services/api';
import { validators } from '../utils/format';

export default function AuthForm({ mode }) {
  const isRegister = mode === 'register';
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [values, setValues] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));

  const validate = () => {
    const e = {};
    if (isRegister) e.name = validators.name(values.name);
    e.email = validators.email(values.email);
    e.password = isRegister ? validators.password(values.password) : values.password ? '' : 'Enter your password';
    if (isRegister && values.confirm !== values.password) e.confirm = 'Passwords do not match';
    Object.keys(e).forEach((k) => !e[k] && delete e[k]);
    return e;
  };

  const onSubmit = async (ev) => {
    ev.preventDefault();
    setFormError('');
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      if (isRegister) await register(values.name.trim(), values.email.trim(), values.password);
      else await login(values.email.trim(), values.password);
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true });
    } catch (err) {
      const { message, fieldErrors } = parseError(err);
      setErrors(fieldErrors);
      setFormError(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card auth-card">
      <h2>{isRegister ? 'Create your account' : 'Welcome back'}</h2>
      <p className="muted">{isRegister ? 'Start tracking your money in a minute.' : 'Log in to see your dashboard.'}</p>
      <form onSubmit={onSubmit} noValidate>
        {formError && <div className="form-alert" role="alert">{formError}</div>}
        {isRegister && <FormField label="Full name" value={values.name} onChange={set('name')} error={errors.name} autoComplete="name" />}
        <FormField label="Email" type="email" value={values.email} onChange={set('email')} error={errors.email} autoComplete="email" />
        <FormField label="Password" type="password" value={values.password} onChange={set('password')} error={errors.password} autoComplete={isRegister ? 'new-password' : 'current-password'} placeholder={isRegister ? 'At least 8 characters' : ''} />
        {isRegister && <FormField label="Confirm password" type="password" value={values.confirm} onChange={set('confirm')} error={errors.confirm} autoComplete="new-password" />}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? (isRegister ? 'Creating account…' : 'Logging in…') : isRegister ? 'Create account' : 'Log in'}
        </button>
      </form>
      <p className="auth-switch">
        {isRegister ? <>Already have an account? <Link to="/login">Log in</Link></> : <>New here? <Link to="/register">Create an account</Link></>}
      </p>
    </div>
  );
}
