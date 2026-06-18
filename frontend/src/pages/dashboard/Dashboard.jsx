import { useAuth } from '../../context/AuthContext';

const cards = [
  { label: 'Patients Today',     value: '—', color: '#3b82f6' },
  { label: 'Appointments',       value: '—', color: '#10b981' },
  { label: 'OPD Consultations',  value: '—', color: '#f59e0b' },
  { label: 'Admissions',         value: '—', color: '#ef4444' },
  { label: 'Lab Orders',         value: '—', color: '#8b5cf6' },
  { label: 'Radiology Orders',   value: '—', color: '#06b6d4' },
  { label: 'Pending Discharge',  value: '—', color: '#f97316' },
  { label: 'Billing Pending',    value: '—', color: '#ec4899' },
];

export default function Dashboard() {
  const { user } = useAuth();
  return (
    <div>
      <h2 style={styles.title}>Welcome, {user?.fullName}</h2>
      <p style={styles.sub}>Joe Hospital Information System · {new Date().toDateString()}</p>
      <div style={styles.grid}>
        {cards.map(c => (
          <div key={c.label} style={{ ...styles.card, borderTop: `3px solid ${c.color}` }}>
            <p style={styles.cardLabel}>{c.label}</p>
            <p style={{ ...styles.cardValue, color: c.color }}>{c.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const styles = {
  title: { color:'#f9fafb', fontSize:24, fontWeight:700, margin:'0 0 4px' },
  sub: { color:'#6b7280', fontSize:14, margin:'0 0 32px' },
  grid: { display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(200px, 1fr))', gap:16 },
  card: { background:'#1a1d27', borderRadius:12, padding:'20px 24px', border:'1px solid #2d3148' },
  cardLabel: { color:'#9ca3af', fontSize:13, margin:'0 0 8px' },
  cardValue: { fontSize:32, fontWeight:700, margin:0 },
};
