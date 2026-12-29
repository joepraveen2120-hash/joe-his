import { ArrowLeft, Building2, Check, AlertTriangle, Sparkles, RefreshCw, ArrowRight } from 'lucide-react';
import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import FilterPanel from '../../components/common/FilterPanel';

// Maps common radiology procedure names to DICOM modality codes
const PROCEDURE_MODALITY_MAP = {
  'X-Ray': 'X-Ray', 'Chest X-Ray': 'X-Ray', 'X-Ray Spine': 'X-Ray',
  'CT': 'CT Scan', 'CT Chest': 'CT Scan', 'CT Abdomen': 'CT Scan', 'CT Abdomen & Pelvis': 'CT Scan',
  'MRI': 'MRI', 'MRI Brain': 'MRI',
  'Ultrasound': 'Ultrasound', 'USG': 'Ultrasound', 'Ultrasound Abdomen': 'Ultrasound', 'USG Pelvis': 'Ultrasound',
  'Echocardiogram': 'Ultrasound', '2D Echo': 'Ultrasound',
  'Mammography': 'Mammography',
  'Bone Densitometry': 'DEXA Scan', 'DEXA': 'DEXA Scan',
  'ECG': 'Other', 'PET': 'PET Scan',
};

function guessModality(procedure) {
  for (const [key, mod] of Object.entries(PROCEDURE_MODALITY_MAP)) {
    if (procedure.toLowerCase().includes(key.toLowerCase())) return mod;
  }
  return 'Other';
}

