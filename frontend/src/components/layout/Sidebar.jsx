import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const menu = [
  { section: 'Main', items: [
    { path: '/', label: 'Dashboard', icon: '⊞' },
  ]},
  { section: 'Masters', items: [
    { path: '/master/departments',     label: 'Departments',      icon: '🏢' },
    { path: '/master/doctors',         label: 'Doctors',          icon: '👨‍⚕️' },
    { path: '/master/services',        label: 'Services',         icon: '⚕️' },
    { path: '/master/wards',           label: 'Wards & Beds',     icon: '🛏️' },
    { path: '/master/payers',          label: 'Payers',           icon: '🏦' },
    { path: '/master/insurance-plans', label: 'Insurance Plans',  icon: '🛡️' },
    { path: '/master/pharmacy',        label: 'Pharmacy Master',  icon: '💊' },
  ]},
  { section: 'Patient Flow', items: [
    { path: '/patients', label: 'Patients', icon: '👤' },
    { path: '/appointments', label: 'Appointments', icon: '📅' },
    { path: '/checkin', label: 'Check-In', icon: '✅' },
    { path: '/triage', label: 'Triage / Vitals', icon: '🩺' },
    { path: '/opd', label: 'OPD Consultation', icon: '🏥' },
    { path: '/emr', label: 'EMR', icon: '📋' },
  ]},
  { section: 'Departments', items: [
    { path: '/lab',       label: 'Laboratory',       icon: '🧪' },
    { path: '/radiology', label: 'Radiology',        icon: '🫁' },
    { path: '/pharmacy',  label: 'Pharmacy Dispense', icon: '💊' },
  ]},
  { section: 'Inpatient', items: [
    { path: '/adt', label: 'Admission (ADT)', icon: '🚪' },
    { path: '/ipd', label: 'IPD', icon: '🏨' },
    { path: '/nursing', label: 'Nursing', icon: '👩‍⚕️' },
    { path: '/ot', label: 'Operation Theatre', icon: '🔬' },
    { path: '/icu', label: 'ICU', icon: '❤️' },
  ]},
  { section: 'Finance', items: [
    { path: '/billing',   label: 'Billing',             icon: '💰' },
    { path: '/insurance', label: 'Insurance Claims',    icon: '📋' },
  ]},
  { section: 'Records', items: [
    { path: '/discharge', label: 'Discharge', icon: '🚶' },
    { path: '/mrd', label: 'MRD', icon: '📁' },
    { path: '/followup', label: 'Follow-Up', icon: '🔄' },
  ]},
  { section: 'Admin', items: [
    { path: '/users', label: 'Users', icon: '👥' },
  ]},
];

export default function Sidebar() {
  const { user, logout } = useAuth();
  return (
    <aside style={styles.sidebar}>
      <div style={styles.brand}>
        <span style={styles.brandName}>Joe HIS</span>
      </div>
      <nav style={styles.nav}>
        {menu.map(group => (
          <div key={group.section}>
            <p style={styles.section}>{group.section}</p>
            {group.items.map(item => (
              <NavLink key={item.path} to={item.path} end={item.path === '/'}
                style={({ isActive }) => ({ ...styles.link, ...(isActive ? styles.active : {}) })}>
                <span>{item.icon}</span> {item.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div style={styles.footer}>
        <span style={styles.userInfo}>{user?.fullName} · {user?.role}</span>
        <button style={styles.logout} onClick={logout}>Logout</button>
      </div>
    </aside>
  );
}

const styles = {
  sidebar: { width:240, minHeight:'100vh', background:'#1a1d27', display:'flex',
             flexDirection:'column', borderRight:'1px solid #2d3148', flexShrink:0 },
  brand: { padding:'20px 16px', borderBottom:'1px solid #2d3148' },
  brandName: { color:'#fff', fontSize:20, fontWeight:700 },
  nav: { flex:1, overflowY:'auto', padding:'8px 0' },
  section: { color:'#4b5563', fontSize:10, fontWeight:600, letterSpacing:1,
             padding:'16px 16px 4px', margin:0, textTransform:'uppercase' },
  link: { display:'flex', alignItems:'center', gap:10, padding:'8px 16px',
          color:'#9ca3af', textDecoration:'none', fontSize:13, borderRadius:6, margin:'1px 8px' },
  active: { background:'#252836', color:'#3b82f6' },
  footer: { padding:'16px', borderTop:'1px solid #2d3148' },
  userInfo: { display:'block', color:'#6b7280', fontSize:11, marginBottom:8 },
  logout: { background:'transparent', border:'1px solid #374151', color:'#9ca3af',
            borderRadius:6, padding:'6px 12px', cursor:'pointer', fontSize:12, width:'100%' },
};
