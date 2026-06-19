import { useState, useEffect } from 'react';
import api from '../../../utils/api';

const ROLES = [
  { key: 'DOCTOR',               label: 'Doctors',              icon: '👨‍⚕️', color: '#3b82f6' },
  { key: 'NURSE',                label: 'Nurses',               icon: '👩‍⚕️', color: '#10b981' },
  { key: 'RECEPTIONIST',         label: 'Receptionists',        icon: '🖥️',  color: '#8b5cf6' },
  { key: 'LAB_TECHNICIAN',       label: 'Lab Technicians',      icon: '🧪',  color: '#f59e0b' },
  { key: 'RADIOLOGIST',          label: 'Radiologists',         icon: '🫁',  color: '#06b6d4' },
  { key: 'PHARMACIST',           label: 'Pharmacists',          icon: '💊',  color: '#ec4899' },
  { key: 'CASHIER',              label: 'Cashiers',             icon: '💰',  color: '#84cc16' },
  { key: 'INSURANCE_COORDINATOR',label: 'Insurance Coordinators',icon: '🛡️', color: '#f97316' },
  { key: 'ADMIN',                label: 'Admins',               icon: '👑',  color: '#ef4444' },
];

const COLS = {
  DOCTOR:                ['Name', 'Username', 'Specialization', 'Department', 'Fee', 'Phone', 'Status'],
  NURSE:                 ['Name', 'Username', 'Department', 'Email', 'Phone', 'Status'],
  RECEPTIONIST:          ['Name', 'Username', 'Department', 'Email', 'Phone', 'Status'],
  LAB_TECHNICIAN:        ['Name', 'Username', 'Department', 'Email', 'Phone', 'Status'],
  RADIOLOGIST:           ['Name', 'Username', 'Department', 'Email', 'Phone', 'Status'],
  PHARMACIST:            ['Name', 'Username', 'Department', 'Email', 'Phone', 'Status'],
  CASHIER:               ['Name', 'Username', 'Department', 'Email', 'Phone', 'Status'],
  INSURANCE_COORDINATOR: ['Name', 'Username', 'Department', 'Email', 'Phone', 'Status'],
  ADMIN:                 ['Name', 'Username', 'Email', 'Phone', 'Status'],
};

