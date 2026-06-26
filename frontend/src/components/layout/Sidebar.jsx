import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const ADT_CHILDREN = [
  { tab: 'active',    label: 'Active Patients'   },
  { tab: 'pending',   label: 'Pending Requests'  },
  { tab: 'admit',     label: 'New Admission'     },
  { tab: 'discharge', label: 'Discharge'         },
  { tab: 'transfer',  label: 'Transfer'          },
  { tab: 'beds',      label: 'Bed Status'        },
  { tab: 'history',   label: 'History'           },
];

const INVENTORY_CHILDREN = [
  { tab: 'items',       label: 'Item Master'          },
  { tab: 'categories',  label: 'Categories'           },
  { tab: 'vendors',     label: 'Vendors'              },
  { tab: 'pr',          label: 'Purchase Requisition' },
  { tab: 'po',          label: 'Purchase Orders'      },
  { tab: 'grn',         label: 'GRN'                  },
  { tab: 'batches',     label: 'Batch / Stock'        },
  { tab: 'issues',      label: 'Stock Issue'          },
  { tab: 'transfers',   label: 'Stock Transfer'       },
  { tab: 'returns',     label: 'Stock Return'         },
  { tab: 'consumption', label: 'Consumption'          },
  { tab: 'expiry',      label: 'Expiry Alerts'        },
  { tab: 'audit',       label: 'Stock Audit'          },
  { tab: 'reorder',     label: 'Reorder'              },
  { tab: 'reports',     label: 'Reports'              },
];

const menu = [
  { section: 'Overview', items: [
    { path: '/',             label: 'Dashboard',        Icon: DashIcon,  perm: 'DASHBOARD_VIEW' },
  ]},
  { section: 'Patient Flow', items: [
    { path: '/patients',     label: 'Patients',         Icon: PatIcon,   perm: 'PATIENTS_VIEW' },
    { path: '/appointments', label: 'Appointments',     Icon: CalIcon,   perm: 'APPOINTMENTS_VIEW' },
    { path: '/checkin',      label: 'Check-In',         Icon: CheckIcon, perm: 'CHECKIN_VIEW' },
    { path: '/triage',       label: 'Triage / Vitals',  Icon: VitIcon,   perm: 'TRIAGE_VIEW' },
    { path: '/opd',          label: 'OPD',              Icon: OPDIcon,   perm: 'OPD_VIEW' },
    { path: '/emr',          label: 'Clinical Records', Icon: EMRIcon,   perm: 'EMR_VIEW' },
  ]},
  { section: 'Departments', items: [
    { path: '/lab',       label: 'Laboratory', Icon: LabIcon, perm: 'LAB_VIEW' },
    { path: '/radiology', label: 'Radiology',  Icon: RadIcon, perm: 'RADIOLOGY_VIEW' },
    { path: '/pharmacy',  label: 'Pharmacy',   Icon: RxIcon,  perm: 'PHARMACY_VIEW' },
  ]},
  { section: 'Inpatient', items: [
    { path: '/adt',     label: 'Admission',         Icon: AdmIcon, perm: 'ADT_VIEW',     children: ADT_CHILDREN },
    { path: '/ipd',     label: 'IPD',               Icon: IPDIcon, perm: 'IPD_VIEW' },
    { path: '/nursing', label: 'Nursing',           Icon: NrsIcon, perm: 'NURSING_VIEW' },
    { path: '/ot',      label: 'Operation Theatre', Icon: OTIcon,  perm: 'OT_VIEW' },
    { path: '/icu',     label: 'ICU',               Icon: ICUIcon, perm: 'ICU_VIEW' },
  ]},
  { section: 'Finance', items: [
    { path: '/billing',   label: 'Billing',    Icon: BillIcon, perm: 'BILLING_VIEW' },
    { path: '/insurance', label: 'Insurance',  Icon: InsIcon,  perm: 'INSURANCE_VIEW' },
    { path: '/inventory', label: 'Inventory',  Icon: InvIcon,  perm: 'MASTERS_VIEW',  children: INVENTORY_CHILDREN },
  ]},
  { section: 'Records', items: [
    { path: '/discharge', label: 'Discharge',  Icon: DisIcon, perm: 'DISCHARGE_VIEW' },
    { path: '/mrd',       label: 'MRD',        Icon: MRDIcon, perm: 'MRD_VIEW' },
    { path: '/followup',  label: 'Follow-Up',  Icon: FUIcon,  perm: 'DISCHARGE_VIEW' },
  ]},
  { section: 'Administration', items: [
    { path: '/master/departments',           label: 'Departments',          Icon: DeptIcon,  perm: 'MASTERS_VIEW' },
    { path: '/master/staff',                 label: 'Staff Directory',      Icon: StaffIcon, perm: 'MASTERS_VIEW' },
    { path: '/master/services',              label: 'Services',             Icon: SvcIcon,   perm: 'MASTERS_VIEW' },
    { path: '/master/wards',                 label: 'Wards & Beds',         Icon: WardIcon,  perm: 'MASTERS_VIEW' },
    { path: '/master/payers',                label: 'Payers',               Icon: PayIcon,   perm: 'MASTERS_VIEW' },
    { path: '/master/insurance-plans',       label: 'Insurance Plans',      Icon: InsIcon,   perm: 'MASTERS_VIEW' },
    { path: '/master/radiology-procedures',  label: 'Radiology Procedures', Icon: RadIcon,   perm: 'MASTERS_VIEW' },
    { path: '/users',                        label: 'Users',                Icon: UsrIcon,   perm: 'USERS_VIEW' },
  ]},
];

