import { useState, useEffect } from 'react';
import api from '../../../utils/api';
import { phoneError, normalizePhone } from '../../../utils/validation';

const onlyDigits = (v) => v.replace(/\D/g, '').slice(0, 10);

const empty = {
  doctorId:'', firstName:'', lastName:'', gender:'MALE', dob:'',
  qualification:'', specialization:'', departmentId:'',
  licenseNumber:'', mobile:'', email:'',
  consultationFee:'', joiningDate:'', status:'ACTIVE'
};

export default function Doctors() {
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
    try { const r = await api.get('/doctors'); setRows(r.data); }
    catch { setRows([]); } finally { setLoading(false); }
  };

  const loadDepts = async () => {
    try { const r = await api.get('/departments/active'); setDepts(r.data); } catch {}
  };

  const openAdd = () => { setForm(empty); setEditId(null); setError(''); setModal(true); };
  const openEdit = (d) => {
    setForm({
      doctorId: d.doctorId, firstName: d.firstName, lastName: d.lastName,
      gender: d.gender, dob: d.dob || '', qualification: d.qualification || '',
      specialization: d.specialization || '', departmentId: d.department?.id || '',
      licenseNumber: d.licenseNumber || '', mobile: d.mobile || '',
      email: d.email || '', consultationFee: d.consultationFee || '',
      joiningDate: d.joiningDate || '', status: d.status
    });
    setEditId(d.id); setError(''); setModal(true);
  };
  const close = () => { setModal(false); setError(''); };

  const save = async () => {
    if (!form.firstName.trim() || !form.lastName.trim() || !form.specialization.trim()) {
      setError('First Name, Last Name and Specialization are required'); return;
    }
    if (form.mobile && phoneError(form.mobile, false)) {
      setError('Enter a valid 10-digit mobile number'); return;
    }
    setSaving(true); setError('');
    try {
      const payload = { ...form, department: form.departmentId ? { id: form.departmentId } : null };
      if (editId) await api.put(`/doctors/${editId}`, payload);
      else        await api.post('/doctors', payload);
      await load(); close();
    } catch (e) { setError(e.response?.data?.message || 'Save failed'); }
    finally { setSaving(false); }
  };

  const f = (k, v) => setForm(p => ({...p, [k]: v}));

  const filtered = rows.filter(d =>
    `${d.firstName} ${d.lastName} ${d.doctorId} ${d.specialization}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div style={s.header}>
        <div>
          <h2 style={s.title}>Doctor Master</h2>
          <p style={s.sub}>Manage doctors and their schedules · {rows.length} total</p>
        </div>
        <button style={s.btnPrimary} onClick={openAdd}>+ Add Doctor</button>
      </div>

      <input style={s.search} placeholder="Search by name, ID, specialization..."
        value={search} onChange={e => setSearch(e.target.value)} />

      <div style={s.card}>
        <table style={s.table}>
          <thead>
            <tr>{['Doctor ID','Name','Specialization','Department','Mobile','Fee','Status','Actions'].map(h =>
              <th key={h} style={s.th}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {loading ? <tr><td colSpan={8} style={s.empty}>Loading...</td></tr>
            : filtered.length === 0 ? <tr><td colSpan={8} style={s.empty}>No doctors found</td></tr>
            : filtered.map(d => (
              <tr key={d.id} style={s.tr}>
                <td style={s.td}><span style={s.code}>{d.doctorId}</span></td>
                <td style={s.td}><strong style={{color:'#f3f4f6'}}>Dr. {d.firstName} {d.lastName}</strong></td>
                <td style={s.td}>{d.specialization || '—'}</td>
                <td style={s.td}>{d.department?.name || '—'}</td>
                <td style={s.td}>{d.mobile || '—'}</td>
                <td style={s.td}>{d.consultationFee ? `₹${d.consultationFee}` : '—'}</td>
                <td style={s.td}><span style={{...s.badge,...(d.status==='ACTIVE'?s.green:s.red)}}>{d.status}</span></td>
                <td style={s.td}><button style={s.act} onClick={() => openEdit(d)}>Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <div style={s.overlay} onClick={e => e.target===e.currentTarget && close()}>
          <div style={{...s.modal, width:640}}>
            <div style={s.mHead}>
              <h3 style={s.mTitle}>{editId ? 'Edit Doctor' : 'Add Doctor'}</h3>
              <button style={s.xBtn} onClick={close}>✕</button>
            </div>
            <div style={{...s.mBody, maxHeight:'70vh', overflowY:'auto'}}>
              <Sec title="Basic Information">
                <div style={s.grid3}>
                  <F label="Doctor ID *" value={form.doctorId} onChange={v=>f('doctorId',v)} placeholder="e.g. DR001" disabled={!!editId} />
                  <F label="First Name *" value={form.firstName} onChange={v=>f('firstName',v)} placeholder="First name" />
                  <F label="Last Name *" value={form.lastName} onChange={v=>f('lastName',v)} placeholder="Last name" />
                </div>
                <div style={s.grid3}>
                  <F label="Gender" type="select" value={form.gender} onChange={v=>f('gender',v)} options={['MALE','FEMALE','OTHER']} />
                  <F label="Date of Birth" type="date" value={form.dob} onChange={v=>f('dob',v)} />
                  <F label="Joining Date" type="date" value={form.joiningDate} onChange={v=>f('joiningDate',v)} />
                </div>
              </Sec>
              <Sec title="Qualification & Specialization">
                <div style={s.grid2}>
                  <F label="Qualification" value={form.qualification} onChange={v=>f('qualification',v)} placeholder="e.g. MBBS, MD" />
                  <F label="Specialization *" value={form.specialization} onChange={v=>f('specialization',v)} placeholder="e.g. Cardiology" />
                </div>
                <div style={s.grid2}>
                  <F label="Department" type="select" value={form.departmentId} onChange={v=>f('departmentId',v)}
                    options={[{value:'',label:'— Select Department —'}, ...depts.map(d=>({value:d.id, label:d.name}))]} optObj />
                  <F label="License Number" value={form.licenseNumber} onChange={v=>f('licenseNumber',v)} placeholder="Medical license no." />
                </div>
              </Sec>
              <Sec title="Contact & Fees">
                <div style={s.grid2}>
                  <F label="Mobile Number" value={form.mobile}
                    onChange={v=>f('mobile', onlyDigits(v))}
                    onBlur={v=>f('mobile', normalizePhone(v))}
                    placeholder="10-digit mobile number"
                    invalid={!!(form.mobile && phoneError(form.mobile, false))} />
                  <F label="Email" value={form.email} onChange={v=>f('email',v)} placeholder="doctor@hospital.com" />
                </div>
                <div style={s.grid2}>
                  <F label="Consultation Fee (₹)" value={form.consultationFee} onChange={v=>f('consultationFee',v)} placeholder="500" />
                  <F label="Status" type="select" value={form.status} onChange={v=>f('status',v)} options={['ACTIVE','INACTIVE']} />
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
  return (
    <div style={{marginBottom:20}}>
      <p style={{color:'#3b82f6',fontSize:11,fontWeight:700,textTransform:'uppercase',letterSpacing:1,margin:'0 0 12px',paddingBottom:6,borderBottom:'1px solid #2d3148'}}>{title}</p>
      {children}
    </div>
  );
}

function F({ label, value, onChange, onBlur, placeholder, disabled, type, options, optObj, invalid }) {
  return (
    <div style={{marginBottom:14}}>
      <label style={s.lbl}>{label}</label>
      {type==='select'
        ? <select style={s.inp} value={value} onChange={e=>onChange(e.target.value)}>
            {optObj
              ? options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)
              : options.map(o=><option key={o} value={o}>{o}</option>)}
          </select>
        : <input style={{...s.inp,...(disabled?{opacity:.5,cursor:'not-allowed'}:{}),...(invalid?{borderColor:'#ef4444'}:{})}}
            type={type||'text'} value={value} maxLength={label.toLowerCase().includes('mobile')?10:undefined}
            inputMode={label.toLowerCase().includes('mobile')?'numeric':undefined}
            onChange={e=>onChange(e.target.value)}
            onBlur={onBlur ? e=>onBlur(e.target.value) : undefined}
            placeholder={placeholder} disabled={disabled} />
      }
      {invalid && <span style={{color:'#ef4444',fontSize:11,marginTop:3,display:'block'}}>Enter valid 10-digit number</span>}
    </div>
  );
}

const s = {
  header:{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:20},
  title:{color:'#f9fafb',fontSize:22,fontWeight:700,margin:'0 0 4px'},
  sub:{color:'#6b7280',fontSize:13,margin:0},
  btnPrimary:{background:'#3b82f6',color:'#fff',border:'none',borderRadius:8,padding:'10px 20px',fontSize:14,fontWeight:600,cursor:'pointer'},
  btnSec:{background:'transparent',color:'#9ca3af',border:'1px solid #374151',borderRadius:8,padding:'10px 20px',fontSize:14,cursor:'pointer'},
  search:{width:'100%',background:'#1a1d27',border:'1px solid #2d3148',borderRadius:8,padding:'10px 16px',color:'#fff',fontSize:14,marginBottom:16,boxSizing:'border-box',outline:'none'},
  card:{background:'#1a1d27',borderRadius:12,border:'1px solid #2d3148',overflow:'hidden'},
  table:{width:'100%',borderCollapse:'collapse'},
  th:{background:'#252836',color:'#6b7280',padding:'12px 16px',textAlign:'left',fontSize:11,fontWeight:600,letterSpacing:.5,textTransform:'uppercase',borderBottom:'1px solid #2d3148'},
  tr:{borderBottom:'1px solid #1f2230'},
  td:{padding:'12px 16px',color:'#d1d5db',fontSize:13},
  empty:{padding:'40px',textAlign:'center',color:'#4b5563',fontSize:14},
  code:{background:'#1e3a5f',color:'#60a5fa',padding:'2px 8px',borderRadius:4,fontSize:12,fontWeight:600},
  badge:{padding:'3px 10px',borderRadius:20,fontSize:11,fontWeight:600},
  green:{background:'rgba(16,185,129,.15)',color:'#10b981'},
  red:{background:'rgba(239,68,68,.15)',color:'#ef4444'},
  act:{background:'transparent',border:'1px solid #374151',color:'#9ca3af',borderRadius:6,padding:'5px 12px',fontSize:12,cursor:'pointer',marginRight:6},
  overlay:{position:'fixed',inset:0,background:'rgba(0,0,0,.7)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1000},
  modal:{background:'#1a1d27',borderRadius:16,maxWidth:'95vw',border:'1px solid #2d3148'},
  mHead:{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'20px 24px',borderBottom:'1px solid #2d3148'},
  mTitle:{color:'#f9fafb',fontSize:16,fontWeight:700,margin:0},
  xBtn:{background:'transparent',border:'none',color:'#6b7280',fontSize:18,cursor:'pointer'},
  mBody:{padding:'24px'},
  mFoot:{display:'flex',justifyContent:'flex-end',gap:12,padding:'16px 24px',borderTop:'1px solid #2d3148'},
  grid2:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16},
  grid3:{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:16},
  lbl:{display:'block',color:'#9ca3af',fontSize:11,fontWeight:600,marginBottom:5,textTransform:'uppercase',letterSpacing:.5},
  inp:{width:'100%',background:'#252836',border:'1px solid #374151',borderRadius:8,padding:'10px 14px',color:'#f3f4f6',fontSize:14,outline:'none',boxSizing:'border-box'},
  err:{color:'#ef4444',fontSize:13,margin:'8px 0 0'},
};