export default function StaffDirectory() {
  const [users, setUsers]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('DOCTOR');
  const [search, setSearch]   = useState('');

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try { setUsers((await api.get('/users')).data); }
    catch { setUsers([]); }
    finally { setLoading(false); }
  };

  const counts = ROLES.reduce((acc, r) => {
    acc[r.key] = users.filter(u => u.role === r.key).length;
    return acc;
  }, {});

  const tabUsers = users.filter(u => {
    if (u.role !== activeTab) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return `${u.firstName} ${u.lastName} ${u.username} ${u.email || ''} ${u.phone || ''}`
      .toLowerCase().includes(q);
  });

  const activeRole = ROLES.find(r => r.key === activeTab);

  return (
    <div style={{ padding: 24 }}>
      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom: 20 }}>
        <div>
          <h2 style={{ color:'#f9fafb', fontSize:22, fontWeight:700, margin:'0 0 4px' }}>Staff Directory</h2>
          <p style={{ color:'#6b7280', fontSize:13, margin:0 }}>
            All staff managed through User Management · {users.length} total
          </p>
        </div>
        <a href="/users" style={{ background:'#3b82f6', color:'#fff', border:'none', borderRadius:8,
          padding:'10px 20px', fontSize:14, fontWeight:600, cursor:'pointer', textDecoration:'none', display:'inline-block' }}>
          + Add Staff (User Management)
        </a>
      </div>

      {/* Role tabs */}
      <div style={{ display:'flex', gap:0, borderBottom:'1px solid #374151', marginBottom:20, overflowX:'auto' }}>
        {ROLES.map(r => (
          <button key={r.key} onClick={() => { setActiveTab(r.key); setSearch(''); }}
            style={{
              background: 'none', border: 'none', padding: '10px 18px', cursor: 'pointer',
              fontSize: 13, fontWeight: activeTab === r.key ? 700 : 400, whiteSpace: 'nowrap',
              color:       activeTab === r.key ? r.color : '#6b7280',
              borderBottom: activeTab === r.key ? `2px solid ${r.color}` : '2px solid transparent',
              transition: 'all .15s',
            }}>
            {r.icon} {r.label}
            <span style={{
              marginLeft: 6, background: activeTab === r.key ? r.color + '22' : '#374151',
              color: activeTab === r.key ? r.color : '#9ca3af',
              padding: '1px 7px', borderRadius: 10, fontSize: 11, fontWeight: 700,
            }}>{counts[r.key] || 0}</span>
          </button>
        ))}
      </div>

      {/* Search bar */}
      <input style={s.search} placeholder={`Search ${activeRole?.label}...`}
        value={search} onChange={e => setSearch(e.target.value)} />

      {/* Table */}
      <div style={s.card}>
        {loading ? (
          <div style={s.empty}>Loading...</div>
        ) : tabUsers.length === 0 ? (
          <div style={s.empty}>
            {counts[activeTab] === 0
              ? `No ${activeRole?.label} found. Go to User Management to create one.`
              : `No results for "${search}"`}
          </div>
        ) : (
          <table style={s.table}>
            <thead>
              <tr>
                <th style={s.th}>#</th>
                {COLS[activeTab].map(h => <th key={h} style={s.th}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {tabUsers.map((u, i) => (
                <tr key={u.id} style={s.tr}>
                  <td style={{ ...s.td, color:'#6b7280', fontSize:12 }}>{i + 1}</td>
                  <td style={s.td}>
                    <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                      <div style={{ ...s.avatar, background: activeRole.color + '22', color: activeRole.color }}>
                        {u.firstName?.[0]}{u.lastName?.[0]}
                      </div>
                      <div>
                        <div style={{ fontWeight:600, color:'#f9fafb' }}>
                          {activeTab === 'DOCTOR' ? 'Dr. ' : ''}{u.firstName} {u.lastName}
                        </div>
                        {u.email && <div style={{ fontSize:11, color:'#6b7280' }}>{u.email}</div>}
                      </div>
                    </div>
                  </td>
                  <td style={{ ...s.td, fontFamily:'monospace' }}>
                    <span style={s.usernameBadge}>{u.username}</span>
                  </td>
                  {activeTab === 'DOCTOR' && (
                    <td style={s.td}>{u.specialization || <span style={{color:'#4b5563'}}>—</span>}</td>
                  )}
                  {activeTab !== 'ADMIN' && (
                    <td style={s.td}>{u.department?.name || <span style={{color:'#4b5563'}}>—</span>}</td>
                  )}
                  {activeTab === 'DOCTOR' && (
                    <td style={s.td}>
                      {u.consultationFee != null
                        ? <span style={{color:'#10b981', fontWeight:600}}>₹{u.consultationFee}</span>
                        : <span style={{color:'#4b5563'}}>—</span>}
                    </td>
                  )}
                  {activeTab !== 'DOCTOR' && (
                    <td style={s.td}>{u.email || <span style={{color:'#4b5563'}}>—</span>}</td>
                  )}
                  <td style={s.td}>{u.phone || <span style={{color:'#4b5563'}}>—</span>}</td>
                  <td style={s.td}>
                    <span style={{ ...s.badge, ...(u.status === 'ACTIVE' ? s.green : s.red) }}>
                      {u.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Info note */}
      <p style={{ color:'#4b5563', fontSize:12, marginTop:12 }}>
        ℹ️ To add, edit or change permissions — use{' '}
        <a href="/users" style={{ color:'#3b82f6' }}>User Management</a>.
        Staff automatically appear here based on their assigned role.
      </p>
    </div>
  );
}

const s = {
  search:  { width:'100%', background:'#1a1d27', border:'1px solid #2d3148', borderRadius:8,
             padding:'10px 16px', color:'#fff', fontSize:14, marginBottom:16, boxSizing:'border-box', outline:'none' },
  card:    { background:'#1a1d27', borderRadius:12, border:'1px solid #2d3148', overflow:'hidden' },
  table:   { width:'100%', borderCollapse:'collapse' },
  th:      { background:'#252836', color:'#6b7280', padding:'12px 16px', textAlign:'left',
             fontSize:11, fontWeight:600, letterSpacing:.5, textTransform:'uppercase', borderBottom:'1px solid #2d3148' },
  tr:      { borderBottom:'1px solid #1f2230' },
  td:      { padding:'12px 16px', color:'#d1d5db', fontSize:13, verticalAlign:'middle' },
  empty:   { padding:'48px', textAlign:'center', color:'#4b5563', fontSize:14 },
  avatar:  { width:36, height:36, borderRadius:18, display:'flex', alignItems:'center',
             justifyContent:'center', fontSize:13, fontWeight:700, flexShrink:0 },
  usernameBadge: { background:'#1e3a5f', color:'#60a5fa', padding:'2px 8px', borderRadius:4, fontSize:12, fontWeight:600 },
  badge:   { padding:'3px 10px', borderRadius:20, fontSize:11, fontWeight:600 },
  green:   { background:'rgba(16,185,129,.15)', color:'#10b981' },
  red:     { background:'rgba(239,68,68,.15)',  color:'#ef4444'  },
};
