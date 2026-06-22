import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../utils/api';

const CARDS = [
  { key: 'patientsToday',    label: 'Patients Today',    icon: '👥', color: '#3b82f6', bg: '#eff6ff' },
  { key: 'appointments',     label: 'Appointments',      icon: '📅', color: '#8b5cf6', bg: '#f5f3ff' },
  { key: 'opdConsultations', label: 'OPD Consultations', icon: '🏥', color: '#10b981', bg: '#ecfdf5' },
  { key: 'admissions',       label: 'Revenue (Est.)',    icon: '💵', color: '#f59e0b', bg: '#fffbeb' },
  { key: 'labOrders',        label: 'Lab Orders',        icon: '🧪', color: '#06b6d4', bg: '#ecfeff' },
  { key: 'radiologyOrders',  label: 'Radiology Orders',  icon: '🫁', color: '#f97316', bg: '#fff7ed' },
  { key: 'pendingDischarge', label: 'Pending Discharge', icon: '🚪', color: '#ec4899', bg: '#fdf2f8' },
  { key: 'billingPending',   label: 'Billing Pending',   icon: '💳', color: '#ef4444', bg: '#fef2f2' },
];

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.get('/dashboard/stats').then(r => setStats(r.data)).catch(() => {});
  }, []);

  return (
    <div>
      <div style={st.grid}>
        {CARDS.map(c => (
          <div key={c.key} style={st.card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
              <div style={{ ...st.iconBox, background: c.bg, color: c.color }}>
                <span style={{ fontSize: 18 }}>{c.icon}</span>
              </div>
            </div>
            <div style={{ ...st.value, color: c.color }}>
              {stats === null ? '—' : (stats[c.key] ?? 0)}
            </div>
            <div style={st.label}>{c.label}</div>
          </div>
        ))}
      </div>

      {/* Quick info strip */}
      <div style={st.infoStrip}>
        <div style={st.infoCard}>
          <div style={st.infoTitle}>System Status</div>
          <div style={{ display: 'flex', gap: 20, marginTop: 8 }}>
            <div style={st.dot('#22c55e')}>Backend Connected</div>
            <div style={st.dot('#22c55e')}>Database Active</div>
            <div style={st.dot('#f59e0b')}>AI Assistant Ready</div>
          </div>
        </div>
        <div style={st.infoCard}>
          <div style={st.infoTitle}>Quick Links</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            {[['New Appointment', '/appointments'], ['Register Patient', '/patients'], ['Check-In', '/checkin'], ['Lab Orders', '/lab']].map(([label, href]) => (
              <a key={href} href={href} style={st.quickLink}>{label}</a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const dot = (color) => ({
  display: 'flex', alignItems: 'center', gap: 6, color: '#64748b', fontSize: 12,
  '::before': { content: '""', width: 7, height: 7, borderRadius: '50%', background: color },
});

const st = {
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
    gap: 16,
    marginBottom: 20,
  },
  card: {
    background: '#ffffff',
    borderRadius: 12,
    padding: '20px 22px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  },
  iconBox: {
    width: 44, height: 44, borderRadius: 10,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  value: { fontSize: 30, fontWeight: 800, lineHeight: 1, marginBottom: 6 },
  label: { color: '#64748b', fontSize: 13, fontWeight: 500 },
  infoStrip: {
    display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16,
  },
  infoCard: {
    background: '#ffffff', borderRadius: 12, padding: '18px 22px',
    border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  },
  infoTitle: { color: '#0f172a', fontSize: 14, fontWeight: 600 },
  dot: (color) => ({
    display: 'flex', alignItems: 'center', gap: 6, color: '#64748b', fontSize: 12,
  }),
  quickLink: {
    background: '#f1f5f9', color: '#1d4ed8', borderRadius: 6, padding: '5px 12px',
    fontSize: 12, fontWeight: 500, textDecoration: 'none', border: '1px solid #e2e8f0',
  },
};
