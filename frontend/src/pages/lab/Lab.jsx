import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { RefreshCw, ArrowLeft, Sparkles, Check, ChevronRight, AlertTriangle } from 'lucide-react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import FilterPanel from '../../components/common/FilterPanel';

// ── AI helpers ────────────────────────────────────────────────────────────────
async function callAI(prompt) {
  const { data } = await api.post('/ai/suggest', { prompt });
  return data.text || '';
}

const STATUS_FLOW = [
  { key: 'ORDERED',            label: 'Ordered',           color: '#1e3a5f', bg: '#dbeafe' },
  { key: 'COLLECTION_PENDING', label: 'Collection Pending',color: '#0369a1', bg: '#e0f2fe' },
  { key: 'COLLECTED',          label: 'Collected',         color: '#0891b2', bg: '#cffafe' },
  { key: 'RECEIVED',           label: 'Received',          color: '#ca8a04', bg: '#fef9c3' },
  { key: 'RESULT_ENTERED',     label: 'Result Entered',    color: '#16a34a', bg: '#dcfce7' },
  { key: 'VERIFIED',           label: 'Verified',          color: '#15803d', bg: '#f0fdf4' },
  { key: 'VALIDATED',          label: 'Validated',         color: '#0f766e', bg: '#ccfbf1' },
  { key: 'APPROVED',           label: 'Approved',          color: '#1e3a5f', bg: '#dbeafe' },
  { key: 'RELEASED',           label: 'Released',          color: '#475569', bg: '#f1f5f9' },
];

const TEST_CATALOG = {
  'Haematology':    ['Complete Blood Count (CBC)', 'Haemoglobin', 'Platelet Count', 'ESR', 'Peripheral Blood Smear', 'PT / INR', 'APTT'],
  'Biochemistry':   ['Blood Glucose (Fasting)', 'Blood Glucose (PP)', 'HbA1c', 'Serum Creatinine', 'Blood Urea Nitrogen', 'Uric Acid', 'Serum Sodium', 'Serum Potassium', 'Total Protein', 'Serum Albumin'],
  'Liver Function': ['Total Bilirubin', 'Direct Bilirubin', 'SGOT (AST)', 'SGPT (ALT)', 'Alkaline Phosphatase', 'Gamma GT', 'LFT Panel'],
  'Renal Function': ['Serum Creatinine', 'Blood Urea', 'eGFR', 'KFT Panel', 'Urine Routine & Microscopy'],
  'Lipid Profile':  ['Total Cholesterol', 'Triglycerides', 'HDL Cholesterol', 'LDL Cholesterol', 'VLDL', 'Lipid Profile Panel'],
  'Thyroid':        ['TSH', 'T3 (Total)', 'T4 (Total)', 'Free T3', 'Free T4', 'Thyroid Panel'],
  'Cardiac':        ['Troponin I', 'Troponin T', 'CK-MB', 'LDH', 'Cardiac Panel'],
  'Immunology':     ['CRP', 'RA Factor', 'ANA', 'Widal Test', 'Dengue NS1 Antigen', 'Dengue IgM / IgG'],
  'Microbiology':   ['Blood Culture & Sensitivity', 'Urine Culture & Sensitivity', 'Sputum Culture', 'AFB Smear'],
  'Vitamins':       ['Vitamin D (25-OH)', 'Vitamin B12', 'Folic Acid', 'Ferritin', 'Serum Iron'],
};

const SAMPLE_TYPES = ['Venous Blood (EDTA)', 'Venous Blood (Plain)', 'Venous Blood (Fluoride)', 'Venous Blood (Citrate)', 'Urine (Spot)', 'Urine (24h)', 'Stool', 'Sputum', 'Swab', 'CSF'];

const REF_RANGES = {
  'Complete Blood Count (CBC)': 'WBC: 4-11 ×10³/µL | RBC: M 4.5-5.5, F 4.0-5.0 | Hgb: M 13-17, F 12-15 g/dL | Plt: 150-400 ×10³/µL',
  'Haemoglobin': 'M: 13-17 g/dL | F: 12-15 g/dL',
  'Blood Glucose (Fasting)': '70-100 mg/dL',
  'HbA1c': '<5.7% Normal | 5.7-6.4% Pre-diabetic | ≥6.5% Diabetic',
  'Total Bilirubin': '0.2-1.2 mg/dL',
  'SGOT (AST)': 'M: 10-40 U/L | F: 9-32 U/L',
  'SGPT (ALT)': 'M: 7-56 U/L | F: 7-35 U/L',
  'Serum Creatinine': 'M: 0.7-1.3 mg/dL | F: 0.6-1.1 mg/dL',
  'Serum Potassium': '3.5-5.0 mEq/L',
  'Serum Sodium': '135-145 mEq/L',
  'Platelet Count': '150-400 ×10³/µL',
  'TSH': '0.4-4.0 mIU/L',
  'Troponin I': '<0.04 ng/mL',
  'Total Cholesterol': '<200 mg/dL',
  'Vitamin D (25-OH)': '30-100 ng/mL',
  'Vitamin B12': '200-900 pg/mL',
  'CRP': '<10 mg/L',
  'ESR': 'M: 0-15 mm/hr | F: 0-20 mm/hr',
};

const CRITICAL_THRESHOLDS = {
  'Serum Potassium':         { low: 2.5,  high: 6.0,  unit: 'mEq/L',   message: 'Critical Potassium — Risk of cardiac arrhythmia' },
  'Haemoglobin':             { low: 5.0,  high: null,  unit: 'g/dL',    message: 'Critical low Haemoglobin — Possible transfusion required' },
  'Troponin I':              { positiveKeywords: ['positive','elevated','>0.04'], message: 'Elevated Troponin — Possible acute MI. Immediate cardiology review.' },
  'Blood Glucose (Fasting)': { low: 40,   high: 500,  unit: 'mg/dL',   message: 'Critical blood glucose — Immediate intervention required' },
  'Serum Sodium':            { low: 120,  high: 160,  unit: 'mEq/L',   message: 'Critical Sodium — Risk of seizure / cerebral oedema' },
  'Serum Creatinine':        { low: null, high: 10,   unit: 'mg/dL',   message: 'Critical Creatinine — Possible acute kidney injury' },
  'Platelet Count':          { low: 20,   high: null,  unit: '×10³/µL', message: 'Critical Thrombocytopenia — Bleeding risk' },
  'TSH':                     { low: 0.01, high: 100,  unit: 'mIU/L',   message: 'Critical TSH — Severe thyroid dysfunction' },
};

function detectCritical(testName, resultText) {
  if (!testName || !resultText) return null;
  const threshold = CRITICAL_THRESHOLDS[testName];
  if (!threshold) return null;
  if (threshold.positiveKeywords) {
    const lower = resultText.toLowerCase();
    if (threshold.positiveKeywords.some(k => lower.includes(k)))
      return { type: 'POSITIVE', message: threshold.message };
    return null;
  }
  const match = resultText.match(/[\d.]+/);
  if (!match) return null;
  const val = parseFloat(match[0]);
  if (threshold.low !== null && val < threshold.low)
    return { type: 'LOW', value: val, threshold: threshold.low, unit: threshold.unit, message: threshold.message };
  if (threshold.high !== null && val > threshold.high)
    return { type: 'HIGH', value: val, threshold: threshold.high, unit: threshold.unit, message: threshold.message };
  return null;
}

const statusInfo = (key) => STATUS_FLOW.find(s => s.key === key) || { key, label: key?.replace(/_/g,' ') || 'Unknown', color:'#64748b', bg:'#f1f5f9' };

const emptyForm = () => ({
  patientId: '', patientName: '', doctorId: '',
  testCategory: '', testName: '', priority: 'ROUTINE', clinicalNotes: '',
  sampleType: '', collectionDate: '', collectedBy: '',
  result: '', unit: '', referenceRange: '', remarks: '',
});

