import { useState, useEffect, useCallback } from 'react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

const TABS = [
  { key: 'history',   label: 'History' },
  { key: 'exam',      label: 'Examination' },
  { key: 'diagnosis', label: 'Diagnosis' },
  { key: 'treatment', label: 'Treatment & Rx' },
];

const empty = () => ({
  subjective: '', pastMedicalHistory: '', familyHistory: '', surgicalHistory: '',
  objective: '', assessment: '', icd10Code: '', diagnosisDescription: '',
  plan: '', prescription: '', advice: '', followUpDate: '',
});

export default function OPD() {
  const { user } = useAuth();
  const isAdmin  = user?.role === 'ADMIN';

  const [view, setView]         = useState('queue');   // 'queue' | 'consult'
  const [queue, setQueue]       = useState([]);
  const [loading, setLoading]   = useState(false);
  const [selected, setSelected] = useState(null);      // appointment
  const [vitals, setVitals]     = useState(null);
  const [history, setHistory]   = useState([]);
  const [form, setForm]         = useState(empty());
  const [tab, setTab]           = useState('history');
  const [saving, setSaving]     = useState(false);
  const [saved, setSaved]       = useState(false);
  const [isDraft, setIsDraft]   = useState(true);
  const [filter, setFilter]     = useState('IN_PROGRESS');

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/consultations/queue');
      setQueue(Array.isArray(res.data) ? res.data : []);
    } catch { setQueue([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  const openConsult = async (appt) => {
    setSelected(appt);
    setForm(empty());
    setVitals(null);
    setHistory([]);
    setSaved(false);
    setTab('history');

    // Load in parallel: existing consultation, latest vitals, patient history
    const [consultRes, vitalsRes, historyRes] = await Promise.allSettled([
      api.get(`/consultations/appointment/${appt.id}`),
      api.get(`/consultations/patient/${appt.patient.id}/vitals`),
      api.get(`/consultations/patient/${appt.patient.id}/history`),
    ]);

    if (consultRes.status === 'fulfilled') {
      const c = consultRes.value.data;
      setForm({
        subjective:          c.subjective          || '',
        pastMedicalHistory:  c.pastMedicalHistory  || '',
        familyHistory:       c.familyHistory        || '',
        surgicalHistory:     c.surgicalHistory      || '',
        objective:           c.objective            || '',
        assessment:          c.assessment           || '',
        icd10Code:           c.icd10Code            || '',
        diagnosisDescription:c.diagnosisDescription || '',
        plan:                c.plan                 || '',
        prescription:        c.prescription         || '',
        advice:              c.advice               || '',
        followUpDate:        c.followUpDate         || '',
      });
      setIsDraft(c.status === 'DRAFT');
    }

    if (vitalsRes.status === 'fulfilled') setVitals(vitalsRes.value.data);
    if (historyRes.status === 'fulfilled') setHistory(historyRes.value.data || []);

    setView('consult');
  };

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const saveConsult = async (status) => {
    if (!selected) return;
    setSaving(true);
    try {
      await api.post('/consultations', {
        ...form,
        patientId:     selected.patient.id,
        appointmentId: selected.id,
        status,
      });
      setSaved(true);
      setIsDraft(status === 'DRAFT');
      if (status === 'COMPLETED') {
        await loadQueue();
        setTimeout(() => { setView('queue'); setSaved(false); }, 1500);
      }
    } catch (e) {
      alert('Save failed: ' + (e.response?.data || e.message));
    } finally { setSaving(false); }
  };

  const stats = {
    IN_PROGRESS: queue.filter(a => a.status === 'IN_PROGRESS').length,
    CHECKED_IN:  queue.filter(a => a.status === 'CHECKED_IN').length,
    COMPLETED:   queue.filter(a => a.status === 'COMPLETED').length,
  };

  const filtered = filter === 'ALL' ? queue : queue.filter(a => a.status === filter);

  // ── CONSULTATION VIEW ────────────────────────────────────────────────────
  if (view === 'consult' && selected) {
    const p = selected.patient;
    const age = p.dateOfBirth
      ? Math.floor((Date.now() - new Date(p.dateOfBirth)) / 31557600000)
      : '?';

    return (
      <div style={s.page}>
        {/* ── Top bar ── */}
        <div style={s.topBar}>
          <div>
            <button onClick={() => setView('queue')} style={s.back}>← Back to Queue</button>
            <h2 style={s.title}>OPD Consultation</h2>
          </div>
          <div style={s.saveRow}>
            {saved && <span style={s.savedMsg}>✓ Saved</span>}
            <button onClick={() => saveConsult('DRAFT')} disabled={saving} style={s.btnDraft}>
              {saving ? 'Saving...' : 'Save Draft'}
            </button>
            <button onClick={() => saveConsult('COMPLETED')} disabled={saving} style={s.btnComplete}>
              {saving ? '...' : 'Complete & Close'}
            </button>
          </div>
        </div>

        {/* ── Patient banner ── */}
        <div style={s.patientBanner}>
          <div style={s.patientLeft}>
            <div style={s.avatar}>{p.firstName?.[0]}{p.lastName?.[0]}</div>
            <div>
              <div style={s.patientName}>{p.title} {p.firstName} {p.middleName || ''} {p.lastName}</div>
              <div style={s.patientMeta}>
                <Tag color="#a78bfa">{p.mrn}</Tag>
                <Tag color="#60a5fa">{p.gender} · {age}y</Tag>
                {p.bloodGroup && <Tag color="#f87171">{p.bloodGroup}</Tag>}
                <Tag color="#34d399">Token #{selected.tokenNumber}</Tag>
                <Tag color="#f59e0b">{selected.appointmentNumber}</Tag>
              </div>
            </div>
          </div>
          <div style={s.patientRight}>
            <div style={s.infoLine}>Dr. {selected.doctor?.firstName} {selected.doctor?.lastName}</div>
            <div style={s.infoLine}>{selected.department?.name}</div>
            <div style={s.infoLine}>{selected.visitType} · {selected.priority}</div>
            {selected.reasonForVisit && <div style={{ ...s.infoLine, color:'#fbbf24' }}>"{selected.reasonForVisit}"</div>}
          </div>
        </div>

        {/* ── Vitals strip ── */}
        {vitals && (
          <div style={s.vitalsStrip}>
            <span style={s.vitalsLabel}>Latest Vitals</span>
            {vitals.temperature  && <VChip label="Temp"   val={`${vitals.temperature}°C`}  warn={vitals.temperature > 38 || vitals.temperature < 36} />}
            {vitals.pulseRate    && <VChip label="Pulse"  val={`${vitals.pulseRate} bpm`}   warn={vitals.pulseRate > 100 || vitals.pulseRate < 60} />}
            {vitals.bloodPressure && <VChip label="BP"    val={vitals.bloodPressure} />}
            {vitals.spo2         && <VChip label="SpO2"  val={`${vitals.spo2}%`}            warn={vitals.spo2 < 95} />}
            {vitals.respirationRate && <VChip label="RR" val={`${vitals.respirationRate}/min`} />}
            {vitals.bloodSugar   && <VChip label="Sugar" val={`${vitals.bloodSugar} mg/dL`} warn={vitals.bloodSugar > 140} />}
            {vitals.bmi          && <VChip label="BMI"   val={vitals.bmi} />}
            {vitals.painScore != null && <VChip label="Pain" val={`${vitals.painScore}/10`} warn={vitals.painScore >= 7} />}
            {vitals.chiefComplaint && (
              <span style={s.complaint}>Chief Complaint: <strong>{vitals.chiefComplaint}</strong></span>
            )}
            {vitals.riskAssessment && vitals.riskAssessment !== 'LOW' && (
              <span style={{ ...s.riskTag, background: vitals.riskAssessment === 'CRITICAL' ? '#ef444433' : '#f5930033',
                             color: vitals.riskAssessment === 'CRITICAL' ? '#ef4444' : '#f59e0b' }}>
                ⚠ {vitals.riskAssessment} RISK
              </span>
            )}
          </div>
        )}

        {/* ── Tabs ── */}
        <div style={s.tabRow}>
          {TABS.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              style={{ ...s.tabBtn, borderBottom: tab === t.key ? '2px solid #3b82f6' : '2px solid transparent',
                       color: tab === t.key ? '#3b82f6' : '#6b7280' }}>
              {t.label}
            </button>
          ))}
        </div>

        {/* ── Tab content ── */}
        <div style={s.tabContent}>

          {/* HISTORY TAB */}
          {tab === 'history' && (
            <div style={s.tabGrid}>
              <div style={s.col2}>
                <TArea label="Chief Complaint / Presenting Illness"
                  value={form.subjective} onChange={v => set('subjective', v)} rows={5}
                  placeholder="Describe the patient's current complaints and history of present illness..." />
                <div style={s.row2}>
                  <TArea label="Past Medical History" value={form.pastMedicalHistory}
                    onChange={v => set('pastMedicalHistory', v)} rows={4}
                    placeholder="Hypertension, Diabetes, previous illnesses..." />
                  <TArea label="Family History" value={form.familyHistory}
                    onChange={v => set('familyHistory', v)} rows={4}
                    placeholder="Family history of relevant conditions..." />
                </div>
                <TArea label="Surgical / Hospitalization History" value={form.surgicalHistory}
                  onChange={v => set('surgicalHistory', v)} rows={3}
                  placeholder="Previous surgeries, hospitalizations..." />
              </div>

              {/* Previous visits */}
              <div style={s.historyPanel}>
                <div style={s.historyTitle}>Previous Visits ({history.length})</div>
                {history.length === 0
                  ? <div style={s.historyEmpty}>No previous visits on record</div>
                  : history.map((h, i) => (
                    <div key={h.id} style={s.historyCard}>
                      <div style={s.historyCardTop}>
                        <span style={s.historyDate}>
                          {h.consultedAt ? new Date(h.consultedAt).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' }) : '—'}
                        </span>
                        <span style={{ ...s.historyStatus, color: h.status === 'COMPLETED' ? '#22c55e' : '#f59e0b' }}>
                          {h.status}
                        </span>
                      </div>
                      {h.diagnosisDescription && <div style={s.historyDx}>Dx: {h.diagnosisDescription}</div>}
                      {h.icd10Code && <div style={s.historyIcd}>ICD10: {h.icd10Code}</div>}
                      {h.subjective && (
                        <div style={s.historyComplaint}>
                          {h.subjective.length > 100 ? h.subjective.slice(0, 100) + '…' : h.subjective}
                        </div>
                      )}
                      {h.prescription && (
                        <div style={s.historyRx}>💊 {h.prescription.length > 80 ? h.prescription.slice(0, 80) + '…' : h.prescription}</div>
                      )}
                    </div>
                  ))
                }
              </div>
            </div>
          )}

          {/* EXAMINATION TAB */}
          {tab === 'exam' && (
            <div style={s.singleCol}>
              <TArea label="General Examination" value={form.objective} onChange={v => set('objective', v)} rows={4}
                placeholder="General appearance, built, nourishment, consciousness, pallor, icterus, cyanosis, clubbing, edema, lymph nodes..." />
              <TArea label="Systemic Examination / Findings" value={form.assessment} onChange={v => set('assessment', v)} rows={6}
                placeholder="CVS, RS, P/A, CNS findings. Describe all system-wise examination findings..." />
            </div>
          )}

          {/* DIAGNOSIS TAB */}
          {tab === 'diagnosis' && (
            <div style={s.singleCol}>
              <div style={s.row2}>
                <Field label="ICD-10 Code" value={form.icd10Code} onChange={v => set('icd10Code', v)}
                  placeholder="e.g. J06.9" />
                <Field label="Diagnosis Description" value={form.diagnosisDescription}
                  onChange={v => set('diagnosisDescription', v)} placeholder="e.g. Acute Upper Respiratory Tract Infection" />
              </div>
              <TArea label="Detailed Diagnosis / Clinical Notes" value={form.plan} onChange={v => set('plan', v)} rows={6}
                placeholder="Elaborate the diagnosis, differential diagnosis considered, rationale for final diagnosis..." />
            </div>
          )}

          {/* TREATMENT TAB */}
          {tab === 'treatment' && (
            <div style={s.singleCol}>
              <TArea label="Prescription" value={form.prescription} onChange={v => set('prescription', v)} rows={7}
                placeholder={`Tab. Paracetamol 500mg - 1 tablet TID × 5 days\nSyr. Amoxicillin 250mg/5ml - 10ml BD × 7 days\n...`} />
              <TArea label="Treatment Plan / Procedures Advised" value={form.treatmentPlan}
                onChange={v => set('treatmentPlan', v)} rows={4}
                placeholder="Lab tests ordered, radiology, procedures, referrals..." />
              <div style={s.row2}>
                <TArea label="Advice / Instructions" value={form.advice} onChange={v => set('advice', v)} rows={3}
                  placeholder="Rest, diet, lifestyle advice, precautions..." />
                <div>
                  <Field label="Follow-Up Date" value={form.followUpDate}
                    onChange={v => set('followUpDate', v)} type="date" />
                  <div style={{ marginTop: 16, background:'#1a1d27', borderRadius:8, padding:16, border:'1px solid #374151' }}>
                    <div style={{ color:'#9ca3af', fontSize:11, marginBottom:8, textTransform:'uppercase', letterSpacing:0.5 }}>Quick Actions</div>
                    {['Order Lab Test', 'Order Radiology', 'Admit Patient'].map(action => (
                      <button key={action} style={s.quickBtn}>{action}</button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── QUEUE VIEW ────────────────────────────────────────────────────────────
  return (
    <div style={s.page}>
      <div style={s.topBar}>
        <div>
          <h2 style={s.title}>OPD Consultation</h2>
          <p style={s.sub}>
            {isAdmin ? 'All doctors — today\'s patient queue' : 'Your patient queue for today'}
          </p>
        </div>
        <button onClick={loadQueue} style={s.btnRefresh} disabled={loading}>
          {loading ? 'Loading...' : '↻ Refresh'}
        </button>
      </div>

      {/* Stats */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:10, marginBottom:16 }}>
        {[
          { label:'Ready for Consultation', key:'IN_PROGRESS', color:'#f59e0b' },
          { label:'Checked In / Waiting',   key:'CHECKED_IN',  color:'#3b82f6' },
          { label:'Completed Today',         key:'COMPLETED',   color:'#22c55e' },
        ].map(({ label, key, color }) => (
          <div key={key} onClick={() => setFilter(filter === key ? 'ALL' : key)}
            style={{ background:'#1f2937', borderRadius:8, padding:'10px 12px', cursor:'pointer',
                     border:`1px solid ${filter === key ? color : 'transparent'}` }}>
            <div style={{ color:'#6b7280', fontSize:10, marginBottom:2 }}>{label.toUpperCase()}</div>
            <div style={{ color, fontSize:20, fontWeight:700 }}>{stats[key]}</div>
          </div>
        ))}
      </div>

      {/* Queue table */}
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead>
            <tr>
              {['Token','Patient','MRN','Doctor','Dept','Visit Type','Appt No.','Status','Action'].map(h => (
                <th key={h} style={s.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={9} style={s.empty}>
                {loading ? 'Loading...' : filter === 'IN_PROGRESS'
                  ? 'No patients ready for consultation. Patients appear here after Triage is complete.'
                  : 'No patients for this filter.'}
              </td></tr>
            ) : filtered.map(a => (
              <tr key={a.id} style={s.tr}>
                <td style={{ ...s.td, fontWeight:700, color:'#f59e0b', fontSize:18 }}>{a.tokenNumber || '—'}</td>
                <td style={s.td}>
                  <div style={{ fontWeight:600, color:'#f9fafb' }}>{a.patient?.firstName} {a.patient?.lastName}</div>
                  <div style={{ fontSize:12, color:'#6b7280' }}>{a.patient?.gender} · {a.patient?.phone}</div>
                </td>
                <td style={{ ...s.td, fontFamily:'monospace', color:'#a78bfa' }}>{a.patient?.mrn}</td>
                <td style={s.td}>Dr. {a.doctor?.firstName} {a.doctor?.lastName}</td>
                <td style={s.td}>{a.department?.name || '—'}</td>
                <td style={s.td}>{a.visitType || 'OPD'}</td>
                <td style={{ ...s.td, fontFamily:'monospace', color:'#60a5fa', fontSize:12 }}>{a.appointmentNumber}</td>
                <td style={s.td}><StatusBadge status={a.status} /></td>
                <td style={s.td}>
                  <button onClick={() => openConsult(a)}
                    style={a.status === 'COMPLETED' ? s.btnView : s.btnConsult}>
                    {a.status === 'COMPLETED' ? 'View' : '▶ Consult'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────
function TArea({ label, value, onChange, rows, placeholder }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={s.label}>{label}</label>
      <textarea style={s.textarea} rows={rows} value={value} placeholder={placeholder}
        onChange={e => onChange(e.target.value)} />
    </div>
  );
}

function Field({ label, value, onChange, placeholder, type = 'text' }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={s.label}>{label}</label>
      <input style={s.input} type={type} value={value} placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
        {...(type === 'date' ? { colorScheme: 'dark' } : {})} />
    </div>
  );
}

function Tag({ color, children }) {
  return (
    <span style={{ background: color + '22', color, padding:'2px 8px', borderRadius:12,
                   fontSize:12, fontWeight:600 }}>{children}</span>
  );
}

function VChip({ label, val, warn }) {
  return (
    <span style={{ background: warn ? '#ef444422' : '#1f2937', border:`1px solid ${warn ? '#ef4444' : '#374151'}`,
                   color: warn ? '#ef4444' : '#d1d5db', padding:'3px 10px', borderRadius:8, fontSize:12 }}>
      <span style={{ color:'#6b7280', marginRight:4 }}>{label}:</span>{val}
      {warn && ' ⚠'}
    </span>
  );
}

function StatusBadge({ status }) {
  const m = {
    CHECKED_IN:  { label:'Checked In',  bg:'#1e3a5f', color:'#60a5fa' },
    IN_PROGRESS: { label:'In Progress', bg:'#3a2e1a', color:'#f59e0b' },
    COMPLETED:   { label:'Completed',   bg:'#1a3a2a', color:'#34d399' },
  }[status] || { label: status, bg:'#252836', color:'#9ca3af' };
  return <span style={{ background:m.bg, color:m.color, padding:'3px 10px', borderRadius:20, fontSize:12, fontWeight:600 }}>{m.label}</span>;
}

const s = {
  page:         { padding: 24 },
  topBar:       { display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:20 },
  title:        { color:'#f9fafb', fontSize:22, fontWeight:700, margin:'0 0 4px' },
  sub:          { color:'#9ca3af', fontSize:14, margin:0 },
  back:         { background:'none', border:'none', color:'#60a5fa', cursor:'pointer', fontSize:14, padding:'0 0 4px', display:'block' },
  saveRow:      { display:'flex', gap:10, alignItems:'center' },
  savedMsg:     { color:'#22c55e', fontSize:13, fontWeight:600 },
  btnDraft:     { background:'#374151', border:'none', color:'#f9fafb', padding:'9px 20px', borderRadius:8, cursor:'pointer', fontSize:14 },
  btnComplete:  { background:'#22c55e', border:'none', color:'#fff', padding:'9px 20px', borderRadius:8, cursor:'pointer', fontSize:14, fontWeight:700 },
  btnRefresh:   { background:'#252836', border:'1px solid #374151', color:'#9ca3af', padding:'8px 16px', borderRadius:8, cursor:'pointer', fontSize:14 },

  patientBanner:{ background:'#1a1d27', border:'1px solid #374151', borderRadius:12, padding:'16px 20px',
                  display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:12 },
  patientLeft:  { display:'flex', gap:14, alignItems:'flex-start' },
  avatar:       { width:48, height:48, borderRadius:24, background:'#3b82f622', color:'#3b82f6',
                  display:'flex', alignItems:'center', justifyContent:'center', fontSize:18, fontWeight:700, flexShrink:0 },
  patientName:  { color:'#f9fafb', fontSize:18, fontWeight:700, marginBottom:6 },
  patientMeta:  { display:'flex', gap:6, flexWrap:'wrap' },
  patientRight: { textAlign:'right' },
  infoLine:     { color:'#9ca3af', fontSize:13, marginBottom:3 },

  vitalsStrip:  { background:'#1f2937', border:'1px solid #374151', borderRadius:10, padding:'10px 16px',
                  display:'flex', gap:8, alignItems:'center', flexWrap:'wrap', marginBottom:12 },
  vitalsLabel:  { color:'#6b7280', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:0.5, marginRight:4 },
  complaint:    { color:'#d1d5db', fontSize:12, marginLeft:4 },
  riskTag:      { padding:'3px 10px', borderRadius:8, fontSize:12, fontWeight:700 },

  tabRow:       { display:'flex', borderBottom:'1px solid #374151', marginBottom:16 },
  tabBtn:       { background:'none', border:'none', padding:'10px 20px', cursor:'pointer', fontSize:14, fontWeight:600, transition:'color .15s' },
  tabContent:   { },

  tabGrid:      { display:'grid', gridTemplateColumns:'1fr 300px', gap:16 },
  col2:         { display:'flex', flexDirection:'column' },
  singleCol:    { maxWidth: 900 },
  row2:         { display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 },

  historyPanel: { background:'#1a1d27', border:'1px solid #374151', borderRadius:10, padding:16, overflowY:'auto', maxHeight:600 },
  historyTitle: { color:'#f9fafb', fontSize:14, fontWeight:700, marginBottom:12, paddingBottom:8, borderBottom:'1px solid #374151' },
  historyEmpty: { color:'#6b7280', fontSize:13, textAlign:'center', padding:24 },
  historyCard:  { background:'#252836', borderRadius:8, padding:12, marginBottom:10, border:'1px solid #374151' },
  historyCardTop:{ display:'flex', justifyContent:'space-between', marginBottom:4 },
  historyDate:  { color:'#60a5fa', fontSize:12, fontWeight:600 },
  historyStatus:{ fontSize:11, fontWeight:600 },
  historyDx:    { color:'#f9fafb', fontSize:13, fontWeight:600, marginBottom:2 },
  historyIcd:   { color:'#a78bfa', fontSize:11, fontFamily:'monospace', marginBottom:4 },
  historyComplaint:{ color:'#9ca3af', fontSize:12, marginBottom:4 },
  historyRx:    { color:'#34d399', fontSize:12 },

  label:        { display:'block', color:'#9ca3af', fontSize:11, marginBottom:5, fontWeight:600, textTransform:'uppercase', letterSpacing:0.5 },
  input:        { width:'100%', background:'#1a1d27', border:'1px solid #374151', borderRadius:8,
                  padding:'10px 12px', color:'#f9fafb', fontSize:14, outline:'none', boxSizing:'border-box' },
  textarea:     { width:'100%', background:'#1a1d27', border:'1px solid #374151', borderRadius:8,
                  padding:'10px 12px', color:'#f9fafb', fontSize:14, outline:'none', resize:'vertical',
                  boxSizing:'border-box', fontFamily:'inherit', lineHeight:1.6 },

  tableWrap:    { background:'#1a1d27', borderRadius:12, overflow:'auto' },
  table:        { width:'100%', borderCollapse:'collapse' },
  th:           { padding:'12px 16px', textAlign:'left', color:'#6b7280', fontSize:11, fontWeight:600,
                  textTransform:'uppercase', letterSpacing:1, borderBottom:'1px solid #374151' },
  tr:           { borderBottom:'1px solid #1f2937' },
  td:           { padding:'12px 16px', color:'#d1d5db', fontSize:14, verticalAlign:'middle' },
  empty:        { textAlign:'center', color:'#6b7280', padding:40, fontSize:14 },
  btnConsult:   { background:'#3b82f6', color:'#fff', border:'none', borderRadius:8, padding:'7px 16px', fontSize:13, fontWeight:600, cursor:'pointer' },
  btnView:      { background:'#374151', color:'#9ca3af', border:'none', borderRadius:8, padding:'7px 16px', fontSize:13, cursor:'pointer' },
  quickBtn:     { display:'block', width:'100%', background:'#252836', border:'1px solid #374151', color:'#d1d5db',
                  padding:'8px 12px', borderRadius:6, cursor:'pointer', fontSize:13, marginBottom:8, textAlign:'left' },
};
