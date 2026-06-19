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
  plan: '', prescription: '', treatmentPlan: '', advice: '', followUpDate: '',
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
  const [aiSuggest, setAiSuggest] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError]   = useState('');
  const [medicines, setMedicines] = useState([]);
  const [rxRows, setRxRows]     = useState([]);  // structured prescription rows

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/consultations/queue');
      setQueue(Array.isArray(res.data) ? res.data : []);
    } catch { setQueue([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  useEffect(() => {
    api.get('/medicines/active').then(r => setMedicines(Array.isArray(r.data) ? r.data : [])).catch(() => {});
  }, []);

  const openConsult = async (appt) => {
    setSelected(appt);
    setForm(empty());
    setVitals(null);
    setHistory([]);
    setSaved(false);
    setTab('history');
    setAiSuggest(null);
    setAiError('');
    setRxRows([]);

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
        treatmentPlan:       c.treatmentPlan        || '',
        advice:              c.advice               || '',
        followUpDate:        c.followUpDate         || '',
      });
      setIsDraft(c.status === 'DRAFT');
      // Restore structured prescription rows if saved as JSON
      if (c.prescription) {
        try { setRxRows(JSON.parse(c.prescription)); } catch { setRxRows([]); }
      }
    }

    if (vitalsRes.status === 'fulfilled') {
      const v = vitalsRes.value.data;
      setVitals(v);
      // Pre-fill history fields from Triage vitals only when no consultation draft exists
      if (consultRes.status !== 'fulfilled' && v) {
        setForm(f => ({
          ...f,
          subjective:         v.chiefComplaint       || f.subjective,
          pastMedicalHistory: v.pastMedicalHistory   || f.pastMedicalHistory,
          familyHistory:      v.familyHistory         || f.familyHistory,
        }));
      }
    }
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
        prescription:  JSON.stringify(rxRows),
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

  const getAISuggestion = async () => {
    if (!selected) return;
    setAiLoading(true);
    setAiError('');
    setAiSuggest(null);
    const p = selected.patient;
    const age = p.dateOfBirth
      ? Math.floor((Date.now() - new Date(p.dateOfBirth)) / 31557600000) : '?';

    const prompt = `You are a clinical decision support AI assisting a doctor in an OPD consultation. Analyze the following patient data and provide structured suggestions.

PATIENT:
- Age: ${age} years, Gender: ${p.gender || '?'}, Blood Group: ${p.bloodGroup || '?'}

VITALS:
- Temperature: ${vitals?.temperature ? vitals.temperature + '°C' : 'N/A'}
- Pulse Rate: ${vitals?.pulseRate ? vitals.pulseRate + ' bpm' : 'N/A'}
- Blood Pressure: ${vitals?.bloodPressure || 'N/A'}
- SpO2: ${vitals?.spo2 ? vitals.spo2 + '%' : 'N/A'}
- Respiration Rate: ${vitals?.respirationRate ? vitals.respirationRate + '/min' : 'N/A'}
- Blood Sugar: ${vitals?.bloodSugar ? vitals.bloodSugar + ' mg/dL' : 'N/A'}
- BMI: ${vitals?.bmi || 'N/A'}
- Pain Score: ${vitals?.painScore != null ? vitals.painScore + '/10' : 'N/A'}
- Risk Assessment: ${vitals?.riskAssessment || 'N/A'}

PRESENTING COMPLAINT:
- Chief Complaint: ${vitals?.chiefComplaint || form.subjective || 'Not provided'}
- Symptom Duration: ${vitals?.symptomDuration || 'Not recorded'}
- Onset: ${vitals?.symptomOnset || 'Not recorded'}
- Associated Symptoms: ${vitals?.associatedSymptoms || 'None reported'}

ALLERGIES: ${vitals?.allergies || 'None known'}

HISTORY:
- Past Medical History: ${vitals?.pastMedicalHistory || form.pastMedicalHistory || 'None'}
- Current Medications: ${vitals?.currentMedications || 'None'}
- Family History: ${vitals?.familyHistory || form.familyHistory || 'None'}
- Surgical History: ${form.surgicalHistory || 'None'}
- Smoking: ${vitals?.smokingStatus || 'Not recorded'}
- Alcohol: ${vitals?.alcoholUse || 'Not recorded'}

EXAMINATION FINDINGS:
- General Examination: ${form.objective || 'Not recorded'}
- Systemic Findings: ${form.assessment || 'Not recorded'}

PREVIOUS DIAGNOSES: ${history.slice(0, 3).map(h => h.diagnosisDescription).filter(Boolean).join('; ') || 'None'}

IMPORTANT INSTRUCTIONS:
- Always provide your best clinical assessment based on available data — never return "Incomplete data" as a diagnosis.
- Use the vitals and any available information to give a probable diagnosis. If data is limited, state the most likely cause given the abnormal findings.
- Every field in the JSON MUST be filled. "differentials" must have at least 2 entries. "prescription" must suggest at least one medication relevant to the likely diagnosis.
- Respond ONLY with the JSON object below — no markdown, no explanation, no text outside the JSON.

{
  "primaryDiagnosis": "Most likely diagnosis based on all available data",
  "icd10Code": "ICD-10 code e.g. J06.9",
  "differentials": ["Second most likely diagnosis", "Third possibility", "Fourth possibility"],
  "urgency": "ROUTINE or URGENT or EMERGENCY",
  "recommendedTests": ["Specific test 1", "Specific test 2", "Specific test 3"],
  "prescription": "Tab. MedicineName DoseMg - N tablet(s) FREQUENCY x DURATION\\nTab. NextMedicine DoseMg - N tablet(s) FREQUENCY x DURATION",
  "treatmentPlan": "Specific treatment plan with procedures and follow-up",
  "advice": "Specific patient advice and lifestyle instructions",
  "redFlags": ["Specific warning sign 1", "Specific warning sign 2"]
}`;

    try {
      const { data } = await api.post('/ai/suggest', { prompt });
      const text = data.text || '';
      console.log('AI raw response:', text);
      const json = JSON.parse(text);
      setAiSuggest(json);
    } catch (e) {
      setAiError(e.message || 'AI request failed');
    } finally {
      setAiLoading(false);
    }
  };

  const applyAISuggestion = () => {
    if (!aiSuggest) return;
    // Parse AI prescription text into structured rows
    if (aiSuggest.prescription) {
      const freqMap = {
        OD:'Once daily (OD)', BD:'Twice daily (BD)', BID:'Twice daily (BD)',
        TDS:'Three times daily (TID)', TID:'Three times daily (TID)',
        QID:'Four times daily (QID)', QDS:'Four times daily (QID)',
        Q6H:'Every 6 hours (Q6H)', Q8H:'Every 8 hours (Q8H)', Q12H:'Every 12 hours (Q12H)',
        HS:'At bedtime (HS)', SOS:'As needed (SOS/PRN)', PRN:'As needed (SOS/PRN)',
        AC:'Before meals (AC)', PC:'After meals (PC)', STAT:'Stat (immediately)',
      };
      const durMap = {
        '1 day':'1 day','2 days':'2 days','3 days':'3 days','5 days':'5 days',
        '7 days':'7 days','10 days':'10 days','14 days':'14 days',
        '1 month':'1 month','2 months':'2 months','3 months':'3 months',
        'ongoing':'Ongoing','till review':'Till review',
      };
      const lines = aiSuggest.prescription.split('\n').filter(l => l.trim());
      const newRows = lines.map(line => {
        // Group 4 anchored to known freq keywords so group 3 captures full quantity
        const m = line.match(/^(?:Tab\.|Cap\.|Syr\.|Inj\.|Oint\.|Drop[s]?\.?)?\s*(.+?)\s+(\d+\s*mg[\w/]*|\d+\s*mcg[\w/]*|\d+\s*ml[\w/]*|\d+\s*IU[\w/]*)?\s*[-–]\s*(.+?)\s+(OD|BD|BID|TDS|TID|QID|QDS|Q6H|Q8H|Q12H|HS|SOS|PRN|AC|PC|STAT)\s*[×x]\s*(.+)$/i);
        if (m) {
          const freqKey = m[4].trim().toUpperCase();
          const durRaw  = m[5].trim().toLowerCase();
          return {
            drugName:   m[1].trim(),
            strength:   m[2] || '',
            quantity:   m[3]?.trim() || '',
            directions: `${freqMap[freqKey] || m[4].trim()} | ${durMap[durRaw] || m[5].trim()}`,
            indication: aiSuggest.primaryDiagnosis || ''
          };
        }
        // Fallback: "Syrup DrugName FREQ x duration" — no dash/strength/quantity
        const m2 = line.match(/^(?:Syrup|Tablet|Capsule|Injection|Ointment|Drops?|Tab\.?|Cap\.?|Syr\.?|Inj\.?|Oint\.?)?\s*(.+?)\s+(OD|BD|BID|TDS|TID|QID|QDS|Q6H|Q8H|Q12H|HS|SOS|PRN|AC|PC|STAT)\s*[×x]\s*(.+)$/i);
        if (m2) {
          const freqKey = m2[2].trim().toUpperCase();
          const durRaw  = m2[3].trim().toLowerCase();
          return {
            drugName:   m2[1].trim(),
            strength:   '',
            quantity:   '',
            directions: `${freqMap[freqKey] || m2[2].trim()} | ${durMap[durRaw] || m2[3].trim()}`,
            indication: aiSuggest.primaryDiagnosis || ''
          };
        }
        return { drugName: line, strength: '', quantity: '', directions: '', indication: aiSuggest.primaryDiagnosis || '' };
      });
      setRxRows(prev => [...prev, ...newRows]);
    }
    setForm(f => ({
      ...f,
      icd10Code:           aiSuggest.icd10Code          || f.icd10Code,
      diagnosisDescription:aiSuggest.primaryDiagnosis   || f.diagnosisDescription,
      plan:                [
        aiSuggest.primaryDiagnosis ? `Primary: ${aiSuggest.primaryDiagnosis}` : '',
        aiSuggest.differentials?.length ? `Differentials: ${aiSuggest.differentials.join(', ')}` : '',
        aiSuggest.redFlags?.length ? `⚠ Watch for: ${aiSuggest.redFlags.join(', ')}` : '',
      ].filter(Boolean).join('\n') || f.plan,
      treatmentPlan:       [
        aiSuggest.treatmentPlan || '',
        aiSuggest.recommendedTests?.length ? `Tests: ${aiSuggest.recommendedTests.join(', ')}` : '',
      ].filter(Boolean).join('\n') || f.treatmentPlan,
      advice:              aiSuggest.advice              || f.advice,
    }));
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

              {/* ── AI Assist panel ── */}
              <div style={{ background:'#0f172a', border:'1px solid #1e3a5f', borderRadius:12, padding:16, marginBottom:16 }}>
                <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom: aiSuggest || aiLoading || aiError ? 12 : 0 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                    <span style={{ fontSize:16 }}>✦</span>
                    <span style={{ color:'#93c5fd', fontWeight:700, fontSize:13 }}>AI Clinical Assist</span>
                    <span style={{ color:'#334155', fontSize:10 }}>powered by Claude</span>
                  </div>
                  <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                    {aiSuggest && (
                      <button onClick={applyAISuggestion} style={{ background:'#22c55e22', border:'1px solid #22c55e66', color:'#22c55e', borderRadius:8, padding:'4px 14px', fontSize:12, cursor:'pointer', fontWeight:600 }}>
                        ✓ Apply to Form
                      </button>
                    )}
                    <button onClick={getAISuggestion} disabled={aiLoading}
                      style={{ background: aiLoading ? '#1e3a5f' : '#1d4ed8', border:'none', color:'#fff', borderRadius:8, padding:'6px 18px', fontSize:12, cursor: aiLoading ? 'wait' : 'pointer', fontWeight:600, display:'flex', alignItems:'center', gap:6 }}>
                      {aiLoading ? (
                        <><span style={{ display:'inline-block', width:10, height:10, border:'2px solid #93c5fd', borderTopColor:'transparent', borderRadius:'50%', animation:'spin 0.8s linear infinite' }} /> Analyzing...</>
                      ) : '✦ Get AI Suggestion'}
                    </button>
                  </div>
                </div>

                {/* Spinner keyframe */}
                <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

                {aiError && (
                  <div style={{ color:'#f87171', fontSize:12, background:'#1a0a0a', borderRadius:8, padding:'8px 12px' }}>
                    ⚠ {aiError}
                  </div>
                )}

                {aiSuggest && (
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                    {/* Left column */}
                    <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                      <AIBlock title="Primary Diagnosis" color="#60a5fa">
                        <div style={{ fontWeight:700, color:'#e2e8f0', fontSize:13 }}>{aiSuggest.primaryDiagnosis}</div>
                        <div style={{ color:'#64748b', fontSize:11, marginTop:2 }}>ICD-10: {aiSuggest.icd10Code}</div>
                        {aiSuggest.urgency && (
                          <span style={{ display:'inline-block', marginTop:6, fontSize:10, fontWeight:700, padding:'2px 8px', borderRadius:6,
                            background: aiSuggest.urgency === 'EMERGENCY' ? '#ef444433' : aiSuggest.urgency === 'URGENT' ? '#f5900033' : '#22c55e22',
                            color:       aiSuggest.urgency === 'EMERGENCY' ? '#f87171'  : aiSuggest.urgency === 'URGENT' ? '#fb923c'  : '#4ade80' }}>
                            {aiSuggest.urgency}
                          </span>
                        )}
                      </AIBlock>

                      <AIBlock title="Differential Diagnoses" color="#a78bfa">
                        {aiSuggest.differentials?.map((d, i) => (
                          <div key={i} style={{ color:'#cbd5e1', fontSize:12, padding:'2px 0' }}>• {d}</div>
                        ))}
                      </AIBlock>

                      <AIBlock title="Recommended Tests" color="#fbbf24">
                        {aiSuggest.recommendedTests?.map((t, i) => (
                          <div key={i} style={{ color:'#cbd5e1', fontSize:12, padding:'2px 0' }}>• {t}</div>
                        ))}
                      </AIBlock>

                      {aiSuggest.redFlags?.length > 0 && (
                        <AIBlock title="⚠ Red Flags to Watch" color="#ef4444">
                          {aiSuggest.redFlags.map((r, i) => (
                            <div key={i} style={{ color:'#fca5a5', fontSize:12, padding:'2px 0' }}>• {r}</div>
                          ))}
                        </AIBlock>
                      )}
                    </div>

                    {/* Right column */}
                    <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                      <AIBlock title="Prescription" color="#34d399">
                        <pre style={{ color:'#a7f3d0', fontSize:11, whiteSpace:'pre-wrap', fontFamily:'monospace', margin:0 }}>
                          {aiSuggest.prescription}
                        </pre>
                      </AIBlock>

                      <AIBlock title="Treatment Plan" color="#38bdf8">
                        <div style={{ color:'#bae6fd', fontSize:12, whiteSpace:'pre-wrap' }}>{aiSuggest.treatmentPlan}</div>
                      </AIBlock>

                      <AIBlock title="Advice to Patient" color="#f472b6">
                        <div style={{ color:'#fbcfe8', fontSize:12, whiteSpace:'pre-wrap' }}>{aiSuggest.advice}</div>
                      </AIBlock>
                    </div>
                  </div>
                )}
              </div>

              {/* Manual fields */}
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
              <PrescriptionTable
                rows={rxRows}
                onChange={setRxRows}
                medicines={medicines}
              />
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

// ── Prescription Table ──────────────────────────────────────────────────────
const EMPTY_ROW = () => ({ drugName:'', strength:'', quantity:'', directions:'', indication:'' });

const FREQ_OPTIONS = ['Once daily (OD)','Twice daily (BD)','Three times daily (TID)','Four times daily (QID)',
  'Every 6 hours (Q6H)','Every 8 hours (Q8H)','Every 12 hours (Q12H)','At bedtime (HS)','As needed (SOS/PRN)',
  'Before meals (AC)','After meals (PC)','Stat (immediately)'];

const DUR_OPTIONS = ['1 day','2 days','3 days','5 days','7 days','10 days','14 days','1 month','2 months','3 months','Ongoing','Till review'];

function PrescriptionTable({ rows, onChange, medicines }) {
  const [drugSearch, setDrugSearch] = useState({});   // rowIndex -> search text
  const [drugOpen, setDrugOpen]   = useState(null);   // rowIndex with open dropdown

  const addRow = () => onChange([...rows, EMPTY_ROW()]);
  const removeRow = (i) => onChange(rows.filter((_, idx) => idx !== i));
  const setCell = (i, key, val) => {
    const next = rows.map((r, idx) => idx === i ? { ...r, [key]: val } : r);
    onChange(next);
  };

  const pickDrug = (i, med) => {
    const next = rows.map((r, idx) => idx === i
      ? { ...r, drugName: med.medicineName, strength: med.strength || '' }
      : r);
    onChange(next);
    setDrugSearch(d => ({ ...d, [i]: '' }));
    setDrugOpen(null);
  };

  const filteredMeds = (i) => {
    const q = (drugSearch[i] || '').toLowerCase();
    if (!q) return [];
    return medicines.filter(m =>
      m.medicineName?.toLowerCase().includes(q) ||
      m.genericName?.toLowerCase().includes(q)
    ).slice(0, 10);
  };

  const th = { background:'#111827', color:'#6b7280', fontSize:10, fontWeight:700, textTransform:'uppercase',
    letterSpacing:0.5, padding:'8px 10px', textAlign:'left', borderBottom:'1px solid #1f2937', whiteSpace:'nowrap' };
  const td = { padding:'6px 4px', verticalAlign:'top', borderBottom:'1px solid #1a2030' };
  const inp = { background:'#0d1117', border:'1px solid #1f2937', borderRadius:6, color:'#e5e7eb',
    fontSize:12, padding:'5px 8px', width:'100%', outline:'none' };
  const sel = { ...inp, cursor:'pointer' };

  return (
    <div style={{ marginBottom:16 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
        <label style={s.label}>Prescription</label>
        <button onClick={addRow} style={{ background:'#1d4ed8', border:'none', color:'#fff', borderRadius:7,
          padding:'5px 14px', fontSize:12, cursor:'pointer', fontWeight:600 }}>+ Add Drug</button>
      </div>

      {rows.length === 0 ? (
        <div style={{ background:'#0d1117', border:'1px dashed #1f2937', borderRadius:8, padding:'24px',
          textAlign:'center', color:'#374151', fontSize:13 }}>
          No drugs added. Click <strong style={{ color:'#3b82f6' }}>+ Add Drug</strong> or use <strong style={{ color:'#a78bfa' }}>✦ AI Suggest</strong> in Diagnosis tab.
        </div>
      ) : (
        <div style={{ overflowX:'auto', borderRadius:10, border:'1px solid #1f2937' }}>
          <table style={{ width:'100%', borderCollapse:'collapse', fontSize:12 }}>
            <thead>
              <tr>
                <th style={{ ...th, width:30 }}>#</th>
                <th style={{ ...th, width:'22%' }}>Drug Name <span style={{ color:'#374151', fontWeight:400 }}>(from inventory)</span></th>
                <th style={{ ...th, width:'10%' }}>Strength</th>
                <th style={{ ...th, width:'10%' }}>Quantity</th>
                <th style={{ ...th, width:'16%' }}>Frequency</th>
                <th style={{ ...th, width:'12%' }}>Duration</th>
                <th style={{ ...th, width:'22%' }}>Indication / Intended Use</th>
                <th style={{ ...th, width:36 }}></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} style={{ background: i % 2 === 0 ? '#0a0f1a' : '#0d1117' }}>
                  <td style={{ ...td, color:'#4b5563', textAlign:'center', paddingLeft:8 }}>{i + 1}</td>

                  {/* Drug Name with inventory search */}
                  <td style={{ ...td, position:'relative', minWidth:160 }}>
                    <input style={{ ...inp, color: row.drugName ? '#e5e7eb' : '#6b7280' }}
                      value={drugOpen === i ? (drugSearch[i] ?? row.drugName) : row.drugName}
                      placeholder="Search inventory..."
                      onFocus={() => { setDrugOpen(i); setDrugSearch(d => ({ ...d, [i]: '' })); }}
                      onChange={e => { setDrugSearch(d => ({ ...d, [i]: e.target.value })); setDrugOpen(i); }}
                      onBlur={() => setTimeout(() => setDrugOpen(null), 150)}
                    />
                    {drugOpen === i && filteredMeds(i).length > 0 && (
                      <div style={{ position:'absolute', top:'100%', left:0, right:0, zIndex:999,
                        background:'#111827', border:'1px solid #374151', borderRadius:6, boxShadow:'0 8px 24px #000a',
                        maxHeight:200, overflowY:'auto' }}>
                        {filteredMeds(i).map(med => (
                          <div key={med.id}
                            onMouseDown={() => pickDrug(i, med)}
                            style={{ padding:'8px 10px', cursor:'pointer', borderBottom:'1px solid #1f2937' }}
                            onMouseEnter={e => e.currentTarget.style.background='#1f2937'}
                            onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                            <div style={{ color:'#e5e7eb', fontWeight:600 }}>{med.medicineName}</div>
                            <div style={{ color:'#6b7280', fontSize:10 }}>
                              {med.genericName && <span>{med.genericName} · </span>}
                              {med.dosageForm && <span>{med.dosageForm} · </span>}
                              <span style={{ color: med.stock > 10 ? '#22c55e' : '#ef4444' }}>Stock: {med.stock ?? '?'}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>

                  {/* Strength */}
                  <td style={td}>
                    <input style={inp} value={row.strength} placeholder="e.g. 500mg"
                      onChange={e => setCell(i, 'strength', e.target.value)} />
                  </td>

                  {/* Quantity */}
                  <td style={td}>
                    <input style={inp} value={row.quantity} placeholder="e.g. 1 tab"
                      onChange={e => setCell(i, 'quantity', e.target.value)} />
                  </td>

                  {/* Frequency */}
                  <td style={td}>
                    <select style={sel} value={row.directions?.split(' | ')[0] || ''}
                      onChange={e => {
                        const dur = row.directions?.split(' | ')[1] || '';
                        setCell(i, 'directions', e.target.value + (dur ? ' | ' + dur : ''));
                      }}>
                      <option value="">-- Frequency --</option>
                      {FREQ_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </td>

                  {/* Duration */}
                  <td style={td}>
                    <select style={sel} value={row.directions?.split(' | ')[1] || ''}
                      onChange={e => {
                        const freq = row.directions?.split(' | ')[0] || '';
                        setCell(i, 'directions', (freq ? freq + ' | ' : '') + e.target.value);
                      }}>
                      <option value="">-- Duration --</option>
                      {DUR_OPTIONS.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </td>

                  {/* Indication */}
                  <td style={td}>
                    <input style={inp} value={row.indication} placeholder="e.g. For fever / pain"
                      onChange={e => setCell(i, 'indication', e.target.value)} />
                  </td>

                  {/* Delete */}
                  <td style={{ ...td, textAlign:'center' }}>
                    <button onClick={() => removeRow(i)}
                      style={{ background:'#1a0a0a', border:'1px solid #3a1a1a', color:'#ef4444',
                        borderRadius:5, padding:'4px 8px', cursor:'pointer', fontSize:13 }}>✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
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

function AIBlock({ title, color, children }) {
  return (
    <div style={{ background:'#0a1628', border:`1px solid ${color}33`, borderRadius:8, padding:'10px 12px' }}>
      <div style={{ color, fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:1, marginBottom:6 }}>{title}</div>
      {children}
    </div>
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
