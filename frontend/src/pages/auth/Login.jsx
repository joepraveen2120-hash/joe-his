import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Eye, EyeOff, Info } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/module/ui';
import { errorText } from '../../components/module/hooks';
import { Logo } from '../../components/layout/Sidebar';
import api from '../../utils/api';

export default function Login() {
  const { login } = useAuth(), navigate = useNavigate(), ended = new URLSearchParams(useLocation().search).has('ended');
  const [name, setName] = useState(''), [password, setPassword] = useState('');
  // The server asks for a new password while the account still has the first one
  const [choosing, setChoosing] = useState(false), [chosen, setChosen] = useState(''), [again, setAgain] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);

  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    if (choosing && chosen !== again) { setError('The two new passwords are not the same'); return; }
    setBusy(true); setError('');
    try {
      const { data } = await api.post('/auth/login', { username: name.trim(), password, ...(choosing && { newPassword: chosen }) });
      login(data);
      navigate('/');
    } catch (problem) {
      const status = problem.response?.status;
      if (status === 409) setChoosing(true);
      else if (status === 401) { setChoosing(false); setError('The username or the password is wrong'); }
      else if (status === 403) { setChoosing(false); setError('This account is switched off. An administrator can switch it on again.'); }
      else setError(errorText(problem));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <aside className="login-side">
        <div className="login-brand"><Logo size={42} /><span><strong>Joe HIS</strong><span>Hospital suite</span></span></div>
        <svg aria-hidden="true" className="login-pulse" viewBox="0 0 600 120" preserveAspectRatio="none"><path d="M0 66H168c10 0 14-16 23-16s13 16 23 16h18l9 12L262 8l23 100 12-42h26c13 0 17-24 32-24s19 24 32 24H600" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>
        <h2>One record for every patient, from the first visit to the discharge.</h2>
      </aside>
      <main className="login-main">
        <form className="login-form" onSubmit={submit}>
          <div className="login-brand small"><Logo size={38} /><span><strong>Joe HIS</strong><span>Hospital suite</span></span></div>
          <h1>{choosing ? 'Choose a new password' : 'Sign in'}</h1>
          <p>{choosing ? 'This account still has its first password, which is public.' : 'With your account of the hospital'}</p>
          {ended && !choosing && !error && <div className="note"><Info size={18} /><div>You were signed out. Please sign in again.</div></div>}
          {!choosing && (
            <>
              <div><label htmlFor="username">Username</label><input id="username" name="username" className="field" autoComplete="username" autoCapitalize="none" autoFocus value={name} onChange={e => setName(e.target.value)} required /></div>
              <Secret id="password" label="Password" autoComplete="current-password" value={password} onChange={setPassword} />
            </>
          )}
          {choosing && (
            <>
              <Secret id="new-password" label="New password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" autoFocus value={chosen} onChange={setChosen} />
              <Secret id="new-password-again" label="New password again" autoComplete="new-password" value={again} onChange={setAgain} />
            </>
          )}
          {error && <div role="alert" className="note red"><AlertTriangle size={18} /><div>{error}</div></div>}
          <Button tone="primary" type="submit" busy={busy}>{choosing ? 'Save and sign in' : 'Sign in'}</Button>
          {!choosing && <p className="login-help">Forgotten the password? An administrator can set a new one for you.</p>}
        </form>
      </main>
    </div>
  );
}

/** A password field; the eye shows what was typed. */
function Secret({ id, label, value, onChange, ...more }) {
  const [open, setOpen] = useState(false), Icon = open ? EyeOff : Eye;
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="secret">
        <input id={id} name={id} type={open ? 'text' : 'password'} className="field" value={value} onChange={e => onChange(e.target.value)} required {...more} />
        <button type="button" className="close" aria-label={open ? 'Hide the password' : 'Show the password'} aria-pressed={open} onClick={() => setOpen(!open)}><Icon size={18} /></button>
      </div>
    </div>
  );
}
