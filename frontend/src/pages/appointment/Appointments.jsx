import { useState, useEffect } from 'react';
import api from '../../utils/api';

const emptyForm = {
  patientMrn:'', doctorId:'', departmentId:'',
  appointmentDate:'', appointmentTime:'', visitType:'OPD',
  reasonForVisit:'', priority:'NORMAL', remarks:''
};
const visitTypes  = ['OPD','REVIEW','EMERGENCY','PROCEDURE'];
const priorities  = ['NORMAL','URGENT','EMERGENCY'];
const statusColors = { BOOKED:'#3b82f6', CHECKED_IN:'#10b981', IN_PROGRESS:'#f59e0b', COMPLETED:'#6b7280', CANCELLED:'#ef4444', NO_SHOW:'#ef4444' };

export default function Appointments() {
  const [rows, setRows]       = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [depts, setDepts]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal]     = useState(false);
  const [form, setForm]       = useState(emptyForm);
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState('');
  const [dateFilter, setDateFilter] = useState(new Date().toISOString().split('T')[0]);
  const [patientName, setPatientName] = useState('');

  useEffect(() => { load(); loadRefs(); }, [dateFilter]);

  const load = async () => {
    setLoading(true);
    try { const r = await api.get(`/appointments?date=${dateFilter}`); setRows(r.data); }
    catch { setRows([]); } finally { setLoading(false); }
  };
  const loadRefs = async () => {
    try {
      const [d, dep] = await Promise.all([api.get('/doctors'), api.get('/departments/active')]);
      setDoctors(d.data); setDepts(dep.data);
    } catch {}
  };

  const openAdd = () => { setForm({...emptyForm, appointmentDate: dateFilter}); setPatientName(''); setError(''); setModal(true); };
  const close   = () => { setModal(false); setError(''); };

  const lookupPatient = async () => {
    if (!form.patientMrn.trim()) return;
    try {
      const r = await api.get(`/patients/search?q=${form.patientMrn}`);
      if (r.data.length > 0) setPatientName(`${r.data[0].firstName} ${r.data[0].lastName}`);
      else setPatientName('❌ Not found');
    } catch { setPatientName('❌ Error'); }
  };

  const save = async () => {
    if (!form.patientMrn.trim()||!form.doctorId||!form.appointmentDate||!form.appointmentTime) {
      setError('Patient MRN, Doctor, Date and Time are required'); return;
    }
    setSaving(true); setError('');
    try {
      const payload = { ...form, doctor:{ id: form.doctorId }, department: form.departmentId?{id:form.departmentId}:null };
      await api.post('/appointments', payload);
      await load(); close();
    } catch (e) { setError(e.response?.data?.message||'Save failed'); }
    finally { setSaving(false); }
  };

  const updateStatus = async (id, status) => {
    await api.patch(`/appointments/${id}/status?status=${status}`);
    load();
  };

  const f = (k,v) => setForm(p=>({...p,[k]:v}));

  return (
    <div>
      <div style={s.header}>
        <div><h2 style={s.title}>Appointment Management</h2><p style={s.sub}>Book and manage patient appointments · {rows.length} today</p></div>
        <button style={s.btnPrimary} onClick={openAdd}>+ Book Appointment</button>
      </div>

      {/* Date filter + stats */}
      <div style={{display:'flex',gap:12,alignItems:'center',marginBottom:16,flexWrap:'wrap'}}>
        <div style={{display:'flex',alignItems:'center',gap:8}}>
          <label style={{color:'#9ca3af',fontSize:13}}>Date:</label>
          <input type="date" style={{...s.inp,width:160,marginBottom:0}} value={dateFilter}
            onChange={e=>setDateFilter(e.target.value)} />
        </div>
        {['BOOKED','CHECKED_IN','IN_PROGRESS','COMPLETED','CANCELLED'].map(st=>(
          <span key={st} style={{fontSize:12,color:statusColors[st],background:`${statusColors[st]}22`,padding:'4px 10px',borderRadius:20}}>
            {st.replace(/_/g,' ')}: {rows.filter(r=>r.status===st).length}
          </span>
        ))}
      </div>

      <div style={s.card}>
        <table style={s.table}>
          <thead><tr>{['Appt. No','Patient','Doctor','Time','Visit Type','Priority','Status','Actions'].map(h=><th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={8} style={s.empty}>Loading...</td></tr>
            : rows.length===0 ? <tr><td colSpan={8} style={s.empty}>No appointments for this date</td></tr>
            : rows.map(a=>(
              <tr key={a.id} style={s.tr}>
                <td style={s.td}><span style={s.code}>{a.appointmentNumber}</span></td>
                <td style={s.td}><strong style={{color:'#f3f4f6'}}>{a.patient?.firstName} {a.patient?.lastName}</strong><br/><span style={{color:'#6b7280',fontSize:11}}>{a.patient?.mrn}</span></td>
                <td style={s.td}>Dr. {a.doctor?.firstName} {a.doctor?.lastName}</td>
                <td style={s.td}>{a.appointmentTime}</td>
                <td style={s.td}>{a.visitType}</td>
                <td style={s.td}><span style={{fontSize:11,padding:'2px 8px',borderRadius:12,background:a.priority==='URGENT'?'rgba(239,68,68,.15)':a.priority==='EMERGENCY'?'rgba(239,68,68,.3)':'rgba(107,114,128,.15)',color:a.priority==='NORMAL'?'#9ca3af':'#ef4444'}}>{a.priority}</span></td>
                <td style={s.td}><span style={{fontSize:11,padding:'3px 10px',borderRadius:12,background:`${statusColors[a.status]}22`,color:statusColors[a.status]}}>{a.status?.replace(/_/g,' ')}</span></td>
                <td style={s.td}>
                  {a.status==='BOOKED' && <button style={s.act} onClick={()=>updateStatus(a.id,'CHECKED_IN')}>Check In</button>}
                  {a.status==='CHECKED_IN' && <button style={{...s.act,color:'#f59e0b'}} onClick={()=>updateStatus(a.id,'IN_PROGRESS')}>Start</button>}
                  {a.status==='IN_PROGRESS' && <button style={{...s.act,color:'#10b981'}} onClick={()=>updateStatus(a.id,'COMPLETED')}>Complete</button>}
                  {['BOOKED','CHECKED_IN'].includes(a.status) && <button style={{...s.act,color:'#ef4444'}} onClick={()=>updateStatus(a.id,'CANCELLED')}>Cancel</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <div style={s.overlay} onClick={e=>e.target===e.currentTarget&&close()}>
          <div style={{...s.modal,width:580}}>
            <div style={s.mHead}><h3 style={s.mTitle}>Book Appointment</h3><button style={s.xBtn} onClick={close}>✕</button></div>
            <div style={{...s.mBody,maxHeight:'70vh',overflowY:'auto'}}>
              <Sec title="Patient">
                <div style={{display:'flex',gap:8,alignItems:'flex-end'}}>
                  <div style={{flex:1}}><F label="Patient MRN *" value={form.patientMrn} onChange={v=>f('patientMrn',v.toUpperCase())} placeholder="e.g. MRN20250001" /></div>
                  <button style={{...s.btnPrimary,marginBottom:14,whiteSpace:'nowrap'}} onClick={lookupPatient}>Verify</button>
                </div>
                {patientName && <p style={{color: patientName.startsWith('❌')?'#ef4444':'#10b981',fontSize:13,margin:'-8px 0 12px'}}>{patientName.startsWith('❌')?patientName:`✓ ${patientName}`}</p>}
              </Sec>
              <Sec title="Doctor & Department">
                <div style={s.grid2}>
                  <F label="Doctor *" type="select" value={form.doctorId} onChange={v=>f('doctorId',v)}
                    options={[{value:'',label:'— Select Doctor —'},...doctors.map(d=>({value:d.id,label:`Dr. ${d.firstName} ${d.lastName} (${d.specialization||''})`}))]} optObj />
                  <F label="Department" type="select" value={form.departmentId} onChange={v=>f('departmentId',v)}
                    options={[{value:'',label:'— Select Department —'},...depts.map(d=>({value:d.id,label:d.name}))]} optObj />
                </div>
              </Sec>
              <Sec title="Appointment Details">
                <div style={s.grid2}>
                  <F label="Appointment Date *" type="date" value={form.appointmentDate} onChange={v=>f('appointmentDate',v)} />
                  <F label="Appointment Time *" type="time" value={form.appointmentTime} onChange={v=>f('appointmentTime',v)} />
                </div>
                <div style={s.grid2}>
                  <F label="Visit Type" type="select" value={form.visitType} onChange={v=>f('visitType',v)} options={visitTypes} />
                  <F label="Priority" type="select" value={form.priority} onChange={v=>f('priority',v)} options={priorities} />
                </div>
                <F label="Reason for Visit" value={form.reasonForVisit} onChange={v=>f('reasonForVisit',v)} placeholder="Chief complaint / reason" />
                <F label="Remarks" value={form.remarks} onChange={v=>f('remarks',v)} placeholder="Optional notes" />
              </Sec>
              {error && <p style={s.err}>{error}</p>}
            </div>
            <div style={s.mFoot}>
              <button style={s.btnSec} onClick={close}>Cancel</button>
              <button style={s.btnPrimary} onClick={save} disabled={saving}>{saving?'Booking...':'Book Appointment'}</button>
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
            {optObj ? options.map(o=><option key={o.value} value={o.value}>{o.label}</option>) : options.map(o=><option key={o} value={o}>{o}</option>)}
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
  card:{background:'#1a1d27',borderRadius:12,border:'1px solid #2d3148',overflow:'hidden'},
  table:{width:'100%',borderCollapse:'collapse'},
  th:{background:'#252836',color:'#6b7280',padding:'12px 16px',textAlign:'left',fontSize:11,fontWeight:600,letterSpacing:.5,textTransform:'uppercase',borderBottom:'1px solid #2d3148'},
  tr:{borderBottom:'1px solid #1f2230'},td:{padding:'12px 16px',color:'#d1d5db',fontSize:13},
  empty:{padding:'40px',textAlign:'center',color:'#4b5563',fontSize:14},
  code:{background:'#1e3a5f',color:'#60a5fa',padding:'2px 8px',borderRadius:4,fontSize:12,fontWeight:600},
  act:{background:'transparent',border:'1px solid #374151',color:'#9ca3af',borderRadius:6,padding:'5px 12px',fontSize:12,cursor:'pointer',marginRight:6},
  overlay:{position:'fixed',inset:0,background:'rgba(0,0,0,.7)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1000},
  modal:{background:'#1a1d27',borderRadius:16,maxWidth:'95vw',border:'1px solid #2d3148'},
  mHead:{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'20px 24px',borderBottom:'1px solid #2d3148'},
  mTitle:{color:'#f9fafb',fontSize:16,fontWeight:700,margin:0},xBtn:{background:'transparent',border:'none',color:'#6b7280',fontSize:18,cursor:'pointer'},
  mBody:{padding:'24px'},mFoot:{display:'flex',justifyContent:'flex-end',gap:12,padding:'16px 24px',borderTop:'1px solid #2d3148'},
  grid2:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16},
  lbl:{display:'block',color:'#9ca3af',fontSize:11,fontWeight:600,marginBottom:5,textTransform:'uppercase',letterSpacing:.5},
  inp:{width:'100%',background:'#252836',border:'1px solid #374151',borderRadius:8,padding:'10px 14px',color:'#f3f4f6',fontSize:14,outline:'none',boxSizing:'border-box',marginBottom:14},
  err:{color:'#ef4444',fontSize:13,margin:'8px 0 0'},
};