export default function Sidebar() {
  const { user, logout, hasPermission } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  // Track which parent items are expanded
  const [expanded, setExpanded] = useState(() => {
    // Auto-expand if current path is /adt or /inventory
    const set = new Set();
    if (location.pathname === '/adt') set.add('/adt');
    if (location.pathname === '/inventory') set.add('/inventory');
    return set;
  });

  const toggleExpand = (path) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const initials = user?.fullName
    ? user.fullName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
    : 'U';

  const visibleMenu = menu
    .map(group => ({
      ...group,
      items: group.items.filter(item => item.path === '/' || hasPermission(item.perm)),
    }))
    .filter(group => group.items.length > 0);

  // Current search param tab (for sub-menu active highlight)
  const searchParams = new URLSearchParams(location.search);
  const currentTab = searchParams.get('tab');

  return (
    <aside style={s.sidebar}>
      {/* Brand */}
      <div style={s.brand}>
        <div style={s.logoBox}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
            <path d="M12 2L3 7v10l9 5 9-5V7L12 2z" fill="#1e3a5f" opacity="0.15"/>
            <path d="M12 5v14M5 8.5l7 4 7-4" stroke="#1e3a5f" strokeWidth="2.2" strokeLinecap="round"/>
          </svg>
        </div>
        <div>
          <div style={s.brandName}>Joe HIS</div>
          <div style={s.brandSub}>Hospital Suite</div>
        </div>
      </div>

      {/* Nav */}
      <nav style={s.nav}>
        {visibleMenu.map(group => (
          <div key={group.section} style={s.group}>
            <p style={s.section}>{group.section}</p>
            {group.items.map(item => {
              const hasChildren = item.children && item.children.length > 0;
              const isParentActive = location.pathname === item.path;
              const isOpen = expanded.has(item.path);

              if (hasChildren) {
                // Determine active child
                const activeChild = isParentActive && currentTab
                  ? item.children.find(c => c.tab === currentTab)
                  : null;

                return (
                  <div key={item.path}>
                    {/* Parent button (toggles sub-menu) */}
                    <button
                      onClick={() => {
                        toggleExpand(item.path);
                        // If not already on this path, navigate to default first tab
                        if (location.pathname !== item.path) {
                          navigate(`${item.path}?tab=${item.children[0].tab}`);
                        }
                      }}
                      style={{
                        ...s.link,
                        ...(isParentActive ? s.active : {}),
                        width: '100%', border: 'none', cursor: 'pointer',
                        background: isParentActive ? '#eff6ff' : 'transparent',
                        textAlign: 'left',
                      }}
                    >
                      <span style={{ ...s.iconWrap, ...(isParentActive ? s.iconActive : {}) }}>
                        <item.Icon size={14} />
                      </span>
                      <span style={s.linkLabel}>{item.label}</span>
                      <span style={{
                        fontSize: 10, color: isParentActive ? '#1e3a5f' : '#94a3b8',
                        transform: isOpen ? 'rotate(90deg)' : 'rotate(0deg)',
                        transition: 'transform 0.15s', flexShrink: 0,
                      }}>▶</span>
                    </button>

                    {/* Sub-menu items */}
                    {isOpen && (
                      <div style={{ paddingLeft: 8, borderLeft: '1px solid #e2e8f0', marginLeft: 19, marginBottom: 2 }}>
                        {item.children.map(child => {
                          const isChildActive = isParentActive && currentTab === child.tab;
                          return (
                            <button
                              key={child.tab}
                              onClick={() => navigate(`${item.path}?tab=${child.tab}`)}
                              style={{
                                display: 'flex', alignItems: 'center', width: '100%', border: 'none',
                                padding: '6px 10px', cursor: 'pointer', textAlign: 'left',
                                borderRadius: 6, margin: '1px 4px 1px 0',
                                background: isChildActive ? '#eff6ff' : 'transparent',
                                color: isChildActive ? '#1e3a5f' : '#64748b',
                                fontSize: 12, fontWeight: isChildActive ? 700 : 400,
                              }}
                            >
                              <span style={{
                                width: 5, height: 5, borderRadius: '50%', flexShrink: 0, marginRight: 8,
                                background: isChildActive ? '#1e3a5f' : '#cbd5e1',
                              }} />
                              {child.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              // Normal nav link (no children)
              return (
                <NavLink key={item.path} to={item.path} end={item.path === '/'}
                  style={({ isActive }) => ({ ...s.link, ...(isActive ? s.active : {}) })}>
                  {({ isActive }) => (
                    <>
                      <span style={{ ...s.iconWrap, ...(isActive ? s.iconActive : {}) }}>
                        <item.Icon size={14} />
                      </span>
                      <span style={s.linkLabel}>{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div style={s.footer}>
        <div style={s.userRow}>
          <div style={s.avatar}>{initials}</div>
          <div style={s.userMeta}>
            <div style={s.userName}>{user?.fullName || 'User'}</div>
            <div style={s.userRole}>{(user?.role || '').replace(/_/g, ' ')}</div>
          </div>
        </div>
        <button style={s.logoutBtn} onClick={logout}>
          <SignOutIcon size={12} /> Sign Out
        </button>
      </div>
    </aside>
  );
}

/* ── SVG Icons ────────────────────────────────────────────────────────────── */

function Ic({ size = 14, children, fill = false }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24"
      fill={fill ? 'currentColor' : 'none'}
      stroke={fill ? 'none' : 'currentColor'}
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

function DashIcon({ size }) { return <Ic size={size} fill><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></Ic>; }
function PatIcon({ size })  { return <Ic size={size}><circle cx="12" cy="7" r="4"/><path d="M4 21v-1a8 8 0 0116 0v1"/></Ic>; }
function CalIcon({ size })  { return <Ic size={size}><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></Ic>; }
function CheckIcon({ size }){ return <Ic size={size}><path d="M20 6L9 17l-5-5"/></Ic>; }
function VitIcon({ size })  { return <Ic size={size}><polyline points="2 12 6 8 10 16 14 4 18 12 22 12"/></Ic>; }
function OPDIcon({ size })  { return <Ic size={size}><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><path d="M9 22V12h6v10"/></Ic>; }
function EMRIcon({ size })  { return <Ic size={size}><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h4"/></Ic>; }
function LabIcon({ size })  { return <Ic size={size}><path d="M9 3v11l-4 5h14l-4-5V3"/><path d="M6 7h12"/></Ic>; }
function RadIcon({ size })  { return <Ic size={size}><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/></Ic>; }
function RxIcon({ size })   { return <Ic size={size}><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 3v18"/></Ic>; }
function AdmIcon({ size })  { return <Ic size={size}><path d="M3 3h18v4H3zM3 9h18v12H3z"/><path d="M9 14h6M12 11v6"/></Ic>; }
function IPDIcon({ size })  { return <Ic size={size}><path d="M3 7h18v13H3z"/><path d="M7 7V5a2 2 0 014 0v2M13 7V5a2 2 0 014 0v2M8 14h2v2H8zM14 14h2v2h-2z"/></Ic>; }
function NrsIcon({ size })  { return <Ic size={size}><circle cx="12" cy="6" r="3"/><path d="M6 22v-2a6 6 0 0112 0v2"/><path d="M10 13h4M12 11v4"/></Ic>; }
function OTIcon({ size })   { return <Ic size={size}><circle cx="12" cy="12" r="9"/><path d="M9 12h6M12 9v6"/></Ic>; }
function ICUIcon({ size })  { return <Ic size={size}><polyline points="2 12 6 8 10 16 14 4 18 12 22 12"/></Ic>; }
function BillIcon({ size }) { return <Ic size={size}><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></Ic>; }
function InsIcon({ size })  { return <Ic size={size}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></Ic>; }
function InvIcon({ size })  { return <Ic size={size}><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/></Ic>; }
function DisIcon({ size })  { return <Ic size={size}><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/></Ic>; }
function MRDIcon({ size })  { return <Ic size={size}><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/></Ic>; }
function FUIcon({ size })   { return <Ic size={size}><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 014-4h14M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 01-4 4H3"/></Ic>; }
function DeptIcon({ size }) { return <Ic size={size}><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 9h3M15 15h3"/></Ic>; }
function StaffIcon({ size }){ return <Ic size={size}><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></Ic>; }
function SvcIcon({ size })  { return <Ic size={size}><circle cx="12" cy="12" r="3"/><path d="M12 1v3M12 20v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M1 12h3M20 12h3M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12"/></Ic>; }
function WardIcon({ size }) { return <Ic size={size}><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></Ic>; }
function PayIcon({ size })  { return <Ic size={size}><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 100 7h5a3.5 3.5 0 010 7H6"/></Ic>; }
function UsrIcon({ size })  { return <Ic size={size}><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></Ic>; }
function SignOutIcon({ size }){ return <Ic size={size}><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/></Ic>; }

/* ── Styles ───────────────────────────────────────────────────────────────── */

const s = {
  sidebar: {
    width: 220, height: '100vh', background: '#ffffff',
    display: 'flex', flexDirection: 'column',
    borderRight: '1px solid #e2e8f0', flexShrink: 0, overflow: 'hidden',
  },
  brand: {
    padding: '16px 16px 14px', borderBottom: '1px solid #e2e8f0', flexShrink: 0,
    display: 'flex', alignItems: 'center', gap: 10,
  },
  logoBox: {
    width: 32, height: 32, background: '#eff6ff',
    borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  brandName: { color: '#0f172a', fontSize: 15, fontWeight: 700, lineHeight: 1.2, letterSpacing: '-0.2px' },
  brandSub:  { color: '#94a3b8', fontSize: 10, fontWeight: 500, lineHeight: 1, marginTop: 2 },
  nav: {
    flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '6px 0 8px',
    scrollbarWidth: 'thin', scrollbarColor: '#e2e8f0 transparent',
  },
  group: { marginBottom: 2 },
  section: {
    color: '#94a3b8', fontSize: 9.5, fontWeight: 600, letterSpacing: '0.07em',
    padding: '10px 16px 3px', margin: 0, textTransform: 'uppercase',
  },
  link: {
    display: 'flex', alignItems: 'center', gap: 9, padding: '7px 10px 7px 12px',
    color: '#475569', textDecoration: 'none', fontSize: 12.5, fontWeight: 500,
    borderRadius: 7, margin: '1px 8px',
  },
  active:     { background: '#eff6ff', color: '#1e3a5f' },
  iconWrap:   { display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, opacity: 0.6 },
  iconActive: { opacity: 1 },
  linkLabel:  { flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  footer: { padding: '11px 12px 13px', borderTop: '1px solid #e2e8f0', flexShrink: 0 },
  userRow: { display: 'flex', alignItems: 'center', gap: 9, marginBottom: 10 },
  avatar: {
    width: 30, height: 30, borderRadius: '50%', background: '#1e3a5f', color: '#fff',
    fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexShrink: 0, letterSpacing: '0.5px',
  },
  userMeta: { flex: 1, minWidth: 0 },
  userName: {
    color: '#0f172a', fontSize: 12, fontWeight: 600,
    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
  },
  userRole:  { color: '#94a3b8', fontSize: 10, marginTop: 1, textTransform: 'capitalize' },
  logoutBtn: {
    width: '100%', background: 'transparent', border: '1px solid #e2e8f0',
    color: '#64748b', borderRadius: 6, padding: '6px 10px', cursor: 'pointer',
    fontSize: 11.5, fontWeight: 500, display: 'flex', alignItems: 'center',
    justifyContent: 'center', gap: 6,
  },
};
