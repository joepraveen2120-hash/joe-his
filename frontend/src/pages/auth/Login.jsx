import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../utils/api';

export default function Login() {
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const res = await api.post('/auth/login', form);
      login(res.data);
      navigate('/');
    } catch {
      setError('Invalid username or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <h1 style={styles.brand}>Joe HIS</h1>
        <p style={styles.sub}>Hospital Information System</p>
        <form onSubmit={handleSubmit} style={styles.form}>
          <input style={styles.input} placeholder="Username"
            value={form.username} onChange={e => setForm({...form, username: e.target.value})} required />
          <input style={styles.input} type="password" placeholder="Password"
            value={form.password} onChange={e => setForm({...form, password: e.target.value})} required />
          {error && <p style={styles.error}>{error}</p>}
          <button style={styles.btn} type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}

const styles = {
  page: { minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'#0f1117' },
  card: { background:'#1a1d27', borderRadius:16, padding:'48px 40px', width:360, boxShadow:'0 8px 32px rgba(0,0,0,0.4)' },
  brand: { color:'#fff', fontSize:28, fontWeight:700, margin:'0 0 4px', textAlign:'center' },
  sub: { color:'#6b7280', fontSize:14, margin:'0 0 32px', textAlign:'center' },
  form: { display:'flex', flexDirection:'column', gap:16 },
  input: { background:'#252836', border:'1px solid #2d3148', borderRadius:8, padding:'12px 16px',
           color:'#fff', fontSize:14, outline:'none' },
  error: { color:'#ef4444', fontSize:13, margin:0 },
  btn: { background:'#3b82f6', color:'#fff', border:'none', borderRadius:8, padding:'12px',
         fontSize:15, fontWeight:600, cursor:'pointer', marginTop:8 },
};
