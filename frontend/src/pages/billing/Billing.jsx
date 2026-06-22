import { useState } from 'react';

export default function Page() {
  const [search, setSearch] = useState('');

  return (
    <div style={{ padding:24 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:16, marginBottom:20 }}>
        <div style={{ flexShrink: 0 }}>
          <h2 style={{ color:'#0f172a', fontSize:22, fontWeight:700, margin:'0 0 4px' }}>Billing</h2>
          <p style={{ color:'#64748b', fontSize:14, margin:0 }}>Manage bills and payments</p>
        </div>
        <div style={{ position:'relative', flex:'1 1 0', maxWidth:340, minWidth:180 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round"
            style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', pointerEvents:'none' }}>
            <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
          </svg>
          <input
            placeholder="Search bills, patients…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0',
                     borderRadius:8, padding:'8px 12px 8px 32px',
                     color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' }}
          />
        </div>
      </div>
      <p style={{ color:'#64748b', fontSize:14 }}>This module is under development.</p>
    </div>
  );
}
