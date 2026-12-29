import { useEffect, useState } from 'react';
import api from '../../../utils/api';
import Can from '../../../components/common/Can';

const COVERAGE_TYPES = ['OUTPATIENT','INPATIENT','BOTH'];

const empty = {
  planCode:'', planName:'', payer:{ id:'' }, coverageType:'', annualLimit:'',
  opdLimit:'', ipdLimit:'', copayPercent:'', coveragePercent:'', exclusions:'', notes:'', status:'ACTIVE'
};

export default function InsurancePlans() {
  const [plans, setPlans]     = useState([]);
  const [payers, setPayers]   = useState([]);
  const [showForm, setShow]   = useState(false);
  const [form, setForm]       = useState(empty);
  const [editId, setEditId]   = useState(null);
  const [search, setSearch]   = useState('');
  const [filterPayer, setFilterPayer] = useState('ALL');
  const [error, setError]     = useState('');
  const [saving, setSaving]   = useState(false);

  useEffect(() => { load(); loadPayers(); }, []);

  async function load() {
    try { setPlans((await api.get('/insurance-plans')).data); } catch {}
  }
  async function loadPayers() {
    try { setPayers((await api.get('/payers/active')).data); } catch {}
  }

  function openNew()  { setForm(empty); setEditId(null); setError(''); setShow(true); }
  function openEdit(p) {
    setForm({
      planCode: p.planCode||'', planName: p.planName||'',
      payer: { id: p.payer?.id||'' },
      coverageType: p.coverageType||'',
      annualLimit: p.annualLimit??'', opdLimit: p.opdLimit??'', ipdLimit: p.ipdLimit??'',
      copayPercent: p.copayPercent??'', coveragePercent: p.coveragePercent??'',
      exclusions: p.exclusions||'', notes: p.notes||'', status: p.status||'ACTIVE',
    });
    setEditId(p.id); setError(''); setShow(true);
  }

  function set(f, v) { setForm(x => ({ ...x, [f]: v })); }
  function num(v) { return v === '' ? null : Number(v); }

  async function save() {
    if (!form.planCode.trim()) return setError('Plan Code is required');
    if (!form.planName.trim()) return setError('Plan Name is required');
    if (!form.payer?.id)       return setError('Payer is required');
    setSaving(true); setError('');
    try {
      const payload = { ...form,
        payer: { id: Number(form.payer.id) },
        annualLimit: num(form.annualLimit), opdLimit: num(form.opdLimit), ipdLimit: num(form.ipdLimit),
        copayPercent: num(form.copayPercent), coveragePercent: num(form.coveragePercent) };
      if (editId) await api.put(`/insurance-plans/${editId}`, payload);
      else        await api.post('/insurance-plans', payload);
      setShow(false); load();
    } catch (e) { setError(e.response?.data || 'Failed to save'); }
    finally { setSaving(false); }
  }

  const filtered = plans.filter(p => {
    const ms = !search || p.planName?.toLowerCase().includes(search.toLowerCase()) || p.planCode?.toLowerCase().includes(search.toLowerCase());
    const mf = filterPayer === 'ALL' || String(p.payer?.id) === filterPayer;
    return ms && mf;
  });

  const active   = plans.filter(p => p.status === 'ACTIVE').length;
  const opdPlans = plans.filter(p => ['OUTPATIENT','BOTH'].includes(p.coverageType)).length;
  const ipdPlans = plans.filter(p => ['INPATIENT','BOTH'].includes(p.coverageType)).length;

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' }}>
      {/* Top bar */}
      <div style={{ display:'flex', alignItems:'center', gap:16, padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
        <div style={{ flex:1 }}>
          <h2 style={{ color:'#0f172a', fontSize:18, fontWeight:700, margin:'0 0 2px' }}>Insurance Plans Master</h2>
          <p style={{ color:'#64748b', fontSize:12, margin:0 }}>Manage insurance plans & coverage · {plans.length} total</p>
        </div>
        <input
          style={{ flex:1, maxWidth:280, background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 14px', color:'#0f172a', fontSize:13, outline:'none' }}
          placeholder="Search by plan name or code..."
          value={search} onChange={e => setSearch(e.target.value)}
        />
        <select
          style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 12px', color:'#0f172a', fontSize:13, outline:'none' }}
          value={filterPayer} onChange={e => setFilterPayer(e.target.value)}>
          <option value="ALL">All Payers</option>
          {payers.map(p => <option key={p.id} value={String(p.id)}>{p.payerName}</option>)}
        </select>
        <Can any={['MASTERS_CREATE']}><button style={s.btnPrimary} onClick={openNew}>+ Add Plan</button></Can>
      </div>

      {/* Stats strip */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, padding:'12px 20px', flexShrink:0 }}>
        {[
          { label:'Total Plans', value:plans.length, color:'#3b82f6', bg:'rgba(59,130,246,0.1)' },
          { label:'Active Plans', value:active, color:'#10b981', bg:'rgba(16,185,129,0.1)' },
          { label:'OPD / Both', value:opdPlans, color:'#8b5cf6', bg:'rgba(139,92,246,0.1)' },
          { label:'IPD / Both', value:ipdPlans, color:'#f59e0b', bg:'rgba(245,158,11,0.1)' },
        ].map(stat => (
          <div key={stat.label} style={{ background:'#fff', borderRadius:10, padding:'12px 16px', border:'1px solid #e2e8f0', display:'flex', alignItems:'center', gap:12, boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
            <div style={{ width:40, height:40, borderRadius:8, background:stat.bg, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
              <span style={{ color:stat.color, fontSize:12, fontWeight:700 }}>Ins</span>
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
        {showForm && (
          <div style={{ ...s.card, padding:24, marginBottom:16 }}>
            <div style={{ color:'#1e3a5f', fontSize:13, fontWeight:700, textTransform:'uppercase', letterSpacing:1, marginBottom:14 }}>
              {editId ? 'Edit Insurance Plan' : 'Add Insurance Plan'}
            </div>

            <div style={s.sectionLabel}>Plan Identification</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:14, marginBottom:14 }}>
              <div style={s.field}><label style={s.label}>Plan Code *</label>
                <input style={s.input} value={form.planCode} disabled={!!editId}
                  onChange={e => set('planCode', e.target.value.toUpperCase())} placeholder="e.g. INS001" /></div>
              <div style={s.field}><label style={s.label}>Plan Name *</label>
                <input style={s.input} value={form.planName}
                  onChange={e => set('planName', e.target.value)} placeholder="Insurance plan name" /></div>
              <div style={s.field}><label style={s.label}>Insurance Provider (Payer) *</label>
                <select style={s.select} value={form.payer?.id} onChange={e => set('payer', { id: e.target.value })}>
                  <option value="">Select Payer</option>
                  {payers.filter(p=>p.payerType==='INSURANCE').map(p => (
                    <option key={p.id} value={p.id}>{p.payerName}</option>
                  ))}
                  {payers.filter(p=>p.payerType!=='INSURANCE').length > 0 && (
                    <>
                      <option disabled>── Other Payers ──</option>
                      {payers.filter(p=>p.payerType!=='INSURANCE').map(p => (
                        <option key={p.id} value={p.id}>{p.payerName} ({p.payerType})</option>
                      ))}
                    </>
                  )}
                </select></div>
            </div>

            <div style={s.sectionLabel}>Coverage Details</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap:14, marginBottom:14 }}>
              <div style={s.field}><label style={s.label}>Coverage Type</label>
                <select style={s.select} value={form.coverageType} onChange={e => set('coverageType', e.target.value)}>
                  <option value="">Select Type</option>
                  {COVERAGE_TYPES.map(t => <option key={t}>{t}</option>)}
                </select></div>
              <div style={s.field}><label style={s.label}>Annual Limit</label>
                <input style={s.input} type="number" min="0" step="0.01" value={form.annualLimit}
                  onChange={e => set('annualLimit', e.target.value)} placeholder="Max per year" /></div>
              <div style={s.field}><label style={s.label}>OPD Limit</label>
                <input style={s.input} type="number" min="0" step="0.01" value={form.opdLimit}
                  onChange={e => set('opdLimit', e.target.value)} placeholder="Outpatient limit" /></div>
              <div style={s.field}><label style={s.label}>IPD Limit</label>
                <input style={s.input} type="number" min="0" step="0.01" value={form.ipdLimit}
                  onChange={e => set('ipdLimit', e.target.value)} placeholder="Inpatient limit" /></div>
            </div>

            <div style={s.sectionLabel}>Co-pay & Coverage Split</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:14, marginBottom:14 }}>
              <div style={s.field}><label style={s.label}>Coverage % (Insurance pays)</label>
                <input style={s.input} type="number" min="0" max="100" step="0.01" value={form.coveragePercent}
                  onChange={e => set('coveragePercent', e.target.value)} placeholder="e.g. 80" /></div>
              <div style={s.field}><label style={s.label}>Co-pay % (Patient pays)</label>
                <input style={s.input} type="number" min="0" max="100" step="0.01" value={form.copayPercent}
                  onChange={e => set('copayPercent', e.target.value)} placeholder="e.g. 20" /></div>
              <div style={s.field}><label style={s.label}>Status</label>
                <select style={s.select} value={form.status} onChange={e => set('status', e.target.value)}>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select></div>
            </div>

            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
              <div style={s.field}><label style={s.label}>Exclusions</label>
                <textarea style={s.textarea} value={form.exclusions}
                  onChange={e => set('exclusions', e.target.value)} placeholder="List what is NOT covered..." /></div>
              <div style={s.field}><label style={s.label}>Notes / Remarks</label>
                <textarea style={s.textarea} value={form.notes}
                  onChange={e => set('notes', e.target.value)} placeholder="Additional terms, conditions..." /></div>
            </div>

            {error && <div style={{ color:'#dc2626', fontSize:13, marginTop:8 }}>{error}</div>}
            <div style={{ display:'flex', gap:10, marginTop:20, justifyContent:'flex-end' }}>
              <button style={s.btnSec} onClick={() => setShow(false)}>Cancel</button>
              <button style={s.btnSave} onClick={save} disabled={saving}>{saving ? 'Saving...' : editId ? 'Update Plan' : 'Save Plan'}</button>
            </div>
          </div>
        )}

        <div style={s.card}>
          <table style={s.table}>
            <thead>
              <tr>
                <th style={s.th}>Plan Code</th><th style={s.th}>Plan Name</th><th style={s.th}>Payer</th>
                <th style={s.th}>Coverage</th><th style={s.th}>Annual Limit</th>
                <th style={s.th}>Coverage %</th><th style={s.th}>Co-pay %</th>
                <th style={s.th}>Status</th><th style={s.th}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={9} style={{ ...s.td, textAlign:'center', color:'#6b7280' }}>No insurance plans found</td></tr>
              ) : filtered.map(p => (
                <tr key={p.id}>
                  <td style={s.td}><span style={{ fontFamily:'monospace', color:'#1e3a5f' }}>{p.planCode}</span></td>
                  <td style={s.td}><div style={{ fontWeight:600 }}>{p.planName}</div></td>
                  <td style={s.td}>{p.payer?.payerName || '—'}</td>
                  <td style={s.td}>{p.coverageType || '—'}</td>
                  <td style={s.td}>{p.annualLimit != null ? `₹${Number(p.annualLimit).toLocaleString()}` : '—'}</td>
                  <td style={s.td}>{p.coveragePercent != null ? `${p.coveragePercent}%` : '—'}</td>
                  <td style={s.td}>{p.copayPercent != null ? `${p.copayPercent}%` : '—'}</td>
                  <td style={s.td}><span style={s.badge(p.status)}>{p.status}</span></td>
                  <td style={s.td}><Can any={['MASTERS_EDIT']}>
                    <button style={s.actionBtn} onClick={() => openEdit(p)}>Edit</button>
                    <button style={{ ...s.actionBtn, color: p.status==='ACTIVE'?'#f87171':'#10b981' }}
                      onClick={async () => { await api.put(`/insurance-plans/${p.id}`, { ...p, payer:{id:p.payer?.id}, status: p.status==='ACTIVE'?'INACTIVE':'ACTIVE' }); load(); }}>
                      {p.status==='ACTIVE'?'Deactivate':'Activate'}
                    </button>
                  </Can></td>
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
  btnPrimary:{ background:'#1e3a5f', color:'#fff', border:'none', borderRadius:8, padding:'10px 20px', fontSize:14, fontWeight:600, cursor:'pointer' },btnSave:{ background:'#0d9488', color:'#fff', border:'none', borderRadius:8, padding:'10px 20px', fontSize:14, fontWeight:600, cursor:'pointer' },
  btnSec:{ background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 18px', fontSize:14, cursor:'pointer' },
  card:{ background:'#ffffff', borderRadius:12, border:'1px solid #e2e8f0', overflow:'hidden', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  sectionLabel:{ color:'#64748b', fontSize:12, fontWeight:600, marginBottom:10 },
  field:{ display:'flex', flexDirection:'column', gap:4 },
  label:{ color:'#64748b', fontSize:12, fontWeight:500 },
  input:{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:6, padding:'8px 10px', color:'#0f172a', fontSize:14, outline:'none' },
  select:{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:6, padding:'8px 10px', color:'#0f172a', fontSize:14, outline:'none' },
  textarea:{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:6, padding:'8px 10px', color:'#0f172a', fontSize:14, outline:'none', resize:'vertical', minHeight:70 },
  table:{ width:'100%', borderCollapse:'collapse' },
  th:{ textAlign:'left', color:'#374151', fontSize:11, fontWeight:600, padding:'10px 12px', borderBottom:'1px solid #e2e8f0', textTransform:'uppercase', background:'#f8fafc' },
  td:{ color:'#1e293b', fontSize:13, padding:'12px 12px', borderBottom:'1px solid #e2e8f0' },
  badge:(status) => ({ display:'inline-block', padding:'2px 10px', borderRadius:20, fontSize:12, fontWeight:600,
    background: status==='ACTIVE'?'rgba(16,185,129,0.12)':'rgba(239,68,68,0.12)', color: status==='ACTIVE'?'#059669':'#dc2626' }),
  actionBtn:{ background:'transparent', color:'#1e3a5f', border:'none', fontSize:13, cursor:'pointer', padding:'2px 8px' },
};
