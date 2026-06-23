import { useState, useEffect, useCallback } from 'react';
import api from '../../utils/api';
import FilterPanel from '../../components/common/FilterPanel';

const STATUS_FLOW = [
  { key: 'ORDERED',     label: 'Ordered',          color: '#1d4ed8', bg: '#dbeafe',  icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg> },
  { key: 'SCHEDULED',   label: 'Scheduled',        color: '#7c3aed', bg: '#ede9fe',  icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg> },
  { key: 'IN_PROGRESS', label: 'Scan In Progress', color: '#d97706', bg: '#fef3c7',  icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg> },
  { key: 'REPORTED',    label: 'Reported',         color: '#16a34a', bg: '#dcfce7',  icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg> },
  { key: 'APPROVED',    label: 'Approved',         color: '#15803d', bg: '#f0fdf4',  icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="20,6 9,17 4,12"/></svg> },
  { key: 'DELIVERED',   label: 'Delivered',        color: '#475569', bg: '#f1f5f9',  icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M22 2L11 13"/><polygon points="22,2 15,22 11,13 2,9"/></svg> },
];

const MODALITIES = ['X-Ray', 'CT Scan', 'MRI', 'Ultrasound', 'Mammography', 'PET Scan', 'Fluoroscopy', 'Nuclear Medicine', 'DEXA Scan', 'Angiography'];

const PROCEDURES = {
  'X-Ray':           ['Chest X-Ray (PA)', 'Chest X-Ray (AP)', 'Abdomen X-Ray', 'Skull X-Ray', 'Cervical Spine', 'Lumbar Spine', 'Pelvis X-Ray', 'Hand / Wrist', 'Foot / Ankle', 'Knee X-Ray', 'Shoulder X-Ray', 'Dental X-Ray'],
  'CT Scan':         ['CT Brain (Plain)', 'CT Brain (Contrast)', 'CT Chest', 'CT Abdomen & Pelvis', 'CT KUB', 'CT Neck', 'CT Spine (Cervical)', 'CT Spine (Lumbar)', 'CT Angiography (Coronary)', 'CT Angiography (Brain)', 'CT Pulmonary Angiography', 'CT Sinus'],
  'MRI':             ['MRI Brain (Plain)', 'MRI Brain (Contrast)', 'MRI Spine (Cervical)', 'MRI Spine (Lumbar)', 'MRI Knee', 'MRI Shoulder', 'MRI Abdomen', 'MRI Pelvis', 'MRI Angiography (Brain)', 'MRI Cardiac', 'MRI Breast', 'MRI Brachial Plexus'],
  'Ultrasound':      ['USG Abdomen', 'USG Pelvis', 'USG Obstetrics', 'USG Thyroid', 'USG Neck', 'USG Breast', 'USG Scrotum', 'USG KUB', 'USG Guided FNAC', 'USG Doppler (Venous)', 'USG Doppler (Arterial)', 'USG Echocardiography'],
  'Mammography':     ['Screening Mammography (Bilateral)', 'Diagnostic Mammography', 'Tomosynthesis (3D Mammography)'],
  'PET Scan':        ['PET-CT (Whole Body)', 'PET-CT (Brain)', 'PET-CT (Cardiac)'],
  'Fluoroscopy':     ['Barium Swallow', 'Barium Meal', 'Barium Enema', 'IVP (Intravenous Pyelogram)', 'HSG', 'Myelogram'],
  'Nuclear Medicine':['Bone Scan', 'Thyroid Scan', 'Renal Scan (DTPA)', 'HIDA Scan', 'Myocardial Perfusion Scan'],
  'DEXA Scan':       ['Bone Density (Spine & Hip)', 'Whole Body Composition'],
  'Angiography':     ['Coronary Angiography', 'Peripheral Angiography', 'Cerebral Angiography', 'Renal Angiography'],
};

const MODALITY_COLOR = {
  'X-Ray':           { color:'#1d4ed8', bg:'#dbeafe',  icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/></svg> },
  'CT Scan':         { color:'#7c3aed', bg:'#ede9fe',  icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg> },
  'MRI':             { color:'#15803d', bg:'#dcfce7',  icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg> },
  'Ultrasound':      { color:'#d97706', bg:'#fef3c7',  icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polygon points="11,5 6,9 2,9 2,15 6,15 11,19 11,5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg> },
  'Mammography':     { color:'#be185d', bg:'#fce7f3',  icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4.8 2.3A.3.3 0 105 2H4a2 2 0 00-2 2v5a6 6 0 006 6 6 6 0 006-6V4a2 2 0 00-2-2h-1a.2.2 0 10.3.3"/><path d="M8 15v1a6 6 0 006 6v0a6 6 0 006-6v-4"/><circle cx="20" cy="10" r="2"/></svg> },
  'PET Scan':        { color:'#c2410c', bg:'#ffedd5',  icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="2"/><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg> },
  'Fluoroscopy':     { color:'#0369a1', bg:'#e0f2fe',  icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 3h18v18H3z"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></svg> },
  'Nuclear Medicine':{ color:'#16a34a', bg:'#dcfce7',  icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"/></svg> },
  'DEXA Scan':       { color:'#7e22ce', bg:'#f3e8ff',  icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M2 12h20M12 2v20M5 5l14 14M19 5L5 19"/></svg> },
  'Angiography':     { color:'#dc2626', bg:'#fee2e2',  icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg> },
};

const ROOMS = ['Radiology Room 1', 'Radiology Room 2', 'CT Suite', 'MRI Suite', 'USG Room 1', 'USG Room 2', 'Mammography Suite', 'Nuclear Medicine Suite'];

const statusInfo = (key) => STATUS_FLOW.find(s => s.key === key) || STATUS_FLOW[0];

const emptyForm = () => ({
  patientId: '', patientName: '',
  referringDoctorId: '', referringDoctorName: '',
  radiologistId: '', radiologistName: '',
  modality: '', procedure: '', clinicalHistory: '', priority: 'ROUTINE',
  scheduledAt: '', technician: '', room: '',
  findings: '', impression: '', recommendation: '',
  studyInstanceUid: '',
});

const SECTION_FOR_STATUS = {
  ORDERED:     'order',
  SCHEDULED:   'schedule',
  IN_PROGRESS: 'report',
  REPORTED:    'report',
  APPROVED:    'report',
  DELIVERED:   'report',
};

export default function Radiology() {
  const [orders, setOrders]     = useState([]);
  const [loading, setLoading]   = useState(false);
  const [view, setView]         = useState('list');
  const [selected, setSelected] = useState(null);
  const [form, setForm]         = useState(emptyForm());
  const [saving, setSaving]     = useState(false);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors]   = useState([]);
  const [patSearch, setPatSearch]     = useState('');
  const [refDocSearch, setRefDocSearch] = useState('');
  const [radDocSearch, setRadDocSearch] = useState('');
  const [patOpen, setPatOpen]   = useState(false);
  const [refOpen, setRefOpen]   = useState(false);
  const [radOpen, setRadOpen]   = useState(false);
  const [activeSection, setActiveSection] = useState('order');
  const [saveMsg, setSaveMsg]   = useState('');

  const [aiResult, setAiResult]   = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError]     = useState('');

  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [filterModality, setFilterModality] = useState('ALL');

  const buildParams = (from, to) => {
    const params = [];
    if (from) params.push(`from=${from}`);
    if (to)   params.push(`to=${to}`);
    return params.length ? '?' + params.join('&') : '';
  };

  const load = useCallback(async (from = '', to = '') => {
    setLoading(true);
    try {
      const res = await api.get('/radiology/orders' + buildParams(from, to));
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
  const flash = (msg) => { setSaveMsg(msg); setTimeout(() => setSaveMsg(''), 2500); };

  const generateReport = async () => {
    if (!form.findings) { setAiError('Enter findings first.'); return; }
    setAiLoading(true); setAiError(''); setAiResult(null);
    const patientName = selected?.patient
      ? `${selected.patient.firstName} ${selected.patient.lastName}`
      : 'Unknown';
    const radiologist = selected?.radiologist
      ? `Dr. ${selected.radiologist.firstName} ${selected.radiologist.lastName}`
      : 'Unknown';
    const prompt = `You are an expert radiologist AI assistant. Based on the imaging findings below, generate a structured radiology report.

PATIENT: ${patientName}
MODALITY: ${selected?.modality || form.modality || 'Unknown'}
PROCEDURE: ${selected?.procedure || form.procedure || 'Unknown'}
RADIOLOGIST: ${radiologist}
${selected?.clinicalHistory || form.clinicalHistory ? `CLINICAL HISTORY: ${selected?.clinicalHistory || form.clinicalHistory}` : ''}
PRIORITY: ${selected?.priority || 'ROUTINE'}

IMAGING FINDINGS:
${form.findings}

Respond ONLY with this JSON — no markdown, no text outside JSON:
{
  "impression": "Professional radiologist-style impression paragraph — clear, concise, structured like a formal radiology report",
  "keyFindings": ["Specific finding 1", "Specific finding 2", "Specific finding 3"],
  "recommendations": ["Clinical action or follow-up recommendation 1", "Recommendation 2"],
  "urgency": "ROUTINE or URGENT or CRITICAL",
  "followUpImaging": ["Suggested follow-up imaging study 1", "Suggested study 2"],
  "criticalFindings": null
}

If there are critical/urgent findings that require immediate action, set criticalFindings to a descriptive string. Otherwise leave it as null.`;
    try {
      const { data } = await api.post('/ai/suggest', { prompt });
      const text  = data.text || '';
      const clean = text.replace(/```json\n?|\n?```/g, '').trim();
      const parsed = JSON.parse(clean);
      setAiResult(parsed);
      // Auto-fill impression and recommendation only if fields are currently empty
      if (parsed.impression   && !form.impression)   set('impression',   parsed.impression);
      if (parsed.recommendations?.length && !form.recommendation)
        set('recommendation', parsed.recommendations.join('\n'));
    } catch (e) {
      setAiError('AI report generation failed. ' + (e.message || ''));
    } finally {
      setAiLoading(false);
    }
  };

  const filteredPats = patients.filter(p =>
    patSearch.length > 1 && (
      `${p.firstName} ${p.lastName}`.toLowerCase().includes(patSearch.toLowerCase()) ||
      (p.mrn || '').toLowerCase().includes(patSearch.toLowerCase())
    )
  ).slice(0, 8);

  const filterDocs = (q) => doctors.filter(d =>
    q.length > 0 && (
      `${d.firstName} ${d.lastName}`.toLowerCase().includes(q.toLowerCase()) ||
      (d.specialization || '').toLowerCase().includes(q.toLowerCase())
    )
  ).slice(0, 6);

  // ── Actions ────────────────────────────────────────────────────────────────

  const createOrder = async () => {
    if (!form.patientId || !form.procedure) { alert('Patient and Procedure are required.'); return; }
    setSaving(true);
    try {
      const res = await api.post('/radiology/orders', {
        patientId:         form.patientId,
        referringDoctorId: form.referringDoctorId || undefined,
        modality:          form.modality,
        procedure:         form.procedure,
        clinicalHistory:   form.clinicalHistory,
        priority:          form.priority,
      });
      await load();
      openDetail(res.data);
      flash('Order created');
    } catch (e) { alert('Failed: ' + (e.response?.data || e.message)); }
    finally { setSaving(false); }
  };

  const scheduleOrder = async () => {
    if (!form.scheduledAt) { alert('Appointment date & time is required.'); return; }
    setSaving(true);
    try {
      const res = await api.post(`/radiology/orders/${selected.id}/schedule`, {
        scheduledAt:   form.scheduledAt,
        technician:    form.technician,
        room:          form.room,
        radiologistId: form.radiologistId || undefined,
      });
      setSelected(res.data);
      await load();
      flash('Scan scheduled');
    } catch (e) { alert('Failed: ' + e.message); }
    finally { setSaving(false); }
  };

  const startScan = async () => {
    setSaving(true);
    try {
      const res = await api.post(`/radiology/orders/${selected.id}/start-scan`);
      setSelected(res.data);
      await load();
      flash('Scan started — enter findings in Report tab');
      setActiveSection('report');
    } catch (e) { alert('Failed: ' + e.message); }
    finally { setSaving(false); }
  };

  const submitReport = async () => {
    if (!form.findings || !form.impression) { alert('Findings and Impression are required.'); return; }
    setSaving(true);
    try {
      const res = await api.post(`/radiology/orders/${selected.id}/submit-report`, {
        findings:         form.findings,
        impression:       form.impression,
        recommendation:   form.recommendation,
        studyInstanceUid: form.studyInstanceUid,
      });
      setSelected(res.data);
      await load();
      flash('Report submitted');
    } catch (e) { alert('Failed: ' + e.message); }
    finally { setSaving(false); }
  };

  const approveReport = async () => {
    setSaving(true);
    try {
      const res = await api.post(`/radiology/orders/${selected.id}/approve`);
      setSelected(res.data);
      await load();
      flash('Report approved');
    } catch (e) { alert('Failed: ' + e.message); }
    finally { setSaving(false); }
  };

  const deliverAndPrint = async () => {
    setSaving(true);
    try {
      const res = await api.post(`/radiology/orders/${selected.id}/deliver`);
      setSelected(res.data);
      await load();
      flash('Report delivered');
      printReport(res.data);
    } catch (e) { alert('Failed: ' + e.message); }
    finally { setSaving(false); }
  };

  const printReport = (order) => {
    const o = order || selected;
    const w = window.open('', '_blank');
    w.document.write(`<html><head><title>Radiology Report — ${o?.orderNumber}</title>
    <style>
      body{font-family:Georgia,serif;padding:40px;color:#1a1a1a;font-size:13px;line-height:1.8;max-width:800px;margin:0 auto}
      h2{margin:0;font-size:18px}
      hr{border:none;border-top:1px solid #1a1a1a;margin:10px 0}
      .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 24px;margin:10px 0}
      .label{font-size:10px;color:#666;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:2px}
      .val{font-weight:600;font-size:13px}
      .section-title{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;margin:14px 0 6px}
      .section{border-left:3px solid #1a1a1a;padding:10px 14px;background:#f9fafb;white-space:pre-wrap;line-height:1.7}
      .badge{display:inline-block;background:#1a1a1a;color:#fff;padding:2px 8px;border-radius:3px;font-size:10px;font-weight:700;letter-spacing:1px}
      .footer{margin-top:32px;display:flex;justify-content:flex-end}
      .sig{text-align:center;border-top:1px solid #1a1a1a;padding-top:6px;min-width:180px;font-size:11px}
    </style></head><body>
    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:4px">
      <div><h2>Joe HIS</h2><div style="font-size:11px;color:#666;margin-top:2px">Radiology Department</div></div>
      <div style="text-align:right;font-size:11px;color:#666">
        ${new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'})}<br/>
        <span style="font-family:monospace">${o?.orderNumber}</span>
      </div>
    </div>
    <hr style="border-top:2px solid #1a1a1a;margin:8px 0 14px"/>
    <div class="grid">
      <div><div class="label">Patient</div><div class="val">${o?.patient?.firstName} ${o?.patient?.lastName}</div></div>
      <div><div class="label">MRN</div><div class="val">${o?.patient?.mrn}</div></div>
      <div><div class="label">Referring Doctor</div><div class="val">${o?.referringDoctor ? 'Dr. ' + o.referringDoctor.firstName + ' ' + o.referringDoctor.lastName : '—'}</div></div>
      <div><div class="label">Radiologist</div><div class="val">${o?.radiologist ? 'Dr. ' + o.radiologist.firstName + ' ' + o.radiologist.lastName : '—'}</div></div>
    </div>
    <hr/>
    <div style="margin:10px 0">
      <div class="label">Examination</div>
      <div style="font-size:16px;font-weight:700;margin:4px 0">${o?.procedure}</div>
      <div style="display:flex;gap:10px;margin-top:4px">
        <span class="badge">${o?.modality || '—'}</span>
        <span class="badge" style="background:${o?.priority==='STAT'?'#b91c1c':o?.priority==='URGENT'?'#92400e':'#374151'}">${o?.priority}</span>
      </div>
    </div>
    ${o?.technician ? `<div style="font-size:11px;color:#666;margin:6px 0">Technician: ${o.technician}${o.room ? ' · ' + o.room : ''}</div>` : ''}
    ${o?.scheduledAt ? `<div style="font-size:11px;color:#666;margin-bottom:10px">Date: ${new Date(o.scheduledAt).toLocaleString('en-GB')}</div>` : ''}
    <hr/>
    <div class="section-title">Findings</div>
    <div class="section">${o?.findings || '—'}</div>
    <div class="section-title" style="color:#b91c1c">Impression</div>
    <div class="section" style="border-left-color:#b91c1c;background:#fef2f2">${o?.impression || '—'}</div>
    ${o?.recommendation ? `<div class="section-title" style="color:#1d4ed8">Recommendation</div><div class="section" style="border-left-color:#1d4ed8;background:#eff6ff">${o.recommendation}</div>` : ''}
    ${o?.studyInstanceUid ? `<div style="font-size:10px;color:#aaa;margin-top:8px">Study UID: ${o.studyInstanceUid}</div>` : ''}
    <div class="footer">
      <div class="sig">
        <div style="margin-bottom:28px"></div>
        <strong>${o?.radiologist ? 'Dr. ' + o.radiologist.firstName + ' ' + o.radiologist.lastName : 'Radiologist'}</strong><br/>
        <span style="color:#666;font-size:10px">${o?.radiologist?.specialization || 'Consultant Radiologist'}</span>
      </div>
    </div>
    <div style="text-align:center;font-size:10px;color:#aaa;margin-top:20px">Generated by Joe HIS · Confidential Radiology Report</div>
    </body></html>`);
    w.document.close();
    setTimeout(() => w.print(), 300);
  };

  const openNew = () => {
    setSelected(null); setForm(emptyForm());
    setPatSearch(''); setRefDocSearch(''); setRadDocSearch('');
    setActiveSection('order'); setView('new');
  };

  const openDetail = (order) => {
    setSelected(order);
    setForm({
      patientId:           order.patient?.id || '',
      patientName:         order.patient ? `${order.patient.firstName} ${order.patient.lastName}` : '',
      referringDoctorId:   order.referringDoctor?.id || '',
      referringDoctorName: order.referringDoctor ? `Dr. ${order.referringDoctor.firstName} ${order.referringDoctor.lastName}` : '',
      radiologistId:       order.radiologist?.id || '',
      radiologistName:     order.radiologist ? `Dr. ${order.radiologist.firstName} ${order.radiologist.lastName}` : '',
      modality:            order.modality || '',
      procedure:           order.procedure || '',
      clinicalHistory:     order.clinicalHistory || '',
      priority:            order.priority || 'ROUTINE',
      scheduledAt:         order.scheduledAt ? order.scheduledAt.slice(0,16) : '',
      technician:          order.technician || '',
      room:                order.room || '',
      findings:            order.findings || '',
      impression:          order.impression || '',
      recommendation:      order.recommendation || '',
      studyInstanceUid:    order.studyInstanceUid || '',
    });
    setPatSearch(order.patient ? `${order.patient.firstName} ${order.patient.lastName}` : '');
    setRefDocSearch(order.referringDoctor ? `Dr. ${order.referringDoctor.firstName} ${order.referringDoctor.lastName}` : '');
    setRadDocSearch(order.radiologist ? `Dr. ${order.radiologist.firstName} ${order.radiologist.lastName}` : '');
    setActiveSection(SECTION_FOR_STATUS[order.status] || 'order');
    setView('detail');
  };

  const filtered = orders.filter(o => {
    if (filterStatus !== 'ALL' && o.status !== filterStatus) return false;
    if (filterModality !== 'ALL' && o.modality !== filterModality) return false;
    if (search) {
      const q        = search.toLowerCase();
      const name     = `${o.patient?.firstName || ''} ${o.patient?.lastName || ''}`.toLowerCase();
      const mrn      = (o.patient?.mrn || '').toLowerCase();
      const proc     = (o.procedure || '').toLowerCase();
      const num      = (o.orderNumber || '').toLowerCase();
      const modality = (o.modality || '').toLowerCase();
      const priority = (o.priority || '').toLowerCase();
      const status   = (o.status || '').toLowerCase();
      const refDoc   = `${o.referringDoctor?.firstName || ''} ${o.referringDoctor?.lastName || ''}`.toLowerCase();
      const radiologist = `${o.radiologist?.firstName || ''} ${o.radiologist?.lastName || ''}`.toLowerCase();
      const technician  = (o.technician || '').toLowerCase();
      const room        = (o.room || '').toLowerCase();
      if (!name.includes(q) && !mrn.includes(q) && !proc.includes(q) && !num.includes(q) &&
          !modality.includes(q) && !priority.includes(q) && !status.includes(q) &&
          !refDoc.includes(q) && !radiologist.includes(q) && !technician.includes(q) &&
          !room.includes(q)) return false;
    }
    return true;
  });

  // ── LIST VIEW ──────────────────────────────────────────────────────────────
  if (view === 'list') return (
    <div style={s.page}>
      <div style={s.topBar}>
        <div style={{ flexShrink: 0 }}>
          <h2 style={s.title}>Radiology</h2>
          <p style={s.sub}>Imaging order management</p>
        </div>
        <div style={{ position:'relative', flex:'1 1 0', maxWidth:340, minWidth:180 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round"
            style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', pointerEvents:'none' }}>
            <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
          </svg>
          <input
            placeholder="Search orders, patients, procedures…"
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
              setFilterModality(f.modality || 'ALL');
              load(f.fromDate || '', f.toDate || '');
            }}
            onReset={() => {
              setSearch(''); setFromDate(''); setToDate('');
              setFilterStatus('ALL'); setFilterModality('ALL');
              load('', '');
            }}
            statusOptions={STATUS_FLOW.map(sf => ({ value: sf.key, label: sf.label }))}
            extraFilters={(draft, set) => (
              <>
                <div style={{ color:'#94a3b8', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:8 }}>Modality</div>
                <div style={{ position:'relative' }}>
                  <select value={draft.modality || 'ALL'} onChange={e => set('modality', e.target.value)}
                    style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8,
                             padding:'9px 36px 9px 12px', color:'#0f172a', fontSize:13, outline:'none',
                             appearance:'none', cursor:'pointer', boxSizing:'border-box' }}>
                    <option value="ALL">All Modalities</option>
                    {MODALITIES.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5"
                    style={{ position:'absolute', right:12, top:'50%', transform:'translateY(-50%)', pointerEvents:'none' }}>
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </div>
              </>
            )}
          />
          <button onClick={openNew} style={s.btnPrimary}>+ New Order</button>
        </div>
      </div>

      <div style={{ background:'#ffffff', borderRadius:12, overflow:'auto', border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
        <table style={{ width:'100%', borderCollapse:'collapse', minWidth:900 }}>
          <thead>
            <tr>
              {['Order #','Patient','Referring Doctor','Modality','Procedure','Priority','Status','Action'].map(h => (
                <th key={h} style={s.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0
              ? <tr><td colSpan={8} style={{ textAlign:'center', color:'#64748b', padding:48 }}>
                  {loading ? 'Loading…' : 'No radiology orders found.'}
                </td></tr>
              : filtered.map(o => {
                const si = statusInfo(o.status);
                const mc = MODALITY_COLOR[o.modality] || { color:'#64748b', bg:'#f1f5f9', icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg> };
                return (
                  <tr key={o.id} style={{ borderBottom:'1px solid #f1f5f9' }}
                    onMouseEnter={e => e.currentTarget.style.background='#f8fafc'}
                    onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                    <td style={s.td}><span style={{ fontFamily:'monospace', color:'#1d4ed8', fontSize:12 }}>{o.orderNumber}</span></td>
                    <td style={s.td}>
                      <div style={{ fontWeight:600, color:'#0f172a' }}>{o.patient?.firstName} {o.patient?.lastName}</div>
                      <div style={{ color:'#64748b', fontSize:11 }}>{o.patient?.mrn}</div>
                    </td>
                    <td style={{ ...s.td, color:'#64748b', fontSize:12 }}>
                      {o.referringDoctor ? `Dr. ${o.referringDoctor.firstName} ${o.referringDoctor.lastName}` : '—'}
                    </td>
                    <td style={s.td}>
                      <span style={{ padding:'3px 8px', borderRadius:6, fontSize:11, fontWeight:700, background:mc.bg, color:mc.color }}>
                        {mc.icon} {o.modality || '—'}
                      </span>
                    </td>
                    <td style={{ ...s.td, color:'#1e293b', fontWeight:600, maxWidth:200 }}>
                      <div style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{o.procedure}</div>
                    </td>
                    <td style={s.td}>
                      <span style={{ padding:'2px 7px', borderRadius:12, fontSize:10, fontWeight:700,
                        background: o.priority==='STAT'?'#fee2e2':o.priority==='URGENT'?'#fef3c7':'#f1f5f9',
                        color: o.priority==='STAT'?'#dc2626':o.priority==='URGENT'?'#d97706':'#64748b' }}>
                        {o.priority}
                      </span>
                    </td>
                    <td style={s.td}>
                      <span style={{ padding:'3px 9px', borderRadius:20, fontSize:11, fontWeight:600,
                        background:si.bg, color:si.color, whiteSpace:'nowrap' }}>
                        {si.icon} {si.label}
                      </span>
                    </td>
                    <td style={s.td}>
                      <button onClick={() => openDetail(o)}
                        style={{ background:'#dbeafe', border:'none', color:'#1d4ed8', borderRadius:6,
                          padding:'5px 12px', fontSize:12, cursor:'pointer', fontWeight:600 }}>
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
    </div>
  );

  // ── DETAIL / NEW VIEW ──────────────────────────────────────────────────────
  const isEdit = view === 'detail';
  const si = selected ? statusInfo(selected.status) : null;
  const wfIdx = selected ? STATUS_FLOW.findIndex(sf => sf.key === selected.status) : -1;

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100vh', overflow:'hidden', background:'#f1f5f9' }}>
      <style>{`::-webkit-scrollbar{width:5px;height:5px}::-webkit-scrollbar-track{background:#f1f5f9}::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:3px} @keyframes fadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}} @keyframes spin{to{transform:rotate(360deg)}}`}</style>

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
              {isEdit ? `Order: ${selected?.orderNumber}` : 'New Radiology Order'}
            </div>
            {isEdit && si && <span style={{ fontSize:12, fontWeight:600, color:si.color }}>{si.icon} {si.label}</span>}
          </div>
        </div>
        <div style={{ display:'flex', gap:10, alignItems:'center' }}>
          {saveMsg && <span style={{ color:'#16a34a', fontSize:12, fontWeight:600 }}>✓ {saveMsg}</span>}
          {!isEdit && (
            <button onClick={createOrder} disabled={saving} style={s.btnPrimary}>
              {saving ? 'Creating…' : 'Create Order'}
            </button>
          )}
          {isEdit && selected?.status === 'ORDERED' && (
            <button onClick={scheduleOrder} disabled={saving}
              style={{ background:'#ede9fe', border:'1px solid #c4b5fd', color:'#6d28d9', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
              {saving ? '…' : 'Confirm Schedule'}
            </button>
          )}
          {isEdit && selected?.status === 'SCHEDULED' && (
            <button onClick={startScan} disabled={saving}
              style={{ background:'#fef3c7', border:'1px solid #fde68a', color:'#92400e', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
              {saving ? '…' : 'Start Scan'}
            </button>
          )}
          {isEdit && selected?.status === 'IN_PROGRESS' && (
            <button onClick={submitReport} disabled={saving}
              style={{ background:'#dcfce7', border:'1px solid #86efac', color:'#15803d', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
              {saving ? '…' : 'Submit Report'}
            </button>
          )}
          {isEdit && selected?.status === 'REPORTED' && (
            <button onClick={approveReport} disabled={saving}
              style={{ background:'#f0fdf4', border:'1px solid #86efac', color:'#15803d', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
              {saving ? '…' : 'Approve Report'}
            </button>
          )}
          {isEdit && selected?.status === 'APPROVED' && (
            <button onClick={deliverAndPrint} disabled={saving}
              style={{ background:'#1d4ed8', border:'none', color:'#fff', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
              {saving ? '…' : 'Deliver & Print'}
            </button>
          )}
          {isEdit && selected?.status === 'DELIVERED' && (
            <button onClick={() => printReport(selected)}
              style={{ background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13 }}>
              Print Report
            </button>
          )}
        </div>
      </div>

      {/* Progress bar */}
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
                      color: current || done ? '#fff' : '#94a3b8', fontSize: done ? 13 : 11, fontWeight:700 }}>
                      {done ? '✓' : sf.icon}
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

      <div style={{ display:'flex', flex:1, overflow:'hidden' }}>

        {/* Sidebar */}
        <div style={{ width:185, background:'#ffffff', borderRight:'1px solid #e2e8f0', padding:'12px 0', flexShrink:0, overflowY:'auto' }}>
          {[
            { key:'order',    icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>, label:'Order Details' },
            { key:'schedule', icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>, label:'Scheduling' },
            { key:'report',   icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>, label:'Radiologist Report' },
          ].map(sec => (
            <button key={sec.key} onClick={() => setActiveSection(sec.key)}
              style={{ display:'flex', alignItems:'center', gap:10, width:'100%', background:'none', border:'none',
                padding:'10px 14px', cursor:'pointer', textAlign:'left',
                borderLeft: activeSection===sec.key ? '3px solid #1d4ed8' : '3px solid transparent',
                backgroundColor: activeSection===sec.key ? '#dbeafe44' : 'transparent' }}>
              <span style={{ display:'flex', alignItems:'center', color: activeSection===sec.key ? '#1d4ed8' : '#64748b' }}>{sec.icon}</span>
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
              <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', fontWeight:700, marginBottom:4 }}>Procedure</div>
              <div style={{ color:'#1e293b', fontSize:12, fontWeight:600, marginBottom:6 }}>{selected.procedure}</div>
              {selected.modality && (() => {
                const mc = MODALITY_COLOR[selected.modality] || { color:'#64748b', bg:'#f1f5f9', icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg> };
                return (
                  <span style={{ display:'inline-block', marginBottom:8, padding:'2px 8px', borderRadius:6, fontSize:11, fontWeight:700, background:mc.bg, color:mc.color }}>
                    {mc.icon} {selected.modality}
                  </span>
                );
              })()}
              <div>
                <span style={{ padding:'2px 7px', borderRadius:12, fontSize:10, fontWeight:700,
                  background: selected.priority==='STAT'?'#fee2e2':selected.priority==='URGENT'?'#fef3c7':'#f1f5f9',
                  color: selected.priority==='STAT'?'#dc2626':selected.priority==='URGENT'?'#d97706':'#64748b' }}>
                  {selected.priority}
                </span>
              </div>
              {selected.scheduledAt && (
                <div style={{ marginTop:10 }}>
                  <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', fontWeight:700, marginBottom:3 }}>Scheduled</div>
                  <div style={{ color:'#d97706', fontSize:11 }}>{new Date(selected.scheduledAt).toLocaleString('en-GB')}</div>
                  {selected.room && <div style={{ color:'#64748b', fontSize:11, marginTop:2 }}>{selected.room}</div>}
                </div>
              )}
              {selected.radiologist && (
                <div style={{ marginTop:10 }}>
                  <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', fontWeight:700, marginBottom:3 }}>Radiologist</div>
                  <div style={{ color:'#1e293b', fontSize:11 }}>Dr. {selected.radiologist.firstName} {selected.radiologist.lastName}</div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Main panel */}
        <div style={{ flex:1, overflowY:'auto', padding:24 }}>

          {/* ── ORDER DETAILS ── */}
          {activeSection === 'order' && (
            <div style={{ display:'grid', gridTemplateColumns:'1fr 280px', gap:20, maxWidth:1050 }}>
              <div>
                <SectionHead icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>} title="Order Details" sub="Patient, referring doctor, modality & procedure" />

                {/* Patient */}
                <div style={{ marginBottom:14, position:'relative' }}>
                  <label style={s.label}>Patient *</label>
                  <input style={s.input} placeholder="Search by name or MRN…"
                    value={patSearch} disabled={isEdit}
                    onFocus={() => setPatOpen(true)}
                    onChange={e => { setPatSearch(e.target.value); setPatOpen(true); set('patientId',''); }}
                    onBlur={() => setTimeout(() => setPatOpen(false), 150)} />
                  {form.patientId && <div style={{ color:'#16a34a', fontSize:11, marginTop:2 }}>✓ {form.patientName}</div>}
                  {patOpen && filteredPats.length > 0 && (
                    <DropList>
                      {filteredPats.map(p => (
                        <DropItem key={p.id} onMouseDown={() => {
                          set('patientId', p.id); set('patientName', `${p.firstName} ${p.lastName}`);
                          setPatSearch(`${p.firstName} ${p.lastName}`); setPatOpen(false);
                        }}>
                          <div style={{ color:'#1e293b', fontWeight:600 }}>{p.firstName} {p.lastName}</div>
                          <div style={{ color:'#64748b', fontSize:11 }}>{p.mrn} · {p.phone}</div>
                        </DropItem>
                      ))}
                    </DropList>
                  )}
                </div>

                {/* Referring Doctor */}
                <div style={{ marginBottom:14, position:'relative' }}>
                  <label style={s.label}>Referring Doctor</label>
                  <input style={s.input} placeholder="Search doctor…"
                    value={refDocSearch} disabled={isEdit}
                    onFocus={() => setRefOpen(true)}
                    onChange={e => { setRefDocSearch(e.target.value); setRefOpen(true); set('referringDoctorId',''); }}
                    onBlur={() => setTimeout(() => setRefOpen(false), 150)} />
                  {refOpen && filterDocs(refDocSearch).length > 0 && (
                    <DropList>
                      {filterDocs(refDocSearch).map(d => (
                        <DropItem key={d.id} onMouseDown={() => {
                          set('referringDoctorId', d.id);
                          setRefDocSearch(`Dr. ${d.firstName} ${d.lastName}`); setRefOpen(false);
                        }}>
                          <div style={{ color:'#1e293b', fontWeight:600 }}>Dr. {d.firstName} {d.lastName}</div>
                          <div style={{ color:'#64748b', fontSize:11 }}>{d.specialization}</div>
                        </DropItem>
                      ))}
                    </DropList>
                  )}
                </div>

                {/* Modality buttons */}
                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>Modality</label>
                  <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                    {MODALITIES.map(m => {
                      const mc = MODALITY_COLOR[m] || { color:'#64748b', bg:'#f1f5f9', icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg> };
                      return (
                        <button key={m} disabled={isEdit} onClick={() => { set('modality', m); set('procedure',''); }}
                          style={{ padding:'6px 12px', borderRadius:8, border:'1px solid',
                            borderColor: form.modality===m ? mc.color : '#e2e8f0',
                            background: form.modality===m ? mc.bg : '#f8fafc',
                            color: form.modality===m ? mc.color : '#64748b',
                            cursor: isEdit?'default':'pointer', fontSize:12, fontWeight:600 }}>
                          {mc.icon} {m}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Procedure */}
                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>Procedure *</label>
                  <input style={{ ...s.input,
                      background: form.procedure ? '#f8fafc' : '#f1f5f9',
                      color: form.procedure ? '#0f172a' : '#94a3b8',
                      fontWeight: form.procedure ? 600 : 400 }}
                    value={form.procedure}
                    readOnly={isEdit}
                    placeholder={form.modality && PROCEDURES[form.modality] ? 'Click a procedure from the panel →' : 'Enter procedure name…'}
                    onChange={e => { if (!isEdit) set('procedure', e.target.value); }} />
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
                          cursor: isEdit?'default':'pointer', fontWeight:700, fontSize:13 }}>
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Clinical History */}
                <div>
                  <label style={s.label}>Clinical History</label>
                  <textarea style={{ ...s.input, resize:'vertical', fontFamily:'inherit', lineHeight:1.6 }}
                    rows={4} value={form.clinicalHistory} disabled={isEdit}
                    placeholder="Relevant clinical history, indication, symptoms…"
                    onChange={e => set('clinicalHistory', e.target.value)} />
                </div>
              </div>

              {/* Procedure catalog */}
              {form.modality && PROCEDURES[form.modality] && (
                <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:14, maxHeight:'65vh', overflowY:'auto' }}>
                  {(() => {
                    const mc = MODALITY_COLOR[form.modality] || { color:'#1d4ed8', icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg> };
                    return (
                      <div style={{ color:mc.color, fontSize:11, fontWeight:700, textTransform:'uppercase', marginBottom:10 }}>
                        {mc.icon} {form.modality} Procedures
                      </div>
                    );
                  })()}
                  {PROCEDURES[form.modality].map(proc => (
                    <button key={proc} disabled={isEdit}
                      onClick={() => set('procedure', proc)}
                      style={{ display:'block', width:'100%',
                        background: form.procedure===proc ? '#dbeafe' : 'transparent',
                        border: form.procedure===proc ? '1px solid #93c5fd' : '1px solid transparent',
                        color: form.procedure===proc ? '#1d4ed8' : '#64748b',
                        padding:'6px 8px', borderRadius:5, cursor: isEdit?'default':'pointer',
                        textAlign:'left', fontSize:12, marginBottom:2 }}>
                      {proc}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── SCHEDULING ── */}
          {activeSection === 'schedule' && (
            <div style={{ maxWidth:680 }}>
              <SectionHead icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>} title="Scheduling" sub="Appointment slot, technician, room & radiologist" />

              {isEdit && selected?.status === 'ORDERED' && (
                <InfoBox color="#7c3aed">Assign appointment slot and click Confirm Schedule to advance the order.</InfoBox>
              )}
              {isEdit && selected?.status === 'SCHEDULED' && (
                <InfoBox color="#d97706">Scan is scheduled. Click Start Scan when the patient is ready for imaging.</InfoBox>
              )}
              {isEdit && ['IN_PROGRESS','REPORTED','APPROVED','DELIVERED'].includes(selected?.status) && (
                <InfoBox color="#64748b">Scan completed. View the report in the Report tab.</InfoBox>
              )}

              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
                <div>
                  <label style={s.label}>Appointment Date & Time *</label>
                  <input style={s.input} type="datetime-local" value={form.scheduledAt}
                    onChange={e => set('scheduledAt', e.target.value)}
                    disabled={!['ORDERED','SCHEDULED'].includes(selected?.status) && isEdit} />
                </div>
                <div>
                  <label style={s.label}>Room</label>
                  <select style={s.input} value={form.room}
                    onChange={e => set('room', e.target.value)}
                    disabled={!['ORDERED','SCHEDULED'].includes(selected?.status) && isEdit}>
                    <option value="">-- Select Room --</option>
                    {ROOMS.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
              </div>

              <div style={{ marginBottom:14 }}>
                <label style={s.label}>Technician / Radiographer</label>
                <input style={s.input} placeholder="Technician name…"
                  value={form.technician} onChange={e => set('technician', e.target.value)}
                  disabled={!['ORDERED','SCHEDULED'].includes(selected?.status) && isEdit} />
              </div>

              {/* Radiologist */}
              <div style={{ marginBottom:14, position:'relative' }}>
                <label style={s.label}>Radiologist</label>
                <input style={s.input} placeholder="Search radiologist…"
                  value={radDocSearch}
                  disabled={!['ORDERED','SCHEDULED'].includes(selected?.status) && isEdit}
                  onFocus={() => setRadOpen(true)}
                  onChange={e => { setRadDocSearch(e.target.value); setRadOpen(true); set('radiologistId',''); }}
                  onBlur={() => setTimeout(() => setRadOpen(false), 150)} />
                {form.radiologistId && <div style={{ color:'#16a34a', fontSize:11, marginTop:2 }}>✓ {radDocSearch}</div>}
                {radOpen && filterDocs(radDocSearch).length > 0 && (
                  <DropList>
                    {filterDocs(radDocSearch).map(d => (
                      <DropItem key={d.id} onMouseDown={() => {
                        set('radiologistId', d.id);
                        setRadDocSearch(`Dr. ${d.firstName} ${d.lastName}`); setRadOpen(false);
                      }}>
                        <div style={{ color:'#1e293b', fontWeight:600 }}>Dr. {d.firstName} {d.lastName}</div>
                        <div style={{ color:'#64748b', fontSize:11 }}>{d.specialization}</div>
                      </DropItem>
                    ))}
                  </DropList>
                )}
              </div>

              {/* Appointment summary card */}
              <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:'14px 16px', marginTop:20 }}>
                <div style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', marginBottom:12 }}>Appointment Summary</div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                  {[
                    { label:'Patient',    value: selected?.patient ? `${selected.patient.firstName} ${selected.patient.lastName}` : '—' },
                    { label:'Procedure',  value: selected?.procedure || '—' },
                    { label:'Modality',   value: selected?.modality || '—' },
                    { label:'Date & Time',value: form.scheduledAt ? new Date(form.scheduledAt).toLocaleString('en-GB') : '—' },
                    { label:'Room',       value: form.room || '—' },
                    { label:'Technician', value: form.technician || '—' },
                  ].map(({ label, value }) => (
                    <div key={label}>
                      <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', marginBottom:2 }}>{label}</div>
                      <div style={{ color:'#1e293b', fontSize:12, fontWeight:600 }}>{value}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ── RADIOLOGIST REPORT ── */}
          {activeSection === 'report' && (
            <div style={{ display:'flex', flexDirection:'column', gap:20, maxWidth:1100 }}>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:24 }}>
              <div>
                <SectionHead icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>} title="Radiologist Report" sub="Findings, impression & recommendation" />

                {isEdit && selected?.status === 'IN_PROGRESS' && (
                  <InfoBox color="#16a34a">Scan in progress. Enter findings and impression, then Submit Report.</InfoBox>
                )}
                {isEdit && selected?.status === 'REPORTED' && (
                  <InfoBox color="#15803d">Report submitted. Senior radiologist approval required before delivery.</InfoBox>
                )}
                {isEdit && selected?.status === 'APPROVED' && (
                  <InfoBox color="#1d4ed8">Report approved. Click Deliver &amp; Print to send to referring doctor.</InfoBox>
                )}
                {isEdit && selected?.status === 'DELIVERED' && (
                  <InfoBox color="#475569">Report delivered to referring doctor and available in EMR.</InfoBox>
                )}

                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>DICOM Study UID <span style={{ color:'#94a3b8', fontWeight:400, textTransform:'none' }}>(optional)</span></label>
                  <input style={s.input} placeholder="1.2.840.10008…"
                    value={form.studyInstanceUid}
                    onChange={e => set('studyInstanceUid', e.target.value)}
                    disabled={['APPROVED','DELIVERED'].includes(selected?.status)} />
                </div>

                <div style={{ marginBottom:14 }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:5 }}>
                    <label style={{ ...s.label, marginBottom:0 }}>Findings *</label>
                    <button onClick={generateReport} disabled={aiLoading || !form.findings || ['APPROVED','DELIVERED'].includes(selected?.status)}
                      style={{ display:'flex', alignItems:'center', gap:6, padding:'5px 14px',
                        background: aiLoading ? '#e2e8f0' : 'linear-gradient(135deg,#1d4ed8,#1e3a5f)',
                        border:'none', borderRadius:6,
                        cursor:(aiLoading || !form.findings || ['APPROVED','DELIVERED'].includes(selected?.status)) ? 'not-allowed' : 'pointer',
                        color: aiLoading ? '#94a3b8' : '#fff', fontSize:12, fontWeight:600,
                        opacity: (!form.findings || ['APPROVED','DELIVERED'].includes(selected?.status)) ? 0.45 : 1,
                        boxShadow: form.findings && !aiLoading ? '0 2px 10px rgba(29,78,216,0.35)' : 'none',
                        transition:'all 0.2s' }}>
                      {aiLoading
                        ? <><span style={{ width:11,height:11,border:'2px solid #cbd5e1',borderTopColor:'#64748b',borderRadius:'50%',display:'inline-block',animation:'spin 0.8s linear infinite'}}/>Generating…</>
                        : <><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>AI Generate Report</>
                      }
                    </button>
                  </div>
                  <textarea style={{ ...s.input, resize:'vertical', fontFamily:'inherit', lineHeight:1.7 }}
                    rows={7} value={form.findings}
                    placeholder={'Describe imaging findings in detail…\n\ne.g.\nThe lungs are clear bilaterally. No consolidation, effusion or pneumothorax seen. Heart size within normal limits. Mediastinum is not widened.'}
                    onChange={e => { set('findings', e.target.value); setAiResult(null); setAiError(''); }}
                    disabled={['APPROVED','DELIVERED'].includes(selected?.status)} />
                </div>

                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>Impression *</label>
                  <textarea style={{ ...s.input, resize:'vertical', fontFamily:'inherit', lineHeight:1.7, borderColor:'#86efac' }}
                    rows={4} value={form.impression}
                    placeholder={'Radiological interpretation / diagnosis…\n\ne.g.\nNo acute cardiopulmonary abnormality.'}
                    onChange={e => set('impression', e.target.value)}
                    disabled={['APPROVED','DELIVERED'].includes(selected?.status)} />
                </div>

                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>Recommendation</label>
                  <textarea style={{ ...s.input, resize:'vertical', fontFamily:'inherit', lineHeight:1.7 }}
                    rows={3} value={form.recommendation}
                    placeholder="Follow-up imaging, clinical correlation, biopsy recommendation…"
                    onChange={e => set('recommendation', e.target.value)}
                    disabled={['APPROVED','DELIVERED'].includes(selected?.status)} />
                </div>
              </div>

              {/* Live report preview */}
              <div>
                <div style={{ background:'#fff', borderRadius:10, padding:'20px 24px', border:'1px solid #d1d5db',
                  fontFamily:'Georgia,serif', fontSize:12, color:'#1a1a1a', lineHeight:1.8, maxHeight:'80vh', overflowY:'auto' }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:8 }}>
                    <div>
                      <div style={{ fontWeight:700, fontSize:15 }}>Joe HIS</div>
                      <div style={{ fontSize:10, color:'#666' }}>Radiology Department</div>
                    </div>
                    <div style={{ textAlign:'right', fontSize:10, color:'#666' }}>
                      {new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}<br/>
                      <span style={{ fontFamily:'monospace' }}>{selected?.orderNumber}</span>
                    </div>
                  </div>
                  <hr style={{ borderTop:'2px solid #1a1a1a', margin:'6px 0 12px' }} />
                  <div style={{ fontWeight:700, fontSize:14, marginBottom:2 }}>
                    {selected?.patient?.firstName} {selected?.patient?.lastName}
                  </div>
                  <div style={{ color:'#666', fontSize:11, marginBottom:10 }}>{selected?.patient?.mrn}</div>
                  <div style={{ marginBottom:8 }}>
                    <div style={{ fontSize:10, color:'#888', textTransform:'uppercase', letterSpacing:0.5 }}>Examination</div>
                    <div style={{ fontWeight:700, fontSize:14 }}>{form.procedure || selected?.procedure || '—'}</div>
                    <div style={{ fontSize:11, color:'#666' }}>{form.modality || selected?.modality}</div>
                  </div>
                  <hr style={{ borderTop:'1px solid #ddd', margin:'8px 0 10px' }} />
                  <div style={{ marginBottom:10 }}>
                    <div style={{ fontWeight:700, fontSize:10, textTransform:'uppercase', letterSpacing:1, color:'#444', marginBottom:5 }}>Findings</div>
                    <div style={{ background:'#f9fafb', borderLeft:'3px solid #1a1a1a', padding:'8px 12px', whiteSpace:'pre-wrap', fontSize:12, lineHeight:1.7 }}>
                      {form.findings || <span style={{ color:'#aaa', fontStyle:'italic' }}>Awaiting findings…</span>}
                    </div>
                  </div>
                  <div style={{ marginBottom:10 }}>
                    <div style={{ fontWeight:700, fontSize:10, textTransform:'uppercase', letterSpacing:1, color:'#b91c1c', marginBottom:5 }}>Impression</div>
                    <div style={{ background:'#fef2f2', borderLeft:'3px solid #b91c1c', padding:'8px 12px', whiteSpace:'pre-wrap', fontSize:12, lineHeight:1.7 }}>
                      {form.impression || <span style={{ color:'#aaa', fontStyle:'italic' }}>Awaiting impression…</span>}
                    </div>
                  </div>
                  {form.recommendation && (
                    <div style={{ marginBottom:10 }}>
                      <div style={{ fontWeight:700, fontSize:10, textTransform:'uppercase', letterSpacing:1, color:'#1d4ed8', marginBottom:5 }}>Recommendation</div>
                      <div style={{ background:'#eff6ff', borderLeft:'3px solid #1d4ed8', padding:'8px 12px', whiteSpace:'pre-wrap', fontSize:12, lineHeight:1.7 }}>
                        {form.recommendation}
                      </div>
                    </div>
                  )}
                  <div style={{ marginTop:24, display:'flex', justifyContent:'flex-end' }}>
                    <div style={{ textAlign:'center', borderTop:'1px solid #1a1a1a', paddingTop:6, minWidth:180 }}>
                      <div style={{ fontSize:11, fontWeight:600 }}>
                        {selected?.radiologist ? `Dr. ${selected.radiologist.firstName} ${selected.radiologist.lastName}` : 'Radiologist'}
                      </div>
                      <div style={{ fontSize:10, color:'#666' }}>
                        {selected?.radiologist?.specialization || 'Consultant Radiologist'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ── AI landscape strip ── */}
            {aiLoading && (
              <div style={{ background:'#0f172a', borderRadius:10, padding:'20px 24px',
                display:'flex', alignItems:'center', gap:16, border:'1px solid #1e3a5f' }}>
                <div style={{ width:24,height:24,border:'3px solid rgba(255,255,255,0.12)',
                  borderTopColor:'#60a5fa',borderRadius:'50%',flexShrink:0,animation:'spin 0.8s linear infinite'}}/>
                <div>
                  <div style={{ color:'#93c5fd', fontWeight:600, fontSize:13 }}>AI is generating the radiology report…</div>
                  <div style={{ color:'#475569', fontSize:11, marginTop:2 }}>Reading findings · Drafting impression · Checking for critical values</div>
                </div>
                <div style={{ marginLeft:'auto', color:'rgba(255,255,255,0.2)', fontSize:11 }}>Powered by Claude</div>
              </div>
            )}

            {aiError && (
              <div style={{ background:'#fef2f2', border:'1px solid #fecaca', borderRadius:10, padding:'12px 16px', color:'#dc2626', fontSize:13 }}>
                {aiError}
              </div>
            )}

            {aiResult && (() => {
              const urgencyColor = aiResult.urgency === 'CRITICAL' ? '#dc2626' : aiResult.urgency === 'URGENT' ? '#d97706' : '#16a34a';
              const urgencyBg    = aiResult.urgency === 'CRITICAL' ? '#fee2e2' : aiResult.urgency === 'URGENT' ? '#fef3c7' : '#dcfce7';
              return (
                <div style={{ background:'#0f172a', borderRadius:12, overflow:'hidden',
                  border:'1px solid #1e3a5f', boxShadow:'0 4px 24px rgba(15,23,42,0.25)',
                  animation:'fadeUp 0.3s ease' }}>

                  {/* Header row */}
                  <div style={{ background:'#1e3a5f', padding:'12px 20px',
                    display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                    <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#93c5fd" strokeWidth="2"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                      <span style={{ color:'#e2e8f0', fontWeight:700, fontSize:13 }}>AI Radiology Report</span>
                      <span style={{ background:urgencyBg, color:urgencyColor, fontWeight:700, fontSize:11,
                        padding:'2px 10px', borderRadius:20 }}>{aiResult.urgency}</span>
                    </div>
                    <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                      <span style={{ color:'rgba(255,255,255,0.3)', fontSize:10 }}>Powered by Claude · For clinical guidance only</span>
                      <button onClick={() => { setAiResult(null); setAiError(''); }}
                        style={{ background:'rgba(255,255,255,0.1)', border:'none', color:'#94a3b8',
                          borderRadius:4, padding:'3px 10px', cursor:'pointer', fontSize:12 }}>✕ Close</button>
                    </div>
                  </div>

                  {/* Main landscape 4-col grid */}
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1.2fr 1fr 1fr', gap:0 }}>

                    {/* Col 1 — Key Findings */}
                    <div style={{ padding:'14px 16px', borderRight:'1px solid rgba(255,255,255,0.06)' }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
                        <div style={{ color:'#93c5fd', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5 }}>Key Findings</div>
                        {aiResult.urgency !== 'ROUTINE' && (
                          <span style={{ background:urgencyBg, color:urgencyColor, fontSize:9, fontWeight:700,
                            padding:'1px 6px', borderRadius:10 }}>{aiResult.urgency}</span>
                        )}
                      </div>
                      {aiResult.keyFindings?.length > 0
                        ? aiResult.keyFindings.map((f,i) => (
                            <div key={i} style={{ display:'flex', gap:6, marginBottom:5 }}>
                              <span style={{ color:'#93c5fd', fontSize:12, flexShrink:0 }}>▸</span>
                              <span style={{ color:'#cbd5e1', fontSize:11, lineHeight:1.5 }}>{f}</span>
                            </div>
                          ))
                        : <span style={{ color:'#475569', fontSize:11, fontStyle:'italic' }}>No key findings listed</span>
                      }
                    </div>

                    {/* Col 2 — Impression */}
                    <div style={{ padding:'14px 16px', borderRight:'1px solid rgba(255,255,255,0.06)' }}>
                      <div style={{ color:'#86efac', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:8 }}>Impression</div>
                      <p style={{ color:'#e2e8f0', fontSize:11, lineHeight:1.7, margin:0 }}>{aiResult.impression}</p>
                    </div>

                    {/* Col 3 — Recommendations */}
                    <div style={{ padding:'14px 16px', borderRight:'1px solid rgba(255,255,255,0.06)' }}>
                      <div style={{ color:'#fcd34d', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:8 }}>Recommendations</div>
                      {aiResult.recommendations?.map((r,i) => (
                        <div key={i} style={{ display:'flex', gap:6, marginBottom:5 }}>
                          <span style={{ color:'#22c55e', fontSize:12, flexShrink:0 }}>✓</span>
                          <span style={{ color:'#bbf7d0', fontSize:11, lineHeight:1.5 }}>{r}</span>
                        </div>
                      ))}
                    </div>

                    {/* Col 4 — Follow-up Imaging + Critical Alert */}
                    <div style={{ padding:'14px 16px' }}>
                      <div style={{ color:'#fca5a5', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:8 }}>Follow-up Imaging</div>
                      {aiResult.followUpImaging?.length > 0
                        ? aiResult.followUpImaging.map((f,i) => (
                            <div key={i} style={{ color:'#fcd34d', fontSize:11, lineHeight:1.5, marginBottom:3 }}>· {f}</div>
                          ))
                        : <span style={{ color:'#475569', fontSize:11, fontStyle:'italic' }}>None suggested</span>
                      }
                      {aiResult.criticalFindings && (
                        <div style={{ marginTop:12, background:'rgba(220,38,38,0.15)', border:'1px solid rgba(220,38,38,0.4)',
                          borderRadius:8, padding:'10px 12px' }}>
                          <div style={{ color:'#fca5a5', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:4 }}>Critical Alert</div>
                          <div style={{ color:'#fecaca', fontSize:11, lineHeight:1.6 }}>{aiResult.criticalFindings}</div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

// ── Shared components ─────────────────────────────────────────────────────────

function DropList({ children }) {
  return (
    <div style={{ position:'absolute', top:'100%', left:0, right:0, zIndex:999, background:'#ffffff',
      border:'1px solid #e2e8f0', borderRadius:8, boxShadow:'0 8px 24px rgba(0,0,0,0.08)', maxHeight:200, overflowY:'auto' }}>
      {children}
    </div>
  );
}

function DropItem({ children, onMouseDown }) {
  return (
    <div onMouseDown={onMouseDown} style={{ padding:'9px 12px', cursor:'pointer', borderBottom:'1px solid #f1f5f9' }}
      onMouseEnter={e => e.currentTarget.style.background='#f8fafc'}
      onMouseLeave={e => e.currentTarget.style.background='transparent'}>
      {children}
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

function InfoBox({ children, color = '#1d4ed8' }) {
  return (
    <div style={{ background: color + '18', border:`1px solid ${color}44`, borderRadius:8,
      padding:'10px 14px', marginBottom:16, color, fontSize:13 }}>
      {children}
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
