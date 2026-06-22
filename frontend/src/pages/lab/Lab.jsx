import { useState, useEffect, useCallback } from 'react';
import api from '../../utils/api';
import FilterPanel from '../../components/common/FilterPanel';

const STATUS_FLOW = [
  { key: 'ORDERED',          label: 'Ordered',          color: '#1d4ed8', bg: '#dbeafe' },
  { key: 'SAMPLE_COLLECTED', label: 'Sample Collected', color: '#7c3aed', bg: '#ede9fe' },
  { key: 'PROCESSING',       label: 'Processing',       color: '#ca8a04', bg: '#fef9c3' },
  { key: 'RESULTED',         label: 'Resulted',         color: '#16a34a', bg: '#dcfce7' },
  { key: 'APPROVED',         label: 'Approved',         color: '#15803d', bg: '#f0fdf4' },
  { key: 'DELIVERED',        label: 'Delivered',        color: '#475569', bg: '#f1f5f9' },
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

const statusInfo = (key) => STATUS_FLOW.find(s => s.key === key) || STATUS_FLOW[0];

const emptyForm = () => ({
  patientId: '', patientName: '', doctorId: '',
  testCategory: '', testName: '', priority: 'ROUTINE', clinicalNotes: '',
  sampleType: '', collectionDate: '', collectedBy: '',
  result: '', unit: '', referenceRange: '', remarks: '',
});

export default function Lab() {
  const [orders, setOrders]       = useState([]);
  const [loading, setLoading]     = useState(false);
  const [view, setView]           = useState('list');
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
      let autoStatus = overrideStatus;
      if (!autoStatus && selected) {
        if (activeSection === 'sample' && form.sampleType && form.collectedBy) {
          autoStatus = 'SAMPLE_COLLECTED';
        } else if (activeSection === 'result' && form.result) {
          autoStatus = 'RESULTED';
        }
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
      if (autoStatus === 'RESULTED' || activeSection === 'result') {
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
      const res = await api.put(`/lab/orders/${selected.id}`, { status: 'APPROVED' });
      await load();
      openDetail(res.data);
    } catch (e) { alert('Failed: ' + e.message); }
    finally { setSaving(false); }
  };

  const printAndDeliver = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await api.put(`/lab/orders/${selected.id}`, { status: 'DELIVERED' });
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
    if (['ORDERED'].includes(order.status)) setActiveSection('order');
    else if (['SAMPLE_COLLECTED','PROCESSING'].includes(order.status)) setActiveSection('sample');
    else setActiveSection('result');
    setView('detail');
  };

  const filtered = orders.filter(o => {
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
  const saveLabel = () => {
    if (saving) return 'Saving…';
    if (!selected) return 'Create Order';
    if (activeSection === 'sample' && form.sampleType && form.collectedBy) return 'Confirm Sample Collection';
    if (activeSection === 'result' && form.result) return 'Save Result';
    return 'Save';
  };

  // ── LIST VIEW ──────────────────────────────────────────────────────────────
  if (view === 'list') return (
    <div style={s.page}>
      <div style={s.topBar}>
        <div style={{ flexShrink: 0 }}>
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
          <button onClick={load} style={s.btnRefresh} disabled={loading}>{loading ? '…' : '↻ Refresh'}</button>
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

      <div style={{ background:'#ffffff', borderRadius:12, overflow:'auto', border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
        <table style={{ width:'100%', borderCollapse:'collapse', minWidth:800 }}>
          <thead>
            <tr>
              {['Order #','Patient','Doctor','Test','Priority','Status','Action'].map(h => (
                <th key={h} style={s.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0
              ? <tr><td colSpan={7} style={{ textAlign:'center', color:'#64748b', padding:48 }}>
                  {loading ? 'Loading…' : 'No orders found.'}
                </td></tr>
              : filtered.map(o => {
                const si = statusInfo(o.status);
                const crit = o.result ? detectCritical(o.testName, o.result) : null;
                return (
                  <tr key={o.id} style={{ borderBottom:'1px solid #f1f5f9' }}
                    onMouseEnter={e => e.currentTarget.style.background='#f8fafc'}
                    onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                    <td style={s.td}><span style={{ fontFamily:'monospace', color:'#1d4ed8', fontSize:12 }}>{o.orderNumber}</span></td>
                    <td style={s.td}>
                      <div style={{ fontWeight:600, color:'#0f172a' }}>{o.patient?.firstName} {o.patient?.lastName}</div>
                      <div style={{ color:'#64748b', fontSize:11 }}>{o.patient?.mrn}</div>
                    </td>
                    <td style={{ ...s.td, color:'#64748b', fontSize:12 }}>{o.doctor ? `Dr. ${o.doctor.firstName} ${o.doctor.lastName}` : '—'}</td>
                    <td style={{ ...s.td, fontWeight:600, color:'#1e293b' }}>{o.testName}</td>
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
                          background:si.bg, color:si.color, whiteSpace:'nowrap' }}>
                          {si.label}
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
                      <button onClick={() => openDetail(o)}
                        style={{ background:'#dbeafe', border:'none', color:'#1d4ed8', borderRadius:6, padding:'5px 12px', fontSize:12, cursor:'pointer', fontWeight:600 }}>
                        Open
                      </button>
                    </td>
                  </tr>
                );
              })
            }
          </tbody>
        </table>
      </div>

      {criticalAlert && <CriticalModal alert={criticalAlert}
        onAck={(by) => {
          api.post(`/lab/orders/${criticalAlert.order.id}/acknowledge-critical`, { acknowledgedBy: by }).catch(() => {});
          setCriticalAck(a => ({ ...a, [criticalAlert.order.id]: true }));
          setCriticalAlert(null);
        }} onClose={() => setCriticalAlert(null)} />}
    </div>
  );

  // ── DETAIL / NEW VIEW ──────────────────────────────────────────────────────
  const isEdit = view === 'detail';
  const si = selected ? statusInfo(selected.status) : null;
  const wfIdx = selected ? STATUS_FLOW.findIndex(sf => sf.key === selected.status) : -1;

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100vh', overflow:'hidden', background:'#f1f5f9' }}>
      <style>{`::-webkit-scrollbar{width:5px;height:5px}::-webkit-scrollbar-track{background:#f1f5f9}::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:3px}`}</style>

      {/* Top bar */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
        padding:'10px 20px', background:'#ffffff', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
        <div style={{ display:'flex', alignItems:'center', gap:16 }}>
          <button onClick={() => { setView('list'); setSelected(null); }}
            style={{ background:'none', border:'none', color:'#1d4ed8', cursor:'pointer', fontSize:13 }}>
            ← Orders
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
          {/* Approve button — shown when RESULTED */}
          {isEdit && selected?.status === 'RESULTED' && (
            <button onClick={approveResult} disabled={saving}
              style={{ background:'#f0fdf4', border:'1px solid #86efac', color:'#15803d', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
              {saving ? '…' : 'Approve Result'}
            </button>
          )}
          {/* Print & Deliver — shown when APPROVED */}
          {isEdit && selected?.status === 'APPROVED' && (
            <button onClick={printAndDeliver} disabled={saving}
              style={{ background:'#1d4ed8', border:'none', color:'#fff', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
              {saving ? '…' : 'Print & Deliver'}
            </button>
          )}
          {/* Print only — shown when DELIVERED */}
          {isEdit && selected?.status === 'DELIVERED' && (
            <button onClick={() => printReport(selected)}
              style={{ background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13 }}>
              Print Report
            </button>
          )}
          {/* Main save — not shown for APPROVED / DELIVERED */}
          {(!isEdit || !['APPROVED','DELIVERED'].includes(selected?.status)) && (
            <button onClick={() => saveOrder()} disabled={saving}
              style={{ background:'#1d4ed8', border:'none', color:'#fff', padding:'8px 20px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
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
                      {done ? '✓' : i + 1}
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
                borderLeft: activeSection===sec.key ? '3px solid #1d4ed8' : '3px solid transparent',
                backgroundColor: activeSection===sec.key ? '#dbeafe44' : 'transparent' }}>
              <span style={{ display:'flex', alignItems:'center', color: activeSection===sec.key ? '#1d4ed8' : '#64748b' }}>
                {sec.icon === 'droplet'
                  ? <span style={{ width:8, height:8, borderRadius:'50%', background: activeSection===sec.key ? '#1d4ed8' : '#ef4444', display:'inline-block' }}/>
                  : sec.icon === 'chart'
                  ? <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
                  : sec.icon}
              </span>
              <span style={{ color: activeSection===sec.key ? '#1d4ed8' : '#64748b', fontSize:12,
                fontWeight: activeSection===sec.key ? 600 : 400 }}>{sec.label}</span>
            </button>
          ))}

          {isEdit && selected && (
            <div style={{ padding:'14px', marginTop:8, borderTop:'1px solid #e2e8f0' }}>
              <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', fontWeight:700, marginBottom:6 }}>Patient</div>
              <div style={{ color:'#1e293b', fontSize:12, fontWeight:600, marginBottom:2 }}>
                {selected.patient?.firstName} {selected.patient?.lastName}
              </div>
              <div style={{ color:'#1d4ed8', fontSize:11, fontFamily:'monospace', marginBottom:10 }}>{selected.patient?.mrn}</div>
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
            <div style={{ display:'grid', gridTemplateColumns:'1fr 300px', gap:20, maxWidth:1000 }}>
              <div>
                <SectionHead icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>} title="Order Details" sub="Patient, doctor & test" />

                {/* Patient search */}
                <div style={{ marginBottom:14, position:'relative' }}>
                  <label style={s.label}>Patient *</label>
                  <input style={s.input} placeholder="Search by name or MRN…"
                    value={patSearch} disabled={isEdit}
                    onFocus={() => setPatOpen(true)}
                    onChange={e => { setPatSearch(e.target.value); setPatOpen(true); set('patientId',''); }}
                    onBlur={() => setTimeout(() => setPatOpen(false), 150)} />
                  {form.patientId && <div style={{ color:'#16a34a', fontSize:11, marginTop:2 }}>✓ {form.patientName}</div>}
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
                </div>

                {/* Doctor search */}
                <div style={{ marginBottom:14, position:'relative' }}>
                  <label style={s.label}>Ordering Doctor</label>
                  <input style={s.input} placeholder="Search doctor…"
                    value={docSearch} disabled={isEdit}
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
                </div>

                {/* Category + Test */}
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
                  <div>
                    <label style={s.label}>Category</label>
                    <select style={s.input} value={form.testCategory} disabled={isEdit}
                      onChange={e => { set('testCategory', e.target.value); set('testName',''); set('referenceRange',''); }}>
                      <option value="">-- All --</option>
                      {Object.keys(TEST_CATALOG).map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={s.label}>Test Name *</label>
                    {form.testCategory
                      ? <select style={s.input} value={form.testName} disabled={isEdit}
                          onChange={e => { set('testName', e.target.value); set('referenceRange', REF_RANGES[e.target.value]||''); }}>
                          <option value="">-- Select --</option>
                          {(TEST_CATALOG[form.testCategory]||[]).map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                      : <input style={s.input} value={form.testName} disabled={isEdit}
                          placeholder="Type test name…"
                          onChange={e => { set('testName', e.target.value); set('referenceRange', REF_RANGES[e.target.value]||''); }} />
                    }
                  </div>
                </div>

                {/* Priority */}
                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>Priority</label>
                  <div style={{ display:'flex', gap:10 }}>
                    {['ROUTINE','URGENT','STAT'].map(p => (
                      <button key={p} disabled={isEdit} onClick={() => set('priority', p)}
                        style={{ flex:1, padding:'8px', borderRadius:8, border:'2px solid',
                          borderColor: form.priority===p ? (p==='STAT'?'#dc2626':p==='URGENT'?'#d97706':'#1d4ed8') : '#e2e8f0',
                          background: form.priority===p ? (p==='STAT'?'#fee2e2':p==='URGENT'?'#fef3c7':'#dbeafe') : '#f8fafc',
                          color: form.priority===p ? (p==='STAT'?'#dc2626':p==='URGENT'?'#d97706':'#1d4ed8') : '#64748b',
                          cursor: isEdit ? 'default' : 'pointer', fontWeight:700, fontSize:13 }}>
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>Clinical Notes</label>
                  <textarea style={{ ...s.input, resize:'vertical', fontFamily:'inherit', lineHeight:1.6 }}
                    rows={3} value={form.clinicalNotes} disabled={isEdit}
                    placeholder="Indication, relevant history…"
                    onChange={e => set('clinicalNotes', e.target.value)} />
                </div>
              </div>

              {/* Test catalog */}
              <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:14, maxHeight:'65vh', overflowY:'auto' }}>
                <div style={{ color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>Test Catalog</div>
                {Object.entries(TEST_CATALOG).map(([cat, tests]) => (
                  <div key={cat} style={{ marginBottom:10 }}>
                    <div style={{ color:'#1d4ed8', fontSize:10, fontWeight:700, textTransform:'uppercase', marginBottom:4 }}>{cat}</div>
                    {tests.map(test => (
                      <button key={test} disabled={isEdit}
                        onClick={() => { set('testCategory', cat); set('testName', test); set('referenceRange', REF_RANGES[test]||''); }}
                        style={{ display:'block', width:'100%',
                          background: form.testName===test ? '#dbeafe' : 'transparent',
                          border: form.testName===test ? '1px solid #93c5fd' : '1px solid transparent',
                          color: form.testName===test ? '#1d4ed8' : '#64748b',
                          padding:'4px 8px', borderRadius:5, cursor: isEdit ? 'default' : 'pointer',
                          textAlign:'left', fontSize:11, marginBottom:1 }}>
                        {test}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── SAMPLE COLLECTION ── */}
          {activeSection === 'sample' && (
            <div style={{ maxWidth:600 }}>
              <SectionHead icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 2L6.5 11a6 6 0 1011 0L12 2z"/></svg>} title="Sample Collection" sub="Record sample type and phlebotomist details" />
              {isEdit && selected?.status === 'ORDERED' && (
                <div style={{ background:'#ede9fe', border:'1px solid #c4b5fd', borderRadius:8, padding:'10px 14px', marginBottom:16, color:'#6d28d9', fontSize:13 }}>
                  Fill sample details below and click Save — status auto-advances to Sample Collected.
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
            </div>
          )}

          {/* ── RESULT ENTRY ── */}
          {activeSection === 'result' && (
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20, maxWidth:1000 }}>
              <div>
                <SectionHead icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>} title="Result Entry" sub="Enter analyzer output or manual result" />
                {isEdit && ['SAMPLE_COLLECTED','PROCESSING'].includes(selected?.status) && (
                  <div style={{ background:'#fef9c3', border:'1px solid #fde68a', borderRadius:8, padding:'10px 14px', marginBottom:16, color:'#92400e', fontSize:13 }}>
                    Enter the result below and click Save Result — status auto-advances to Resulted.
                  </div>
                )}

                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>Test Result *</label>
                  <textarea style={{ ...s.input, resize:'vertical', fontFamily:'monospace', lineHeight:1.7 }}
                    rows={8} value={form.result}
                    placeholder={`Enter result values…\ne.g.\nHgb: 13.2 g/dL\nWBC: 7.5 ×10³/µL\nPlatelets: 250,000`}
                    onChange={e => set('result', e.target.value)} />
                </div>

                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
                  <div>
                    <label style={s.label}>Unit</label>
                    <input style={s.input} placeholder="e.g. mg/dL…"
                      value={form.unit} onChange={e => set('unit', e.target.value)} />
                  </div>
                  <div>
                    <label style={s.label}>Reference Range</label>
                    <input style={s.input} placeholder="e.g. 70-100 mg/dL"
                      value={form.referenceRange} onChange={e => set('referenceRange', e.target.value)} />
                  </div>
                </div>

                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>Remarks</label>
                  <textarea style={{ ...s.input, resize:'vertical', fontFamily:'inherit' }}
                    rows={3} value={form.remarks}
                    placeholder="Interpretation, flags, comments…"
                    onChange={e => set('remarks', e.target.value)} />
                </div>
              </div>

              {/* Live preview */}
              <div>
                <div style={{ background:'#fff', borderRadius:8, padding:'16px 20px', border:'1px solid #d1d5db',
                  fontFamily:'Georgia,serif', fontSize:12, color:'#1a1a1a', lineHeight:1.7 }}>
                  <div style={{ fontWeight:700, fontSize:14 }}>Joe HIS — Laboratory</div>
                  <div style={{ fontSize:10, color:'#555' }}>Result Report</div>
                  <hr style={{ borderTop:'2px solid #1a1a1a', margin:'6px 0 10px' }} />
                  <div style={{ fontWeight:700, marginBottom:4 }}>
                    {form.patientName || `${selected?.patient?.firstName} ${selected?.patient?.lastName}`}
                  </div>
                  <div style={{ fontSize:11, color:'#555', marginBottom:10 }}>{selected?.patient?.mrn}</div>
                  <div style={{ fontWeight:700, fontSize:13, marginBottom:4 }}>{form.testName || selected?.testName}</div>
                  <hr style={{ borderTop:'1px solid #ddd', margin:'6px 0 8px' }} />
                  <div style={{ fontWeight:700, fontSize:15, whiteSpace:'pre-wrap', fontFamily:'monospace', marginBottom:6 }}>
                    {form.result || <span style={{ color:'#aaa', fontFamily:'Georgia', fontWeight:400, fontSize:12 }}>Pending…</span>}
                  </div>
                  {form.referenceRange && (
                    <div style={{ background:'#f9fafb', border:'1px solid #e5e7eb', borderRadius:4, padding:'6px 10px', fontSize:11, marginBottom:8 }}>
                      <strong>Ref:</strong> {form.referenceRange}
                    </div>
                  )}
                  {form.remarks && <div style={{ fontSize:11, color:'#555' }}><strong>Remarks:</strong> {form.remarks}</div>}
                </div>
              </div>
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
            {crit.type==='POSITIVE' ? '⚠ POSITIVE / ELEVATED'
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
                  color:'#fff', fontSize:9, fontWeight:700 }}>{i<step+2?'✓':i+1}</div>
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
              borderRadius:8, padding:'12px', fontSize:14, fontWeight:700, cursor:'pointer' }}>
            ✓ Pathologist Reviews & Notifies Doctor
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
              style={{ width:'100%', background:'#dbeafe', border:'1px solid #93c5fd', color:'#1d4ed8',
                borderRadius:8, padding:'12px', fontSize:14, fontWeight:700,
                cursor: ackBy ? 'pointer' : 'not-allowed', opacity: ackBy ? 1 : 0.5 }}>
              ✓ Doctor Acknowledged
            </button>
          </div>
        )}
        {step === 2 && (
          <div>
            <div style={{ background:'#dcfce7', borderRadius:8, padding:'10px 14px', marginBottom:12,
              color:'#15803d', fontSize:13, textAlign:'center' }}>
              ✓ Critical value acknowledged by {ackBy}.
            </div>
            <button onClick={() => onAck(ackBy)}
              style={{ width:'100%', background:'#dcfce7', border:'1px solid #86efac', color:'#15803d',
                borderRadius:8, padding:'12px', fontSize:14, fontWeight:700, cursor:'pointer' }}>
              Close & Document
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function SectionHead({ icon, title, sub }) {
  return (
    <div style={{ marginBottom:18, paddingBottom:12, borderBottom:'1px solid #e2e8f0' }}>
      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
        <span style={{ color:'#1d4ed8', display:'flex', alignItems:'center' }}>{icon}</span>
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
  topBar:     { display:'flex', justifyContent:'space-between', alignItems:'center', gap:16, marginBottom:20 },
  title:      { color:'#0f172a', fontSize:22, fontWeight:700, margin:'0 0 4px' },
  sub:        { color:'#64748b', fontSize:14, margin:0 },
  btnPrimary: { background:'#1d4ed8', border:'none', color:'#fff', padding:'8px 18px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:600 },
  btnRefresh: { background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 16px', borderRadius:8, cursor:'pointer', fontSize:13 },
  th:         { padding:'11px 14px', textAlign:'left', color:'#374151', fontSize:11, fontWeight:600,
                textTransform:'uppercase', letterSpacing:'0.05em', background:'#f8fafc',
                borderBottom:'1px solid #e2e8f0', whiteSpace:'nowrap' },
  td:         { padding:'12px 14px', color:'#1e293b', fontSize:13, verticalAlign:'middle' },
  label:      { display:'block', color:'#374151', fontSize:12, marginBottom:5, fontWeight:500 },
  input:      { width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8,
                padding:'10px 12px', color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' },
};
