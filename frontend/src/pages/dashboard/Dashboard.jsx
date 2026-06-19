import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../utils/api';

const CARDS = [
  { key: 'patientsToday',    label: 'Patients Today',    color: '#3b82f6' },
  { key: 'appointments',     label: 'Appointments',      color: '#10b981' },
  { key: 'opdConsultations', label: 'OPD Consultations', color: '#f59e0b' },
  { key: 'admissions',       label: 'Admissions',        color: '#ef4444' },
  { key: 'labOrders',        label: 'Lab Orders',        color: '#8b5cf6' },
  { key: 'radiologyOrders',  label: 'Radiology Orders',  color: '#06b6d4' },
  { key: 'pendingDischarge', label: 'Pending Discharge', color: '#f97316' },
  { key: 'billingPending',   label: 'Billing Pending',   color: '#ec4899' },
];

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.get('/dashboard/stats')
      .then(r => setStats(r.data))
      .catch(() => {});
  }, []);

  return (
    <div>
      <h2 style={styles.title}>Welcome, {user?.fullName}</h2>
      <p style={styles.sub}>Joe Hospital Information System · {new Date().toDateString()}</p>
      <div style={styles.grid}>
        {CARDS.map(c => (
          <div key={c.key} style={{ ...styles.card, borderTop: `3px solid ${c.color}` }}>
            <p style={styles.cardLabel}>{c.label}</p>
            <p style={{ ...styles.cardValue, color: c.color }}>
              {stats === null ? '—' : (stats[c.key] ?? 0)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

const styles = {
  title:     { color: '#f9fafb', fontSize: 24, fontWeight: 700, margin: '0 0 4px' },
  sub:       { color: '#6b7280', fontSize: 14, margin: '0 0 32px' },
  grid:      { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16 },
  card:      { background: '#1a1d27', borderRadius: 12, padding: '20px 24px', border: '1px solid #2d3148' },
  cardLabel: { color: '#9ca3af', fontSize: 13, margin: '0 0 8px' },
  cardValue: { fontSize: 32, fontWeight: 700, margin: 0 },
};
