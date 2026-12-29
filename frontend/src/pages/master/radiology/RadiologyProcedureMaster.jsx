import { useState, useEffect } from 'react';
import { ArrowLeft, Check, AlertTriangle } from 'lucide-react';
import api from '../../../utils/api';
import Can from '../../../components/common/Can';

const MODALITIES = ['X-Ray','CT Scan','MRI','Ultrasound','Mammography','DEXA Scan','Fluoroscopy','Nuclear Medicine','PET-CT','Interventional Radiology'];
const MODALITY_COLOR = {
  'X-Ray':'#60a5fa','CT Scan':'#a78bfa','MRI':'#f472b6','Ultrasound':'#34d399',
  'Mammography':'#fb923c','DEXA Scan':'#fbbf24','Fluoroscopy':'#38bdf8',
  'Nuclear Medicine':'#4ade80','PET-CT':'#f87171','Interventional Radiology':'#c084fc',
};
const CATEGORIES   = ['Diagnostic','Screening','Interventional','Oncology','Therapeutic'];
const LATERALITIES = ['NA','BILATERAL','LEFT','RIGHT'];

const emptyForm = () => ({
  procedureCode:'', procedureName:'', modality:'X-Ray', bodyPart:'', category:'Diagnostic',
  department:'Radiology', laterality:'NA', viewCount:'', contrastRequired:false,
  preparationRequired:'', radiologistRequired:true, technologistRequired:true,
  durationMinutes:'', chargeAmount:'', cptCode:'', status:'ACTIVE',
});

