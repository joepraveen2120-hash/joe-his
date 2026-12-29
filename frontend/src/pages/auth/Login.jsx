import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../utils/api';

export default function Login() {
  const [form, setForm] = useState({ username: '', password: '' });
  // The server asks for a new password while the account still has the first one
  const [choosing, setChoosing] = useState(false);
  const [chosen, setChosen] = useState({ password: '', again: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (choosing && chosen.password !== chosen.again) {
      setError('The two new passwords are not the same');
      return;
    }
    setLoading(true); setError('');
    try {
      const res = await api.post('/auth/login', choosing ? { ...form, newPassword: chosen.password } : form);
      login(res.data);
      navigate('/');
    } catch (err) {
      if (err.response?.status === 409) setChoosing(true);
      else if (choosing && err.response?.status === 400) setError(err.response.data);
      else {
        setChoosing(false);
        setError('Invalid username or password');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={s.page}>
      <div style={s.left}>
        <div style={s.leftInner}>
          <div style={s.logoRow}>
            <div style={s.logoBox}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path d="M12 2L3 7v10l9 5 9-5V7L12 2z" fill="#60a5fa" opacity="0.3"/>
                <path d="M12 5v14M5 8.5l7 4 7-4" stroke="#60a5fa" strokeWidth="2.2" strokeLinecap="round"/>
              </svg>
            </div>
            <span style={s.logoText}>Joe HIS</span>
          </div>
          <h2 style={s.tagline}>Hospital Information System</h2>
          <p style={s.desc}>Streamline your hospital operations with our comprehensive management suite.</p>
          <div style={s.features}>
            {['Patient Management', 'Lab & Radiology', 'Billing & Insurance', 'AI Clinical Assist'].map(f => (
              <div key={f} style={s.feature}>
                <div style={s.featureDot}/>
                <span style={s.featureText}>{f}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div style={s.right}>
        <div style={s.card}>
          <h1 style={s.cardTitle}>{choosing ? 'Choose a new password' : 'Welcome back'}</h1>
          <p style={s.cardSub}>{choosing ? 'This account still has its first password, which is public.' : 'Sign in to your account'}</p>
          <form onSubmit={handleSubmit} style={s.form}>
            {!choosing && <>
              <div style={s.field}>
                <label style={s.label}>Username</label>
                <input style={s.input} placeholder="Enter your username"
                  value={form.username} onChange={e => setForm({...form, username: e.target.value})} required />
              </div>
              <div style={s.field}>
                <label style={s.label}>Password</label>
                <input style={s.input} type="password" placeholder="Enter your password"
                  value={form.password} onChange={e => setForm({...form, password: e.target.value})} required />
              </div>
            </>}
            {choosing && <>
              <div style={s.field}>
                <label style={s.label} htmlFor="new-password">New password</label>
                <input style={s.input} id="new-password" type="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" autoFocus
                  value={chosen.password} onChange={e => setChosen({...chosen, password: e.target.value})} required />
              </div>
              <div style={s.field}>
                <label style={s.label} htmlFor="new-password-again">New password again</label>
                <input style={s.input} id="new-password-again" type="password" autoComplete="new-password"
                  value={chosen.again} onChange={e => setChosen({...chosen, again: e.target.value})} required />
              </div>
            </>}
            {error && (
              <div style={s.error}>{error}</div>
            )}
            <button style={s.btn} type="submit" disabled={loading}>
              {loading ? 'Signing in…' : choosing ? 'Save and Sign In' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

const s = {
  page: { height: '100vh', display: 'flex', background: '#f1f5f9', overflow: 'hidden' },
  left: {
    width: '45%', background: '#0f172a',
    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '48px',
  },
  leftInner: { maxWidth: 360 },
  logoRow: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 40 },
  logoBox: {
    width: 40, height: 40, background: 'rgba(96,165,250,0.12)',
    borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  logoText: { color: '#f8fafc', fontSize: 20, fontWeight: 700 },
  tagline: { color: '#f8fafc', fontSize: 28, fontWeight: 800, lineHeight: 1.25, margin: '0 0 16px' },
  desc: { color: '#64748b', fontSize: 14, lineHeight: 1.7, margin: '0 0 32px' },
  features: { display: 'flex', flexDirection: 'column', gap: 12 },
  feature: { display: 'flex', alignItems: 'center', gap: 10 },
  featureDot: { width: 7, height: 7, borderRadius: '50%', background: '#1e3a5f', flexShrink: 0 },
  featureText: { color: '#94a3b8', fontSize: 13, fontWeight: 500 },
  right: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 32 },
  card: {
    background: '#ffffff', borderRadius: 16, padding: '40px',
    width: '100%', maxWidth: 400,
    boxShadow: '0 4px 24px rgba(0,0,0,0.07)', border: '1px solid #e2e8f0',
  },
  cardTitle: { color: '#0f172a', fontSize: 24, fontWeight: 700, margin: '0 0 6px' },
  cardSub: { color: '#64748b', fontSize: 14, margin: '0 0 28px' },
  form: { display: 'flex', flexDirection: 'column', gap: 18 },
  field: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: { color: '#374151', fontSize: 13, fontWeight: 600 },
  input: {
    background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8,
    padding: '11px 14px', color: '#0f172a', fontSize: 14, outline: 'none', fontFamily: 'inherit',
  },
  error: {
    background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8,
    padding: '10px 14px', color: '#ef4444', fontSize: 13,
  },
  btn: {
    background: '#1e3a5f', color: '#fff', border: 'none', borderRadius: 8,
    padding: '13px', fontSize: 14, fontWeight: 600, cursor: 'pointer', marginTop: 4,
  },
};
