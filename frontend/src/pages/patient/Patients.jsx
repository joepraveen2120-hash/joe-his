import { useState, useEffect } from 'react';
import api from '../../utils/api';

const emptyForm = {
  title:'Mr', firstName:'', middleName:'', lastName:'', gender:'MALE',
  dateOfBirth:'', bloodGroup:'', maritalStatus:'', nationality:'Indian',
  phone:'', alternatePhone:'', email:'',
  addressLine1:'', addressLine2:'', city:'', state:'', country:'India', zipCode:'',
  emergencyContactName:'', emergencyContactRelationship:'', emergencyContactPhone:'',
  insurancePayer:'', insurancePolicyNumber:'', insuranceMemberId:'', insuranceValidityDate:''
};

export default function Patients() {
  const [rows, setRows]       = useState([]);
  const [search, setSearch]   = useState('');
  const [loading, setLoading] = useState(true);
  const [modal, setModal]     = useState(false);
  const [form, setForm]       = useState(emptyForm);
  const [editId, setEditId]   = useState(null);
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState('');

  useEffect(() => { load(); }, []);

  const load = async (q='') => {
    setLoading(true);
    try {
      const r = q ? await api.get(`/patients/search?q=${encodeURIComponent(q)}`) : await api.get('/patients');
      setRows(r.data);
    } catch { setRows([]); } finally { setLoading(false); }
  };

  const openAdd  = () => { setForm(emptyForm); setEditId(null); setError(''); setModal(true); };
  const openEdit = (p) => {
    setForm({
      title:p.title||'Mr', firstName:p.firstName, middleName:p.middleName||'', lastName:p.lastName,
      gender:p.gender, dateOfBirth:p.dateOfBirth||'', bloodGroup:p.bloodGroup||'',
      maritalStatus:p.maritalStatus||'', nationality:p.nationality||'Indian',
      phone:p.phone||'', alternatePhone:p.alternatePhone||'', email:p.email||'',
      addressLine1:p.addressLine1||'', addressLine2:p.addressLine2||'',
      city:p.city||'', state:p.state||'', country:p.country||'India', zipCode:p.zipCode||'',
      emergencyContactName:p.emergencyContactName||'', emergencyContactRelationship:p.emergencyContactRelationship||'',
      emergencyContactPhone:p.emergencyContactPhone||'',
      insurancePayer:p.insurancePayer||'', insurancePolicyNumber:p.insurancePolicyNumber||'',
      insuranceMemberId:p.insuranceMemberId||'', insuranceValidityDate:p.insuranceValidityDate||''
    });
    setEditId(p.id); setError(''); setModal(true);
  };
  const close = () => { setModal(false); setError(''); };

  const save = async () => {
    if (!form.firstName.trim()||!form.lastName.trim()||!form.dateOfBirth||!form.phone.trim()) {
      setError('First Name, Last Name, Date of Birth and Phone are required'); return;
    }
    setSaving(true); setError('');
    try {
      if (editId) await api.put(`/patients/${editId}`, form);
      else        await api.post('/patients', form);
      await load(); close();
    } catch (e) { setError(e.response?.data?.message||'Save failed'); }
    finally { setSaving(false); }
  };

  const f = (k,v) => setForm(p=>({...p,[k]:v}));

  // Auto-calculate age from DOB
  const age = form.dateOfBirth
    ? Math.floor((new Date()-new Date(form.dateOfBirth))/(365.25*24*3600*1000))
    : '';

  return (
    <div>
      <div style={s.header}>
        <div><h2 style={s.title}>Patient Registration</h2><p style={s.sub}>Search or register patients · {rows.length} records</p></div>
        <button style={s.btnPrimary} onClick={openAdd}>+ New Patient</button>
      </div>
      <input style={s.search} placeholder="Search by MRN, name, phone..."
        value={search} onChange={e=>{setSearch(e.target.value);load(e.target.value);}} />

      <div style={s.card}>
        <table style={s.table}>
          <thead><tr>{['MRN','Name','Gender','DOB / Age','Phone','Blood Group','Actions'].map(h=><th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={7} style={s.empty}>Loading...</td></tr>
            : rows.length===0 ? <tr><td colSpan={7} style={s.empty}>No patients found</td></tr>
            : rows.map(p=>(
              <tr key={p.id} style={s.tr}>
                <td style={s.td}><span style={s.mrn}>{p.mrn}</span></td>
                <td style={s.td}><strong style={{color:'#f3f4f6'}}>{p.title} {p.firstName} {p.middleName} {p.lastName}</strong></td>
                <td style={s.td}>{p.gender}</td>
                <td style={s.td}>{p.dateOfBirth} {p.dateOfBirth && `(${Math.floor((new Date()-new Date(p.dateOfBirth))/(365.25*24*3600*1000))} yrs)`}</td>
                <td style={s.td}>{p.phone}</td>
                <td style={s.td}>{p.bloodGroup||'—'}</td>
                <td style={s.td}>
                  <button style={s.act} onClick={()=>openEdit(p)}>Edit</button>
                  <button style={{...s.act,color:'#60a5fa'}} onClick={()=>alert(`MRN: ${p.mrn}`)}>View</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <div style={s.overlay} onClick={e=>e.target===e.currentTarget&&close()}>
          <div style={{...s.modal,width:700}}>
            <div style={s.mHead}>
              <h3 style={s.mTitle}>{editId?'Edit Patient':'New Patient Registration'}</h3>
              <button style={s.xBtn} onClick={close}>✕</button>
            </div>
            <div style={{...s.mBody,maxHeight:'75vh',overflowY:'auto'}}>

              <Sec title="Demographics">
                <div style={{display:'grid',gridTemplateColumns:'80px 1fr 1fr 1fr',gap:12}}>
                  <F label="Title" type="select" value={form.title} onChange={v=>f('title',v)} options={['Mr','Mrs','Ms','Dr','Prof']} />
                  <F label="First Name *" value={form.firstName} onChange={v=>f('firstName',v)} placeholder="First name" />
                  <F label="Middle Name" value={form.middleName} onChange={v=>f('middleName',v)} placeholder="Middle name" />
                  <F label="Last Name *" value={form.lastName} onChange={v=>f('lastName',v)} placeholder="Last name" />
                </div>
                <div style={s.grid4}>
                  <F label="Gender" type="select" value={form.gender} onChange={v=>f('gender',v)} options={['MALE','FEMALE','OTHER']} />
                  <F label="Date of Birth *" type="date" value={form.dateOfBirth} onChange={v=>f('dateOfBirth',v)} />
                  <F label="Age (auto)" value={age ? `${age} years` : ''} onChange={()=>{}} disabled />
                  <F label="Blood Group" type="select" value={form.bloodGroup} onChange={v=>f('bloodGroup',v)}
                    options={[{value:'',label:'— Select —'},'A+','A-','B+','B-','AB+','AB-','O+','O-'].map(o=>typeof o==='string'?{value:o,label:o}:o)} optObj />
                </div>
                <div style={s.grid3}>
                  <F label="Marital Status" type="select" value={form.maritalStatus} onChange={v=>f('maritalStatus',v)}
                    options={[{value:'',label:'— Select —'},'SINGLE','MARRIED','DIVORCED','WIDOWED'].map(o=>typeof o==='string'?{value:o,label:o}:o)} optObj />
                  <F label="Nationality" value={form.nationality} onChange={v=>f('nationality',v)} placeholder="Indian" />
                </div>
              </Sec>

              <Sec title="Contact Information">
                <div style={s.grid3}>
                  <F label="Phone Number *" value={form.phone} onChange={v=>f('phone',v)} placeholder="+91 XXXXX XXXXX" />
                  <F label="Alternate Number" value={form.alternatePhone} onChange={v=>f('alternatePhone',v)} placeholder="Optional" />
                  <F label="Email" value={form.email} onChange={v=>f('email',v)} placeholder="patient@email.com" />
                </div>
              </Sec>

              <Sec title="Address">
                <F label="Address Line 1" value={form.addressLine1} onChange={v=>f('addressLine1',v)} placeholder="House No, Street" />
                <F label="Address Line 2" value={form.addressLine2} onChange={v=>f('addressLine2',v)} placeholder="Area, Landmark" />
                <div style={s.grid4}>
                  <F label="City" value={form.city} onChange={v=>f('city',v)} placeholder="City" />
                  <F label="State" value={form.state} onChange={v=>f('state',v)} placeholder="State" />
                  <F label="Country" value={form.country} onChange={v=>f('country',v)} placeholder="Country" />
                  <F label="Zip Code" value={form.zipCode} onChange={v=>f('zipCode',v)} placeholder="600001" />
                </div>
              </Sec>

              <Sec title="Emergency Contact">
                <div style={s.grid3}>
                  <F label="Contact Name" value={form.emergencyContactName} onChange={v=>f('emergencyContactName',v)} placeholder="Full name" />
                  <F label="Relationship" value={form.emergencyContactRelationship} onChange={v=>f('emergencyContactRelationship',v)} placeholder="e.g. Spouse" />
                  <F label="Phone Number" value={form.emergencyContactPhone} onChange={v=>f('emergencyContactPhone',v)} placeholder="+91 XXXXX XXXXX" />
                </div>
              </Sec>

              <Sec title="Insurance">
                <div style={s.grid2}>
                  <F label="Payer / Insurance Company" value={form.insurancePayer} onChange={v=>f('insurancePayer',v)} placeholder="e.g. Star Health" />
                  <F label="Policy Number" value={form.insurancePolicyNumber} onChange={v=>f('insurancePolicyNumber',v)} placeholder="Policy number" />
                </div>
                <div style={s.grid3}>
                  <F label="Member ID" value={form.insuranceMemberId} onChange={v=>f('insuranceMemberId',v)} placeholder="Member ID" />
                  <F label="Validity Date" type="date" value={form.insuranceValidityDate} onChange={v=>f('insuranceValidityDate',v)} />
                </div>
              </Sec>

              {error && <p style={s.err}>{error}</p>}
            </div>
            <div style={s.mFoot}>
              <button style={s.btnSec} onClick={close}>Cancel</button>
              <button style={s.btnPrimary} onClick={save} disabled={saving}>{saving?'Saving...':editId?'Update Patient':'Register Patient'}</button>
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
  search:{width:'100%',background:'#1a1d27',border:'1px solid #2d3148',borderRadius:8,padding:'10px 16px',color:'#fff',fontSize:14,marginBottom:16,boxSizing:'border-box',outline:'none'},
  card:{background:'#1a1d27',borderRadius:12,border:'1px solid #2d3148',overflow:'hidden'},
  table:{width:'100%',borderCollapse:'collapse'},
  th:{background:'#252836',color:'#6b7280',padding:'12px 16px',textAlign:'left',fontSize:11,fontWeight:600,letterSpacing:.5,textTransform:'uppercase',borderBottom:'1px solid #2d3148'},
  tr:{borderBottom:'1px solid #1f2230'},td:{padding:'12px 16px',color:'#d1d5db',fontSize:13},
  empty:{padding:'40px',textAlign:'center',color:'#4b5563',fontSize:14},
  mrn:{background:'#1e3a5f',color:'#60a5fa',padding:'2px 8px',borderRadius:4,fontSize:12,fontWeight:600},
  act:{background:'transparent',border:'1px solid #374151',color:'#9ca3af',borderRadius:6,padding:'5px 12px',fontSize:12,cursor:'pointer',marginRight:6},
  overlay:{position:'fixed',inset:0,background:'rgba(0,0,0,.7)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1000},
  modal:{background:'#1a1d27',borderRadius:16,maxWidth:'95vw',border:'1px solid #2d3148'},
  mHead:{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'20px 24px',borderBottom:'1px solid #2d3148'},
  mTitle:{color:'#f9fafb',fontSize:16,fontWeight:700,margin:0},xBtn:{background:'transparent',border:'none',color:'#6b7280',fontSize:18,cursor:'pointer'},
  mBody:{padding:'24px'},mFoot:{display:'flex',justifyContent:'flex-end',gap:12,padding:'16px 24px',borderTop:'1px solid #2d3148'},
  grid2:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16},
  grid3:{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:16},
  grid4:{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr',gap:12},
  lbl:{display:'block',color:'#9ca3af',fontSize:11,fontWeight:600,marginBottom:5,textTransform:'uppercase',letterSpacing:.5},
  inp:{width:'100%',background:'#252836',border:'1px solid #374151',borderRadius:8,padding:'10px 14px',color:'#f3f4f6',fontSize:14,outline:'none',boxSizing:'border-box'},
  err:{color:'#ef4444',fontSize:13,margin:'8px 0 0'},
};
