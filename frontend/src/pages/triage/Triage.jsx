import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Sparkles, RefreshCw, AlertTriangle, Check, Pencil } from 'lucide-react';
import api from '../../utils/api';
import FilterPanel from '../../components/common/FilterPanel';

const RISK_OPTIONS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const PAIN_LABELS  = ['0','1','2','3','4','5','6','7','8','9','10'];

const PAIN_COLOR = (n) => {
  if (n <= 2) return '#0891b2';
  if (n <= 4) return '#84cc16';
  if (n <= 6) return '#f59e0b';
  if (n <= 8) return '#f97316';
  return '#ef4444';
};

const RISK_COLOR = { LOW:'#0891b2', MEDIUM:'#f59e0b', HIGH:'#f97316', CRITICAL:'#ef4444' };

const empty = () => ({
  height:'', weight:'', bmi:'',
  temperature:'', pulseRate:'', respirationRate:'',
  bloodPressure:'', spo2:'', painScore:'', bloodSugar:'',
  chiefComplaint:'', allergies:'', riskAssessment:'LOW',
  symptomDuration:'', symptomOnset:'',
  associatedSymptoms:'', pastMedicalHistory:'',
  currentMedications:'', smokingStatus:'', alcoholUse:'', familyHistory:'',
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
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [tempUnit, setTempUnit]   = useState('C');
  const todayStr = new Date().toISOString().slice(0, 10);
  const [fromDate, setFromDate]   = useState(todayStr);
  const [toDate, setToDate]       = useState(todayStr);
  const [aiResult, setAiResult]   = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError]     = useState('');

  const loadQueue = useCallback(async (from, to) => {
    try {
      const f = from !== undefined ? from : fromDate;
      const t = to   !== undefined ? to   : toDate;
      const qs = (f || t)
        ? '?' + (f ? 'from=' + f : '') + (f && t ? '&' : '') + (t ? 'to=' + t : '')
        : '';
      const res = await api.get(`/appointments${qs}`);
      setQueue(Array.isArray(res.data) ? res.data : []);
    } catch { setQueue([]); }
  }, [fromDate, toDate]);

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
          symptomDuration:    res.data.symptomDuration    ?? '',
          symptomOnset:       res.data.symptomOnset       ?? '',
          associatedSymptoms: res.data.associatedSymptoms ?? '',
          pastMedicalHistory: res.data.pastMedicalHistory ?? '',
          currentMedications: res.data.currentMedications ?? '',
          smokingStatus:      res.data.smokingStatus      ?? '',
          alcoholUse:         res.data.alcoholUse         ?? '',
          familyHistory:      res.data.familyHistory      ?? '',
        });
      }
    } catch { /* no existing vitals */ }
    setView('vitals');
  };

  // Score 0=LOW 1=MEDIUM 2=HIGH 3=CRITICAL; returns highest across all entered vitals
  const calcRisk = (f, tu) => {
    let score = 0;
    const s = (v) => { if (v > score) score = v; };

    // SpO2
    const spo2 = parseFloat(f.spo2);
    if (!isNaN(spo2)) {
      if (spo2 < 90)                      s(3);
      else if (spo2 < 94)                 s(2);
      else if (spo2 < 97)                 s(1);
    }

    // Temperature — normalise to °C
    const rawTemp = parseFloat(f.temperature);
    if (!isNaN(rawTemp)) {
      const t = tu === 'F' ? (rawTemp - 32) * 5 / 9 : rawTemp;
      if (t < 35.0 || t >= 40.0)         s(3);
      else if (t < 36.0 || t >= 39.0)    s(2);
      else if (t < 36.5 || t >= 38.5)    s(1);
    }

    // Pulse rate
    const pr = parseFloat(f.pulseRate);
    if (!isNaN(pr)) {
      if (pr < 40  || pr >= 130)          s(3);
      else if (pr < 50  || pr >= 110)     s(2);
      else if (pr < 60  || pr >= 100)     s(1);
    }

    // Respiration rate
    const rr = parseFloat(f.respirationRate);
    if (!isNaN(rr)) {
      if (rr < 8   || rr >= 25)           s(3);
      else if (rr < 11  || rr >= 21)      s(2);
      else if (rr < 12  || rr >= 18)      s(1);
    }

    // Systolic blood pressure (parse "120/80")
    if (f.bloodPressure && f.bloodPressure.includes('/')) {
      const sys = parseInt(f.bloodPressure.split('/')[0]);
      if (!isNaN(sys)) {
        if (sys < 70  || sys >= 200)      s(3);
        else if (sys < 90  || sys >= 180) s(2);
        else if (sys < 100 || sys >= 160) s(1);
      }
    }

    // Blood sugar (mg/dL)
    const bs = parseFloat(f.bloodSugar);
    if (!isNaN(bs)) {
      if (bs < 50  || bs >= 400)          s(3);
      else if (bs < 70  || bs >= 300)     s(2);
      else if (bs < 80  || bs >= 200)     s(1);
    }

    // Pain score
    const pain = parseInt(f.painScore);
    if (!isNaN(pain)) {
      if (pain >= 9)                      s(3);
      else if (pain >= 7)                 s(2);
      else if (pain >= 4)                 s(1);
    }

    return ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'][score];
  };

  // Auto-calculate BMI and risk whenever a vital changes
  const set = (k, v) => {
    setForm(f => {
      const next = { ...f, [k]: v };
      if ((k === 'height' || k === 'weight') && next.height && next.weight) {
        const h = parseFloat(next.height) / 100;
        const w = parseFloat(next.weight);
        if (h > 0) next.bmi = (w / (h * h)).toFixed(1);
      }
      next.riskAssessment = calcRisk(next, tempUnit);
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
      await loadQueue(fromDate, toDate);
      setTimeout(() => { setView('queue'); setSaved(false); }, 1800);
    } catch (e) {
      alert('Failed to save vitals: ' + (e.response?.data || e.message));
    } finally { setSaving(false); }
  };

  const assessTriage = async () => {
    setAiLoading(true);
    setAiError('');
    setAiResult(null);
    const patientName = selected?.patient
      ? `${selected.patient.firstName} ${selected.patient.lastName}`
      : 'Unknown';
    const patientAge = selected?.patient?.dateOfBirth
      ? `${new Date().getFullYear() - new Date(selected.patient.dateOfBirth).getFullYear()} years`
      : (selected?.patient?.age ? `${selected.patient.age} years` : 'Unknown');
    const prompt = `You are a clinical triage AI assistant. Assess this patient and respond ONLY with a valid JSON object matching the schema exactly.

Patient: ${patientName}, Age: ${patientAge}
Chief Complaint: ${form.chiefComplaint || 'Not provided'}
Symptom Duration: ${form.symptomDuration || 'Not specified'}
Vitals:
- Temperature: ${form.temperature ? form.temperature + ' °' + tempUnit : 'Not recorded'}
- Pulse Rate: ${form.pulseRate ? form.pulseRate + ' bpm' : 'Not recorded'}
- Respiration Rate: ${form.respirationRate ? form.respirationRate + ' breaths/min' : 'Not recorded'}
- Blood Pressure: ${form.bloodPressure || 'Not recorded'}
- SpO2: ${form.spo2 ? form.spo2 + '%' : 'Not recorded'}
- Blood Sugar: ${form.bloodSugar ? form.bloodSugar + ' mg/dL' : 'Not recorded'}
- Pain Score: ${form.painScore !== '' ? form.painScore + '/10' : 'Not assessed'}
Known Allergies: ${form.allergies || 'None reported'}
Past Medical History: ${form.pastMedicalHistory || 'None reported'}

Respond ONLY with this JSON (no markdown, no explanation):
{
  "triagePriority": "P1 or P2 or P3",
  "priorityReason": "One sentence why this priority",
  "clinicalImpression": "Likely diagnosis/condition based on vitals and complaint",
  "differentials": ["Differential 1", "Differential 2", "Differential 3"],
  "immediateActions": ["Action 1", "Action 2"],
  "warningSigns": ["Sign 1", "Sign 2"],
  "recommendedInvestigations": ["Test 1", "Test 2"],
  "urgency": "ROUTINE or URGENT or IMMEDIATE"
}`;
    try {
      const res = await api.post('/ai/suggest', { prompt });
      const text = res.data?.text || '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('Invalid AI response format');
      const parsed = JSON.parse(jsonMatch[0]);
      setAiResult(parsed);
    } catch (e) {
      setAiError('AI assessment failed: ' + (e.message || 'Unknown error'));
    } finally {
      setAiLoading(false);
    }
  };

  const bmiCategory = (bmi) => {
    const b = parseFloat(bmi);
    if (!b) return null;
    if (b < 18.5) return { label:'Underweight', color:'#60a5fa' };
    if (b < 25)   return { label:'Normal',      color:'#0891b2' };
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
      String(a.tokenNumber || '').toLowerCase().includes(q) ||
      `${a.doctor?.firstName || ''} ${a.doctor?.lastName || ''}`.toLowerCase().includes(q) ||
      (a.department?.name || '').toLowerCase().includes(q) ||
      (a.status || '').toLowerCase().includes(q) ||
      (a.visitType || '').toLowerCase().includes(q) ||
      (a.patient?.phone || '').toLowerCase().includes(q) ||
      (a.appointmentDate || '').toLowerCase().includes(q);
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
        <style>{`
          @keyframes fadeUp {
            from { opacity: 0; transform: translateY(12px); }
            to   { opacity: 1; transform: translateY(0); }
          }
          @keyframes spin {
            from { transform: rotate(0deg); }
            to   { transform: rotate(360deg); }
          }
        `}</style>
        {/* Header */}
        <div style={s.header}>
          <div>
            <button onClick={() => setView('queue')} style={{ ...s.back, display:'flex', alignItems:'center', gap:6 }}><ArrowLeft size={14} /> Back to Queue</button>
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

        {/* Scrollable body */}
        <div style={{ flex:1, overflowY:'auto', padding:'16px 20px 24px' }}>

        {/* ── COMBINED VITALS + RISK GRAPH — top of page ── */}
        <VitalsOverviewChart form={form} bmi={bmiCategory(form.bmi)} tempUnit={tempUnit} />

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
              <div>
                <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:4 }}>
                  <label style={s.label}>Temperature (°{tempUnit})</label>
                  <button type="button" onClick={() => {
                    const v = parseFloat(form.temperature);
                    if (!isNaN(v)) {
                      const converted = tempUnit === 'C'
                        ? +((v * 9/5) + 32).toFixed(1)
                        : +((v - 32) * 5/9).toFixed(1);
                      set('temperature', String(converted));
                    }
                    setTempUnit(u => u === 'C' ? 'F' : 'C');
                  }} style={{ fontSize:10, padding:'1px 7px', borderRadius:10, border:'1px solid #e2e8f0', background:'#f1f5f9', color:'#374151', cursor:'pointer' }}>
                    Switch to °{tempUnit === 'C' ? 'F' : 'C'}
                  </button>
                </div>
                <input style={s.input} type="number" step="any"
                  value={form.temperature} placeholder={tempUnit === 'C' ? 'e.g. 37.0' : 'e.g. 98.6'}
                  onChange={e => set('temperature', e.target.value)} />
              </div>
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
                      style={{ ...s.painBtn, background: active ? PAIN_COLOR(num) : '#f1f5f9',
                               color: active ? '#fff' : '#374151',
                               border: active ? `2px solid ${PAIN_COLOR(num)}` : '2px solid #e2e8f0',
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
          <Section title="Clinical Assessment" headerAction={
            <button
              onClick={assessTriage}
              disabled={!form.chiefComplaint || aiLoading}
              style={{ background: (!form.chiefComplaint || aiLoading) ? '#93c5fd' : '#1e3a5f',
                       color:'#fff', border:'none', borderRadius:8, padding:'6px 16px',
                       fontSize:12, fontWeight:600, cursor: (!form.chiefComplaint || aiLoading) ? 'not-allowed' : 'pointer',
                       display:'flex', alignItems:'center', gap:6 }}>
              {aiLoading
                ? <><span style={{ display:'inline-block', width:12, height:12, border:'2px solid #fff',
                            borderTopColor:'transparent', borderRadius:'50%',
                            animation:'spin 0.7s linear infinite' }} />Assessing...</>
                : <><Sparkles size={14} /> AI Triage Assessment</>}
            </button>
          }>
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
            <div style={s.row2} >
              <div>
                <label style={s.label}>Symptom Duration</label>
                <input style={s.input} placeholder="e.g. 3 days, 2 weeks"
                  value={form.symptomDuration} onChange={e => set('symptomDuration', e.target.value)} />
              </div>
              <div>
                <label style={s.label}>Symptom Onset</label>
                <select style={s.input} value={form.symptomOnset} onChange={e => set('symptomOnset', e.target.value)}>
                  <option value="">Select onset type</option>
                  <option>Sudden</option>
                  <option>Gradual</option>
                  <option>Intermittent</option>
                  <option>Progressive</option>
                </select>
              </div>
            </div>
            <div>
              <label style={s.label}>Associated Symptoms</label>
              <textarea style={s.textarea} rows={2} placeholder="e.g. fever, cough, nausea, headache, shortness of breath, vomiting..."
                value={form.associatedSymptoms} onChange={e => set('associatedSymptoms', e.target.value)} />
            </div>
          </Section>

          {/* ── MEDICAL HISTORY ── */}
          <Section title="Medical History">
            <div style={s.row2}>
              <div>
                <label style={s.label}>Past Medical History</label>
                <textarea style={s.textarea} rows={3} placeholder="e.g. Diabetes (T2DM), Hypertension, Asthma, CAD, CKD..."
                  value={form.pastMedicalHistory} onChange={e => set('pastMedicalHistory', e.target.value)} />
              </div>
              <div>
                <label style={s.label}>Current Medications</label>
                <textarea style={s.textarea} rows={3} placeholder="e.g. Metformin 500mg OD, Amlodipine 5mg OD..."
                  value={form.currentMedications} onChange={e => set('currentMedications', e.target.value)} />
              </div>
            </div>
            <div style={s.row2}>
              <div>
                <label style={s.label}>Family History</label>
                <input style={s.input} placeholder="e.g. Father: T2DM, Mother: Hypertension"
                  value={form.familyHistory} onChange={e => set('familyHistory', e.target.value)} />
              </div>
              <div style={{ display:'flex', gap:12 }}>
                <div style={{ flex:1 }}>
                  <label style={s.label}>Smoking Status</label>
                  <select style={s.input} value={form.smokingStatus} onChange={e => set('smokingStatus', e.target.value)}>
                    <option value="">Select</option>
                    <option>Never</option>
                    <option>Ex-smoker</option>
                    <option>Current smoker</option>
                  </select>
                </div>
                <div style={{ flex:1 }}>
                  <label style={s.label}>Alcohol Use</label>
                  <select style={s.input} value={form.alcoholUse} onChange={e => set('alcoholUse', e.target.value)}>
                    <option value="">Select</option>
                    <option>None</option>
                    <option>Occasional</option>
                    <option>Regular</option>
                  </select>
                </div>
              </div>
            </div>
          </Section>

          {/* ── RISK ASSESSMENT ── */}
          <Section title="Risk Assessment">
            <div style={{ marginBottom: 8, fontSize: 11, color: '#64748b' }}>
              Auto-calculated from vitals — click to override manually
            </div>
            <div style={{ display:'flex', gap: 12 }}>
              {RISK_OPTIONS.map(r => (
                <button key={r} onClick={() => setForm(f => ({ ...f, riskAssessment: r }))}
                  style={{ ...s.riskBtn,
                    background: form.riskAssessment === r ? RISK_COLOR[r] + '22' : '#f1f5f9',
                    border: `2px solid ${form.riskAssessment === r ? RISK_COLOR[r] : '#e2e8f0'}`,
                    color:  form.riskAssessment === r ? RISK_COLOR[r] : '#374151',
                    fontWeight: form.riskAssessment === r ? 700 : 400 }}>
                  <span style={{ width:10, height:10, borderRadius:'50%', background: RISK_COLOR[r], display:'inline-block', marginRight:4 }} />
                  {r}
                </button>
              ))}
            </div>
          </Section>
        </div>

        {/* ── AI TRIAGE RESULT STRIP ── */}
        {aiError && (
          <div style={{ background:'#fee2e2', border:'1px solid #fca5a5', color:'#dc2626',
                        padding:'12px 20px', borderRadius:8, marginBottom:16, fontSize:13 }}>
            {aiError}
          </div>
        )}
        {aiResult && (
          <div style={{ background:'#0f172a', borderRadius:12, marginBottom:20,
                        border:'1px solid #1e293b', overflow:'hidden',
                        animation:'fadeUp 0.35s ease' }}>
            {/* Header row */}
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
                          padding:'14px 20px', borderBottom:'1px solid #1e293b' }}>
              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                <span style={{ color:'#f8fafc', fontSize:15, fontWeight:700, letterSpacing:'-0.2px', display:'flex', alignItems:'center', gap:6 }}>
                  <Sparkles size={14} /> AI Triage Assessment
                </span>
                {aiResult.urgency && (
                  <span style={{
                    background: aiResult.urgency === 'IMMEDIATE' ? '#7f1d1d' : aiResult.urgency === 'URGENT' ? '#78350f' : '#14532d',
                    color:      aiResult.urgency === 'IMMEDIATE' ? '#fca5a5' : aiResult.urgency === 'URGENT' ? '#fde68a' : '#86efac',
                    border:    `1px solid ${aiResult.urgency === 'IMMEDIATE' ? '#ef444466' : aiResult.urgency === 'URGENT' ? '#f59e0b66' : '#0891b266'}`,
                    padding:'2px 12px', borderRadius:20, fontSize:11, fontWeight:700, letterSpacing:1
                  }}>
                    {aiResult.urgency}
                  </span>
                )}
              </div>
              <button onClick={() => setAiResult(null)}
                style={{ background:'none', border:'none', color:'#64748b', cursor:'pointer',
                         fontSize:18, lineHeight:1, padding:'2px 6px' }}>×</button>
            </div>
            {/* Four-column body */}
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap:0 }}>
              {/* Col 1: Triage Priority */}
              <div style={{ padding:'18px 20px', borderRight:'1px solid #1e293b' }}>
                <div style={{ fontSize:11, color:'#64748b', fontWeight:600, textTransform:'uppercase',
                               letterSpacing:1, marginBottom:12 }}>Triage Priority</div>
                <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:10 }}>
                  <span style={{
                    background: aiResult.triagePriority?.startsWith('P1') ? '#7f1d1d' : aiResult.triagePriority?.startsWith('P2') ? '#78350f' : '#14532d',
                    color:      aiResult.triagePriority?.startsWith('P1') ? '#fca5a5' : aiResult.triagePriority?.startsWith('P2') ? '#fde68a' : '#86efac',
                    border:    `2px solid ${aiResult.triagePriority?.startsWith('P1') ? '#dc2626' : aiResult.triagePriority?.startsWith('P2') ? '#d97706' : '#16a34a'}`,
                    padding:'6px 18px', borderRadius:8, fontSize:22, fontWeight:800, letterSpacing:2,
                    fontFamily:"'JetBrains Mono',monospace"
                  }}>
                    {aiResult.triagePriority || '—'}
                  </span>
                </div>
                <div style={{ fontSize:13, color:'#94a3b8', lineHeight:1.5 }}>
                  {aiResult.priorityReason || ''}
                </div>
              </div>
              {/* Col 2: Clinical Impression + Differentials */}
              <div style={{ padding:'18px 20px', borderRight:'1px solid #1e293b' }}>
                <div style={{ fontSize:11, color:'#64748b', fontWeight:600, textTransform:'uppercase',
                               letterSpacing:1, marginBottom:8 }}>Clinical Impression</div>
                <div style={{ fontSize:13, color:'#e2e8f0', fontWeight:600, marginBottom:12, lineHeight:1.5 }}>
                  {aiResult.clinicalImpression || '—'}
                </div>
                {aiResult.differentials?.length > 0 && (
                  <>
                    <div style={{ fontSize:11, color:'#64748b', fontWeight:600, textTransform:'uppercase',
                                   letterSpacing:1, marginBottom:6 }}>Differentials</div>
                    <ul style={{ margin:0, paddingLeft:16 }}>
                      {aiResult.differentials.map((d, i) => (
                        <li key={i} style={{ fontSize:12, color:'#94a3b8', marginBottom:4 }}>{d}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
              {/* Col 3: Immediate Actions + Warning Signs */}
              <div style={{ padding:'18px 20px', borderRight:'1px solid #1e293b' }}>
                {aiResult.immediateActions?.length > 0 && (
                  <>
                    <div style={{ fontSize:11, color:'#64748b', fontWeight:600, textTransform:'uppercase',
                                   letterSpacing:1, marginBottom:8 }}>Immediate Actions</div>
                    <ul style={{ margin:'0 0 14px', paddingLeft:16 }}>
                      {aiResult.immediateActions.map((a, i) => (
                        <li key={i} style={{ fontSize:12, color:'#bfdbfe', marginBottom:4 }}>{a}</li>
                      ))}
                    </ul>
                  </>
                )}
                {aiResult.warningSigns?.length > 0 && (
                  <>
                    <div style={{ fontSize:11, color:'#64748b', fontWeight:600, textTransform:'uppercase',
                                   letterSpacing:1, marginBottom:8 }}>Warning Signs</div>
                    <ul style={{ margin:0, paddingLeft:16 }}>
                      {aiResult.warningSigns.map((w, i) => (
                        <li key={i} style={{ fontSize:12, color:'#fde68a', marginBottom:4 }}>{w}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
              {/* Col 4: Recommended Investigations */}
              <div style={{ padding:'18px 20px' }}>
                <div style={{ fontSize:11, color:'#64748b', fontWeight:600, textTransform:'uppercase',
                               letterSpacing:1, marginBottom:8 }}>Recommended Investigations</div>
                {aiResult.recommendedInvestigations?.length > 0 ? (
                  <ul style={{ margin:0, paddingLeft:16 }}>
                    {aiResult.recommendedInvestigations.map((inv, i) => (
                      <li key={i} style={{ fontSize:12, color:'#94a3b8', marginBottom:4 }}>{inv}</li>
                    ))}
                  </ul>
                ) : (
                  <div style={{ fontSize:12, color:'#475569' }}>None specified</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── ACTIONS ── */}
        <div style={s.actions}>
          <button onClick={() => setView('queue')} style={s.btnCancel}>Cancel</button>
          <button onClick={save} disabled={saving || saved} style={{ ...s.btnSave, opacity: saving ? 0.7 : 1, display:'flex', alignItems:'center', gap:6 }}>
            {saving ? 'Saving...' : saved ? <><Check size={14} /> Saved</> : 'Save & Send to Doctor'}
          </button>
        </div>

        </div>{/* end scrollable body */}
      </div>
    );
  }

  // ── QUEUE VIEW ──
  const triageWaiting   = queue.filter(a => a.status === 'CHECKED_IN').length;
  const triageProgress  = queue.filter(a => a.status === 'IN_PROGRESS').length;
  const triageDone      = queue.filter(a => a.status === 'COMPLETED').length;

  return (
    <div style={s.page}>
      <div style={s.header}>
        <div style={{ flex:1 }}>
          <h2 style={s.title}>Triage / Vitals</h2>
          <p style={s.sub}>Capture patient vitals and assessment before doctor consultation</p>
        </div>
        <input
          placeholder="Search patients, MRN, doctor…"
          value={searchQ}
          onChange={e => setSearchQ(e.target.value)}
          style={{ flex:1, maxWidth:320, background:'#f8fafc', border:'1px solid #e2e8f0',
                   borderRadius:8, padding:'8px 14px', color:'#0f172a', fontSize:13, outline:'none' }}
        />
        <div style={{ display:'flex', gap:10, alignItems:'center' }}>
          <button onClick={() => loadQueue(fromDate, toDate)} style={{ ...s.btnRefresh, display:'flex', alignItems:'center', gap:6 }}><RefreshCw size={14} /> Refresh</button>
          <FilterPanel
            filters={{ search: searchQ, fromDate, toDate, status: statusFilter }}
            onApply={f => {
              setSearchQ(f.search || '');
              setFromDate(f.fromDate || '');
              setToDate(f.toDate || '');
              setStatusFilter(f.status || 'ALL');
              loadQueue(f.fromDate || '', f.toDate || '');
            }}
            onReset={() => {
              setSearchQ(''); setFromDate(todayStr); setToDate(todayStr);
              setStatusFilter('ALL'); loadQueue(todayStr, todayStr);
            }}
            statusOptions={[
              { value: 'CHECKED_IN',  label: 'Checked In' },
              { value: 'IN_PROGRESS', label: 'In Progress' },
              { value: 'COMPLETED',   label: 'Completed' },
            ]}
          />
        </div>
      </div>

      {/* Stats strip */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, padding:'12px 20px', flexShrink:0 }}>
        {[
          { label:'Total Queue', value:queue.length, color:'#3b82f6', bg:'rgba(59,130,246,0.1)' },
          { label:'Waiting (Checked In)', value:triageWaiting, color:'#f59e0b', bg:'rgba(245,158,11,0.1)' },
          { label:'In Progress', value:triageProgress, color:'#10b981', bg:'rgba(16,185,129,0.1)' },
          { label:'Completed', value:triageDone, color:'#8b5cf6', bg:'rgba(139,92,246,0.1)' },
        ].map(st => (
          <div key={st.label} style={{ background:'#fff', borderRadius:10, padding:'12px 16px', border:'1px solid #e2e8f0', display:'flex', alignItems:'center', gap:12, boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
            <div style={{ width:40, height:40, borderRadius:8, background:st.bg, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
              <span style={{ color:st.color, fontSize:12, fontWeight:700 }}>Tri</span>
            </div>
            <div>
              <div style={{ color:st.color, fontSize:22, fontWeight:700, lineHeight:1 }}>{st.value}</div>
              <div style={{ color:'#64748b', fontSize:11, marginTop:2 }}>{st.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Scrollable content */}
      <div style={{ flex:1, overflowY:'auto', padding:'0 20px 20px' }}>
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
                {'No patients match this filter'}
              </td></tr>
            ) : filtered.map(a => {
              const hasvitals = a.status === 'IN_PROGRESS' || a.status === 'COMPLETED';
              return (
                <tr key={a.id} style={s.tr}>
                  <td style={{ ...s.td, fontWeight: 700, color:'#ca8a04', fontSize: 18 }}>{a.tokenNumber || '—'}</td>
                  <td style={{ ...s.td, color:'#1e3a5f', fontFamily:'monospace' }}>{a.appointmentNumber}</td>
                  <td style={s.td}>
                    <div style={{ fontWeight: 600, color:'#0f172a' }}>{a.patient?.firstName} {a.patient?.lastName}</div>
                    <div style={{ fontSize: 12, color:'#64748b' }}>{a.patient?.gender} · {a.patient?.phone}</div>
                  </td>
                  <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f' }}>{a.patient?.mrn}</td>
                  <td style={s.td}>Dr. {a.doctor?.firstName} {a.doctor?.lastName}</td>
                  <td style={s.td}>{a.department?.name || '—'}</td>
                  <td style={s.td}>{a.arrivalTime ? a.arrivalTime.slice(0, 8) : '—'}</td>
                  <td style={s.td}><StatusBadge status={a.status} /></td>
                  <td style={s.td}>
                    {(a.status === 'CHECKED_IN' || a.status === 'IN_PROGRESS') ? (
                      <button onClick={() => openVitals(a)} style={{ ...s.btnCapture, display:'flex', alignItems:'center', gap:6 }}>
                        {hasvitals ? <><Pencil size={13} /> Edit Vitals</> : '+ Capture Vitals'}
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
      </div>{/* end scrollable */}
    </div>
  );
}

// ── Smooth Catmull-Rom path (same as Dashboard) ───────────────────────────
function vSmoothPath(pts) {
  if (pts.length < 2) return '';
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(i + 2, pts.length - 1)];
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

// ── Combined multi-line vitals chart ─────────────────────────────────────
function VitalsOverviewChart({ form, bmi, tempUnit = 'C' }) {
  const [hover, setHover] = useState(null);
  const RISK_COLOR = { LOW:'#0891b2', MEDIUM:'#f59e0b', HIGH:'#f97316', CRITICAL:'#ef4444' };

  const ALL_SERIES = [
    { key:'temperature',    label:'Temp (°C)',    color:'#f87171', min:34, max:42,  normal:[36,38],   unit:'°C',    val: (() => { const t = parseFloat(form.temperature); return tempUnit === 'F' ? +((t - 32) * 5/9).toFixed(1) : t; })() },
    { key:'pulseRate',      label:'Pulse (bpm)',  color:'#60a5fa', min:30, max:160, normal:[60,100],  unit:' bpm',  val: parseInt(form.pulseRate) },
    { key:'respirationRate',label:'Resp (/min)',  color:'#a78bfa', min:6,  max:40,  normal:[12,20],   unit:'/min',  val: parseInt(form.respirationRate) },
    { key:'spo2',           label:'SpO₂ (%)',     color:'#34d399', min:80, max:100, normal:[95,100],  unit:'%',     val: parseInt(form.spo2) },
    { key:'bloodSugar',     label:'Sugar (mg/dL)',color:'#fbbf24', min:40, max:300, normal:[70,140],  unit:' mg/dL',val: parseFloat(form.bloodSugar) },
    { key:'bmi',            label:'BMI',          color:'#f472b6', min:10, max:45,  normal:[18.5,25], unit:'',      val: parseFloat(form.bmi) },
  ];
  const hasBP = form.bloodPressure && form.bloodPressure.includes('/');
  if (hasBP) {
    const [sys, dia] = form.bloodPressure.split('/').map(Number);
    if (!isNaN(sys)) ALL_SERIES.push({ key:'bp_sys', label:'BP Sys', color:'#fb923c', min:60, max:200, normal:[90,140], unit:' mmHg', val:sys });
    if (!isNaN(dia)) ALL_SERIES.push({ key:'bp_dia', label:'BP Dia', color:'#e879f9', min:40, max:130, normal:[60,90],  unit:' mmHg', val:dia });
  }
  const SERIES = ALL_SERIES.filter(s => form[s.key] && !isNaN(s.val));
  if (SERIES.length === 0) return null;

  const W = 1000, H = 160, m = { t:10, r:24, b:55, l:50 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;

  // X: evenly space each vital along the chart width
  const xf = (i) => m.l + (SERIES.length <= 1 ? pw / 2 : (pw * i) / (SERIES.length - 1));
  // Y: normalize each series independently within its own min/max range
  const yNorm = (s) => Math.max(0, Math.min(1, (s.val - s.min) / (s.max - s.min)));
  const yf = (s) => m.t + ph - yNorm(s) * ph;

  // Build one smooth line per vital (each vital is a single point — we treat
  // the connecting line as joining all vitals in sequence, normalized)
  const pts = SERIES.map((s, i) => [xf(i), yf(s)]);
  const linePath = vSmoothPath(pts);
  const areaPath = pts.length > 1
    ? `${linePath} L ${xf(SERIES.length-1).toFixed(1)} ${(m.t+ph).toFixed(1)} L ${xf(0).toFixed(1)} ${(m.t+ph).toFixed(1)} Z`
    : '';

  // Y-axis ticks — same style as dashboard (0–100% normalized)
  const yTicks = [0, 25, 50, 75, 100];

  const riskColor = RISK_COLOR[form.riskAssessment] || '#0891b2';

  function onMouseMove(e) {
    if (SERIES.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const vbX = (e.clientX - rect.left) * (W / rect.width);
    const idx = Math.max(0, Math.min(SERIES.length - 1, Math.round((vbX - m.l) / (pw / (SERIES.length - 1)))));
    setHover(idx);
  }

  // Tooltip: show the hovered vital + its value — sized like dashboard tooltip
  const TW = 145, TH = 46;

  return (
    <div style={{ background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:12, padding:'16px 20px', marginBottom:16, boxShadow:'0 1px 4px rgba(0,0,0,0.05)' }}>
      {/* Header — same style as dashboard card headers */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <div style={{ color:'#0f172a', fontSize:14, fontWeight:700, letterSpacing:'-0.2px' }}>Vitals Overview</div>
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          <span style={{ color:'#94a3b8', fontSize:12 }}>Risk</span>
          <span style={{ background: riskColor + '22', border:`1px solid ${riskColor}55`, color:riskColor,
                         padding:'2px 12px', borderRadius:20, fontWeight:700, fontSize:12,
                         fontFamily:"'JetBrains Mono',monospace" }}>
            {form.riskAssessment || 'LOW'}
          </span>
        </div>
      </div>

      {/* SVG chart — identical structure to VolumeTrendChart */}
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width:'100%', height:'auto', display:'block' }}
        onMouseMove={onMouseMove} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="vFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor="#2563eb" stopOpacity="0.18"/>
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01"/>
          </linearGradient>
          <filter id="vShd"><feDropShadow dx="0" dy="2" stdDeviation="4" floodColor="#0f172a18"/></filter>
        </defs>

        {/* Y-axis grid + labels — left-aligned, exactly like dashboard */}
        {yTicks.map(t => {
          const gy = m.t + ph - (t / 100) * ph;
          return (
            <g key={t}>
              <line x1={m.l} y1={gy} x2={W - m.r} y2={gy} stroke="#eef1f6" strokeWidth="1"/>
              <text x={m.l - 6} y={gy + 4} textAnchor="end" fontSize="10" fill="#94a3b8"
                fontFamily="'JetBrains Mono',monospace">{t}%</text>
            </g>
          );
        })}

        {/* Area fill under the connecting line */}
        {areaPath && <path d={areaPath} fill="url(#vFill)"/>}

        {/* Main connecting line — blue like dashboard OPD line */}
        <path d={linePath} fill="none" stroke="#2563eb" strokeWidth="2.5"
          strokeLinecap="round" strokeLinejoin="round"/>

        {/* Per-series dots — colored by vital, with warn highlight */}
        {SERIES.map((s, i) => {
          const x = xf(i), y = yf(s);
          const isWarn = s.key === 'spo2' ? s.val < s.normal[0] : s.val < s.normal[0] || s.val > s.normal[1];
          const col = isWarn ? (Math.abs(yNorm(s) - 0.5) > 0.35 ? '#ef4444' : '#f59e0b') : s.color;
          return (
            <g key={s.key}>
              <circle cx={x} cy={y} r="4" fill={col} stroke="#fff" strokeWidth="2"/>
              {isWarn && <circle cx={x} cy={y} r="7" fill="none" stroke={col} strokeWidth="1" opacity="0.4"/>}
            </g>
          );
        })}

        {/* X-axis labels — same style as dashboard month labels */}
        {SERIES.map((s, i) => (
          <text key={s.key} x={xf(i)} y={H - 16}
            textAnchor={i === 0 ? 'start' : i === SERIES.length - 1 ? 'end' : 'middle'}
            fontSize="9" fill="#475569" fontWeight="500" fontFamily="'JetBrains Mono',monospace">
            {s.label}
          </text>
        ))}

        {/* Hover: crosshair + enlarged dot + tooltip card */}
        {hover !== null && (() => {
          const s = SERIES[hover];
          const hx = xf(hover);
          const hy = yf(s);
          const isWarn = s.key === 'spo2' ? s.val < s.normal[0] : s.val < s.normal[0] || s.val > s.normal[1];
          const col = isWarn ? '#ef4444' : s.color;
          const txRaw = hx + 14;
          const tx = txRaw + TW > W - m.r ? hx - 14 - TW : txRaw;
          const ty = m.t;
          return [
            <line key="vl" x1={hx} y1={m.t} x2={hx} y2={m.t + ph}
              stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="6,4"/>,
            <circle key="dot" cx={hx} cy={hy} r="5" fill={col} stroke="#fff" strokeWidth="2"/>,
            <g key="tt">
              <rect x={tx} y={ty} width={TW} height={TH} rx="5"
                fill="#fff" stroke="#e7ebf1" strokeWidth="1.5" filter="url(#vShd)"/>
              <text x={tx + 10} y={ty + 14} fontSize="10" fontWeight="700" fill="#0f172a"
                fontFamily="'JetBrains Mono',monospace">{s.label}</text>
              <circle cx={tx + 11} cy={ty + 28} r="3" fill={col}/>
              <text x={tx + 18} y={ty + 33} fontSize="9" fill={col} fontWeight="700"
                fontFamily="'JetBrains Mono',monospace">
                {s.val}{s.unit}
                <tspan fill="#94a3b8" fontWeight="400" fontSize="8">
                  {' '}({isWarn ? <><AlertTriangle size={11} /> abnormal</> : 'normal'})
                </tspan>
              </text>
            </g>,
          ];
        })()}
      </svg>

      {/* Legend row — same style as dashboard */}
      <div style={{ display:'flex', gap:16, flexWrap:'wrap', marginTop:12, paddingTop:12, borderTop:'1px solid #eef1f6' }}>
        {SERIES.map(s => {
          const isWarn = s.key === 'spo2' ? s.val < s.normal[0] : s.val < s.normal[0] || s.val > s.normal[1];
          return (
            <div key={s.key} style={{ display:'flex', alignItems:'center', gap:6 }}>
              <div style={{ width:8, height:8, borderRadius:'50%', background: s.color, flexShrink:0 }}/>
              <span style={{ color:'#64748b', fontSize:12, fontFamily:"'JetBrains Mono',monospace" }}>
                {s.label}
              </span>
              {isWarn && <AlertTriangle size={11} style={{ color:'#f59e0b' }} />}
            </div>
          );
        })}
        <div style={{ display:'flex', alignItems:'center', gap:6, marginLeft:'auto' }}>
          <div style={{ width:24, height:8, borderRadius:3, background:'rgba(37,99,235,.12)', border:'1px solid rgba(37,99,235,.25)' }}/>
          <span style={{ color:'#64748b', fontSize:12, fontFamily:"'JetBrains Mono',monospace" }}>Normal range</span>
        </div>
      </div>
    </div>
  );
}

// ── Semicircular gauge for a single vital ─────────────────────────────────
function VitalGauge({ label, value, unit, min, max, low, high, display, invertWarn }) {
  const W = 130, H = 80, CX = 65, CY = 78, R = 56;
  // Arc from 180° to 0° (left to right) across the top semicircle
  const toRad = (deg) => (deg * Math.PI) / 180;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // Map value to angle: 180° (left) → 0° (right)
  const pct = (clamp(value, min, max) - min) / (max - min);
  const angle = 180 - pct * 180; // degrees, 180=left end, 0=right end
  const rad = toRad(angle);
  const nx = CX + R * Math.cos(rad);
  const ny = CY - R * Math.sin(rad);

  // Normal zone arc
  const pctLow  = (clamp(low,  min, max) - min) / (max - min);
  const pctHigh = (clamp(high, min, max) - min) / (max - min);
  const angLow  = toRad(180 - pctLow  * 180);
  const angHigh = toRad(180 - pctHigh * 180);

  const arcPt = (ang) => ({ x: CX + R * Math.cos(ang), y: CY - R * Math.sin(ang) });
  const ptLow  = arcPt(angLow);
  const ptHigh = arcPt(angHigh);

  // Determine status color
  const isWarn = invertWarn
    ? value < low
    : value < low || value > high;
  const color = isWarn
    ? (value > high * 1.1 || (invertWarn && value < low - 5) ? '#ef4444' : '#f59e0b')
    : '#0891b2';

  return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', width:W }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        {/* Background arc */}
        <path d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`}
          fill="none" stroke="#e2e8f0" strokeWidth={10} strokeLinecap="round" />
        {/* Normal zone arc (green) */}
        <path d={`M ${ptLow.x} ${ptLow.y} A ${R} ${R} 0 0 1 ${ptHigh.x} ${ptHigh.y}`}
          fill="none" stroke="#0891b233" strokeWidth={10} />
        {/* Value arc */}
        <path d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${nx} ${ny}`}
          fill="none" stroke={color} strokeWidth={10} strokeLinecap="round" />
        {/* Needle dot */}
        <circle cx={nx} cy={ny} r={5} fill={color} />
        {/* Min/max labels */}
        <text x={CX - R - 2} y={CY + 14} fontSize={8} fill="#94a3b8" textAnchor="middle">{min}</text>
        <text x={CX + R + 2} y={CY + 14} fontSize={8} fill="#94a3b8" textAnchor="middle">{max}</text>
      </svg>
      <div style={{ fontSize:14, fontWeight:700, color, marginTop:-8 }}>{display}</div>
      <div style={{ fontSize:11, color:'#6b7280', marginTop:2 }}>{label}</div>
      {isWarn && <div style={{ fontSize:10, color, marginTop:2, fontWeight:600, display:'flex', alignItems:'center', gap:4 }}><AlertTriangle size={11} /> Abnormal</div>}
    </div>
  );
}

// ── Blood pressure bar chart ───────────────────────────────────────────────
function BPGauge({ value }) {
  const parts = String(value).split('/');
  const sys = parseInt(parts[0]) || 0;
  const dia = parseInt(parts[1]) || 0;
  const sysBad = sys > 140 || sys < 90;
  const diaBad = dia > 90  || dia < 60;

  const bar = (val, lo, hi, label, badColor) => {
    const pct = Math.min(100, Math.max(0, ((val - lo + 20) / (hi - lo + 40)) * 100));
    const bad = val > hi || val < lo;
    const col = bad ? badColor : '#0891b2';
    return (
      <div style={{ marginBottom:8 }}>
        <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
          <span style={{ color:'#9ca3af', fontSize:11 }}>{label}</span>
          <span style={{ color:col, fontWeight:700, fontSize:13 }}>{val} mmHg</span>
        </div>
        <div style={{ background:'#e2e8f0', borderRadius:4, height:8, overflow:'hidden' }}>
          <div style={{ width:`${pct}%`, background:col, height:'100%', borderRadius:4, transition:'width .4s' }} />
        </div>
        <div style={{ display:'flex', justifyContent:'space-between', marginTop:2 }}>
          <span style={{ fontSize:9, color:'#4b5563' }}>{lo}</span>
          <span style={{ fontSize:9, color:'#0891b2' }}>Normal: {lo}–{hi}</span>
          <span style={{ fontSize:9, color:'#4b5563' }}>{hi + 20}</span>
        </div>
      </div>
    );
  };

  return (
    <div style={{ width:200 }}>
      <div style={{ fontSize:11, color:'#6b7280', marginBottom:8, fontWeight:600, textTransform:'uppercase', letterSpacing:1 }}>Blood Pressure</div>
      {sys > 0 && bar(sys, 90, 140, 'Systolic', '#ef4444')}
      {dia > 0 && bar(dia, 60, 90,  'Diastolic', '#f59e0b')}
      {(sysBad || diaBad) && <div style={{ color:'#f87171', fontSize:11, fontWeight:600, display:'flex', alignItems:'center', gap:4 }}><AlertTriangle size={11} /> Abnormal BP</div>}
    </div>
  );
}

// ── Risk assessment meter ──────────────────────────────────────────────────
function RiskMeter({ risk }) {
  const levels = [
    { key:'LOW',      label:'Low',      color:'#0891b2', desc:'Patient is stable. Routine monitoring.' },
    { key:'MEDIUM',   label:'Medium',   color:'#f59e0b', desc:'Needs closer observation. Prioritize.' },
    { key:'HIGH',     label:'High',     color:'#f97316', desc:'Urgent attention required.' },
    { key:'CRITICAL', label:'Critical', color:'#ef4444', desc:'Immediate intervention needed!' },
  ];
  const idx = levels.findIndex(l => l.key === risk);
  const current = levels[idx] || levels[0];
  const pct = ((idx + 1) / levels.length) * 100;

  return (
    <div>
      {/* Gradient bar */}
      <div style={{ position:'relative', height:20, borderRadius:10, overflow:'hidden',
                    background:'linear-gradient(to right, #0891b2, #f59e0b, #f97316, #ef4444)',
                    marginBottom:10 }}>
        {/* Pointer */}
        <div style={{
          position:'absolute', top:0, bottom:0,
          left:`${pct}%`, transform:'translateX(-50%)',
          width:4, background:'#fff', borderRadius:2,
          boxShadow:'0 0 6px rgba(255,255,255,.8)',
        }} />
      </div>
      {/* Level labels */}
      <div style={{ display:'flex', justifyContent:'space-between', marginBottom:14 }}>
        {levels.map((l, i) => (
          <div key={l.key} style={{ textAlign:'center', flex:1 }}>
            <div style={{ width:10, height:10, borderRadius:'50%', background:l.color,
                          margin:'0 auto 3px',
                          boxShadow: risk === l.key ? `0 0 8px ${l.color}` : 'none' }} />
            <span style={{ fontSize:11, fontWeight: risk === l.key ? 700 : 400,
                           color: risk === l.key ? l.color : '#6b7280' }}>{l.label}</span>
          </div>
        ))}
      </div>
      {/* Current status card */}
      <div style={{
        background: current.color + '18', border:`1.5px solid ${current.color}`,
        borderRadius:10, padding:'14px 20px', display:'flex', alignItems:'center', gap:16,
      }}>
        <div style={{ display:'flex', alignItems:'center' }}>
          <span style={{ width:12, height:12, borderRadius:'50%', background: current.color, display:'inline-block', marginRight:4 }} />
        </div>
        <div>
          <div style={{ color:current.color, fontWeight:800, fontSize:18, letterSpacing:1 }}>{current.label}</div>
          <div style={{ color:'#9ca3af', fontSize:13, marginTop:2 }}>{current.desc}</div>
        </div>
        {/* Mini bar chart — show all 4 levels as bars, active one taller */}
        <div style={{ marginLeft:'auto', display:'flex', alignItems:'flex-end', gap:6, height:40 }}>
          {levels.map((l, i) => {
            const isActive = l.key === risk;
            const h = isActive ? 40 : 16 + i * 5;
            return (
              <div key={l.key} style={{
                width:16, height:h, borderRadius:3,
                background: l.color,
                opacity: isActive ? 1 : 0.25,
                transition:'all .3s',
              }} />
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Section({ title, children, headerAction }) {
  return (
    <div style={sx.section}>
      <div style={{ ...sx.sectionTitle, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <span>{title}</span>
        {headerAction && <div style={{ marginBottom: 0 }}>{headerAction}</div>}
      </div>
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
    <div style={{ ...s.chip, background: warn ? '#fee2e2' : '#f8fafc', border: `1px solid ${warn ? '#fca5a5' : '#e2e8f0'}` }}>
      <div style={{ fontSize: 11, color:'#64748b' }}>{label}</div>
      <div style={{ fontSize: 15, fontWeight: 700, color: warn ? '#dc2626' : '#0f172a' }}>{value}</div>
      {warn && <div style={{ fontSize: 10, color:'#dc2626', display:'flex', alignItems:'center', gap:4 }}><AlertTriangle size={11} /> Abnormal</div>}
    </div>
  );
}

function StatusBadge({ status }) {
  const map = {
    BOOKED:      { label:'Booked',      bg:'#dbeafe', color:'#1e3a5f' },
    CHECKED_IN:  { label:'Checked In',  bg:'#dcfce7', color:'#16a34a' },
    IN_PROGRESS: { label:'In Progress', bg:'#fef9c3', color:'#ca8a04' },
    COMPLETED:   { label:'Completed',   bg:'#f1f5f9', color:'#475569' },
    CANCELLED:   { label:'Cancelled',   bg:'#fee2e2', color:'#dc2626' },
    NO_SHOW:     { label:'No Show',     bg:'#fee2e2', color:'#dc2626' },
  };
  const m = map[status] || { label: status, bg:'#f1f5f9', color:'#475569' };
  return <span style={{ background: m.bg, color: m.color, padding:'3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>{m.label}</span>;
}

const s = {
  page:         { display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' },
  header:       { display:'flex', alignItems:'center', gap:16, padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 },
  title:        { color:'#0f172a', fontSize: 18, fontWeight: 700, margin:'0 0 2px' },
  sub:          { color:'#64748b', fontSize: 12, margin: 0 },
  back:         { background:'none', border:'none', color:'#1e3a5f', cursor:'pointer', fontSize: 14, padding:'0 0 6px', display:'block' },
  mrnBadge:     { background:'#dbeafe', color:'#1e3a5f', padding:'2px 8px', borderRadius:12, fontSize:12, marginLeft:10, fontFamily:'monospace' },
  tokenBadge:   { background:'#dcfce7', color:'#16a34a', padding:'2px 8px', borderRadius:12, fontSize:12, marginLeft:6, fontWeight:700 },
  statusDot:    { padding:'2px 8px', borderRadius:12, fontSize:12, marginLeft:6, color:'#fff', fontWeight:600 },
  apptInfo:     { color:'#64748b', fontSize:13, marginBottom:2 },
  searchBar:    { display:'flex', gap:12, marginBottom:16, alignItems:'center' },
  searchInput:  { flex:1, background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'10px 14px',
                  color:'#0f172a', fontSize:14, outline:'none' },
  clearFilter:  { background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 14px', borderRadius:8, cursor:'pointer', fontSize:13 },
  tableWrap:    { background:'#ffffff', borderRadius:12, overflow:'auto', border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  table:        { width:'100%', borderCollapse:'collapse' },
  th:           { padding:'8px 12px', textAlign:'left', background:'#f8fafc', color:'#374151', fontSize:11, fontWeight:600,
                  textTransform:'uppercase', letterSpacing:'0.05em', borderBottom:'1px solid #e2e8f0' },
  tr:           { borderBottom:'1px solid #f1f5f9' },
  td:           { padding:'8px 12px', color:'#1e293b', fontSize:13, verticalAlign:'middle' },
  empty:        { textAlign:'center', color:'#64748b', padding:40, fontSize:15 },
  btnCapture:   { background:'#1e3a5f', color:'#fff', border:'none', borderRadius:7, padding:'5px 12px',
                  fontSize:12, fontWeight:600, cursor:'pointer' },
  btnView:      { background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius:7, padding:'5px 12px',
                  fontSize:12, cursor:'pointer' },
  btnRefresh:   { background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 16px',
                  borderRadius:8, cursor:'pointer', fontSize:14 },
  formGrid:     { display:'flex', flexDirection:'column', gap:16, marginBottom:20 },
  label:        { display:'block', color:'#374151', fontSize:12, marginBottom:6, fontWeight:500 },
  input:        { width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8,
                  padding:'10px 12px', color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' },
  textarea:     { width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8,
                  padding:'10px 12px', color:'#0f172a', fontSize:13, outline:'none', resize:'vertical', boxSizing:'border-box', fontFamily:'inherit' },
  row3:         { display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:16, marginBottom:16 },
  row2:         { display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 },
  painRow:      { display:'flex', gap:8, marginTop:8 },
  painBtn:      { width:40, height:40, borderRadius:8, cursor:'pointer', fontSize:14, fontWeight:700, transition:'all .15s' },
  riskBtn:      { flex:1, padding:'12px 8px', borderRadius:10, cursor:'pointer', fontSize:14, display:'flex',
                  flexDirection:'column', alignItems:'center', gap:6, transition:'all .2s' },
  bmiBadge:     { display:'inline-block', marginTop:6, padding:'2px 10px', borderRadius:12, fontSize:12, fontWeight:600 },
  summaryCard:  { background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:12, padding:20, marginBottom:20 },
  summaryTitle: { color:'#374151', fontSize:13, fontWeight:600, textTransform:'uppercase', letterSpacing:1, marginBottom:12 },
  summaryRow:   { display:'flex', gap:12, flexWrap:'wrap' },
  chip:         { padding:'10px 14px', borderRadius:10, minWidth:90, textAlign:'center' },
  actions:      { display:'flex', gap:12, justifyContent:'flex-end' },
  btnCancel:    { background:'#fff', border:'1px solid #e2e8f0', color:'#64748b', padding:'12px 24px', borderRadius:8, cursor:'pointer', fontSize:15 },
  btnSave:      { background:'#0d9488', border:'none', color:'#fff', padding:'12px 32px', borderRadius:8, cursor:'pointer', fontSize:15, fontWeight:700 },
  successBanner:{ background:'#dcfce7', border:'1px solid #16a34a', color:'#15803d', padding:'12px 20px',
                  borderRadius:8, marginBottom:16, fontSize:14, fontWeight:600 },
  infoBanner:   { background:'#dbeafe', border:'1px solid #1e3a5f', color:'#1e40af', padding:'12px 20px',
                  borderRadius:8, marginBottom:16, fontSize:14 },
};

const sx = {
  section:      { background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:12, padding:20, boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  sectionTitle: { color:'#0f172a', fontSize:14, fontWeight:600, marginBottom:16,
                  paddingBottom:10, borderBottom:'1px solid #e2e8f0' },
};
