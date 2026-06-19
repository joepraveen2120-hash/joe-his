import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const menu = [
  { section: 'Main', items: [
    { path: '/',                      label: 'Dashboard',          icon: '⊞',  perm: 'DASHBOARD_VIEW' },
  ]},
  { section: 'Masters', items: [
    { path: '/master/departments',     label: 'Departments',        icon: '🏢', perm: 'MASTERS_VIEW' },
    { path: '/master/doctors',         label: 'Doctors',            icon: '👨‍⚕️', perm: 'MASTERS_VIEW' },
    { path: '/master/services',        label: 'Services',           icon: '⚕️', perm: 'MASTERS_VIEW' },
    { path: '/master/wards',           label: 'Wards & Beds',       icon: '🛏️', perm: 'MASTERS_VIEW' },
    { path: '/master/payers',          label: 'Payers',             icon: '🏦', perm: 'MASTERS_VIEW' },
    { path: '/master/insurance-plans', label: 'Insurance Plans',    icon: '🛡️', perm: 'MASTERS_VIEW' },
    { path: '/master/pharmacy',        label: 'Pharmacy Master',    icon: '💊', perm: 'MASTERS_VIEW' },
  ]},
  { section: 'Patient Flow', items: [
    { path: '/patients',     label: 'Patients',         icon: '👤', perm: 'PATIENTS_VIEW' },
    { path: '/appointments', label: 'Appointments',     icon: '📅', perm: 'APPOINTMENTS_VIEW' },
    { path: '/checkin',      label: 'Check-In',         icon: '✅', perm: 'CHECKIN_VIEW' },
    { path: '/triage',       label: 'Triage / Vitals',  icon: '🩺', perm: 'TRIAGE_VIEW' },
    { path: '/opd',          label: 'OPD Consultation', icon: '🏥', perm: 'OPD_VIEW' },
    { path: '/emr',          label: 'EMR',              icon: '📋', perm: 'EMR_VIEW' },
  ]},
  { section: 'Departments', items: [
    { path: '/lab',       label: 'Laboratory',         icon: '🧪', perm: 'LAB_VIEW' },
    { path: '/radiology', label: 'Radiology',          icon: '🫁', perm: 'RADIOLOGY_VIEW' },
    { path: '/pharmacy',  label: 'Pharmacy Dispense',  icon: '💊', perm: 'PHARMACY_VIEW' },
  ]},
  { section: 'Inpatient', items: [
    { path: '/adt',     label: 'Admission (ADT)',    icon: '🚪', perm: 'ADT_VIEW' },
    { path: '/ipd',     label: 'IPD',               icon: '🏨', perm: 'IPD_VIEW' },
    { path: '/nursing', label: 'Nursing',            icon: '👩‍⚕️', perm: 'NURSING_VIEW' },
    { path: '/ot',      label: 'Operation Theatre',  icon: '🔬', perm: 'OT_VIEW' },
    { path: '/icu',     label: 'ICU',               icon: '❤️', perm: 'ICU_VIEW' },
  ]},
  { section: 'Finance', items: [
    { path: '/billing',   label: 'Billing',           icon: '💰', perm: 'BILLING_VIEW' },
    { path: '/insurance', label: 'Insurance Claims',  icon: '📋', perm: 'INSURANCE_VIEW' },
  ]},
  { section: 'Records', items: [
    { path: '/discharge', label: 'Discharge',  icon: '🚶', perm: 'DISCHARGE_VIEW' },
    { path: '/mrd',       label: 'MRD',        icon: '📁', perm: 'MRD_VIEW' },
    { path: '/followup',  label: 'Follow-Up',  icon: '🔄', perm: 'DISCHARGE_VIEW' },
  ]},
  { section: 'Admin', items: [
    { path: '/users', label: 'Users', icon: '👥', perm: 'USERS_VIEW' },
  ]},
];

export default function Sidebar() {
  const { user, logout, hasPermission } = useAuth();

  const visibleMenu = menu
    .map(group => ({
      ...group,
      items: group.items.filter(item =>
        item.path === '/' || hasPermission(item.perm)  // Dashboard always visible
      ),
    }))
    .filter(group => group.items.length > 0);

  return (
    <aside style={styles.sidebar}>
      <div style={styles.brand}>
        <span style={styles.brandName}>Joe HIS</span>
      </div>
      <nav style={styles.nav}>
        {visibleMenu.map(group => (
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
  sidebar:   { width:240, height:'100vh', background:'#1a1d27', display:'flex',
               flexDirection:'column', borderRight:'1px solid #2d3148', flexShrink:0, overflow:'hidden' },
  brand:     { padding:'20px 16px', borderBottom:'1px solid #2d3148', flexShrink:0 },
  brandName: { color:'#fff', fontSize:20, fontWeight:700 },
  nav:       { flex:1, overflowY:'auto', overflowX:'hidden', padding:'8px 0' },
  section:   { color:'#4b5563', fontSize:10, fontWeight:600, letterSpacing:1,
               padding:'16px 16px 4px', margin:0, textTransform:'uppercase' },
  link:      { display:'flex', alignItems:'center', gap:10, padding:'8px 16px',
               color:'#9ca3af', textDecoration:'none', fontSize:13, borderRadius:6, margin:'1px 8px' },
  active:    { background:'#252836', color:'#3b82f6' },
  footer:    { padding:'16px', borderTop:'1px solid #2d3148', flexShrink:0 },
  userInfo:  { display:'block', color:'#6b7280', fontSize:11, marginBottom:8 },
  logout:    { background:'transparent', border:'1px solid #374151', color:'#9ca3af',
               borderRadius:6, padding:'6px 12px', cursor:'pointer', fontSize:12, width:'100%' },
};
