import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Sidebar from './Sidebar';

const PAGE_TITLES = {
  '/':                             { title: 'Dashboard',          sub: 'Overview & key metrics' },
  '/patients':                     { title: 'Patients',           sub: 'Patient registry' },
  '/appointments':                 { title: 'Appointments',       sub: 'Schedule & booking' },
  '/checkin':                      { title: 'Patient Check-In',   sub: 'Arrival & registration' },
  '/triage':                       { title: 'Triage / Vitals',    sub: 'Vitals & risk assessment' },
  '/opd':                          { title: 'OPD',                sub: 'Outpatient consultations' },
  '/emr':                          { title: 'Clinical Records',   sub: 'Electronic medical records' },
  '/lab':                          { title: 'Laboratory',         sub: 'Lab orders & results' },
  '/radiology':                    { title: 'Radiology',          sub: 'Imaging orders & reports' },
  '/pharmacy':                     { title: 'Pharmacy',           sub: 'Dispensing & prescriptions' },
  '/adt':                          { title: 'Admission',          sub: 'Admit, Transfer, Discharge' },
  '/ipd':                          { title: 'Inpatient (IPD)',    sub: 'Ward management' },
  '/nursing':                      { title: 'Nursing',            sub: 'Nursing care & notes' },
  '/ot':                           { title: 'Operation Theatre',  sub: 'Surgical scheduling' },
  '/icu':                          { title: 'ICU',                sub: 'Intensive care unit' },
  '/billing':                      { title: 'Billing',            sub: 'Invoices & payments' },
  '/insurance':                    { title: 'Insurance',          sub: 'Claims management' },
  '/inventory':                    { title: 'Inventory',          sub: 'Stock & supply' },
  '/discharge':                    { title: 'Discharge',          sub: 'Patient discharge summary' },
  '/mrd':                          { title: 'MRD',                sub: 'Medical records department' },
  '/followup':                     { title: 'Follow-Up',          sub: 'Post-discharge follow-up' },
  '/users':                        { title: 'Users',              sub: 'User management' },
  '/master/departments':           { title: 'Departments',        sub: 'Master settings' },
  '/master/staff':                 { title: 'Staff Directory',    sub: 'Master settings' },
  '/master/services':              { title: 'Services',           sub: 'Master settings' },
  '/master/wards':                 { title: 'Wards & Beds',       sub: 'Master settings' },
  '/master/payers':                { title: 'Payers',             sub: 'Master settings' },
  '/master/insurance-plans':       { title: 'Insurance Plans',    sub: 'Master settings' },
  '/master/radiology-procedures':  { title: 'Radiology Procedures', sub: 'Master settings' },
};

function TopBar({ user }) {
  const loc = useLocation();
  const info = PAGE_TITLES[loc.pathname] || { title: 'Joe HIS', sub: '' };
  const now  = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const initials = user?.fullName
    ? user.fullName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
    : 'U';

  return (
    <div style={ts.bar}>
      <div>
        <h1 style={ts.title}>{info.title}</h1>
        <p style={ts.sub}>{now}{info.sub ? ' · ' + info.sub : ''}</p>
      </div>
      <div style={ts.right}>
        {/* Search */}
        <div style={ts.search}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" style={{ flexShrink: 0 }}>
            <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
          </svg>
          <span style={{ color: '#94a3b8', fontSize: 13 }}>Quick search…</span>
        </div>
        {/* Bell */}
        <button style={ts.iconBtn}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round">
            <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/>
          </svg>
        </button>
        {/* User pill */}
        <div style={ts.userPill}>
          <div style={ts.avatar}>{initials}</div>
          <span style={ts.userName}>{user?.fullName}</span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5">
            <path d="M6 9l6 6 6-6"/>
          </svg>
        </div>
      </div>
    </div>
  );
}

export default function Layout({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  return (
    <div style={{ display: 'flex', height: '100vh', width: '100vw', background: '#f1f5f9', overflow: 'hidden' }}>
      <Sidebar />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' }}>
        <TopBar user={user} />
        <main style={{ flex: 1, overflowY: 'auto', padding: '20px 24px 24px', minWidth: 0 }}>
          {children}
        </main>
      </div>
    </div>
  );
}

const ts = {
  bar: {
    background: '#ffffff',
    borderBottom: '1px solid #e2e8f0',
    padding: '12px 24px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0,
    height: 64,
    gap: 16,
  },
  title: { color: '#0f172a', fontSize: 18, fontWeight: 700, margin: 0, lineHeight: 1.2 },
  sub:   { color: '#94a3b8', fontSize: 12, margin: '2px 0 0', lineHeight: 1 },
  right: { display: 'flex', alignItems: 'center', gap: 10 },
  search: {
    display: 'flex', alignItems: 'center', gap: 8,
    background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8,
    padding: '7px 14px', cursor: 'text', minWidth: 180,
  },
  iconBtn: {
    background: 'transparent', border: 'none', cursor: 'pointer',
    padding: '7px', borderRadius: 8, display: 'flex', alignItems: 'center',
  },
  userPill: {
    display: 'flex', alignItems: 'center', gap: 8,
    background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10,
    padding: '5px 10px 5px 5px', cursor: 'pointer',
  },
  avatar: {
    width: 28, height: 28, borderRadius: '50%',
    background: '#1d4ed8', color: '#fff',
    fontSize: 10.5, fontWeight: 700,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    letterSpacing: '0.5px',
  },
  userName: { color: '#374151', fontSize: 13, fontWeight: 600 },
};
