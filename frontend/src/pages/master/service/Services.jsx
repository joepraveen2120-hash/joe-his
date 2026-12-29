import { useState, useEffect } from 'react';
import api from '../../../utils/api';
import Can from '../../../components/common/Can';

const empty = { serviceCode:'', serviceName:'', departmentId:'', serviceCategory:'', costPrice:'', sellingPrice:'', taxPercent:'', status:'ACTIVE' };
const categories = ['Consultation','Investigation','Procedure','Radiology','Surgery','Pharmacy','Room Charges','Other'];

export default function Services() {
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
    try { const r = await api.get('/services'); setRows(r.data); }
    catch { setRows([]); } finally { setLoading(false); }
  };
  const loadDepts = async () => {
    try { const r = await api.get('/departments/active'); setDepts(r.data); } catch {}
  };

  const openAdd = () => { setForm(empty); setEditId(null); setError(''); setModal(true); };
  const openEdit = (d) => {
    setForm({ serviceCode:d.serviceCode, serviceName:d.serviceName, departmentId:d.department?.id||'',
      serviceCategory:d.serviceCategory||'', costPrice:d.costPrice||'', sellingPrice:d.sellingPrice||'',
      taxPercent:d.taxPercent||'', status:d.status });
    setEditId(d.id); setError(''); setModal(true);
  };
  const close = () => { setModal(false); setError(''); };

  const save = async () => {
    if (!form.serviceCode.trim() || !form.serviceName.trim()) { setError('Service Code and Name are required'); return; }
    setSaving(true); setError('');
    try {
      const payload = { ...form, department: form.departmentId ? { id: form.departmentId } : null };
      if (editId) await api.put(`/services/${editId}`, payload);
      else        await api.post('/services', payload);
      await load(); close();
    } catch (e) { setError(e.response?.data?.message || 'Save failed'); }
    finally { setSaving(false); }
  };

  const f = (k,v) => setForm(p=>({...p,[k]:v}));
  const filtered = rows.filter(d =>
    `${d.serviceName} ${d.serviceCode} ${d.serviceCategory}`.toLowerCase().includes(search.toLowerCase())
  );

  const active    = rows.filter(r => r.status === 'ACTIVE').length;
  const withPrice = rows.filter(r => r.sellingPrice).length;

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' }}>
      {/* Top bar */}
      <div style={{ display:'flex', alignItems:'center', gap:16, padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
        <div style={{ flex:1 }}>
          <h2 style={{ color:'#0f172a', fontSize:18, fontWeight:700, margin:'0 0 2px' }}>Service Master</h2>
          <p style={{ color:'#64748b', fontSize:12, margin:0 }}>Manage hospital services & pricing · {rows.length} total</p>
        </div>
        <input
          style={{ flex:1, maxWidth:320, background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 14px', color:'#0f172a', fontSize:13, outline:'none' }}
          placeholder="Search by name, code, category..."
          value={search} onChange={e => setSearch(e.target.value)}
        />
        <Can any={['MASTERS_CREATE']}><button style={s.btnPrimary} onClick={openAdd}>+ Add Service</button></Can>
      </div>

      {/* Stats strip */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, padding:'12px 20px', flexShrink:0 }}>
        {[
          { label:'Total Services', value:rows.length, color:'#3b82f6', bg:'rgba(59,130,246,0.1)' },
          { label:'Active', value:active, color:'#10b981', bg:'rgba(16,185,129,0.1)' },
          { label:'Inactive', value:rows.length - active, color:'#ef4444', bg:'rgba(239,68,68,0.1)' },
          { label:'With Pricing', value:withPrice, color:'#f59e0b', bg:'rgba(245,158,11,0.1)' },
        ].map(stat => (
          <div key={stat.label} style={{ background:'#fff', borderRadius:10, padding:'12px 16px', border:'1px solid #e2e8f0', display:'flex', alignItems:'center', gap:12, boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
            <div style={{ width:40, height:40, borderRadius:8, background:stat.bg, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
              <span style={{ color:stat.color, fontSize:14, fontWeight:700 }}>Sv</span>
            </div>
            <div>
              <div style={{ color:stat.color, fontSize:22, fontWeight:700, lineHeight:1 }}>{stat.value}</div>
              <div style={{ color:'#64748b', fontSize:11, marginTop:2 }}>{stat.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Scrollable content */}
      <div style={{ flex:1, overflowY:'auto', padding:'0 20px 20px' }}>
        <div style={s.card}>
          <table style={s.table}>
            <thead><tr>{['Code','Service Name','Category','Department','Cost Price','Selling Price','Tax %','Status','Actions'].map(h=><th key={h} style={s.th}>{h}</th>)}</tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={9} style={s.empty}>Loading...</td></tr>
              : filtered.length===0 ? <tr><td colSpan={9} style={s.empty}>No services found</td></tr>
              : filtered.map(d=>(
                <tr key={d.id} style={s.tr}>
                  <td style={s.td}><span style={s.code}>{d.serviceCode}</span></td>
                  <td style={s.td}><strong style={{color:'#0f172a'}}>{d.serviceName}</strong></td>
                  <td style={s.td}>{d.serviceCategory||'—'}</td>
                  <td style={s.td}>{d.department?.name||'—'}</td>
                  <td style={s.td}>{d.costPrice?`₹${d.costPrice}`:'—'}</td>
                  <td style={s.td}>{d.sellingPrice?`₹${d.sellingPrice}`:'—'}</td>
                  <td style={s.td}>{d.taxPercent?`${d.taxPercent}%`:'—'}</td>
                  <td style={s.td}><span style={{...s.badge,...(d.status==='ACTIVE'?s.green:s.red)}}>{d.status}</span></td>
                  <td style={s.td}><Can any={['MASTERS_EDIT']}><button style={s.act} onClick={()=>openEdit(d)}>Edit</button></Can></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modal && (
        <div style={s.overlay} onClick={e=>e.target===e.currentTarget&&close()}>
          <div style={{...s.modal,width:580}}>
            <div style={s.mHead}><h3 style={s.mTitle}>{editId?'Edit Service':'Add Service'}</h3><button style={s.xBtn} onClick={close}>✕</button></div>
            <div style={s.mBody}>
              <div style={s.grid2}>
                <F label="Service Code *" value={form.serviceCode} onChange={v=>f('serviceCode',v.toUpperCase())} placeholder="e.g. CONS001" disabled={!!editId} />
                <F label="Status" type="select" value={form.status} onChange={v=>f('status',v)} options={['ACTIVE','INACTIVE']} />
              </div>
              <F label="Service Name *" value={form.serviceName} onChange={v=>f('serviceName',v)} placeholder="e.g. General Consultation" />
              <div style={s.grid2}>
                <F label="Service Category" type="select" value={form.serviceCategory} onChange={v=>f('serviceCategory',v)}
                  options={[{value:'',label:'— Select Category —'},...categories.map(c=>({value:c,label:c}))]} optObj />
                <F label="Department" type="select" value={form.departmentId} onChange={v=>f('departmentId',v)}
                  options={[{value:'',label:'— Select Department —'},...depts.map(d=>({value:d.id,label:d.name}))]} optObj />
              </div>
              <div style={s.grid3}>
                <F label="Cost Price (₹)" value={form.costPrice} onChange={v=>f('costPrice',v)} placeholder="0.00" />
                <F label="Selling Price (₹)" value={form.sellingPrice} onChange={v=>f('sellingPrice',v)} placeholder="0.00" />
                <F label="Tax %" value={form.taxPercent} onChange={v=>f('taxPercent',v)} placeholder="0" />
              </div>
              {error && <p style={s.err}>{error}</p>}
            </div>
            <div style={s.mFoot}>
              <button style={s.btnSec} onClick={close}>Cancel</button>
              <button style={s.btnSave} onClick={save} disabled={saving}>{saving?'Saving...':editId?'Update':'Save'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function F({ label, value, onChange, placeholder, disabled, type, options, optObj }) {
  return (
    <div style={{marginBottom:14}}>
      <label style={s.lbl}>{label}</label>
      {type==='select'
        ? <select style={s.inp} value={value} onChange={e=>onChange(e.target.value)}>
            {optObj ? options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)
                    : options.map(o=><option key={o} value={o}>{o}</option>)}
          </select>
        : <input style={{...s.inp,...(disabled?{opacity:.5,cursor:'not-allowed'}:{})}}
            value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} disabled={disabled} />
      }
    </div>
  );
}

const s = {
  btnPrimary:{background:'#1e3a5f',color:'#fff',border:'none',borderRadius:8,padding:'10px 20px',fontSize:14,fontWeight:600,cursor:'pointer'},btnSave:{background:'#0d9488',color:'#fff',border:'none',borderRadius:8,padding:'10px 20px',fontSize:14,fontWeight:600,cursor:'pointer'},
  btnSec:{background:'#f1f5f9',color:'#374151',border:'1px solid #e2e8f0',borderRadius:8,padding:'10px 20px',fontSize:14,cursor:'pointer'},
  card:{background:'#ffffff',borderRadius:12,border:'1px solid #e2e8f0',overflow:'hidden',boxShadow:'0 1px 3px rgba(0,0,0,0.04)'},
  table:{width:'100%',borderCollapse:'collapse'},
  th:{background:'#f8fafc',color:'#374151',padding:'12px 16px',textAlign:'left',fontSize:11,fontWeight:600,letterSpacing:.5,textTransform:'uppercase',borderBottom:'1px solid #e2e8f0'},
  tr:{borderBottom:'1px solid #e2e8f0'},td:{padding:'12px 16px',color:'#1e293b',fontSize:13},
  empty:{padding:'40px',textAlign:'center',color:'#94a3b8',fontSize:14},
  code:{background:'rgba(29,78,216,0.1)',color:'#1e3a5f',padding:'2px 8px',borderRadius:4,fontSize:12,fontWeight:600},
  badge:{padding:'3px 10px',borderRadius:20,fontSize:11,fontWeight:600},
  green:{background:'rgba(16,185,129,.12)',color:'#059669'},red:{background:'rgba(239,68,68,.12)',color:'#dc2626'},
  act:{background:'transparent',border:'1px solid #e2e8f0',color:'#374151',borderRadius:6,padding:'5px 12px',fontSize:12,cursor:'pointer',marginRight:6},
  overlay:{position:'fixed',inset:0,background:'rgba(0,0,0,0.4)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1000},
  modal:{background:'#ffffff',borderRadius:16,maxWidth:'95vw',border:'1px solid #e2e8f0',boxShadow:'0 4px 24px rgba(0,0,0,0.12)'},
  mHead:{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'20px 24px',borderBottom:'1px solid #e2e8f0'},
  mTitle:{color:'#0f172a',fontSize:16,fontWeight:700,margin:0},xBtn:{background:'transparent',border:'none',color:'#64748b',fontSize:18,cursor:'pointer'},
  mBody:{padding:'24px'},mFoot:{display:'flex',justifyContent:'flex-end',gap:12,padding:'16px 24px',borderTop:'1px solid #e2e8f0'},
  grid2:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16},grid3:{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:16},
  lbl:{display:'block',color:'#64748b',fontSize:11,fontWeight:600,marginBottom:5,textTransform:'uppercase',letterSpacing:.5},
  inp:{width:'100%',background:'#f8fafc',border:'1px solid #e2e8f0',borderRadius:8,padding:'10px 14px',color:'#0f172a',fontSize:14,outline:'none',boxSizing:'border-box'},
  err:{color:'#dc2626',fontSize:13,margin:'8px 0 0'},
};
