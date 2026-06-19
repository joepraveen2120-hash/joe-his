import { useState, useEffect, useCallback } from 'react';
import api from '../../utils/api';

const RISK_OPTIONS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const PAIN_LABELS  = ['0','1','2','3','4','5','6','7','8','9','10'];

const PAIN_COLOR = (n) => {
  if (n <= 2) return '#22c55e';
  if (n <= 4) return '#84cc16';
  if (n <= 6) return '#f59e0b';
  if (n <= 8) return '#f97316';
  return '#ef4444';
};

const RISK_COLOR = { LOW:'#22c55e', MEDIUM:'#f59e0b', HIGH:'#f97316', CRITICAL:'#ef4444' };

const empty = () => ({
  height:'', weight:'', bmi:'',
  temperature:'', pulseRate:'', respirationRate:'',
  bloodPressure:'', spo2:'', painScore:'', bloodSugar:'',
  chiefComplaint:'', allergies:'', riskAssessment:'LOW',
});

export default function Triage() {
  const [view, setView]           = useState('queue');   // 'queue' | 'vitals'
  const [queue, setQueue]         = useState([]);
  const [selected, setSelected]   = useState(null);      // appointment object
  const [existing, setExisting]   = useState(null);      // existing vitals if any
  const [form, setForm]           = useState(empty());
  const [saving, setSaving]       = useState(false);
  const [saved, setSaved]         = useState(false);
  const [searchQ, setSearchQ]     = useState('');
  const [statusFilter, setStatusFilter] = useState('CHECKED_IN');

  const loadQueue = useCallback(async () => {
    try {
      const today = new Date().toISOString().split('T')[0];
      const res = await api.get(`/appointments?date=${today}`);
      setQueue(Array.isArray(res.data) ? res.data : []);
    } catch { setQueue([]); }
  }, []);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  const openVitals = async (appt) => {
    setSelected(appt);
    setForm(empty());
    setExisting(null);
    setSaved(false);
    try {
      const res = await api.get(`/vitals/appointment/${appt.id}`);
      if (res.data) {
        setExisting(res.data);
        setForm({
          height:           res.data.height          ?? '',
          weight:           res.data.weight          ?? '',
          bmi:              res.data.bmi             ?? '',
          temperature:      res.data.temperature     ?? '',
          pulseRate:        res.data.pulseRate        ?? '',
          respirationRate:  res.data.respirationRate  ?? '',
          bloodPressure:    res.data.bloodPressure    ?? '',
          spo2:             res.data.spo2             ?? '',
          painScore:        res.data.painScore        ?? '',
          bloodSugar:       res.data.bloodSugar       ?? '',
          chiefComplaint:   res.data.chiefComplaint   ?? '',
          allergies:        res.data.allergies        ?? '',
          riskAssessment:   res.data.riskAssessment   ?? 'LOW',
        });
      }
    } catch { /* no existing vitals */ }
    setView('vitals');
  };

  // Auto-calculate BMI when height/weight change
  const set = (k, v) => {
    setForm(f => {
      const next = { ...f, [k]: v };
      if ((k === 'height' || k === 'weight') && next.height && next.weight) {
        const h = parseFloat(next.height) / 100;
        const w = parseFloat(next.weight);
        if (h > 0) next.bmi = (w / (h * h)).toFixed(1);
      }
      return next;
    });
  };

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await api.post('/vitals', {
        ...form,
        patientId:     selected.patient.id,
        appointmentId: selected.id,
      });
      setSaved(true);
      await loadQueue();
      setTimeout(() => { setView('queue'); setSaved(false); }, 1800);
    } catch (e) {
      alert('Failed to save vitals: ' + (e.response?.data || e.message));
    } finally { setSaving(false); }
  };

  const bmiCategory = (bmi) => {
    const b = parseFloat(bmi);
    if (!b) return null;
    if (b < 18.5) return { label:'Underweight', color:'#60a5fa' };
    if (b < 25)   return { label:'Normal',      color:'#22c55e' };
    if (b < 30)   return { label:'Overweight',  color:'#f59e0b' };
    return              { label:'Obese',        color:'#ef4444' };
  };

  const filtered = queue.filter(a => {
    const matchStatus = statusFilter === 'ALL' || a.status === statusFilter;
    const q = searchQ.toLowerCase();
    const matchSearch = !q ||
      a.patient?.firstName?.toLowerCase().includes(q) ||
      a.patient?.lastName?.toLowerCase().includes(q)  ||
      a.patient?.mrn?.toLowerCase().includes(q)        ||
      a.appointmentNumber?.toLowerCase().includes(q)   ||
      a.tokenNumber?.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const stats = {
    CHECKED_IN:  queue.filter(a => a.status === 'CHECKED_IN').length,
    IN_PROGRESS: queue.filter(a => a.status === 'IN_PROGRESS').length,
    COMPLETED:   queue.filter(a => a.status === 'COMPLETED').length,
  };

  if (view === 'vitals' && selected) {
    const bmi = bmiCategory(form.bmi);
    const pain = form.painScore !== '' ? parseInt(form.painScore) : null;

    return (
      <div style={s.page}>
        {/* Header */}
        <div style={s.header}>
          <div>
            <button onClick={() => setView('queue')} style={s.back}>← Back to Queue</button>
            <h2 style={s.title}>Triage / Vitals Entry</h2>
            <p style={s.sub}>
              {selected.patient.firstName} {selected.patient.lastName}
              <span style={s.mrnBadge}>MRN: {selected.patient.mrn}</span>
              <span style={s.tokenBadge}>Token #{selected.tokenNumber}</span>
              <span style={{ ...s.statusDot, background: selected.status === 'IN_PROGRESS' ? '#f59e0b' : '#3b82f6' }}>
                {selected.status.replace('_', ' ')}
              </span>
            </p>
          </div>
          <div style={{ textAlign:'right' }}>
            <div style={s.apptInfo}>Appt: <strong>{selected.appointmentNumber}</strong></div>
            <div style={s.apptInfo}>Dr. {selected.doctor?.firstName} {selected.doctor?.lastName}</div>
            <div style={s.apptInfo}>{selected.department?.name}</div>
          </div>
        </div>

        {saved && (
          <div style={s.successBanner}>
            Vitals saved successfully! Appointment moved to IN PROGRESS. Redirecting...
          </div>
        )}

        {existing && !saved && (
          <div style={s.infoBanner}>
            Previous vitals found — updating existing record.
          </div>
        )}

        <div style={s.formGrid}>
          {/* ── ANTHROPOMETRICS ── */}
          <Section title="Anthropometrics">
            <div style={s.row3}>
              <Field label="Height (cm)" value={form.height} onChange={v => set('height', v)} type="number" placeholder="e.g. 170" />
              <Field label="Weight (kg)" value={form.weight} onChange={v => set('weight', v)} type="number" placeholder="e.g. 70" />
              <div>
                <Field label="BMI" value={form.bmi} onChange={v => set('bmi', v)} type="number" placeholder="Auto-calculated" />
                {bmi && <span style={{ ...s.bmiBadge, background: bmi.color + '22', color: bmi.color }}>{bmi.label}</span>}
              </div>
            </div>
          </Section>

          {/* ── VITAL SIGNS ── */}
          <Section title="Vital Signs">
            <div style={s.row3}>
              <Field label="Temperature (°C)" value={form.temperature} onChange={v => set('temperature', v)} type="number" placeholder="e.g. 37.0" />
              <Field label="Pulse Rate (bpm)"  value={form.pulseRate}   onChange={v => set('pulseRate', v)}   type="number" placeholder="e.g. 72" />
              <Field label="Respiration Rate (breaths/min)" value={form.respirationRate} onChange={v => set('respirationRate', v)} type="number" placeholder="e.g. 16" />
            </div>
            <div style={s.row3}>
              <Field label="Blood Pressure (mmHg)" value={form.bloodPressure} onChange={v => set('bloodPressure', v)} placeholder="e.g. 120/80" />
              <Field label="SpO2 (%)"       value={form.spo2}       onChange={v => set('spo2', v)}       type="number" placeholder="e.g. 98" />
              <Field label="Blood Sugar (mg/dL)" value={form.bloodSugar} onChange={v => set('bloodSugar', v)} type="number" placeholder="e.g. 110" />
            </div>
          </Section>

          {/* ── PAIN SCORE ── */}
          <Section title="Pain Assessment">
            <div style={{ marginBottom: 8 }}>
              <label style={s.label}>Pain Score (0 = No Pain, 10 = Worst)</label>
              <div style={s.painRow}>
                {PAIN_LABELS.map(n => {
                  const num = parseInt(n);
                  const active = pain === num;
                  return (
                    <button key={n} onClick={() => set('painScore', n)}
                      style={{ ...s.painBtn, background: active ? PAIN_COLOR(num) : '#252836',
                               color: active ? '#fff' : '#9ca3af',
                               border: active ? `2px solid ${PAIN_COLOR(num)}` : '2px solid #374151',
                               transform: active ? 'scale(1.15)' : 'scale(1)' }}>
                      {n}
                    </button>
                  );
                })}
              </div>
              {pain !== null && (
                <div style={{ marginTop: 6, fontSize: 13, color: PAIN_COLOR(pain), fontWeight: 600 }}>
                  {pain === 0 ? 'No Pain' : pain <= 3 ? 'Mild' : pain <= 6 ? 'Moderate' : pain <= 8 ? 'Severe' : 'Unbearable'}
                </div>
              )}
            </div>
          </Section>

          {/* ── CLINICAL ASSESSMENT ── */}
          <Section title="Clinical Assessment">
            <div style={s.row2}>
              <div>
                <label style={s.label}>Chief Complaint</label>
                <textarea style={s.textarea} rows={3} placeholder="Describe the patient's main complaint..."
                  value={form.chiefComplaint} onChange={e => set('chiefComplaint', e.target.value)} />
              </div>
              <div>
                <label style={s.label}>Known Allergies</label>
                <textarea style={s.textarea} rows={3} placeholder="List any known allergies (NKDA if none)..."
                  value={form.allergies} onChange={e => set('allergies', e.target.value)} />
              </div>
            </div>
          </Section>

          {/* ── RISK ASSESSMENT ── */}
          <Section title="Risk Assessment">
            <div style={{ display:'flex', gap: 12 }}>
              {RISK_OPTIONS.map(r => (
                <button key={r} onClick={() => set('riskAssessment', r)}
                  style={{ ...s.riskBtn,
                    background: form.riskAssessment === r ? RISK_COLOR[r] + '33' : '#252836',
                    border: `2px solid ${form.riskAssessment === r ? RISK_COLOR[r] : '#374151'}`,
                    color:  form.riskAssessment === r ? RISK_COLOR[r] : '#9ca3af',
                    fontWeight: form.riskAssessment === r ? 700 : 400 }}>
                  <span style={{ fontSize: 18 }}>
                    {r === 'LOW' ? '🟢' : r === 'MEDIUM' ? '🟡' : r === 'HIGH' ? '🟠' : '🔴'}
                  </span>
                  {r}
                </button>
              ))}
            </div>
          </Section>
        </div>

        {/* ── VITALS SUMMARY CARD ── */}
        {(form.temperature || form.pulseRate || form.spo2 || form.bloodPressure) && (
          <div style={s.summaryCard}>
            <div style={s.summaryTitle}>Vitals Summary</div>
            <div style={s.summaryRow}>
              {form.temperature  && <Chip label="Temp"   value={`${form.temperature}°C`} warn={parseFloat(form.temperature) > 38 || parseFloat(form.temperature) < 36} />}
              {form.pulseRate    && <Chip label="Pulse"  value={`${form.pulseRate} bpm`}  warn={parseInt(form.pulseRate) > 100 || parseInt(form.pulseRate) < 60} />}
              {form.respirationRate && <Chip label="Resp" value={`${form.respirationRate}/min`} warn={parseInt(form.respirationRate) > 20 || parseInt(form.respirationRate) < 12} />}
              {form.bloodPressure && <Chip label="BP"    value={form.bloodPressure} />}
              {form.spo2         && <Chip label="SpO2"  value={`${form.spo2}%`}          warn={parseInt(form.spo2) < 95} />}
              {form.bloodSugar   && <Chip label="Sugar" value={`${form.bloodSugar} mg/dL`} warn={parseFloat(form.bloodSugar) > 140 || parseFloat(form.bloodSugar) < 70} />}
              {form.bmi          && bmi && <Chip label="BMI" value={`${form.bmi} (${bmi.label})`} />}
            </div>
          </div>
        )}

        {/* ── ACTIONS ── */}
        <div style={s.actions}>
          <button onClick={() => setView('queue')} style={s.btnCancel}>Cancel</button>
          <button onClick={save} disabled={saving || saved} style={{ ...s.btnSave, opacity: saving ? 0.7 : 1 }}>
            {saving ? 'Saving...' : saved ? 'Saved ✓' : 'Save & Send to Doctor'}
          </button>
        </div>
      </div>
    );
  }

  // ── QUEUE VIEW ──
  return (
    <div style={s.page}>
      <div style={s.header}>
        <div>
          <h2 style={s.title}>Triage / Vitals</h2>
          <p style={s.sub}>Capture patient vitals and assessment before doctor consultation</p>
        </div>
        <button onClick={loadQueue} style={s.btnRefresh}>↻ Refresh</button>
      </div>

      {/* Stats */}
      <div style={s.statsRow}>
        {[
          { label:'Waiting for Triage', key:'CHECKED_IN',  color:'#3b82f6', icon:'⏳' },
          { label:'In Progress',        key:'IN_PROGRESS', color:'#f59e0b', icon:'🔄' },
          { label:'Completed Today',    key:'COMPLETED',   color:'#22c55e', icon:'✅' },
        ].map(({ label, key, color, icon }) => (
          <button key={key} onClick={() => setStatusFilter(statusFilter === key ? 'ALL' : key)}
            style={{ ...s.statCard, borderColor: statusFilter === key ? color : 'transparent',
                     background: statusFilter === key ? color + '18' : '#1a1d27' }}>
            <div style={{ fontSize: 28 }}>{icon}</div>
            <div style={{ fontSize: 28, fontWeight: 800, color }}>{stats[key]}</div>
            <div style={{ fontSize: 12, color: '#9ca3af' }}>{label}</div>
          </button>
        ))}
      </div>

      {/* Search */}
      <div style={s.searchBar}>
        <input style={s.searchInput} placeholder="Search by patient name, MRN, token or appointment no..."
          value={searchQ} onChange={e => setSearchQ(e.target.value)} />
        {statusFilter !== 'ALL' && (
          <button onClick={() => setStatusFilter('ALL')} style={s.clearFilter}>
            Filter: {statusFilter.replace('_',' ')} ✕
          </button>
        )}
      </div>

      {/* Queue Table */}
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead>
            <tr>
              {['Token','Appointment No.','Patient','MRN','Doctor','Dept','Arrived','Status','Action'].map(h => (
                <th key={h} style={s.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={9} style={s.empty}>
                {statusFilter === 'CHECKED_IN' ? 'No patients waiting for triage' : 'No patients match this filter'}
              </td></tr>
            ) : filtered.map(a => {
              const hasvitals = a.status === 'IN_PROGRESS' || a.status === 'COMPLETED';
              return (
                <tr key={a.id} style={s.tr}>
                  <td style={{ ...s.td, fontWeight: 700, color:'#f59e0b', fontSize: 18 }}>{a.tokenNumber || '—'}</td>
                  <td style={{ ...s.td, color:'#60a5fa', fontFamily:'monospace' }}>{a.appointmentNumber}</td>
                  <td style={s.td}>
                    <div style={{ fontWeight: 600, color:'#f9fafb' }}>{a.patient?.firstName} {a.patient?.lastName}</div>
                    <div style={{ fontSize: 12, color:'#6b7280' }}>{a.patient?.gender} · {a.patient?.phone}</div>
                  </td>
                  <td style={{ ...s.td, fontFamily:'monospace', color:'#a78bfa' }}>{a.patient?.mrn}</td>
                  <td style={s.td}>Dr. {a.doctor?.firstName} {a.doctor?.lastName}</td>
                  <td style={s.td}>{a.department?.name || '—'}</td>
                  <td style={s.td}>{a.arrivalTime || '—'}</td>
                  <td style={s.td}><StatusBadge status={a.status} /></td>
                  <td style={s.td}>
                    {(a.status === 'CHECKED_IN' || a.status === 'IN_PROGRESS') ? (
                      <button onClick={() => openVitals(a)} style={s.btnCapture}>
                        {hasvitals ? '✏ Edit Vitals' : '+ Capture Vitals'}
                      </button>
                    ) : (
                      <button onClick={() => openVitals(a)} style={s.btnView}>View Vitals</button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div style={sx.section}>
      <div style={sx.sectionTitle}>{title}</div>
      {children}
    </div>
  );
}

function Field({ label, value, onChange, type = 'text', placeholder }) {
  return (
    <div>
      <label style={s.label}>{label}</label>
      <input style={s.input} type={type} value={value} placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
        step={type === 'number' ? 'any' : undefined} />
    </div>
  );
}

function Chip({ label, value, warn }) {
  return (
    <div style={{ ...s.chip, background: warn ? '#ef444422' : '#252836', border: `1px solid ${warn ? '#ef4444' : '#374151'}` }}>
      <div style={{ fontSize: 11, color:'#9ca3af' }}>{label}</div>
      <div style={{ fontSize: 15, fontWeight: 700, color: warn ? '#ef4444' : '#f9fafb' }}>{value}</div>
      {warn && <div style={{ fontSize: 10, color:'#ef4444' }}>⚠ Abnormal</div>}
    </div>
  );
}

function StatusBadge({ status }) {
  const map = {
    BOOKED:      { label:'Booked',      bg:'#1e3a5f', color:'#60a5fa' },
    CHECKED_IN:  { label:'Checked In',  bg:'#1e3a2a', color:'#22c55e' },
    IN_PROGRESS: { label:'In Progress', bg:'#3a2e1a', color:'#f59e0b' },
    COMPLETED:   { label:'Completed',   bg:'#1a3a2a', color:'#34d399' },
    CANCELLED:   { label:'Cancelled',   bg:'#3a1a1a', color:'#f87171' },
    NO_SHOW:     { label:'No Show',     bg:'#2a2a2a', color:'#9ca3af' },
  };
  const m = map[status] || { label: status, bg:'#252836', color:'#9ca3af' };
  return <span style={{ background: m.bg, color: m.color, padding:'3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>{m.label}</span>;
}

const s = {
  page:         { padding: 24, maxWidth: 1200, margin: '0 auto' },
  header:       { display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom: 24 },
  title:        { color:'#f9fafb', fontSize: 22, fontWeight: 700, margin:'0 0 4px' },
  sub:          { color:'#9ca3af', fontSize: 14, margin: 0 },
  back:         { background:'none', border:'none', color:'#60a5fa', cursor:'pointer', fontSize: 14, padding:'0 0 6px', display:'block' },
  mrnBadge:     { background:'#1e1b4b', color:'#a78bfa', padding:'2px 8px', borderRadius:12, fontSize:12, marginLeft:10, fontFamily:'monospace' },
  tokenBadge:   { background:'#1c2a1c', color:'#22c55e', padding:'2px 8px', borderRadius:12, fontSize:12, marginLeft:6, fontWeight:700 },
  statusDot:    { padding:'2px 8px', borderRadius:12, fontSize:12, marginLeft:6, color:'#fff', fontWeight:600 },
  apptInfo:     { color:'#9ca3af', fontSize:13, marginBottom:2 },
  statsRow:     { display:'flex', gap:16, marginBottom:24 },
  statCard:     { flex:1, background:'#1a1d27', border:'2px solid transparent', borderRadius:12, padding:'16px 20px',
                  textAlign:'center', cursor:'pointer', transition:'all .2s' },
  searchBar:    { display:'flex', gap:12, marginBottom:16, alignItems:'center' },
  searchInput:  { flex:1, background:'#252836', border:'1px solid #374151', borderRadius:8, padding:'10px 14px',
                  color:'#f9fafb', fontSize:14, outline:'none' },
  clearFilter:  { background:'#374151', border:'none', color:'#f9fafb', padding:'8px 14px', borderRadius:8, cursor:'pointer', fontSize:13 },
  tableWrap:    { background:'#1a1d27', borderRadius:12, overflow:'auto' },
  table:        { width:'100%', borderCollapse:'collapse' },
  th:           { padding:'12px 16px', textAlign:'left', color:'#6b7280', fontSize:12, fontWeight:600,
                  textTransform:'uppercase', letterSpacing:1, borderBottom:'1px solid #374151' },
  tr:           { borderBottom:'1px solid #1f2937' },
  td:           { padding:'12px 16px', color:'#d1d5db', fontSize:14, verticalAlign:'middle' },
  empty:        { textAlign:'center', color:'#6b7280', padding:40, fontSize:15 },
  btnCapture:   { background:'#3b82f6', color:'#fff', border:'none', borderRadius:8, padding:'7px 14px',
                  fontSize:13, fontWeight:600, cursor:'pointer' },
  btnView:      { background:'#374151', color:'#9ca3af', border:'none', borderRadius:8, padding:'7px 14px',
                  fontSize:13, cursor:'pointer' },
  btnRefresh:   { background:'#252836', border:'1px solid #374151', color:'#9ca3af', padding:'8px 16px',
                  borderRadius:8, cursor:'pointer', fontSize:14 },
  formGrid:     { display:'flex', flexDirection:'column', gap:16, marginBottom:20 },
  label:        { display:'block', color:'#9ca3af', fontSize:12, marginBottom:6, fontWeight:500, textTransform:'uppercase', letterSpacing:0.5 },
  input:        { width:'100%', background:'#1a1d27', border:'1px solid #374151', borderRadius:8,
                  padding:'10px 12px', color:'#f9fafb', fontSize:14, outline:'none', boxSizing:'border-box' },
  textarea:     { width:'100%', background:'#1a1d27', border:'1px solid #374151', borderRadius:8,
                  padding:'10px 12px', color:'#f9fafb', fontSize:14, outline:'none', resize:'vertical', boxSizing:'border-box', fontFamily:'inherit' },
  row3:         { display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:16, marginBottom:16 },
  row2:         { display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 },
  painRow:      { display:'flex', gap:8, marginTop:8 },
  painBtn:      { width:40, height:40, borderRadius:8, cursor:'pointer', fontSize:14, fontWeight:700, transition:'all .15s' },
  riskBtn:      { flex:1, padding:'12px 8px', borderRadius:10, cursor:'pointer', fontSize:14, display:'flex',
                  flexDirection:'column', alignItems:'center', gap:6, transition:'all .2s' },
  bmiBadge:     { display:'inline-block', marginTop:6, padding:'2px 10px', borderRadius:12, fontSize:12, fontWeight:600 },
  summaryCard:  { background:'#1a1d27', border:'1px solid #374151', borderRadius:12, padding:20, marginBottom:20 },
  summaryTitle: { color:'#9ca3af', fontSize:13, fontWeight:600, textTransform:'uppercase', letterSpacing:1, marginBottom:12 },
  summaryRow:   { display:'flex', gap:12, flexWrap:'wrap' },
  chip:         { padding:'10px 14px', borderRadius:10, minWidth:90, textAlign:'center' },
  actions:      { display:'flex', gap:12, justifyContent:'flex-end' },
  btnCancel:    { background:'#374151', border:'none', color:'#9ca3af', padding:'12px 24px', borderRadius:8, cursor:'pointer', fontSize:15 },
  btnSave:      { background:'#22c55e', border:'none', color:'#fff', padding:'12px 32px', borderRadius:8, cursor:'pointer', fontSize:15, fontWeight:700 },
  successBanner:{ background:'#14532d', border:'1px solid #22c55e', color:'#86efac', padding:'12px 20px',
                  borderRadius:8, marginBottom:16, fontSize:14, fontWeight:600 },
  infoBanner:   { background:'#1e3a5f', border:'1px solid #3b82f6', color:'#93c5fd', padding:'12px 20px',
                  borderRadius:8, marginBottom:16, fontSize:14 },
};

const sx = {
  section:      { background:'#1a1d27', border:'1px solid #374151', borderRadius:12, padding:20 },
  sectionTitle: { color:'#f9fafb', fontSize:15, fontWeight:700, marginBottom:16,
                  paddingBottom:10, borderBottom:'1px solid #374151' },
};
