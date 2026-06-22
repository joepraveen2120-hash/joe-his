import { useState, useEffect } from 'react';
import api from '../../../utils/api';

const empty = { code: '', name: '', description: '', status: 'ACTIVE' };

export default function Departments() {
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal]     = useState(false);
  const [form, setForm]       = useState(empty);
  const [editId, setEditId]   = useState(null);
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState('');
  const [search, setSearch]   = useState('');

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try { const r = await api.get('/departments'); setRows(r.data); }
    catch { setRows([]); }
    finally { setLoading(false); }
  };

  const openAdd  = () => { setForm(empty); setEditId(null); setError(''); setModal(true); };
  const openEdit = (d) => { setForm({ code: d.code, name: d.name, description: d.description||'', status: d.status }); setEditId(d.id); setError(''); setModal(true); };
  const close    = () => { setModal(false); setError(''); };

  const save = async () => {
    if (!form.code.trim() || !form.name.trim()) { setError('Code and Name are required'); return; }
    setSaving(true); setError('');
    try {
      if (editId) await api.put(`/departments/${editId}`, form);
      else        await api.post('/departments', form);
      await load(); close();
    } catch (e) { setError(e.response?.data?.message || 'Save failed'); }
    finally { setSaving(false); }
  };

  const toggleStatus = async (d) => {
    await api.put(`/departments/${d.id}`, { ...d, status: d.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' });
    load();
  };

  const filtered = rows.filter(d =>
    d.name.toLowerCase().includes(search.toLowerCase()) ||
    d.code.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div style={s.header}>
        <div>
          <h2 style={s.title}>Department Master</h2>
          <p style={s.sub}>Manage hospital departments · {rows.length} total</p>
        </div>
        <button style={s.btnPrimary} onClick={openAdd}>+ Add Department</button>
      </div>

      <input style={s.search} placeholder="Search by code or name..."
        value={search} onChange={e => setSearch(e.target.value)} />

      <div style={s.card}>
        <table style={s.table}>
          <thead>
            <tr>{['Code','Department Name','Description','Status','Actions'].map(h =>
              <th key={h} style={s.th}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {loading ? <tr><td colSpan={5} style={s.empty}>Loading...</td></tr>
            : filtered.length === 0 ? <tr><td colSpan={5} style={s.empty}>No departments found</td></tr>
            : filtered.map(d => (
              <tr key={d.id} style={s.tr}>
                <td style={s.td}><span style={s.code}>{d.code}</span></td>
                <td style={s.td}><strong style={{color:'#0f172a'}}>{d.name}</strong></td>
                <td style={s.td}>{d.description || '—'}</td>
                <td style={s.td}><span style={{...s.badge,...(d.status==='ACTIVE'?s.green:s.red)}}>{d.status}</span></td>
                <td style={s.td}>
                  <button style={s.act} onClick={() => openEdit(d)}>Edit</button>
                  <button style={{...s.act,color:d.status==='ACTIVE'?'#f87171':'#34d399'}} onClick={() => toggleStatus(d)}>
                    {d.status==='ACTIVE'?'Deactivate':'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <div style={s.overlay} onClick={e => e.target===e.currentTarget && close()}>
          <div style={s.modal}>
            <div style={s.mHead}>
              <h3 style={s.mTitle}>{editId ? 'Edit Department' : 'Add Department'}</h3>
              <button style={s.xBtn} onClick={close}>✕</button>
            </div>
            <div style={s.mBody}>
              <div style={s.grid2}>
                <F label="Department Code *" value={form.code} disabled={!!editId}
                  onChange={v => setForm({...form,code:v.toUpperCase()})} placeholder="e.g. CARD" />
                <F label="Status" type="select" value={form.status}
                  onChange={v => setForm({...form,status:v})} options={['ACTIVE','INACTIVE']} />
              </div>
              <F label="Department Name *" value={form.name}
                onChange={v => setForm({...form,name:v})} placeholder="e.g. Cardiology" />
              <F label="Description" value={form.description}
                onChange={v => setForm({...form,description:v})} placeholder="Optional description" />
              {error && <p style={s.err}>{error}</p>}
            </div>
            <div style={s.mFoot}>
              <button style={s.btnSec} onClick={close}>Cancel</button>
              <button style={s.btnPrimary} onClick={save} disabled={saving}>{saving?'Saving...':editId?'Update':'Save'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function F({ label, value, onChange, placeholder, disabled, type, options }) {
  return (
    <div style={{marginBottom:16}}>
      <label style={s.lbl}>{label}</label>
      {type==='select'
        ? <select style={s.inp} value={value} onChange={e=>onChange(e.target.value)}>
            {options.map(o=><option key={o} value={o}>{o}</option>)}
          </select>
        : <input style={{...s.inp,...(disabled?{opacity:.5,cursor:'not-allowed'}:{})}}
            value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} disabled={disabled} />
      }
    </div>
  );
}

const s = {
  header:{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:20},
  title:{color:'#0f172a',fontSize:22,fontWeight:700,margin:'0 0 4px'},
  sub:{color:'#64748b',fontSize:13,margin:0},
  btnPrimary:{background:'#1d4ed8',color:'#fff',border:'none',borderRadius:8,padding:'10px 20px',fontSize:14,fontWeight:600,cursor:'pointer'},
  btnSec:{background:'#f1f5f9',color:'#374151',border:'1px solid #e2e8f0',borderRadius:8,padding:'10px 20px',fontSize:14,cursor:'pointer'},
  search:{width:'100%',background:'#f8fafc',border:'1px solid #e2e8f0',borderRadius:8,padding:'10px 16px',color:'#0f172a',fontSize:14,marginBottom:16,boxSizing:'border-box',outline:'none'},
  card:{background:'#ffffff',borderRadius:12,border:'1px solid #e2e8f0',overflow:'hidden',boxShadow:'0 1px 3px rgba(0,0,0,0.04)'},
  table:{width:'100%',borderCollapse:'collapse'},
  th:{background:'#f8fafc',color:'#374151',padding:'12px 16px',textAlign:'left',fontSize:11,fontWeight:600,letterSpacing:.5,textTransform:'uppercase',borderBottom:'1px solid #e2e8f0'},
  tr:{borderBottom:'1px solid #e2e8f0'},
  td:{padding:'13px 16px',color:'#1e293b',fontSize:13},
  empty:{padding:'40px',textAlign:'center',color:'#94a3b8',fontSize:14},
  code:{background:'rgba(29,78,216,0.1)',color:'#1d4ed8',padding:'2px 8px',borderRadius:4,fontSize:12,fontWeight:600},
  badge:{padding:'3px 10px',borderRadius:20,fontSize:11,fontWeight:600},
  green:{background:'rgba(16,185,129,.12)',color:'#059669'},
  red:{background:'rgba(239,68,68,.12)',color:'#dc2626'},
  act:{background:'transparent',border:'1px solid #e2e8f0',color:'#374151',borderRadius:6,padding:'5px 12px',fontSize:12,cursor:'pointer',marginRight:6},
  overlay:{position:'fixed',inset:0,background:'rgba(0,0,0,0.4)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1000},
  modal:{background:'#ffffff',borderRadius:16,width:480,maxWidth:'95vw',border:'1px solid #e2e8f0',boxShadow:'0 4px 24px rgba(0,0,0,0.12)'},
  mHead:{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'20px 24px',borderBottom:'1px solid #e2e8f0'},
  mTitle:{color:'#0f172a',fontSize:16,fontWeight:700,margin:0},
  xBtn:{background:'transparent',border:'none',color:'#64748b',fontSize:18,cursor:'pointer'},
  mBody:{padding:'24px'},
  mFoot:{display:'flex',justifyContent:'flex-end',gap:12,padding:'16px 24px',borderTop:'1px solid #e2e8f0'},
  grid2:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16},
  lbl:{display:'block',color:'#64748b',fontSize:11,fontWeight:600,marginBottom:6,textTransform:'uppercase',letterSpacing:.5},
  inp:{width:'100%',background:'#f8fafc',border:'1px solid #e2e8f0',borderRadius:8,padding:'10px 14px',color:'#0f172a',fontSize:14,outline:'none',boxSizing:'border-box'},
  err:{color:'#dc2626',fontSize:13,margin:'8px 0 0'},
};
