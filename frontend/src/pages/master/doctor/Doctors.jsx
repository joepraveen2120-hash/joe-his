import { useState, useEffect } from 'react';
import api from '../../../utils/api';

const ROLES = [
  { key: 'DOCTOR',               label: 'Doctors',              icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>, color: '#3b82f6' },
  { key: 'NURSE',                label: 'Nurses',               icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>, color: '#10b981' },
  { key: 'RECEPTIONIST',         label: 'Receptionists',        icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>, color: '#8b5cf6' },
  { key: 'LAB_TECHNICIAN',       label: 'Lab Technicians',      icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14.5 2v17.5c0 1.4-1.1 2.5-2.5 2.5s-2.5-1.1-2.5-2.5V2"/><path d="M8.5 2h7"/><path d="M14.5 16h-5"/></svg>,  color: '#f59e0b' },
  { key: 'RADIOLOGIST',          label: 'Radiologists',         icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>,  color: '#06b6d4' },
  { key: 'PHARMACIST',           label: 'Pharmacists',          icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10.5 20H4a2 2 0 01-2-2V5c0-1.1.9-2 2-2h3.93a2 2 0 011.66.9l.82 1.2a2 2 0 001.66.9H20a2 2 0 012 2v2"/><circle cx="18" cy="18" r="3"/><path d="M18 15v6M15 18h6"/></svg>,  color: '#ec4899' },
  { key: 'CASHIER',              label: 'Cashiers',             icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>,  color: '#84cc16' },
  { key: 'INSURANCE_COORDINATOR',label: 'Insurance Coordinators',icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>, color: '#f97316' },
  { key: 'ADMIN',                label: 'Admins',               icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="4"/><path d="M6 20v-2a4 4 0 014-4h4a4 4 0 014 4v2"/><path d="M12 2v2M12 10v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>, color: '#ef4444' },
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
          <h2 style={{ color:'#0f172a', fontSize:22, fontWeight:700, margin:'0 0 4px' }}>Staff Directory</h2>
          <p style={{ color:'#64748b', fontSize:13, margin:0 }}>
            All staff managed through User Management · {users.length} total
          </p>
        </div>
        <a href="/users" style={{ background:'#1e3a5f', color:'#fff', border:'none', borderRadius:8,
          padding:'10px 20px', fontSize:14, fontWeight:600, cursor:'pointer', textDecoration:'none', display:'inline-block' }}>
          + Add Staff (User Management)
        </a>
      </div>

      {/* Role tabs */}
      <div style={{ display:'flex', gap:0, borderBottom:'1px solid #e2e8f0', marginBottom:20, overflowX:'auto' }}>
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
              marginLeft: 6, background: activeTab === r.key ? r.color + '22' : '#e2e8f0',
              color: activeTab === r.key ? r.color : '#64748b',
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
                  <td style={{ ...s.td, color:'#64748b', fontSize:12 }}>{i + 1}</td>
                  <td style={s.td}>
                    <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                      <div style={{ ...s.avatar, background: activeRole.color + '22', color: activeRole.color }}>
                        {u.firstName?.[0]}{u.lastName?.[0]}
                      </div>
                      <div>
                        <div style={{ fontWeight:600, color:'#0f172a' }}>
                          {activeTab === 'DOCTOR' ? 'Dr. ' : ''}{u.firstName} {u.lastName}
                        </div>
                        {u.email && <div style={{ fontSize:11, color:'#64748b' }}>{u.email}</div>}
                      </div>
                    </div>
                  </td>
                  <td style={{ ...s.td, fontFamily:'monospace' }}>
                    <span style={s.usernameBadge}>{u.username}</span>
                  </td>
                  {activeTab === 'DOCTOR' && (
                    <td style={s.td}>{u.specialization || <span style={{color:'#94a3b8'}}>—</span>}</td>
                  )}
                  {activeTab !== 'ADMIN' && (
                    <td style={s.td}>{u.department?.name || <span style={{color:'#94a3b8'}}>—</span>}</td>
                  )}
                  {activeTab === 'DOCTOR' && (
                    <td style={s.td}>
                      {u.consultationFee != null
                        ? <span style={{color:'#10b981', fontWeight:600}}>₹{u.consultationFee}</span>
                        : <span style={{color:'#94a3b8'}}>—</span>}
                    </td>
                  )}
                  {activeTab !== 'DOCTOR' && (
                    <td style={s.td}>{u.email || <span style={{color:'#94a3b8'}}>—</span>}</td>
                  )}
                  <td style={s.td}>{u.phone || <span style={{color:'#94a3b8'}}>—</span>}</td>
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
      <p style={{ color:'#94a3b8', fontSize:12, marginTop:12 }}>
        To add, edit or change permissions — use{' '}
        <a href="/users" style={{ color:'#1e3a5f' }}>User Management</a>.
        Staff automatically appear here based on their assigned role.
      </p>
    </div>
  );
}

const s = {
  search:  { width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8,
             padding:'10px 16px', color:'#0f172a', fontSize:14, marginBottom:16, boxSizing:'border-box', outline:'none' },
  card:    { background:'#ffffff', borderRadius:12, border:'1px solid #e2e8f0', overflow:'hidden', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  table:   { width:'100%', borderCollapse:'collapse' },
  th:      { background:'#f8fafc', color:'#374151', padding:'12px 16px', textAlign:'left',
             fontSize:11, fontWeight:600, letterSpacing:.5, textTransform:'uppercase', borderBottom:'1px solid #e2e8f0' },
  tr:      { borderBottom:'1px solid #e2e8f0' },
  td:      { padding:'12px 16px', color:'#1e293b', fontSize:13, verticalAlign:'middle' },
  empty:   { padding:'48px', textAlign:'center', color:'#94a3b8', fontSize:14 },
  avatar:  { width:36, height:36, borderRadius:18, display:'flex', alignItems:'center',
             justifyContent:'center', fontSize:13, fontWeight:700, flexShrink:0 },
  usernameBadge: { background:'rgba(29,78,216,0.1)', color:'#1e3a5f', padding:'2px 8px', borderRadius:4, fontSize:12, fontWeight:600 },
  badge:   { padding:'3px 10px', borderRadius:20, fontSize:11, fontWeight:600 },
  green:   { background:'rgba(16,185,129,.12)', color:'#059669' },
  red:     { background:'rgba(239,68,68,.12)',  color:'#dc2626'  },
};
