import { useState, useEffect } from 'react';
import api from '../../utils/api';

const roles = ['ADMIN','RECEPTIONIST','DOCTOR','NURSE','LAB_TECHNICIAN','RADIOLOGIST','PHARMACIST','CASHIER','INSURANCE_COORDINATOR'];
const empty = { username:'', password:'', confirmPassword:'', firstName:'', lastName:'', role:'RECEPTIONIST', departmentId:'', email:'', phone:'', status:'ACTIVE' };

export default function Users() {
  const [rows, setRows]       = useState([]);
  const [depts, setDepts]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal]     = useState(false);
  const [form, setForm]       = useState(empty);
  const [editId, setEditId]   = useState(null);
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState('');
  const [search, setSearch]   = useState('');

  useEffect(() => { load(); loadDepts(); }, []);

  const load = async () => {
    setLoading(true);
    try { const r = await api.get('/users'); setRows(r.data); }
    catch { setRows([]); } finally { setLoading(false); }
  };
  const loadDepts = async () => {
    try { const r = await api.get('/departments/active'); setDepts(r.data); } catch {}
  };

  const openAdd  = () => { setForm(empty); setEditId(null); setError(''); setModal(true); };
  const openEdit = (u) => {
    setForm({ username:u.username, password:'', confirmPassword:'', firstName:u.firstName,
      lastName:u.lastName, role:u.role, departmentId:u.department?.id||'',
      email:u.email||'', phone:u.phone||'', status:u.status });
    setEditId(u.id); setError(''); setModal(true);
  };
  const close = () => { setModal(false); setError(''); };

  const save = async () => {
    if (!form.firstName.trim()||!form.lastName.trim()||!form.username.trim()) { setError('Username, First and Last Name required'); return; }
    if (!editId && !form.password.trim()) { setError('Password is required'); return; }
    if (!editId && form.password !== form.confirmPassword) { setError('Passwords do not match'); return; }
    setSaving(true); setError('');
    try {
      const payload = { ...form, department: form.departmentId ? { id: form.departmentId } : null };
      delete payload.confirmPassword;
      if (editId) await api.put(`/users/${editId}`, payload);
      else        await api.post('/users', payload);
      await load(); close();
    } catch (e) { setError(e.response?.data?.message||'Save failed'); }
    finally { setSaving(false); }
  };

  const f = (k,v) => setForm(p=>({...p,[k]:v}));
  const filtered = rows.filter(u =>
    `${u.firstName} ${u.lastName} ${u.username} ${u.role}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div style={s.header}>
        <div><h2 style={s.title}>User Management</h2><p style={s.sub}>Control system access and roles · {rows.length} users</p></div>
        <button style={s.btnPrimary} onClick={openAdd}>+ Add User</button>
      </div>
      <input style={s.search} placeholder="Search by name, username, role..."
        value={search} onChange={e=>setSearch(e.target.value)} />
      <div style={s.card}>
        <table style={s.table}>
          <thead><tr>{['Username','Full Name','Role','Department','Phone','Email','Status','Actions'].map(h=><th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={8} style={s.empty}>Loading...</td></tr>
            : filtered.length===0 ? <tr><td colSpan={8} style={s.empty}>No users found</td></tr>
            : filtered.map(u=>(
              <tr key={u.id} style={s.tr}>
                <td style={s.td}><span style={s.code}>{u.username}</span></td>
                <td style={s.td}><strong style={{color:'#f3f4f6'}}>{u.firstName} {u.lastName}</strong></td>
                <td style={s.td}><span style={{...s.badge,background:'rgba(139,92,246,.15)',color:'#a78bfa'}}>{u.role?.replace(/_/g,' ')}</span></td>
                <td style={s.td}>{u.department?.name||'—'}</td>
                <td style={s.td}>{u.phone||'—'}</td>
                <td style={s.td}>{u.email||'—'}</td>
                <td style={s.td}><span style={{...s.badge,...(u.status==='ACTIVE'?s.green:s.red)}}>{u.status}</span></td>
                <td style={s.td}><button style={s.act} onClick={()=>openEdit(u)}>Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <div style={s.overlay} onClick={e=>e.target===e.currentTarget&&close()}>
          <div style={{...s.modal,width:580}}>
            <div style={s.mHead}><h3 style={s.mTitle}>{editId?'Edit User':'Add User'}</h3><button style={s.xBtn} onClick={close}>✕</button></div>
            <div style={{...s.mBody,maxHeight:'70vh',overflowY:'auto'}}>
              <Sec title="Account Information">
                <div style={s.grid2}>
                  <F label="Username *" value={form.username} onChange={v=>f('username',v)} placeholder="e.g. john.doe" disabled={!!editId} />
                  <F label="Status" type="select" value={form.status} onChange={v=>f('status',v)} options={['ACTIVE','INACTIVE']} />
                </div>
                {!editId && (
                  <div style={s.grid2}>
                    <F label="Password *" type="password" value={form.password} onChange={v=>f('password',v)} placeholder="Min 8 characters" />
                    <F label="Confirm Password *" type="password" value={form.confirmPassword} onChange={v=>f('confirmPassword',v)} placeholder="Re-enter password" />
                  </div>
                )}
              </Sec>
              <Sec title="Personal Information">
                <div style={s.grid2}>
                  <F label="First Name *" value={form.firstName} onChange={v=>f('firstName',v)} placeholder="First name" />
                  <F label="Last Name *" value={form.lastName} onChange={v=>f('lastName',v)} placeholder="Last name" />
                </div>
                <div style={s.grid2}>
                  <F label="Phone" value={form.phone} onChange={v=>f('phone',v)} placeholder="+91 XXXXX XXXXX" />
                  <F label="Email" value={form.email} onChange={v=>f('email',v)} placeholder="user@hospital.com" />
                </div>
              </Sec>
              <Sec title="Role & Access">
                <div style={s.grid2}>
                  <F label="Role *" type="select" value={form.role} onChange={v=>f('role',v)} options={roles} />
                  <F label="Department" type="select" value={form.departmentId} onChange={v=>f('departmentId',v)}
                    options={[{value:'',label:'— Select Department —'},...depts.map(d=>({value:d.id,label:d.name}))]} optObj />
                </div>
              </Sec>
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

function Sec({ title, children }) {
  return <div style={{marginBottom:20}}><p style={{color:'#3b82f6',fontSize:11,fontWeight:700,textTransform:'uppercase',letterSpacing:1,margin:'0 0 12px',paddingBottom:6,borderBottom:'1px solid #2d3148'}}>{title}</p>{children}</div>;
}
function F({ label, value, onChange, placeholder, disabled, type, options, optObj }) {
  return (
    <div style={{marginBottom:14}}>
      <label style={s.lbl}>{label}</label>
      {type==='select'
        ? <select style={s.inp} value={value} onChange={e=>onChange(e.target.value)}>
            {optObj ? options.map(o=><option key={o.value} value={o.value}>{o.label}</option>) : options.map(o=><option key={o} value={o}>{o.replace(/_/g,' ')}</option>)}
          </select>
        : <input style={{...s.inp,...(disabled?{opacity:.5,cursor:'not-allowed'}:{})}}
            type={type||'text'} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} disabled={disabled} />
      }
    </div>
  );
}

const s = {
  header:{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:20},
  title:{color:'#f9fafb',fontSize:22,fontWeight:700,margin:'0 0 4px'},sub:{color:'#6b7280',fontSize:13,margin:0},
  btnPrimary:{background:'#3b82f6',color:'#fff',border:'none',borderRadius:8,padding:'10px 20px',fontSize:14,fontWeight:600,cursor:'pointer'},
  btnSec:{background:'transparent',color:'#9ca3af',border:'1px solid #374151',borderRadius:8,padding:'10px 20px',fontSize:14,cursor:'pointer'},
  search:{width:'100%',background:'#1a1d27',border:'1px solid #2d3148',borderRadius:8,padding:'10px 16px',color:'#fff',fontSize:14,marginBottom:16,boxSizing:'border-box',outline:'none'},
  card:{background:'#1a1d27',borderRadius:12,border:'1px solid #2d3148',overflow:'hidden'},
  table:{width:'100%',borderCollapse:'collapse'},
  th:{background:'#252836',color:'#6b7280',padding:'12px 16px',textAlign:'left',fontSize:11,fontWeight:600,letterSpacing:.5,textTransform:'uppercase',borderBottom:'1px solid #2d3148'},
  tr:{borderBottom:'1px solid #1f2230'},td:{padding:'12px 16px',color:'#d1d5db',fontSize:13},
  empty:{padding:'40px',textAlign:'center',color:'#4b5563',fontSize:14},
  code:{background:'#1e3a5f',color:'#60a5fa',padding:'2px 8px',borderRadius:4,fontSize:12,fontWeight:600},
  badge:{padding:'3px 10px',borderRadius:20,fontSize:11,fontWeight:600},
  green:{background:'rgba(16,185,129,.15)',color:'#10b981'},red:{background:'rgba(239,68,68,.15)',color:'#ef4444'},
  act:{background:'transparent',border:'1px solid #374151',color:'#9ca3af',borderRadius:6,padding:'5px 12px',fontSize:12,cursor:'pointer',marginRight:6},
  overlay:{position:'fixed',inset:0,background:'rgba(0,0,0,.7)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1000},
  modal:{background:'#1a1d27',borderRadius:16,maxWidth:'95vw',border:'1px solid #2d3148'},
  mHead:{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'20px 24px',borderBottom:'1px solid #2d3148'},
  mTitle:{color:'#f9fafb',fontSize:16,fontWeight:700,margin:0},xBtn:{background:'transparent',border:'none',color:'#6b7280',fontSize:18,cursor:'pointer'},
  mBody:{padding:'24px'},mFoot:{display:'flex',justifyContent:'flex-end',gap:12,padding:'16px 24px',borderTop:'1px solid #2d3148'},
  grid2:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16},
  lbl:{display:'block',color:'#9ca3af',fontSize:11,fontWeight:600,marginBottom:5,textTransform:'uppercase',letterSpacing:.5},
  inp:{width:'100%',background:'#252836',border:'1px solid #374151',borderRadius:8,padding:'10px 14px',color:'#f3f4f6',fontSize:14,outline:'none',boxSizing:'border-box'},
  err:{color:'#ef4444',fontSize:13,margin:'8px 0 0'},
};
