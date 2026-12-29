import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import api from '../../utils/api';
import Can from '../../components/common/Can';

const ADMISSION_TYPES = ['Elective','Emergency','Urgent','Observation','Daycare','Transfer from OPD','Transfer from ER','Transfer from Facility'];
const DISCHARGE_TYPES = ['Recovered','Referred','Against Medical Advice','Absconded','Expired','Transfer'];
const PAYER_TYPES     = ['Cash','Insurance','Corporate','Government','TPA'];

const fmt     = d => d ? new Date(d).toLocaleString('en-IN',  { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }) : '—';
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }) : '—';
const daysSince = d => d ? Math.floor((Date.now() - new Date(d)) / 86400000) : 0;

const s = {
  label:  { display:'block', color:'#64748b', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:0.5, marginBottom:4 },
  input:  { width:'100%', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 12px', fontSize:13, color:'#0f172a', outline:'none', boxSizing:'border-box', background:'#fff' },
  select: { width:'100%', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 12px', fontSize:13, color:'#0f172a', outline:'none', boxSizing:'border-box', background:'#fff' },
  btnPrimary:   { padding:'9px 20px', background:'#1e3a5f', color:'#fff', border:'none', borderRadius:8, fontWeight:700, fontSize:13, cursor:'pointer' },
  btnSave:      { padding:'9px 20px', background:'#0d9488', color:'#fff', border:'none', borderRadius:8, fontWeight:700, fontSize:13, cursor:'pointer' },
  btnSecondary: { padding:'9px 20px', background:'#fff', color:'#374151', border:'1px solid #e2e8f0', borderRadius:8, fontWeight:600, fontSize:13, cursor:'pointer' },
  btnDanger:  { padding:'6px 12px', background:'rgba(239,68,68,0.1)', color:'#dc2626', border:'1px solid rgba(239,68,68,0.3)', borderRadius:6, fontSize:12, fontWeight:600, cursor:'pointer' },
  btnBlue:    { padding:'6px 12px', background:'rgba(29,78,216,0.1)', color:'#1e3a5f', border:'1px solid rgba(29,78,216,0.3)', borderRadius:6, fontSize:12, fontWeight:600, cursor:'pointer' },
  th: { padding:'10px 12px', textAlign:'left', color:'#374151', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, borderBottom:'2px solid #e2e8f0', whiteSpace:'nowrap', background:'#f8fafc' },
  td: { padding:'11px 12px', color:'#374151', fontSize:13, borderBottom:'1px solid #f1f5f9', verticalAlign:'middle' },
  grid2: { display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 },
  grid3: { display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:14, marginBottom:14 },
  card: { background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', padding:'16px 20px', marginBottom:14 },
};

const StatusBadge = ({ status }) => {
  const m = {
    ADMITTED:    { bg:'rgba(16,185,129,0.12)', color:'#059669' },
    DISCHARGED:  { bg:'#f1f5f9', color:'#64748b' },
    TRANSFERRED: { bg:'rgba(245,158,11,0.12)', color:'#d97706' },
    ABSCONDED:   { bg:'rgba(239,68,68,0.12)', color:'#dc2626' },
  }[status] || { bg:'#f1f5f9', color:'#64748b' };
  return <span style={{ background:m.bg, color:m.color, padding:'3px 10px', borderRadius:20, fontSize:11, fontWeight:700 }}>{status}</span>;
};

const BedBadge = ({ status }) => {
  const m = {
    AVAILABLE: { bg:'rgba(16,185,129,0.12)', color:'#059669' },
    OCCUPIED:  { bg:'rgba(239,68,68,0.12)',  color:'#dc2626' },
    CLEANING:  { bg:'rgba(245,158,11,0.12)', color:'#d97706' },
    BLOCKED:   { bg:'#f1f5f9', color:'#64748b' },
  }[status] || { bg:'#f1f5f9', color:'#64748b' };
  return <span style={{ background:m.bg, color:m.color, padding:'2px 8px', borderRadius:20, fontSize:11, fontWeight:700 }}>{status}</span>;
};

const patientName = p => p ? `${p.firstName || ''} ${p.lastName || ''}`.trim() : '—';
const doctorName  = d => d ? `Dr. ${d.firstName || ''} ${d.lastName || ''}`.trim() : '—';

export default function ADT() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') || 'active';

  const [admissions, setAdmissions]   = useState([]);
  const [doctors, setDoctors]         = useState([]);
  const [departments, setDepartments] = useState([]);
  const [wards, setWards]             = useState([]);
  const [beds, setBeds]               = useState([]);
  const [stats, setStats]             = useState({});
  const [payers, setPayers]           = useState([]);
  const [msg, setMsg]                 = useState(null);
  const [saving, setSaving]           = useState(false);
  const [search, setSearch]           = useState('');
  const [bedWardFilter, setBedWardFilter] = useState('');

  // Admit form
  const [form, setForm]             = useState({ admissionType:'Elective', payer:'Cash' });
  const [patSearch, setPatSearch]   = useState('');
  const [patResults, setPatResults] = useState([]);
  const [selPatient, setSelPatient] = useState(null);
  const [filteredBeds, setFilteredBeds] = useState([]);

  // Modals
  const [dischargeModal, setDischargeModal] = useState(null);
  const [dischargeForm, setDischargeForm]   = useState({});
  const [transferModal, setTransferModal]   = useState(null);

  // Pending admission requests
  const [pendingAdmissions, setPendingAdmissions] = useState([]);
  const [confirmModal, setConfirmModal]           = useState(null); // admission object
  const [confirmStep, setConfirmStep]             = useState(1);   // 1=financial, 2=bed, 3=review
  const [confirmForm, setConfirmForm]             = useState({ wardId:'', bedId:'', payer:'', payerVerified:false, insurancePolicyNumber:'', insuranceProvider:'', insuranceApprovalCode:'', depositAmount:'', depositCollected:false, depositReceiptNo:'', authorizationRef:'', payerNotes:'' });
  const [confirmFilteredBeds, setConfirmFilteredBeds] = useState([]);

  const [transferForm, setTransferForm]     = useState({});

  const flash = (text, ok = true) => { setMsg({ text, ok }); setTimeout(() => setMsg(null), 4000); };

  const load = useCallback(async () => {
    try {
      const [admRes, docRes, deptRes, wardRes, bedRes, statRes, pendRes] = await Promise.allSettled([
        api.get('/admissions'),
        api.get('/doctors/active'),
        api.get('/departments'),
        api.get('/wards/active'),
        api.get('/beds'),
        api.get('/admissions/stats'),
        api.get('/admissions/pending'),
      ]);
      if (admRes.status  === 'fulfilled') setAdmissions(admRes.value.data || []);
      if (docRes.status  === 'fulfilled') setDoctors(docRes.value.data || []);
      if (deptRes.status === 'fulfilled') setDepartments(deptRes.value.data || []);
      if (wardRes.status === 'fulfilled') setWards(wardRes.value.data || []);
      if (bedRes.status  === 'fulfilled') setBeds(bedRes.value.data || []);
      if (statRes.status === 'fulfilled') setStats(statRes.value.data || {});
      if (pendRes.status === 'fulfilled') setPendingAdmissions(pendRes.value.data || []);
    } catch {}
  }, []);

  useEffect(() => { load(); }, [load]);

  // Names for the insurance and company fields: only a known payer opens an insurance case
  useEffect(() => { api.get('/payers/active').then(r => setPayers(r.data || [])).catch(() => {}); }, []);

  // Patient live search
  useEffect(() => {
    if (!patSearch || patSearch.length < 2) { setPatResults([]); return; }
    const t = setTimeout(async () => {
      try { const r = await api.get(`/patients/search?q=${encodeURIComponent(patSearch)}`); setPatResults(r.data || []); }
      catch { setPatResults([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [patSearch]);

  // Filter beds by ward selection in form
  useEffect(() => {
    if (!form.wardId) setFilteredBeds(beds.filter(b => b.status === 'AVAILABLE'));
    else setFilteredBeds(beds.filter(b => String(b.ward?.id) === String(form.wardId) && b.status === 'AVAILABLE'));
  }, [form.wardId, beds]);

  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleAdmit = async () => {
    if (!selPatient)         return flash('Select a patient', false);
    if (!form.doctorId)      return flash('Select a doctor', false);
    if (!form.admissionReason) return flash('Admission reason is required', false);
    setSaving(true);
    try {
      await api.post('/admissions', {
        patientId: selPatient.id, doctorId: form.doctorId,
        departmentId: form.departmentId || null,
        wardId: form.wardId || null, bedId: form.bedId || null,
        admissionReason: form.admissionReason,
        admissionType: form.admissionType, payer: form.payer,
      });
      flash('Patient admitted successfully');
      setForm({ admissionType:'Elective', payer:'Cash' });
      setSelPatient(null); setPatSearch('');
      setSearchParams({ tab: 'active' }); load();
    } catch (e) { flash(e.response?.data?.message || 'Admission failed', false); }
    finally { setSaving(false); }
  };

  const handleDischarge = async () => {
    if (!dischargeForm.dischargeType) return flash('Discharge type required', false);
    setSaving(true);
    try {
      await api.post(`/admissions/${dischargeModal.id}/discharge`, dischargeForm);
      flash('Patient discharged'); setDischargeModal(null); setDischargeForm({}); load();
    } catch (e) { flash(e.response?.data?.message || 'Failed', false); }
    finally { setSaving(false); }
  };

  const handleTransfer = async () => {
    setSaving(true);
    try {
      await api.post(`/admissions/${transferModal.id}/transfer`, transferForm);
      flash('Transfer completed'); setTransferModal(null); setTransferForm({}); load();
    } catch (e) { flash(e.response?.data?.message || 'Failed', false); }
    finally { setSaving(false); }
  };

  const active  = admissions.filter(a => a.status === 'ADMITTED');
  const history = admissions.filter(a => a.status !== 'ADMITTED' && a.status !== 'PENDING');

  const filteredActive = active.filter(a => {
    if (!search) return true;
    const q = search.toLowerCase();
    return patientName(a.patient).toLowerCase().includes(q) ||
           (a.admissionNumber || '').toLowerCase().includes(q) ||
           (a.ward?.wardName || '').toLowerCase().includes(q) ||
           doctorName(a.doctor).toLowerCase().includes(q);
  });

  const filteredHistory = history.filter(a => {
    if (!search) return true;
    const q = search.toLowerCase();
    return patientName(a.patient).toLowerCase().includes(q) ||
           (a.admissionNumber || '').toLowerCase().includes(q);
  });

  // Beds for table view
  const visibleBeds = bedWardFilter
    ? beds.filter(b => String(b.ward?.id) === bedWardFilter)
    : beds;

  return (
    <div style={{ display:'flex', height:'100%', background:'#f8fafc', overflow:'hidden' }}>

      {/* ── CONTENT ──────────────────────────────────────────────────────── */}
      <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden', minWidth:0 }}>

        {/* Top bar: title + search + refresh */}
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
          padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0, gap:12 }}>
          <div style={{ flexShrink:0 }}>
            <h2 style={{ margin:0, color:'#0f172a', fontSize:20, fontWeight:700 }}>Admission</h2>
            <p style={{ margin:0, color:'#64748b', fontSize:12 }}>
              {{ active:'Active Patients', pending:'Pending Requests', admit:'New Admission', discharge:'Discharge',
                 transfer:'Transfer', beds:'Bed Status', history:'History' }[tab] || 'ADT Management'}
            </p>
          </div>
          <div style={{ position:'relative', flex:'1 1 0', maxWidth:340, minWidth:180 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2"
              style={{ position:'absolute', left:9, top:'50%', transform:'translateY(-50%)', pointerEvents:'none' }}>
              <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
            </svg>
            <input placeholder="Search patient, IP#, ward, doctor…" value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ ...s.input, paddingLeft:30 }} />
          </div>
          <button onClick={load} style={{ background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 16px', borderRadius:8, cursor:'pointer', fontSize:13, flexShrink:0, display:'flex', alignItems:'center', gap:6 }}><RefreshCw size={14} /> Refresh</button>
        </div>

        {/* Stats strip */}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(6,1fr)', gap:10, padding:'12px 20px', background:'#f1f5f9', flexShrink:0 }}>
          {[
            { label:'Active Patients',   value: stats.activeAdmissions   ?? active.length,           color:'#059669', bg:'#f0fdf4',
              icon:<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/></svg> },
            { label:'Pending Requests',  value: stats.pendingAdmissions  ?? pendingAdmissions.length, color:'#f59e0b', bg:'#fffbeb',
              icon:<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/></svg> },
            { label:'Today Admitted',    value: stats.todayAdmissions    ?? 0,                        color:'#1e3a5f', bg:'#eff6ff',
              icon:<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 3h18v4H3zM3 9h18v12H3z"/></svg> },
            { label:'Today Discharged',  value: stats.todayDischarges    ?? 0,                        color:'#d97706', bg:'#fffbeb',
              icon:<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/></svg> },
            { label:'Available Beds',    value: stats.availableBeds      ?? 0,                        color:'#059669', bg:'#f0fdf4',
              icon:<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 7h18v13H3z"/><path d="M7 7V5a2 2 0 014 0v2"/></svg> },
            { label:'Occupancy Rate',    value: `${stats.occupancyRate   ?? 0}%`,                     color:'#7c3aed', bg:'#f3e8ff',
              icon:<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg> },
          ].map(st => (
            <div key={st.label} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:'12px 14px', display:'flex', alignItems:'center', gap:10 }}>
              <div style={{ width:32, height:32, borderRadius:8, background:st.bg, display:'flex', alignItems:'center', justifyContent:'center', color:st.color, flexShrink:0 }}>{st.icon}</div>
              <div>
                <div style={{ color:'#64748b', fontSize:10 }}>{st.label}</div>
                <div style={{ color:st.color, fontSize:18, fontWeight:700, lineHeight:1.2 }}>{st.value}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Flash */}
        {msg && (
          <div style={{ background: msg.ok ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
            borderBottom:`1px solid ${msg.ok ? '#6ee7b7' : '#fca5a5'}`,
            color: msg.ok ? '#059669' : '#dc2626',
            padding:'8px 20px', fontSize:13, flexShrink:0 }}>
            {msg.text}
          </div>
        )}

        {/* MAIN CONTENT — only this scrolls */}
        <div style={{ flex:1, overflowY:'auto', padding:20 }}>

          {/* ── ACTIVE PATIENTS ──────────────────────────────────────── */}
          {tab === 'active' && (
            <div>
              <div style={{ marginBottom:14 }}>
                <div style={{ fontWeight:700, color:'#0f172a', fontSize:15 }}>Currently Admitted ({active.length})</div>
              </div>
              <div style={{ background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', overflow:'hidden' }}>
                <div style={{ overflowX:'auto' }}>
                  <table style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead>
                      <tr>{['IP Number','Patient','Age/Sex','Doctor','Department','Ward / Bed','Admitted','Days','Type','Payer','Actions'].map(c =>
                        <th key={c} style={s.th}>{c}</th>)}</tr>
                    </thead>
                    <tbody>
                      {filteredActive.length === 0 && (
                        <tr><td colSpan={11} style={{ ...s.td, textAlign:'center', color:'#94a3b8', padding:40 }}>No active admissions</td></tr>
                      )}
                      {filteredActive.map(a => (
                        <tr key={a.id}>
                          <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f', fontWeight:700 }}>{a.admissionNumber}</td>
                          <td style={s.td}>
                            <div style={{ fontWeight:700, color:'#0f172a' }}>{patientName(a.patient)}</div>
                            <div style={{ color:'#94a3b8', fontSize:11 }}>{a.patient?.mrn}</div>
                          </td>
                          <td style={{ ...s.td, color:'#64748b' }}>
                            {a.patient?.dateOfBirth ? Math.floor((Date.now()-new Date(a.patient.dateOfBirth))/31557600000)+'y' : '—'}
                            {a.patient?.gender ? ` · ${a.patient.gender.charAt(0)}` : ''}
                          </td>
                          <td style={{ ...s.td, fontSize:12 }}>{doctorName(a.doctor)}</td>
                          <td style={{ ...s.td, color:'#64748b', fontSize:12 }}>{a.department?.name || '—'}</td>
                          <td style={s.td}>
                            <div style={{ fontWeight:600, fontSize:12 }}>{a.ward?.wardName || '—'}</div>
                            {a.bed && <div style={{ color:'#1e3a5f', fontSize:11, fontFamily:'monospace' }}>Bed {a.bed.bedNumber}{a.bed.roomNumber ? ` · Rm ${a.bed.roomNumber}` : ''}</div>}
                          </td>
                          <td style={{ ...s.td, color:'#64748b', fontSize:11 }}>{fmt(a.admissionDate)}</td>
                          <td style={s.td}>
                            <span style={{ background:'rgba(29,78,216,0.1)', color:'#1e3a5f', padding:'2px 8px', borderRadius:10, fontSize:12, fontWeight:700 }}>
                              {daysSince(a.admissionDate)}d
                            </span>
                          </td>
                          <td style={{ ...s.td, color:'#64748b', fontSize:12 }}>{a.admissionType || '—'}</td>
                          <td style={{ ...s.td, color:'#64748b', fontSize:12 }}>{a.payer || '—'}</td>
                          <td style={s.td}>
                            <Can any={['ADT_EDIT']}><div style={{ display:'flex', gap:6 }}>
                              <button style={s.btnDanger} onClick={() => { setDischargeModal(a); setDischargeForm({}); }}>Discharge</button>
                              <button style={s.btnBlue}   onClick={() => { setTransferModal(a); setTransferForm({}); }}>Transfer</button>
                            </div></Can>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── PENDING REQUESTS ─────────────────────────────────────── */}
          {tab === 'pending' && (
            <div>
              <div style={{ marginBottom:14, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                <div style={{ fontWeight:700, color:'#0f172a', fontSize:15 }}>
                  Pending Admission Requests ({pendingAdmissions.length})
                </div>
                {pendingAdmissions.length > 0 && (
                  <div style={{ background:'rgba(245,158,11,0.1)', border:'1px solid #fde68a', color:'#92400e',
                    padding:'4px 12px', borderRadius:20, fontSize:12, fontWeight:600 }}>
                    ⏳ Awaiting bed assignment
                  </div>
                )}
              </div>

              {pendingAdmissions.length === 0 ? (
                <div style={{ background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', padding:40, textAlign:'center', color:'#94a3b8' }}>
                  No pending admission requests
                </div>
              ) : (
                <div style={{ background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', overflow:'hidden' }}>
                  <div style={{ overflowX:'auto' }}>
                    <table style={{ width:'100%', borderCollapse:'collapse' }}>
                      <thead>
                        <tr>{['Requested At','Patient','MRN','Doctor','Department','Type','Payer','Reason','Action'].map(c =>
                          <th key={c} style={s.th}>{c}</th>)}</tr>
                      </thead>
                      <tbody>
                        {pendingAdmissions.map(a => (
                          <tr key={a.id}>
                            <td style={{ ...s.td, color:'#64748b', fontSize:11, whiteSpace:'nowrap' }}>{fmt(a.admissionDate)}</td>
                            <td style={s.td}>
                              <div style={{ fontWeight:700, color:'#0f172a' }}>{patientName(a.patient)}</div>
                              <div style={{ color:'#94a3b8', fontSize:11 }}>{a.patient?.phone}</div>
                            </td>
                            <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f', fontSize:12 }}>{a.patient?.mrn || '—'}</td>
                            <td style={{ ...s.td, fontSize:12 }}>{doctorName(a.doctor)}</td>
                            <td style={{ ...s.td, color:'#64748b', fontSize:12 }}>{a.department?.name || '—'}</td>
                            <td style={{ ...s.td, fontSize:12 }}>{a.admissionType || '—'}</td>
                            <td style={{ ...s.td, fontSize:12 }}>{a.payer || '—'}</td>
                            <td style={{ ...s.td, fontSize:12, maxWidth:200 }}>
                              <div style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{a.admissionReason || '—'}</div>
                            </td>
                            <td style={s.td}>
                              <Can any={['ADT_CREATE', 'ADT_EDIT']}><button style={s.btnSave}
                                onClick={() => {
                                  const pt = a.patient || {};
                                  // Derive payer from patient record: insurancePayer object or payerType string
                                  const ptPayer = pt.insurancePayer?.payerType || pt.payerType || '';
                                  const guessedPayer =
                                    /insurance/i.test(ptPayer) ? 'Insurance' :
                                    /corporate/i.test(ptPayer) ? 'Corporate' :
                                    /government/i.test(ptPayer) ? 'Government' :
                                    /tpa/i.test(ptPayer) ? 'TPA' : 'Cash';
                                  setConfirmModal(a);
                                  setConfirmStep(1);
                                  setConfirmForm({
                                    wardId:'', bedId:'',
                                    payer: guessedPayer,
                                    payerVerified: false,
                                    // Pre-fill insurance fields from patient profile
                                    insuranceProvider:     pt.insurancePayer?.payerName || '',
                                    insurancePolicyNumber: pt.insurancePolicyNumber || '',
                                    insuranceApprovalCode: '',
                                    depositAmount: '', depositCollected: false, depositReceiptNo: '',
                                    authorizationRef: '', payerNotes: '',
                                  });
                                  setConfirmFilteredBeds(beds.filter(b => b.status === 'AVAILABLE'));
                                }}>
                                Assign Bed & Admit
                              </button></Can>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── NEW ADMISSION ─────────────────────────────────────────── */}
          {tab === 'admit' && (
            <div>
              <div style={{ fontWeight:700, color:'#0f172a', fontSize:15, marginBottom:16 }}>New Admission</div>

              {/* Patient search */}
              <div style={{ ...s.card }}>
                <div style={{ fontWeight:600, color:'#374151', fontSize:13, marginBottom:10 }}>Patient Selection</div>
                <label style={s.label}>Search Patient (Name / MRN / Phone) *</label>
                <div style={{ position:'relative' }}>
                  <input value={patSearch} onChange={e => { setPatSearch(e.target.value); setSelPatient(null); }}
                    placeholder="Type to search…" style={s.input} />
                  {patResults.length > 0 && !selPatient && (
                    <div style={{ position:'absolute', top:'100%', left:0, right:0, background:'#fff',
                      border:'1px solid #e2e8f0', borderRadius:8, zIndex:100, maxHeight:200, overflowY:'auto',
                      boxShadow:'0 4px 16px rgba(0,0,0,0.1)' }}>
                      {patResults.map(p => (
                        <div key={p.id} onClick={() => { setSelPatient(p); setPatSearch(patientName(p)); setPatResults([]); }}
                          style={{ padding:'10px 14px', cursor:'pointer', borderBottom:'1px solid #f1f5f9' }}
                          onMouseEnter={e => e.currentTarget.style.background='#f8fafc'}
                          onMouseLeave={e => e.currentTarget.style.background='#fff'}>
                          <div style={{ fontWeight:600, color:'#0f172a' }}>{patientName(p)}</div>
                          <div style={{ color:'#94a3b8', fontSize:11 }}>{p.mrn} · {p.gender} · {p.phone}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {selPatient && (
                  <div style={{ marginTop:10, padding:'10px 14px', background:'#eff6ff', borderRadius:8,
                    border:'1px solid #bfdbfe', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                    <div>
                      <div style={{ fontWeight:700, color:'#1e3a5f' }}>{patientName(selPatient)}</div>
                      <div style={{ color:'#64748b', fontSize:12 }}>{selPatient.mrn} · {selPatient.gender} · {selPatient.phone}</div>
                      {selPatient.dateOfBirth && <div style={{ color:'#94a3b8', fontSize:11 }}>DOB: {fmtDate(selPatient.dateOfBirth)}</div>}
                    </div>
                    <button onClick={() => { setSelPatient(null); setPatSearch(''); }}
                      style={{ background:'none', border:'none', color:'#94a3b8', cursor:'pointer', fontSize:18 }}>✕</button>
                  </div>
                )}
              </div>

              {/* Admission details */}
              <div style={s.card}>
                <div style={{ fontWeight:600, color:'#374151', fontSize:13, marginBottom:12 }}>Admission Details</div>
                <div style={s.grid3}>
                  <div>
                    <label style={s.label}>Admitting Doctor *</label>
                    <select style={s.select} value={form.doctorId || ''} onChange={e => setF('doctorId', e.target.value)}>
                      <option value="">Select doctor…</option>
                      {doctors.map(d => <option key={d.id} value={d.id}>{doctorName(d)}{d.specialization ? ` — ${d.specialization}` : ''}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={s.label}>Department</label>
                    <select style={s.select} value={form.departmentId || ''} onChange={e => setF('departmentId', e.target.value)}>
                      <option value="">Select department…</option>
                      {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={s.label}>Admission Type *</label>
                    <select style={s.select} value={form.admissionType || 'Elective'} onChange={e => setF('admissionType', e.target.value)}>
                      {ADMISSION_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                </div>
                <div style={s.grid3}>
                  <div>
                    <label style={s.label}>Ward</label>
                    <select style={s.select} value={form.wardId || ''} onChange={e => { setF('wardId', e.target.value); setF('bedId', ''); }}>
                      <option value="">Select ward…</option>
                      {wards.map(w => <option key={w.id} value={w.id}>{w.wardName} ({w.wardType || 'General'})</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={s.label}>Bed {filteredBeds.length > 0 ? `(${filteredBeds.length} available)` : '(none available)'}</label>
                    <select style={s.select} value={form.bedId || ''} onChange={e => setF('bedId', e.target.value)}>
                      <option value="">Select bed…</option>
                      {filteredBeds.map(b => (
                        <option key={b.id} value={b.id}>
                          Bed {b.bedNumber}{b.roomNumber ? ` · Rm ${b.roomNumber}` : ''} — {b.bedType || 'General'}{b.chargePerDay ? ` · ₹${b.chargePerDay}/day` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={s.label}>Payer / Payment Mode</label>
                    <select style={s.select} value={form.payer || 'Cash'} onChange={e => setF('payer', e.target.value)}>
                      {PAYER_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                </div>
                <div style={{ marginBottom:14 }}>
                  <label style={s.label}>Admission Reason / Provisional Diagnosis *</label>
                  <textarea rows={3} value={form.admissionReason || ''} onChange={e => setF('admissionReason', e.target.value)}
                    placeholder="Reason for admission, provisional diagnosis…"
                    style={{ ...s.input, resize:'vertical', minHeight:70 }} />
                </div>
                <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
                  <button style={s.btnSecondary} onClick={() => { setForm({ admissionType:'Elective', payer:'Cash' }); setSelPatient(null); setPatSearch(''); }}>Reset</button>
                  <Can any={['ADT_CREATE']}><button style={s.btnPrimary} onClick={handleAdmit} disabled={saving}>{saving ? 'Admitting…' : 'Admit Patient'}</button></Can>
                </div>
              </div>
            </div>
          )}

          {/* ── DISCHARGE ─────────────────────────────────────────────── */}
          {tab === 'discharge' && (
            <div>
              <div style={{ fontWeight:700, color:'#0f172a', fontSize:15, marginBottom:14 }}>Select Patient to Discharge</div>
              <div style={{ background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', overflow:'hidden' }}>
                <table style={{ width:'100%', borderCollapse:'collapse' }}>
                  <thead>
                    <tr>{['IP Number','Patient','Ward / Bed','Doctor','Days Admitted','Action'].map(c => <th key={c} style={s.th}>{c}</th>)}</tr>
                  </thead>
                  <tbody>
                    {active.length === 0 && <tr><td colSpan={6} style={{ ...s.td, textAlign:'center', color:'#94a3b8', padding:40 }}>No active admissions</td></tr>}
                    {active.map(a => (
                      <tr key={a.id}>
                        <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f', fontWeight:700 }}>{a.admissionNumber}</td>
                        <td style={s.td}>
                          <div style={{ fontWeight:700 }}>{patientName(a.patient)}</div>
                          <div style={{ color:'#94a3b8', fontSize:11 }}>{a.patient?.mrn}</div>
                        </td>
                        <td style={s.td}>{a.ward?.wardName || '—'}{a.bed ? ` · Bed ${a.bed.bedNumber}` : ''}</td>
                        <td style={{ ...s.td, fontSize:12 }}>{doctorName(a.doctor)}</td>
                        <td style={s.td}><span style={{ background:'rgba(29,78,216,0.1)', color:'#1e3a5f', padding:'2px 8px', borderRadius:10, fontSize:12, fontWeight:700 }}>{daysSince(a.admissionDate)}d</span></td>
                        <td style={s.td}><Can any={['ADT_EDIT']}><button style={s.btnDanger} onClick={() => { setDischargeModal(a); setDischargeForm({}); }}>Discharge</button></Can></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── TRANSFER ──────────────────────────────────────────────── */}
          {tab === 'transfer' && (
            <div>
              <div style={{ fontWeight:700, color:'#0f172a', fontSize:15, marginBottom:14 }}>Transfer Patient</div>
              <div style={{ background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', overflow:'hidden' }}>
                <table style={{ width:'100%', borderCollapse:'collapse' }}>
                  <thead>
                    <tr>{['IP Number','Patient','Current Ward / Bed','Doctor','Action'].map(c => <th key={c} style={s.th}>{c}</th>)}</tr>
                  </thead>
                  <tbody>
                    {active.length === 0 && <tr><td colSpan={5} style={{ ...s.td, textAlign:'center', color:'#94a3b8', padding:40 }}>No active admissions</td></tr>}
                    {active.map(a => (
                      <tr key={a.id}>
                        <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f', fontWeight:700 }}>{a.admissionNumber}</td>
                        <td style={s.td}>
                          <div style={{ fontWeight:700 }}>{patientName(a.patient)}</div>
                          <div style={{ color:'#94a3b8', fontSize:11 }}>{a.patient?.mrn}</div>
                        </td>
                        <td style={s.td}>{a.ward?.wardName || '—'}{a.bed ? ` · Bed ${a.bed.bedNumber}` : ''}</td>
                        <td style={{ ...s.td, fontSize:12 }}>{doctorName(a.doctor)}</td>
                        <td style={s.td}><Can any={['ADT_EDIT']}><button style={s.btnBlue} onClick={() => { setTransferModal(a); setTransferForm({}); }}>Transfer</button></Can></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── BED STATUS (TABLE) ─────────────────────────────────────── */}
          {tab === 'beds' && (
            <div>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
                <div style={{ fontWeight:700, color:'#0f172a', fontSize:15 }}>Bed Status</div>
                <div style={{ display:'flex', gap:10, alignItems:'center' }}>
                  <select style={{ ...s.select, maxWidth:200 }} value={bedWardFilter} onChange={e => setBedWardFilter(e.target.value)}>
                    <option value="">All Wards</option>
                    {wards.map(w => <option key={w.id} value={w.id}>{w.wardName}</option>)}
                  </select>
                  <div style={{ display:'flex', gap:8 }}>
                    {[
                      { label:'Available', color:'#059669', bg:'rgba(16,185,129,0.1)', count: beds.filter(b=>b.status==='AVAILABLE').length },
                      { label:'Occupied',  color:'#dc2626', bg:'rgba(239,68,68,0.1)',  count: beds.filter(b=>b.status==='OCCUPIED').length },
                    ].map(st => (
                      <span key={st.label} style={{ background:st.bg, color:st.color, padding:'4px 12px', borderRadius:10, fontSize:12, fontWeight:700 }}>
                        {st.label}: {st.count}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div style={{ background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', overflow:'hidden' }}>
                <table style={{ width:'100%', borderCollapse:'collapse' }}>
                  <thead>
                    <tr>{['Bed No.','Room','Ward','Type','Charge/Day','Status','Patient','IP Number','Admitted','Days'].map(c =>
                      <th key={c} style={s.th}>{c}</th>)}</tr>
                  </thead>
                  <tbody>
                    {visibleBeds.length === 0 && (
                      <tr><td colSpan={10} style={{ ...s.td, textAlign:'center', color:'#94a3b8', padding:40 }}>No beds found</td></tr>
                    )}
                    {visibleBeds.map(bed => {
                      const occupant = active.find(a => a.bed?.id === bed.id);
                      return (
                        <tr key={bed.id} style={{ background: bed.status === 'AVAILABLE' ? '#f0fdf4' : bed.status === 'OCCUPIED' ? '#fff5f5' : '#fff' }}>
                          <td style={{ ...s.td, fontWeight:700, color:'#0f172a' }}>Bed {bed.bedNumber}</td>
                          <td style={{ ...s.td, color:'#64748b' }}>{bed.roomNumber || '—'}</td>
                          <td style={{ ...s.td, fontWeight:600 }}>{bed.ward?.wardName || '—'}</td>
                          <td style={{ ...s.td, color:'#64748b' }}>{bed.bedType || 'General'}</td>
                          <td style={{ ...s.td, color:'#059669', fontWeight:600 }}>{bed.chargePerDay ? `₹${bed.chargePerDay}` : '—'}</td>
                          <td style={s.td}><BedBadge status={bed.status} /></td>
                          <td style={s.td}>
                            {occupant ? (
                              <div>
                                <div style={{ fontWeight:700, color:'#0f172a', fontSize:13 }}>{patientName(occupant.patient)}</div>
                                <div style={{ color:'#94a3b8', fontSize:11 }}>{occupant.patient?.mrn}</div>
                              </div>
                            ) : <span style={{ color:'#94a3b8' }}>—</span>}
                          </td>
                          <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f', fontSize:12 }}>
                            {occupant ? occupant.admissionNumber : '—'}
                          </td>
                          <td style={{ ...s.td, color:'#64748b', fontSize:11 }}>
                            {occupant ? fmt(occupant.admissionDate) : '—'}
                          </td>
                          <td style={s.td}>
                            {occupant ? (
                              <span style={{ background:'rgba(29,78,216,0.1)', color:'#1e3a5f', padding:'2px 8px', borderRadius:10, fontSize:12, fontWeight:700 }}>
                                {daysSince(occupant.admissionDate)}d
                              </span>
                            ) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── HISTORY ───────────────────────────────────────────────── */}
          {tab === 'history' && (
            <div>
              <div style={{ marginBottom:14 }}>
                <div style={{ fontWeight:700, color:'#0f172a', fontSize:15 }}>Admission History ({history.length})</div>
              </div>
              <div style={{ background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', overflow:'hidden' }}>
                <table style={{ width:'100%', borderCollapse:'collapse' }}>
                  <thead>
                    <tr>{['IP Number','Patient','Doctor','Ward','Admission Date','Discharge Date','Days','Status','Discharge Type','Final Diagnosis'].map(c =>
                      <th key={c} style={s.th}>{c}</th>)}</tr>
                  </thead>
                  <tbody>
                    {filteredHistory.length === 0 && <tr><td colSpan={10} style={{ ...s.td, textAlign:'center', color:'#94a3b8', padding:40 }}>No past admissions</td></tr>}
                    {filteredHistory.map(a => {
                      const days = a.dischargeDate
                        ? Math.floor((new Date(a.dischargeDate)-new Date(a.admissionDate))/86400000)
                        : daysSince(a.admissionDate);
                      return (
                        <tr key={a.id}>
                          <td style={{ ...s.td, fontFamily:'monospace', color:'#64748b' }}>{a.admissionNumber}</td>
                          <td style={s.td}>
                            <div style={{ fontWeight:700 }}>{patientName(a.patient)}</div>
                            <div style={{ color:'#94a3b8', fontSize:11 }}>{a.patient?.mrn}</div>
                          </td>
                          <td style={{ ...s.td, fontSize:12, color:'#64748b' }}>{doctorName(a.doctor)}</td>
                          <td style={{ ...s.td, color:'#64748b' }}>{a.ward?.wardName || '—'}</td>
                          <td style={{ ...s.td, color:'#64748b', fontSize:11 }}>{fmt(a.admissionDate)}</td>
                          <td style={{ ...s.td, color:'#64748b', fontSize:11 }}>{a.dischargeDate ? fmt(a.dischargeDate) : '—'}</td>
                          <td style={s.td}><span style={{ color:'#64748b', fontSize:12 }}>{days}d</span></td>
                          <td style={s.td}><StatusBadge status={a.status} /></td>
                          <td style={{ ...s.td, color:'#64748b', fontSize:12 }}>{a.dischargeType || '—'}</td>
                          <td style={{ ...s.td, color:'#64748b', fontSize:12 }}>{a.finalDiagnosis || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* ── DISCHARGE MODAL ───────────────────────────────────────────────── */}
      {dischargeModal && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', zIndex:1000,
          display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}>
          <div style={{ background:'#fff', borderRadius:14, width:'100%', maxWidth:560,
            border:'1px solid #e2e8f0', padding:28, boxShadow:'0 8px 32px rgba(0,0,0,0.15)' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
              <h3 style={{ margin:0, color:'#0f172a', fontSize:16, fontWeight:700 }}>Discharge Patient</h3>
              <button onClick={() => setDischargeModal(null)} style={{ background:'none', border:'none', color:'#94a3b8', cursor:'pointer', fontSize:20 }}>✕</button>
            </div>
            <div style={{ padding:'12px 16px', background:'#eff6ff', borderRadius:8, border:'1px solid #bfdbfe', marginBottom:20 }}>
              <div style={{ fontWeight:700, color:'#1e3a5f' }}>{patientName(dischargeModal.patient)}</div>
              <div style={{ color:'#64748b', fontSize:12 }}>{dischargeModal.admissionNumber} · Admitted {fmt(dischargeModal.admissionDate)}</div>
              <div style={{ color:'#64748b', fontSize:12 }}>{dischargeModal.ward?.wardName}{dischargeModal.bed ? ` · Bed ${dischargeModal.bed.bedNumber}` : ''}</div>
            </div>
            <div style={s.grid2}>
              <div>
                <label style={s.label}>Discharge Type *</label>
                <select style={s.select} value={dischargeForm.dischargeType || ''} onChange={e => setDischargeForm(f => ({ ...f, dischargeType: e.target.value }))}>
                  <option value="">Select…</option>
                  {DISCHARGE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label style={s.label}>Final Diagnosis</label>
                <input style={s.input} value={dischargeForm.finalDiagnosis || ''} onChange={e => setDischargeForm(f => ({ ...f, finalDiagnosis: e.target.value }))} placeholder="Final diagnosis…" />
              </div>
            </div>
            <div style={{ marginBottom:16 }}>
              <label style={s.label}>Discharge Summary</label>
              <textarea rows={4} style={{ ...s.input, resize:'vertical' }} value={dischargeForm.dischargeSummary || ''}
                onChange={e => setDischargeForm(f => ({ ...f, dischargeSummary: e.target.value }))}
                placeholder="Clinical summary, treatment given, condition at discharge…" />
            </div>
            <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
              <button style={s.btnSecondary} onClick={() => setDischargeModal(null)}>Cancel</button>
              <button style={{ ...s.btnPrimary, background:'#dc2626' }} onClick={handleDischarge} disabled={saving}>
                {saving ? 'Processing…' : 'Confirm Discharge'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── TRANSFER MODAL ────────────────────────────────────────────────── */}
      {transferModal && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', zIndex:1000,
          display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}>
          <div style={{ background:'#fff', borderRadius:14, width:'100%', maxWidth:480,
            border:'1px solid #e2e8f0', padding:28, boxShadow:'0 8px 32px rgba(0,0,0,0.15)' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
              <h3 style={{ margin:0, color:'#0f172a', fontSize:16, fontWeight:700 }}>Transfer Patient</h3>
              <button onClick={() => setTransferModal(null)} style={{ background:'none', border:'none', color:'#94a3b8', cursor:'pointer', fontSize:20 }}>✕</button>
            </div>
            <div style={{ padding:'12px 16px', background:'#eff6ff', borderRadius:8, border:'1px solid #bfdbfe', marginBottom:20 }}>
              <div style={{ fontWeight:700, color:'#1e3a5f' }}>{patientName(transferModal.patient)}</div>
              <div style={{ color:'#64748b', fontSize:12 }}>Current: {transferModal.ward?.wardName || 'No ward'}{transferModal.bed ? ` · Bed ${transferModal.bed.bedNumber}` : ''}</div>
            </div>
            <div style={s.grid2}>
              <div>
                <label style={s.label}>New Ward</label>
                <select style={s.select} value={transferForm.wardId || ''} onChange={e => setTransferForm(f => ({ ...f, wardId: e.target.value, bedId: '' }))}>
                  <option value="">Select ward…</option>
                  {wards.map(w => <option key={w.id} value={w.id}>{w.wardName}</option>)}
                </select>
              </div>
              <div>
                <label style={s.label}>New Bed</label>
                <select style={s.select} value={transferForm.bedId || ''} onChange={e => setTransferForm(f => ({ ...f, bedId: e.target.value }))}>
                  <option value="">Select bed…</option>
                  {beds.filter(b => b.status === 'AVAILABLE' && (!transferForm.wardId || String(b.ward?.id) === String(transferForm.wardId))).map(b => (
                    <option key={b.id} value={b.id}>Bed {b.bedNumber}{b.roomNumber ? ` · Rm ${b.roomNumber}` : ''} — {b.bedType || 'General'}</option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
              <button style={s.btnSecondary} onClick={() => setTransferModal(null)}>Cancel</button>
              <button style={s.btnSave} onClick={handleTransfer} disabled={saving}>{saving ? 'Transferring…' : 'Confirm Transfer'}</button>
            </div>
          </div>
        </div>
      )}

      {/* ── CONFIRM ADMISSION MODAL — 3-step wizard ───────────────────────── */}
      {confirmModal && (() => {
        const payer = confirmForm.payer || confirmModal.payer || '';
        const isInsurance  = /insurance|tpa/i.test(payer);
        const isCorporate  = /corporate|government/i.test(payer);
        const isCash       = /cash|self/i.test(payer) || (!isInsurance && !isCorporate);
        const selectedBed  = beds.find(b => String(b.id) === String(confirmForm.bedId));
        const selectedWard = wards.find(w => String(w.id) === String(confirmForm.wardId));

        const step1Valid = confirmForm.payerVerified && (
          isInsurance ? (confirmForm.insurancePolicyNumber && confirmForm.insuranceProvider) :
          isCorporate ? !!confirmForm.authorizationRef :
          confirmForm.depositCollected
        );
        const step2Valid = !!confirmForm.bedId;

        const cfSet = (k, v) => setConfirmForm(f => ({ ...f, [k]: v }));

        const StepDot = ({ n, label }) => (
          <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:4 }}>
            <div style={{ width:28, height:28, borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', fontSize:12, fontWeight:700,
              background: confirmStep > n ? '#059669' : confirmStep === n ? '#1e3a5f' : '#e2e8f0',
              color: confirmStep >= n ? '#fff' : '#94a3b8' }}>
              {confirmStep > n ? <Check size={12} /> : n}
            </div>
            <span style={{ fontSize:10, color: confirmStep === n ? '#1e3a5f' : '#94a3b8', fontWeight: confirmStep === n ? 700 : 400, whiteSpace:'nowrap' }}>{label}</span>
          </div>
        );

        return (
          <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:1000, display:'flex', alignItems:'center', justifyContent:'center' }}>
            <div style={{ background:'#fff', borderRadius:14, width:580, maxWidth:'95vw', maxHeight:'90vh', display:'flex', flexDirection:'column', boxShadow:'0 20px 60px rgba(0,0,0,0.25)' }}>

              {/* Header */}
              <div style={{ padding:'20px 24px 16px', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
                  <div>
                    <div style={{ fontSize:16, fontWeight:700, color:'#0f172a' }}>Admit Patient</div>
                    <div style={{ fontSize:12, color:'#64748b', marginTop:2 }}>{patientName(confirmModal.patient)} · {confirmModal.patient?.mrn}</div>
                  </div>
                  <button onClick={() => { setConfirmModal(null); setConfirmStep(1); }}
                    style={{ background:'none', border:'none', fontSize:20, cursor:'pointer', color:'#94a3b8', lineHeight:1, padding:0 }}>×</button>
                </div>
                {/* Step indicators */}
                <div style={{ display:'flex', alignItems:'center', gap:0, marginTop:16 }}>
                  <StepDot n={1} label="Financial Verification" />
                  <div style={{ flex:1, height:2, background: confirmStep > 1 ? '#059669' : '#e2e8f0', margin:'0 8px', marginBottom:20 }} />
                  <StepDot n={2} label="Ward / Bed" />
                  <div style={{ flex:1, height:2, background: confirmStep > 2 ? '#059669' : '#e2e8f0', margin:'0 8px', marginBottom:20 }} />
                  <StepDot n={3} label="Review & Confirm" />
                </div>
              </div>

              {/* Body */}
              <div style={{ flex:1, overflowY:'auto', padding:'20px 24px' }}>

                {/* Doctor request strip */}
                <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'10px 14px', marginBottom:18, display:'flex', gap:16, flexWrap:'wrap' }}>
                  <div><span style={{ fontSize:10, color:'#94a3b8', fontWeight:700, textTransform:'uppercase' }}>Doctor</span><div style={{ fontSize:13, color:'#0f172a', fontWeight:600 }}>{doctorName(confirmModal.doctor)}</div></div>
                  <div><span style={{ fontSize:10, color:'#94a3b8', fontWeight:700, textTransform:'uppercase' }}>Type</span><div style={{ fontSize:13, color:'#0f172a' }}>{confirmModal.admissionType}</div></div>
                  <div><span style={{ fontSize:10, color:'#94a3b8', fontWeight:700, textTransform:'uppercase' }}>Payer (requested)</span><div style={{ fontSize:13, color:'#1e3a5f', fontWeight:700 }}>{confirmModal.payer}</div></div>
                  <div style={{ flex:1 }}><span style={{ fontSize:10, color:'#94a3b8', fontWeight:700, textTransform:'uppercase' }}>Reason</span><div style={{ fontSize:13, color:'#374151' }}>{confirmModal.admissionReason}</div></div>
                </div>

                {/* ── STEP 1: Financial Verification ── */}
                {confirmStep === 1 && (
                  <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
                    <div style={{ background:'#fffbeb', border:'1px solid #fde68a', borderRadius:8, padding:'10px 14px', fontSize:12, color:'#92400e' }}>
                      Verify payment method before assigning a bed. This ensures billing is set up correctly.
                    </div>

                    {/* Payer type selector */}
                    <div>
                      <label style={s.label}>Confirmed Payer / Payment Method <span style={{ color:'#dc2626' }}>*</span></label>
                      <select value={confirmForm.payer || confirmModal.payer} style={s.select}
                        onChange={e => cfSet('payer', e.target.value)}>
                        <option value="">— Select —</option>
                        {['Cash', 'Insurance', 'Corporate', 'Government', 'TPA', 'Self-pay'].map(o => <option key={o} value={o}>{o}</option>)}
                      </select>
                    </div>

                    <datalist id="adt-payers">{payers.map(p => <option key={p.id} value={p.payerName} />)}</datalist>
                    {/* INSURANCE / TPA fields */}
                    {isInsurance && (
                      <div style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:10, padding:14, display:'flex', flexDirection:'column', gap:12 }}>
                        <div style={{ fontSize:12, fontWeight:700, color:'#1e3a5f' }}>Insurance Verification</div>
                        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                          <div>
                            <label style={s.label}>Insurance Provider <span style={{ color:'#dc2626' }}>*</span></label>
                            <input style={s.input} list="adt-payers" placeholder="Choose or type a name" value={confirmForm.insuranceProvider} onChange={e => cfSet('insuranceProvider', e.target.value)} />
                          </div>
                          <div>
                            <label style={s.label}>Policy Number <span style={{ color:'#dc2626' }}>*</span></label>
                            <input style={s.input} placeholder="Policy / Member ID" value={confirmForm.insurancePolicyNumber} onChange={e => cfSet('insurancePolicyNumber', e.target.value)} />
                          </div>
                          <div>
                            <label style={s.label}>Approval / Pre-auth Code</label>
                            <input style={s.input} placeholder="Pre-authorization code" value={confirmForm.insuranceApprovalCode} onChange={e => cfSet('insuranceApprovalCode', e.target.value)} />
                          </div>
                          <div>
                            <label style={s.label}>Coverage Limit (₹)</label>
                            <input style={s.input} type="number" placeholder="Insured amount" value={confirmForm.coverageLimit||''} onChange={e => cfSet('coverageLimit', e.target.value)} />
                          </div>
                        </div>
                        <div>
                          <label style={s.label}>Notes</label>
                          <input style={s.input} placeholder="Any remarks about insurance verification…" value={confirmForm.payerNotes} onChange={e => cfSet('payerNotes', e.target.value)} />
                        </div>
                        <label style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer', fontSize:13, color:'#1e3a5f', fontWeight:600 }}>
                          <input type="checkbox" checked={confirmForm.payerVerified} onChange={e => cfSet('payerVerified', e.target.checked)} style={{ width:16, height:16 }} />
                          Insurance verified — policy is active and covers this admission
                        </label>
                      </div>
                    )}

                    {/* CASH / SELF-PAY fields */}
                    {isCash && !isInsurance && !isCorporate && (
                      <div style={{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:10, padding:14, display:'flex', flexDirection:'column', gap:12 }}>
                        <div style={{ fontSize:12, fontWeight:700, color:'#15803d' }}>Cash / Self-Pay Verification</div>
                        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                          <div>
                            <label style={s.label}>Deposit Amount Collected (₹) <span style={{ color:'#dc2626' }}>*</span></label>
                            <input style={s.input} type="number" placeholder="e.g. 10000" value={confirmForm.depositAmount}
                              onChange={e => {
                                const amt = e.target.value;
                                const receipt = confirmForm.depositReceiptNo ||
                                  (() => { const now = new Date(); return `RCP-${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}-${String(now.getHours()).padStart(2,'0')}${String(now.getMinutes()).padStart(2,'0')}-${Math.floor(1000+Math.random()*9000)}`; })();
                                setConfirmForm(f => ({ ...f, depositAmount: amt, depositReceiptNo: receipt }));
                              }} />
                          </div>
                          <div>
                            <label style={s.label}>Receipt Number</label>
                            <input style={s.input} value={confirmForm.depositReceiptNo} onChange={e => cfSet('depositReceiptNo', e.target.value)} />
                          </div>
                        </div>
                        <div>
                          <label style={s.label}>Notes</label>
                          <input style={s.input} placeholder="Any remarks…" value={confirmForm.payerNotes} onChange={e => cfSet('payerNotes', e.target.value)} />
                        </div>
                        <label style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer', fontSize:13, color:'#15803d', fontWeight:600 }}>
                          <input type="checkbox" checked={confirmForm.depositCollected} onChange={e => { cfSet('depositCollected', e.target.checked); cfSet('payerVerified', e.target.checked); }} style={{ width:16, height:16 }} />
                          Deposit collected and receipt issued
                        </label>
                      </div>
                    )}

                    {/* CORPORATE / GOVERNMENT fields */}
                    {isCorporate && (
                      <div style={{ background:'#faf5ff', border:'1px solid #e9d5ff', borderRadius:10, padding:14, display:'flex', flexDirection:'column', gap:12 }}>
                        <div style={{ fontSize:12, fontWeight:700, color:'#7c3aed' }}>Corporate / Government Verification</div>
                        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                          <div>
                            <label style={s.label}>Company / Department <span style={{ color:'#dc2626' }}>*</span></label>
                            <input style={s.input} list="adt-payers" placeholder="Employer / Govt dept name" value={confirmForm.insuranceProvider} onChange={e => cfSet('insuranceProvider', e.target.value)} />
                          </div>
                          <div>
                            <label style={s.label}>Authorization Reference <span style={{ color:'#dc2626' }}>*</span></label>
                            <input style={s.input} placeholder="Letter / PO reference no." value={confirmForm.authorizationRef} onChange={e => cfSet('authorizationRef', e.target.value)} />
                          </div>
                          <div>
                            <label style={s.label}>Credit Limit (₹)</label>
                            <input style={s.input} type="number" placeholder="Approved credit" value={confirmForm.coverageLimit||''} onChange={e => cfSet('coverageLimit', e.target.value)} />
                          </div>
                        </div>
                        <div>
                          <label style={s.label}>Notes</label>
                          <input style={s.input} placeholder="Any remarks…" value={confirmForm.payerNotes} onChange={e => cfSet('payerNotes', e.target.value)} />
                        </div>
                        <label style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer', fontSize:13, color:'#7c3aed', fontWeight:600 }}>
                          <input type="checkbox" checked={confirmForm.payerVerified} onChange={e => cfSet('payerVerified', e.target.checked)} style={{ width:16, height:16 }} />
                          Authorization letter received and verified
                        </label>
                      </div>
                    )}

                    {!confirmForm.payer && !confirmModal.payer && (
                      <div style={{ color:'#94a3b8', fontSize:13, textAlign:'center', padding:'20px 0' }}>Select a payment method above to continue.</div>
                    )}
                  </div>
                )}

                {/* ── STEP 2: Ward / Bed ── */}
                {confirmStep === 2 && (
                  <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
                    <div>
                      <label style={s.label}>Ward <span style={{ color:'#dc2626' }}>*</span></label>
                      <select value={confirmForm.wardId} style={s.select}
                        onChange={e => {
                          const wId = e.target.value;
                          setConfirmForm(f => ({ ...f, wardId: wId, bedId:'' }));
                          setConfirmFilteredBeds(wId
                            ? beds.filter(b => String(b.ward?.id) === wId && b.status === 'AVAILABLE')
                            : beds.filter(b => b.status === 'AVAILABLE'));
                        }}>
                        <option value="">— Select Ward —</option>
                        {wards.map(w => (
                          <option key={w.id} value={w.id}>
                            {w.wardName}{w.wardType ? ` (${w.wardType})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    {confirmForm.wardId && (
                      <div>
                        <label style={s.label}>Available Bed <span style={{ color:'#dc2626' }}>*</span></label>
                        {confirmFilteredBeds.length === 0 ? (
                          <div style={{ background:'#fef2f2', border:'1px solid #fecaca', borderRadius:8, padding:'10px 14px', fontSize:13, color:'#dc2626' }}>
                            No available beds in this ward. Please select a different ward.
                          </div>
                        ) : (
                          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                            {confirmFilteredBeds.map(b => (
                              <div key={b.id} onClick={() => setConfirmForm(f => ({ ...f, bedId: String(b.id) }))}
                                style={{ border: String(confirmForm.bedId) === String(b.id) ? '2px solid #1e3a5f' : '1px solid #e2e8f0',
                                  borderRadius:8, padding:'10px 12px', cursor:'pointer',
                                  background: String(confirmForm.bedId) === String(b.id) ? '#eff6ff' : '#f8fafc' }}>
                                <div style={{ fontWeight:700, color:'#0f172a', fontSize:13 }}>Bed {b.bedNumber}</div>
                                {b.roomNumber && <div style={{ fontSize:11, color:'#64748b' }}>Room {b.roomNumber}</div>}
                                {b.bedType && <div style={{ fontSize:11, color:'#64748b' }}>{b.bedType}</div>}
                                {String(confirmForm.bedId) === String(b.id) && (
                                  <div style={{ fontSize:10, color:'#1e3a5f', fontWeight:700, marginTop:4, display:'flex', alignItems:'center', gap:4 }}><Check size={12} /> Selected</div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* ── STEP 3: Review & Confirm ── */}
                {confirmStep === 3 && (
                  <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                    <div style={{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:8, padding:'10px 14px', fontSize:13, color:'#15803d', fontWeight:600, display:'flex', alignItems:'center', gap:6 }}>
                      <Check size={13} /> All checks passed — ready to admit
                    </div>

                    {[
                      { title:'Patient', rows:[['Name', patientName(confirmModal.patient)],['MRN', confirmModal.patient?.mrn],['DOB', confirmModal.patient?.dateOfBirth]] },
                      { title:'Admission', rows:[['Doctor', doctorName(confirmModal.doctor)],['Type', confirmModal.admissionType],['Reason', confirmModal.admissionReason]] },
                      { title:'Financial', rows:[['Payer', confirmForm.payer || confirmModal.payer],['Insurance Provider', confirmForm.insuranceProvider||'—'],['Policy / Auth Ref', confirmForm.insurancePolicyNumber || confirmForm.authorizationRef||'—'],['Approval Code', confirmForm.insuranceApprovalCode||'—'],['Deposit Collected', confirmForm.depositAmount ? `₹${confirmForm.depositAmount}` : '—'],['Receipt No.', confirmForm.depositReceiptNo||'—'],['Notes', confirmForm.payerNotes||'—']] },
                      { title:'Ward / Bed', rows:[['Ward', selectedWard?.wardName||'—'],['Bed', selectedBed ? `Bed ${selectedBed.bedNumber}` : '—'],['Room', selectedBed?.roomNumber||'—'],['Bed Type', selectedBed?.bedType||'—']] },
                    ].map(sec => (
                      <div key={sec.title} style={{ border:'1px solid #e2e8f0', borderRadius:8, overflow:'hidden' }}>
                        <div style={{ background:'#f8fafc', padding:'8px 14px', fontSize:11, fontWeight:700, color:'#374151', textTransform:'uppercase', letterSpacing:0.5 }}>{sec.title}</div>
                        <div style={{ padding:'10px 14px', display:'flex', flexDirection:'column', gap:6 }}>
                          {sec.rows.filter(([,v]) => v && v !== '—').map(([k, v]) => (
                            <div key={k} style={{ display:'flex', gap:8 }}>
                              <span style={{ fontSize:11, color:'#94a3b8', minWidth:130, flexShrink:0 }}>{k}</span>
                              <span style={{ fontSize:13, color:'#0f172a' }}>{v}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div style={{ padding:'16px 24px', borderTop:'1px solid #e2e8f0', display:'flex', justifyContent:'space-between', alignItems:'center', flexShrink:0 }}>
                <button style={{ ...s.btnSecondary, display:'flex', alignItems:'center', gap:6 }}
                  onClick={() => { if (confirmStep === 1) { setConfirmModal(null); setConfirmStep(1); } else setConfirmStep(s => s - 1); }}>
                  {confirmStep === 1 ? 'Cancel' : <><ArrowLeft size={14} /> Back</>}
                </button>
                <div style={{ display:'flex', gap:10, alignItems:'center' }}>
                  {confirmStep < 3 && (
                    <button style={{ ...s.btnSave, opacity: (confirmStep === 1 && !step1Valid) || (confirmStep === 2 && !step2Valid) ? 0.5 : 1,
                        cursor: (confirmStep === 1 && !step1Valid) || (confirmStep === 2 && !step2Valid) ? 'not-allowed' : 'pointer',
                        display:'flex', alignItems:'center', gap:6 }}
                      disabled={(confirmStep === 1 && !step1Valid) || (confirmStep === 2 && !step2Valid)}
                      onClick={() => setConfirmStep(s => s + 1)}>
                      <>Next <ArrowRight size={14} /></>
                    </button>
                  )}
                  {confirmStep === 3 && (
                    <button style={{ ...s.btnSave, display:'flex', alignItems:'center', gap:6 }} disabled={saving}
                      onClick={async () => {
                        setSaving(true);
                        try {
                          const res = await api.post(`/admissions/${confirmModal.id}/confirm`, {
                            wardId: confirmForm.wardId || null,
                            bedId:  confirmForm.bedId  || null,
                            payer:  confirmForm.payer  || null,
                            // Becomes the advance on the bill and the insurance case
                            ...(isCash
                              ? { depositCollected: confirmForm.depositCollected, depositAmount: confirmForm.depositAmount || null, depositReceiptNo: confirmForm.depositReceiptNo || null }
                              : { insuranceProvider: confirmForm.insuranceProvider || null, insurancePolicyNumber: isInsurance ? confirmForm.insurancePolicyNumber || null : null, insuranceApprovalCode: isInsurance ? confirmForm.insuranceApprovalCode || null : null, authorizationRef: isCorporate ? confirmForm.authorizationRef || null : null, coverageLimit: confirmForm.coverageLimit || null }),
                            payerNotes: confirmForm.payerNotes || null,
                          });
                          const encNo = res.data?.ipdEncounterNumber;
                          flash(`${patientName(confirmModal.patient)} admitted${encNo ? ` · IP# ${encNo}` : ''}`);
                          setConfirmModal(null); setConfirmStep(1);
                          setConfirmForm({ wardId:'', bedId:'', payer:'', payerVerified:false, insurancePolicyNumber:'', insuranceProvider:'', insuranceApprovalCode:'', depositAmount:'', depositCollected:false, depositReceiptNo:'', authorizationRef:'', payerNotes:'' });
                          setSearchParams({ tab: 'active' }); load();
                        } catch (e) { flash(e.response?.data?.message || 'Failed to admit', false); }
                        finally { setSaving(false); }
                      }}>
                      {saving ? 'Admitting…' : <><Check size={14} /> Confirm Admission</>}
                    </button>
                  )}
                </div>
              </div>

            </div>
          </div>
        );
      })()}

    </div>
  );
}