export default function RadiologyProcedureMaster() {
  const [procedures, setProcedures] = useState([]);
  const [loading, setLoading]       = useState(false);
  const [view, setView]             = useState('list');
  const [editing, setEditing]       = useState(null);
  const [form, setForm]             = useState(emptyForm());
  const [saving, setSaving]         = useState(false);
  const [filterMod, setFilterMod]   = useState('ALL');
  const [search, setSearch]         = useState('');
  const [seeding, setSeeding]       = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/radiology/procedures', { params: { includeInactive: true } });
      setProcedures(Array.isArray(res.data) ? res.data : []);
    } catch { setProcedures([]); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const openNew  = () => { setEditing(null); setForm(emptyForm()); setView('form'); };
  const openEdit = (p) => {
    setEditing(p);
    setForm({
      procedureCode:        p.procedureCode || '',
      procedureName:        p.procedureName || '',
      modality:             p.modality || 'X-Ray',
      bodyPart:             p.bodyPart || '',
      category:             p.category || 'Diagnostic',
      department:           p.department || 'Radiology',
      laterality:           p.laterality || 'NA',
      viewCount:            p.viewCount ?? '',
      contrastRequired:     p.contrastRequired ?? false,
      preparationRequired:  p.preparationRequired || '',
      radiologistRequired:  p.radiologistRequired ?? true,
      technologistRequired: p.technologistRequired ?? true,
      durationMinutes:      p.durationMinutes ?? '',
      chargeAmount:         p.chargeAmount ?? '',
      cptCode:              p.cptCode || '',
      status:               p.status || 'ACTIVE',
    });
    setView('form');
  };

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const save = async () => {
    if (!form.procedureCode.trim() || !form.procedureName.trim()) {
      alert('Procedure Code and Name are required.'); return;
    }
    setSaving(true);
    try {
      const payload = { ...form,
        viewCount:       form.viewCount      !== '' ? Number(form.viewCount)      : null,
        durationMinutes: form.durationMinutes !== '' ? Number(form.durationMinutes) : null,
        chargeAmount:    form.chargeAmount    !== '' ? Number(form.chargeAmount)    : null,
      };
      if (editing) await api.put(`/radiology/procedures/${editing.id}`, payload);
      else         await api.post('/radiology/procedures', payload);
      await load();
      setView('list');
    } catch (e) {
      alert(e.response?.data || 'Save failed');
    } finally { setSaving(false); }
  };

  const del = async (p) => {
    if (!confirm(`Delete "${p.procedureName}"?`)) return;
    try { await api.delete(`/radiology/procedures/${p.id}`); await load(); }
    catch (e) { alert(e.response?.data || 'Delete failed'); }
  };

  const seed = async () => {
    if (!confirm('Seed 40+ standard radiology procedures into the master? This cannot be undone if data already exists.')) return;
    setSeeding(true);
    try { await api.post('/radiology/procedures/seed'); await load(); }
    catch (e) { alert(e.response?.data || 'Seed failed'); }
    finally { setSeeding(false); }
  };

  const filtered = procedures.filter(p => {
    const matchMod = filterMod === 'ALL' || p.modality === filterMod;
    const matchSearch = !search || p.procedureName.toLowerCase().includes(search.toLowerCase())
      || p.procedureCode.toLowerCase().includes(search.toLowerCase());
    return matchMod && matchSearch;
  });

  const byMod = {};
  procedures.forEach(p => { byMod[p.modality] = (byMod[p.modality] || 0) + 1; });

  // ── FORM VIEW ──────────────────────────────────────────────────────────────
  if (view === 'form') return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' }}>
      <div style={{ display:'flex', alignItems:'center', gap:16, padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
        <button onClick={() => setView('list')} style={{ background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 16px', fontSize:13, cursor:'pointer', display:'flex', alignItems:'center', gap:6 }}><ArrowLeft size={14} /> Back</button>
        <div style={{ flex:1 }}>
          <h2 style={{ color:'#0f172a', fontSize:18, fontWeight:700, margin:'0 0 2px' }}>{editing ? 'Edit Procedure' : 'New Procedure'}</h2>
          <p style={{ color:'#64748b', fontSize:12, margin:0 }}>Radiology Procedure Master</p>
        </div>
        <button onClick={save} disabled={saving}
          style={{ background:'#1e3a5f', color:'#fff', border:'none', borderRadius:8, padding:'10px 24px', fontSize:14, fontWeight:600, cursor:'pointer', display:'flex', alignItems:'center', gap:6 }}>
          {saving ? 'Saving…' : <><Check size={14} /> Save Procedure</>}
        </button>
      </div>

      <div style={{ flex:1, overflowY:'auto', padding:'16px 20px' }}>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
          <div>
            <div style={s.card}>
              <div style={{ color:'#1e3a5f', fontSize:13, fontWeight:700, marginBottom:16 }}>Basic Information</div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:12 }}>
                <div><label style={s.label}>Procedure Code *</label>
                  <input style={s.input} value={form.procedureCode} disabled={!!editing}
                    placeholder="e.g. XR-001" onChange={e => set('procedureCode', e.target.value.toUpperCase())} /></div>
                <div><label style={s.label}>CPT Code</label>
                  <input style={s.input} value={form.cptCode} placeholder="e.g. 71046"
                    onChange={e => set('cptCode', e.target.value)} /></div>
              </div>
              <div style={{ marginBottom:12 }}><label style={s.label}>Procedure Name *</label>
                <input style={s.input} value={form.procedureName} placeholder="Full procedure name"
                  onChange={e => set('procedureName', e.target.value)} /></div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:12 }}>
                <div><label style={s.label}>Category</label>
                  <select style={s.input} value={form.category} onChange={e => set('category', e.target.value)}>
                    {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                  </select></div>
                <div><label style={s.label}>Department</label>
                  <input style={s.input} value={form.department} placeholder="Radiology"
                    onChange={e => set('department', e.target.value)} /></div>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                <div><label style={s.label}>Status</label>
                  <select style={s.input} value={form.status} onChange={e => set('status', e.target.value)}>
                    <option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>
                  </select></div>
                <div><label style={s.label}>Charge Amount (₹)</label>
                  <input style={s.input} type="number" value={form.chargeAmount} placeholder="0.00"
                    onChange={e => set('chargeAmount', e.target.value)} /></div>
              </div>
            </div>

            <div style={{ ...s.card, marginTop:16 }}>
              <div style={{ color:'#7c3aed', fontSize:13, fontWeight:700, marginBottom:16 }}>Anatomy & Technical</div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:12 }}>
                <div><label style={s.label}>Body Part</label>
                  <input style={s.input} value={form.bodyPart} placeholder="e.g. Chest, Brain"
                    onChange={e => set('bodyPart', e.target.value)} /></div>
                <div><label style={s.label}>Laterality</label>
                  <select style={s.input} value={form.laterality} onChange={e => set('laterality', e.target.value)}>
                    {LATERALITIES.map(l => <option key={l}>{l}</option>)}
                  </select></div>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                <div><label style={s.label}>Number of Views</label>
                  <input style={s.input} type="number" value={form.viewCount} placeholder="e.g. 2"
                    onChange={e => set('viewCount', e.target.value)} /></div>
                <div><label style={s.label}>Duration (minutes)</label>
                  <input style={s.input} type="number" value={form.durationMinutes} placeholder="e.g. 20"
                    onChange={e => set('durationMinutes', e.target.value)} /></div>
              </div>
            </div>
          </div>

          <div>
            <div style={s.card}>
              <div style={{ color:'#059669', fontSize:13, fontWeight:700, marginBottom:16 }}>Modality</div>
              <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
                {MODALITIES.map(m => (
                  <button key={m} onClick={() => set('modality', m)}
                    style={{ padding:'7px 14px', borderRadius:8, fontSize:12, fontWeight:600, cursor:'pointer',
                      background: form.modality===m ? (MODALITY_COLOR[m]||'#1e3a5f') + '15' : '#f1f5f9',
                      border: `1px solid ${form.modality===m ? (MODALITY_COLOR[m]||'#1e3a5f') : '#e2e8f0'}`,
                      color: form.modality===m ? (MODALITY_COLOR[m]||'#1e3a5f') : '#64748b' }}>
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ ...s.card, marginTop:16 }}>
              <div style={{ color:'#d97706', fontSize:13, fontWeight:700, marginBottom:16 }}>Requirements</div>
              {[
                { key:'contrastRequired',     label:'Contrast Required',     desc:'IV/oral contrast needed' },
                { key:'radiologistRequired',  label:'Radiologist Required',  desc:'Specialist must report' },
                { key:'technologistRequired', label:'Technologist Required', desc:'RT/technician needed' },
              ].map(({ key, label, desc }) => (
                <label key={key} style={{ display:'flex', alignItems:'center', gap:12, marginBottom:14, cursor:'pointer' }}>
                  <div onClick={() => set(key, !form[key])}
                    style={{ width:44, height:24, borderRadius:12, background: form[key] ? '#1e3a5f' : '#cbd5e1',
                      position:'relative', transition:'background 0.2s', flexShrink:0, cursor:'pointer' }}>
                    <div style={{ position:'absolute', top:3, left: form[key] ? 22 : 3, width:18, height:18,
                      borderRadius:'50%', background:'#fff', transition:'left 0.2s' }} />
                  </div>
                  <div>
                    <div style={{ color:'#0f172a', fontSize:13, fontWeight:600 }}>{label}</div>
                    <div style={{ color:'#64748b', fontSize:11 }}>{desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div style={{ ...s.card, marginTop:16 }}>
              <div style={{ color:'#dc2626', fontSize:13, fontWeight:700, marginBottom:12 }}>Patient Preparation</div>
              <label style={s.label}>Instructions (leave blank if none)</label>
              <textarea rows={3} value={form.preparationRequired}
                placeholder="e.g. Fasting 6 hours, bowel prep required, remove metal implants…"
                onChange={e => set('preparationRequired', e.target.value)}
                style={{ ...s.input, resize:'vertical' }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  // ── LIST VIEW ──────────────────────────────────────────────────────────────
  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' }}>
      {/* Top bar */}
      <div style={{ display:'flex', alignItems:'center', gap:16, padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
        <div style={{ flex:1 }}>
          <h2 style={{ color:'#0f172a', fontSize:18, fontWeight:700, margin:'0 0 2px' }}>Radiology Procedure Master</h2>
          <p style={{ color:'#64748b', fontSize:12, margin:0 }}>{procedures.length} procedures across {Object.keys(byMod).length} modalities</p>
        </div>
        <input
          style={{ flex:1, maxWidth:320, background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 14px', color:'#0f172a', fontSize:13, outline:'none' }}
          value={search} placeholder="Search by name or code…"
          onChange={e => setSearch(e.target.value)}
        />
        <Can any={['MASTERS_CREATE']}><div style={{ display:'flex', gap:10 }}>
          {procedures.length === 0 && (
            <button onClick={seed} disabled={seeding}
              style={{ background:'rgba(16,185,129,0.1)', color:'#059669', border:'1px solid rgba(16,185,129,0.3)', borderRadius:8, padding:'10px 18px', fontSize:13, fontWeight:600, cursor:'pointer' }}>
              {seeding ? 'Seeding…' : '⚡ Load Defaults'}
            </button>
          )}
          <button onClick={openNew} style={s.btnPrimary}>+ New Procedure</button>
        </div></Can>
      </div>

      {/* Modality filter strip */}
      <div style={{ display:'flex', gap:8, flexWrap:'wrap', padding:'10px 20px', background:'#f1f5f9', flexShrink:0 }}>
        <button onClick={() => setFilterMod('ALL')}
          style={{ padding:'5px 14px', borderRadius:20, fontSize:12, fontWeight:700, cursor:'pointer',
            background: filterMod==='ALL' ? '#e2e8f0' : 'transparent',
            border:'1px solid #e2e8f0', color: filterMod==='ALL' ? '#0f172a' : '#64748b' }}>
          All ({procedures.length})
        </button>
        {MODALITIES.filter(m => byMod[m]).map(m => (
          <button key={m} onClick={() => setFilterMod(m)}
            style={{ padding:'5px 14px', borderRadius:20, fontSize:12, fontWeight:700, cursor:'pointer',
              background: filterMod===m ? (MODALITY_COLOR[m]||'#1e3a5f') + '15' : 'transparent',
              border: `1px solid ${filterMod===m ? (MODALITY_COLOR[m]||'#e2e8f0') : '#e2e8f0'}`,
              color: filterMod===m ? (MODALITY_COLOR[m]||'#1e3a5f') : '#64748b' }}>
            {m} ({byMod[m]})
          </button>
        ))}
      </div>

      {/* Scrollable content */}
      <div style={{ flex:1, overflowY:'auto', padding:'0 20px 20px' }}>
        <div style={{ background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:12, overflow:'hidden', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead>
              <tr style={{ background:'#f8fafc' }}>
                <th style={s.th}>Code</th><th style={s.th}>Procedure Name</th><th style={s.th}>Modality</th>
                <th style={s.th}>Body Part</th><th style={s.th}>Duration</th><th style={s.th}>Charge</th>
                <th style={s.th}>Contrast</th><th style={s.th}>Prep</th><th style={s.th}>CPT</th>
                <th style={s.th}>Status</th><th style={s.th}></th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={11} style={{ ...s.td, textAlign:'center', color:'#6b7280', padding:30 }}>Loading…</td></tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr><td colSpan={11} style={{ ...s.td, textAlign:'center', color:'#6b7280', padding:30 }}>
                  {procedures.length === 0 ? 'No procedures yet. Click "Load Defaults" to seed.' : 'No results.'}
                </td></tr>
              )}
              {filtered.map(p => (
                <tr key={p.id} style={{ cursor:'pointer' }} onMouseEnter={e => e.currentTarget.style.background='#f8fafc'}
                  onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                  <td style={{ ...s.td, fontFamily:'monospace', color:'#64748b', fontSize:12 }}>{p.procedureCode}</td>
                  <td style={{ ...s.td, fontWeight:600, color:'#0f172a' }}>
                    {p.procedureName}
                    {p.preparationRequired && <div style={{ color:'#d97706', fontSize:10, marginTop:2, display:'flex', alignItems:'center', gap:3 }}><AlertTriangle size={11} /> Prep required</div>}
                  </td>
                  <td style={s.td}>
                    <span style={{ background:(MODALITY_COLOR[p.modality]||'#64748b')+'15', border:`1px solid ${MODALITY_COLOR[p.modality]||'#e2e8f0'}44`,
                      color: MODALITY_COLOR[p.modality]||'#64748b',
                      padding:'2px 8px', borderRadius:12, fontSize:11, fontWeight:700 }}>{p.modality}</span>
                  </td>
                  <td style={{ ...s.td, color:'#64748b' }}>{p.bodyPart || '—'}</td>
                  <td style={{ ...s.td, color:'#64748b' }}>{p.durationMinutes ? `${p.durationMinutes} min` : '—'}</td>
                  <td style={{ ...s.td, color:'#059669', fontWeight:600 }}>{p.chargeAmount ? `₹${Number(p.chargeAmount).toLocaleString()}` : '—'}</td>
                  <td style={{ ...s.td, textAlign:'center' }}>
                    <span style={{ color: p.contrastRequired ? '#dc2626' : '#cbd5e1', fontSize:16 }}>{p.contrastRequired ? '●' : '○'}</span>
                  </td>
                  <td style={{ ...s.td, textAlign:'center' }}>
                    <span style={{ color: p.preparationRequired ? '#d97706' : '#cbd5e1', fontSize:16 }}>{p.preparationRequired ? '●' : '○'}</span>
                  </td>
                  <td style={{ ...s.td, fontFamily:'monospace', color:'#94a3b8', fontSize:11 }}>{p.cptCode || '—'}</td>
                  <td style={s.td}>
                    <span style={{ padding:'2px 8px', borderRadius:10, fontSize:11, fontWeight:700,
                      background: p.status==='ACTIVE' ? 'rgba(16,185,129,0.12)' : '#f1f5f9',
                      color: p.status==='ACTIVE' ? '#059669' : '#64748b' }}>{p.status}</span>
                  </td>
                  <td style={{ ...s.td, textAlign:'right' }}>
                    <Can any={['MASTERS_EDIT']}><button onClick={() => openEdit(p)}
                      style={{ background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius:6, padding:'5px 12px', fontSize:12, cursor:'pointer', marginRight:6 }}>Edit</button></Can>
                    <Can any={['MASTERS_DELETE']}><button onClick={() => del(p)}
                      style={{ background:'rgba(239,68,68,0.1)', color:'#dc2626', border:'1px solid rgba(239,68,68,0.3)', borderRadius:6, padding:'5px 12px', fontSize:12, cursor:'pointer' }}>Del</button></Can>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const s = {
  btnPrimary:{ background:'#1e3a5f', color:'#fff', border:'none', borderRadius:8, padding:'10px 20px', fontSize:14, fontWeight:600, cursor:'pointer' },
  card:{ background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:12, padding:20, boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  label:{ display:'block', color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:5 },
  input:{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'9px 12px', color:'#0f172a', fontSize:13, boxSizing:'border-box', outline:'none' },
  th:{ padding:'10px 14px', color:'#374151', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:0.5, textAlign:'left', borderBottom:'1px solid #e2e8f0', whiteSpace:'nowrap', background:'#f8fafc' },
  td:{ padding:'10px 14px', fontSize:13, color:'#1e293b', borderBottom:'1px solid #e2e8f0', verticalAlign:'middle' },
};