export default function Lab() {
  const { user } = useAuth();
  const location = useLocation();
  const canVerify   = user?.role === 'ADMIN' || user?.role === 'LAB_TECHNICIAN';
  const canValidate = user?.role === 'ADMIN' || user?.role === 'DOCTOR';
  const canApprove  = user?.role === 'ADMIN' || user?.role === 'DOCTOR';

  const [orders, setOrders]       = useState([]);
  const [loading, setLoading]     = useState(false);
  const [view, setView]           = useState('list');
  const [patientView, setPatientView] = useState(null); // grouped patient orders panel
  const [selected, setSelected]   = useState(null);
  const [form, setForm]           = useState(emptyForm());
  const [saving, setSaving]       = useState(false);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [patients, setPatients]   = useState([]);
  const [doctors, setDoctors]     = useState([]);
  const [patSearch, setPatSearch] = useState('');
  const [docSearch, setDocSearch] = useState('');
  const [patOpen, setPatOpen]     = useState(false);
  const [docOpen, setDocOpen]     = useState(false);
  const [activeSection, setActiveSection] = useState('order');
  const [criticalAlert, setCriticalAlert] = useState(null);
  const [criticalAck, setCriticalAck]     = useState({});

  const [aiResult, setAiResult]     = useState(null);
  const [aiLoading, setAiLoading]   = useState(false);
  const [aiError, setAiError]       = useState('');

  const [verifyModal, setVerifyModal] = useState(false);
  const [verifyForm, setVerifyForm]   = useState({ technician: '', techNotes: '' });

  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const buildParams = (from, to) => {
    const params = [];
    if (from) params.push(`from=${from}`);
    if (to)   params.push(`to=${to}`);
    return params.length ? '?' + params.join('&') : '';
  };

  const load = useCallback(async (from = '', to = '') => {
    setLoading(true);
    try {
      const res = await api.get('/lab/orders' + buildParams(from, to));
      setOrders(Array.isArray(res.data) ? res.data : []);
    } catch { setOrders([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Auto-open order when navigated from a notification
  useEffect(() => {
    const openOrderId = location.state?.openOrderId;
    if (!openOrderId || orders.length === 0) return;
    const target = orders.find(o => o.id === openOrderId);
    if (target) openDetail(target);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, location.state?.openOrderId]);

  useEffect(() => {
    api.get('/patients').then(r => setPatients(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    api.get('/doctors').then(r => setDoctors(Array.isArray(r.data) ? r.data : [])).catch(() => {});
  }, []);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const filteredPats = patients.filter(p =>
    patSearch.length > 1 && (
      `${p.firstName} ${p.lastName}`.toLowerCase().includes(patSearch.toLowerCase()) ||
      (p.mrn || '').toLowerCase().includes(patSearch.toLowerCase())
    )
  ).slice(0, 8);

  const filteredDocs = doctors.filter(d =>
    docSearch.length > 0 && (
      `${d.firstName} ${d.lastName}`.toLowerCase().includes(docSearch.toLowerCase()) ||
      (d.specialization || '').toLowerCase().includes(docSearch.toLowerCase())
    )
  ).slice(0, 6);

  // ── Auto-status from action ────────────────────────────────────────────────

  const saveOrder = async (overrideStatus) => {
    if (!selected && (!form.patientId || !form.testName)) {
      alert('Patient and Test Name required.');
      return;
    }
    setSaving(true);
    try {
      const RESULT_ELIGIBLE = ['COLLECTED','RECEIVED','PROCESSING'];
      const SAMPLE_ELIGIBLE = ['ORDERED','COLLECTION_PENDING'];
      let autoStatus = overrideStatus;
      if (!autoStatus && selected) {
        if (activeSection === 'sample' && form.sampleType && form.collectedBy
            && SAMPLE_ELIGIBLE.includes(selected.status)) {
          autoStatus = 'COLLECTED';
        } else if (activeSection === 'result' && form.result
            && RESULT_ELIGIBLE.includes(selected.status)) {
          autoStatus = 'RESULT_ENTERED';
        }
        // If already VERIFIED or beyond, save only the field values — no status change
      }

      const payload = {
        patientId:     form.patientId || selected?.patient?.id,
        doctorId:      form.doctorId  || selected?.doctor?.id,
        testCategory:  form.testCategory,
        testName:      form.testName,
        priority:      form.priority,
        clinicalNotes: form.clinicalNotes,
        sampleType:    form.sampleType,
        collectionDate:form.collectionDate || undefined,
        collectedBy:   form.collectedBy,
        result:        form.result,
        unit:          form.unit,
        referenceRange:form.referenceRange,
        remarks:       form.remarks,
        ...(autoStatus ? { status: autoStatus } : {}),
      };

      let res;
      if (selected) {
        res = await api.put(`/lab/orders/${selected.id}`, payload);
      } else {
        res = await api.post('/lab/orders', payload);
      }

      // Critical value detection on result save
      if (autoStatus === 'RESULT_ENTERED' || activeSection === 'result') {
        const testName = form.testName || selected?.testName;
        const crit = detectCritical(testName, form.result);
        if (crit) {
          setCriticalAlert({ critical: crit, order: res.data });
          await api.put(`/lab/orders/${res.data.id}`, {
            isCritical: true,
            criticalMessage: crit.message,
          }).catch(() => {});
        }
      }

      await load();
      if (selected) {
        openDetail(res.data);
      } else {
        openDetail(res.data);
      }
    } catch (e) {
      alert('Save failed: ' + (e.response?.data || e.message));
    } finally {
      setSaving(false);
    }
  };

  const approveResult = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username || 'Doctor';
      const res = await api.post(`/lab/orders/${selected.id}/approve`, { approvedBy: name });
      await load();
      openDetail(res.data);
    } catch (e) { alert('Failed: ' + e.message); }
    finally { setSaving(false); }
  };

  const verifyResult = async () => {
    if (!selected || !verifyForm.technician.trim()) return;
    setSaving(true);
    try {
      const res = await api.post(`/lab/orders/${selected.id}/verify`, {
        technician: verifyForm.technician.trim(),
        techNotes:  verifyForm.techNotes.trim() || null,
      });
      setVerifyModal(false);
      setVerifyForm({ technician: '', techNotes: '' });
      await load();
      openDetail(res.data);
    } catch (e) { alert('Verify failed: ' + e.message); }
    finally { setSaving(false); }
  };

  const printAndDeliver = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await api.put(`/lab/orders/${selected.id}`, { status: 'RELEASED' });
      await load();
      openDetail(res.data);
      printReport(res.data);
    } catch (e) { alert('Failed: ' + e.message); }
    finally { setSaving(false); }
  };

  const printReport = (order) => {
    const o = order || selected;
    const w = window.open('', '_blank');
    w.document.write(`<html><head><title>Lab Report — ${o?.orderNumber}</title>
    <style>body{font-family:Georgia,serif;padding:40px;color:#1a1a1a;font-size:13px;line-height:1.7}
    h2{margin:0 0 4px}hr{border:1px solid #1a1a1a;margin:10px 0}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}
    .label{font-size:10px;color:#666;text-transform:uppercase;margin-bottom:2px}
    .val{font-weight:600}.result{font-size:16px;font-family:monospace;white-space:pre-wrap}
    .refrange{background:#f9fafb;border:1px solid #e5e7eb;border-radius:4px;padding:8px;margin:8px 0;font-size:11px}
    .footer{margin-top:24px;display:flex;justify-content:flex-end}
    .sig{text-align:center;border-top:1px solid #1a1a1a;padding-top:4px;min-width:140px;font-size:11px}
    .badge{display:inline-block;background:#fee2e2;color:#b91c1c;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700}
    </style></head><body>
    <h2>Joe HIS — Laboratory Report</h2>
    <div style="font-size:11px;color:#666">Test Report · ${new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'})}</div>
    <hr/>
    <div class="grid">
      <div><div class="label">Order Number</div><div class="val" style="font-family:monospace">${o?.orderNumber}</div></div>
      <div><div class="label">Patient</div><div class="val">${o?.patient?.firstName} ${o?.patient?.lastName}</div></div>
      <div><div class="label">MRN</div><div class="val">${o?.patient?.mrn}</div></div>
      <div><div class="label">Doctor</div><div class="val">${o?.doctor ? 'Dr. ' + o.doctor.firstName + ' ' + o.doctor.lastName : '—'}</div></div>
      <div><div class="label">Priority</div><div class="val">${o?.priority}</div></div>
    </div>
    <hr/>
    <div><div class="label">Test</div><div class="val" style="font-size:15px">${o?.testName} ${o?.testCategory ? '(' + o.testCategory + ')' : ''}</div></div>
    ${o?.isCritical ? '<div class="badge" style="margin:8px 0">! CRITICAL VALUE</div>' : ''}
    <div style="margin:14px 0">
      <div class="label">Result</div>
      <div class="result">${form.result || o?.result || '—'}</div>
      ${o?.unit ? '<div style="font-size:11px;color:#666;margin-top:4px">Unit: ' + o.unit + '</div>' : ''}
    </div>
    ${o?.referenceRange ? '<div class="refrange"><strong>Reference Range:</strong> ' + o.referenceRange + '</div>' : ''}
    ${o?.remarks ? '<div><div class="label">Remarks</div><div>' + o.remarks + '</div></div>' : ''}
    <hr/>
    <div class="grid" style="font-size:11px;color:#555">
      <div><div class="label">Collected By</div>${o?.collectedBy || '—'}</div>
      <div><div class="label">Sample Type</div>${o?.sampleType || '—'}</div>
    </div>
    <div class="footer"><div class="sig">Authorized Signatory<br/><span style="color:#666">Lab Pathologist</span></div></div>
    <div style="text-align:center;font-size:10px;color:#aaa;margin-top:16px">Generated by Joe HIS · Confidential Medical Report</div>
    </body></html>`);
    w.document.close();
    setTimeout(() => w.print(), 300);
  };

  const openNew = () => {
    setSelected(null); setForm(emptyForm()); setPatSearch(''); setDocSearch('');
    setActiveSection('order'); setView('new');
  };

  const openDetail = (order) => {
    setSelected(order);
    setForm({
      patientId:     order.patient?.id || '',
      patientName:   order.patient ? `${order.patient.firstName} ${order.patient.lastName}` : '',
      doctorId:      order.doctor?.id || '',
      testCategory:  order.testCategory || '',
      testName:      order.testName || '',
      priority:      order.priority || 'ROUTINE',
      clinicalNotes: order.clinicalNotes || '',
      sampleType:    order.sampleType || '',
      collectionDate:order.collectionDate ? order.collectionDate.slice(0,16) : '',
      collectedBy:   order.collectedBy || '',
      result:        order.result || '',
      unit:          order.unit || '',
      referenceRange:order.referenceRange || '',
      remarks:       order.remarks || '',
    });
    setPatSearch(order.patient ? `${order.patient.firstName} ${order.patient.lastName}` : '');
    setDocSearch(order.doctor ? `Dr. ${order.doctor.firstName} ${order.doctor.lastName}` : '');
    // Show the relevant section for current status
    if (['ORDERED','COLLECTION_PENDING'].includes(order.status)) setActiveSection('order');
    else if (['COLLECTED','RECEIVED'].includes(order.status)) setActiveSection('sample');
    else setActiveSection('result');
    setView('detail');
    setAiResult(null); setAiError('');
  };

  const interpretResult = async () => {
    const result  = form.result || selected?.result;
    const test    = selected?.testName || form.testName;
    const patient = selected?.patient;
    if (!result || !test) { setAiError('Enter result values first.'); return; }
    setAiLoading(true); setAiError(''); setAiResult(null);
    const age = patient?.dateOfBirth
      ? Math.floor((Date.now() - new Date(patient.dateOfBirth)) / 31557600000) : '?';
    const prompt = `You are a clinical laboratory AI assistant. Interpret the following lab result and provide a structured clinical report.

PATIENT: Age ${age} years, Gender: ${patient?.gender || 'Unknown'}, Blood Group: ${patient?.bloodGroup || 'Unknown'}
TEST: ${test} (Category: ${selected?.testCategory || 'Laboratory'})
PRIORITY: ${selected?.priority || 'ROUTINE'}
RESULT VALUES:
${result}
${form.referenceRange ? `REFERENCE RANGE: ${form.referenceRange}` : REF_RANGES[test] ? `REFERENCE RANGE: ${REF_RANGES[test]}` : ''}
${selected?.clinicalNotes ? `CLINICAL CONTEXT: ${selected.clinicalNotes}` : ''}

Respond ONLY with this JSON — no markdown, no text outside JSON:
{
  "interpretation": "One clear sentence summarizing if result is normal, mildly abnormal, or critically abnormal",
  "status": "NORMAL or ABNORMAL or CRITICAL",
  "unit": "Standard SI or conventional unit for this test (e.g. mg/dL, g/dL, ×10³/µL, IU/L, mmol/L). Empty string if not applicable.",
  "referenceRange": "Standard adult reference range for this test (e.g. 70-100 mg/dL, 13.5-17.5 g/dL). Adjust for patient age/gender if relevant.",
  "remarks": "Concise clinical interpretation suitable for the lab report remarks field — 1-2 sentences max",
  "abnormalValues": ["List each out-of-range value with its significance"],
  "clinicalSignificance": "What these findings mean clinically in 2-3 sentences",
  "possibleCauses": ["Most likely cause 1", "Possible cause 2", "Possible cause 3"],
  "recommendations": ["Specific action 1", "Specific action 2", "Specific action 3"],
  "urgency": "ROUTINE or URGENT or IMMEDIATE",
  "followUpTests": ["Suggested follow-up test 1", "Suggested follow-up test 2"],
  "patientAdvice": "Brief patient-friendly explanation and advice"
}`;
    try {
      const text = await callAI(prompt);
      const clean = text.replace(/```json\n?|\n?```/g, '').trim();
      const parsed = JSON.parse(clean);
      setAiResult(parsed);
      // Auto-fill fields — only fill if field is currently empty
      if (parsed.unit         && !form.unit)           set('unit', parsed.unit);
      if (parsed.referenceRange && !form.referenceRange) set('referenceRange', parsed.referenceRange);
      if (parsed.remarks      && !form.remarks)         set('remarks', parsed.remarks);
    } catch (e) {
      setAiError('AI interpretation failed. ' + (e.message || ''));
    } finally {
      setAiLoading(false);
    }
  };

  const filtered = orders.filter(o => {
    // Exclude orders that were incorrectly routed to lab with Radiology category
    if (o.testCategory === 'Radiology') return false;
    if (filterStatus !== 'ALL' && o.status !== filterStatus) return false;
    if (search) {
      const q = search.toLowerCase();
      const name       = `${o.patient?.firstName || ''} ${o.patient?.lastName || ''}`.toLowerCase();
      const mrn        = (o.patient?.mrn || '').toLowerCase();
      const test       = (o.testName || '').toLowerCase();
      const num        = (o.orderNumber || '').toLowerCase();
      const category   = (o.testCategory || '').toLowerCase();
      const priority   = (o.priority || '').toLowerCase();
      const status     = (o.status || '').toLowerCase();
      const doctor     = `${o.doctor?.firstName || ''} ${o.doctor?.lastName || ''}`.toLowerCase();
      const collectedBy   = (o.collectedBy || '').toLowerCase();
      const technician    = (o.technician || '').toLowerCase();
      const barcode       = (o.barcode || '').toLowerCase();
      const specimenNumber = (o.specimenNumber || '').toLowerCase();
      if (!name.includes(q) && !mrn.includes(q) && !test.includes(q) && !num.includes(q) &&
          !category.includes(q) && !priority.includes(q) && !status.includes(q) &&
          !doctor.includes(q) && !collectedBy.includes(q) && !technician.includes(q) &&
          !barcode.includes(q) && !specimenNumber.includes(q)) return false;
    }
    return true;
  });

  // ── Save button label ──────────────────────────────────────────────────────
  const LOCKED_STATUSES = ['VERIFIED','VALIDATED','APPROVED','RELEASED'];
  const saveLabel = () => {
    if (saving) return 'Saving…';
    if (!selected) return 'Create Order';
    if (activeSection === 'sample' && form.sampleType && form.collectedBy) return 'Confirm Collection';
    if (activeSection === 'result' && form.result) return 'Save Result';
    return 'Save';
  };

  const validateResult = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username || 'Doctor';
      const res = await api.post(`/lab/orders/${selected.id}/validate`, { pathologist: name });
      await load();
      openDetail(res.data);
    } catch (e) { alert('Validate failed: ' + e.message); }
    finally { setSaving(false); }
  };

  // ── LIST VIEW ──────────────────────────────────────────────────────────────
  if (view === 'list') return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' }}>

      {/* Top bar */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
        padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0, gap:12 }}>
        <div style={{ flexShrink:0 }}>
          <h2 style={s.title}>Laboratory</h2>
          <p style={s.sub}>Lab order management</p>
        </div>
        <div style={{ position:'relative', flex:'1 1 0', maxWidth:340, minWidth:180 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round"
            style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', pointerEvents:'none' }}>
            <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
          </svg>
          <input
            placeholder="Search orders, patients, tests…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0',
                     borderRadius:8, padding:'8px 12px 8px 32px',
                     color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' }}
          />
        </div>
        <div style={{ display:'flex', gap:10, alignItems:'center', marginLeft:'auto' }}>
          <button onClick={load} style={{ ...s.btnRefresh, display:'flex', alignItems:'center', gap:6 }} disabled={loading}>{loading ? '…' : <><RefreshCw size={14} /> Refresh</>}</button>
          <FilterPanel
            filters={{ search, fromDate, toDate, status: filterStatus }}
            onApply={f => {
              setSearch(f.search || '');
              setFromDate(f.fromDate || '');
              setToDate(f.toDate || '');
              setFilterStatus(f.status || 'ALL');
              load(f.fromDate || '', f.toDate || '');
            }}
            onReset={() => {
              setSearch(''); setFromDate(''); setToDate(''); setFilterStatus('ALL');
              load('', '');
            }}
            statusOptions={STATUS_FLOW.map(sf => ({ value: sf.key, label: sf.label }))}
          />
          <button onClick={openNew} style={s.btnPrimary}>+ New Order</button>
        </div>
      </div>

      {/* Stats strip */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, padding:'12px 20px', flexShrink:0 }}>
        {[
          { label:'Total Orders',   value: orders.length,                                                                color:'#3b82f6', bg:'#eff6ff',
            icon:<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/></svg> },
          { label:'Pending / In Progress', value: orders.filter(o => ['ORDERED','COLLECTION_PENDING','COLLECTED','RECEIVED','RESULT_ENTERED'].includes(o.status)).length, color:'#d97706', bg:'#fffbeb',
            icon:<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg> },
          { label:'Verified / Approved', value: orders.filter(o => ['VERIFIED','VALIDATED','APPROVED'].includes(o.status)).length, color:'#15803d', bg:'#f0fdf4',
            icon:<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="20,6 9,17 4,12"/></svg> },
          { label:'Released Today', value: orders.filter(o => o.status === 'RELEASED' && o.updatedDate?.startsWith(new Date().toISOString().slice(0,10))).length, color:'#475569', bg:'#f1f5f9',
            icon:<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/></svg> },
        ].map(st => (
          <div key={st.label} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:'14px 16px', display:'flex', alignItems:'center', gap:12 }}>
            <div style={{ width:36, height:36, borderRadius:10, background:st.bg, display:'flex', alignItems:'center', justifyContent:'center', color:st.color, flexShrink:0 }}>{st.icon}</div>
            <div>
              <div style={{ color:'#64748b', fontSize:11 }}>{st.label}</div>
              <div style={{ color:st.color, fontSize:22, fontWeight:700, lineHeight:1.2 }}>{st.value}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Scrollable content */}
      <div style={{ flex:1, overflowY:'auto', padding:'0 20px 20px' }}>
      {/* ── Patient-grouped list ── */}
      {(() => {
        // Group filtered orders by patient id
        const groups = [];
        const seen = {};
        filtered.forEach(o => {
          const pid = o.patient?.id ?? 'unknown';
          if (!seen[pid]) {
            seen[pid] = { patient: o.patient, doctor: o.doctor, orders: [] };
            groups.push(seen[pid]);
          }
          seen[pid].orders.push(o);
        });

        const PRIO_RANK = { STAT: 0, URGENT: 1, ROUTINE: 2 };
        const STATUS_RANK = {
          ORDERED:0, COLLECTION_PENDING:1, COLLECTED:2, RECEIVED:3,
          RESULT_ENTERED:4, PROCESSING:5, VERIFIED:6, VALIDATED:7, APPROVED:8, RELEASED:9,
        };

        return (
          <>
            <div style={{ background:'#fff', borderRadius:12, overflow:'auto', border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
              <table style={{ width:'100%', borderCollapse:'collapse', minWidth:700 }}>
                <thead>
                  <tr>
                    {['Patient','Doctor','Orders','Priority','Status','Action'].map(h => (
                      <th key={h} style={s.th}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groups.length === 0
                    ? <tr><td colSpan={6} style={{ textAlign:'center', color:'#64748b', padding:48 }}>
                        {loading ? 'Loading…' : 'No orders found.'}
                      </td></tr>
                    : groups.map(g => {
                      // Worst (lowest rank) status and priority across group
                      const worstStatus   = g.orders.reduce((w, o) =>
                        (STATUS_RANK[o.status] ?? 99) < (STATUS_RANK[w] ?? 99) ? o.status : w,
                        g.orders[0].status);
                      const worstPriority = g.orders.reduce((w, o) =>
                        (PRIO_RANK[o.priority] ?? 99) < (PRIO_RANK[w] ?? 99) ? o.priority : w,
                        g.orders[0].priority);
                      const si = statusInfo(worstStatus);
                      const hasCritical = g.orders.some(o =>
                        (o.result && detectCritical(o.testName, o.result)) || o.isCritical);
                      const isOpen = patientView?.patient?.id === g.patient?.id;

                      return (
                        <tr key={g.patient?.id ?? g.patient?.mrn}
                          style={{ borderBottom:'1px solid #f1f5f9', background: isOpen ? '#eff6ff' : 'transparent' }}
                          onMouseEnter={e => { if (!isOpen) e.currentTarget.style.background='#f8fafc'; }}
                          onMouseLeave={e => { if (!isOpen) e.currentTarget.style.background='transparent'; }}>
                          <td style={s.td}>
                            <div style={{ fontWeight:700, color:'#0f172a' }}>{g.patient?.firstName} {g.patient?.lastName}</div>
                            <div style={{ color:'#64748b', fontSize:11, fontFamily:'monospace' }}>{g.patient?.mrn}</div>
                          </td>
                          <td style={{ ...s.td, color:'#64748b', fontSize:12 }}>{g.doctor ? `Dr. ${g.doctor.firstName} ${g.doctor.lastName}` : '—'}</td>
                          <td style={s.td}>
                            <span style={{ background:'#dbeafe', color:'#1e3a5f', borderRadius:12, padding:'2px 9px', fontSize:12, fontWeight:700 }}>
                              {g.orders.length} test{g.orders.length !== 1 ? 's' : ''}
                            </span>
                            {hasCritical && (
                              <span style={{ marginLeft:6, background:'#fee2e2', color:'#dc2626', borderRadius:12, padding:'2px 7px', fontSize:10, fontWeight:700 }}>
                                CRITICAL
                              </span>
                            )}
                          </td>
                          <td style={s.td}>
                            <span style={{ padding:'2px 7px', borderRadius:12, fontSize:10, fontWeight:700,
                              background: worstPriority==='STAT'?'#fee2e2':worstPriority==='URGENT'?'#fef3c7':'#f1f5f9',
                              color: worstPriority==='STAT'?'#dc2626':worstPriority==='URGENT'?'#d97706':'#64748b' }}>
                              {worstPriority}
                            </span>
                          </td>
                          <td style={s.td}>
                            <span style={{ padding:'3px 9px', borderRadius:20, fontSize:11, fontWeight:600,
                              background:si.bg, color:si.color, whiteSpace:'nowrap' }}>
                              {si.label}
                            </span>
                          </td>
                          <td style={s.td}>
                            <button
                              onClick={() => setPatientView(isOpen ? null : g)}
                              style={{ background: isOpen ? '#1e3a5f' : '#dbeafe', border:'none',
                                color: isOpen ? '#fff' : '#1e3a5f',
                                borderRadius:6, padding:'5px 12px', fontSize:12, cursor:'pointer', fontWeight:600 }}>
                              {isOpen ? 'Close' : 'Open'}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  }
                </tbody>
              </table>
            </div>

            {/* ── Patient orders panel (inline, below the row) ── */}
            {patientView && (
              <div style={{ background:'#fff', borderRadius:12, border:'1px solid #bfdbfe',
                boxShadow:'0 4px 12px rgba(29,78,216,0.08)', marginTop:2, overflow:'hidden' }}>
                <div style={{ background:'#1e3a5f', padding:'12px 20px', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                  <div>
                    <div style={{ color:'#fff', fontWeight:700, fontSize:14 }}>
                      {patientView.patient?.firstName} {patientView.patient?.lastName}
                      <span style={{ marginLeft:10, fontFamily:'monospace', fontSize:12, color:'#bfdbfe' }}>{patientView.patient?.mrn}</span>
                    </div>
                    <div style={{ color:'#93c5fd', fontSize:12, marginTop:2 }}>
                      {patientView.orders.length} lab order{patientView.orders.length !== 1 ? 's' : ''} ·
                      {patientView.doctor ? ` Dr. ${patientView.doctor.firstName} ${patientView.doctor.lastName}` : ''}
                    </div>
                  </div>
                  <button onClick={() => setPatientView(null)}
                    style={{ background:'rgba(255,255,255,0.15)', border:'none', color:'#fff', borderRadius:6, padding:'5px 12px', fontSize:12, cursor:'pointer' }}>
                    ✕ Close
                  </button>
                </div>
                <table style={{ width:'100%', borderCollapse:'collapse' }}>
                  <thead>
                    <tr>
                      {['Order #','Test','Category','Priority','Status','Action'].map(h => (
                        <th key={h} style={{ ...s.th, background:'#f0f7ff' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {patientView.orders.map(o => {
                      const si2 = statusInfo(o.status);
                      const crit = o.result ? detectCritical(o.testName, o.result) : null;
                      return (
                        <tr key={o.id} style={{ borderBottom:'1px solid #f1f5f9' }}
                          onMouseEnter={e => e.currentTarget.style.background='#f8fafc'}
                          onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                          <td style={s.td}>
                            <span style={{ fontFamily:'monospace', color:'#1e3a5f', fontSize:12 }}>{o.orderNumber}</span>
                          </td>
                          <td style={{ ...s.td, fontWeight:600, color:'#1e293b' }}>{o.testName}</td>
                          <td style={{ ...s.td, color:'#64748b', fontSize:12 }}>{o.testCategory || '—'}</td>
                          <td style={s.td}>
                            <span style={{ padding:'2px 7px', borderRadius:12, fontSize:10, fontWeight:700,
                              background: o.priority==='STAT'?'#fee2e2':o.priority==='URGENT'?'#fef3c7':'#f1f5f9',
                              color: o.priority==='STAT'?'#dc2626':o.priority==='URGENT'?'#d97706':'#64748b' }}>
                              {o.priority}
                            </span>
                          </td>
                          <td style={s.td}>
                            <div style={{ display:'flex', flexDirection:'column', gap:3 }}>
                              <span style={{ padding:'3px 9px', borderRadius:20, fontSize:11, fontWeight:600,
                                background:si2.bg, color:si2.color, whiteSpace:'nowrap' }}>
                                {si2.label}
                              </span>
                              {(crit || o.isCritical) && !criticalAck[o.id] && (
                                <span onClick={e => { e.stopPropagation();
                                  setCriticalAlert({ critical: crit || { type:'HIGH', message: o.criticalMessage }, order: o }); }}
                                  style={{ background:'#fee2e2', border:'1px solid #fca5a5', color:'#dc2626',
                                    fontSize:10, fontWeight:700, padding:'2px 6px', borderRadius:10, cursor:'pointer' }}>
                                  CRITICAL
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={s.td}>
                            <button onClick={() => { setPatientView(null); openDetail(o); }}
                              style={{ background:'#1e3a5f', border:'none', color:'#fff', borderRadius:6, padding:'5px 12px', fontSize:12, cursor:'pointer', fontWeight:600 }}>
                              Open
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        );
      })()}

      {criticalAlert && <CriticalModal alert={criticalAlert}
        onAck={(by) => {
          api.post(`/lab/orders/${criticalAlert.order.id}/acknowledge-critical`, { acknowledgedBy: by }).catch(() => {});
          setCriticalAck(a => ({ ...a, [criticalAlert.order.id]: true }));
          setCriticalAlert(null);
        }} onClose={() => setCriticalAlert(null)} />}
      </div>{/* end scrollable content */}
    </div>
  );

  // ── DETAIL / NEW VIEW ──────────────────────────────────────────────────────
  const isEdit = view === 'detail';
  const si = selected ? statusInfo(selected.status) : null;
  const wfIdx = selected ? STATUS_FLOW.findIndex(sf => sf.key === selected.status) : -1;

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', minHeight:0, overflow:'hidden', background:'#f1f5f9' }}>
      <style>{`::-webkit-scrollbar{width:5px;height:5px}::-webkit-scrollbar-track{background:#f1f5f9}::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:3px}`}</style>

      {/* Top bar */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
        padding:'10px 20px', background:'#ffffff', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
        <div style={{ display:'flex', alignItems:'center', gap:16 }}>
          <button onClick={() => { setView('list'); setSelected(null); setPatientView(null); }}
            style={{ background:'none', border:'none', color:'#1e3a5f', cursor:'pointer', fontSize:13, display:'flex', alignItems:'center', gap:6 }}>
            <ArrowLeft size={14} /> Orders
          </button>
          <div style={{ width:1, height:20, background:'#e2e8f0' }} />
          <div>
            <div style={{ color:'#0f172a', fontWeight:700, fontSize:15 }}>
              {isEdit ? `Order: ${selected?.orderNumber}` : 'New Lab Order'}
            </div>
            {isEdit && si && <span style={{ fontSize:12, fontWeight:600, color:si.color }}>{si.label}</span>}
          </div>
        </div>
        <div style={{ display:'flex', gap:10 }}>
          {/* Verify button — shown when RESULT_ENTERED */}
          {isEdit && selected?.status === 'RESULT_ENTERED' && (
            canVerify
              ? <button onClick={() => { const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username || ''; setVerifyForm({ technician: name, techNotes: '' }); setVerifyModal(true); }} disabled={saving}
                  style={{ background:'#dbeafe', border:'1px solid #93c5fd', color:'#1e3a5f', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700, display:'flex', alignItems:'center', gap:6 }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="10"/></svg>
                  Verify Result
                </button>
              : <span style={{ display:'flex', alignItems:'center', gap:6, fontSize:12, color:'#94a3b8', padding:'8px 14px', background:'#f1f5f9', borderRadius:7, border:'1px solid #e2e8f0' }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
                  Verify — Lab Technician only
                </span>
          )}
          {/* Validate button — shown when VERIFIED */}
          {isEdit && selected?.status === 'VERIFIED' && (
            canValidate
              ? <button onClick={validateResult} disabled={saving}
                  style={{ background:'#dbeafe', border:'1px solid #93c5fd', color:'#1e3a5f', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700, display:'flex', alignItems:'center', gap:6 }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                  {saving ? '…' : 'Validate'}
                </button>
              : <span style={{ display:'flex', alignItems:'center', gap:6, fontSize:12, color:'#94a3b8', padding:'8px 14px', background:'#f1f5f9', borderRadius:7, border:'1px solid #e2e8f0' }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
                  Validate — Doctor only
                </span>
          )}
          {/* Approve button — shown when VALIDATED */}
          {isEdit && selected?.status === 'VALIDATED' && (
            canApprove
              ? <button onClick={approveResult} disabled={saving}
                  style={{ background:'#1e3a5f', border:'none', color:'#fff', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700, display:'flex', alignItems:'center', gap:6 }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                  {saving ? '…' : 'Approve'}
                </button>
              : <span style={{ display:'flex', alignItems:'center', gap:6, fontSize:12, color:'#94a3b8', padding:'8px 14px', background:'#f1f5f9', borderRadius:7, border:'1px solid #e2e8f0' }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
                  Approve — Doctor only
                </span>
          )}
          {/* Print & Release — shown when APPROVED */}
          {isEdit && selected?.status === 'APPROVED' && (
            <button onClick={printAndDeliver} disabled={saving}
              style={{ background:'#1e3a5f', border:'none', color:'#fff', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
              {saving ? '…' : 'Print & Release'}
            </button>
          )}
          {/* Print only — shown when RELEASED */}
          {isEdit && selected?.status === 'RELEASED' && (
            <button onClick={() => printReport(selected)}
              style={{ background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13 }}>
              Print Report
            </button>
          )}
          {/* Main save — hidden when status is locked (verified or beyond) */}
          {(!isEdit || !LOCKED_STATUSES.includes(selected?.status)) && (
            <button onClick={() => saveOrder()} disabled={saving}
              style={{ background:'#1e3a5f', border:'none', color:'#fff', padding:'8px 20px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
              {saveLabel()}
            </button>
          )}
        </div>
      </div>

      {/* 6-step progress bar */}
      {isEdit && (
        <div style={{ background:'#ffffff', borderBottom:'1px solid #e2e8f0', padding:'10px 24px', flexShrink:0 }}>
          <div style={{ display:'flex', alignItems:'center' }}>
            {STATUS_FLOW.map((sf, i) => {
              const done    = i < wfIdx;
              const current = sf.key === selected?.status;
              return (
                <div key={sf.key} style={{ display:'flex', alignItems:'center', flex:1 }}>
                  <div style={{ display:'flex', flexDirection:'column', alignItems:'center', flex:1 }}>
                    <div style={{ width:28, height:28, borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center',
                      background: current ? sf.color : done ? '#16a34a' : '#e2e8f0',
                      border:`2px solid ${current ? sf.color : done ? '#16a34a' : '#cbd5e1'}`,
                      color: current || done ? '#fff' : '#94a3b8', fontSize:11, fontWeight:700 }}>
                      {done ? <Check size={12} /> : i + 1}
                    </div>
                    <div style={{ color: current ? sf.color : done ? '#16a34a' : '#94a3b8',
                      fontSize:10, marginTop:4, whiteSpace:'nowrap', fontWeight: current ? 700 : 400 }}>
                      {sf.label}
                    </div>
                  </div>
                  {i < STATUS_FLOW.length - 1 && (
                    <div style={{ height:2, flex:1, background: done ? '#16a34a' : '#e2e8f0', marginBottom:18 }} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Body */}
      <div style={{ display:'flex', flex:1, overflow:'hidden' }}>

        {/* Sidebar nav */}
        <div style={{ width:180, background:'#ffffff', borderRight:'1px solid #e2e8f0', padding:'12px 0', flexShrink:0, overflowY:'auto' }}>
          {[
            { key:'order',  icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>, label:'Order Details' },
            { key:'sample', icon:'droplet', label:'Sample Collection' },
            { key:'result', icon:'chart', label:'Result Entry' },
          ].map(sec => (
            <button key={sec.key} onClick={() => setActiveSection(sec.key)}
              style={{ display:'flex', alignItems:'center', gap:10, width:'100%', background:'none', border:'none',
                padding:'10px 14px', cursor:'pointer', textAlign:'left',
                borderLeft: activeSection===sec.key ? '3px solid #1e3a5f' : '3px solid transparent',
                backgroundColor: activeSection===sec.key ? '#dbeafe44' : 'transparent' }}>
              <span style={{ display:'flex', alignItems:'center', color: activeSection===sec.key ? '#1e3a5f' : '#64748b' }}>
                {sec.icon === 'droplet'
                  ? <span style={{ width:8, height:8, borderRadius:'50%', background: activeSection===sec.key ? '#1e3a5f' : '#ef4444', display:'inline-block' }}/>
                  : sec.icon === 'chart'
                  ? <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
                  : sec.icon}
              </span>
              <span style={{ color: activeSection===sec.key ? '#1e3a5f' : '#64748b', fontSize:12,
                fontWeight: activeSection===sec.key ? 600 : 400 }}>{sec.label}</span>
            </button>
          ))}

          {isEdit && selected && (
            <div style={{ padding:'14px', marginTop:8, borderTop:'1px solid #e2e8f0' }}>
              <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', fontWeight:700, marginBottom:6 }}>Patient</div>
              <div style={{ color:'#1e293b', fontSize:12, fontWeight:600, marginBottom:2 }}>
                {selected.patient?.firstName} {selected.patient?.lastName}
              </div>
              <div style={{ color:'#1e3a5f', fontSize:11, fontFamily:'monospace', marginBottom:10 }}>{selected.patient?.mrn}</div>
              <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', fontWeight:700, marginBottom:4 }}>Test</div>
              <div style={{ color:'#1e293b', fontSize:12, fontWeight:600, marginBottom:2 }}>{selected.testName}</div>
              {selected.testCategory && <div style={{ color:'#64748b', fontSize:11, marginBottom:8 }}>{selected.testCategory}</div>}
              <span style={{ display:'inline-block', padding:'2px 7px', borderRadius:12, fontSize:10, fontWeight:700,
                background: selected.priority==='STAT'?'#fee2e2':selected.priority==='URGENT'?'#fef3c7':'#f1f5f9',
                color: selected.priority==='STAT'?'#dc2626':selected.priority==='URGENT'?'#d97706':'#64748b' }}>
                {selected.priority}
              </span>
              {selected.isCritical && !criticalAck[selected.id] && (
                <div style={{ marginTop:10, padding:'6px 8px', background:'#fee2e2', border:'1px solid #fca5a5', borderRadius:6 }}>
                  <div style={{ color:'#dc2626', fontSize:11, fontWeight:700 }}>Critical Value</div>
                  <div style={{ color:'#b91c1c', fontSize:10, marginTop:2, lineHeight:1.5 }}>{selected.criticalMessage}</div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Main panel */}
        <div style={{ flex:1, overflowY:'auto', padding:24 }}>

          {/* ── ORDER DETAILS ── */}
          {activeSection === 'order' && (
            <div style={{ display:'grid', gridTemplateColumns:'1fr 280px', gap:20 }}>
              <div>
                <SectionHead icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>} title="Order Details" sub="Patient, doctor & test" />

                {/* Patient */}
                <div style={{ marginBottom:14, position:'relative' }}>
                  <label style={s.label}>Patient *</label>
                  {isEdit
                    ? <div style={{ ...s.readBox }}>
                        <span style={{ fontWeight:600, color:'#0f172a' }}>{selected?.patient?.firstName} {selected?.patient?.lastName}</span>
                        <span style={{ color:'#64748b', fontSize:11, marginLeft:8 }}>{selected?.patient?.mrn}</span>
                      </div>
                    : <>
                        <input style={s.input} placeholder="Search by name or MRN…"
                          value={patSearch}
                          onFocus={() => setPatOpen(true)}
                          onChange={e => { setPatSearch(e.target.value); setPatOpen(true); set('patientId',''); }}
                          onBlur={() => setTimeout(() => setPatOpen(false), 150)} />
                        {form.patientId && <div style={{ color:'#16a34a', fontSize:11, marginTop:2, display:'flex', alignItems:'center', gap:4 }}><Check size={12} /> {form.patientName}</div>}
                        {patOpen && filteredPats.length > 0 && (
                          <div style={{ position:'absolute', top:'100%', left:0, right:0, zIndex:999, background:'#ffffff',
                            border:'1px solid #e2e8f0', borderRadius:8, boxShadow:'0 8px 24px rgba(0,0,0,0.08)', maxHeight:200, overflowY:'auto' }}>
                            {filteredPats.map(p => (
                              <div key={p.id} onMouseDown={() => {
                                set('patientId', p.id); set('patientName', `${p.firstName} ${p.lastName}`);
                                setPatSearch(`${p.firstName} ${p.lastName}`); setPatOpen(false);
                              }} style={{ padding:'9px 12px', cursor:'pointer', borderBottom:'1px solid #f1f5f9' }}
                                onMouseEnter={e => e.currentTarget.style.background='#f8fafc'}
                                onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                                <div style={{ color:'#1e293b', fontWeight:600 }}>{p.firstName} {p.lastName}</div>
                                <div style={{ color:'#64748b', fontSize:11 }}>{p.mrn} · {p.phone}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                  }
                </div>

                {/* Doctor */}
                <div style={{ marginBottom:14, position:'relative' }}>
                  <label style={s.label}>Ordering Doctor</label>
                  {isEdit
                    ? <div style={s.readBox}>
                        {selected?.doctor ? `Dr. ${selected.doctor.firstName} ${selected.doctor.lastName}` : '—'}
                      </div>
                    : <>
                        <input style={s.input} placeholder="Search doctor…"
                          value={docSearch}
                          onFocus={() => setDocOpen(true)}
                          onChange={e => { setDocSearch(e.target.value); setDocOpen(true); set('doctorId',''); }}
                          onBlur={() => setTimeout(() => setDocOpen(false), 150)} />
                        {docOpen && filteredDocs.length > 0 && (
                          <div style={{ position:'absolute', top:'100%', left:0, right:0, zIndex:999, background:'#ffffff',
                            border:'1px solid #e2e8f0', borderRadius:8, boxShadow:'0 8px 24px rgba(0,0,0,0.08)', maxHeight:180, overflowY:'auto' }}>
                            {filteredDocs.map(d => (
                              <div key={d.id} onMouseDown={() => {
                                set('doctorId', d.id); setDocSearch(`Dr. ${d.firstName} ${d.lastName}`); setDocOpen(false);
                              }} style={{ padding:'9px 12px', cursor:'pointer', borderBottom:'1px solid #f1f5f9' }}
                                onMouseEnter={e => e.currentTarget.style.background='#f8fafc'}
                                onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                                <div style={{ color:'#1e293b', fontWeight:600 }}>Dr. {d.firstName} {d.lastName}</div>
                                <div style={{ color:'#64748b', fontSize:11 }}>{d.specialization}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                  }
                </div>

                {/* Category + Test */}
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
                  <div>
                    <label style={s.label}>Category</label>
                    {isEdit
                      ? <div style={s.readBox}>{selected?.testCategory || '—'}</div>
                      : <select style={s.input} value={form.testCategory}
                          onChange={e => { set('testCategory', e.target.value); set('testName',''); set('referenceRange',''); }}>
                          <option value="">-- All --</option>
                          {Object.keys(TEST_CATALOG).map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                    }
                  </div>
                  <div>
                    <label style={s.label}>Test Name *</label>
                    {isEdit
                      ? <div style={s.readBox}>{selected?.testName || '—'}</div>
                      : form.testCategory
                        ? <select style={s.input} value={form.testName}
                            onChange={e => { set('testName', e.target.value); set('referenceRange', REF_RANGES[e.target.value]||''); }}>
                            <option value="">-- Select --</option>
                            {(TEST_CATALOG[form.testCategory]||[]).map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                        : <input style={s.input} value={form.testName}
                            placeholder="Type test name…"
                            onChange={e => { set('testName', e.target.value); set('referenceRange', REF_RANGES[e.target.value]||''); }} />
                    }
                  </div>
                </div>

                {/* Priority */}
                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>Priority</label>
                  {isEdit
                    ? <div style={{ display:'flex', gap:10 }}>
                        {['ROUTINE','URGENT','STAT'].map(p => (
                          <div key={p} style={{ flex:1, padding:'8px', borderRadius:8, border:'2px solid', textAlign:'center',
                            borderColor: selected?.priority===p ? (p==='STAT'?'#dc2626':p==='URGENT'?'#d97706':'#1e3a5f') : '#e2e8f0',
                            background: selected?.priority===p ? (p==='STAT'?'#fee2e2':p==='URGENT'?'#fef3c7':'#dbeafe') : '#f8fafc',
                            color: selected?.priority===p ? (p==='STAT'?'#dc2626':p==='URGENT'?'#d97706':'#1e3a5f') : '#94a3b8',
                            fontWeight:700, fontSize:13 }}>{p}</div>
                        ))}
                      </div>
                    : <div style={{ display:'flex', gap:10 }}>
                        {['ROUTINE','URGENT','STAT'].map(p => (
                          <button key={p} onClick={() => set('priority', p)}
                            style={{ flex:1, padding:'8px', borderRadius:8, border:'2px solid',
                              borderColor: form.priority===p ? (p==='STAT'?'#dc2626':p==='URGENT'?'#d97706':'#1e3a5f') : '#e2e8f0',
                              background: form.priority===p ? (p==='STAT'?'#fee2e2':p==='URGENT'?'#fef3c7':'#dbeafe') : '#f8fafc',
                              color: form.priority===p ? (p==='STAT'?'#dc2626':p==='URGENT'?'#d97706':'#1e3a5f') : '#64748b',
                              cursor:'pointer', fontWeight:700, fontSize:13 }}>{p}</button>
                        ))}
                      </div>
                  }
                </div>

                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>Clinical Notes</label>
                  {isEdit
                    ? <div style={{ ...s.readBox, minHeight:64, whiteSpace:'pre-wrap', lineHeight:1.6 }}>{selected?.clinicalNotes || '—'}</div>
                    : <textarea style={{ ...s.input, resize:'vertical', fontFamily:'inherit', lineHeight:1.6 }}
                        rows={4} value={form.clinicalNotes}
                        placeholder="Indication, relevant history…"
                        onChange={e => set('clinicalNotes', e.target.value)} />
                  }
                </div>
              </div>

              {/* Right panel — test catalog for new orders, order info for existing */}
              {isEdit
                ? <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                    {/* Order summary card */}
                    <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
                      <div style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>Order Summary</div>
                      <InfoRow label="Order #" value={<span style={{ fontFamily:'monospace', color:'#1e3a5f' }}>{selected?.orderNumber}</span>} />
                      <InfoRow label="Test" value={<span style={{ fontWeight:700, color:'#0f172a' }}>{selected?.testName}</span>} />
                      <InfoRow label="Category" value={selected?.testCategory || '—'} />
                      <InfoRow label="Priority" value={
                        <span style={{ padding:'2px 8px', borderRadius:12, fontSize:11, fontWeight:700,
                          background: selected?.priority==='STAT'?'#fee2e2':selected?.priority==='URGENT'?'#fef3c7':'#dbeafe',
                          color: selected?.priority==='STAT'?'#dc2626':selected?.priority==='URGENT'?'#d97706':'#1e3a5f' }}>
                          {selected?.priority}
                        </span>
                      } />
                    </div>
                    {/* Patient card */}
                    <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
                      <div style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>Patient</div>
                      <InfoRow label="Name" value={<span style={{ fontWeight:600 }}>{selected?.patient?.firstName} {selected?.patient?.lastName}</span>} />
                      <InfoRow label="MRN" value={<span style={{ fontFamily:'monospace', color:'#1e3a5f', fontSize:11 }}>{selected?.patient?.mrn}</span>} />
                      <InfoRow label="Gender" value={selected?.patient?.gender} />
                      <InfoRow label="DOB" value={selected?.patient?.dateOfBirth} />
                    </div>
                    {/* Doctor card */}
                    {selected?.doctor && (
                      <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
                        <div style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>Ordering Doctor</div>
                        <InfoRow label="Name" value={<span style={{ fontWeight:600 }}>Dr. {selected.doctor.firstName} {selected.doctor.lastName}</span>} />
                        <InfoRow label="Specialization" value={selected.doctor.specialization} />
                      </div>
                    )}
                    {/* Reference range card */}
                    {REF_RANGES[selected?.testName] && (
                      <div style={{ background:'#f0fdf4', border:'1px solid #86efac', borderRadius:10, padding:16 }}>
                        <div style={{ color:'#15803d', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Reference Range</div>
                        <div style={{ color:'#166534', fontSize:12, lineHeight:1.7 }}>{REF_RANGES[selected.testName]}</div>
                      </div>
                    )}
                  </div>
                : <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:14, overflowY:'auto' }}>
                    <div style={{ color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>Test Catalog</div>
                    {Object.entries(TEST_CATALOG).map(([cat, tests]) => (
                      <div key={cat} style={{ marginBottom:10 }}>
                        <div style={{ color:'#1e3a5f', fontSize:10, fontWeight:700, textTransform:'uppercase', marginBottom:4 }}>{cat}</div>
                        {tests.map(test => (
                          <button key={test}
                            onClick={() => { set('testCategory', cat); set('testName', test); set('referenceRange', REF_RANGES[test]||''); }}
                            style={{ display:'block', width:'100%',
                              background: form.testName===test ? '#dbeafe' : 'transparent',
                              border: form.testName===test ? '1px solid #93c5fd' : '1px solid transparent',
                              color: form.testName===test ? '#1e3a5f' : '#64748b',
                              padding:'4px 8px', borderRadius:5, cursor:'pointer',
                              textAlign:'left', fontSize:11, marginBottom:1 }}>
                            {test}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
              }
            </div>
          )}

          {/* ── SAMPLE COLLECTION ── */}
          {activeSection === 'sample' && (
            <div style={{ display:'grid', gridTemplateColumns:'1fr 280px', gap:20 }}>
              <div>
                <SectionHead icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 2L6.5 11a6 6 0 1011 0L12 2z"/></svg>} title="Sample Collection" sub="Record sample type and phlebotomist details" />
                {isEdit && ['ORDERED','COLLECTION_PENDING'].includes(selected?.status) && (
                  <div style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:8, padding:'10px 14px', marginBottom:16, color:'#1e3a5f', fontSize:13 }}>
                    Fill sample details below and click Confirm Collection — status auto-advances to Collected.
                  </div>
                )}

                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>Sample Type</label>
                  <select style={s.input} value={form.sampleType} onChange={e => set('sampleType', e.target.value)}>
                    <option value="">-- Select Sample --</option>
                    {SAMPLE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>

                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>Collected By</label>
                  <input style={s.input} placeholder="Phlebotomist / Nurse name…"
                    value={form.collectedBy} onChange={e => set('collectedBy', e.target.value)} />
                </div>

                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>Collection Date & Time</label>
                  <input style={s.input} type="datetime-local" value={form.collectionDate}
                    onChange={e => set('collectionDate', e.target.value)} />
                </div>

                {/* Specimen & barcode — shown when already collected */}
                {selected?.barcode && (
                  <div style={{ background:'#f0fdf4', border:'1px solid #86efac', borderRadius:8, padding:'12px 14px', marginTop:8 }}>
                    <div style={{ color:'#15803d', fontSize:11, fontWeight:700, textTransform:'uppercase', marginBottom:8 }}>Specimen Details</div>
                    <InfoRow label="Specimen #" value={<span style={{ fontFamily:'monospace' }}>{selected.specimenNumber}</span>} />
                    <InfoRow label="Barcode" value={<span style={{ fontFamily:'monospace' }}>{selected.barcode}</span>} />
                    {selected.collectedBy && <InfoRow label="Collected By" value={selected.collectedBy} />}
                    {selected.sampleType && <InfoRow label="Sample Type" value={selected.sampleType} />}
                  </div>
                )}
              </div>

              {/* Right — order & patient summary */}
              <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
                  <div style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>Order</div>
                  <InfoRow label="Order #" value={<span style={{ fontFamily:'monospace', color:'#1e3a5f' }}>{selected?.orderNumber}</span>} />
                  <InfoRow label="Test" value={<span style={{ fontWeight:600 }}>{selected?.testName}</span>} />
                  <InfoRow label="Category" value={selected?.testCategory} />
                  <InfoRow label="Priority" value={
                    <span style={{ padding:'2px 8px', borderRadius:12, fontSize:11, fontWeight:700,
                      background: selected?.priority==='STAT'?'#fee2e2':selected?.priority==='URGENT'?'#fef3c7':'#dbeafe',
                      color: selected?.priority==='STAT'?'#dc2626':selected?.priority==='URGENT'?'#d97706':'#1e3a5f' }}>
                      {selected?.priority}
                    </span>
                  } />
                  {selected?.clinicalNotes && <div style={{ marginTop:8, padding:'8px 10px', background:'#f8fafc', borderRadius:6, fontSize:11, color:'#475569', lineHeight:1.6 }}>
                    <span style={{ color:'#94a3b8', fontWeight:600, fontSize:10, textTransform:'uppercase' }}>Clinical Notes · </span>
                    {selected.clinicalNotes}
                  </div>}
                </div>

                <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
                  <div style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>Patient</div>
                  <InfoRow label="Name" value={<span style={{ fontWeight:600 }}>{selected?.patient?.firstName} {selected?.patient?.lastName}</span>} />
                  <InfoRow label="MRN" value={<span style={{ fontFamily:'monospace', color:'#1e3a5f', fontSize:11 }}>{selected?.patient?.mrn}</span>} />
                  <InfoRow label="Gender" value={selected?.patient?.gender} />
                  <InfoRow label="DOB" value={selected?.patient?.dateOfBirth} />
                  <InfoRow label="Blood Group" value={selected?.patient?.bloodGroup} />
                </div>

                <div style={{ background:'#fef9c3', border:'1px solid #fde68a', borderRadius:10, padding:14 }}>
                  <div style={{ color:'#92400e', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:8 }}>Sample Handling Guide</div>
                  {(() => {
                    const TIPS = [
                      { key:'EDTA',    tip:'Use purple-top tube. Mix gently 8× by inversion. Store at 2–8°C.' },
                      { key:'Plain',   tip:'Use red-top tube. Allow to clot 30 min before centrifuge.' },
                      { key:'Citrate', tip:'Use blue-top tube. Fill to line exactly. Mix 4× gently.' },
                      { key:'Fluoride',tip:'Use grey-top tube for glucose. Mix 8× immediately.' },
                      { key:'Urine',   tip:'Mid-stream clean catch into sterile container. Process within 2 hours.' },
                      { key:'Sputum',  tip:'Early morning sample preferred. Collected into sterile container.' },
                      { key:'Stool',   tip:'Collect into sterile container. Process within 1 hour.' },
                      { key:'Swab',    tip:'Use sterile swab. Transport in appropriate medium.' },
                      { key:'CSF',     tip:'Label tube 1–3 in order collected. Transport immediately.' },
                    ];
                    const found = TIPS.find(g => form.sampleType?.includes(g.key));
                    return found
                      ? <div style={{ color:'#78350f', fontSize:12, lineHeight:1.7 }}>{found.tip}</div>
                      : <div style={{ color:'#92400e', fontSize:12, lineHeight:1.7 }}>Select a sample type above to see handling instructions.</div>;
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* ── RESULT ENTRY ── */}
          {activeSection === 'result' && (
            <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
              <style>{`@keyframes spin{to{transform:rotate(360deg)}} @keyframes fadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}`}</style>

              {/* Top section: form fields */}
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>
                {/* Left — result textarea */}
                <div>
                  <SectionHead icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>} title="Result Entry" sub="Enter analyzer output or manual result" />
                  {isEdit && ['COLLECTED','RECEIVED','PROCESSING'].includes(selected?.status) && (
                    <div style={{ background:'#fef9c3', border:'1px solid #fde68a', borderRadius:8, padding:'10px 14px', marginBottom:14, color:'#92400e', fontSize:13 }}>
                      Enter the result below and click Save Result — status auto-advances to Result Entered.
                    </div>
                  )}
                  {/* Verification / approval trail */}
                  {isEdit && selected?.status === 'RESULT_ENTERED' && (
                    <div style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:8, padding:'10px 14px', marginBottom:14, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                      <div style={{ color:'#1e3a5f', fontSize:13 }}>Result entered. Click <strong>Verify Result</strong> to advance to the verification step.</div>
                    </div>
                  )}
                  {isEdit && selected?.technician && (
                    <div style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:8, padding:'10px 14px', marginBottom:14 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1e3a5f" strokeWidth="2.5"><path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="10"/></svg>
                        <span style={{ color:'#1e3a5f', fontWeight:700, fontSize:13 }}>Verified by {selected.technician}</span>
                        {selected.techVerifiedAt && <span style={{ color:'#3b82f6', fontSize:11 }}>· {new Date(selected.techVerifiedAt).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</span>}
                        {selected.techNotes && <span style={{ color:'#1e40af', fontSize:11, fontStyle:'italic' }}>· "{selected.techNotes}"</span>}
                      </div>
                    </div>
                  )}
                  {isEdit && selected?.approvedBy && (
                    <div style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:8, padding:'10px 14px', marginBottom:14 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1e3a5f" strokeWidth="2.5"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                        <span style={{ color:'#1e3a5f', fontWeight:700, fontSize:13 }}>Approved by {selected.approvedBy}</span>
                        {selected.approvedAt && <span style={{ color:'#93c5fd', fontSize:11 }}>· {new Date(selected.approvedAt).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</span>}
                      </div>
                    </div>
                  )}
                  <div style={{ marginBottom:14 }}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:5 }}>
                      <label style={s.label}>Test Result *</label>
                      <button onClick={interpretResult} disabled={aiLoading || !form.result}
                        style={{ display:'flex', alignItems:'center', gap:6, padding:'5px 14px',
                          background: aiLoading ? '#e2e8f0' : '#1e3a5f',
                          border:'none', borderRadius:6, cursor:(aiLoading||!form.result)?'not-allowed':'pointer',
                          color: aiLoading ? '#94a3b8' : '#fff', fontSize:12, fontWeight:600,
                          opacity:!form.result?0.45:1,
                          boxShadow:form.result&&!aiLoading?'0 2px 10px rgba(109,40,217,0.35)':'none',
                          transition:'all 0.2s' }}>
                        {aiLoading
                          ? <><span style={{ width:11,height:11,border:'2px solid #cbd5e1',borderTopColor:'#64748b',borderRadius:'50%',display:'inline-block',animation:'spin 0.8s linear infinite'}}/>Analysing…</>
                          : <><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>AI Interpret</>
                        }
                      </button>
                    </div>
                    <textarea style={{ ...s.input, resize:'vertical', fontFamily:'monospace', lineHeight:1.8 }}
                      rows={9} value={form.result}
                      placeholder={`Enter result values…\ne.g.\nHgb: 13.2 g/dL\nWBC: 7.5 ×10³/µL\nPlatelets: 250,000`}
                      onChange={e => { set('result', e.target.value); setAiResult(null); setAiError(''); }} />
                  </div>
                </div>

                {/* Right — unit, reference range, remarks */}
                <div style={{ display:'flex', flexDirection:'column', gap:14, paddingTop:46 }}>
                  <div>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:5 }}>
                      <label style={s.label}>Unit</label>
                      {aiResult?.unit && <span style={{ fontSize:10, color:'#1e3a5f', fontWeight:600, display:'flex', alignItems:'center', gap:3 }}><Sparkles size={10} /> AI filled</span>}
                    </div>
                    <input style={{ ...s.input, borderColor: aiResult?.unit ? '#93c5fd' : undefined }}
                      placeholder="e.g. mg/dL…" value={form.unit} onChange={e => set('unit', e.target.value)} />
                  </div>
                  <div>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:5 }}>
                      <label style={s.label}>Reference Range</label>
                      {aiResult?.referenceRange && <span style={{ fontSize:10, color:'#1e3a5f', fontWeight:600, display:'flex', alignItems:'center', gap:3 }}><Sparkles size={10} /> AI filled</span>}
                    </div>
                    <input style={{ ...s.input, borderColor: aiResult?.referenceRange ? '#93c5fd' : undefined }}
                      placeholder="e.g. 70-100 mg/dL" value={form.referenceRange} onChange={e => set('referenceRange', e.target.value)} />
                  </div>
                  <div style={{ flex:1 }}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:5 }}>
                      <label style={s.label}>Remarks / Interpretation</label>
                      {aiResult?.remarks && <span style={{ fontSize:10, color:'#1e3a5f', fontWeight:600, display:'flex', alignItems:'center', gap:3 }}><Sparkles size={10} /> AI filled</span>}
                    </div>
                    <textarea style={{ ...s.input, resize:'vertical', fontFamily:'inherit', lineHeight:1.6,
                      borderColor: aiResult?.remarks ? '#93c5fd' : undefined }}
                      rows={5} value={form.remarks}
                      placeholder="Interpretation, flags, comments…"
                      onChange={e => set('remarks', e.target.value)} />
                  </div>
                </div>
              </div>

              {/* Bottom — AI landscape summary strip */}
              {aiLoading && (
                <div style={{ background:'#0f172a', borderRadius:10, padding:'20px 24px',
                  display:'flex', alignItems:'center', gap:16, border:'1px solid #1e3a5f' }}>
                  <div style={{ width:24,height:24,border:'3px solid rgba(255,255,255,0.12)',
                    borderTopColor:'#60a5fa',borderRadius:'50%',flexShrink:0,animation:'spin 0.8s linear infinite'}}/>
                  <div>
                    <div style={{ color:'#93c5fd', fontWeight:600, fontSize:13 }}>AI is analysing the result…</div>
                    <div style={{ color:'#475569', fontSize:11, marginTop:2 }}>Reading values · Checking ranges · Generating clinical insights</div>
                  </div>
                  <div style={{ marginLeft:'auto', color:'rgba(255,255,255,0.2)', fontSize:11 }}>Powered by Claude</div>
                </div>
              )}

              {aiError && (
                <div style={{ background:'#fef2f2', border:'1px solid #fecaca', borderRadius:10, padding:'12px 16px', color:'#dc2626', fontSize:13 }}>
                  {aiError}
                </div>
              )}

              {/* Report preview — shown when AI is not active */}
              {!aiLoading && !aiResult && !aiError && (
                <div style={{ background:'#fff', borderRadius:10, border:'1px solid #cbd5e1',
                  boxShadow:'0 2px 8px rgba(0,0,0,0.06)', overflow:'hidden' }}>
                  {/* Header band */}
                  <div style={{ background:'#1e3a5f', padding:'12px 20px', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                    <div>
                      <div style={{ color:'#fff', fontWeight:700, fontSize:15, letterSpacing:'-0.2px' }}>Joe HIS — Laboratory Report</div>
                      <div style={{ color:'#93c5fd', fontSize:11, marginTop:2 }}>Live Preview · {new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}</div>
                    </div>
                    <div style={{ textAlign:'right' }}>
                      <div style={{ color:'#e0f2fe', fontSize:11, fontWeight:600 }}>{selected?.orderNumber}</div>
                      <div style={{ color:'rgba(255,255,255,0.4)', fontSize:10 }}>Order No.</div>
                    </div>
                  </div>

                  {/* Patient + Doctor + Test strip */}
                  <div style={{ background:'#f8fafc', borderBottom:'1px solid #e2e8f0', padding:'12px 20px',
                    display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:16 }}>
                    <div>
                      <div style={{ color:'#94a3b8', fontSize:9, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:3 }}>Patient</div>
                      <div style={{ color:'#0f172a', fontWeight:700, fontSize:14 }}>{selected?.patient?.firstName} {selected?.patient?.lastName}</div>
                      <div style={{ color:'#64748b', fontSize:11, fontFamily:'monospace' }}>{selected?.patient?.mrn}</div>
                    </div>
                    <div>
                      <div style={{ color:'#94a3b8', fontSize:9, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:3 }}>Referring Doctor</div>
                      <div style={{ color:'#0f172a', fontWeight:600, fontSize:13 }}>{selected?.doctor ? `Dr. ${selected.doctor.firstName} ${selected.doctor.lastName}` : '—'}</div>
                    </div>
                    <div>
                      <div style={{ color:'#94a3b8', fontSize:9, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:3 }}>Test</div>
                      <div style={{ color:'#1e3a5f', fontWeight:700, fontSize:13 }}>{selected?.testName}</div>
                      <div style={{ color:'#64748b', fontSize:11 }}>{selected?.testCategory}</div>
                    </div>
                  </div>

                  {/* Result + Unit + Ref Range + Remarks — 4-col landscape */}
                  <div style={{ display:'grid', gridTemplateColumns:'2fr 1fr 1.5fr 2fr', gap:0 }}>
                    <div style={{ padding:'14px 20px', borderRight:'1px solid #f1f5f9' }}>
                      <div style={{ color:'#94a3b8', fontSize:9, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Result</div>
                      {form.result
                        ? <div style={{ color:'#0f172a', fontSize:14, fontWeight:700, fontFamily:'monospace', whiteSpace:'pre-wrap', lineHeight:1.8 }}>{form.result}</div>
                        : <div style={{ color:'#cbd5e1', fontSize:13, fontStyle:'italic' }}>Awaiting result entry…</div>
                      }
                    </div>
                    <div style={{ padding:'14px 16px', borderRight:'1px solid #f1f5f9' }}>
                      <div style={{ color:'#94a3b8', fontSize:9, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Unit</div>
                      <div style={{ color:'#0f172a', fontSize:13, fontFamily:'monospace' }}>{form.unit || <span style={{ color:'#cbd5e1', fontStyle:'italic' }}>—</span>}</div>
                    </div>
                    <div style={{ padding:'14px 16px', borderRight:'1px solid #f1f5f9', background:'#f0fdf4' }}>
                      <div style={{ color:'#15803d', fontSize:9, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Reference Range</div>
                      <div style={{ color:'#166534', fontSize:12, lineHeight:1.6 }}>{form.referenceRange || REF_RANGES[selected?.testName] || <span style={{ color:'#cbd5e1', fontStyle:'italic' }}>—</span>}</div>
                    </div>
                    <div style={{ padding:'14px 16px' }}>
                      <div style={{ color:'#94a3b8', fontSize:9, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Remarks / Interpretation</div>
                      <div style={{ color:'#374151', fontSize:12, lineHeight:1.6 }}>{form.remarks || <span style={{ color:'#cbd5e1', fontStyle:'italic' }}>—</span>}</div>
                    </div>
                  </div>

                  {/* Footer */}
                  <div style={{ background:'#f8fafc', borderTop:'1px solid #e2e8f0', padding:'8px 20px',
                    display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                    <div style={{ color:'#94a3b8', fontSize:10 }}>
                      {selected?.sampleType && <>Sample: <strong style={{ color:'#64748b' }}>{selected.sampleType}</strong></>}
                      {selected?.barcode && <> · Barcode: <span style={{ fontFamily:'monospace', color:'#64748b' }}>{selected.barcode}</span></>}
                    </div>
                    <div style={{ borderTop:'1px solid #cbd5e1', paddingTop:4, textAlign:'center', minWidth:140 }}>
                      <div style={{ color:'#64748b', fontSize:9 }}>Authorized Signatory</div>
                    </div>
                  </div>
                </div>
              )}

              {aiResult && (() => {
                const statusColor = aiResult.status==='CRITICAL'?'#dc2626':aiResult.status==='ABNORMAL'?'#d97706':'#16a34a';
                const statusBg    = aiResult.status==='CRITICAL'?'#fee2e2':aiResult.status==='ABNORMAL'?'#fef3c7':'#dcfce7';
                const urgencyColor= aiResult.urgency==='IMMEDIATE'?'#dc2626':aiResult.urgency==='URGENT'?'#d97706':'#16a34a';
                return (
                  <div style={{ background:'#0f172a', borderRadius:12, overflow:'hidden',
                    border:'1px solid #1e3a5f', boxShadow:'0 4px 24px rgba(15,23,42,0.25)',
                    animation:'fadeUp 0.3s ease' }}>

                    {/* Header row */}
                    <div style={{ background:'#1e3a5f', padding:'12px 20px',
                      display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#93c5fd" strokeWidth="2"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                        <span style={{ color:'#e2e8f0', fontWeight:700, fontSize:13 }}>AI Lab Interpretation</span>
                        <span style={{ background:statusBg, color:statusColor, fontWeight:700, fontSize:11,
                          padding:'2px 10px', borderRadius:20 }}>{aiResult.status}</span>
                        <span style={{ background: urgencyColor==='#dc2626'?'#fee2e2':urgencyColor==='#d97706'?'#fef3c7':'#dcfce7',
                          color:urgencyColor, fontWeight:600, fontSize:10, padding:'2px 8px', borderRadius:20 }}>
                          {aiResult.urgency}
                        </span>
                      </div>
                      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                        <span style={{ color:'rgba(255,255,255,0.3)', fontSize:10 }}>Powered by Claude · For clinical guidance only</span>
                        <button onClick={() => { setAiResult(null); setAiError(''); }}
                          style={{ background:'rgba(255,255,255,0.1)', border:'none', color:'#94a3b8',
                            borderRadius:4, padding:'3px 10px', cursor:'pointer', fontSize:12 }}>✕ Close</button>
                      </div>
                    </div>

                    {/* Interpretation banner */}
                    <div style={{ background:'rgba(99,102,241,0.1)', borderBottom:'1px solid rgba(99,102,241,0.2)',
                      padding:'10px 20px' }}>
                      <span style={{ color:'#93c5fd', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:0.5, marginRight:10 }}>Interpretation</span>
                      <span style={{ color:'#e2e8f0', fontSize:13 }}>{aiResult.interpretation}</span>
                    </div>

                    {/* Main landscape grid */}
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap:0 }}>

                      {/* Col 1 — Abnormal Values */}
                      <div style={{ padding:'14px 16px', borderRight:'1px solid rgba(255,255,255,0.06)' }}>
                        <div style={{ color:'#fca5a5', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:8 }}>
                          Abnormal Values
                        </div>
                        {aiResult.abnormalValues?.length > 0
                          ? aiResult.abnormalValues.map((v,i) => (
                              <div key={i} style={{ display:'flex', gap:6, marginBottom:5 }}>
                                <span style={{ color:'#ef4444', fontSize:12, flexShrink:0 }}>↑</span>
                                <span style={{ color:'#fcd34d', fontSize:11, lineHeight:1.5 }}>{v}</span>
                              </div>
                            ))
                          : <span style={{ color:'#0891b2', fontSize:11 }}>All values within range</span>
                        }
                      </div>

                      {/* Col 2 — Clinical Significance + Causes */}
                      <div style={{ padding:'14px 16px', borderRight:'1px solid rgba(255,255,255,0.06)' }}>
                        <div style={{ color:'#93c5fd', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Clinical Significance</div>
                        <p style={{ color:'#cbd5e1', fontSize:11, lineHeight:1.6, margin:'0 0 10px' }}>{aiResult.clinicalSignificance}</p>
                        {aiResult.possibleCauses?.length > 0 && <>
                          <div style={{ color:'#93c5fd', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:5 }}>Possible Causes</div>
                          {aiResult.possibleCauses.slice(0,3).map((c,i) => (
                            <div key={i} style={{ color:'#94a3b8', fontSize:11, lineHeight:1.5, marginBottom:3, display:'flex', alignItems:'center', gap:4 }}><ChevronRight size={12} /> {c}</div>
                          ))}
                        </>}
                      </div>

                      {/* Col 3 — Recommendations + Follow-up */}
                      <div style={{ padding:'14px 16px', borderRight:'1px solid rgba(255,255,255,0.06)' }}>
                        <div style={{ color:'#86efac', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Recommendations</div>
                        {aiResult.recommendations?.map((r,i) => (
                          <div key={i} style={{ display:'flex', gap:6, marginBottom:5 }}>
                            <span style={{ color:'#0891b2', fontSize:12, flexShrink:0, display:'flex', alignItems:'center' }}><Check size={12} /></span>
                            <span style={{ color:'#bbf7d0', fontSize:11, lineHeight:1.5 }}>{r}</span>
                          </div>
                        ))}
                        {aiResult.followUpTests?.length > 0 && <>
                          <div style={{ color:'#86efac', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginTop:10, marginBottom:5 }}>Follow-up Tests</div>
                          {aiResult.followUpTests.map((t,i) => (
                            <div key={i} style={{ color:'#6ee7b7', fontSize:11, lineHeight:1.5, marginBottom:2 }}>· {t}</div>
                          ))}
                        </>}
                      </div>

                      {/* Col 4 — Patient Advice */}
                      <div style={{ padding:'14px 16px' }}>
                        <div style={{ color:'#fcd34d', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>Patient Advice</div>
                        <p style={{ color:'#fef3c7', fontSize:11, lineHeight:1.7, margin:0 }}>{aiResult.patientAdvice}</p>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

        </div>
      </div>

      {criticalAlert && <CriticalModal alert={criticalAlert}
        onAck={(by) => {
          if (criticalAlert.order) api.post(`/lab/orders/${criticalAlert.order.id}/acknowledge-critical`, { acknowledgedBy: by }).catch(() => {});
          setCriticalAck(a => ({ ...a, [criticalAlert.order?.id]: true }));
          setCriticalAlert(null);
        }} onClose={() => setCriticalAlert(null)} />}

      {/* ── Verify Result Modal ─────────────────────────────────────────────── */}
      {verifyModal && (
        <div style={{ position:'fixed', inset:0, background:'rgba(15,23,42,0.55)', zIndex:1100,
          display:'flex', alignItems:'center', justifyContent:'center' }}
          onClick={e => { if (e.target === e.currentTarget) setVerifyModal(false); }}>
          <div style={{ background:'#fff', borderRadius:12, width:440, boxShadow:'0 16px 48px rgba(0,0,0,0.2)',
            overflow:'hidden' }}>
            {/* Header */}
            <div style={{ background:'#1e3a5f', padding:'16px 20px',
              display:'flex', alignItems:'center', gap:10 }}>
              <div style={{ width:32, height:32, background:'rgba(255,255,255,0.15)', borderRadius:8,
                display:'flex', alignItems:'center', justifyContent:'center' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5"><path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="10"/></svg>
              </div>
              <div>
                <div style={{ color:'#fff', fontWeight:700, fontSize:15 }}>Verify Lab Result</div>
                <div style={{ color:'rgba(255,255,255,0.65)', fontSize:11 }}>{selected?.orderNumber} · {selected?.testName}</div>
              </div>
            </div>

            {/* Result summary */}
            <div style={{ background:'#f8fafc', borderBottom:'1px solid #e2e8f0', padding:'12px 20px' }}>
              <div style={{ color:'#1e3a5f', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:4 }}>Result to verify</div>
              <div style={{ color:'#1e293b', fontSize:12, fontFamily:'monospace', whiteSpace:'pre-wrap', lineHeight:1.6 }}>
                {selected?.result || '(no result entered)'}
              </div>
              {selected?.unit && <div style={{ color:'#64748b', fontSize:11, marginTop:4 }}>Unit: <strong>{selected.unit}</strong></div>}
              {selected?.referenceRange && <div style={{ color:'#64748b', fontSize:11 }}>Ref: {selected.referenceRange}</div>}
            </div>

            {/* Form */}
            <div style={{ padding:'20px' }}>
              <div style={{ marginBottom:14 }}>
                <label style={{ display:'block', fontSize:12, fontWeight:600, color:'#374151', marginBottom:5 }}>
                  Verified by (Technician / Lab Staff) *
                </label>
                <input
                  autoFocus
                  style={{ width:'100%', border:'1.5px solid #93c5fd', borderRadius:8, padding:'9px 12px',
                    fontSize:13, color:'#0f172a', outline:'none', boxSizing:'border-box',
                    background: '#f8fafc' }}
                  placeholder="Enter full name…"
                  value={verifyForm.technician}
                  onChange={e => setVerifyForm(f => ({ ...f, technician: e.target.value }))}
                  onKeyDown={e => e.key === 'Enter' && verifyForm.technician.trim() && verifyResult()}
                />
              </div>
              <div style={{ marginBottom:20 }}>
                <label style={{ display:'block', fontSize:12, fontWeight:600, color:'#374151', marginBottom:5 }}>
                  Verification Notes <span style={{ color:'#94a3b8', fontWeight:400 }}>(optional)</span>
                </label>
                <textarea
                  style={{ width:'100%', border:'1px solid #e2e8f0', borderRadius:8, padding:'9px 12px',
                    fontSize:12, color:'#374151', resize:'vertical', fontFamily:'inherit', lineHeight:1.6,
                    outline:'none', boxSizing:'border-box' }}
                  rows={3}
                  placeholder="e.g. Values confirmed against analyzer printout. QC passed."
                  value={verifyForm.techNotes}
                  onChange={e => setVerifyForm(f => ({ ...f, techNotes: e.target.value }))}
                />
              </div>
              <div style={{ display:'flex', gap:10 }}>
                <button onClick={() => setVerifyModal(false)}
                  style={{ flex:1, padding:'9px 0', border:'1px solid #e2e8f0', borderRadius:8,
                    background:'#f8fafc', color:'#64748b', fontSize:13, fontWeight:600, cursor:'pointer' }}>
                  Cancel
                </button>
                <button onClick={verifyResult} disabled={saving || !verifyForm.technician.trim()}
                  style={{ flex:2, padding:'9px 0', border:'none', borderRadius:8,
                    background: !verifyForm.technician.trim() ? '#dbeafe' : '#1e3a5f',
                    color: !verifyForm.technician.trim() ? '#93c5fd' : '#fff',
                    fontSize:13, fontWeight:700, cursor: !verifyForm.technician.trim() ? 'not-allowed' : 'pointer',
                    display:'flex', alignItems:'center', justifyContent:'center', gap:6 }}>
                  {saving
                    ? <><span style={{ width:12,height:12,border:'2px solid rgba(255,255,255,0.3)',borderTopColor:'#fff',borderRadius:'50%',display:'inline-block',animation:'spin 0.8s linear infinite'}}/>Verifying…</>
                    : <><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="10"/></svg>Confirm Verify</>
                  }
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Critical alert modal ───────────────────────────────────────────────────────
function CriticalModal({ alert, onAck, onClose }) {
  const [step, setStep] = useState(0);
  const [ackBy, setAckBy] = useState('');
  const crit = alert.critical;

  return (
    <div style={{ position:'fixed', inset:0, zIndex:99999, background:'rgba(0,0,0,.60)',
      display:'flex', alignItems:'center', justifyContent:'center' }}>
      <div style={{ background:'#fff5f5', border:'2px solid #fca5a5', borderRadius:16, padding:32,
        maxWidth:500, width:'90%', boxShadow:'0 0 40px rgba(239,68,68,0.25)' }}>
        <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:20 }}>
          <div style={{ color:'#ef4444', fontSize:36, fontWeight:900 }}>!</div>
          <div>
            <div style={{ color:'#dc2626', fontWeight:900, fontSize:20 }}>CRITICAL VALUE ALERT</div>
            <div style={{ color:'#b91c1c', fontSize:13 }}>Immediate action required</div>
          </div>
        </div>

        <div style={{ background:'#fee2e2', border:'1px solid #fca5a5', borderRadius:10, padding:16, marginBottom:20 }}>
          <div style={{ color:'#1e293b', fontWeight:700, fontSize:14, marginBottom:6 }}>
            {alert.order?.testName}
            <span style={{ color:'#64748b', fontSize:12, fontWeight:400, marginLeft:8 }}>{alert.order?.orderNumber}</span>
          </div>
          <div style={{ color:'#dc2626', fontSize:20, fontWeight:900, fontFamily:'monospace', marginBottom:6 }}>
            {crit.type==='POSITIVE' ? <><AlertTriangle size={16} style={{ verticalAlign:'middle', marginRight:4 }} /> POSITIVE / ELEVATED</>
              : crit.type==='LOW' ? `↓ ${crit.value} ${crit.unit} (Low < ${crit.threshold})`
              : `↑ ${crit.value} ${crit.unit} (High > ${crit.threshold})`}
          </div>
          <div style={{ color:'#b91c1c', fontSize:13, lineHeight:1.6 }}>{crit.message}</div>
        </div>

        {/* 5-step tracker */}
        <div style={{ display:'flex', alignItems:'center', marginBottom:20 }}>
          {['Result Generated','Critical Detected','Pathologist Review','Doctor Notified','Acknowledged'].map((lbl, i) => (
            <div key={lbl} style={{ display:'flex', alignItems:'center', flex:1 }}>
              <div style={{ display:'flex', flexDirection:'column', alignItems:'center', flex:1 }}>
                <div style={{ width:20, height:20, borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center',
                  background: i<step+2?'#16a34a':i===step+2?'#dc2626':'#e2e8f0',
                  color:'#fff', fontSize:9, fontWeight:700 }}>{i<step+2 ? <Check size={12} /> : i+1}</div>
                <div style={{ color: i<step+2?'#16a34a':i===step+2?'#dc2626':'#94a3b8',
                  fontSize:8, marginTop:3, textAlign:'center' }}>{lbl}</div>
              </div>
              {i<4 && <div style={{ height:2, flex:1, background: i<step+2?'#16a34a':'#e2e8f0', marginBottom:14 }} />}
            </div>
          ))}
        </div>

        {step === 0 && (
          <button onClick={() => setStep(1)}
            style={{ width:'100%', background:'#fee2e2', border:'1px solid #fca5a5', color:'#b91c1c',
              borderRadius:8, padding:'12px', fontSize:14, fontWeight:700, cursor:'pointer',
              display:'flex', alignItems:'center', justifyContent:'center', gap:6 }}>
            <Check size={13} /> Pathologist Reviews &amp; Notifies Doctor
          </button>
        )}
        {step === 1 && (
          <div>
            <div style={{ background:'#fef9c3', borderRadius:8, padding:'10px 14px', marginBottom:12, color:'#92400e', fontSize:13 }}>
              Doctor notified. Enter acknowledging staff name:
            </div>
            <input style={{ ...s.input, marginBottom:10 }} placeholder="Doctor / Staff name…"
              value={ackBy} onChange={e => setAckBy(e.target.value)} />
            <button onClick={() => setStep(2)} disabled={!ackBy}
              style={{ width:'100%', background:'#dbeafe', border:'1px solid #93c5fd', color:'#1e3a5f',
                borderRadius:8, padding:'12px', fontSize:14, fontWeight:700,
                cursor: ackBy ? 'pointer' : 'not-allowed', opacity: ackBy ? 1 : 0.5,
                display:'flex', alignItems:'center', justifyContent:'center', gap:6 }}>
              <Check size={13} /> Doctor Acknowledged
            </button>
          </div>
        )}
        {step === 2 && (
          <div>
            <div style={{ background:'#dcfce7', borderRadius:8, padding:'10px 14px', marginBottom:12,
              color:'#15803d', fontSize:13, textAlign:'center',
              display:'flex', alignItems:'center', justifyContent:'center', gap:6 }}>
              <Check size={13} /> Critical value acknowledged by {ackBy}.
            </div>
            <button onClick={() => onAck(ackBy)}
              style={{ width:'100%', background:'#0d9488', border:'none', color:'#fff',
                borderRadius:8, padding:'12px', fontSize:14, fontWeight:700, cursor:'pointer' }}>
              Close & Document
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', padding:'5px 0', borderBottom:'1px solid #f1f5f9' }}>
      <span style={{ color:'#94a3b8', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:0.3, flexShrink:0, marginRight:8 }}>{label}</span>
      <span style={{ color:'#1e293b', fontSize:12, textAlign:'right' }}>{value || '—'}</span>
    </div>
  );
}

function SectionHead({ icon, title, sub }) {
  return (
    <div style={{ marginBottom:18, paddingBottom:12, borderBottom:'1px solid #e2e8f0' }}>
      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
        <span style={{ color:'#1e3a5f', display:'flex', alignItems:'center' }}>{icon}</span>
        <div>
          <div style={{ color:'#0f172a', fontSize:17, fontWeight:700 }}>{title}</div>
          {sub && <div style={{ color:'#64748b', fontSize:12, marginTop:1 }}>{sub}</div>}
        </div>
      </div>
    </div>
  );
}

const s = {
  page:       { padding:24, color:'#1e293b' },
  topBar:     { display:'flex', justifyContent:'space-between', alignItems:'center', gap:16 },
  title:      { color:'#0f172a', fontSize:22, fontWeight:700, margin:'0 0 4px' },
  sub:        { color:'#64748b', fontSize:14, margin:0 },
  btnPrimary: { background:'#1e3a5f', border:'none', color:'#fff', padding:'8px 18px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:600 },
  btnRefresh: { background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 16px', borderRadius:8, cursor:'pointer', fontSize:13 },
  th:         { padding:'11px 14px', textAlign:'left', color:'#374151', fontSize:11, fontWeight:600,
                textTransform:'uppercase', letterSpacing:'0.05em', background:'#f8fafc',
                borderBottom:'1px solid #e2e8f0', whiteSpace:'nowrap' },
  td:         { padding:'12px 14px', color:'#1e293b', fontSize:13, verticalAlign:'middle' },
  label:      { display:'block', color:'#374151', fontSize:12, marginBottom:5, fontWeight:500 },
  input:      { width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8,
                padding:'10px 12px', color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' },
  readBox:    { width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8,
                padding:'10px 12px', color:'#0f172a', fontSize:13, boxSizing:'border-box', minHeight:40 },
};