const EMR_SECTIONS = [
  { key: 'summary',     label: 'Patient Summary', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>, group: 'Overview' },
  { key: 'subjective',  label: 'Subjective',      icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>, group: 'SOAP Notes' },
  { key: 'objective',   label: 'Objective',       icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4.8 2.3A.3.3 0 105 2H4a2 2 0 00-2 2v5a6 6 0 006 6 6 6 0 006-6V4a2 2 0 00-2-2h-1a.2.2 0 10.3.3"/><path d="M8 15v1a6 6 0 006 6v0a6 6 0 006-6v-4"/><circle cx="20" cy="10" r="2"/></svg>, group: 'SOAP Notes' },
  { key: 'assessment',  label: 'Assessment',      icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>, group: 'SOAP Notes' },
  { key: 'plan',        label: 'Plan',            icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>, group: 'SOAP Notes' },
  { key: 'orders',      label: 'Orders',          icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14.5 2v17.5c0 1.4-1.1 2.5-2.5 2.5s-2.5-1.1-2.5-2.5V2"/><path d="M8.5 2h7"/><path d="M14.5 16h-5"/></svg>, group: 'Clinical' },
  { key: 'prescription',label: 'Prescription',    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10.5 20H4a2 2 0 01-2-2V5c0-1.1.9-2 2-2h3.93a2 2 0 011.66.9l.82 1.2a2 2 0 001.66.9H20a2 2 0 012 2v2"/><circle cx="18" cy="18" r="3"/><path d="M18 15v6M15 18h6"/></svg>, group: 'Clinical' },
  { key: 'documents',   label: 'Documents',       icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>, group: 'Clinical' },
];

const empty = () => ({
  subjective: '', pastMedicalHistory: '', familyHistory: '', surgicalHistory: '',
  objective: '', assessment: '', icd10Code: '', diagnosisDescription: '',
  plan: '', prescription: '', treatmentPlan: '', advice: '', followUpDate: '',
});

export default function OPD() {
  const { user, hasPermission } = useAuth();
  const isAdmin  = user?.role === 'ADMIN';
  const canWrite = hasPermission('OPD_CREATE', 'OPD_EDIT');

  const [admitModal, setAdmitModal]   = useState(false);
  const [admitForm, setAdmitForm]     = useState({ admissionType:'Transfer from OPD', admissionReason:'' });
  const [admitSaving, setAdmitSaving] = useState(false);
  const [admitMsg, setAdmitMsg]       = useState(null);

  const [view, setView]         = useState('queue');   // 'queue' | 'consult' | 'history'
  const [queue, setQueue]       = useState([]);
  const [loading, setLoading]   = useState(false);
  const [historyList, setHistoryList]   = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyDate, setHistoryDate]   = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [selected, setSelected] = useState(null);      // appointment
  const [vitals, setVitals]     = useState(null);
  const [history, setHistory]   = useState([]);
  const [form, setForm]         = useState(empty());
  const [section, setSection]   = useState('summary');
  const [saving, setSaving]     = useState(false);
  const [saved, setSaved]       = useState(false);
  const [isDraft, setIsDraft]   = useState(true);
  const [labResults, setLabResults]   = useState([]);
  const [radOrders, setRadOrders]     = useState([]);
  const [encounters, setEncounters]   = useState([]);
  const [filter, setFilter]           = useState('ALL');
  const [queueSearch, setQueueSearch] = useState('');
  const [queueFrom, setQueueFrom]     = useState('');
  const [queueTo, setQueueTo]         = useState('');
  const [consultOutcome, setConsultOutcome]   = useState(null);  // 'ADMITTED_TO_IPD' etc.
  const [ipdEncounterNo, setIpdEncounterNo]   = useState(null);  // IP-XXXXXXXX-001
  const [aiSuggest, setAiSuggest] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError]   = useState('');
  const [medicines, setMedicines] = useState([]);
  const [rxRows, setRxRows]     = useState([]);  // structured prescription rows
  const [orderedTests, setOrderedTests] = useState({}); // { testName: category }
  const [orderMeta, setOrderMeta]       = useState({}); // per-item priority/notes/modality
  const [labSending, setLabSending]     = useState(false);
  const [radSending, setRadSending]     = useState(false);
  const [labSent, setLabSent]           = useState([]);  // sent test names
  const [radSent, setRadSent]           = useState([]);  // sent radiology names
  // Order review modals
  const [labModal, setLabModal]   = useState(null);  // { items:[{testName,testCategory,priority,clinicalNotes}] }
  const [radModal, setRadModal]   = useState(null);  // { items:[{procedure,modality,priority,clinicalHistory}] }
  // Radiology procedure master
  const [radProcs, setRadProcs]   = useState([]);    // all active procedures from master

  const loadQueue = useCallback(async (from, to) => {
    setLoading(true);
    try {
      const f = from !== undefined ? from : queueFrom;
      const t = to   !== undefined ? to   : queueTo;
      const params = (f || t) ? `?from=${f || ''}&to=${t || ''}` : '';
      const res = await api.get(`/consultations/queue${params}`);
      setQueue(Array.isArray(res.data) ? res.data : []);
    } catch { setQueue([]); }
    finally { setLoading(false); }
  }, [queueFrom, queueTo]);

  const loadHistory = useCallback(async (date) => {
    setHistoryLoading(true);
    try {
      const params = date ? `?date=${date}` : '';
      const res = await api.get(`/consultations/history${params}`);
      setHistoryList(Array.isArray(res.data) ? res.data : []);
    } catch { setHistoryList([]); }
    finally { setHistoryLoading(false); }
  }, []);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  // Persist orders to sessionStorage so they survive navigation away and back
  useEffect(() => {
    if (!selected?.id) return;
    sessionStorage.setItem(`orders_${selected.id}`, JSON.stringify({ orderedTests, orderMeta, labSent, radSent }));
  }, [orderedTests, orderMeta, labSent, radSent, selected?.id]);

  useEffect(() => {
    api.get('/medicines/active').then(r => setMedicines(Array.isArray(r.data) ? r.data : [])).catch(() => {});
  }, []);

  // Poll lab + radiology results every 30s while in consult view with pending orders
  useEffect(() => {
    if (view !== 'consult' || !selected?.patient?.id) return;
    if (labSent.length === 0 && radSent.length === 0) return;
    const id = setInterval(async () => {
      try {
        const [labRes, radRes] = await Promise.allSettled([
          api.get(`/lab/orders/patient/${selected.patient.id}`),
          api.get(`/radiology/orders/patient/${selected.patient.id}`),
        ]);
        if (labRes.status === 'fulfilled') setLabResults(labRes.value.data || []);
        if (radRes.status === 'fulfilled') setRadOrders(radRes.value.data || []);
      } catch {}
    }, 30000);
    return () => clearInterval(id);
  }, [view, selected?.patient?.id, labSent.length, radSent.length]);

  useEffect(() => {
    api.get('/radiology/procedures').then(r => setRadProcs(Array.isArray(r.data) ? r.data : [])).catch(() => {});
  }, []);

  const openConsult = async (appt) => {
    setSelected(appt);
    setForm(empty());
    setVitals(null);
    setHistory([]);
    setSaved(false);
    setSection('summary');
    setAiSuggest(null);
    setAiError('');
    setConsultOutcome(null);
    setIpdEncounterNo(null);
    setRxRows([]);
    setLabResults([]);
    setEncounters([]);
    // Automatically advance to IN_PROGRESS when doctor opens the consultation
    if (canWrite && appt.status === 'CHECKED_IN') {
      api.patch(`/appointments/${appt.id}/status?status=IN_PROGRESS`).catch(() => {});
    }
    // Restore orders from session if same appointment was open before
    const savedOrders = sessionStorage.getItem(`orders_${appt.id}`);
    if (savedOrders) {
      try {
        const { orderedTests: ot, orderMeta: om, labSent: ls, radSent: rs } = JSON.parse(savedOrders);
        setOrderedTests(ot || {});
        setOrderMeta(om || {});
        setLabSent(ls || []);
        setRadSent(rs || []);
      } catch { setOrderedTests({}); setOrderMeta({}); setLabSent([]); setRadSent([]); }
    } else {
      setOrderedTests({});
      setOrderMeta({});
      setLabSent([]);
      setRadSent([]);
    }

    // Load in parallel: existing consultation, latest vitals, patient history, lab results, radiology orders
    const [consultRes, vitalsRes, historyRes, labRes, radRes] = await Promise.allSettled([
      api.get(`/consultations/appointment/${appt.id}`),
      api.get(`/consultations/patient/${appt.patient.id}/vitals`),
      api.get(`/consultations/patient/${appt.patient.id}/history`),
      api.get(`/lab/orders/patient/${appt.patient.id}`),
      api.get(`/radiology/orders/patient/${appt.patient.id}`),
    ]);

    const c = consultRes.status === 'fulfilled' && consultRes.value.data; // empty: nothing written for this visit yet
    if (c) {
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
      setConsultOutcome(c.outcome || null);
      setIpdEncounterNo(c.ipdEncounterNumber || null);
      // Restore structured prescription rows if saved as JSON
      if (c.prescription) {
        try { setRxRows(JSON.parse(c.prescription)); } catch { setRxRows([]); }
      }
    }

    if (vitalsRes.status === 'fulfilled') {
      const v = vitalsRes.value.data || null;
      setVitals(v);
      // Pre-fill history fields from Triage vitals only when no consultation draft exists
      if (!c && v) {
        setForm(f => ({
          ...f,
          subjective:         v.chiefComplaint       || f.subjective,
          pastMedicalHistory: v.pastMedicalHistory   || f.pastMedicalHistory,
          familyHistory:      v.familyHistory         || f.familyHistory,
        }));
      }
    }
    if (historyRes.status === 'fulfilled') {
      const h = historyRes.value.data || [];
      setHistory(h);
      setEncounters(h);
    }
    if (labRes.status === 'fulfilled') setLabResults(labRes.value.data || []);
    if (radRes.status === 'fulfilled') setRadOrders(radRes.value.data || []);

    setView('consult');
  };

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const saveConsult = async (status) => {
    if (!selected) return;
    // Block save if any prescription row has a drug not selected from master
    const unlinked = rxRows.filter(r => r.drugName && !r.medicineId);
    if (unlinked.length > 0) {
      alert(`These drugs are not in the Medicine Master:\n${unlinked.map(r => r.drugName).join(', ')}\n\nPlease search and select from the master list.`);
      return;
    }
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
  "examinationFindings": "Brief summary of key positive and negative clinical findings from the examination data provided",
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
      const FREQ_RE = /\b(OD|BD|BID|TDS|TID|QID|QDS|Q6H|Q8H|Q12H|HS|SOS|PRN|AC|PC|STAT)\b/i;
      const DUR_RE  = /(\d+\s*(?:day|days|week|weeks|month|months)|ongoing|till\s*review|as\s*needed|stat)/i;
      const DOSE_RE = /(\d+(?:\.\d+)?\s*(?:mg|mcg|ml|mL|g|IU|units?|mmol)(?:\/\w+)?)/i;
      const QTY_RE  = /(\d+\s*(?:tablet|tab|capsule|cap|puff|drop|ml|mL|unit|sachet|patch)s?)/i;
      const PREFIX_RE = /^(?:Tab(?:let)?s?\.?|Cap(?:sule)?s?\.?|Syr(?:up)?\.?|Inj(?:ection)?\.?|Oint(?:ment)?\.?|Drops?\.?|Susp(?:ension)?\.?|Cream\.?|Gel\.?|Patch\.?|Inhaler\.?|IV\s*Fluid[s]?\.?)\s*/i;

      const lines = aiSuggest.prescription.split('\n').filter(l => l.trim());
      const newRows = lines.map(line => {
        // Strip leading numbering like "1." or "1)"
        const clean = line.replace(/^\d+[.)]\s*/, '').trim();

        // Extract freq and duration first (anchored matches)
        const freqMatch = clean.match(FREQ_RE);
        const freqKey   = freqMatch ? freqMatch[1].toUpperCase() : '';
        const freq      = freqMap[freqKey] || freqKey || '';

        // Duration: comes after freq keyword or after "x"/"×"
        let dur = '';
        const afterFreq = freqMatch ? clean.slice(clean.search(FREQ_RE) + freqMatch[0].length) : '';
        const durAfterX = afterFreq.match(/^\s*[×x]\s*(.+?)(?:\s*[-–,]|$)/i);
        if (durAfterX) {
          dur = durAfterX[1].trim();
        } else {
          const durMatch = clean.match(DUR_RE);
          if (durMatch) dur = durMatch[1].trim();
        }
        dur = durMap[dur.toLowerCase()] || dur;

        // Strip form prefix (Tab., Syrup, etc.) to get drug name + details
        const withoutPrefix = clean.replace(PREFIX_RE, '');

        // Extract dose strength
        const doseMatch = withoutPrefix.match(DOSE_RE);
        const strength  = doseMatch ? doseMatch[1].trim() : '';

        // Extract quantity (e.g. "1 tablet", "2 capsules", "5mL")
        const qtyMatch  = withoutPrefix.match(QTY_RE);
        const quantity  = qtyMatch ? qtyMatch[1].trim() : '';

        // Drug name: everything up to the first dose/freq/dash/quantity
        let drugName = withoutPrefix
          .replace(DOSE_RE, '')
          .replace(QTY_RE, '')
          .replace(FREQ_RE, '')
          .replace(DUR_RE, '')
          .replace(/[-–]\s*/g, '')
          .replace(/[×x]\s*/g, '')
          .replace(/\s{2,}/g, ' ')
          .trim()
          .replace(/[,;.]+$/, '');

        // If drugName still empty, use the cleaned line up to first number
        if (!drugName) {
          drugName = clean.replace(PREFIX_RE, '').split(/\d/)[0].trim();
        }

        return {
          drugName,
          strength,
          quantity,
          directions: freq && dur ? `${freq} | ${dur}` : freq || dur || '',
          indication: aiSuggest.primaryDiagnosis || '',
        };
      }).filter(r => r.drugName);
      setRxRows(prev => [...prev, ...newRows]);
    }
    setForm(f => ({
      ...f,
      icd10Code:           aiSuggest.icd10Code          || f.icd10Code,
      diagnosisDescription:aiSuggest.primaryDiagnosis   || f.diagnosisDescription,
      plan:                [
        aiSuggest.primaryDiagnosis ? `Primary: ${aiSuggest.primaryDiagnosis}` : '',
        aiSuggest.differentials?.length ? `Differentials: ${aiSuggest.differentials.join(', ')}` : '',
        aiSuggest.examinationFindings ? `Examination: ${aiSuggest.examinationFindings}` : '',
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

  const filtered = queue.filter(a => {
    const matchStatus = filter === 'ALL' || a.status === filter;
    const q = queueSearch.toLowerCase();
    const matchSearch = !q ||
      `${a.patient?.firstName || ''} ${a.patient?.lastName || ''}`.toLowerCase().includes(q) ||
      (a.patient?.mrn || '').toLowerCase().includes(q) ||
      (a.appointmentNumber || '').toLowerCase().includes(q) ||
      String(a.tokenNumber || '').toLowerCase().includes(q) ||
      `${a.doctor?.firstName || ''} ${a.doctor?.lastName || ''}`.toLowerCase().includes(q) ||
      (a.department?.name || '').toLowerCase().includes(q) ||
      (a.status || '').toLowerCase().includes(q) ||
      (a.visitType || '').toLowerCase().includes(q) ||
      (a.patient?.phone || '').toLowerCase().includes(q) ||
      (a.appointmentDate || '').toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  // ── CONSULTATION / EMR VIEW ──────────────────────────────────────────────
  if (view === 'consult' && selected) {
    const p = selected.patient;
    const age = p.dateOfBirth
      ? Math.floor((Date.now() - new Date(p.dateOfBirth)) / 31557600000)
      : '?';

    // Group sections for sidebar
    const groups = [...new Set(EMR_SECTIONS.map(s => s.group))];

    return (
      <>
      <div style={{ display:'flex', flexDirection:'column', height:'100%', minHeight:0, overflow:'hidden', background:'#f1f5f9' }}>
        <style>{`
          @keyframes spin { to { transform: rotate(360deg); } }
          ::-webkit-scrollbar { width:5px; height:5px; }
          ::-webkit-scrollbar-track { background:#f1f5f9; }
          ::-webkit-scrollbar-thumb { background:#cbd5e1; border-radius:3px; }
        `}</style>

        {/* ── Admitted to IPD banner ── */}
        {consultOutcome === 'ADMITTED_TO_IPD' && (
          <div style={{ background:'#ecfdf5', borderBottom:'2px solid #059669', padding:'8px 20px',
            display:'flex', alignItems:'center', justifyContent:'space-between', flexShrink:0 }}>
            <div style={{ display:'flex', alignItems:'center', gap:10 }}>
              <Building2 size={18} />
              <div>
                <span style={{ fontSize:13, fontWeight:700, color:'#065f46' }}>Patient Admitted to IPD</span>
                <span style={{ fontSize:12, color:'#047857', marginLeft:12 }}>
                  This OPD encounter is closed and read-only.
                  {ipdEncounterNo && <> IP Encounter: <strong>{ipdEncounterNo}</strong></>}
                </span>
              </div>
            </div>
            <span style={{ fontSize:11, background:'#059669', color:'#fff', padding:'3px 10px', borderRadius:20, fontWeight:700 }}>
              ADMITTED
            </span>
          </div>
        )}

        {/* ── Top bar ── */}
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
          padding:'10px 20px', background:'#ffffff', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
          <div style={{ display:'flex', alignItems:'center', gap:16 }}>
            <button onClick={() => setView('queue')}
              style={{ background:'none', border:'none', color:'#1e3a5f', cursor:'pointer', fontSize:13, display:'flex', alignItems:'center', gap:6 }}>
              <ArrowLeft size={14} /> Queue
            </button>
            <div style={{ width:1, height:20, background:'#e2e8f0' }} />
            <div>
              <div style={{ color:'#0f172a', fontWeight:700, fontSize:15 }}>
                {p.title} {p.firstName} {p.middleName || ''} {p.lastName}
              </div>
              <div style={{ display:'flex', gap:6, marginTop:3, flexWrap:'wrap' }}>
                <Tag>{p.mrn}</Tag>
                <Tag>{p.gender} · {age}y</Tag>
                {p.bloodGroup && <Tag>{p.bloodGroup}</Tag>}
                <Tag>Token #{selected.tokenNumber}</Tag>
                <Tag>{selected.appointmentNumber}</Tag>
              </div>
            </div>
          </div>
          <div style={{ display:'flex', gap:8, alignItems:'center' }}>
            <div style={{ textAlign:'right', marginRight:8 }}>
              <div style={{ color:'#64748b', fontSize:12 }}>Dr. {selected.doctor?.firstName} {selected.doctor?.lastName}</div>
              <div style={{ color:'#94a3b8', fontSize:11 }}>{selected.department?.name} · {selected.visitType}</div>
            </div>
            {saved && <span style={{ color:'#1e3a5f', fontSize:12, fontWeight:600, display:'flex', alignItems:'center', gap:4 }}><Check size={13} /> Saved</span>}
            {!canWrite && <span style={{ background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#64748b', padding:'7px 14px', borderRadius:7, fontSize:12, fontWeight:600 }}>View only</span>}
            {canWrite && consultOutcome !== 'ADMITTED_TO_IPD' && <button onClick={() => saveConsult('DRAFT')} disabled={saving}
              style={{ background:'#f1f5f9', border:'none', color:'#0f172a', padding:'8px 16px', borderRadius:7, cursor:'pointer', fontSize:13 }}>
              {saving ? 'Saving…' : 'Save Draft'}
            </button>}
            {canWrite && consultOutcome !== 'ADMITTED_TO_IPD' && (() => {
              // Lab: done when APPROVED or RELEASED
              const LAB_DONE = new Set(['APPROVED','RELEASED']);
              // Radiology: done when REPORTED, VERIFIED, APPROVED, or DELIVERED
              const RAD_DONE = new Set(['REPORTED','VERIFIED','APPROVED','DELIVERED']);

              // Filter to orders placed today for this patient (from labSent / radSent this visit)
              const pendingLab = labSent.length > 0
                ? labResults.filter(o =>
                    labSent.includes(o.testName) &&
                    !LAB_DONE.has(o.status)
                  )
                : [];

              const pendingRad = radSent.length > 0
                ? radOrders.filter(o =>
                    radSent.includes(o.procedure) &&
                    !RAD_DONE.has(o.status)
                  )
                : [];

              const pendingCount = pendingLab.length + pendingRad.length;
              const blocked = pendingCount > 0;

              const tooltip = blocked
                ? `Waiting for results: ${[
                    ...pendingLab.map(o => o.testName),
                    ...pendingRad.map(o => o.procedure),
                  ].join(', ')}`
                : '';

              return (
                <div style={{ position:'relative' }} title={tooltip}>
                  <button
                    onClick={() => !blocked && saveConsult('COMPLETED')}
                    disabled={saving || blocked}
                    style={{
                      background: blocked ? '#94a3b8' : '#1e3a5f',
                      border:'none', color:'#fff', padding:'8px 18px', borderRadius:7,
                      cursor: blocked ? 'not-allowed' : 'pointer',
                      fontSize:13, fontWeight:700, display:'flex', alignItems:'center', gap:6,
                      opacity: blocked ? 0.75 : 1,
                    }}>
                    {saving ? '…' : blocked
                      ? <><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> Waiting ({pendingCount})</>
                      : 'Complete & Close'}
                  </button>
                </div>
              );
            })()}
          </div>
        </div>

        {/* ── Vitals strip ── */}
        {vitals && (
          <div style={{ background:'#f8fafc', borderBottom:'1px solid #e2e8f0', padding:'8px 20px',
            display:'flex', gap:0, alignItems:'stretch', flexShrink:0, overflowX:'auto' }}>
            {[
              { label:'Temp',  val: vitals.temperature  ? `${vitals.temperature}°C`       : null, warn: vitals.temperature > 38 || vitals.temperature < 36 },
              { label:'Pulse', val: vitals.pulseRate     ? `${vitals.pulseRate} bpm`       : null, warn: vitals.pulseRate > 100 || vitals.pulseRate < 60 },
              { label:'BP',    val: vitals.bloodPressure || null,                                  warn: false },
              { label:'SpO2',  val: vitals.spo2          ? `${vitals.spo2}%`              : null, warn: vitals.spo2 < 95 },
              { label:'RR',    val: vitals.respirationRate ? `${vitals.respirationRate}/min` : null, warn: false },
              { label:'Sugar', val: vitals.bloodSugar    ? `${vitals.bloodSugar} mg/dL`  : null, warn: vitals.bloodSugar > 140 },
              { label:'BMI',   val: vitals.bmi            ? String(vitals.bmi)            : null, warn: false },
              { label:'Pain',  val: vitals.painScore != null ? `${vitals.painScore}/10`   : null, warn: vitals.painScore >= 7 },
            ].filter(({ val }) => val != null).map(({ label, val, warn }, idx, arr) => (
              <div key={label} style={{
                display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center',
                padding:'4px 16px', borderRight: idx < arr.length - 1 ? '1px solid #e2e8f0' : 'none',
                minWidth:72, flexShrink:0,
              }}>
                <span style={{ color:'#94a3b8', fontSize:9, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:2 }}>{label}</span>
                <span style={{ color: warn ? '#dc2626' : '#0f172a', fontSize:13, fontWeight:700, whiteSpace:'nowrap' }}>{val}</span>
              </div>
            ))}
            {vitals.chiefComplaint && (
              <div style={{ borderLeft:'1px solid #e2e8f0', marginLeft:4, paddingLeft:12, display:'flex', alignItems:'center', flex:1, minWidth:0 }}>
                <span style={{ color:'#94a3b8', fontSize:11, marginRight:4, flexShrink:0 }}>CC:</span>
                <span style={{ color:'#0f172a', fontSize:12, fontWeight:600, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{vitals.chiefComplaint}</span>
              </div>
            )}
            {vitals.riskAssessment && vitals.riskAssessment !== 'LOW' && (
              <div style={{ display:'flex', alignItems:'center', paddingLeft:12, flexShrink:0 }}>
                <span style={{ padding:'3px 10px', borderRadius:6, fontSize:11, fontWeight:700,
                  background: vitals.riskAssessment === 'CRITICAL' ? '#fee2e2' : '#fff7ed',
                  color:      vitals.riskAssessment === 'CRITICAL' ? '#dc2626' : '#d97706',
                  display:'flex', alignItems:'center', gap:4 }}>
                  <><AlertTriangle size={12} /> {vitals.riskAssessment}</>
                </span>
              </div>
            )}
          </div>
        )}

        {/* ── Body: Sidebar + Content ── */}
        <div style={{ display:'flex', flex:1, overflow:'hidden' }}>

          {/* LEFT SIDEBAR */}
          <div style={{ width:200, background:'#ffffff', borderRight:'1px solid #e2e8f0',
            overflowY:'auto', flexShrink:0, padding:'12px 0' }}>
            {groups.map(group => (
              <div key={group} style={{ marginBottom:8 }}>
                <div style={{ color:'#94a3b8', fontSize:10, fontWeight:700, textTransform:'uppercase',
                  letterSpacing:0.8, padding:'6px 16px 4px' }}>{group}</div>
                {EMR_SECTIONS.filter(sec => sec.group === group).map(sec => (
                  <button key={sec.key} onClick={() => setSection(sec.key)}
                    style={{ display:'flex', alignItems:'center', gap:10, width:'100%',
                      border:'none', padding:'9px 16px', cursor:'pointer', textAlign:'left',
                      borderLeft: section === sec.key ? '3px solid #3b82f6' : '3px solid transparent',
                      background: section === sec.key ? '#eff6ff' : 'none' }}>
                    <span style={{ color: section === sec.key ? '#1e3a5f' : '#94a3b8', display:'flex' }}>{sec.icon}</span>
                    <span style={{ color: section === sec.key ? '#1e3a5f' : '#64748b', fontSize:13, fontWeight: section === sec.key ? 600 : 400 }}>
                      {sec.label}
                    </span>
                  </button>
                ))}
                <div style={{ height:1, background:'#e2e8f0', margin:'6px 16px' }} />
              </div>
            ))}

            {/* Completion status */}
            <div style={{ padding:'8px 16px', marginTop:4 }}>
              <div style={{ color:'#94a3b8', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.8, marginBottom:8 }}>Completion</div>
              {[
                { label:'Subjective', done: !!form.subjective },
                { label:'Objective',  done: !!form.objective },
                { label:'Assessment', done: !!form.icd10Code || !!form.diagnosisDescription },
                { label:'Plan',       done: !!form.treatmentPlan },
                { label:'Rx',         done: rxRows.length > 0 },
              ].map(({ label, done }) => (
                <div key={label} style={{ display:'flex', alignItems:'center', gap:6, marginBottom:5 }}>
                  <div style={{ width:8, height:8, borderRadius:'50%', background: done ? '#1e3a5f' : '#e2e8f0', flexShrink:0 }} />
                  <span style={{ color: done ? '#16a34a' : '#94a3b8', fontSize:11 }}>{label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* MAIN CONTENT */}
          <div style={{ flex:1, overflowY:'auto', padding:24 }}>

            {/* ══ PATIENT SUMMARY ══ */}
            {section === 'summary' && (() => {
              const rxHistory = encounters.flatMap(e => { try { return JSON.parse(e.prescription || '[]'); } catch { return []; } });
              const activeDx  = encounters.filter(e => e.diagnosisDescription || e.icd10Code);
              const CRIT_LOW  = { 'Serum Potassium':2.5,'Haemoglobin':5,'Blood Glucose (Fasting)':40,'Serum Sodium':120,'Platelet Count':20 };
              const CRIT_HIGH = { 'Serum Potassium':6,'Blood Glucose (Fasting)':500,'Serum Sodium':160,'Serum Creatinine':10,'TSH':100 };
              const isCrit = r => { if (!r.result) return false; const n=parseFloat(r.result?.match(/[\d.]+/)?.[0]); if (!isNaN(n)){ if(CRIT_LOW[r.testName]&&n<CRIT_LOW[r.testName])return true; if(CRIT_HIGH[r.testName]&&n>CRIT_HIGH[r.testName])return true; } return r.testName==='Troponin I'&&/positive|elevated/i.test(r.result); };
              const labStatusC = { ORDERED:{bg:'#f1f5f9',c:'#475569'}, PROCESSING:{bg:'#fef3c7',c:'#92400e'}, COMPLETED:{bg:'#f0fdf4',c:'#166534'}, APPROVED:{bg:'#eff6ff',c:'#1e40af'}, RELEASED:{bg:'#dbeafe',c:'#1e3a5f'} };
              const radStatusC = { SCHEDULED:{bg:'#f3f4f6',c:'#6b7280'}, IN_PROGRESS:{bg:'#fef3c7',c:'#92400e'}, REPORTED:{bg:'#f0fdf4',c:'#166534'}, VERIFIED:{bg:'#eff6ff',c:'#1e40af'}, APPROVED:{bg:'#dbeafe',c:'#1e3a5f'}, DELIVERED:{bg:'#dcfce7',c:'#15803d'} };
              const hasCritical = labResults.some(isCrit);
              const hasAllergy  = !!vitals?.allergies;
              const pendingLabCount = labResults.filter(r => !['APPROVED','RELEASED'].includes(r.status)).length;
              const pendingRadCount = radOrders.filter(r => !['REPORTED','VERIFIED','APPROVED','DELIVERED'].includes(r.status)).length;
              return (
              <div style={{ maxWidth:'100%' }}>

                {/* ── 3. Alerts & Clinical Flags ── */}
                {(hasAllergy || hasCritical || vitals?.pain >= 7) && (
                  <div style={{ ...sumCard, marginBottom:16, border:'1px solid #fca5a5', background:'#fff5f5' }}>
                    <SumHead style={{ color:'#dc2626' }}><><AlertTriangle size={13} /> Alerts &amp; Clinical Flags</></SumHead>
                    <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                      {hasAllergy && <div style={{ display:'flex', gap:8, alignItems:'center' }}><span style={{ background:'#fee2e2', color:'#dc2626', borderRadius:4, padding:'2px 8px', fontSize:11, fontWeight:700, flexShrink:0 }}>ALLERGY</span><span style={{ color:'#374151', fontSize:12 }}>{vitals.allergies}</span></div>}
                      {hasCritical && labResults.filter(isCrit).map((r,i)=>(
                        <div key={i} style={{ display:'flex', gap:8, alignItems:'center' }}><span style={{ background:'#fee2e2', color:'#dc2626', borderRadius:4, padding:'2px 8px', fontSize:11, fontWeight:700, flexShrink:0 }}>CRITICAL</span><span style={{ color:'#374151', fontSize:12 }}>{r.testName}: {r.result}</span></div>
                      ))}
                      {vitals?.pain >= 7 && <div style={{ display:'flex', gap:8, alignItems:'center' }}><span style={{ background:'#fef3c7', color:'#92400e', borderRadius:4, padding:'2px 8px', fontSize:11, fontWeight:700, flexShrink:0 }}>HIGH PAIN</span><span style={{ color:'#374151', fontSize:12 }}>Pain score {vitals.pain}/10</span></div>}
                    </div>
                  </div>
                )}

                {/* ── 4 & 5. Demographics + Contact ── */}
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
                  <div style={sumCard}>
                    <SumHead>Demographics</SumHead>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                      {[
                        ['Full Name', `${p.title||''} ${p.firstName} ${p.middleName||''} ${p.lastName}`.trim()],
                        ['MRN',       p.mrn],
                        ['Date of Birth', p.dateOfBirth ? new Date(p.dateOfBirth).toLocaleDateString('en-GB') : '—'],
                        ['Age',       `${age} years`],
                        ['Gender',    p.gender || '—'],
                        ['Blood Group', p.bloodGroup || '—'],
                        ['Nationality', p.nationality || '—'],
                        ['Religion',  p.religion || '—'],
                      ].map(([k,v])=>(
                        <div key={k}>
                          <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', letterSpacing:0.4, marginBottom:1 }}>{k}</div>
                          <div style={{ color:'#1e293b', fontSize:12, fontWeight: k==='MRN'?700:400, fontFamily: k==='MRN'?'monospace':'inherit' }}>{v}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div style={sumCard}>
                    <SumHead>Contact &amp; Emergency Contact</SumHead>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                      {[
                        ['Phone',    p.phone || '—'],
                        ['Email',    p.email || '—'],
                        ['Address',  p.address || '—'],
                        ['City',     p.city || '—'],
                        ['Emergency Contact', p.emergencyContactName || '—'],
                        ['Emergency Phone',   p.emergencyContactPhone || '—'],
                        ['Relationship',      p.emergencyContactRelation || '—'],
                        ['Occupation',        p.occupation || '—'],
                      ].map(([k,v])=>(
                        <div key={k}>
                          <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', letterSpacing:0.4, marginBottom:1 }}>{k}</div>
                          <div style={{ color:'#1e293b', fontSize:12 }}>{v}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* ── 6. Insurance ── */}
                <div style={{ ...sumCard, marginBottom:16 }}>
                  <SumHead>Insurance / Payer Summary</SumHead>
                  {p.insurancePolicyNumber || p.insuranceProvider ? (
                    <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:10 }}>
                      {[
                        ['Provider',    p.insuranceProvider || '—'],
                        ['Policy #',    p.insurancePolicyNumber || '—'],
                        ['Valid Until', p.insuranceValidUntil ? new Date(p.insuranceValidUntil).toLocaleDateString('en-GB') : '—'],
                        ['Type',        p.payerType || 'Private'],
                      ].map(([k,v])=>(
                        <div key={k}>
                          <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', letterSpacing:0.4, marginBottom:1 }}>{k}</div>
                          <div style={{ color:'#1e293b', fontSize:12, fontWeight:500 }}>{v}</div>
                        </div>
                      ))}
                    </div>
                  ) : <div style={{ color:'#94a3b8', fontSize:12 }}>No insurance on file — Self-pay</div>}
                </div>

                {/* ── 7 & 8. Clinical Snapshot + Vitals ── */}
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
                  <div style={sumCard}>
                    <SumHead>Clinical Snapshot</SumHead>
                    <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                      {[
                        ['Chief Complaint', form.subjective || vitals?.chiefComplaint || '—'],
                        ['Diagnosis', form.diagnosisDescription || (activeDx[0]?.diagnosisDescription) || '—'],
                        ['ICD-10', form.icd10Code || (activeDx[0]?.icd10Code) || '—'],
                        ['Assessment', form.assessment ? form.assessment.slice(0,100)+(form.assessment.length>100?'…':'') : '—'],
                        ['Plan', form.plan ? form.plan.slice(0,100)+(form.plan.length>100?'…':'') : '—'],
                        ['Advice', form.advice || '—'],
                      ].map(([k,v])=>(
                        <div key={k} style={{ display:'grid', gridTemplateColumns:'110px 1fr', gap:6, borderBottom:'1px solid #f1f5f9', paddingBottom:5 }}>
                          <span style={{ color:'#94a3b8', fontSize:11 }}>{k}</span>
                          <span style={{ color:'#1e293b', fontSize:12 }}>{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div style={sumCard}>
                    <SumHead>Current Vitals</SumHead>
                    {vitals ? (
                      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                        {[
                          ['Temperature', vitals.temperature ? `${vitals.temperature} °C` : '—'],
                          ['Pulse', vitals.pulseRate ? `${vitals.pulseRate} bpm` : '—'],
                          ['Blood Pressure', vitals.bloodPressure || '—'],
                          ['SpO₂', vitals.spo2 ? `${vitals.spo2}%` : '—'],
                          ['Resp Rate', vitals.respiratoryRate ? `${vitals.respiratoryRate}/min` : '—'],
                          ['Blood Sugar', vitals.bloodSugar ? `${vitals.bloodSugar} mg/dL` : '—'],
                          ['BMI', vitals.bmi ? `${vitals.bmi}` : '—'],
                          ['Pain Score', vitals.pain != null ? `${vitals.pain}/10` : '—'],
                          ['Weight', vitals.weight ? `${vitals.weight} kg` : '—'],
                          ['Height', vitals.height ? `${vitals.height} cm` : '—'],
                        ].map(([k,v])=>(
                          <div key={k}>
                            <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', letterSpacing:0.4, marginBottom:1 }}>{k}</div>
                            <div style={{ color:'#1e293b', fontSize:13, fontWeight:600 }}>{v}</div>
                          </div>
                        ))}
                      </div>
                    ) : <div style={{ color:'#94a3b8', fontSize:12 }}>No vitals recorded</div>}
                    {vitals && <div style={{ paddingTop:10, overflow:'visible' }}><VitalsChart vitals={vitals} /></div>}
                  </div>
                </div>

                {/* ── 9 & 10. Allergies + Problem List ── */}
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
                  <div style={sumCard}>
                    <SumHead>Allergies / Alerts</SumHead>
                    {hasAllergy
                      ? <div style={{ background:'#fee2e2', border:'1px solid #fca5a5', borderRadius:8, padding:'10px 12px', color:'#dc2626', fontSize:13, fontWeight:600, lineHeight:1.6 }}>{vitals.allergies}</div>
                      : <div style={{ color:'#16a34a', fontSize:12, fontWeight:600, display:'flex', alignItems:'center', gap:4 }}><><Check size={13} /> No Known Drug Allergies (NKDA)</></div>}
                    {vitals?.adverseReactions && <div style={{ marginTop:8, color:'#92400e', fontSize:12 }}>Adverse Reactions: {vitals.adverseReactions}</div>}
                  </div>
                  <div style={sumCard}>
                    <SumHead>Problem List / Diagnoses</SumHead>
                    {activeDx.length === 0
                      ? <div style={{ color:'#94a3b8', fontSize:12 }}>No active problems recorded</div>
                      : activeDx.slice(0,6).map((e,i)=>(
                        <div key={i} style={{ display:'flex', gap:8, alignItems:'flex-start', borderBottom:'1px solid #f1f5f9', paddingBottom:6, marginBottom:6 }}>
                          {e.icd10Code && <span style={{ background:'#f1f5f9', color:'#475569', fontSize:10, fontWeight:700, padding:'2px 6px', borderRadius:4, fontFamily:'monospace', flexShrink:0 }}>{e.icd10Code}</span>}
                          <div>
                            <div style={{ color:'#0f172a', fontSize:12, fontWeight:600 }}>{e.diagnosisDescription || '—'}</div>
                            {e.consultedAt && <div style={{ color:'#94a3b8', fontSize:10 }}>{new Date(e.consultedAt).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}</div>}
                          </div>
                        </div>
                      ))
                    }
                  </div>
                </div>

                {/* ── 11. Medication Summary ── */}
                <div style={{ ...sumCard, marginBottom:16 }}>
                  <SumHead>Medication Summary</SumHead>
                  {vitals?.currentMedications
                    ? <div style={{ color:'#374151', fontSize:13, lineHeight:1.8, whiteSpace:'pre-wrap', marginBottom:8 }}>{vitals.currentMedications}</div>
                    : null}
                  {rxHistory.length > 0 ? (
                    <div>
                      {vitals?.currentMedications && <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', marginBottom:6, marginTop:4 }}>From Prescription History</div>}
                      <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
                        {rxHistory.slice(0,12).map((rx,i)=>(
                          <span key={i} style={{ background:'#eff6ff', color:'#1e3a5f', fontSize:12, padding:'3px 10px', borderRadius:16, border:'1px solid #bfdbfe' }}>
                            {rx.drugName}{rx.strength ? ` ${rx.strength}` : ''}{rx.directions ? ` · ${rx.directions.split('|')[0].trim()}` : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : !vitals?.currentMedications && <div style={{ color:'#94a3b8', fontSize:12 }}>No medication history</div>}
                </div>

                {/* ── 12 & 13. Lab + Radiology ── */}
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
                  <div style={sumCard}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
                      <SumHead style={{ marginBottom:0 }}>Lab Summary</SumHead>
                      {pendingLabCount > 0 && <span style={{ background:'#fef3c7', color:'#92400e', borderRadius:20, padding:'2px 8px', fontSize:10, fontWeight:700 }}>{pendingLabCount} pending</span>}
                    </div>
                    {labResults.length === 0
                      ? <div style={{ color:'#94a3b8', fontSize:12 }}>No lab orders on record</div>
                      : labResults.slice(0,8).map((r,i)=>{
                          const crit = isCrit(r);
                          const sc = crit ? {bg:'#fee2e2',c:'#991b1b'} : (labStatusC[r.status]||{bg:'#f8fafc',c:'#64748b'});
                          return (
                            <div key={i} style={{ borderBottom:'1px solid #f1f5f9', paddingBottom:7, marginBottom:7 }}>
                              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                                <span style={{ color:'#0f172a', fontSize:12, fontWeight:600, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', flex:1 }}>{r.testName}</span>
                                <span style={{ background:sc.bg, color:sc.c, fontSize:9, fontWeight:700, padding:'2px 7px', borderRadius:10, textTransform:'uppercase', flexShrink:0, marginLeft:8 }}>{r.status}</span>
                              </div>
                              <div style={{ color:'#94a3b8', fontSize:10 }}>{r.testCategory}{r.collectionDate ? ` · ${new Date(r.collectionDate).toLocaleDateString('en-GB',{day:'2-digit',month:'short'})}` : ''}</div>
                              {r.result && <div style={{ color: crit ? '#dc2626' : '#374151', fontSize:11, marginTop:2, overflow:'hidden', display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical' }}>{r.result}</div>}
                            </div>
                          );
                        })
                    }
                  </div>
                  <div style={sumCard}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
                      <SumHead style={{ marginBottom:0 }}>Radiology Summary</SumHead>
                      {pendingRadCount > 0 && <span style={{ background:'#fef3c7', color:'#92400e', borderRadius:20, padding:'2px 8px', fontSize:10, fontWeight:700 }}>{pendingRadCount} pending</span>}
                    </div>
                    {radOrders.length === 0
                      ? <div style={{ color:'#94a3b8', fontSize:12 }}>No radiology orders on record</div>
                      : radOrders.slice(0,8).map((r,i)=>{
                          const sc = radStatusC[r.status]||{bg:'#f8fafc',c:'#64748b'};
                          return (
                            <div key={i} style={{ borderBottom:'1px solid #f1f5f9', paddingBottom:7, marginBottom:7 }}>
                              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                                <span style={{ color:'#0f172a', fontSize:12, fontWeight:600, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', flex:1 }}>{r.procedure}</span>
                                <span style={{ background:sc.bg, color:sc.c, fontSize:9, fontWeight:700, padding:'2px 7px', borderRadius:10, textTransform:'uppercase', flexShrink:0, marginLeft:8 }}>{r.status}</span>
                              </div>
                              <div style={{ color:'#94a3b8', fontSize:10 }}>{r.modality}{r.scheduledDate ? ` · ${new Date(r.scheduledDate).toLocaleDateString('en-GB',{day:'2-digit',month:'short'})}` : ''}</div>
                              {r.findings && <div style={{ color:'#374151', fontSize:11, marginTop:2, overflow:'hidden', display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical' }}>{r.findings}</div>}
                            </div>
                          );
                        })
                    }
                  </div>
                </div>

                {/* ── 14–18. Procedure / Admission / Nursing / Billing / Documents ── */}
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:16, marginBottom:16 }}>
                  <div style={sumCard}>
                    <SumHead>Procedure / Surgery Summary</SumHead>
                    {encounters.filter(e=>e.plan&&/surgery|procedure|operation/i.test(e.plan)).length > 0
                      ? encounters.filter(e=>e.plan&&/surgery|procedure|operation/i.test(e.plan)).slice(0,3).map((e,i)=>(
                          <div key={i} style={{ borderBottom:'1px solid #f1f5f9', paddingBottom:6, marginBottom:6 }}>
                            <div style={{ color:'#0f172a', fontSize:12, fontWeight:600 }}>{e.diagnosisDescription || '—'}</div>
                            <div style={{ color:'#94a3b8', fontSize:10 }}>{e.consultedAt ? new Date(e.consultedAt).toLocaleDateString('en-GB') : ''}</div>
                            <div style={{ color:'#374151', fontSize:11, marginTop:2 }}>{e.plan?.slice(0,80)}</div>
                          </div>
                        ))
                      : <div style={{ color:'#94a3b8', fontSize:12 }}>No procedures on record</div>}
                  </div>
                  <div style={sumCard}>
                    <SumHead>Admission / Bed Summary</SumHead>
                    <div style={{ color:'#94a3b8', fontSize:12 }}>No active admission</div>
                    <div style={{ marginTop:8, color:'#64748b', fontSize:12 }}>Visit Type: {selected?.visitType || 'OPD'}</div>
                  </div>
                  <div style={sumCard}>
                    <SumHead>Nursing Summary</SumHead>
                    {vitals ? (
                      <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
                        {vitals.chiefComplaint && <div style={{ color:'#374151', fontSize:12 }}>CC: {vitals.chiefComplaint.slice(0,80)}</div>}
                        {vitals.allergies && <div style={{ color:'#dc2626', fontSize:12, fontWeight:600 }}>Allergy: {vitals.allergies}</div>}
                        {vitals.currentMedications && <div style={{ color:'#374151', fontSize:12 }}>Meds: {vitals.currentMedications.slice(0,60)}</div>}
                        {vitals.notes && <div style={{ color:'#64748b', fontSize:11 }}>{vitals.notes.slice(0,80)}</div>}
                        {!vitals.chiefComplaint && !vitals.allergies && !vitals.currentMedications && <div style={{ color:'#94a3b8', fontSize:12 }}>No nursing notes</div>}
                      </div>
                    ) : <div style={{ color:'#94a3b8', fontSize:12 }}>No nursing data</div>}
                  </div>
                </div>

                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
                  <div style={sumCard}>
                    <SumHead>Billing / Outstanding Summary</SumHead>
                    <div style={{ color:'#94a3b8', fontSize:12 }}>No outstanding bills</div>
                    <div style={{ marginTop:8, display:'flex', gap:8 }}>
                      <span style={{ background:'#f0fdf4', color:'#15803d', borderRadius:16, padding:'2px 10px', fontSize:11, fontWeight:600, border:'1px solid #86efac' }}>Self-pay</span>
                    </div>
                  </div>
                  <div style={sumCard}>
                    <SumHead>Documents / Reports</SumHead>
                    {encounters.filter(e=>e.status==='COMPLETED').length > 0
                      ? encounters.filter(e=>e.status==='COMPLETED').slice(0,4).map((e,i)=>(
                          <div key={i} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', borderBottom:'1px solid #f1f5f9', paddingBottom:5, marginBottom:5 }}>
                            <span style={{ color:'#1e3a5f', fontSize:12 }}>Consultation Note — {e.consultedAt ? new Date(e.consultedAt).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}) : '—'}</span>
                            <span style={{ background:'#f1f5f9', color:'#475569', fontSize:10, padding:'2px 6px', borderRadius:4 }}>PDF</span>
                          </div>
                        ))
                      : <div style={{ color:'#94a3b8', fontSize:12 }}>No documents on file</div>}
                  </div>
                </div>

                {/* ── 19. Visit History / Encounter Timeline ── */}
                <div style={{ ...sumCard, marginBottom:16 }}>
                  <SumHead>Visit History / Encounter Timeline</SumHead>
                  {encounters.length === 0
                    ? <div style={{ color:'#94a3b8', fontSize:12 }}>No past encounters</div>
                    : <div style={{ position:'relative' }}>
                        <div style={{ position:'absolute', left:10, top:0, bottom:0, width:2, background:'#e2e8f0' }} />
                        {encounters.slice(0,8).map((e,i)=>(
                          <div key={i} style={{ display:'flex', gap:14, marginBottom:12, position:'relative' }}>
                            <div style={{ width:20, height:20, borderRadius:'50%', background: e.status==='COMPLETED'?'#1e3a5f':'#d97706', flexShrink:0, marginTop:1, border:'2px solid #fff', boxShadow:'0 0 0 2px '+(e.status==='COMPLETED'?'#bfdbfe':'#fde68a'), zIndex:1 }} />
                            <div style={{ flex:1 }}>
                              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                                <span style={{ color:'#0f172a', fontSize:12, fontWeight:600 }}>{e.diagnosisDescription || 'Consultation'}</span>
                                <span style={{ color:'#64748b', fontSize:11 }}>{e.consultedAt ? new Date(e.consultedAt).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}) : '—'}</span>
                              </div>
                              {e.icd10Code && <span style={{ color:'#94a3b8', fontSize:10, fontFamily:'monospace' }}>{e.icd10Code}</span>}
                              {e.assessment && <div style={{ color:'#64748b', fontSize:11, marginTop:2 }}>{e.assessment.slice(0,100)}{e.assessment.length>100?'…':''}</div>}
                            </div>
                          </div>
                        ))}
                      </div>
                  }
                </div>

                {/* ── 20. Pending Orders ── */}
                {(pendingLabCount > 0 || pendingRadCount > 0 || rxRows.length > 0) && (
                  <div style={{ ...sumCard, marginBottom:16, border:'1px solid #fde68a', background:'#fffbeb' }}>
                    <SumHead>Pending Orders / Tasks</SumHead>
                    <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                      {labResults.filter(r=>!['APPROVED','RELEASED'].includes(r.status)).map((r,i)=>(
                        <div key={i} style={{ display:'flex', gap:8, alignItems:'center' }}>
                          <span style={{ background:'#dbeafe', color:'#1e3a5f', borderRadius:4, padding:'2px 8px', fontSize:10, fontWeight:700, flexShrink:0 }}>LAB</span>
                          <span style={{ color:'#374151', fontSize:12 }}>{r.testName}</span>
                          <span style={{ marginLeft:'auto', background:'#fef3c7', color:'#92400e', fontSize:10, padding:'1px 6px', borderRadius:8 }}>{r.status}</span>
                        </div>
                      ))}
                      {radOrders.filter(r=>!['REPORTED','VERIFIED','APPROVED','DELIVERED'].includes(r.status)).map((r,i)=>(
                        <div key={i} style={{ display:'flex', gap:8, alignItems:'center' }}>
                          <span style={{ background:'#ede9fe', color:'#7c3aed', borderRadius:4, padding:'2px 8px', fontSize:10, fontWeight:700, flexShrink:0 }}>RAD</span>
                          <span style={{ color:'#374151', fontSize:12 }}>{r.procedure}</span>
                          <span style={{ marginLeft:'auto', background:'#fef3c7', color:'#92400e', fontSize:10, padding:'1px 6px', borderRadius:8 }}>{r.status}</span>
                        </div>
                      ))}
                      {rxRows.length > 0 && (
                        <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                          <span style={{ background:'#dcfce7', color:'#15803d', borderRadius:4, padding:'2px 8px', fontSize:10, fontWeight:700, flexShrink:0 }}>RX</span>
                          <span style={{ color:'#374151', fontSize:12 }}>{rxRows.length} medicine{rxRows.length>1?'s':''} prescribed — pending pharmacy sync</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ── 21 & 22. Follow-Up + Audit ── */}
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
                  <div style={sumCard}>
                    <SumHead>Discharge / Follow-Up Summary</SumHead>
                    <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                      {[
                        ['Follow-Up Date', form.followUpDate || '—'],
                        ['Advice', form.advice || '—'],
                        ['Treatment Plan', form.treatmentPlan ? form.treatmentPlan.slice(0,100)+(form.treatmentPlan.length>100?'…':'') : '—'],
                      ].map(([k,v])=>(
                        <div key={k} style={{ display:'grid', gridTemplateColumns:'110px 1fr', gap:6, borderBottom:'1px solid #f1f5f9', paddingBottom:4 }}>
                          <span style={{ color:'#94a3b8', fontSize:11 }}>{k}</span>
                          <span style={{ color:'#1e293b', fontSize:12 }}>{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div style={sumCard}>
                    <SumHead>Audit / System Info</SumHead>
                    <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                      {[
                        ['Consultation ID', form.id || '—'],
                        ['Appointment #',   selected?.appointmentNumber || '—'],
                        ['Created At',      selected?.createdAt ? new Date(selected.createdAt).toLocaleString('en-GB') : '—'],
                        ['Last Updated',    selected?.updatedAt ? new Date(selected.updatedAt).toLocaleString('en-GB') : '—'],
                        ['Status',          isDraft ? 'DRAFT' : 'COMPLETED'],
                        ['Recorded By',     selected?.doctor ? `Dr. ${selected.doctor.firstName} ${selected.doctor.lastName}` : '—'],
                      ].map(([k,v])=>(
                        <div key={k} style={{ display:'grid', gridTemplateColumns:'110px 1fr', gap:6, borderBottom:'1px solid #f1f5f9', paddingBottom:4 }}>
                          <span style={{ color:'#94a3b8', fontSize:11 }}>{k}</span>
                          <span style={{ color:'#1e293b', fontSize:12, fontFamily: k==='Consultation ID'||k==='Appointment #'?'monospace':'inherit' }}>{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Quick nav */}
                <div style={{ display:'flex', gap:10, flexWrap:'wrap' }}>
                  {[
                    { key:'subjective',   label:'Open SOAP Notes' },
                    { key:'orders',       label:'New Lab Order'   },
                    { key:'prescription', label:'Prescribe'       },
                  ].map(({ key, label }) => (
                    <button key={key} onClick={() => setSection(key)}
                      style={{ background:'#1e3a5f', border:'none', color:'#fff',
                        borderRadius:8, padding:'8px 18px', fontSize:13, cursor:'pointer', fontWeight:600,
                        display:'flex', alignItems:'center', gap:6 }}>
                      <>{label} <ArrowRight size={12} /></>
                    </button>
                  ))}
                </div>

              </div>
              );
            })()}

            {/* ══ SUBJECTIVE ══ */}
            {section === 'subjective' && (
              <div style={{ display:'grid', gridTemplateColumns:'1fr 300px', gap:20 }}>
                <div>
                  <SectionHeader icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>} title="Subjective" subtitle="Patient complaints, symptoms & history" />
                  <TArea label="Chief Complaint / Presenting Illness" value={form.subjective}
                    onChange={v => set('subjective', v)} rows={5}
                    placeholder="Describe the patient's current complaints and history of present illness…" />
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
                    <TArea label="Past Medical History" value={form.pastMedicalHistory}
                      onChange={v => set('pastMedicalHistory', v)} rows={4}
                      placeholder="Hypertension, Diabetes, previous illnesses…" />
                    <TArea label="Family History" value={form.familyHistory}
                      onChange={v => set('familyHistory', v)} rows={4}
                      placeholder="Family history of relevant conditions…" />
                  </div>
                  <TArea label="Surgical / Hospitalization History" value={form.surgicalHistory}
                    onChange={v => set('surgicalHistory', v)} rows={3}
                    placeholder="Previous surgeries, hospitalizations…" />
                  {vitals && (
                    <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:14, marginTop:4 }}>
                      <div style={{ color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>From Triage / Vitals</div>
                      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                        {[
                          ['Allergies', vitals.allergies],
                          ['Current Medications', vitals.currentMedications],
                          ['Symptom Duration', vitals.symptomDuration],
                          ['Onset', vitals.symptomOnset],
                          ['Associated Symptoms', vitals.associatedSymptoms],
                          ['Smoking', vitals.smokingStatus],
                          ['Alcohol', vitals.alcoholUse],
                        ].filter(([,v]) => v).map(([label, val]) => (
                          <div key={label}>
                            <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', marginBottom:2 }}>{label}</div>
                            <div style={{ color:'#374151', fontSize:12 }}>{val}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Previous visits sidebar */}
                <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:16, overflowY:'auto', maxHeight:'calc(100vh - 200px)' }}>
                  <div style={{ color:'#0f172a', fontSize:13, fontWeight:700, marginBottom:12, paddingBottom:8, borderBottom:'1px solid #e2e8f0' }}>
                    Previous Visits ({history.length})
                  </div>
                  {history.length === 0
                    ? <div style={{ color:'#94a3b8', fontSize:12, textAlign:'center', padding:24 }}>No previous visits</div>
                    : history.map(h => (
                      <div key={h.id} style={{ background:'#ffffff', borderRadius:8, padding:10, marginBottom:8, border:'1px solid #e2e8f0' }}>
                        <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
                          <span style={{ color:'#60a5fa', fontSize:11, fontWeight:600 }}>
                            {h.consultedAt ? new Date(h.consultedAt).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}) : '—'}
                          </span>
                          <span style={{ fontSize:10, fontWeight:600, color: h.status === 'COMPLETED' ? '#0891b2' : '#f59e0b' }}>{h.status}</span>
                        </div>
                        {h.diagnosisDescription && <div style={{ color:'#0f172a', fontSize:12, fontWeight:600, marginBottom:2 }}>{h.diagnosisDescription}</div>}
                        {h.icd10Code && <div style={{ color:'#a78bfa', fontSize:10, fontFamily:'monospace', marginBottom:3 }}>{h.icd10Code}</div>}
                        {h.subjective && <div style={{ color:'#64748b', fontSize:11 }}>{h.subjective.slice(0,100)}{h.subjective.length>100?'…':''}</div>}
                      </div>
                    ))
                  }
                </div>
              </div>
            )}

            {/* ══ OBJECTIVE ══ */}
            {section === 'objective' && (
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>
                <div>
                  <SectionHeader icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4.8 2.3A.3.3 0 105 2H4a2 2 0 00-2 2v5a6 6 0 006 6 6 6 0 006-6V4a2 2 0 00-2-2h-1a.2.2 0 10.3.3"/><path d="M8 15v1a6 6 0 006 6v0a6 6 0 006-6v-4"/><circle cx="20" cy="10" r="2"/></svg>} title="Objective" subtitle="Vitals, physical findings & examination" />
                  <TArea label="General Examination" value={form.objective}
                    onChange={v => set('objective', v)} rows={6}
                    placeholder="General appearance, built, nourishment, consciousness, pallor, icterus, cyanosis, clubbing, edema, lymph nodes…" />
                  <TArea label="Systemic Examination / Physical Findings" value={form.assessment}
                    onChange={v => set('assessment', v)} rows={10}
                    placeholder="CVS: …&#10;RS: …&#10;P/A: …&#10;CNS: …&#10;Musculoskeletal: …" />
                </div>
                <div>
                  <div style={{ color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:12 }}>Quick Fill Templates</div>
                  {[
                    { label:'Normal General Exam',  field:'objective',  text:'Patient is conscious, cooperative, and well-oriented to time, place, and person. No pallor, icterus, cyanosis, clubbing, or lymphadenopathy. Edema absent. Tongue clean and moist.' },
                    { label:'Febrile Presentation',  field:'objective',  text:'Patient appears unwell, febrile, and mildly dehydrated. Tachycardic. Warm to touch. No signs of meningism. Throat mildly congested.' },
                    { label:'CVS — Normal',           field:'assessment', text:'CVS: S1 S2 heard, no murmurs. JVP not raised. Peripheral pulses normal and equal bilaterally. No pedal edema.' },
                    { label:'RS — Normal',            field:'assessment', text:'RS: Equal air entry bilaterally. No added sounds (no wheeze, no crepts). Percussion note resonant bilaterally.' },
                    { label:'Abdomen — Normal',       field:'assessment', text:'P/A: Abdomen soft, non-tender. No guarding or rigidity. No organomegaly. Bowel sounds present and normal.' },
                    { label:'CNS — Normal',           field:'assessment', text:'CNS: Conscious, oriented to time/place/person. Higher mental functions intact. Cranial nerves II–XII intact. Motor and sensory exam normal. Reflexes normal and equal bilaterally. Plantars flexor.' },
                    { label:'MSK — Normal',           field:'assessment', text:'MSK: Normal range of movement in all joints. No swelling, tenderness, or deformity. Muscle tone and power normal.' },
                  ].map(t => (
                    <button key={t.label}
                      onClick={() => set(t.field, form[t.field] ? form[t.field] + '\n' + t.text : t.text)}
                      style={{ display:'block', width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0',
                        color:'#374151', padding:'9px 12px', borderRadius:7, cursor:'pointer', fontSize:12,
                        marginBottom:8, textAlign:'left', lineHeight:1.4 }}>
                      <div style={{ color:'#60a5fa', fontWeight:600, fontSize:11, marginBottom:2 }}>{t.label}</div>
                      <div style={{ color:'#94a3b8', fontSize:10 }}>{t.text.slice(0,65)}…</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ══ ASSESSMENT ══ */}
            {section === 'assessment' && (
              <div style={{ display:'grid', gridTemplateColumns:'1fr 320px', gap:20, minWidth:0 }}>
                <div style={{ minWidth:0 }}>
                  <SectionHeader icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>} title="Assessment" subtitle="Diagnosis & clinical impression" />

                  {/* AI Assist */}
                  <div style={{ background:'#f0f7ff', border:'1px solid #bfdbfe', borderRadius:12, padding:16, marginBottom:20 }}>
                    <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom: (aiSuggest || aiLoading || aiError) ? 14 : 0 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                        <Sparkles size={15} />
                        <span style={{ color:'#1e3a5f', fontWeight:700, fontSize:13 }}>AI Clinical Assist</span>
                        <span style={{ color:'#64748b', fontSize:10 }}>powered by Claude</span>
                      </div>
                      <div style={{ display:'flex', gap:8 }}>
                        {aiSuggest && (
                          <button onClick={applyAISuggestion}
                            style={{ background:'#0284c722', border:'1px solid #0284c766', color:'#0284c7', borderRadius:7, padding:'5px 14px', fontSize:12, cursor:'pointer', fontWeight:600, display:'flex', alignItems:'center', gap:6 }}>
                            <><Check size={14} /> Apply to Form</>
                          </button>
                        )}
                        <button onClick={getAISuggestion} disabled={aiLoading}
                          style={{ background: aiLoading ? '#0284c7' : '#0284c7', border:'none', color:'#fff', borderRadius:7, padding:'6px 18px', fontSize:12, cursor: aiLoading ? 'wait' : 'pointer', fontWeight:600, display:'flex', alignItems:'center', gap:6 }}>
                          {aiLoading
                            ? <><span style={{ display:'inline-block', width:10, height:10, border:'2px solid #93c5fd', borderTopColor:'transparent', borderRadius:'50%', animation:'spin 0.8s linear infinite' }}/> Analyzing…</>
                            : <><Sparkles size={14} /> AI Suggest</>}
                        </button>
                      </div>
                    </div>
                    {aiError && <div style={{ color:'#dc2626', fontSize:12, background:'#fff5f5', borderRadius:8, padding:'8px 12px', marginBottom:10, display:'flex', alignItems:'center', gap:6 }}><><AlertTriangle size={13} /> {aiError}</></div>}
                    {aiSuggest && (
                      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                        <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                          <AIBlock title="Primary Diagnosis" color="#60a5fa">
                            <div style={{ fontWeight:700, color:'#0f172a', fontSize:13 }}>{aiSuggest.primaryDiagnosis}</div>
                            <div style={{ color:'#64748b', fontSize:11, marginTop:2 }}>ICD-10: {aiSuggest.icd10Code}</div>
                            {aiSuggest.urgency && (
                              <span style={{ display:'inline-block', marginTop:5, fontSize:10, fontWeight:700, padding:'2px 8px', borderRadius:5,
                                background: aiSuggest.urgency==='EMERGENCY'?'#ef444433':aiSuggest.urgency==='URGENT'?'#f5900033':'#0891b222',
                                color:      aiSuggest.urgency==='EMERGENCY'?'#f87171':aiSuggest.urgency==='URGENT'?'#fb923c':'#4ade80' }}>
                                {aiSuggest.urgency}
                              </span>
                            )}
                          </AIBlock>
                          <AIBlock title="Differentials" color="#a78bfa">
                            {aiSuggest.differentials?.map((d,i) => <div key={i} style={{ color:'#374151', fontSize:12, padding:'2px 0' }}>• {d}</div>)}
                          </AIBlock>
                          {aiSuggest.examinationFindings && (
                            <AIBlock title="Examination Summary" color="#22d3ee">
                              <div style={{ color:'#0e7490', fontSize:12, lineHeight:1.5, whiteSpace:'pre-wrap' }}>{aiSuggest.examinationFindings}</div>
                            </AIBlock>
                          )}
                        </div>
                        <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                          <AIBlock title="Recommended Tests" color="#fbbf24">
                            {aiSuggest.recommendedTests?.map((t,i) => <div key={i} style={{ color:'#374151', fontSize:12, padding:'2px 0' }}>• {t}</div>)}
                          </AIBlock>
                          <AIBlock title="Treatment Plan" color="#38bdf8">
                            <div style={{ color:'#0369a1', fontSize:12, whiteSpace:'pre-wrap' }}>{aiSuggest.treatmentPlan}</div>
                          </AIBlock>
                          {aiSuggest.redFlags?.length > 0 && (
                            <AIBlock title={<><AlertTriangle size={12} /> Red Flags</>} color="#ef4444">
                              {aiSuggest.redFlags.map((r,i) => <div key={i} style={{ color:'#fca5a5', fontSize:12, padding:'2px 0' }}>• {r}</div>)}
                            </AIBlock>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <TArea label="Clinical Impression / Notes" value={form.plan}
                    onChange={v => set('plan', v)} rows={5}
                    placeholder="Rationale for diagnosis, differential diagnoses considered, clinical impression…" />
                </div>

                {/* Right — ICD + exam summary */}
                <div>
                  <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:14, marginBottom:14 }}>
                    <div style={{ color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:12 }}>Diagnosis</div>
                    <Field label="ICD-10 Code" value={form.icd10Code} onChange={v => set('icd10Code', v)} placeholder="e.g. J06.9" />
                    <Field label="Diagnosis Description" value={form.diagnosisDescription}
                      onChange={v => set('diagnosisDescription', v)} placeholder="e.g. Acute URTI" />
                  </div>
                  <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:14 }}>
                    <div style={{ color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>Examination Summary</div>
                    {form.objective
                      ? <><div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', marginBottom:3 }}>General</div>
                          <div style={{ color:'#374151', fontSize:12, lineHeight:1.5, marginBottom:10 }}>{form.objective}</div></>
                      : <div style={{ color:'#94a3b8', fontSize:12, marginBottom:10 }}>No general exam recorded</div>}
                    {form.assessment
                      ? <><div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', marginBottom:3 }}>Systemic</div>
                          <div style={{ color:'#374151', fontSize:12, lineHeight:1.5 }}>{form.assessment}</div></>
                      : <div style={{ color:'#94a3b8', fontSize:12 }}>No systemic findings recorded</div>}
                    {!form.objective && !form.assessment && (
                      <div style={{ color:'#94a3b8', fontSize:11, fontStyle:'italic', marginTop:6 }}>
                        Fill in the Objective section to see findings here.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ══ PLAN ══ */}
            {section === 'plan' && (
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>
                <div>
                  <SectionHeader icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>} title="Plan" subtitle="Treatment plan, investigations & follow-up" />
                  <TArea label="Treatment Plan / Procedures Advised" value={form.treatmentPlan}
                    onChange={v => set('treatmentPlan', v)} rows={5}
                    placeholder="Specific treatment steps, procedures ordered, referrals made…" />
                  <TArea label="Advice / Instructions to Patient" value={form.advice}
                    onChange={v => set('advice', v)} rows={4}
                    placeholder="Rest, diet, lifestyle advice, precautions, warning signs to watch…" />
                  <Field label="Follow-Up Date" value={form.followUpDate}
                    onChange={v => set('followUpDate', v)} type="date" />
                </div>
                <div>
                  {aiSuggest && (
                    <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:14, marginBottom:14 }}>
                      <div style={{ color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>AI Recommended Plan</div>
                      {aiSuggest.treatmentPlan && (
                        <div style={{ marginBottom:10 }}>
                          <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', marginBottom:4 }}>Treatment</div>
                          <div style={{ color:'#0369a1', fontSize:12, lineHeight:1.6 }}>{aiSuggest.treatmentPlan}</div>
                        </div>
                      )}
                      {aiSuggest.advice && (
                        <div style={{ marginBottom:10 }}>
                          <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', marginBottom:4 }}>Advice</div>
                          <div style={{ color:'#9d174d', fontSize:12, lineHeight:1.6 }}>{aiSuggest.advice}</div>
                        </div>
                      )}
                      {aiSuggest.recommendedTests?.length > 0 && (
                        <div>
                          <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', marginBottom:4 }}>Investigations</div>
                          {aiSuggest.recommendedTests.map((t,i) => (
                            <div key={i} style={{ color:'#92400e', fontSize:12, padding:'2px 0' }}>• {t}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:14 }}>
                    <div style={{ color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>Quick Actions</div>
                    {['Order Lab Test', 'Order Radiology', 'Physiotherapy Referral', 'Specialist Referral'].map(action => (
                      <button key={action} style={{ display:'block', width:'100%', background:'#ffffff', border:'1px solid #e2e8f0',
                        color:'#374151', padding:'9px 12px', borderRadius:6, cursor:'pointer', fontSize:13,
                        marginBottom:8, textAlign:'left' }}>
                        {action}
                      </button>
                    ))}
                    {consultOutcome === 'ADMITTED_TO_IPD' ? (
                      <div style={{ display:'flex', alignItems:'center', gap:8, background:'#ecfdf5', border:'1px solid #6ee7b7',
                        borderRadius:6, padding:'9px 12px', marginBottom:8 }}>
                        <Building2 size={13} />
                        <span style={{ fontSize:12, color:'#065f46', fontWeight:600 }}>Admitted to IPD</span>
                        {ipdEncounterNo && <span style={{ fontSize:11, color:'#047857', marginLeft:'auto' }}>{ipdEncounterNo}</span>}
                      </div>
                    ) : canWrite && (
                      <button
                        onClick={() => { setAdmitMsg(null); setAdmitForm({ admissionType:'Transfer from OPD', admissionReason:'' }); setAdmitModal(true); }}
                        style={{ display:'flex', alignItems:'center', gap:6, width:'100%', background:'rgba(29,78,216,0.07)', border:'1px solid #bfdbfe',
                          color:'#1d4ed8', padding:'9px 12px', borderRadius:6, cursor:'pointer', fontSize:13,
                          marginBottom:8, textAlign:'left', fontWeight:600 }}>
                        <><Building2 size={14} /> Admit Patient</>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ══ ORDERS ══ */}
            {section === 'orders' && (
              <OrdersPanel
                orderedTests={orderedTests} setOrderedTests={setOrderedTests}
                orderMeta={orderMeta} setOrderMeta={setOrderMeta}
                labSent={labSent} setLabSent={setLabSent}
                radSent={radSent} setRadSent={setRadSent}
                radProcs={radProcs}
                form={form} set={set} selected={selected}
                labSending={labSending} setLabSending={setLabSending}
                radSending={radSending} setRadSending={setRadSending}
                onOrderSent={() => api.get(`/lab/orders/patient/${selected.patient.id}`).then(r => setLabResults(r.data || []))}
              />
            )}

            {/* ══ PRESCRIPTION ══ */}
            {section === 'prescription' && (
              <div style={{ display:'grid', gridTemplateColumns:'minmax(0,3fr) minmax(0,2fr)', gap:20, alignItems:'start' }}>
                <div>
                  <SectionHeader icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10.5 20H4a2 2 0 01-2-2V5c0-1.1.9-2 2-2h3.93a2 2 0 011.66.9l.82 1.2a2 2 0 001.66.9H20a2 2 0 012 2v2"/><circle cx="18" cy="18" r="3"/><path d="M18 15v6M15 18h6"/></svg>} title="Prescription" subtitle="Medications & drug orders" />
                  <PrescriptionTable rows={rxRows} onChange={setRxRows} medicines={medicines} />
                  {aiSuggest && rxRows.length === 0 && (
                    <div style={{ background:'#f0f7ff', border:'1px solid #bfdbfe', borderRadius:8, padding:12, marginTop:8 }}>
                      <div style={{ color:'#1e3a5f', fontSize:12, marginBottom:8, display:'flex', alignItems:'center', gap:4 }}><><Sparkles size={13} /> AI suggested prescription available</></div>
                      <pre style={{ color:'#166534', fontSize:11, whiteSpace:'pre-wrap', fontFamily:'monospace', margin:'0 0 10px' }}>{aiSuggest.prescription}</pre>
                      <button onClick={applyAISuggestion}
                        style={{ background:'#0284c722', border:'1px solid #0284c766', color:'#0284c7', borderRadius:7, padding:'5px 14px', fontSize:12, cursor:'pointer', fontWeight:600, display:'flex', alignItems:'center', gap:6 }}>
                        <><Check size={14} /> Import AI Prescription</>
                      </button>
                    </div>
                  )}
                </div>
                <div style={{ position:'sticky', top:0 }}>
                  <PrescriptionPreview
                    patient={selected?.patient}
                    doctor={selected?.doctor}
                    department={selected?.department}
                    rows={rxRows}
                    diagnosis={form.diagnosisDescription || form.icd10Code}
                    treatmentPlan={form.treatmentPlan}
                    advice={form.advice}
                    followUpDate={form.followUpDate}
                  />
                </div>
              </div>
            )}

            {/* ══ DOCUMENTS ══ */}
            {section === 'documents' && (
              <div>
                <SectionHeader icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>} title="Clinical Documents" subtitle="EMR summary, discharge notes & reports" />
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>
                  {/* EMR Summary */}
                  <div style={{ background:'#fff', borderRadius:8, border:'1px solid #d1d5db', padding:'20px 24px',
                    fontFamily:"'Georgia',serif", fontSize:12, color:'#1a1a1a', lineHeight:1.7 }}>
                    <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
                      <div>
                        <div style={{ fontWeight:700, fontSize:15 }}>Joe HIS — EMR Summary</div>
                        <div style={{ fontSize:11, color:'#555' }}>Hospital Information System</div>
                      </div>
                      <div style={{ textAlign:'right', fontSize:11, color:'#555' }}>
                        <div style={{ fontWeight:700 }}>Dr. {selected.doctor?.firstName} {selected.doctor?.lastName}</div>
                        <div>{selected.department?.name}</div>
                        <div>{new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'})}</div>
                      </div>
                    </div>
                    <hr style={{ borderTop:'2px solid #1a1a1a', margin:'6px 0 10px' }} />
                    <div style={{ fontWeight:700, fontSize:11, textTransform:'uppercase', letterSpacing:0.8, color:'#555', marginBottom:4 }}>Patient</div>
                    <div style={{ marginBottom:10 }}>
                      <strong>{p.title} {p.firstName} {p.middleName||''} {p.lastName}</strong> · {p.gender} · {age} yrs · MRN: {p.mrn}
                      {p.bloodGroup && ` · Blood: ${p.bloodGroup}`}
                    </div>
                    {vitals?.chiefComplaint && <>
                      <div style={{ fontWeight:700, fontSize:11, textTransform:'uppercase', letterSpacing:0.8, color:'#555', marginBottom:4 }}>Chief Complaint</div>
                      <div style={{ marginBottom:10 }}>{vitals.chiefComplaint}</div>
                    </>}
                    {form.subjective && <>
                      <div style={{ fontWeight:700, fontSize:11, textTransform:'uppercase', letterSpacing:0.8, color:'#555', marginBottom:4 }}>History</div>
                      <div style={{ marginBottom:10 }}>{form.subjective}</div>
                    </>}
                    {(form.objective || form.assessment) && <>
                      <div style={{ fontWeight:700, fontSize:11, textTransform:'uppercase', letterSpacing:0.8, color:'#555', marginBottom:4 }}>Examination</div>
                      {form.objective && <div style={{ marginBottom:4 }}><strong>General:</strong> {form.objective}</div>}
                      {form.assessment && <div style={{ marginBottom:10 }}><strong>Systemic:</strong> {form.assessment}</div>}
                    </>}
                    {(form.icd10Code || form.diagnosisDescription) && <>
                      <div style={{ fontWeight:700, fontSize:11, textTransform:'uppercase', letterSpacing:0.8, color:'#555', marginBottom:4 }}>Diagnosis</div>
                      <div style={{ marginBottom:10 }}>
                        {form.diagnosisDescription && <strong>{form.diagnosisDescription}</strong>}
                        {form.icd10Code && <span style={{ color:'#555', fontSize:11 }}> ({form.icd10Code})</span>}
                      </div>
                    </>}
                    {form.treatmentPlan && <>
                      <div style={{ fontWeight:700, fontSize:11, textTransform:'uppercase', letterSpacing:0.8, color:'#555', marginBottom:4 }}>Treatment Plan</div>
                      <div style={{ marginBottom:10 }}>{form.treatmentPlan}</div>
                    </>}
                    {rxRows.length > 0 && <>
                      <div style={{ fontWeight:700, fontSize:11, textTransform:'uppercase', letterSpacing:0.8, color:'#555', marginBottom:6 }}>Prescription</div>
                      {rxRows.map((r,i) => {
                        const [freq,dur] = (r.directions||'').split(' | ');
                        return <div key={i} style={{ marginBottom:4 }}>
                          <strong>{r.drugName}</strong>{r.strength && ` ${r.strength}`} — {r.quantity||''} {freq||''} {dur?`× ${dur}`:''}
                          {r.indication && <span style={{ color:'#555' }}> (for {r.indication})</span>}
                        </div>;
                      })}
                    </>}
                    {form.advice && <>
                      <hr style={{ borderTop:'1px solid #ddd', margin:'10px 0' }} />
                      <div style={{ fontWeight:700, fontSize:11, textTransform:'uppercase', letterSpacing:0.8, color:'#555', marginBottom:4 }}>Advice</div>
                      <div style={{ marginBottom:10 }}>{form.advice}</div>
                    </>}
                    {form.followUpDate && <>
                      <div style={{ fontWeight:700, fontSize:11, textTransform:'uppercase', letterSpacing:0.8, color:'#555', marginBottom:4 }}>Follow-Up</div>
                      <div>Return on <strong>{new Date(form.followUpDate).toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'})}</strong></div>
                    </>}
                    <div style={{ display:'flex', justifyContent:'flex-end', marginTop:24 }}>
                      <div style={{ textAlign:'center', borderTop:'1px solid #1a1a1a', paddingTop:4, minWidth:140 }}>
                        <div style={{ fontSize:11, fontWeight:700 }}>Dr. {selected.doctor?.firstName} {selected.doctor?.lastName}</div>
                        <div style={{ fontSize:10, color:'#888' }}>Signature & Stamp</div>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div>
                    <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:16, marginBottom:16 }}>
                      <div style={{ color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:12 }}>Print / Export</div>
                      {[
                        { label:'Print EMR Summary', action: () => {
                          const w = window.open('','_blank');
                          w.document.write(`<html><head><title>EMR Summary</title></head><body style="font-family:Georgia,serif;padding:40px;font-size:13px;color:#1a1a1a;line-height:1.7">`
                            + document.querySelector('[data-emr-print]')?.innerHTML + `</body></html>`);
                          w.document.close(); setTimeout(()=>w.print(),300);
                        }},
                        { label:'Print Prescription', action: () => {
                          const rx = rxRows.map((r,i) => {
                            const [freq,dur] = (r.directions||'').split(' | ');
                            return `<tr style="border-bottom:1px solid #eee">
                              <td style="padding:6px 8px;font-weight:700">${i+1}. ${r.drugName}${r.strength ? ' '+r.strength : ''}</td>
                              <td style="padding:6px 8px">${r.quantity||''}</td>
                              <td style="padding:6px 8px">${freq||''}</td>
                              <td style="padding:6px 8px">${dur ? `× ${dur}` : ''}</td>
                              <td style="padding:6px 8px;color:#555">${r.indication||''}</td>
                            </tr>`;
                          }).join('');
                          const w = window.open('','_blank');
                          w.document.write(`<html><head><title>Prescription</title></head><body style="font-family:Arial,sans-serif;padding:40px;font-size:13px;color:#1a1a1a">
                            <div style="display:flex;justify-content:space-between;margin-bottom:8px">
                              <div><div style="font-size:18px;font-weight:700">Joe HIS</div><div style="color:#555;font-size:11px">Hospital Information System</div></div>
                              <div style="text-align:right;font-size:11px;color:#555">
                                <div style="font-weight:700">Dr. ${selected.doctor?.firstName} ${selected.doctor?.lastName}</div>
                                <div>${selected.department?.name||''}</div>
                                <div>${new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'})}</div>
                              </div>
                            </div>
                            <hr style="border-top:2px solid #1a1a1a;margin:6px 0 14px"/>
                            <div style="background:#f8fafc;border-radius:6px;padding:12px 16px;margin-bottom:16px;font-size:12px">
                              <strong>${p.title} ${p.firstName} ${p.middleName||''} ${p.lastName}</strong> · ${p.gender} · MRN: ${p.mrn}
                              ${p.dateOfBirth ? ` · DOB: ${p.dateOfBirth}` : ''} ${p.bloodGroup ? ` · Blood: ${p.bloodGroup}` : ''}
                            </div>
                            ${form.diagnosisDescription ? `<div style="margin-bottom:12px"><span style="font-weight:700;font-size:11px;text-transform:uppercase;color:#555">Diagnosis:</span> ${form.diagnosisDescription}${form.icd10Code ? ` (${form.icd10Code})` : ''}</div>` : ''}
                            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#555;margin-bottom:8px">℞ Prescription</div>
                            ${rxRows.length > 0 ? `<table style="width:100%;border-collapse:collapse;margin-bottom:16px">
                              <thead><tr style="background:#f1f5f9;font-size:11px;color:#374151">
                                <th style="padding:6px 8px;text-align:left">Drug</th><th style="padding:6px 8px;text-align:left">Qty</th>
                                <th style="padding:6px 8px;text-align:left">Frequency</th><th style="padding:6px 8px;text-align:left">Duration</th><th style="padding:6px 8px;text-align:left">For</th>
                              </tr></thead><tbody>${rx}</tbody></table>` : '<p style="color:#888;font-style:italic">No medications prescribed</p>'}
                            ${form.advice ? `<div style="margin-bottom:12px"><span style="font-weight:700;font-size:11px;text-transform:uppercase;color:#555">Advice:</span> ${form.advice}</div>` : ''}
                            ${form.followUpDate ? `<div style="margin-bottom:12px"><span style="font-weight:700;font-size:11px;text-transform:uppercase;color:#555">Follow-Up:</span> Return on ${new Date(form.followUpDate).toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'})}</div>` : ''}
                            <div style="margin-top:40px;text-align:right"><div style="display:inline-block;text-align:center;border-top:1px solid #1a1a1a;padding-top:4px;min-width:160px">
                              <div style="font-size:11px;font-weight:700">Dr. ${selected.doctor?.firstName} ${selected.doctor?.lastName}</div>
                              <div style="font-size:10px;color:#888">Signature & Stamp</div>
                            </div></div>
                          </body></html>`);
                          w.document.close(); setTimeout(()=>w.print(),300);
                        }},
                        { label:'Print Discharge Summary', action: () => {
                          const w = window.open('','_blank');
                          w.document.write(`<html><head><title>Discharge Summary</title></head><body style="font-family:Georgia,serif;padding:40px;font-size:13px;color:#1a1a1a;line-height:1.7">
                            <div style="display:flex;justify-content:space-between;margin-bottom:8px">
                              <div><div style="font-size:18px;font-weight:700">Joe HIS</div><div style="color:#555;font-size:11px">Discharge Summary</div></div>
                              <div style="text-align:right;font-size:11px;color:#555">
                                <div style="font-weight:700">Dr. ${selected.doctor?.firstName} ${selected.doctor?.lastName}</div>
                                <div>${selected.department?.name||''}</div>
                                <div>${new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'})}</div>
                              </div>
                            </div>
                            <hr style="border-top:2px solid #1a1a1a;margin:6px 0 14px"/>
                            <table style="width:100%;font-size:12px;margin-bottom:14px"><tr>
                              <td><strong>Patient:</strong> ${p.title} ${p.firstName} ${p.middleName||''} ${p.lastName}</td>
                              <td><strong>MRN:</strong> ${p.mrn}</td>
                              <td><strong>Gender:</strong> ${p.gender}</td>
                              <td><strong>Blood Group:</strong> ${p.bloodGroup||'N/A'}</td>
                            </tr></table>
                            ${vitals?.chiefComplaint ? `<div style="margin-bottom:10px"><strong style="font-size:11px;text-transform:uppercase;color:#555">Chief Complaint:</strong><br/>${vitals.chiefComplaint}</div>` : ''}
                            ${form.subjective ? `<div style="margin-bottom:10px"><strong style="font-size:11px;text-transform:uppercase;color:#555">History of Present Illness:</strong><br/>${form.subjective}</div>` : ''}
                            ${form.pastMedicalHistory ? `<div style="margin-bottom:10px"><strong style="font-size:11px;text-transform:uppercase;color:#555">Past Medical History:</strong><br/>${form.pastMedicalHistory}</div>` : ''}
                            ${(form.objective||form.assessment) ? `<div style="margin-bottom:10px"><strong style="font-size:11px;text-transform:uppercase;color:#555">Examination Findings:</strong><br/>${form.objective||''} ${form.assessment ? '<br/>'+form.assessment : ''}</div>` : ''}
                            ${(form.icd10Code||form.diagnosisDescription) ? `<div style="margin-bottom:10px"><strong style="font-size:11px;text-transform:uppercase;color:#555">Diagnosis:</strong><br/><strong>${form.diagnosisDescription||''}</strong>${form.icd10Code ? ` (${form.icd10Code})` : ''}</div>` : ''}
                            ${form.treatmentPlan ? `<div style="margin-bottom:10px"><strong style="font-size:11px;text-transform:uppercase;color:#555">Treatment Given:</strong><br/>${form.treatmentPlan}</div>` : ''}
                            ${rxRows.length > 0 ? `<div style="margin-bottom:10px"><strong style="font-size:11px;text-transform:uppercase;color:#555">Medications on Discharge:</strong><br/>${rxRows.map(r=>`• ${r.drugName} ${r.strength||''} — ${r.directions||''}`).join('<br/>')}</div>` : ''}
                            ${form.advice ? `<div style="margin-bottom:10px"><strong style="font-size:11px;text-transform:uppercase;color:#555">Instructions / Advice:</strong><br/>${form.advice}</div>` : ''}
                            ${form.followUpDate ? `<div style="margin-bottom:10px"><strong style="font-size:11px;text-transform:uppercase;color:#555">Follow-Up:</strong> ${new Date(form.followUpDate).toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'})}</div>` : ''}
                            <div style="margin-top:40px;text-align:right"><div style="display:inline-block;text-align:center;border-top:1px solid #1a1a1a;padding-top:4px;min-width:160px">
                              <div style="font-size:11px;font-weight:700">Dr. ${selected.doctor?.firstName} ${selected.doctor?.lastName}</div>
                              <div style="font-size:10px;color:#888">Signature & Stamp</div>
                            </div></div>
                          </body></html>`);
                          w.document.close(); setTimeout(()=>w.print(),300);
                        }},
                        { label:'Email to Patient' },
                      ].map(({label, action}) => (
                        <button key={label} onClick={action} style={{ display:'block', width:'100%', background:'#ffffff',
                          border:'1px solid #e2e8f0', color:'#374151', padding:'10px 14px', borderRadius:7,
                          cursor: action ? 'pointer' : 'not-allowed', opacity: action ? 1 : 0.5,
                          fontSize:13, marginBottom:8, textAlign:'left' }}>
                          {label}
                        </button>
                      ))}
                    </div>
                    <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
                      <div style={{ color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:12 }}>Consultation Status</div>
                      <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                        {[
                          { label:'Subjective',  done: !!form.subjective },
                          { label:'Objective',   done: !!form.objective },
                          { label:'Assessment',  done: !!form.icd10Code || !!form.diagnosisDescription },
                          { label:'Plan',        done: !!form.treatmentPlan },
                          { label:'Prescription',done: rxRows.length > 0 },
                        ].map(({ label, done }) => (
                          <div key={label} style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
                            padding:'8px 12px', background:'#ffffff', borderRadius:6 }}>
                            <span style={{ color:'#374151', fontSize:13 }}>{label}</span>
                            <span style={{ color: done ? '#0891b2' : '#94a3b8', fontSize:12, fontWeight:600, display:'flex', alignItems:'center', gap:4 }}>
                              {done ? <><Check size={12} /> Done</> : '○ Pending'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

          </div>{/* end main content */}
        </div>{/* end body */}
      </div>

      {/* ══ LAB ORDER REVIEW MODAL ══ */}
      {labModal && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.4)', zIndex:9000, display:'flex', alignItems:'center', justifyContent:'center' }}>
          <div style={{ background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:14, width:720, maxHeight:'85vh', overflowY:'auto', boxShadow:'0 25px 60px rgba(0,0,0,0.15)' }}>
            {/* Header */}
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'18px 24px', borderBottom:'1px solid #e2e8f0' }}>
              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                <span style={{ color:'#1e3a5f', display:'flex', alignItems:'center' }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14.5 2v17.5c0 1.4-1.1 2.5-2.5 2.5s-2.5-1.1-2.5-2.5V2"/><path d="M8.5 2h7"/><path d="M14.5 16h-5"/></svg></span>
                <div>
                  <div style={{ color:'#0f172a', fontSize:17, fontWeight:700 }}>Laboratory Order</div>
                  <div style={{ color:'#64748b', fontSize:12 }}>{selected?.patient?.firstName} {selected?.patient?.lastName} · {selected?.patient?.mrn}</div>
                </div>
              </div>
              <button onClick={() => setLabModal(null)} style={{ background:'none', border:'none', color:'#64748b', fontSize:20, cursor:'pointer' }}>✕</button>
            </div>

            {/* Doctor & Priority (global) */}
            <div style={{ padding:'16px 24px', borderBottom:'1px solid #e2e8f0', display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div>
                <div style={{ color:'#374151', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Ordering Doctor</div>
                <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'9px 12px', color:'#0f172a', fontSize:13 }}>
                  {selected?.doctor ? `Dr. ${selected.doctor.firstName} ${selected.doctor.lastName}` : '— (no doctor on appointment)'}
                </div>
              </div>
              <div>
                <div style={{ color:'#374151', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Default Priority</div>
                <div style={{ display:'flex', gap:8 }}>
                  {['ROUTINE','URGENT','STAT'].map(p => (
                    <button key={p} onClick={() => setLabModal(m => ({ ...m, items: m.items.map(i => ({ ...i, priority: p })) }))}
                      style={{ flex:1, padding:'7px 0', borderRadius:7, fontSize:12, fontWeight:700, cursor:'pointer',
                        background: labModal.items.every(i => i.priority === p) ? (p==='STAT'?'#fee2e2':p==='URGENT'?'#fef9c3':'#dbeafe') : '#f8fafc',
                        border: `1px solid ${labModal.items.every(i => i.priority === p) ? (p==='STAT'?'#dc2626':p==='URGENT'?'#ca8a04':'#1e3a5f') : '#e2e8f0'}`,
                        color: labModal.items.every(i => i.priority === p) ? (p==='STAT'?'#dc2626':p==='URGENT'?'#ca8a04':'#1e3a5f') : '#374151' }}>
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Per-test rows */}
            <div style={{ padding:'16px 24px' }}>
              <div style={{ color:'#374151', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:12 }}>Tests Ordered ({labModal.items.length})</div>
              {labModal.items.map((item, idx) => (
                <div key={item.testName} style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:14, marginBottom:10 }}>
                  <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:10 }}>
                    <div>
                      <div style={{ color:'#0f172a', fontWeight:700, fontSize:14 }}>{item.testName}</div>
                      <div style={{ color:'#1e3a5f', fontSize:11, marginTop:2 }}>{item.testCategory}</div>
                    </div>
                    <div style={{ display:'flex', gap:6 }}>
                      {['ROUTINE','URGENT','STAT'].map(p => (
                        <button key={p} onClick={() => setLabModal(m => ({ ...m, items: m.items.map((it,i) => i===idx ? { ...it, priority:p } : it) }))}
                          style={{ padding:'4px 10px', borderRadius:6, fontSize:11, fontWeight:700, cursor:'pointer',
                            background: item.priority===p ? (p==='STAT'?'#fee2e2':p==='URGENT'?'#fef9c3':'#dbeafe') : 'transparent',
                            border: `1px solid ${item.priority===p ? (p==='STAT'?'#dc2626':p==='URGENT'?'#ca8a04':'#1e3a5f') : '#e2e8f0'}`,
                            color: item.priority===p ? (p==='STAT'?'#dc2626':p==='URGENT'?'#ca8a04':'#1e3a5f') : '#374151' }}>
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea rows={2} value={item.clinicalNotes}
                    onChange={e => setLabModal(m => ({ ...m, items: m.items.map((it,i) => i===idx ? { ...it, clinicalNotes:e.target.value } : it) }))}
                    placeholder="Clinical notes for this test…"
                    style={{ width:'100%', background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:7, padding:'8px 10px', color:'#0f172a', fontSize:12, resize:'vertical', boxSizing:'border-box' }} />
                </div>
              ))}
            </div>

            {/* Footer */}
            <div style={{ padding:'14px 24px', borderTop:'1px solid #e2e8f0', display:'flex', justifyContent:'flex-end', gap:10 }}>
              <button onClick={() => setLabModal(null)}
                style={{ background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'9px 20px', borderRadius:8, cursor:'pointer', fontSize:13 }}>
                Cancel
              </button>
              <button disabled={labSending}
                onClick={async () => {
                  if (!selected?.patient?.id) return;
                  setLabSending(true);
                  const sent = [];
                  for (const item of labModal.items) {
                    try {
                      const isRad = item.testCategory === 'Radiology';
                      if (isRad) {
                        await api.post('/radiology/orders', {
                          patientId:         selected.patient.id,
                          referringDoctorId: selected.doctor?.id || undefined,
                          procedure:         item.testName,
                          modality:          item.modality || 'X-Ray',
                          priority:          item.priority,
                          clinicalHistory:   item.clinicalNotes,
                        });
                        setRadSent(prev => [...prev, item.testName]);
                      } else {
                        await api.post('/lab/orders', {
                          patientId:    selected.patient.id,
                          doctorId:     selected.doctor?.id || undefined,
                          testName:     item.testName,
                          testCategory: item.testCategory,
                          priority:     item.priority,
                          clinicalNotes: item.clinicalNotes,
                        });
                        sent.push(item.testName);
                      }
                    } catch (e) { console.error('Order failed', item.testName, e.message); }
                  }
                  setLabSent(prev => [...prev, ...sent]);
                  setOrderedTests(prev => { const n = { ...prev }; [...sent, ...labModal.items.filter(i => i.testCategory === 'Radiology').map(i => i.testName)].forEach(t => delete n[t]); return n; });
                  setLabSending(false);
                  setLabModal(null);
                  if (sent.length > 0 || labModal.items.some(i => i.testCategory === 'Radiology'))
                    alert(`✓ Orders sent: ${labModal.items.length} order(s).`);
                }}
                style={{ background:'#1e3a5f', border:'none', color:'#fff', padding:'9px 24px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:700, display:'flex', alignItems:'center', gap:6 }}>
                {labSending ? 'Sending…' : <><Check size={14} /> Confirm &amp; Send {labModal.items.length} Lab Order{labModal.items.length > 1 ? 's' : ''}</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ RADIOLOGY ORDER REVIEW MODAL ══ */}
      {radModal && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.4)', zIndex:9000, display:'flex', alignItems:'center', justifyContent:'center' }}>
          <div style={{ background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:14, width:760, maxHeight:'85vh', overflowY:'auto', boxShadow:'0 25px 60px rgba(0,0,0,0.15)' }}>
            {/* Header */}
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'18px 24px', borderBottom:'1px solid #e2e8f0' }}>
              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                <span style={{ color:'#1e3a5f', display:'flex', alignItems:'center' }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg></span>
                <div>
                  <div style={{ color:'#0f172a', fontSize:17, fontWeight:700 }}>Radiology Order</div>
                  <div style={{ color:'#64748b', fontSize:12 }}>{selected?.patient?.firstName} {selected?.patient?.lastName} · {selected?.patient?.mrn}</div>
                </div>
              </div>
              <button onClick={() => setRadModal(null)} style={{ background:'none', border:'none', color:'#64748b', fontSize:20, cursor:'pointer' }}>✕</button>
            </div>

            {/* Referring doctor */}
            <div style={{ padding:'14px 24px', borderBottom:'1px solid #e2e8f0' }}>
              <div style={{ color:'#374151', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Referring Doctor</div>
              <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'9px 12px', color:'#0f172a', fontSize:13 }}>
                {selected?.doctor ? `Dr. ${selected.doctor.firstName} ${selected.doctor.lastName}` : '— (no doctor on appointment)'}
              </div>
            </div>

            {/* Per-procedure rows */}
            <div style={{ padding:'16px 24px' }}>
              <div style={{ color:'#374151', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:12 }}>Procedures Ordered ({radModal.items.length})</div>
              {radModal.items.map((item, idx) => {
                const MODALITIES = ['X-Ray','CT Scan','MRI','Ultrasound','Mammography','PET Scan','Fluoroscopy','Nuclear Medicine','DEXA Scan','Angiography','Other'];
                return (
                  <div key={item.procedure} style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:14, marginBottom:10 }}>
                    {/* Procedure name */}
                    <div style={{ marginBottom:12 }}>
                      <div style={{ color:'#374151', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Procedure</div>
                      <input readOnly value={item.procedure}
                        style={{ width:'100%', background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:8, padding:'9px 12px',
                          color:'#0f172a', fontSize:14, fontWeight:700, boxSizing:'border-box' }} />
                    </div>
                    <div style={{ display:'flex', alignItems:'flex-start', gap:14, marginBottom:10 }}>
                      <div style={{ flex:1 }}>
                        {/* Modality */}
                        <div style={{ color:'#374151', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Modality</div>
                        <div style={{ display:'flex', flexWrap:'wrap', gap:6, marginBottom:10 }}>
                          {MODALITIES.map(m => (
                            <button key={m} onClick={() => setRadModal(mo => ({ ...mo, items: mo.items.map((it,i) => i===idx ? { ...it, modality:m } : it) }))}
                              style={{ padding:'4px 10px', borderRadius:6, fontSize:11, fontWeight:600, cursor:'pointer',
                                background: item.modality===m ? '#dbeafe' : 'transparent',
                                border: `1px solid ${item.modality===m ? '#1e3a5f' : '#e2e8f0'}`,
                                color: item.modality===m ? '#1e3a5f' : '#374151' }}>
                              {m}
                            </button>
                          ))}
                        </div>
                      </div>
                      {/* Priority */}
                      <div style={{ minWidth:120 }}>
                        <div style={{ color:'#374151', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Priority</div>
                        <div style={{ display:'flex', flexDirection:'column', gap:5 }}>
                          {['ROUTINE','URGENT','STAT'].map(p => (
                            <button key={p} onClick={() => setRadModal(mo => ({ ...mo, items: mo.items.map((it,i) => i===idx ? { ...it, priority:p } : it) }))}
                              style={{ padding:'5px 10px', borderRadius:6, fontSize:11, fontWeight:700, cursor:'pointer',
                                background: item.priority===p ? (p==='STAT'?'#fee2e2':p==='URGENT'?'#fef9c3':'#dbeafe') : 'transparent',
                                border: `1px solid ${item.priority===p ? (p==='STAT'?'#dc2626':p==='URGENT'?'#ca8a04':'#1e3a5f') : '#e2e8f0'}`,
                                color: item.priority===p ? (p==='STAT'?'#dc2626':p==='URGENT'?'#ca8a04':'#1e3a5f') : '#374151' }}>
                              {p}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    {/* Warnings */}
                    {(item.contrastRequired || item.preparationRequired) && (
                      <div style={{ display:'flex', gap:8, marginBottom:10, flexWrap:'wrap' }}>
                        {item.contrastRequired && (
                          <div style={{ background:'#fee2e2', border:'1px solid #fca5a5', borderRadius:7, padding:'5px 10px', fontSize:11, color:'#dc2626', fontWeight:600, display:'flex', alignItems:'center', gap:4 }}>
                            <><AlertTriangle size={12} /> Contrast Required — check allergy &amp; renal function</>
                          </div>
                        )}
                        {item.preparationRequired && (
                          <div style={{ background:'#fef9c3', border:'1px solid #fde047', borderRadius:7, padding:'5px 10px', fontSize:11, color:'#ca8a04', fontWeight:600 }}>
                            Prep: {item.preparationRequired}
                          </div>
                        )}
                      </div>
                    )}
                    {/* Clinical History */}
                    <div style={{ color:'#374151', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Clinical History / Indication</div>
                    <textarea rows={2} value={item.clinicalHistory}
                      onChange={e => setRadModal(mo => ({ ...mo, items: mo.items.map((it,i) => i===idx ? { ...it, clinicalHistory:e.target.value } : it) }))}
                      placeholder="Clinical indication, symptoms, relevant history…"
                      style={{ width:'100%', background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:7, padding:'8px 10px', color:'#0f172a', fontSize:12, resize:'vertical', boxSizing:'border-box' }} />
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div style={{ padding:'14px 24px', borderTop:'1px solid #e2e8f0', display:'flex', justifyContent:'flex-end', gap:10 }}>
              <button onClick={() => setRadModal(null)}
                style={{ background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'9px 20px', borderRadius:8, cursor:'pointer', fontSize:13 }}>
                Cancel
              </button>
              <button disabled={radSending}
                onClick={async () => {
                  if (!selected?.patient?.id) return;
                  setRadSending(true);
                  const sent = [];
                  for (const item of radModal.items) {
                    try {
                      await api.post('/radiology/orders', {
                        patientId:         selected.patient.id,
                        referringDoctorId: selected.doctor?.id || undefined,
                        procedure:         item.procedure,
                        modality:          item.modality,
                        priority:          item.priority,
                        clinicalHistory:   item.clinicalHistory,
                      });
                      sent.push(item.procedure);
                    } catch (e) { console.error('Radiology order failed', item.procedure, e.message); }
                  }
                  setRadSent(prev => [...prev, ...sent]);
                  setOrderedTests(prev => { const n = { ...prev }; sent.forEach(t => delete n[t]); return n; });
                  setRadSending(false);
                  setRadModal(null);
                  if (sent.length > 0) alert(`✓ ${sent.length} radiology order(s) sent to Radiology.`);
                }}
                style={{ background:'#1e3a5f', border:'none', color:'#fff', padding:'9px 24px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:700, display:'flex', alignItems:'center', gap:6 }}>
                {radSending ? 'Sending…' : <><Check size={14} /> Confirm &amp; Send {radModal.items.length} Radiology Order{radModal.items.length > 1 ? 's' : ''}</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── ADMIT PATIENT MODAL ── */}
      {admitModal && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', zIndex:1000, display:'flex', alignItems:'center', justifyContent:'center' }}>
          <div style={{ background:'#fff', borderRadius:14, padding:28, width:480, maxWidth:'95vw', boxShadow:'0 20px 60px rgba(0,0,0,0.2)' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
              <div>
                <div style={{ color:'#0f172a', fontSize:16, fontWeight:700 }}>Request Admission</div>
                <div style={{ color:'#64748b', fontSize:12, marginTop:2 }}>
                  {selected.patient.firstName} {selected.patient.lastName} · {selected.patient.mrn}
                </div>
              </div>
              <button onClick={() => setAdmitModal(false)}
                style={{ background:'none', border:'none', fontSize:20, cursor:'pointer', color:'#94a3b8', lineHeight:1 }}>×</button>
            </div>

            {admitMsg && (
              <div style={{ background: admitMsg.ok ? '#f0fdf4' : '#fef2f2', border:`1px solid ${admitMsg.ok ? '#bbf7d0' : '#fecaca'}`,
                color: admitMsg.ok ? '#059669' : '#dc2626', borderRadius:8, padding:'10px 14px', marginBottom:16, fontSize:13 }}>
                {admitMsg.text}
              </div>
            )}

            <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
              <div>
                <label style={{ display:'block', color:'#374151', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:0.5, marginBottom:4 }}>
                  Admission Reason / Provisional Diagnosis *
                </label>
                <textarea value={admitForm.admissionReason}
                  onChange={e => setAdmitForm(f => ({ ...f, admissionReason: e.target.value }))}
                  rows={3} placeholder="e.g. Acute appendicitis, requires surgical review"
                  style={{ width:'100%', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 12px',
                    fontSize:13, color:'#0f172a', outline:'none', resize:'vertical', boxSizing:'border-box', fontFamily:'inherit' }} />
              </div>
              <div>
                <label style={{ display:'block', color:'#374151', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:0.5, marginBottom:4 }}>Admission Type</label>
                <select value={admitForm.admissionType} onChange={e => setAdmitForm(f => ({ ...f, admissionType: e.target.value }))}
                  style={{ width:'100%', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 12px', fontSize:13, color:'#0f172a', outline:'none', boxSizing:'border-box' }}>
                  {['Transfer from OPD','Elective','Emergency','Urgent','Observation','Daycare'].map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div style={{ background:'#fffbeb', border:'1px solid #fde68a', borderRadius:8, padding:'10px 14px', fontSize:12, color:'#92400e' }}>
                ℹ️ This will create a <strong>Pending Admission Request</strong>. The nurse will verify payment and assign the ward/bed in the ADT module.
              </div>
            </div>

            <div style={{ display:'flex', gap:10, justifyContent:'flex-end', marginTop:20 }}>
              <button onClick={() => setAdmitModal(false)}
                style={{ padding:'9px 20px', background:'#fff', border:'1px solid #e2e8f0', borderRadius:8, fontSize:13, cursor:'pointer', color:'#374151' }}>
                Cancel
              </button>
              <button disabled={admitSaving}
                onClick={async () => {
                  if (!admitForm.admissionReason.trim()) {
                    setAdmitMsg({ text:'Admission reason is required', ok:false }); return;
                  }
                  setAdmitSaving(true);
                  try {
                    await api.post('/admissions/request', {
                      patientId:     selected.patient.id,
                      doctorId:      selected.doctor?.id,
                      departmentId:  selected.department?.id || null,
                      appointmentId: selected.id,
                      admissionReason: admitForm.admissionReason,
                      admissionType:   admitForm.admissionType,
                    });
                    setAdmitMsg({ text:'Admission request sent to ADT. Nurse will assign bed.', ok:true });
                    setTimeout(() => setAdmitModal(false), 2000);
                  } catch (e) {
                    setAdmitMsg({ text: e.response?.data?.message || 'Request failed', ok:false });
                  } finally { setAdmitSaving(false); }
                }}
                style={{ padding:'9px 20px', background:'#1d4ed8', border:'none', color:'#fff',
                  borderRadius:8, fontSize:13, fontWeight:700, cursor: admitSaving ? 'not-allowed' : 'pointer',
                  opacity: admitSaving ? 0.7 : 1, display:'flex', alignItems:'center', gap:6 }}>
                {admitSaving ? 'Sending…' : <><Building2 size={14} /> Send Admission Request</>}
              </button>
            </div>
          </div>
        </div>
      )}

      </>
    );
  }

  // ── HISTORY VIEW ──────────────────────────────────────────────────────────
  if (view === 'history') {
    const histFiltered = historyList.filter(a => {
      if (!historySearch) return true;
      const q = historySearch.toLowerCase();
      return (
        `${a.patient?.firstName || ''} ${a.patient?.lastName || ''}`.toLowerCase().includes(q) ||
        (a.patient?.mrn || '').toLowerCase().includes(q) ||
        (a.appointmentNumber || '').toLowerCase().includes(q) ||
        `${a.doctor?.firstName || ''} ${a.doctor?.lastName || ''}`.toLowerCase().includes(q) ||
        (a.department?.name || '').toLowerCase().includes(q) ||
        (a.status || '').toLowerCase().includes(q) ||
        (a.visitType || '').toLowerCase().includes(q) ||
        (a.patient?.phone || '').toLowerCase().includes(q) ||
        (a.appointmentDate || '').toLowerCase().includes(q)
      );
    });

    return (
      <div style={s.page}>
        <div style={s.topBar}>
          <div style={{ flex:1 }}>
            <h2 style={s.title}>OPD Consultation</h2>
            <p style={s.sub}>Patient visit history</p>
          </div>
          <input
            placeholder="Search history…"
            value={historySearch}
            onChange={e => setHistorySearch(e.target.value)}
            style={{ flex:1, maxWidth:320, background:'#f8fafc', border:'1px solid #e2e8f0',
                     borderRadius:8, padding:'8px 12px',
                     color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' }}
          />
          <div style={{ display:'flex', gap:10, alignItems:'center' }}>
            <FilterPanel
              filters={{ search: historySearch, fromDate: historyDate, toDate: '' }}
              onApply={f => {
                setHistorySearch(f.search || '');
                setHistoryDate(f.fromDate || '');
                loadHistory(f.fromDate || '');
              }}
              onReset={() => {
                setHistorySearch(''); setHistoryDate(''); loadHistory('');
              }}
              statusOptions={[]}
            />
            <button onClick={() => loadHistory(historyDate)}
              style={{ ...s.btnRefresh, display:'flex', alignItems:'center', gap:6 }} disabled={historyLoading}>
              {historyLoading ? 'Loading…' : <><RefreshCw size={14} /> Refresh</>}
            </button>
            <button onClick={() => setView('queue')}
              style={{ ...s.btnRefresh, display:'flex', alignItems:'center', gap:6 }}><ArrowLeft size={14} /> Today's Queue</button>
          </div>
        </div>

        {/* Scrollable content */}
        <div style={{ flex:1, overflowY:'auto', padding:'12px 20px 20px' }}>
        <div style={{ color:'#64748b', fontSize:12, marginBottom:10 }}>
          {histFiltered.length} record{histFiltered.length !== 1 ? 's' : ''} {historyDate ? `on ${historyDate}` : '(all time)'}
        </div>

        <div style={s.tableWrap}>
          <table style={s.table}>
            <thead>
              <tr>
                {['Date','Token','Patient','MRN','Doctor','Dept','Visit Type','Appt No.','Status','Action'].map(h => (
                  <th key={h} style={s.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {historyLoading ? (
                <tr><td colSpan={10} style={s.empty}>Loading history…</td></tr>
              ) : histFiltered.length === 0 ? (
                <tr><td colSpan={10} style={s.empty}>No records found.</td></tr>
              ) : histFiltered.map(a => (
                <tr key={a.id} style={s.tr}>
                  <td style={{ ...s.td, color:'#64748b', fontSize:12, whiteSpace:'nowrap' }}>
                    {a.appointmentDate || '—'}
                  </td>
                  <td style={{ ...s.td, fontWeight:700, color:'#ca8a04' }}>{a.tokenNumber || '—'}</td>
                  <td style={s.td}>
                    <div style={{ fontWeight:600, color:'#0f172a' }}>{a.patient?.firstName} {a.patient?.lastName}</div>
                    <div style={{ fontSize:11, color:'#64748b' }}>{a.patient?.phone}</div>
                  </td>
                  <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f' }}>{a.patient?.mrn}</td>
                  <td style={s.td}>Dr. {a.doctor?.firstName} {a.doctor?.lastName}</td>
                  <td style={s.td}>{a.department?.name || '—'}</td>
                  <td style={s.td}>{a.visitType || 'OPD'}</td>
                  <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f', fontSize:12 }}>{a.appointmentNumber}</td>
                  <td style={s.td}><StatusBadge status={a.status} /></td>
                  <td style={s.td}>
                    <button onClick={() => openConsult(a)} style={s.btnView}>View</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </div>{/* end scrollable */}
      </div>
    );
  }

  // ── QUEUE VIEW ────────────────────────────────────────────────────────────
  return (
    <div style={s.page}>
      <div style={s.topBar}>
        <div style={{ flex:1 }}>
          <h2 style={s.title}>OPD Consultation</h2>
          <p style={s.sub}>
            {isAdmin ? 'All doctors — today\'s patient queue' : 'Your patient queue for today'}
          </p>
        </div>
        <input
          placeholder="Search patients, MRN, doctor…"
          value={queueSearch}
          onChange={e => setQueueSearch(e.target.value)}
          style={{ flex:1, maxWidth:320, background:'#f8fafc', border:'1px solid #e2e8f0',
                   borderRadius:8, padding:'8px 12px',
                   color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' }}
        />
        <div style={{ display:'flex', gap:10, alignItems:'center' }}>
          <FilterPanel
            filters={{ search: queueSearch, fromDate: queueFrom, toDate: queueTo, status: filter }}
            onApply={f => {
              setQueueSearch(f.search || '');
              setQueueFrom(f.fromDate || '');
              setQueueTo(f.toDate || '');
              setFilter(f.status || 'ALL');
              loadQueue(f.fromDate || '', f.toDate || '');
            }}
            onReset={() => {
              setQueueSearch(''); setQueueFrom(''); setQueueTo('');
              setFilter('ALL'); loadQueue('', '');
            }}
            statusOptions={[
              { value: 'CHECKED_IN',  label: 'Checked In' },
              { value: 'IN_PROGRESS', label: 'In Progress' },
              { value: 'COMPLETED',   label: 'Completed' },
            ]}
          />
          <button
            onClick={() => { setView('history'); loadHistory(''); }}
            style={{ ...s.btnRefresh, color:'#1e3a5f', border:'1px solid #bfdbfe' }}>
            Patient History
          </button>
          <button onClick={() => loadQueue()} style={{ ...s.btnRefresh, display:'flex', alignItems:'center', gap:6 }} disabled={loading}>
            {loading ? 'Loading...' : <><RefreshCw size={14} /> Refresh</>}
          </button>
        </div>
      </div>

      {/* Stats strip */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, padding:'12px 20px', flexShrink:0 }}>
        {[
          { label:'Total Queue',  value: queue.length,           color:'#3b82f6', bg:'rgba(59,130,246,0.1)'  },
          { label:'Checked In',   value: stats.CHECKED_IN,       color:'#f59e0b', bg:'rgba(245,158,11,0.1)'  },
          { label:'In Progress',  value: stats.IN_PROGRESS,      color:'#8b5cf6', bg:'rgba(139,92,246,0.1)'  },
          { label:'Completed',    value: stats.COMPLETED,        color:'#10b981', bg:'rgba(16,185,129,0.1)'  },
        ].map(st => (
          <div key={st.label} style={{ background:'#fff', borderRadius:10, padding:'12px 16px', border:'1px solid #e2e8f0', display:'flex', alignItems:'center', gap:12, boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
            <div style={{ width:40, height:40, borderRadius:8, background:st.bg, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
              <span style={{ color:st.color, fontSize:12, fontWeight:700 }}>OPD</span>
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
                {loading ? 'Loading...' : 'No patients for this filter.'}
              </td></tr>
            ) : filtered.map(a => (
              <tr key={a.id} style={s.tr}>
                <td style={{ ...s.td, fontWeight:700, color:'#ca8a04', fontSize:18 }}>{a.tokenNumber || '—'}</td>
                <td style={s.td}>
                  <div style={{ fontWeight:600, color:'#0f172a' }}>{a.patient?.firstName} {a.patient?.lastName}</div>
                  <div style={{ fontSize:12, color:'#64748b' }}>{a.patient?.gender} · {a.patient?.phone}</div>
                </td>
                <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f' }}>{a.patient?.mrn}</td>
                <td style={s.td}>Dr. {a.doctor?.firstName} {a.doctor?.lastName}</td>
                <td style={s.td}>{a.department?.name || '—'}</td>
                <td style={s.td}>{a.visitType || 'OPD'}</td>
                <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f', fontSize:12 }}>{a.appointmentNumber}</td>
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
      </div>{/* end scrollable */}
    </div>
  );
}

// ── Vitals mini-chart (same style as Triage) ─────────────────────────────────
function opdSmoothPath(pts) {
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

function VitalsChart({ vitals }) {
  const [hover, setHover] = useState(null);
  if (!vitals) return null;

  const SERIES = [
    { key:'temperature',     label:'Temp (°C)',    color:'#f87171', min:34, max:42,  normal:[36,38],   unit:'°C',    val: parseFloat(vitals.temperature) },
    { key:'pulseRate',       label:'Pulse (bpm)',  color:'#60a5fa', min:30, max:160, normal:[60,100],  unit:' bpm',  val: parseInt(vitals.pulseRate) },
    { key:'respirationRate', label:'Resp (/min)',  color:'#a78bfa', min:6,  max:40,  normal:[12,20],   unit:'/min',  val: parseInt(vitals.respirationRate) },
    { key:'spo2',            label:'SpO₂ (%)',     color:'#34d399', min:80, max:100, normal:[95,100],  unit:'%',     val: parseInt(vitals.spo2) },
    { key:'bloodSugar',      label:'Sugar (mg/dL)',color:'#fbbf24', min:40, max:300, normal:[70,140],  unit:' mg/dL',val: parseFloat(vitals.bloodSugar) },
    { key:'bmi',             label:'BMI',          color:'#f472b6', min:10, max:45,  normal:[18.5,25], unit:'',      val: parseFloat(vitals.bmi) },
  ].filter(s => vitals[s.key] && !isNaN(s.val));

  const hasBP = vitals.bloodPressure && vitals.bloodPressure.includes('/');
  if (hasBP) {
    const [sys, dia] = vitals.bloodPressure.split('/').map(Number);
    if (!isNaN(sys)) SERIES.push({ key:'bp_sys', label:'BP Sys', color:'#fb923c', min:60, max:200, normal:[90,140], unit:' mmHg', val:sys });
    if (!isNaN(dia)) SERIES.push({ key:'bp_dia', label:'BP Dia', color:'#e879f9', min:40, max:130, normal:[60,90],  unit:' mmHg', val:dia });
  }
  if (SERIES.length === 0) return null;

  const W = 1000, H = 220, m = { t:10, r:24, b:55, l:50 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const xf = (i) => m.l + (SERIES.length <= 1 ? pw / 2 : (pw * i) / (SERIES.length - 1));
  const yNorm = (s) => Math.max(0, Math.min(1, (s.val - s.min) / (s.max - s.min)));
  const yf = (s) => m.t + ph - yNorm(s) * ph;
  const pts = SERIES.map((s, i) => [xf(i), yf(s)]);
  const linePath = opdSmoothPath(pts);
  const areaPath = pts.length > 1
    ? `${linePath} L ${xf(SERIES.length-1).toFixed(1)} ${(m.t+ph).toFixed(1)} L ${xf(0).toFixed(1)} ${(m.t+ph).toFixed(1)} Z`
    : '';
  const yTicks = [0, 25, 50, 75, 100];
  const TW = 180, TH = 58;

  function onMouseMove(e) {
    if (SERIES.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const vbX = (e.clientX - rect.left) * (W / rect.width);
    const idx = Math.max(0, Math.min(SERIES.length - 1, Math.round((vbX - m.l) / (pw / (SERIES.length - 1)))));
    setHover(idx);
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width:'100%', height:'auto', display:'block' }}
      onMouseMove={onMouseMove} onMouseLeave={() => setHover(null)}>
      <defs>
        <linearGradient id="opdVFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"   stopColor="#2563eb" stopOpacity="0.18"/>
          <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01"/>
        </linearGradient>
        <filter id="opdVShd"><feDropShadow dx="0" dy="2" stdDeviation="4" floodColor="#0f172a18"/></filter>
      </defs>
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
      {areaPath && <path d={areaPath} fill="url(#opdVFill)"/>}
      <path d={linePath} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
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
      {SERIES.map((s, i) => (
        <text key={s.key} x={xf(i)} y={H - 16}
          textAnchor={i === 0 ? 'start' : i === SERIES.length - 1 ? 'end' : 'middle'}
          fontSize="13" fill="#475569" fontWeight="500" fontFamily="'JetBrains Mono',monospace">
          {s.label}
        </text>
      ))}
      {hover !== null && (() => {
        const s = SERIES[hover];
        const hx = xf(hover), hy = yf(s);
        const isWarn = s.key === 'spo2' ? s.val < s.normal[0] : s.val < s.normal[0] || s.val > s.normal[1];
        const col = isWarn ? '#ef4444' : s.color;
        const txRaw = hx + 14;
        const tx = txRaw + TW > W - m.r ? hx - 14 - TW : txRaw;
        return [
          <line key="vl" x1={hx} y1={m.t} x2={hx} y2={m.t + ph} stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="6,4"/>,
          <circle key="dot" cx={hx} cy={hy} r="5" fill={col} stroke="#fff" strokeWidth="2"/>,
          <g key="tt">
            <rect x={tx} y={m.t} width={TW} height={TH} rx="5" fill="#fff" stroke="#e7ebf1" strokeWidth="1.5" filter="url(#opdVShd)"/>
            <text x={tx + 12} y={m.t + 18} fontSize="12" fontWeight="700" fill="#0f172a" fontFamily="'JetBrains Mono',monospace">{s.label}</text>
            <circle cx={tx + 12} cy={m.t + 34} r="3" fill={col}/>
            <text x={tx + 20} y={m.t + 39} fontSize="10" fill={col} fontWeight="700" fontFamily="'JetBrains Mono',monospace">
              {s.val}{s.unit}
              <tspan fill="#94a3b8" fontWeight="400" fontSize="9"> ({isWarn ? '⚠ abnormal' : 'normal'})</tspan>
            </text>
          </g>,
        ];
      })()}
    </svg>
  );
}

// ── Patient Summary helpers ──────────────────────────────────────────────────
const sumCard = {
  background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:10, padding:16,
};

function SumHead({ children }) {
  return (
    <div style={{ color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase',
      letterSpacing:0.6, marginBottom:12, paddingBottom:8, borderBottom:'1px solid #e2e8f0' }}>
      {children}
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────
function SectionHeader({ icon, title, subtitle }) {
  return (
    <div style={{ marginBottom:20, paddingBottom:14, borderBottom:'1px solid #e2e8f0' }}>
      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
        <span style={{ color:'#1e3a5f', display:'flex', alignItems:'center' }}>{icon}</span>
        <div>
          <div style={{ color:'#0f172a', fontSize:18, fontWeight:700 }}>{title}</div>
          {subtitle && <div style={{ color:'#64748b', fontSize:12, marginTop:2 }}>{subtitle}</div>}
        </div>
      </div>
    </div>
  );
}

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

// Doses per day for each frequency
const FREQ_DOSES = {
  'Once daily (OD)': 1, 'Twice daily (BD)': 2, 'Three times daily (TID)': 3,
  'Four times daily (QID)': 4, 'Every 6 hours (Q6H)': 4, 'Every 8 hours (Q8H)': 3,
  'Every 12 hours (Q12H)': 2, 'At bedtime (HS)': 1, 'Before meals (AC)': 3,
  'After meals (PC)': 3, 'Stat (immediately)': 1, 'As needed (SOS/PRN)': null,
};

// Duration to days
const DUR_DAYS = {
  '1 day': 1, '2 days': 2, '3 days': 3, '5 days': 5, '7 days': 7,
  '10 days': 10, '14 days': 14, '1 month': 30, '2 months': 60, '3 months': 90,
};

function calcQty(freq, dur) {
  const doses = FREQ_DOSES[freq];
  const days  = DUR_DAYS[dur];
  if (!doses || !days) return null;
  return doses * days;
}

function PrescriptionTable({ rows, onChange, medicines }) {
  const [drugSearch, setDrugSearch] = useState({});
  const [drugOpen, setDrugOpen]   = useState(null);
  const [dropPos, setDropPos]     = useState({ top:0, left:0, width:0 });
  const inputRefs = {};

  const addRow = () => onChange([...rows, EMPTY_ROW()]);
  const removeRow = (i) => onChange(rows.filter((_, idx) => idx !== i));
  const setCell = (i, key, val) => {
    const next = rows.map((r, idx) => idx === i ? { ...r, [key]: val } : r);
    onChange(next);
  };

  const pickDrug = (i, med) => {
    const next = rows.map((r, idx) => idx === i
      ? { ...r, drugName: med.medicineName, strength: med.strength || '', medicineId: med.id }
      : r);
    onChange(next);
    setDrugSearch(d => ({ ...d, [i]: '' }));
    setDrugOpen(null);
  };

  const openDrop = (i, el) => {
    if (el) {
      const rect = el.getBoundingClientRect();
      setDropPos({ top: rect.bottom + window.scrollY, left: rect.left + window.scrollX, width: rect.width });
    }
    setDrugOpen(i);
    setDrugSearch(d => ({ ...d, [i]: '' }));
  };

  const handleDrugBlur = (i) => {
    setTimeout(() => {
      setDrugOpen(null);
      // If typed text doesn't match a picked medicine, clear it
      const row = rows[i];
      if (row && !row.medicineId && row.drugName) {
        const next = rows.map((r, idx) => idx === i ? { ...r, drugName: '', strength: '' } : r);
        onChange(next);
        setDrugSearch(d => ({ ...d, [i]: '' }));
      }
    }, 150);
  };

  const filteredMeds = (i) => {
    const q = (drugSearch[i] || '').toLowerCase();
    if (!q) return [];
    return medicines.filter(m =>
      m.medicineName?.toLowerCase().includes(q) ||
      m.genericName?.toLowerCase().includes(q)
    ).slice(0, 10);
  };

  const th = { background:'#f8fafc', color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase',
    letterSpacing:0.5, padding:'8px 10px', textAlign:'left', borderBottom:'1px solid #e2e8f0', whiteSpace:'nowrap' };
  const td = { padding:'5px 6px', verticalAlign:'top', borderBottom:'1px solid #f1f5f9' };
  const inp = { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:6, color:'#374151',
    fontSize:12, padding:'5px 8px', width:'100%', outline:'none' };
  const sel = { ...inp, cursor:'pointer' };

  return (
    <div style={{ marginBottom:16 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
        <label style={s.label}>Prescription</label>
        <button onClick={addRow} style={{ background:'#1e3a5f', border:'none', color:'#fff', borderRadius:7,
          padding:'5px 14px', fontSize:12, cursor:'pointer', fontWeight:600 }}>+ Add Drug</button>
      </div>

      {rows.length === 0 ? (
        <div style={{ background:'#f8fafc', border:'1px dashed #e2e8f0', borderRadius:8, padding:'24px',
          textAlign:'center', color:'#64748b', fontSize:13 }}>
          No drugs added. Click <strong style={{ color:'#3b82f6' }}>+ Add Drug</strong> or use <strong style={{ color:'#a78bfa', display:'inline-flex', alignItems:'center', gap:3 }}><Sparkles size={13} /> AI Suggest</strong> in Diagnosis tab.
        </div>
      ) : (
        <div style={{ overflowX:'auto', borderRadius:10, border:'1px solid #e2e8f0' }}>
          <table style={{ width:'100%', minWidth:760, borderCollapse:'collapse', fontSize:12 }}>
            <thead>
              <tr>
                <th style={{ ...th, width:28 }}>#</th>
                <th style={{ ...th, minWidth:150 }}>Drug Name</th>
                <th style={{ ...th, minWidth:90 }}>Strength</th>
                <th style={{ ...th, minWidth:80 }}>Quantity</th>
                <th style={{ ...th, minWidth:160 }}>Frequency</th>
                <th style={{ ...th, minWidth:110 }}>Duration</th>
                <th style={{ ...th, minWidth:140 }}>Indication</th>
                <th style={{ ...th, width:34 }}></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} style={{ background: i % 2 === 0 ? '#f8fafc' : '#ffffff' }}>
                  <td style={{ ...td, color:'#94a3b8', textAlign:'center', paddingLeft:8 }}>{i + 1}</td>

                  {/* Drug Name with inventory search */}
                  <td style={td}>
                    <div style={{ position:'relative' }}>
                      <input style={{ ...inp,
                          color: row.drugName ? '#374151' : '#94a3b8',
                          borderColor: row.medicineId ? '#86efac' : undefined,
                          paddingRight: row.medicineId ? 22 : undefined,
                        }}
                        ref={el => { inputRefs[i] = el; }}
                        value={drugOpen === i ? (drugSearch[i] ?? row.drugName) : row.drugName}
                        placeholder="Search medicine from master…"
                        onFocus={e => openDrop(i, e.currentTarget)}
                        onChange={e => {
                          // Clear medicineId when user types manually (forces re-pick)
                          const next = rows.map((r, idx) => idx === i ? { ...r, medicineId: '' } : r);
                          onChange(next);
                          setDrugSearch(d => ({ ...d, [i]: e.target.value }));
                          setDrugOpen(i);
                        }}
                        onBlur={() => handleDrugBlur(i)}
                      />
                      {row.medicineId && (
                        <span style={{ position:'absolute', right:5, top:'50%', transform:'translateY(-50%)', color:'#16a34a', fontSize:11 }}><Check size={11} /></span>
                      )}
                    </div>
                  </td>

                  {/* Strength */}
                  <td style={td}>
                    <input style={inp} value={row.strength} placeholder="e.g. 500mg"
                      onChange={e => setCell(i, 'strength', e.target.value)} />
                  </td>

                  {/* Quantity */}
                  {(() => {
                    const freq = row.directions?.split(' | ')[0] || '';
                    const dur  = row.directions?.split(' | ')[1] || '';
                    const suggested = calcQty(freq, dur);
                    const entered   = parseInt(row.quantity, 10);
                    const mismatch  = suggested && row.quantity && !isNaN(entered) && entered !== suggested;
                    return (
                      <td style={td}>
                        <div style={{ position:'relative' }}>
                          <input
                            style={{ ...inp,
                              borderColor: mismatch ? '#f97316' : undefined,
                              background:  mismatch ? '#fff7ed' : undefined,
                              paddingRight: suggested ? 28 : undefined,
                            }}
                            value={row.quantity}
                            placeholder={suggested ? `${suggested}` : 'qty'}
                            onChange={e => setCell(i, 'quantity', e.target.value)}
                          />
                          {/* Auto-fill button shown when suggested differs from entered */}
                          {suggested && (!row.quantity || mismatch) && (
                            <button
                              title={`Auto-fill: ${suggested} (${FREQ_DOSES[freq]}×/day × ${DUR_DAYS[dur]} days)`}
                              onClick={() => setCell(i, 'quantity', String(suggested))}
                              style={{ position:'absolute', right:3, top:'50%', transform:'translateY(-50%)',
                                background: mismatch ? '#f97316' : '#1e3a5f', border:'none', color:'#fff',
                                borderRadius:4, padding:'2px 5px', fontSize:10, fontWeight:700, cursor:'pointer',
                                lineHeight:1.4, whiteSpace:'nowrap' }}>
                              ={suggested}
                            </button>
                          )}
                        </div>
                        {mismatch && (
                          <div style={{ color:'#f97316', fontSize:10, marginTop:3, fontWeight:600, display:'flex', alignItems:'center', gap:4 }}>
                            <><AlertTriangle size={12} /> Should be {suggested}</>
                          </div>
                        )}
                      </td>
                    );
                  })()}

                  {/* Frequency */}
                  <td style={td}>
                    <select style={sel} value={row.directions?.split(' | ')[0] || ''}
                      onChange={e => {
                        const freq = e.target.value;
                        const dur  = row.directions?.split(' | ')[1] || '';
                        const newDir = freq + (dur ? ' | ' + dur : '');
                        // Auto-calculate quantity
                        const suggested = calcQty(freq, dur);
                        const next = rows.map((r, idx) => idx === i
                          ? { ...r, directions: newDir, quantity: suggested ? String(suggested) : r.quantity }
                          : r);
                        onChange(next);
                      }}>
                      <option value="">-- Frequency --</option>
                      {FREQ_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </td>

                  {/* Duration */}
                  <td style={td}>
                    <select style={sel} value={row.directions?.split(' | ')[1] || ''}
                      onChange={e => {
                        const dur  = e.target.value;
                        const freq = row.directions?.split(' | ')[0] || '';
                        const newDir = (freq ? freq + ' | ' : '') + dur;
                        // Auto-calculate quantity
                        const suggested = calcQty(freq, dur);
                        const next = rows.map((r, idx) => idx === i
                          ? { ...r, directions: newDir, quantity: suggested ? String(suggested) : r.quantity }
                          : r);
                        onChange(next);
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
                      style={{ background:'#fff5f5', border:'1px solid #fca5a5', color:'#ef4444',
                        borderRadius:5, padding:'4px 8px', cursor:'pointer', fontSize:13 }}>✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Fixed-position drug search dropdown — escapes table overflow clipping */}
      {drugOpen !== null && filteredMeds(drugOpen).length > 0 && (
        <div style={{ position:'fixed', top: dropPos.top, left: dropPos.left, width: Math.max(dropPos.width, 260),
          zIndex:9999, background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:8,
          boxShadow:'0 12px 32px rgba(0,0,0,0.12)', maxHeight:240, overflowY:'auto' }}>
          {filteredMeds(drugOpen).map(med => (
            <div key={med.id}
              onMouseDown={() => pickDrug(drugOpen, med)}
              style={{ padding:'9px 12px', cursor:'pointer', borderBottom:'1px solid #f1f5f9' }}
              onMouseEnter={e => e.currentTarget.style.background='#f1f5f9'}
              onMouseLeave={e => e.currentTarget.style.background='transparent'}>
              <div style={{ color:'#0f172a', fontWeight:600, fontSize:13 }}>{med.medicineName}</div>
              <div style={{ color:'#64748b', fontSize:11, marginTop:2 }}>
                {med.genericName && <span>{med.genericName} · </span>}
                {med.dosageForm && <span>{med.dosageForm} · </span>}
                <span style={{ color: med.stock > 10 ? '#0891b2' : '#ef4444' }}>Stock: {med.stock ?? '?'}</span>
              </div>
            </div>
          ))}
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
        onChange={e => onChange(e.target.value)} />
    </div>
  );
}

function Tag({ children }) {
  return (
    <span style={{ background:'#f1f5f9', color:'#475569', padding:'2px 8px', borderRadius:12,
                   fontSize:12, fontWeight:600 }}>{children}</span>
  );
}

function VChip({ label, val, warn }) {
  return (
    <span style={{ background: warn ? '#fee2e2' : '#f8fafc', border:`1px solid ${warn ? '#fca5a5' : '#e2e8f0'}`,
                   color: warn ? '#dc2626' : '#1e293b', padding:'3px 10px', borderRadius:8, fontSize:12 }}>
      <span style={{ color:'#64748b', marginRight:4 }}>{label}:</span>{val}
      {warn && <> <AlertTriangle size={11} /></>}
    </span>
  );
}

function AIBlock({ title, color, children }) {
  return (
    <div style={{ background:'#f0f7ff', border:`1px solid ${color}33`, borderRadius:8, padding:'10px 12px' }}>
      <div style={{ color, fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:1, marginBottom:6 }}>{title}</div>
      {children}
    </div>
  );
}

function PrescriptionPreview({ patient, doctor, department, rows, diagnosis, treatmentPlan, advice, followUpDate }) {
  const today = new Date().toLocaleDateString('en-GB', { day:'2-digit', month:'long', year:'numeric' });
  const age   = patient?.dateOfBirth
    ? Math.floor((Date.now() - new Date(patient.dateOfBirth)) / 31557600000) : null;
  const dob   = patient?.dateOfBirth
    ? new Date(patient.dateOfBirth).toLocaleDateString('en-GB', { day:'2-digit', month:'long', year:'numeric' }) : '—';

  const rx = `
    <html><head><title>Prescription — ${patient?.firstName || ''} ${patient?.lastName || ''}</title>
    <style>
      *{box-sizing:border-box;margin:0;padding:0}
      body{font-family:'Times New Roman',Times,serif;background:#fff;color:#1a1a1a;padding:40px 48px;font-size:13px;line-height:1.6}
      .logo-row{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:4px}
      .clinic-name{font-size:17px;font-weight:700;letter-spacing:0.5px}
      .clinic-sub{font-size:11px;color:#555;margin-top:2px}
      .clinic-contact{font-size:11px;color:#555;text-align:right;line-height:1.7}
      .divider{border:none;border-top:2px solid #1a1a1a;margin:10px 0 6px}
      .divider-thin{border:none;border-top:1px solid #ccc;margin:12px 0}
      .rx-title{font-size:16px;font-weight:700;text-align:center;letter-spacing:1px;margin:10px 0 14px}
      .section-title{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:6px;color:#1a1a1a;border-bottom:1px solid #ddd;padding-bottom:3px}
      .field-row{display:flex;gap:6px;margin-bottom:4px}
      .field-label{font-weight:700;min-width:110px;font-size:12px}
      .field-val{font-size:12px;color:#222}
      .rx-item{margin-bottom:10px;padding-bottom:10px;border-bottom:1px dashed #ddd}
      .rx-item:last-child{border-bottom:none}
      .rx-drug{font-weight:700;font-size:13px;margin-bottom:2px}
      .rx-detail{font-size:12px;color:#333;padding-left:16px;line-height:1.7}
      .sig-area{display:flex;justify-content:space-between;align-items:flex-end;margin-top:32px}
      .sig-line{border-top:1px solid #1a1a1a;padding-top:4px;min-width:160px;text-align:center;font-size:12px}
      .footer-note{font-size:10px;color:#888;text-align:center;margin-top:16px;font-style:italic}
      .date-line{text-align:right;font-size:12px;margin-bottom:6px}
    </style></head><body>
    <div class="logo-row">
      <div>
        <div class="clinic-name">Joe HIS — OPD</div>
        <div class="clinic-sub">Hospital Information System</div>
        <div class="clinic-sub">Department: ${department?.name || 'Outpatient'}</div>
      </div>
      <div class="clinic-contact">
        Dr. ${doctor?.firstName || ''} ${doctor?.lastName || ''}<br/>
        ${department?.name || 'OPD'}<br/>
        Date: ${today}
      </div>
    </div>
    <hr class="divider"/>
    <div class="rx-title">Prescription Note</div>

    <div class="section-title">Patient Information</div>
    <div class="field-row"><span class="field-label">Name:</span><span class="field-val">${patient?.title || ''} ${patient?.firstName || ''} ${patient?.lastName || ''}</span></div>
    <div class="field-row"><span class="field-label">Date of Birth:</span><span class="field-val">${dob}${age !== null ? ` (${age} years)` : ''}</span></div>
    <div class="field-row"><span class="field-label">Gender:</span><span class="field-val">${patient?.gender || '—'}</span></div>
    <div class="field-row"><span class="field-label">MRN:</span><span class="field-val">${patient?.mrn || '—'}</span></div>
    ${patient?.bloodGroup ? `<div class="field-row"><span class="field-label">Blood Group:</span><span class="field-val">${patient.bloodGroup}</span></div>` : ''}

    <hr class="divider-thin"/>
    <div class="section-title">Doctor's Note</div>
    <p style="font-size:12px;color:#333;line-height:1.7">
      This prescription is issued by <strong>Dr. ${doctor?.firstName || ''} ${doctor?.lastName || ''}</strong>,
      ${department?.name || 'OPD'} department. This note serves as a prescription for the following medication(s) for the patient named above.
    </p>

    ${diagnosis ? `<hr class="divider-thin"/>
    <div class="section-title">Diagnosis</div>
    <p style="font-size:12px;color:#333">${diagnosis}</p>` : ''}

    <hr class="divider-thin"/>
    <div class="section-title">Prescription Details</div>
    ${rows.length === 0
      ? '<p style="font-size:12px;color:#888;font-style:italic">No medications prescribed.</p>'
      : `<table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:4px">
          <thead>
            <tr style="background:#f3f4f6">
              <th style="border:1px solid #d1d5db;padding:6px 10px;text-align:left;font-weight:700;width:30px">#</th>
              <th style="border:1px solid #d1d5db;padding:6px 10px;text-align:left;font-weight:700">Drug Name</th>
              <th style="border:1px solid #d1d5db;padding:6px 10px;text-align:left;font-weight:700">Strength</th>
              <th style="border:1px solid #d1d5db;padding:6px 10px;text-align:left;font-weight:700">Dosage</th>
              <th style="border:1px solid #d1d5db;padding:6px 10px;text-align:left;font-weight:700">Frequency</th>
              <th style="border:1px solid #d1d5db;padding:6px 10px;text-align:left;font-weight:700">Duration</th>
              <th style="border:1px solid #d1d5db;padding:6px 10px;text-align:left;font-weight:700">Indication</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r, i) => {
              const [freq, dur] = (r.directions || '').split(' | ');
              return `<tr style="background:${i%2===0?'#fff':'#f9fafb'}">
                <td style="border:1px solid #d1d5db;padding:6px 10px;text-align:center;color:#555">${i+1}</td>
                <td style="border:1px solid #d1d5db;padding:6px 10px;font-weight:700">${r.drugName || '—'}</td>
                <td style="border:1px solid #d1d5db;padding:6px 10px">${r.strength || '—'}</td>
                <td style="border:1px solid #d1d5db;padding:6px 10px">${r.quantity || '—'}</td>
                <td style="border:1px solid #d1d5db;padding:6px 10px">${freq?.trim() || '—'}</td>
                <td style="border:1px solid #d1d5db;padding:6px 10px">${dur?.trim() || '—'}</td>
                <td style="border:1px solid #d1d5db;padding:6px 10px;color:#555">${r.indication || '—'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>`}

    ${advice || treatmentPlan ? `<hr class="divider-thin"/>
    <div class="section-title">Additional Instructions</div>
    ${treatmentPlan ? `<p style="font-size:12px;color:#333;margin-bottom:6px"><strong>Treatment Plan:</strong> ${treatmentPlan}</p>` : ''}
    ${advice ? `<p style="font-size:12px;color:#333">${advice}</p>` : ''}` : ''}

    ${followUpDate ? `<hr class="divider-thin"/>
    <div class="section-title">Follow-Up</div>
    <p style="font-size:12px;color:#333">Please return on <strong>${new Date(followUpDate).toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'})}</strong> or earlier if symptoms worsen.</p>` : ''}

    <div class="sig-area">
      <div style="font-size:11px;color:#888">This prescription is valid for 30 days from the date of issue.</div>
      <div class="sig-line">Dr. ${doctor?.firstName || ''} ${doctor?.lastName || ''}<br/><span style="color:#888;font-size:11px">Signature &amp; Stamp</span></div>
    </div>
    <div class="footer-note">Generated by Joe HIS · ${today}</div>
    </body></html>`;

  const printPrescription = () => {
    const win = window.open('', '_blank');
    win.document.write(rx);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 400);
  };

  // Preview styles (dark card with white inner paper)
  const P = { fontFamily:"'Georgia',serif", fontSize:12, color:'#1a1a1a', lineHeight:1.6 };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
        <div style={{ color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5 }}>Prescription Preview</div>
        <button onClick={printPrescription}
          style={{ background:'#1e3a5f', border:'none', color:'#fff', borderRadius:6, padding:'5px 14px', fontSize:11, cursor:'pointer', fontWeight:600 }}>
          Print / PDF
        </button>
      </div>

      {/* Paper-style preview */}
      <div style={{ background:'#fff', borderRadius:6, border:'1px solid #d1d5db', boxShadow:'0 2px 12px #0003',
                    padding:'16px 18px', overflowX:'hidden', wordBreak:'break-word', ...P }}>

        {/* Letterhead */}
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:4 }}>
          <div>
            <div style={{ fontWeight:700, fontSize:14, letterSpacing:0.3 }}>Joe HIS — OPD</div>
            <div style={{ fontSize:10, color:'#555' }}>Hospital Information System</div>
            <div style={{ fontSize:10, color:'#555' }}>{department?.name || 'Outpatient Department'}</div>
          </div>
          <div style={{ textAlign:'right', fontSize:10, color:'#555', lineHeight:1.7 }}>
            <div style={{ fontWeight:700, color:'#1a1a1a', fontSize:11 }}>Dr. {doctor?.firstName} {doctor?.lastName}</div>
            <div>{department?.name || 'OPD'}</div>
            <div>{today}</div>
          </div>
        </div>
        <hr style={{ border:'none', borderTop:'2px solid #1a1a1a', margin:'8px 0 4px' }} />
        <div style={{ textAlign:'center', fontWeight:700, fontSize:13, letterSpacing:1, margin:'6px 0 12px' }}>Prescription Note</div>

        {/* Patient */}
        <div style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.8, borderBottom:'1px solid #ddd', paddingBottom:2, marginBottom:6 }}>Patient Information</div>
        {[
          ['Name', `${patient?.title || ''} ${patient?.firstName || ''} ${patient?.lastName || ''}`.trim()],
          ['Date of Birth', `${dob}${age !== null ? ` (${age} yrs)` : ''}`],
          ['Gender', patient?.gender || '—'],
          ['MRN', patient?.mrn || '—'],
          ...(patient?.bloodGroup ? [['Blood Group', patient.bloodGroup]] : []),
        ].map(([label, val]) => (
          <div key={label} style={{ display:'flex', gap:6, marginBottom:3 }}>
            <span style={{ fontWeight:700, minWidth:90, fontSize:11 }}>{label}:</span>
            <span style={{ fontSize:11, color:'#222' }}>{val}</span>
          </div>
        ))}

        {/* Doctor's note */}
        <hr style={{ border:'none', borderTop:'1px solid #ddd', margin:'10px 0' }} />
        <div style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.8, borderBottom:'1px solid #ddd', paddingBottom:2, marginBottom:6 }}>Doctor's Note</div>
        <p style={{ fontSize:11, color:'#333', lineHeight:1.6 }}>
          This prescription is issued by <strong>Dr. {doctor?.firstName} {doctor?.lastName}</strong>, {department?.name || 'OPD'} department.
          This note serves as a prescription for the following medication(s) for the patient named above.
        </p>

        {/* Diagnosis */}
        {diagnosis && (<>
          <hr style={{ border:'none', borderTop:'1px solid #ddd', margin:'10px 0' }} />
          <div style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.8, borderBottom:'1px solid #ddd', paddingBottom:2, marginBottom:6 }}>Diagnosis</div>
          <p style={{ fontSize:11, color:'#333' }}>{diagnosis}</p>
        </>)}

        {/* Prescription */}
        <hr style={{ border:'none', borderTop:'1px solid #ddd', margin:'10px 0' }} />
        <div style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.8, borderBottom:'1px solid #ddd', paddingBottom:2, marginBottom:8 }}>Prescription Details</div>
        {rows.length === 0
          ? <p style={{ fontSize:11, color:'#999', fontStyle:'italic' }}>No medications prescribed yet.</p>
          : <div style={{ overflowX:'auto' }}>
              <table style={{ width:'100%', borderCollapse:'collapse', fontSize:11 }}>
                <thead>
                  <tr style={{ background:'#f3f4f6' }}>
                    {['#','Drug Name','Strength','Dosage','Frequency','Duration','Indication'].map(h => (
                      <th key={h} style={{ border:'1px solid #d1d5db', padding:'5px 8px', textAlign:'left', fontWeight:700, fontSize:10, whiteSpace:'nowrap' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const [freq, dur] = (r.directions || '').split(' | ');
                    return (
                      <tr key={i} style={{ background: i%2===0 ? '#fff' : '#f9fafb' }}>
                        <td style={{ border:'1px solid #d1d5db', padding:'5px 8px', textAlign:'center', color:'#555' }}>{i+1}</td>
                        <td style={{ border:'1px solid #d1d5db', padding:'5px 8px', fontWeight:700 }}>{r.drugName || '—'}</td>
                        <td style={{ border:'1px solid #d1d5db', padding:'5px 8px' }}>{r.strength || '—'}</td>
                        <td style={{ border:'1px solid #d1d5db', padding:'5px 8px' }}>{r.quantity || '—'}</td>
                        <td style={{ border:'1px solid #d1d5db', padding:'5px 8px' }}>{freq?.trim() || '—'}</td>
                        <td style={{ border:'1px solid #d1d5db', padding:'5px 8px' }}>{dur?.trim() || '—'}</td>
                        <td style={{ border:'1px solid #d1d5db', padding:'5px 8px', color:'#555' }}>{r.indication || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
        }

        {/* Additional instructions */}
        {(advice || treatmentPlan) && (<>
          <hr style={{ border:'none', borderTop:'1px solid #ddd', margin:'10px 0' }} />
          <div style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.8, borderBottom:'1px solid #ddd', paddingBottom:2, marginBottom:6 }}>Additional Instructions</div>
          {treatmentPlan && <p style={{ fontSize:11, color:'#333', marginBottom:4 }}><strong>Treatment Plan:</strong> {treatmentPlan}</p>}
          {advice && <p style={{ fontSize:11, color:'#333' }}>{advice}</p>}
        </>)}

        {/* Follow-up */}
        {followUpDate && (<>
          <hr style={{ border:'none', borderTop:'1px solid #ddd', margin:'10px 0' }} />
          <div style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.8, borderBottom:'1px solid #ddd', paddingBottom:2, marginBottom:6 }}>Follow-Up</div>
          <p style={{ fontSize:11, color:'#333' }}>
            Please return on <strong>{new Date(followUpDate).toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'})}</strong> or earlier if symptoms worsen.
          </p>
        </>)}

        {/* Signature */}
        <div style={{ display:'flex', justifyContent:'flex-end', marginTop:24 }}>
          <div style={{ textAlign:'center', borderTop:'1px solid #1a1a1a', paddingTop:4, minWidth:150 }}>
            <div style={{ fontSize:11, fontWeight:700 }}>Dr. {doctor?.firstName} {doctor?.lastName}</div>
            <div style={{ fontSize:10, color:'#888' }}>Signature &amp; Stamp</div>
          </div>
        </div>
        <div style={{ textAlign:'center', fontSize:10, color:'#aaa', marginTop:12, fontStyle:'italic' }}>
          Generated by Joe HIS · {today}
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const m = {
    CHECKED_IN:  { label:'Checked In',  bg:'#dcfce7', color:'#16a34a' },
    IN_PROGRESS: { label:'In Progress', bg:'#fef9c3', color:'#ca8a04' },
    COMPLETED:   { label:'Completed',   bg:'#f1f5f9', color:'#475569' },
    BOOKED:      { label:'Booked',      bg:'#dbeafe', color:'#1e3a5f' },
  }[status] || { label: status, bg:'#f1f5f9', color:'#64748b' };
  return <span style={{ background:m.bg, color:m.color, padding:'3px 10px', borderRadius:20, fontSize:12, fontWeight:600 }}>{m.label}</span>;
}

// ── Orders Panel (3 tabs: Laboratory | Radiology | Procedures) ──────────────
const LAB_ITEMS = [
  'Complete Blood Count (CBC)','Renal Function Tests','Liver Function Tests',
  'Blood Glucose (Fasting/PP)','HbA1c','Lipid Profile','Serum Electrolytes',
  'Urine Routine & Microscopy','Blood Culture & Sensitivity','Thyroid Profile (TSH/T3/T4)',
  'ESR / CRP','D-Dimer','Troponin I','PT / INR','Serum Amylase / Lipase',
];
const PROC_ITEMS = [
  'Nebulization','IV Cannulation','Urinary Catheterization','Nasogastric Tube Insertion',
  'ECG Monitoring','Pulse Oximetry Monitoring','Blood Transfusion','Wound Dressing',
  'Pleural Tap','Ascitic Tap','Lumbar Puncture',
];
const PRIORITY_STYLE = {
  ROUTINE: { bg:'#dbeafe', border:'#1e3a5f', color:'#1e3a5f' },
  URGENT:  { bg:'#fef9c3', border:'#ca8a04', color:'#ca8a04' },
  STAT:    { bg:'#fee2e2', border:'#dc2626', color:'#dc2626' },
};
const RAD_MODALITIES = ['X-Ray','CT Scan','MRI','Ultrasound','Mammography','PET Scan','Fluoroscopy','Nuclear Medicine','DEXA Scan','Angiography','Other'];

// Searchable dropdown to add items from a list
function SearchableAdd({ options, alreadyAdded, onAdd, placeholder, accent }) {
  const [query, setQuery]   = useState('');
  const [open,  setOpen]    = useState(false);
  const ref = useRef(null);

  const filtered = options.filter(o => {
    const label = typeof o === 'string' ? o : o.label;
    return !alreadyAdded.includes(typeof o === 'string' ? o : o.value)
        && label.toLowerCase().includes(query.toLowerCase());
  });

  useEffect(() => {
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div ref={ref} style={{ position:'relative' }}>
      <div style={{ display:'flex', alignItems:'center', border:`1px solid ${open ? accent : '#e2e8f0'}`,
        borderRadius:8, background:'#fff', overflow:'hidden' }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2"
          strokeLinecap="round" style={{ marginLeft:10, flexShrink:0 }}>
          <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
        </svg>
        <input value={query} placeholder={placeholder || 'Search to add…'}
          onChange={e => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          style={{ flex:1, border:'none', outline:'none', padding:'9px 10px', fontSize:12,
            color:'#0f172a', background:'transparent' }} />
        {query && (
          <button onClick={() => { setQuery(''); setOpen(false); }}
            style={{ background:'none', border:'none', color:'#94a3b8', cursor:'pointer', padding:'0 10px', fontSize:14 }}>✕</button>
        )}
      </div>
      {open && filtered.length > 0 && (
        <div style={{ position:'absolute', top:'calc(100% + 4px)', left:0, right:0, zIndex:500,
          background:'#fff', border:'1px solid #e2e8f0', borderRadius:8,
          boxShadow:'0 8px 24px rgba(0,0,0,0.10)', maxHeight:220, overflowY:'auto' }}>
          {filtered.map(o => {
            const label = typeof o === 'string' ? o : o.label;
            const value = typeof o === 'string' ? o : o.value;
            return (
              <div key={value} onMouseDown={() => { onAdd(o); setQuery(''); setOpen(false); }}
                style={{ padding:'9px 12px', cursor:'pointer', fontSize:12, color:'#0f172a',
                  borderBottom:'1px solid #f1f5f9' }}
                onMouseEnter={e => e.currentTarget.style.background='#f1f5f9'}
                onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                {label}
              </div>
            );
          })}
        </div>
      )}
      {open && filtered.length === 0 && query && (
        <div style={{ position:'absolute', top:'calc(100% + 4px)', left:0, right:0, zIndex:500,
          background:'#fff', border:'1px solid #e2e8f0', borderRadius:8, padding:'10px 12px',
          fontSize:12, color:'#94a3b8' }}>
          No results for "{query}"
        </div>
      )}
    </div>
  );
}

function PriorityBtns({ value, onChange }) {
  return (
    <div style={{ display:'flex', gap:5 }}>
      {['ROUTINE','URGENT','STAT'].map(p => {
        const ps = PRIORITY_STYLE[p];
        const active = value === p;
        return (
          <button key={p} onClick={() => onChange(p)}
            style={{ padding:'4px 11px', borderRadius:6, fontSize:11, fontWeight:700, cursor:'pointer',
              background: active ? ps.bg : 'transparent',
              border: `1px solid ${active ? ps.border : '#e2e8f0'}`,
              color: active ? ps.color : '#94a3b8' }}>
            {p}
          </button>
        );
      })}
    </div>
  );
}

function OrdersPanel({ orderedTests, setOrderedTests, orderMeta, setOrderMeta,
                       labSent, radSent, setLabSent, setRadSent,
                       radProcs,
                       form, set, selected, labSending, setLabSending, radSending, setRadSending,
                       onOrderSent }) {
  const { hasPermission } = useAuth();
  const canOrderLab = hasPermission('LAB_CREATE');
  const canOrderRad = hasPermission('RADIOLOGY_CREATE');
  const [activeTab, setActiveTab] = useState('lab');
  const defaultNote = form.diagnosisDescription
    ? `OPD consult. Dx: ${form.diagnosisDescription}`
    : `OPD consult. Appt: ${selected?.appointmentNumber || ''}`;

  const meta  = (name) => orderMeta[name] || {};
  const setMeta = (name, patch) => setOrderMeta(prev => ({ ...prev, [name]: { ...(prev[name] || {}), ...patch } }));

  const labCount  = LAB_ITEMS.filter(i => !!orderedTests[i]).length;
  const radCount  = Object.entries(orderedTests).filter(([,c]) => c === 'Radiology').length;
  const procCount = PROC_ITEMS.filter(i => !!orderedTests[i]).length;

  const TABS = [
    { key:'lab',       label:'Laboratory',  count: labCount,  accent:'#1e3a5f' },
    { key:'radiology', label:'Radiology',   count: radCount,  accent:'#7c3aed' },
    { key:'procedure', label:'Procedures',  count: procCount, accent:'#0891b2' },
  ];

  // Doctor read-only strip
  const doctorLabel = selected?.doctor
    ? `Dr. ${selected.doctor.firstName} ${selected.doctor.lastName}`
    : '— (no doctor on appointment)';

  async function sendLabOrders() {
    const items = LAB_ITEMS.filter(i => !!orderedTests[i] && !labSent.includes(i));
    if (!items.length || !selected?.patient?.id) return;
    setLabSending(true);
    const sent = [];
    for (const testName of items) {
      const m = meta(testName);
      try {
        await api.post('/lab/orders', {
          patientId:    selected.patient.id,
          doctorId:     selected.doctor?.id || undefined,
          testName:     m.testName || testName,
          testCategory: 'Laboratory',
          priority:     m.priority || 'ROUTINE',
          clinicalNotes: m.clinicalNotes ?? defaultNote,
        });
        sent.push(testName);
      } catch(e) { console.error('Lab order failed', testName, e.message); }
    }
    setLabSent(prev => [...prev, ...sent]);
    setOrderedTests(prev => { const n={...prev}; sent.forEach(t => delete n[t]); return n; });
    setLabSending(false);
    if (sent.length) { onOrderSent?.(); }
  }

  async function sendRadOrders() {
    const entries = Object.entries(orderedTests).filter(([name,cat]) => cat === 'Radiology' && !radSent.includes(name));
    if (!entries.length || !selected?.patient?.id) return;
    setRadSending(true);
    const sent = [];
    for (const [procedure] of entries) {
      const m = meta(procedure);
      const master = radProcs.find(p => p.procedureName === procedure);
      try {
        await api.post('/radiology/orders', {
          patientId:         selected.patient.id,
          referringDoctorId: selected.doctor?.id || undefined,
          procedure:         m.procedureName || procedure,
          modality:          m.modality || master?.modality || guessModality(procedure),
          priority:          m.priority || 'ROUTINE',
          clinicalHistory:   m.clinicalHistory ?? defaultNote,
        });
        sent.push(procedure);
      } catch(e) { console.error('Rad order failed', procedure, e.message); }
    }
    setRadSent(prev => [...prev, ...sent]);
    setOrderedTests(prev => { const n={...prev}; sent.forEach(t => delete n[t]); return n; });
    setRadSending(false);
    if (sent.length) { onOrderSent?.(); }
  }

  async function sendProcOrders() {
    const items = Object.keys(orderedTests).filter(k => orderedTests[k] === 'Procedures' && !labSent.includes(k));
    if (!items.length || !selected?.patient?.id) return;
    setLabSending(true);
    const sent = [];
    for (const testName of items) {
      const m = meta(testName);
      try {
        await api.post('/lab/orders', {
          patientId:    selected.patient.id,
          doctorId:     selected.doctor?.id || undefined,
          testName:     m.procedureName || testName,
          testCategory: 'Procedures',
          priority:     m.priority || 'ROUTINE',
          clinicalNotes: m.clinicalNotes ?? defaultNote,
        });
        sent.push(testName);
      } catch(e) { console.error('Proc order failed', testName, e.message); }
    }
    setLabSent(prev => [...prev, ...sent]);
    setOrderedTests(prev => { const n={...prev}; sent.forEach(t => delete n[t]); return n; });
    setLabSending(false);
    if (sent.length) { onOrderSent?.(); }
  }

  const cardStyle = { background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:10, padding:14, marginBottom:10 };
  const lbl = { display:'block', color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:5 };
  const inp = { width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:7, padding:'8px 10px', color:'#0f172a', fontSize:12, boxSizing:'border-box', outline:'none', fontFamily:'inherit' };

  return (
    <div>
      {/* Section header */}
      <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:20, paddingBottom:14, borderBottom:'1px solid #e2e8f0' }}>
        <span style={{ color:'#1e3a5f', display:'flex', alignItems:'center' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M14.5 2v17.5c0 1.4-1.1 2.5-2.5 2.5s-2.5-1.1-2.5-2.5V2"/><path d="M8.5 2h7"/><path d="M14.5 16h-5"/>
          </svg>
        </span>
        <div>
          <div style={{ color:'#0f172a', fontSize:18, fontWeight:700 }}>Orders</div>
          <div style={{ color:'#94a3b8', fontSize:12, marginTop:2 }}>Select and configure orders, then send</div>
        </div>
      </div>

      {/* Referring doctor strip (read-only) */}
      <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'9px 14px',
        display:'flex', alignItems:'center', gap:10, marginBottom:16 }}>
        <span style={{ color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5 }}>Referring Doctor</span>
        <span style={{ color:'#0f172a', fontSize:13, fontWeight:600 }}>{doctorLabel}</span>
      </div>

      {/* Tab bar */}
      <div style={{ display:'flex', gap:6, marginBottom:16 }}>
        {TABS.map(tab => {
          const active = activeTab === tab.key;
          return (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)}
              style={{ padding:'8px 18px', borderRadius:8, border:`1px solid ${active ? tab.accent : '#e2e8f0'}`,
                background: active ? tab.accent : '#f8fafc', color: active ? '#fff' : '#374151',
                fontSize:13, fontWeight:700, cursor:'pointer', display:'flex', alignItems:'center', gap:7 }}>
              {tab.label}
              {tab.count > 0 && (
                <span style={{ background:'rgba(255,255,255,0.28)', color:'#fff',
                  borderRadius:10, padding:'1px 7px', fontSize:11, fontWeight:800,
                  display: active ? 'inline' : 'none' }}>
                  {tab.count}
                </span>
              )}
              {tab.count > 0 && !active && (
                <span style={{ background: tab.accent, color:'#fff',
                  borderRadius:10, padding:'1px 7px', fontSize:11, fontWeight:800 }}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ══ LAB TAB ══ */}
      {activeTab === 'lab' && (() => {
        const ordered = Object.keys(orderedTests).filter(k => orderedTests[k] === 'Laboratory');
        const unsent  = ordered.filter(k => !labSent.includes(k));
        const remove  = name => setOrderedTests(prev => { const n={...prev}; delete n[name]; return n; });
        return (
          <div>
            {/* Search add bar */}
            <div style={{ marginBottom:16 }}>
              <SearchableAdd
                options={LAB_ITEMS}
                alreadyAdded={ordered}
                placeholder="Search laboratory tests to add…"
                accent="#1e3a5f"
                onAdd={name => {
                  setOrderedTests(prev => ({ ...prev, [name]:'Laboratory' }));
                  setMeta(name, { priority:'ROUTINE', clinicalNotes: defaultNote });
                }} />
            </div>
            {/* Order cards */}
            {ordered.length === 0
              ? <div style={{ background:'#f8fafc', border:'1px dashed #cbd5e1', borderRadius:10, padding:'48px 0', textAlign:'center', color:'#94a3b8', fontSize:13 }}>
                  Search and add laboratory tests above
                </div>
              : ordered.map(testName => {
                  const m = meta(testName);
                  const isSent = labSent.includes(testName);
                  return (
                    <div key={testName} style={{ ...cardStyle, opacity: isSent ? 0.65 : 1 }}>
                      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:12 }}>
                        <div style={{ flex:1, marginRight:12 }}>
                          <label style={lbl}>Test Name</label>
                          <input value={m.testName ?? testName} disabled={isSent}
                            onChange={e => setMeta(testName, { testName: e.target.value })}
                            style={{ ...inp, fontWeight:700, fontSize:14, marginBottom:4 }} />
                          <div style={{ color:'#1e3a5f', fontSize:11 }}>Laboratory</div>
                        </div>
                        <div style={{ display:'flex', alignItems:'center', gap:8, flexShrink:0 }}>
                          <PriorityBtns value={m.priority||'ROUTINE'} onChange={v => setMeta(testName, { priority:v })} />
                          {!isSent && (
                            <button onClick={() => remove(testName)}
                              style={{ background:'#fee2e2', border:'1px solid #fca5a5', color:'#dc2626',
                                borderRadius:6, width:28, height:28, cursor:'pointer', fontSize:15, lineHeight:1,
                                display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>×</button>
                          )}
                        </div>
                      </div>
                      <label style={lbl}>Clinical Notes / Indication</label>
                      <textarea rows={2} value={m.clinicalNotes ?? defaultNote} disabled={isSent}
                        onChange={e => setMeta(testName, { clinicalNotes: e.target.value })}
                        style={{ ...inp, resize:'vertical' }} />
                      {isSent && <div style={{ color:'#1e3a5f', fontSize:11, fontWeight:600, marginTop:6, display:'flex', alignItems:'center', gap:4 }}><><Check size={13} /> Sent to Laboratory</></div>}
                    </div>
                  );
                })
            }
            {canOrderLab && unsent.length > 0 && (
              <div style={{ display:'flex', justifyContent:'flex-end', marginTop:8 }}>
                <button disabled={labSending} onClick={sendLabOrders}
                  style={{ background:'#1e3a5f', border:'none', color:'#fff', padding:'11px 28px',
                    borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:700, opacity: labSending ? 0.6 : 1, display:'flex', alignItems:'center', gap:6 }}>
                  {labSending ? 'Sending…' : <><Check size={14} /> Send {unsent.length} Lab Order{unsent.length > 1 ? 's' : ''}</>}
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* ══ RADIOLOGY TAB ══ */}
      {activeTab === 'radiology' && (() => {
        const ordered = Object.keys(orderedTests).filter(k => orderedTests[k] === 'Radiology');
        const unsent  = ordered.filter(k => !radSent.includes(k));
        const remove  = name => setOrderedTests(prev => { const n={...prev}; delete n[name]; return n; });
        return (
          <div>
            <div style={{ marginBottom:16 }}>
              <SearchableAdd
                options={radProcs.map(p => ({ label:`${p.procedureName} (${p.modality})`, value: p.procedureName }))}
                alreadyAdded={ordered}
                placeholder="Search radiology procedures to add…"
                accent="#7c3aed"
                onAdd={opt => {
                  const master = radProcs.find(p => p.procedureName === opt.value);
                  setOrderedTests(prev => ({ ...prev, [opt.value]:'Radiology' }));
                  setMeta(opt.value, {
                    priority: 'ROUTINE',
                    clinicalHistory: defaultNote,
                    modality: master?.modality || 'X-Ray',
                    contrastRequired: master?.contrastRequired || false,
                    preparationRequired: master?.preparationRequired || null,
                  });
                }} />
            </div>
            {ordered.length === 0
              ? <div style={{ background:'#f8fafc', border:'1px dashed #cbd5e1', borderRadius:10, padding:'48px 0', textAlign:'center', color:'#94a3b8', fontSize:13 }}>
                  Search and add radiology procedures above
                </div>
              : ordered.map(procedure => {
                  const m = meta(procedure);
                  const master = radProcs.find(p => p.procedureName === procedure);
                  const isSent = radSent.includes(procedure);
                  const selectedModality = m.modality || master?.modality || 'X-Ray';
                  return (
                    <div key={procedure} style={{ ...cardStyle, opacity: isSent ? 0.65 : 1 }}>
                      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:12 }}>
                        <div style={{ flex:1, marginRight:12 }}>
                          {/* Editable procedure name */}
                          <label style={lbl}>Procedure</label>
                          <input value={m.procedureName ?? procedure} disabled={isSent}
                            onChange={e => setMeta(procedure, { procedureName: e.target.value })}
                            style={{ ...inp, fontWeight:700, fontSize:14, marginBottom:4 }} />
                          <div style={{ color:'#7c3aed', fontSize:11 }}>Radiology · {selectedModality}</div>
                        </div>
                        <div style={{ display:'flex', alignItems:'center', gap:8, flexShrink:0 }}>
                          <PriorityBtns value={m.priority||'ROUTINE'} onChange={v => setMeta(procedure, { priority:v })} />
                          {!isSent && (
                            <button onClick={() => remove(procedure)}
                              style={{ background:'#fee2e2', border:'1px solid #fca5a5', color:'#dc2626',
                                borderRadius:6, width:28, height:28, cursor:'pointer', fontSize:15, lineHeight:1,
                                display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>×</button>
                          )}
                        </div>
                      </div>

                      {/* Modality — read-only badge */}
                      <label style={lbl}>Modality</label>
                      <div style={{ marginBottom:12 }}>
                        <span style={{ display:'inline-block', background:'#ede9fe', border:'1px solid #7c3aed',
                          color:'#7c3aed', padding:'4px 14px', borderRadius:6, fontSize:12, fontWeight:700 }}>
                          {selectedModality}
                        </span>
                      </div>

                      {/* Warnings */}
                      {(m.contrastRequired || master?.contrastRequired) && (
                        <div style={{ background:'#fee2e2', border:'1px solid #fca5a5', borderRadius:7, padding:'5px 10px', fontSize:11, color:'#dc2626', fontWeight:600, marginBottom:8, display:'flex', alignItems:'center', gap:4 }}>
                          <><AlertTriangle size={12} /> Contrast Required — check allergy &amp; renal function</>
                        </div>
                      )}
                      {(m.preparationRequired || master?.preparationRequired) && (
                        <div style={{ background:'#fef9c3', border:'1px solid #fde047', borderRadius:7, padding:'5px 10px', fontSize:11, color:'#ca8a04', fontWeight:600, marginBottom:8 }}>
                          Prep: {m.preparationRequired || master?.preparationRequired}
                        </div>
                      )}

                      <label style={lbl}>Clinical History / Indication</label>
                      <textarea rows={2} value={m.clinicalHistory ?? defaultNote} disabled={isSent}
                        onChange={e => setMeta(procedure, { clinicalHistory: e.target.value })}
                        style={{ ...inp, resize:'vertical' }} />
                      {isSent && <div style={{ color:'#7c3aed', fontSize:11, fontWeight:600, marginTop:6, display:'flex', alignItems:'center', gap:4 }}><><Check size={13} /> Sent to Radiology</></div>}
                    </div>
                  );
                })
            }
            {canOrderRad && unsent.length > 0 && (
              <div style={{ display:'flex', justifyContent:'flex-end', marginTop:8 }}>
                <button disabled={radSending} onClick={sendRadOrders}
                  style={{ background:'#7c3aed', border:'none', color:'#fff', padding:'11px 28px',
                    borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:700, opacity: radSending ? 0.6 : 1, display:'flex', alignItems:'center', gap:6 }}>
                  {radSending ? 'Sending…' : <><Check size={14} /> Send {unsent.length} Radiology Order{unsent.length > 1 ? 's' : ''}</>}
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* ══ PROCEDURES TAB ══ */}
      {activeTab === 'procedure' && (() => {
        const ordered = Object.keys(orderedTests).filter(k => orderedTests[k] === 'Procedures');
        const unsent  = ordered.filter(k => !labSent.includes(k));
        const remove  = name => setOrderedTests(prev => { const n={...prev}; delete n[name]; return n; });
        return (
          <div>
            <div style={{ marginBottom:16 }}>
              <SearchableAdd
                options={PROC_ITEMS}
                alreadyAdded={ordered}
                placeholder="Search procedures to add…"
                accent="#0891b2"
                onAdd={name => {
                  setOrderedTests(prev => ({ ...prev, [name]:'Procedures' }));
                  setMeta(name, { priority:'ROUTINE', clinicalNotes: defaultNote });
                }} />
            </div>
            {ordered.length === 0
              ? <div style={{ background:'#f8fafc', border:'1px dashed #cbd5e1', borderRadius:10, padding:'48px 0', textAlign:'center', color:'#94a3b8', fontSize:13 }}>
                  Search and add procedures above
                </div>
              : ordered.map(procName => {
                  const m = meta(procName);
                  const isSent = labSent.includes(procName);
                  return (
                    <div key={procName} style={{ ...cardStyle, opacity: isSent ? 0.65 : 1 }}>
                      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:12 }}>
                        <div style={{ flex:1, marginRight:12 }}>
                          <label style={lbl}>Procedure</label>
                          <input value={m.procedureName ?? procName} disabled={isSent}
                            onChange={e => setMeta(procName, { procedureName: e.target.value })}
                            style={{ ...inp, fontWeight:700, fontSize:14, marginBottom:4 }} />
                          <div style={{ color:'#0891b2', fontSize:11 }}>Procedure</div>
                        </div>
                        <div style={{ display:'flex', alignItems:'center', gap:8, flexShrink:0 }}>
                          <PriorityBtns value={m.priority||'ROUTINE'} onChange={v => setMeta(procName, { priority:v })} />
                          {!isSent && (
                            <button onClick={() => remove(procName)}
                              style={{ background:'#fee2e2', border:'1px solid #fca5a5', color:'#dc2626',
                                borderRadius:6, width:28, height:28, cursor:'pointer', fontSize:15, lineHeight:1,
                                display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>×</button>
                          )}
                        </div>
                      </div>
                      <label style={lbl}>Clinical Notes / Indication</label>
                      <textarea rows={2} value={m.clinicalNotes ?? defaultNote} disabled={isSent}
                        onChange={e => setMeta(procName, { clinicalNotes: e.target.value })}
                        style={{ ...inp, resize:'vertical' }} />
                      {isSent && <div style={{ color:'#0891b2', fontSize:11, fontWeight:600, marginTop:6, display:'flex', alignItems:'center', gap:4 }}><><Check size={13} /> Sent</></div>}
                    </div>
                  );
                })
            }
            {canOrderLab && unsent.length > 0 && (
              <div style={{ display:'flex', justifyContent:'flex-end', marginTop:8 }}>
                <button disabled={labSending} onClick={sendProcOrders}
                  style={{ background:'#0d9488', border:'none', color:'#fff', padding:'11px 28px',
                    borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:700, opacity: labSending ? 0.6 : 1, display:'flex', alignItems:'center', gap:6 }}>
                  {labSending ? 'Sending…' : <><Check size={14} /> Send {unsent.length} Procedure Order{unsent.length > 1 ? 's' : ''}</>}
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* Sent confirmations */}
      {labSent.length > 0 && (
        <div style={{ marginTop:16, background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:8, padding:12 }}>
          <div style={{ color:'#1e3a5f', fontSize:12, fontWeight:700, marginBottom:6, display:'flex', alignItems:'center', gap:4 }}><><Check size={13} /> Sent to Laboratory / Procedures</></div>
          <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
            {labSent.map(t => <span key={t} style={{ background:'#dbeafe', color:'#1e3a5f', padding:'3px 10px', borderRadius:12, fontSize:11, fontWeight:600 }}>{t}</span>)}
          </div>
        </div>
      )}
      {radSent.length > 0 && (
        <div style={{ marginTop:8, background:'#faf5ff', border:'1px solid #e9d5ff', borderRadius:8, padding:12 }}>
          <div style={{ color:'#7c3aed', fontSize:12, fontWeight:700, marginBottom:6, display:'flex', alignItems:'center', gap:4 }}><><Check size={13} /> Sent to Radiology</></div>
          <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
            {radSent.map(t => <span key={t} style={{ background:'#ede9fe', color:'#7c3aed', padding:'3px 10px', borderRadius:12, fontSize:11, fontWeight:600 }}>{t}</span>)}
          </div>
        </div>
      )}

      {/* Additional notes */}
      <div style={{ marginTop:16 }}>
        <label style={{ display:'block', color:'#374151', fontSize:12, marginBottom:5, fontWeight:500 }}>Additional Orders / Notes</label>
        <textarea rows={3} value={form.plan} placeholder="Any additional investigations or special instructions…"
          onChange={e => set('plan', e.target.value)}
          style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8,
            padding:'10px 12px', color:'#0f172a', fontSize:13, outline:'none', resize:'vertical',
            boxSizing:'border-box', fontFamily:'inherit', lineHeight:1.6 }} />
      </div>
    </div>
  );
}

const s = {
  page:         { display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' },
  topBar:       { display:'flex', alignItems:'center', gap:16, padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 },
  title:        { color:'#0f172a', fontSize:18, fontWeight:700, margin:'0 0 2px' },
  sub:          { color:'#64748b', fontSize:12, margin:0 },
  back:         { background:'none', border:'none', color:'#1e3a5f', cursor:'pointer', fontSize:14, padding:'0 0 4px', display:'block' },
  saveRow:      { display:'flex', gap:10, alignItems:'center' },
  savedMsg:     { color:'#16a34a', fontSize:13, fontWeight:600 },
  btnDraft:     { background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'9px 20px', borderRadius:8, cursor:'pointer', fontSize:14 },
  btnComplete:  { background:'#1e3a5f', border:'none', color:'#fff', padding:'9px 20px', borderRadius:8, cursor:'pointer', fontSize:14, fontWeight:700 },
  btnRefresh:   { background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 16px', borderRadius:8, cursor:'pointer', fontSize:14 },

  patientBanner:{ background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:12, padding:'16px 20px',
                  display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:12,
                  boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  patientLeft:  { display:'flex', gap:14, alignItems:'flex-start' },
  avatar:       { width:48, height:48, borderRadius:24, background:'#dbeafe', color:'#1e3a5f',
                  display:'flex', alignItems:'center', justifyContent:'center', fontSize:18, fontWeight:700, flexShrink:0 },
  patientName:  { color:'#0f172a', fontSize:18, fontWeight:700, marginBottom:6 },
  patientMeta:  { display:'flex', gap:6, flexWrap:'wrap' },
  patientRight: { textAlign:'right' },
  infoLine:     { color:'#64748b', fontSize:13, marginBottom:3 },

  vitalsStrip:  { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:'10px 16px',
                  display:'flex', gap:8, alignItems:'center', flexWrap:'wrap', marginBottom:12 },
  vitalsLabel:  { color:'#64748b', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:0.5, marginRight:4 },
  complaint:    { color:'#1e293b', fontSize:12, marginLeft:4 },
  riskTag:      { padding:'3px 10px', borderRadius:8, fontSize:12, fontWeight:700 },

  tabRow:       { display:'flex', borderBottom:'1px solid #e2e8f0', marginBottom:16 },
  tabBtn:       { background:'none', border:'none', padding:'10px 20px', cursor:'pointer', fontSize:14, fontWeight:600, transition:'color .15s' },
  tabContent:   { minWidth:0 },

  tabGrid:      { display:'grid', gridTemplateColumns:'1fr 300px', gap:16 },
  col2:         { display:'flex', flexDirection:'column' },
  singleCol:    { },
  row2:         { display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 },

  historyPanel: { background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:10, padding:16, overflowY:'auto', maxHeight:600 },
  historyTitle: { color:'#0f172a', fontSize:14, fontWeight:700, marginBottom:12, paddingBottom:8, borderBottom:'1px solid #e2e8f0' },
  historyEmpty: { color:'#64748b', fontSize:13, textAlign:'center', padding:24 },
  historyCard:  { background:'#f8fafc', borderRadius:8, padding:12, marginBottom:10, border:'1px solid #e2e8f0' },
  historyCardTop:{ display:'flex', justifyContent:'space-between', marginBottom:4 },
  historyDate:  { color:'#1e3a5f', fontSize:12, fontWeight:600 },
  historyStatus:{ fontSize:11, fontWeight:600 },
  historyDx:    { color:'#0f172a', fontSize:13, fontWeight:600, marginBottom:2 },
  historyIcd:   { color:'#1e3a5f', fontSize:11, fontFamily:'monospace', marginBottom:4 },
  historyComplaint:{ color:'#64748b', fontSize:12, marginBottom:4 },
  historyRx:    { color:'#16a34a', fontSize:12 },

  label:        { display:'block', color:'#374151', fontSize:12, marginBottom:5, fontWeight:500 },
  input:        { width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8,
                  padding:'10px 12px', color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' },
  textarea:     { width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8,
                  padding:'10px 12px', color:'#0f172a', fontSize:13, outline:'none', resize:'vertical',
                  boxSizing:'border-box', fontFamily:'inherit', lineHeight:1.6 },

  tableWrap:    { background:'#ffffff', borderRadius:12, overflow:'auto', border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  table:        { width:'100%', borderCollapse:'collapse' },
  th:           { padding:'12px 16px', textAlign:'left', background:'#f8fafc', color:'#374151', fontSize:11, fontWeight:600,
                  textTransform:'uppercase', letterSpacing:'0.05em', borderBottom:'1px solid #e2e8f0' },
  tr:           { borderBottom:'1px solid #f1f5f9' },
  td:           { padding:'12px 16px', color:'#1e293b', fontSize:14, verticalAlign:'middle' },
  empty:        { textAlign:'center', color:'#64748b', padding:40, fontSize:14 },
  btnConsult:   { background:'#1e3a5f', color:'#fff', border:'none', borderRadius:8, padding:'7px 16px', fontSize:13, fontWeight:600, cursor:'pointer' },
  btnView:      { background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius:8, padding:'7px 16px', fontSize:13, cursor:'pointer' },
  quickBtn:     { display:'block', width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', color:'#1e293b',
                  padding:'8px 12px', borderRadius:6, cursor:'pointer', fontSize:13, marginBottom:8, textAlign:'left' },
};
