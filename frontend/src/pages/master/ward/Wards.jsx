import { Fragment, useState, useEffect } from 'react';
import api from '../../../utils/api';
import Can from '../../../components/common/Can';

const emptyWard = { wardCode:'', wardName:'', wardType:'GENERAL', floor:'', capacity:'', status:'ACTIVE' };
const emptyBed  = { bedNumber:'', wardId:'', roomNumber:'', bedType:'GENERAL', chargePerDay:'', status:'AVAILABLE' };
const wardTypes = ['GENERAL','ICU','PRIVATE','SEMI_PRIVATE','MATERNITY','PEDIATRIC','NICU','OT','EMERGENCY'];
const bedTypes  = ['GENERAL','ICU','PRIVATE','SEMI_PRIVATE','DELUXE'];
const bedStatuses = ['AVAILABLE','OCCUPIED','MAINTENANCE','RESERVED'];

export default function Wards() {
  const [wards, setWards]       = useState([]);
  const [beds, setBeds]         = useState([]);
  const [loading, setLoading]   = useState(true);
  const [tab, setTab]           = useState('ward');
  const [modal, setModal]       = useState(false);
  const [formW, setFormW]       = useState(emptyWard);
  const [formB, setFormB]       = useState(emptyBed);
  const [editId, setEditId]     = useState(null);
  const [saving, setSaving]     = useState(false);
  const [error, setError]       = useState('');
  const [search, setSearch]     = useState('');
  const [generating, setGenerating] = useState(null); // wardId being generated
  const [genMsg, setGenMsg]         = useState(null); // { wardId, text, ok }

  useEffect(() => { loadWards(); loadBeds(); }, []);

  const loadWards = async () => {
    setLoading(true);
    try { const r = await api.get('/wards'); setWards(r.data); }
    catch { setWards([]); } finally { setLoading(false); }
  };
  const loadBeds = async () => {
    try { const r = await api.get('/beds'); setBeds(r.data); } catch { setBeds([]); }
  };

  const openAdd = () => {
    if (tab==='ward') setFormW(emptyWard); else setFormB(emptyBed);
    setEditId(null); setError(''); setModal(true);
  };
  const openEditWard = (w) => { setFormW({wardCode:w.wardCode,wardName:w.wardName,wardType:w.wardType,floor:w.floor||'',capacity:w.capacity||'',status:w.status}); setEditId(w.id); setError(''); setModal(true); };
  const openEditBed  = (b) => { setFormB({bedNumber:b.bedNumber,wardId:b.ward?.id||'',roomNumber:b.roomNumber||'',bedType:b.bedType,chargePerDay:b.chargePerDay||'',status:b.status}); setEditId(b.id); setError(''); setModal(true); };
  const close = () => { setModal(false); setError(''); };

  const saveWard = async () => {
    if (!formW.wardCode.trim()||!formW.wardName.trim()) { setError('Ward Code and Name required'); return; }
    setSaving(true); setError('');
    try {
      if (editId) await api.put(`/wards/${editId}`, formW);
      else        await api.post('/wards', formW);
      await loadWards(); close();
    } catch (e) { setError(e.response?.data?.message||'Save failed'); } finally { setSaving(false); }
  };
  const saveBed = async () => {
    if (!formB.bedNumber.trim()||!formB.wardId) { setError('Bed Number and Ward required'); return; }
    setSaving(true); setError('');
    try {
      const payload = { ...formB, ward: { id: formB.wardId } };
      if (editId) await api.put(`/beds/${editId}`, payload);
      else        await api.post('/beds', payload);
      await loadBeds(); close();
    } catch (e) { setError(e.response?.data?.message||'Save failed'); } finally { setSaving(false); }
  };

  const fw = (k,v) => setFormW(p=>({...p,[k]:v}));
  const fb = (k,v) => setFormB(p=>({...p,[k]:v}));

  const generateBeds = async (ward) => {
    if (!ward.capacity || ward.capacity < 1) {
      setGenMsg({ wardId: ward.id, text: 'Set ward capacity before generating beds', ok: false });
      return;
    }
    setGenerating(ward.id); setGenMsg(null);
    try {
      const r = await api.post(`/beds/generate/${ward.id}`);
      const { generated, skipped, total } = r.data;
      setGenMsg({ wardId: ward.id, text: `✓ ${generated} beds created, ${skipped} already existed (total ${total})`, ok: true });
      await loadBeds();
    } catch (e) {
      setGenMsg({ wardId: ward.id, text: e.response?.data?.message || 'Generation failed', ok: false });
    } finally { setGenerating(null); }
  };

  const filteredW = wards.filter(w => `${w.wardCode} ${w.wardName} ${w.wardType}`.toLowerCase().includes(search.toLowerCase()));
  const filteredB = beds.filter(b  => `${b.bedNumber} ${b.ward?.wardName} ${b.roomNumber}`.toLowerCase().includes(search.toLowerCase()));

  const availBeds = beds.filter(b => b.status === 'AVAILABLE').length;
  const occupBeds = beds.filter(b => b.status === 'OCCUPIED').length;

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' }}>
      {/* Top bar */}
      <div style={{ display:'flex', alignItems:'center', gap:16, padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
        <div style={{ flex:1 }}>
          <h2 style={{ color:'#0f172a', fontSize:18, fontWeight:700, margin:'0 0 2px' }}>Ward & Bed Master</h2>
          <p style={{ color:'#64748b', fontSize:12, margin:0 }}>Manage wards and beds · {tab==='ward' ? wards.length + ' wards' : beds.length + ' beds'}</p>
        </div>
        <div style={{ display:'flex', gap:0, background:'#f1f5f9', borderRadius:8, border:'1px solid #e2e8f0' }}>
          {['ward','bed'].map(t => (
            <button key={t} style={{ ...s.tabBtn, ...(tab===t ? s.tabActive : {}) }} onClick={() => { setTab(t); setSearch(''); }}>
              {t==='ward' ? `Wards (${wards.length})` : `Beds (${beds.length})`}
            </button>
          ))}
        </div>
        <input
          style={{ flex:1, maxWidth:280, background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 14px', color:'#0f172a', fontSize:13, outline:'none' }}
          placeholder={`Search ${tab==='ward'?'wards':'beds'}...`}
          value={search} onChange={e => setSearch(e.target.value)}
        />
        <Can any={['MASTERS_CREATE']}><button style={s.btnPrimary} onClick={openAdd}>+ Add {tab==='ward'?'Ward':'Bed'}</button></Can>
      </div>

      {/* Stats strip */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, padding:'12px 20px', flexShrink:0 }}>
        {[
          { label:'Total Wards', value:wards.length, color:'#3b82f6', bg:'rgba(59,130,246,0.1)' },
          { label:'Total Beds', value:beds.length, color:'#8b5cf6', bg:'rgba(139,92,246,0.1)' },
          { label:'Available Beds', value:availBeds, color:'#10b981', bg:'rgba(16,185,129,0.1)' },
          { label:'Occupied Beds', value:occupBeds, color:'#ef4444', bg:'rgba(239,68,68,0.1)' },
        ].map(stat => (
          <div key={stat.label} style={{ background:'#fff', borderRadius:10, padding:'12px 16px', border:'1px solid #e2e8f0', display:'flex', alignItems:'center', gap:12, boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
            <div style={{ width:40, height:40, borderRadius:8, background:stat.bg, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
              <span style={{ color:stat.color, fontSize:14, fontWeight:700 }}>W</span>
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
        {tab==='ward' ? (
          <div style={s.card}>
            <table style={s.table}>
              <thead><tr>{['Ward Code','Ward Name','Type','Floor','Capacity','Status','Actions'].map(h=><th key={h} style={s.th}>{h}</th>)}</tr></thead>
              <tbody>
                {loading ? <tr><td colSpan={7} style={s.empty}>Loading...</td></tr>
                : filteredW.length===0 ? <tr><td colSpan={7} style={s.empty}>No wards found</td></tr>
                : filteredW.map(w=>(
                  <Fragment key={w.id}>
                  <tr style={s.tr}>
                    <td style={s.td}><span style={s.code}>{w.wardCode}</span></td>
                    <td style={s.td}><strong style={{color:'#0f172a'}}>{w.wardName}</strong></td>
                    <td style={s.td}>{w.wardType}</td>
                    <td style={s.td}>{w.floor||'—'}</td>
                    <td style={s.td}>
                      {w.capacity||'—'}
                      {w.capacity > 0 && (
                        <span style={{ marginLeft:6, fontSize:11, color:'#64748b' }}>
                          ({beds.filter(b=>b.ward?.id===w.id).length} records)
                        </span>
                      )}
                    </td>
                    <td style={s.td}><span style={{...s.badge,...(w.status==='ACTIVE'?s.green:s.red)}}>{w.status}</span></td>
                    <td style={s.td}>
                      <Can any={['MASTERS_EDIT']}><button style={s.act} onClick={()=>openEditWard(w)}>Edit</button></Can>
                      <Can any={['MASTERS_CREATE']}><button style={{ ...s.act, color:'#0891b2', borderColor:'#bae6fd', background:'#f0f9ff' }}
                        disabled={generating===w.id}
                        onClick={()=>generateBeds(w)}>
                        {generating===w.id ? 'Generating…' : '⚡ Generate Beds'}
                      </button></Can>
                    </td>
                  </tr>
                  {genMsg?.wardId===w.id && (
                    <tr>
                      <td colSpan={7} style={{ padding:'6px 16px' }}>
                        <div style={{ fontSize:12, color: genMsg.ok ? '#059669' : '#dc2626', background: genMsg.ok ? '#f0fdf4' : '#fef2f2', border:`1px solid ${genMsg.ok?'#bbf7d0':'#fecaca'}`, borderRadius:6, padding:'6px 12px' }}>
                          {genMsg.text}
                        </div>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={s.card}>
            <table style={s.table}>
              <thead><tr>{['Bed Number','Ward','Room Number','Bed Type','Charge/Day','Status','Actions'].map(h=><th key={h} style={s.th}>{h}</th>)}</tr></thead>
              <tbody>
                {filteredB.length===0 ? <tr><td colSpan={7} style={s.empty}>No beds found</td></tr>
                : filteredB.map(b=>(
                  <tr key={b.id} style={s.tr}>
                    <td style={s.td}><span style={s.code}>{b.bedNumber}</span></td>
                    <td style={s.td}>{b.ward?.wardName||'—'}</td>
                    <td style={s.td}>{b.roomNumber||'—'}</td>
                    <td style={s.td}>{b.bedType}</td>
                    <td style={s.td}>{b.chargePerDay?`₹${b.chargePerDay}`:'—'}</td>
                    <td style={s.td}><span style={{...s.badge,...(b.status==='AVAILABLE'?s.green:b.status==='OCCUPIED'?s.red:s.yellow)}}>{b.status}</span></td>
                    <td style={s.td}><Can any={['MASTERS_EDIT']}><button style={s.act} onClick={()=>openEditBed(b)}>Edit</button></Can></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal && (
        <div style={s.overlay} onClick={e=>e.target===e.currentTarget&&close()}>
          <div style={{...s.modal,width:520}}>
            <div style={s.mHead}>
              <h3 style={s.mTitle}>{editId?'Edit':'Add'} {tab==='ward'?'Ward':'Bed'}</h3>
              <button style={s.xBtn} onClick={close}>✕</button>
            </div>
            <div style={s.mBody}>
              {tab==='ward' ? (
                <>
                  <div style={s.grid2}>
                    <F label="Ward Code *" value={formW.wardCode} onChange={v=>fw('wardCode',v.toUpperCase())} placeholder="e.g. GEN01" disabled={!!editId} />
                    <F label="Ward Type" type="select" value={formW.wardType} onChange={v=>fw('wardType',v)} options={wardTypes} />
                  </div>
                  <F label="Ward Name *" value={formW.wardName} onChange={v=>fw('wardName',v)} placeholder="e.g. General Ward A" />
                  <div style={s.grid3}>
                    <F label="Floor" value={formW.floor} onChange={v=>fw('floor',v)} placeholder="e.g. 2nd Floor" />
                    <F label="Capacity" value={formW.capacity} onChange={v=>fw('capacity',v)} placeholder="No. of beds" />
                    <F label="Status" type="select" value={formW.status} onChange={v=>fw('status',v)} options={['ACTIVE','INACTIVE']} />
                  </div>
                </>
              ) : (
                <>
                  <div style={s.grid2}>
                    <F label="Bed Number *" value={formB.bedNumber} onChange={v=>fb('bedNumber',v)} placeholder="e.g. B001" disabled={!!editId} />
                    <F label="Ward *" type="select" value={formB.wardId} onChange={v=>fb('wardId',v)}
                      options={[{value:'',label:'— Select Ward —'},...wards.map(w=>({value:w.id,label:w.wardName}))]} optObj />
                  </div>
                  <div style={s.grid2}>
                    <F label="Room Number" value={formB.roomNumber} onChange={v=>fb('roomNumber',v)} placeholder="e.g. R101" />
                    <F label="Bed Type" type="select" value={formB.bedType} onChange={v=>fb('bedType',v)} options={bedTypes} />
                  </div>
                  <div style={s.grid2}>
                    <F label="Charge Per Day (₹)" value={formB.chargePerDay} onChange={v=>fb('chargePerDay',v)} placeholder="500" />
                    <F label="Status" type="select" value={formB.status} onChange={v=>fb('status',v)} options={bedStatuses} />
                  </div>
                </>
              )}
              {error && <p style={s.err}>{error}</p>}
            </div>
            <div style={s.mFoot}>
              <button style={s.btnSec} onClick={close}>Cancel</button>
              <button style={s.btnSave} onClick={tab==="ward"?saveWard:saveBed} disabled={saving}>{saving?'Saving...':editId?'Update':'Save'}</button>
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
  tabBtn:{background:'transparent',border:'none',color:'#64748b',padding:'10px 20px',fontSize:13,cursor:'pointer',borderRadius:8},
  tabActive:{background:'#eff6ff',color:'#1e3a5f',fontWeight:600},
  card:{background:'#ffffff',borderRadius:12,border:'1px solid #e2e8f0',overflow:'hidden',boxShadow:'0 1px 3px rgba(0,0,0,0.04)'},
  table:{width:'100%',borderCollapse:'collapse'},
  th:{background:'#f8fafc',color:'#374151',padding:'12px 16px',textAlign:'left',fontSize:11,fontWeight:600,letterSpacing:.5,textTransform:'uppercase',borderBottom:'1px solid #e2e8f0'},
  tr:{borderBottom:'1px solid #e2e8f0'},td:{padding:'12px 16px',color:'#1e293b',fontSize:13},
  empty:{padding:'40px',textAlign:'center',color:'#94a3b8',fontSize:14},
  code:{background:'rgba(29,78,216,0.1)',color:'#1e3a5f',padding:'2px 8px',borderRadius:4,fontSize:12,fontWeight:600},
  badge:{padding:'3px 10px',borderRadius:20,fontSize:11,fontWeight:600},
  green:{background:'rgba(16,185,129,.12)',color:'#059669'},red:{background:'rgba(239,68,68,.12)',color:'#dc2626'},
  yellow:{background:'rgba(245,158,11,.12)',color:'#d97706'},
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
