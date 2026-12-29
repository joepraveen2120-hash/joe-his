import { useState, useEffect, useCallback } from 'react';
import api from '../../utils/api';
import { isoDate } from '../../components/module/format';
import { useAuth } from '../../context/AuthContext';
import FilterPanel from '../../components/common/FilterPanel';
import Can from '../../components/common/Can';
import { WARD_WRITE, DOCTOR_WRITE, OT_REQUEST } from '../../utils/permissions';
import { RefreshCw, ArrowLeft, User, Stethoscope, Pill, RefreshCw as RotateCw, FileText, Syringe, Building2, LogOut, Sparkles, Check, ArrowRight, Scissors } from 'lucide-react';

// Inject spin keyframe for AI loading spinner (once, idempotent)
if (typeof document !== 'undefined' && !document.getElementById('ipd-spin-kf')) {
  const st = document.createElement('style'); st.id = 'ipd-spin-kf';
  st.textContent = '@keyframes spin { to { transform: rotate(360deg); } }';
  document.head.appendChild(st);
}

// ─── helpers ──────────────────────────────────────────────────────────────────
const fmt     = d => d ? new Date(d).toLocaleString('en-IN',  { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }) : '—';
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }) : '—';
const daysSince = d => d ? Math.floor((Date.now() - new Date(d)) / 86400000) : 0;
const patientName = p => p ? `${p.firstName||''} ${p.lastName||''}`.trim() : '—';
const doctorName  = d => d ? `Dr. ${d.firstName||''} ${d.lastName||''}`.trim() : '—';
const calcAge     = dob => dob ? Math.floor((Date.now() - new Date(dob)) / 31557600000) : '—';

// ─── section definitions ──────────────────────────────────────────────────────
const SECTIONS = [
  { key:'summary',    label:'Patient Summary',      group:'Overview' },
  { key:'vitals',     label:'Vitals',               group:'Monitoring' },
  { key:'nursing',    label:'Nursing Assessment',   group:'Monitoring' },
  { key:'rounds',     label:'Doctor Rounds',        group:'Clinical' },
  { key:'notes',      label:'Progress Notes',       group:'Clinical' },
  { key:'mar',        label:'Medication (MAR)',      group:'Clinical' },
  { key:'otrequests', label:'OT Requests',          group:'Clinical' },
  { key:'reception',  label:'Patient Reception',    group:'Admission' },
  { key:'discharge',  label:'Discharge Planning',   group:'Discharge' },
];

// ─── status badge ─────────────────────────────────────────────────────────────
function Badge({ label, color }) {
  const map = {
    green:  { bg:'#f0fdf4', color:'#059669', border:'#bbf7d0' },
    red:    { bg:'#fef2f2', color:'#dc2626', border:'#fecaca' },
    orange: { bg:'#fffbeb', color:'#d97706', border:'fde68a' },
    blue:   { bg:'#eff6ff', color:'#1e3a5f', border:'#bfdbfe' },
    gray:   { bg:'#f8fafc', color:'#64748b', border:'#e2e8f0' },
    purple: { bg:'#faf5ff', color:'#7c3aed', border:'#e9d5ff' },
  };
  const c = map[color] || map.gray;
  return (
    <span style={{ display:'inline-block', padding:'3px 10px', borderRadius:99, fontSize:11,
      fontWeight:700, background:c.bg, color:c.color, border:`1px solid ${c.border}` }}>
      {label}
    </span>
  );
}

function marStatusColor(st) {
  return { ADMINISTERED:'green', COMPLETED:'gray', MISSED:'red', HELD:'orange', REFUSED:'red', DUE:'blue' }[st] || 'gray';
}

// ─── IPD list view ────────────────────────────────────────────────────────────
function IPDList({ admissions, loading, onOpen, wardFilter, setWardFilter, wards, search, setSearch, fromDate, setFromDate, toDate, setToDate, stats, onRefresh }) {
  const filtered = admissions.filter(a => {
    if (wardFilter && String(a.ward?.id) !== wardFilter) return false;
    if (fromDate && a.admissionDate && a.admissionDate.slice(0, 10) < fromDate) return false;
    if (toDate   && a.admissionDate && a.admissionDate.slice(0, 10) > toDate)   return false;
    if (search) {
      const q = search.toLowerCase();
      return patientName(a.patient).toLowerCase().includes(q) ||
             (a.admissionNumber||'').toLowerCase().includes(q) ||
             doctorName(a.doctor).toLowerCase().includes(q) ||
             (a.patient?.mrn||'').toLowerCase().includes(q) ||
             (a.ward?.wardName||'').toLowerCase().includes(q);
    }
    return true;
  });

  const activeCount = [search, fromDate, toDate, wardFilter].filter(Boolean).length;

  return (
    <div style={s.page}>
      {/* Header */}
      <div style={{ display:'flex', alignItems:'center', gap:16, padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
        <div style={{ flex:1 }}>
          <h2 style={s.title}>IPD — Inpatient Department</h2>
          <p style={s.sub}>Active inpatient admissions</p>
        </div>
        <input
          placeholder="Search patient, IP#, doctor, MRN…"
          value={search} onChange={e => setSearch(e.target.value)}
          style={{ flex:1, maxWidth:320, background:'#f8fafc', border:'1px solid #e2e8f0',
            borderRadius:8, padding:'8px 12px', color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' }}
        />
        <div style={{ display:'flex', gap:8, alignItems:'center' }}>
          <FilterPanel
            filters={{ search, fromDate, toDate, wardId: wardFilter }}
            activeCount={activeCount}
            statusOptions={[]}
            extraFilters={(draft, set) => (
              <div>
                <div style={{ color:'#94a3b8', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:8 }}>Ward</div>
                <div style={{ position:'relative' }}>
                  <select value={draft.wardId || ''} onChange={e => set('wardId', e.target.value)}
                    style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8,
                      padding:'9px 36px 9px 12px', color:'#0f172a', fontSize:13, outline:'none',
                      appearance:'none', cursor:'pointer', boxSizing:'border-box' }}>
                    <option value="">All Wards</option>
                    {wards.map(w => <option key={w.id} value={w.id}>{w.wardName}</option>)}
                  </select>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5"
                    style={{ position:'absolute', right:12, top:'50%', transform:'translateY(-50%)', pointerEvents:'none' }}>
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </div>
              </div>
            )}
            onApply={f => { setSearch(f.search||''); setFromDate(f.fromDate||''); setToDate(f.toDate||''); setWardFilter(f.wardId||''); }}
            onReset={() => { setSearch(''); setFromDate(''); setToDate(''); setWardFilter(''); }}
          />
          <button onClick={onRefresh} style={{ ...s.btnRefresh, display:'flex', alignItems:'center', gap:6 }}><RefreshCw size={14} /> Refresh</button>
        </div>
      </div>

      {/* Stats strip */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, padding:'12px 20px', flexShrink:0 }}>
        {[
          { label:'Active Patients',  value: admissions.length,          color:'#10b981', bg:'rgba(16,185,129,0.1)'  },
          { label:'Today Admitted',   value: stats.todayAdmissions ?? 0, color:'#3b82f6', bg:'rgba(59,130,246,0.1)'  },
          { label:'Today Discharged', value: stats.todayDischarges ?? 0, color:'#f59e0b', bg:'rgba(245,158,11,0.1)'  },
          { label:'Available Beds',   value: stats.availableBeds   ?? 0, color:'#8b5cf6', bg:'rgba(139,92,246,0.1)'  },
        ].map(st => (
          <div key={st.label} style={{ background:'#fff', borderRadius:10, padding:'12px 16px', border:'1px solid #e2e8f0', display:'flex', alignItems:'center', gap:12, boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
            <div style={{ width:40, height:40, borderRadius:8, background:st.bg, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
              <span style={{ color:st.color, fontSize:13, fontWeight:700 }}>IPD</span>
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
      {/* Table */}
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead>
            <tr>
              {['Admission Date','IP Number','Patient','MRN','Doctor','Dept','Ward / Bed','Days','Type','Status','Action'].map(h => (
                <th key={h} style={s.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={11} style={s.empty}>Loading…</td></tr>
            )}
            {!loading && filtered.length === 0 && (
              <tr><td colSpan={11} style={s.empty}>No admitted patients found.</td></tr>
            )}
            {!loading && filtered.map(a => (
              <tr key={a.id} style={s.tr}>
                <td style={s.td}>{fmtDate(a.admissionDate)}</td>
                <td style={s.td}>
                  <span style={{ fontFamily:'monospace', color:'#1e3a5f', fontWeight:700, fontSize:13 }}>
                    {a.admissionNumber}
                  </span>
                </td>
                <td style={s.td}>
                  <div style={{ fontWeight:600, color:'#0f172a' }}>{patientName(a.patient)}</div>
                  <div style={{ color:'#94a3b8', fontSize:11 }}>
                    {calcAge(a.patient?.dateOfBirth)}y · {a.patient?.gender || '—'}
                  </div>
                </td>
                <td style={s.td}>
                  <span style={{ color:'#1e3a5f', fontSize:12, fontFamily:'monospace' }}>{a.patient?.mrn || '—'}</span>
                </td>
                <td style={s.td}>{doctorName(a.doctor)}</td>
                <td style={s.td}>{a.department?.name || '—'}</td>
                <td style={s.td}>
                  <div style={{ fontWeight:500 }}>{a.ward?.wardName || '—'}</div>
                  {a.bed && <div style={{ color:'#1e3a5f', fontSize:11, fontFamily:'monospace' }}>Bed {a.bed.bedNumber}</div>}
                </td>
                <td style={s.td}>
                  <span style={{ background:'rgba(29,78,216,0.1)', color:'#1e3a5f', padding:'2px 8px', borderRadius:10, fontSize:12, fontWeight:700 }}>
                    {daysSince(a.admissionDate)}d
                  </span>
                </td>
                <td style={s.td}>{a.admissionType || '—'}</td>
                <td style={s.td}><Badge label="Admitted" color="green" /></td>
                <td style={s.td}>
                  <button style={s.btnView} onClick={() => onOpen(a)}>View</button>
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

// ─── IPD chart view ───────────────────────────────────────────────────────────
const sumCard = { background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16, marginBottom:0 };
function SumHead({ children }) {
  return (
    <div style={{ color:'#374151', fontSize:12, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5,
      marginBottom:10, paddingBottom:6, borderBottom:'1px solid #f1f5f9' }}>
      {children}
    </div>
  );
}

function IPDChart({ admission, onBack, doctors, setFlash }) {
  const [section, setSection] = useState('summary');

  // IPD data
  const [vitals,   setVitals]   = useState([]);
  const [nursing,  setNursing]  = useState([]);
  const [rounds,   setRounds]   = useState([]);
  const [notes,    setNotes]    = useState([]);
  const [mar,      setMar]      = useState([]);
  const [loading,  setLoading]  = useState(false);

  const admId = admission.id;

  const loadIPD = useCallback(async () => {
    setLoading(true);
    try {
      const [vR, nR, rR, noR, mR] = await Promise.allSettled([
        api.get(`/ipd/${admId}/vitals`),
        api.get(`/ipd/${admId}/nursing-assessment`),
        api.get(`/ipd/${admId}/rounds`),
        api.get(`/ipd/${admId}/notes`),
        api.get(`/ipd/${admId}/mar`),
      ]);
      if (vR.status  === 'fulfilled') setVitals(vR.value.data   || []);
      if (nR.status  === 'fulfilled') setNursing(nR.value.data  || []);
      if (rR.status  === 'fulfilled') setRounds(rR.value.data   || []);
      if (noR.status === 'fulfilled') setNotes(noR.value.data   || []);
      if (mR.status  === 'fulfilled') setMar(mR.value.data      || []);
    } catch {}
    finally { setLoading(false); }
  }, [admId]);

  useEffect(() => { loadIPD(); }, [loadIPD]);

  const p = admission.patient || {};
  const groups = [...new Set(SECTIONS.map(sc => sc.group))];

  const showFlash = (msg, type='success') => {
    setFlash({ msg, type });
    setTimeout(() => setFlash(null), 4000);
  };

  // vitals strip helpers
  const lv = vitals[0] || null;
  const isAbnormalTemp  = lv && lv.temperature > 38.5;
  const isAbnormalSpo2  = lv && lv.spo2 < 95;
  const isAbnormalPulse = lv && (lv.pulse > 100 || lv.pulse < 60);
  const isAbnormalPain  = lv && lv.painScore >= 7;

  const vitalPills = lv ? [
    lv.temperature   != null && { label:'TEMP',   value:`${lv.temperature} °C`,                                          alert: isAbnormalTemp  },
    lv.pulse         != null && { label:'PULSE',  value:`${lv.pulse} bpm`,                                               alert: isAbnormalPulse },
    (lv.bloodPressureSystolic != null && lv.bloodPressureDiastolic != null) && {
      label:'BP', value:`${lv.bloodPressureSystolic}/${lv.bloodPressureDiastolic} mmHg`, alert: false },
    lv.spo2          != null && { label:'SpO2',   value:`${lv.spo2}%`,                                                   alert: isAbnormalSpo2  },
    lv.respiratoryRate != null && { label:'RR',   value:`${lv.respiratoryRate}/min`,                                     alert: false },
    lv.bloodSugar    != null && { label:'SUGAR',  value:`${lv.bloodSugar} mg/dL`,                                        alert: false },
    lv.weight        != null && { label:'WEIGHT', value:`${lv.weight} kg`,                                               alert: false },
    lv.painScore     != null && { label:'PAIN',   value:`${lv.painScore}/10`,                                            alert: isAbnormalPain  },
  ].filter(Boolean) : [];

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden' }}>

      {/* ── TOP BAR ── */}
      <div style={{ background:'#fff', borderBottom:'1px solid #e2e8f0', padding:'10px 20px', flexShrink:0,
        display:'flex', alignItems:'center', gap:0, justifyContent:'space-between' }}>

        {/* Left side */}
        <div style={{ display:'flex', alignItems:'center', gap:0, flex:1, minWidth:0 }}>
          <button onClick={onBack} style={{ ...s.back, whiteSpace:'nowrap', paddingRight:16, display:'flex', alignItems:'center', gap:6 }}>
            <ArrowLeft size={14} /> Back to IPD List
          </button>
          <div style={{ width:1, height:32, background:'#e2e8f0', flexShrink:0, marginRight:16 }} />
          <div style={{ display:'flex', flexDirection:'column', gap:4, minWidth:0 }}>
            <div style={{ color:'#0f172a', fontSize:16, fontWeight:700, lineHeight:1 }}>{patientName(p)}</div>
            <div style={{ display:'flex', gap:6, flexWrap:'wrap', alignItems:'center' }}>
              {p.mrn && (
                <span style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:6,
                  padding:'2px 8px', fontSize:11, color:'#1e3a5f', fontFamily:'monospace', fontWeight:700 }}>
                  MRN: {p.mrn}
                </span>
              )}
              {(p.gender || p.dateOfBirth) && (
                <span style={{ background:'#f1f5f9', borderRadius:6, padding:'2px 8px', fontSize:11, color:'#374151' }}>
                  {[p.gender, p.dateOfBirth ? `${calcAge(p.dateOfBirth)}y` : null].filter(Boolean).join(' · ')}
                </span>
              )}
              {p.bloodGroup && (
                <span style={{ background:'#fef2f2', border:'1px solid #fecaca', borderRadius:6,
                  padding:'2px 8px', fontSize:11, color:'#dc2626', fontWeight:700 }}>
                  {p.bloodGroup}
                </span>
              )}
              {admission.admissionNumber && (
                <span style={{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:6,
                  padding:'2px 8px', fontSize:11, color:'#059669', fontFamily:'monospace', fontWeight:700 }}>
                  IP# {admission.admissionNumber}
                </span>
              )}
              <span style={{ background:'#f1f5f9', borderRadius:6, padding:'2px 8px', fontSize:11, color:'#374151' }}>
                {daysSince(admission.admissionDate)}d admitted
              </span>
            </div>
          </div>
        </div>

        {/* Right side */}
        <div style={{ display:'flex', alignItems:'center', gap:12, flexShrink:0 }}>
          <div style={{ textAlign:'right' }}>
            <div style={{ color:'#0f172a', fontSize:13, fontWeight:600 }}>{doctorName(admission.doctor)}</div>
            <div style={{ color:'#64748b', fontSize:12 }}>
              {admission.ward?.wardName || '—'}{admission.bed ? ` · Bed ${admission.bed.bedNumber}` : ''}
            </div>
          </div>
          <div style={{ width:1, height:32, background:'#e2e8f0' }} />
          <button style={{ background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151',
            padding:'8px 16px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:600 }}>
            Save Draft
          </button>
          <button disabled style={{ background:'#f8fafc', border:'1px solid #e2e8f0', color:'#94a3b8',
            padding:'8px 16px', borderRadius:8, cursor:'not-allowed', fontSize:13, fontWeight:600 }}>
            Complete &amp; Close
          </button>
        </div>
      </div>

      {/* ── VITALS STRIP ── */}
      {vitalPills.length > 0 && (
        <div style={{ background:'#f8fafc', borderBottom:'1px solid #e2e8f0', padding:'8px 20px',
          flexShrink:0, overflowX:'auto', display:'flex', gap:6, alignItems:'center' }}>
          {vitalPills.map(pill => (
            <div key={pill.label} style={{ display:'flex', flexDirection:'column', alignItems:'center',
              background:'#fff', border:`1px solid ${pill.alert ? '#fecaca' : '#e2e8f0'}`,
              borderRadius:20, padding:'4px 14px', flexShrink:0, minWidth:70 }}>
              <span style={{ color:'#94a3b8', fontSize:9, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, lineHeight:1.2 }}>
                {pill.label}
              </span>
              <span style={{ color: pill.alert ? '#dc2626' : '#0f172a', fontSize:13, fontWeight:700, lineHeight:1.3 }}>
                {pill.value}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* ── BODY: sidebar + scrollable content ── */}
      <div style={{ display:'flex', flex:1, overflow:'hidden' }}>

        {/* LEFT SIDEBAR */}
        <div style={{ width:200, background:'#fff', borderRight:'1px solid #e2e8f0', overflowY:'auto', flexShrink:0, padding:'10px 0' }}>
          {groups.map(group => (
            <div key={group}>
              <div style={{ color:'#94a3b8', fontSize:10, fontWeight:700, textTransform:'uppercase',
                letterSpacing:0.8, padding:'8px 16px 4px' }}>{group}</div>
              {SECTIONS.filter(sc => sc.group === group).map(sc => (
                <button key={sc.key} onClick={() => setSection(sc.key)}
                  style={{ display:'flex', alignItems:'center', gap:8, width:'100%', border:'none',
                    padding:'9px 16px', cursor:'pointer', textAlign:'left',
                    borderLeft: section === sc.key ? '3px solid #1e3a5f' : '3px solid transparent',
                    background:  section === sc.key ? '#eff6ff' : 'transparent' }}>
                  <span style={{ display:'flex', alignItems:'center', color: section === sc.key ? '#1e3a5f' : '#94a3b8' }}>{
                    (({ summary: <User size={14} />, vitals: <Stethoscope size={14} />, nursing: <Pill size={14} />, rounds: <RotateCw size={14} />, notes: <FileText size={14} />, mar: <Syringe size={14} />, otrequests: <Scissors size={14} />, reception: <Building2 size={14} />, discharge: <LogOut size={14} /> })[sc.key] || null)
                  }</span>
                  <span style={{ color: section === sc.key ? '#1e3a5f' : '#64748b',
                    fontSize:13, fontWeight: section === sc.key ? 700 : 400 }}>
                    {sc.label}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>

        {/* SCROLLABLE CONTENT */}
        <div style={{ flex:1, overflowY:'auto', padding:24 }}>
          {loading && <div style={{ color:'#94a3b8', fontSize:14, textAlign:'center', paddingTop:60 }}>Loading chart…</div>}
          {!loading && (
            <>
              {section === 'summary'   && (
                <SectionSummary
                  admission={admission} vitals={vitals} nursing={nursing}
                  rounds={rounds} notes={notes} mar={mar} setSection={setSection}
                />
              )}
              {section === 'vitals'    && <SectionVitals admId={admId} vitals={vitals} setVitals={setVitals} showFlash={showFlash} />}
              {section === 'nursing'   && <SectionNursing admId={admId} nursing={nursing} setNursing={setNursing} showFlash={showFlash} />}
              {section === 'rounds'    && <SectionRounds admId={admId} rounds={rounds} setRounds={setRounds} doctors={doctors} showFlash={showFlash} vitals={vitals} mar={mar} nursing={nursing} admission={admission} />}
              {section === 'notes'     && <SectionNotes admId={admId} notes={notes} setNotes={setNotes} showFlash={showFlash} rounds={rounds} vitals={vitals} admission={admission} />}
              {section === 'mar'        && <SectionMAR admId={admId} mar={mar} setMar={setMar} showFlash={showFlash} />}
              {section === 'otrequests' && <SectionOtRequests admId={admId} showFlash={showFlash} />}
              {section === 'reception' && <SectionReception admId={admId} showFlash={showFlash} />}
              {section === 'discharge' && <SectionDischarge admId={admId} admission={admission} rounds={rounds} vitals={vitals} mar={mar} nursing={nursing} showFlash={showFlash} onDischarged={onBack} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── IPD Vitals Chart ─────────────────────────────────────────────────────────
function ipdSmoothPath(pts) {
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

function IPDVitalsChart({ vitals }) {
  const [hover, setHover] = useState(null);
  if (!vitals) return null;

  const SERIES = [
    { key:'temperature',         label:'Temp (°C)',    color:'#f87171', min:34, max:42,  normal:[36,38],   unit:'°C',    val: parseFloat(vitals.temperature) },
    { key:'pulse',               label:'Pulse (bpm)',  color:'#60a5fa', min:30, max:160, normal:[60,100],  unit:' bpm',  val: parseInt(vitals.pulse) },
    { key:'respiratoryRate',     label:'Resp (/min)',  color:'#a78bfa', min:6,  max:40,  normal:[12,20],   unit:'/min',  val: parseInt(vitals.respiratoryRate) },
    { key:'spo2',                label:'SpO₂ (%)',     color:'#34d399', min:80, max:100, normal:[95,100],  unit:'%',     val: parseInt(vitals.spo2) },
    { key:'bloodSugar',          label:'Sugar (mg/dL)',color:'#fbbf24', min:40, max:300, normal:[70,140],  unit:' mg/dL',val: parseFloat(vitals.bloodSugar) },
  ].filter(s => vitals[s.key] != null && !isNaN(s.val));

  if (vitals.bloodPressureSystolic && vitals.bloodPressureDiastolic) {
    const sys = parseFloat(vitals.bloodPressureSystolic);
    const dia = parseFloat(vitals.bloodPressureDiastolic);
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
  const linePath = ipdSmoothPath(pts);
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
        <linearGradient id="ipdVFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"   stopColor="#2563eb" stopOpacity="0.18"/>
          <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01"/>
        </linearGradient>
        <filter id="ipdVShd"><feDropShadow dx="0" dy="2" stdDeviation="4" floodColor="#0f172a18"/></filter>
      </defs>
      {yTicks.map(t => {
        const gy = m.t + ph - (t / 100) * ph;
        return (
          <g key={t}>
            <line x1={m.l} y1={gy} x2={W - m.r} y2={gy} stroke="#eef1f6" strokeWidth="1"/>
            <text x={m.l - 6} y={gy + 4} textAnchor="end" fontSize="10" fill="#94a3b8" fontFamily="'JetBrains Mono',monospace">{t}%</text>
          </g>
        );
      })}
      {areaPath && <path d={areaPath} fill="url(#ipdVFill)"/>}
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
          <line key="vl" x1={hx} y1={m.t} x2={hx} y2={m.t+ph} stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="6,4"/>,
          <circle key="dot" cx={hx} cy={hy} r="5" fill={col} stroke="#fff" strokeWidth="2"/>,
          <g key="tt">
            <rect x={tx} y={m.t} width={TW} height={TH} rx="5" fill="#fff" stroke="#e7ebf1" strokeWidth="1.5" filter="url(#ipdVShd)"/>
            <text x={tx+12} y={m.t+18} fontSize="12" fontWeight="700" fill="#0f172a" fontFamily="'JetBrains Mono',monospace">{s.label}</text>
            <circle cx={tx+12} cy={m.t+34} r="3" fill={col}/>
            <text x={tx+20} y={m.t+39} fontSize="10" fill={col} fontWeight="700" fontFamily="'JetBrains Mono',monospace">
              {s.val}{s.unit}
              <tspan fill="#94a3b8" fontWeight="400" fontSize="9"> ({isWarn ? '⚠ abnormal' : 'normal'})</tspan>
            </text>
          </g>,
        ];
      })()}
    </svg>
  );
}

// ─── Section: Patient Summary ─────────────────────────────────────────────────
function SectionSummary({ admission, vitals, nursing, rounds, notes, mar, setSection }) {
  const p   = admission.patient || {};
  const lv  = vitals[0]  || null;
  const ln  = nursing[0] || null;
  const lr  = rounds[0]  || null;
  const pendingMAR  = mar.filter(m => m.status === 'DUE').length;
  const admittedMAR = mar.filter(m => m.status === 'ADMINISTERED').length;

  const isAbnormalTemp  = lv && lv.temperature  > 38.5;
  const isAbnormalSpo2  = lv && lv.spo2         < 95;
  const isAbnormalPulse = lv && (lv.pulse > 100 || lv.pulse < 60);
  const isAbnormalPain  = lv && lv.painScore    >= 7;
  const hasAllergy      = ln?.allergyConfirmed && ln?.allergyDetails;

  const KV = ({ label, value, mono, wide }) => (
    <div style={{ display:'flex', flexDirection:'column', gap:1, gridColumn: wide ? 'span 2' : undefined }}>
      <span style={{ fontSize:10, color:'#94a3b8', fontWeight:600, textTransform:'uppercase', letterSpacing:0.4 }}>{label}</span>
      <span style={{ fontSize:13, color:'#0f172a', fontFamily: mono ? 'monospace' : 'inherit', fontWeight: mono ? 700 : 400 }}>{value || '—'}</span>
    </div>
  );

  const Row = ({ label, value, mono, alert }) => (
    <div style={{ display:'flex', gap:8, paddingBottom:6, borderBottom:'1px solid #f1f5f9' }}>
      <span style={{ fontSize:11, color:'#94a3b8', fontWeight:600, minWidth:130, flexShrink:0 }}>{label}</span>
      <span style={{ fontSize:13, color: alert ? '#dc2626' : '#0f172a', fontFamily: mono ? 'monospace' : 'inherit', fontWeight: mono ? 700 : 400 }}>{value || '—'}</span>
    </div>
  );

  const MiniVital = ({ label, value, alert }) => (
    <div style={{ background:'#f8fafc', borderRadius:8, padding:'8px 10px' }}>
      <div style={{ fontSize:10, color:'#94a3b8', fontWeight:600, textTransform:'uppercase', letterSpacing:0.4 }}>{label}</div>
      <div style={{ fontSize:14, fontWeight:700, color: alert ? '#dc2626' : '#0f172a', marginTop:2 }}>{value || '—'}</div>
    </div>
  );

  const Placeholder = ({ text }) => (
    <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'10px 12px', fontSize:12, color:'#94a3b8', fontStyle:'italic' }}>{text}</div>
  );

  const navBtn = (label, key) => (
    <button key={key} onClick={() => setSection(key)}
      style={{ background:'#eff6ff', border:'1px solid #bfdbfe', color:'#1e3a5f',
        padding:'9px 18px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:600, display:'flex', alignItems:'center', gap:6 }}>
      {label} <ArrowRight size={12} />
    </button>
  );

  const SectionBlock = ({ title, children }) => (
    <div style={sumCard}>
      <SumHead>{title}</SumHead>
      {children}
    </div>
  );

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:14 }}>

      {/* ── 1. Patient Information ── */}
      <SectionBlock title="Patient Information" color="#3b82f6">
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap:10 }}>
          <KV label="Full Name"     value={`${p.title||''} ${patientName(p)}`.trim()} />
          <KV label="MRN"           value={p.mrn} mono />
          <KV label="Date of Birth" value={fmtDate(p.dateOfBirth)} />
          <KV label="Age"           value={p.dateOfBirth ? `${calcAge(p.dateOfBirth)} yrs` : '—'} />
          <KV label="Gender"        value={p.gender} />
          <KV label="Blood Group"   value={p.bloodGroup} />
          <KV label="Nationality"   value={p.nationality} />
          <KV label="Marital Status" value={p.maritalStatus} />
          <KV label="Phone"         value={p.phone} />
          <KV label="Email"         value={p.email} />
          <KV label="Emergency Contact" value={p.emergencyContactName ? `${p.emergencyContactName} (${p.emergencyContactRelationship||'—'}) ${p.emergencyContactPhone||''}` : '—'} />
          <KV label="Insurance"     value={p.insurancePolicyNumber || 'Self-pay'} />
        </div>
      </SectionBlock>

      {/* ── 2. Current Admission Details + 3. Ward / Bed ── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
        <SectionBlock title="Current Admission Details" color="#8b5cf6">
          <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
            <Row label="IP Number"      value={admission.admissionNumber} mono />
            <Row label="Admission Date" value={fmt(admission.admissionDate)} />
            <Row label="Admission Type" value={admission.admissionType} />
            <Row label="Payer"          value={admission.payer} />
            <Row label="Doctor"         value={doctorName(admission.doctor)} />
            <Row label="Department"     value={admission.department?.name} />
            <Row label="Days Admitted"  value={`${daysSince(admission.admissionDate)} days`} />
            <Row label="Reason"         value={admission.admissionReason} />
          </div>
        </SectionBlock>

        <SectionBlock title="Ward / Bed Information" color="#06b6d4">
          <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
            <Row label="Ward"       value={admission.ward?.wardName} />
            <Row label="Ward Type"  value={admission.ward?.wardType} />
            <Row label="Bed Number" value={admission.bed ? `Bed ${admission.bed.bedNumber}` : '—'} />
            <Row label="Bed Type"   value={admission.bed?.bedType} />
            <Row label="Bed Status" value={admission.bed?.status} />
          </div>
          {!admission.ward && (
            <div style={{ marginTop:8, background:'#fffbeb', border:'1px solid #fde68a', borderRadius:8, padding:'8px 12px', fontSize:12, color:'#92400e' }}>
              No ward/bed assigned yet — pending nurse confirmation.
            </div>
          )}
        </SectionBlock>
      </div>

      {/* ── 4. Patient Alerts ── */}
      <SectionBlock title="Patient Alerts" color="#ef4444">
        <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
          {hasAllergy ? (
            <div style={{ display:'flex', gap:8, alignItems:'flex-start', background:'#fef2f2', border:'1px solid #fecaca', borderRadius:8, padding:'10px 12px' }}>
              <span style={{ background:'#dc2626', color:'#fff', borderRadius:4, padding:'1px 8px', fontSize:10, fontWeight:700, flexShrink:0 }}>ALLERGY</span>
              <span style={{ fontSize:13, color:'#dc2626', lineHeight:1.5 }}>{ln.allergyDetails}</span>
            </div>
          ) : (
            <div style={{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:8, padding:'10px 12px', fontSize:13, color:'#059669', fontWeight:600, display:'flex', alignItems:'center', gap:4 }}><Check size={13} /> No Known Drug Allergies (NKDA)</div>
          )}
          {isAbnormalPain && (
            <div style={{ display:'flex', gap:8, alignItems:'center', background:'#fffbeb', border:'1px solid #fde68a', borderRadius:8, padding:'8px 12px' }}>
              <span style={{ background:'#d97706', color:'#fff', borderRadius:4, padding:'1px 8px', fontSize:10, fontWeight:700, flexShrink:0 }}>HIGH PAIN</span>
              <span style={{ fontSize:13, color:'#92400e' }}>Pain score {lv.painScore}/10 — requires attention</span>
            </div>
          )}
          {(isAbnormalTemp || isAbnormalSpo2 || isAbnormalPulse) && (
            <div style={{ display:'flex', gap:8, alignItems:'center', background:'#fef2f2', border:'1px solid #fecaca', borderRadius:8, padding:'8px 12px' }}>
              <span style={{ background:'#dc2626', color:'#fff', borderRadius:4, padding:'1px 8px', fontSize:10, fontWeight:700, flexShrink:0 }}>VITALS</span>
              <span style={{ fontSize:13, color:'#dc2626' }}>
                {[isAbnormalTemp && `Temp ${lv.temperature}°C`, isAbnormalSpo2 && `SpO2 ${lv.spo2}%`, isAbnormalPulse && `Pulse ${lv.pulse} bpm`].filter(Boolean).join(' · ')}
              </span>
            </div>
          )}
          {!hasAllergy && !isAbnormalPain && !isAbnormalTemp && !isAbnormalSpo2 && !isAbnormalPulse && (
            <div style={{ color:'#94a3b8', fontSize:13 }}>No active alerts.</div>
          )}
        </div>
      </SectionBlock>

      {/* ── 5 + 6 + 7. Clinical Snapshot (left) + Current Vitals with chart (right) ── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>

        {/* LEFT — Clinical Snapshot + Diagnosis */}
        <SectionBlock title="Clinical Snapshot">
          <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
            <Row label="Chief Complaint"  value={lr?.chiefComplaint || admission.admissionReason} />
            <Row label="Diagnosis"        value={lr?.assessment} />
            <Row label="Plan"             value={lr?.plan} />
            <Row label="Findings"         value={lr?.clinicalFindings} />
            <Row label="Condition"        value={ln?.patientCondition} />
            <Row label="Diet"             value={ln?.dietType} />
            <Row label="Mobility"         value={ln?.mobilityStatus} />
            <Row label="Isolation"        value={ln?.isolationStatus} />
            <Row label="Fall Risk"        value={ln?.fallRiskScore != null ? `${ln.fallRiskScore}/10` : '—'} alert={ln?.fallRiskScore >= 7} />
            <Row label="IV Line"          value={ln?.ivLinePresent ? 'Yes' : 'No'} />
            <Row label="Catheter"         value={ln?.catheterPresent ? 'Yes' : 'No'} />
          </div>
        </SectionBlock>

        {/* RIGHT — Current Vitals grid + chart */}
        <SectionBlock title={lv ? `Current Vitals — ${fmt(lv.recordedAt)}` : 'Current Vitals'}>
          {lv ? (
            <>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                <MiniVital label="Temperature"  value={lv.temperature  != null ? `${lv.temperature} °C`    : null} alert={isAbnormalTemp}  />
                <MiniVital label="Pulse"        value={lv.pulse        != null ? `${lv.pulse} bpm`          : null} alert={isAbnormalPulse} />
                <MiniVital label="Blood Pressure" value={(lv.bloodPressureSystolic != null && lv.bloodPressureDiastolic != null) ? `${lv.bloodPressureSystolic}/${lv.bloodPressureDiastolic}` : null} alert={false} />
                <MiniVital label="SpO₂"         value={lv.spo2         != null ? `${lv.spo2}%`              : null} alert={isAbnormalSpo2}  />
                <MiniVital label="Resp Rate"    value={lv.respiratoryRate != null ? `${lv.respiratoryRate}/min` : null} alert={false} />
                <MiniVital label="Blood Sugar"  value={lv.bloodSugar   != null ? `${lv.bloodSugar} mg/dL`  : null} alert={false} />
                <MiniVital label="Weight"       value={lv.weight       != null ? `${lv.weight} kg`          : null} alert={false} />
                <MiniVital label="Pain Score"   value={lv.painScore    != null ? `${lv.painScore}/10`       : null} alert={isAbnormalPain}  />
              </div>
              <div style={{ marginTop:14, overflow:'visible' }}>
                <IPDVitalsChart vitals={lv} />
              </div>
              {lv.remarks && <div style={{ marginTop:6, fontSize:12, color:'#64748b' }}>Remarks: {lv.remarks}</div>}
            </>
          ) : (
            <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
              <Placeholder text="No vitals recorded yet." />
              <button onClick={() => setSection('vitals')} style={{ alignSelf:'flex-start', background:'#1e3a5f', border:'none', color:'#fff', padding:'8px 16px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:600 }}>
                + Record Vitals
              </button>
            </div>
          )}
        </SectionBlock>
      </div>

      {/* ── 8. Nursing Summary ── */}
      <SectionBlock title="Nursing Summary" color="#ec4899">
        {ln ? (
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
            <KV label="Nurse"           value={ln.nurseName} />
            <KV label="Assessed At"     value={fmt(ln.assessedAt)} />
            <KV label="Condition"       value={ln.patientCondition} />
            <KV label="Diet"            value={ln.dietType} />
            <KV label="Mobility"        value={ln.mobilityStatus} />
            <KV label="Isolation"       value={ln.isolationStatus} />
            <KV label="Attendant"       value={ln.attendantName ? `${ln.attendantName} (${ln.attendantRelation||'—'}) ${ln.attendantPhone||''}` : '—'} wide />
            {ln.nursingNotes && <KV label="Nursing Notes" value={ln.nursingNotes} wide />}
            {ln.handoverNotes && <KV label="Handover Notes" value={ln.handoverNotes} wide />}
          </div>
        ) : (
          <Placeholder text="No nursing assessment recorded yet." />
        )}
      </SectionBlock>

      {/* ── 9. Medication Summary + 10. MAR ── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
        <SectionBlock title="Medication Summary" color="#14b8a6">
          {mar.length === 0 ? (
            <Placeholder text="No medications prescribed yet." />
          ) : (
            <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
              {[...new Map(mar.map(m => [m.medicationName, m])).values()].slice(0, 10).map(m => (
                <span key={m.id} style={{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:20, padding:'4px 12px', fontSize:12, color:'#059669', fontWeight:600 }}>
                  {m.medicationName}{m.dose ? ` ${m.dose}` : ''}{m.route ? ` (${m.route})` : ''}
                </span>
              ))}
            </div>
          )}
        </SectionBlock>

        <SectionBlock title="Medication Administration Record (MAR)" color="#14b8a6">
          <div style={{ display:'flex', gap:16, marginBottom:10 }}>
            {[['Due', pendingMAR, '#dc2626'], ['Administered', admittedMAR, '#059669'], ['Total', mar.length, '#1e3a5f']].map(([l, v, c]) => (
              <div key={l} style={{ textAlign:'center' }}>
                <div style={{ fontSize:20, fontWeight:800, color:c }}>{v}</div>
                <div style={{ fontSize:10, color:'#94a3b8', fontWeight:600 }}>{l}</div>
              </div>
            ))}
          </div>
          {mar.slice(0, 4).map(m => (
            <div key={m.id} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', borderBottom:'1px solid #f1f5f9', paddingBottom:5, marginBottom:5 }}>
              <div>
                <div style={{ fontSize:12, fontWeight:600, color:'#0f172a' }}>{m.medicationName} {m.dose || ''}</div>
                <div style={{ fontSize:10, color:'#94a3b8' }}>{m.route} · {fmt(m.scheduledTime)}</div>
              </div>
              <span style={{ fontSize:10, fontWeight:700, padding:'2px 8px', borderRadius:10,
                background: m.status==='DUE'?'#dbeafe': m.status==='ADMINISTERED'?'#dcfce7':'#f1f5f9',
                color:       m.status==='DUE'?'#1e3a5f': m.status==='ADMINISTERED'?'#15803d':'#64748b' }}>
                {m.status}
              </span>
            </div>
          ))}
          {mar.length > 4 && <div style={{ fontSize:12, color:'#64748b', marginTop:4 }}>+{mar.length - 4} more — <button onClick={() => setSection('mar')} style={{ background:'none', border:'none', color:'#1e3a5f', cursor:'pointer', fontSize:12, fontWeight:600, padding:0, display:'inline-flex', alignItems:'center', gap:4 }}>View MAR <ArrowRight size={12} /></button></div>}
        </SectionBlock>
      </div>

      {/* ── 11. Lab Summary + 12. Radiology Summary ── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
        <SectionBlock title="Laboratory Summary" color="#0ea5e9">
          <Placeholder text="Lab results are linked from OPD orders. View full results in the Lab module." />
        </SectionBlock>
        <SectionBlock title="Radiology Summary" color="#0ea5e9">
          <Placeholder text="Radiology orders are linked from OPD. View full results in the Radiology module." />
        </SectionBlock>
      </div>

      {/* ── 13. Procedures + 14. Surgery / OT Summary ── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
        <SectionBlock title="Procedures" color="#a855f7">
          {rounds.filter(r => r.newOrders && /procedure|dressing|injection|catheter/i.test(r.newOrders)).length > 0 ? (
            rounds.filter(r => r.newOrders).slice(0, 4).map(r => (
              <div key={r.id} style={{ borderBottom:'1px solid #f1f5f9', paddingBottom:6, marginBottom:6 }}>
                <div style={{ fontSize:12, fontWeight:600, color:'#0f172a' }}>{r.newOrders.slice(0,100)}</div>
                <div style={{ fontSize:10, color:'#94a3b8' }}>{fmt(r.roundAt)} · {doctorName(r.doctor)}</div>
              </div>
            ))
          ) : (
            <Placeholder text="No procedures recorded via doctor rounds." />
          )}
        </SectionBlock>
        <SectionBlock title="Surgery / OT Summary" color="#a855f7">
          <Placeholder text="No surgery / OT records linked to this admission." />
        </SectionBlock>
      </div>

      {/* ── 15. Doctor Round Summary ── */}
      <SectionBlock title="Doctor Round Summary" color="#1e3a5f">
        {rounds.length === 0 ? (
          <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
            <Placeholder text="No rounds recorded yet." />
            <button onClick={() => setSection('rounds')} style={{ alignSelf:'flex-start', background:'#1e3a5f', border:'none', color:'#fff', padding:'8px 16px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:600 }}>+ Add Round</button>
          </div>
        ) : (
          <div style={{ display:'flex', flexDirection:'column', gap:0 }}>
            {rounds.slice(0, 5).map((r, i) => (
              <div key={r.id} style={{ display:'flex', gap:12, paddingBottom: i < Math.min(rounds.length,5) - 1 ? 12 : 0 }}>
                <div style={{ display:'flex', flexDirection:'column', alignItems:'center', flexShrink:0 }}>
                  <div style={{ width:10, height:10, borderRadius:'50%', background:'#1e3a5f', marginTop:3 }} />
                  {i < Math.min(rounds.length,5) - 1 && <div style={{ width:2, flex:1, background:'#e2e8f0', minHeight:16, marginTop:2 }} />}
                </div>
                <div style={{ paddingBottom: i < Math.min(rounds.length,5) - 1 ? 4 : 0 }}>
                  <div style={{ display:'flex', gap:8, alignItems:'center', marginBottom:2 }}>
                    <span style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:4, padding:'1px 7px', fontSize:10, color:'#1e3a5f', fontWeight:700 }}>{r.roundType || 'DAILY'}</span>
                    <span style={{ fontSize:12, fontWeight:600, color:'#374151' }}>{doctorName(r.doctor)}</span>
                    <span style={{ fontSize:11, color:'#94a3b8' }}>{fmt(r.roundAt)}</span>
                  </div>
                  {r.assessment && <div style={{ fontSize:12, color:'#64748b', lineHeight:1.5 }}>{r.assessment.slice(0,120)}{r.assessment.length>120?'…':''}</div>}
                  {r.plan && <div style={{ fontSize:12, color:'#374151', marginTop:2 }}>Plan: {r.plan.slice(0,80)}{r.plan.length>80?'…':''}</div>}
                </div>
              </div>
            ))}
            {rounds.length > 5 && <div style={{ fontSize:12, color:'#64748b', marginTop:6 }}>+{rounds.length-5} earlier rounds — <button onClick={() => setSection('rounds')} style={{ background:'none', border:'none', color:'#1e3a5f', cursor:'pointer', fontSize:12, fontWeight:600, padding:0, display:'inline-flex', alignItems:'center', gap:4 }}>View all <ArrowRight size={12} /></button></div>}
          </div>
        )}
      </SectionBlock>

      {/* ── 16. Progress Notes ── */}
      <SectionBlock title="Progress Notes" color="#64748b">
        {notes.length === 0 ? (
          <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
            <Placeholder text="No progress notes recorded yet." />
            <button onClick={() => setSection('notes')} style={{ alignSelf:'flex-start', background:'#1e3a5f', border:'none', color:'#fff', padding:'8px 16px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:600 }}>+ Add Note</button>
          </div>
        ) : (
          <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
            {notes.slice(0, 4).map(n => (
              <div key={n.id} style={{ background:'#f8fafc', borderRadius:8, padding:'10px 12px', border:'1px solid #e2e8f0' }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:4 }}>
                  <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                    <span style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:4, padding:'1px 7px', fontSize:10, color:'#1e3a5f', fontWeight:700 }}>{n.noteType}</span>
                    <span style={{ fontSize:12, fontWeight:600, color:'#374151' }}>{n.enteredBy}</span>
                  </div>
                  <span style={{ fontSize:11, color:'#94a3b8' }}>{fmt(n.noteAt)}</span>
                </div>
                {n.subjective && <div style={{ fontSize:12, color:'#64748b' }}>S: {n.subjective.slice(0,80)}{n.subjective.length>80?'…':''}</div>}
                {n.assessment && <div style={{ fontSize:12, color:'#374151', marginTop:2 }}>A: {n.assessment.slice(0,80)}{n.assessment.length>80?'…':''}</div>}
              </div>
            ))}
            {notes.length > 4 && <button onClick={() => setSection('notes')} style={{ alignSelf:'flex-start', background:'none', border:'none', color:'#1e3a5f', cursor:'pointer', fontSize:12, fontWeight:600, padding:0, display:'inline-flex', alignItems:'center', gap:4 }}>View all {notes.length} notes <ArrowRight size={12} /></button>}
          </div>
        )}
      </SectionBlock>

      {/* ── 17. Intake & Output + 18. Diet Summary ── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
        <SectionBlock title="Intake &amp; Output Chart" color="#f97316">
          <Placeholder text="Intake & output tracking not yet recorded for this admission." />
        </SectionBlock>
        <SectionBlock title="Diet Summary" color="#f97316">
          <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
            <Row label="Diet Type"   value={ln?.dietType} />
            <Row label="Mobility"    value={ln?.mobilityStatus} />
            {!ln && <Placeholder text="No diet information recorded." />}
          </div>
        </SectionBlock>
      </div>

      {/* ── 19. Active Orders + 20. Consultations ── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
        <SectionBlock title="Active Orders" color="#ef4444">
          {mar.filter(m => m.status === 'DUE').length === 0 ? (
            <Placeholder text="No pending orders." />
          ) : (
            <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
              {mar.filter(m => m.status === 'DUE').slice(0, 5).map(m => (
                <div key={m.id} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', background:'#fef2f2', borderRadius:8, padding:'8px 10px', border:'1px solid #fecaca' }}>
                  <div>
                    <div style={{ fontSize:12, fontWeight:600, color:'#dc2626' }}>{m.medicationName} {m.dose || ''}</div>
                    <div style={{ fontSize:10, color:'#94a3b8' }}>{m.route} · Scheduled: {fmt(m.scheduledTime)}</div>
                  </div>
                  <span style={{ fontSize:10, fontWeight:700, background:'#dc2626', color:'#fff', padding:'2px 8px', borderRadius:10 }}>DUE</span>
                </div>
              ))}
            </div>
          )}
        </SectionBlock>
        <SectionBlock title="Consultations" color="#64748b">
          {rounds.filter(r => r.roundType === 'CONSULTANT').length > 0 ? (
            rounds.filter(r => r.roundType === 'CONSULTANT').slice(0, 4).map(r => (
              <div key={r.id} style={{ borderBottom:'1px solid #f1f5f9', paddingBottom:6, marginBottom:6 }}>
                <div style={{ fontSize:12, fontWeight:600, color:'#0f172a' }}>{doctorName(r.doctor)}</div>
                <div style={{ fontSize:11, color:'#94a3b8' }}>{fmt(r.roundAt)}</div>
                {r.assessment && <div style={{ fontSize:12, color:'#64748b', marginTop:2 }}>{r.assessment.slice(0,80)}{r.assessment.length>80?'…':''}</div>}
              </div>
            ))
          ) : (
            <Placeholder text="No consultant referrals recorded." />
          )}
        </SectionBlock>
      </div>

      {/* ── 21. Financial Summary ── */}
      <SectionBlock title="Financial Summary" color="#10b981">
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10 }}>
          <KV label="Payer"          value={admission.payer} />
          <KV label="Admission Type" value={admission.admissionType} />
          <KV label="Insurance"      value={p.insurancePolicyNumber || 'Self-pay'} />
        </div>
        <div style={{ marginTop:8 }}>
          <Placeholder text="Detailed billing is managed in the Billing module." />
        </div>
      </SectionBlock>

      {/* ── 22. Documents ── */}
      <SectionBlock title="Documents" color="#6366f1">
        <Placeholder text="No documents uploaded for this admission. Attach reports, consent forms, and discharge summaries via the Documents module." />
      </SectionBlock>

      {/* ── 23. Timeline ── */}
      <SectionBlock title="Timeline" color="#0f172a">
        <div style={{ display:'flex', flexDirection:'column', gap:0 }}>
          {[
            { date: admission.admissionDate, label: 'Admitted', type: 'admission', color: '#1e3a5f' },
            ...rounds.map(r => ({ date: r.roundAt, label: `${r.roundType || 'DAILY'} Round — ${doctorName(r.doctor)}`, type: 'round', color: '#7c3aed' })),
            ...notes.map(n  => ({ date: n.noteAt,  label: `${n.noteType} Note — ${n.enteredBy}`,                        type: 'note',  color: '#d97706' })),
            ...vitals.map(v => ({ date: v.recordedAt, label: `Vitals recorded by ${v.recordedBy || 'staff'}`,           type: 'vitals',color: '#059669' })),
            ...nursing.map(n => ({ date: n.assessedAt, label: `Nursing assessment — ${n.nurseName || 'nurse'}`,         type: 'nursing',color:'#ec4899' })),
          ].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 10).map((ev, i, arr) => (
            <div key={i} style={{ display:'flex', gap:12, paddingBottom: i < arr.length - 1 ? 10 : 0 }}>
              <div style={{ display:'flex', flexDirection:'column', alignItems:'center', flexShrink:0 }}>
                <div style={{ width:10, height:10, borderRadius:'50%', background: ev.color, marginTop:3 }} />
                {i < arr.length - 1 && <div style={{ width:2, flex:1, background:'#e2e8f0', minHeight:12, marginTop:2 }} />}
              </div>
              <div style={{ paddingBottom: i < arr.length - 1 ? 4 : 0 }}>
                <div style={{ fontSize:12, fontWeight:600, color:'#0f172a' }}>{ev.label}</div>
                <div style={{ fontSize:11, color:'#94a3b8' }}>{fmt(ev.date)}</div>
              </div>
            </div>
          ))}
        </div>
      </SectionBlock>

      {/* ── 24. Pending Tasks ── */}
      <SectionBlock title="Pending Tasks" color="#f59e0b">
        <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
          {pendingMAR > 0 && (
            <div style={{ display:'flex', gap:8, alignItems:'center', background:'#fef2f2', border:'1px solid #fecaca', borderRadius:8, padding:'8px 12px' }}>
              <span style={{ background:'#dc2626', color:'#fff', borderRadius:4, padding:'1px 8px', fontSize:10, fontWeight:700, flexShrink:0 }}>MAR</span>
              <span style={{ fontSize:13, color:'#dc2626' }}>{pendingMAR} medication{pendingMAR > 1 ? 's' : ''} due for administration</span>
              <button onClick={() => setSection('mar')} style={{ marginLeft:'auto', background:'none', border:'none', color:'#dc2626', cursor:'pointer', fontSize:12, fontWeight:600, padding:0, display:'inline-flex', alignItems:'center', gap:4 }}>View <ArrowRight size={12} /></button>
            </div>
          )}
          {!ln && (
            <div style={{ display:'flex', gap:8, alignItems:'center', background:'#fffbeb', border:'1px solid #fde68a', borderRadius:8, padding:'8px 12px' }}>
              <span style={{ background:'#d97706', color:'#fff', borderRadius:4, padding:'1px 8px', fontSize:10, fontWeight:700, flexShrink:0 }}>NURSING</span>
              <span style={{ fontSize:13, color:'#92400e' }}>Nursing assessment not yet completed</span>
              <button onClick={() => setSection('nursing')} style={{ marginLeft:'auto', background:'none', border:'none', color:'#92400e', cursor:'pointer', fontSize:12, fontWeight:600, padding:0, display:'inline-flex', alignItems:'center', gap:4 }}>Do Now <ArrowRight size={12} /></button>
            </div>
          )}
          {!lv && (
            <div style={{ display:'flex', gap:8, alignItems:'center', background:'#fffbeb', border:'1px solid #fde68a', borderRadius:8, padding:'8px 12px' }}>
              <span style={{ background:'#d97706', color:'#fff', borderRadius:4, padding:'1px 8px', fontSize:10, fontWeight:700, flexShrink:0 }}>VITALS</span>
              <span style={{ fontSize:13, color:'#92400e' }}>No vitals recorded yet</span>
              <button onClick={() => setSection('vitals')} style={{ marginLeft:'auto', background:'none', border:'none', color:'#92400e', cursor:'pointer', fontSize:12, fontWeight:600, padding:0, display:'inline-flex', alignItems:'center', gap:4 }}>Record <ArrowRight size={12} /></button>
            </div>
          )}
          {rounds.length === 0 && (
            <div style={{ display:'flex', gap:8, alignItems:'center', background:'#fffbeb', border:'1px solid #fde68a', borderRadius:8, padding:'8px 12px' }}>
              <span style={{ background:'#d97706', color:'#fff', borderRadius:4, padding:'1px 8px', fontSize:10, fontWeight:700, flexShrink:0 }}>ROUND</span>
              <span style={{ fontSize:13, color:'#92400e' }}>No doctor rounds recorded</span>
              <button onClick={() => setSection('rounds')} style={{ marginLeft:'auto', background:'none', border:'none', color:'#92400e', cursor:'pointer', fontSize:12, fontWeight:600, padding:0, display:'inline-flex', alignItems:'center', gap:4 }}>Add <ArrowRight size={12} /></button>
            </div>
          )}
          {pendingMAR === 0 && ln && lv && rounds.length > 0 && (
            <div style={{ color:'#059669', fontSize:13, fontWeight:600, display:'flex', alignItems:'center', gap:4 }}><Check size={13} /> No pending tasks for this patient.</div>
          )}
        </div>
      </SectionBlock>

      {/* ── 25. Discharge Planning ── */}
      <SectionBlock title="Discharge Planning" color="#64748b">
        <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
          <Row label="Expected Discharge" value={lr?.dischargePlan || '—'} />
          <Row label="Discharge Barrier"  value="—" />
        </div>
        <div style={{ marginTop:8 }}>
          <Placeholder text="Full discharge workflow is handled in the Discharge module." />
        </div>
        <button onClick={() => setSection('discharge')} style={{ marginTop:8, background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 16px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:600, display:'flex', alignItems:'center', gap:6 }}>
          Open Discharge Planning <ArrowRight size={12} />
        </button>
      </SectionBlock>

      {/* ── 26. Audit Information ── */}
      <SectionBlock title="Audit Information" color="#94a3b8">
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10 }}>
          <KV label="Admission ID"    value={String(admission.id || '—')} mono />
          <KV label="IP Number"       value={admission.admissionNumber} mono />
          <KV label="Status"          value={admission.status} />
          <KV label="Created By"      value={admission.createdBy} />
          <KV label="Created At"      value={fmt(admission.createdDate)} />
          <KV label="Last Modified"   value={fmt(admission.modifiedDate)} />
          <KV label="Modified By"     value={admission.modifiedBy} />
          <KV label="Vitals Records"  value={String(vitals.length)} />
          <KV label="Rounds"          value={String(rounds.length)} />
          <KV label="Notes"           value={String(notes.length)} />
          <KV label="MAR Entries"     value={String(mar.length)} />
          <KV label="Nursing Records" value={String(nursing.length)} />
        </div>
      </SectionBlock>

      {/* ── Quick Nav ── */}
      <div style={{ display:'flex', gap:10, flexWrap:'wrap', paddingTop:4 }}>
        {[['Record Vitals','vitals'],['Nursing Assessment','nursing'],['Doctor Round','rounds'],['Progress Note','notes'],['MAR','mar'],['Discharge Planning','discharge']].map(([l,k]) => navBtn(l,k))}
      </div>

    </div>
  );
}

// ─── Section: Vitals ──────────────────────────────────────────────────────────
function SectionVitals({ admId, vitals, setVitals, showFlash }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({});
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const r = await api.post(`/ipd/${admId}/vitals`, form);
      setVitals(v => [r.data, ...v]);
      setForm({});
      setShow(false);
      showFlash('Vitals recorded successfully.');
    } catch { showFlash('Failed to save vitals.', 'error'); }
    finally { setSaving(false); }
  };

  const abnormal = (v) => ({
    temperature: v.temperature > 38.5 ? 'red' : null,
    spo2:        v.spo2 < 95          ? 'red' : null,
    pulse:       (v.pulse > 100 || v.pulse < 60) ? 'orange' : null,
    painScore:   v.painScore >= 7     ? 'orange' : null,
  });

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Vitals Monitoring</h3>
        <Can any={WARD_WRITE}><button style={s.btnPrimary} onClick={() => setShow(x => !x)}>
          {show ? 'Cancel' : '+ Record Vitals'}
        </button></Can>
      </div>

      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={s.cardTitle}>New Vitals Entry</div>
          <div style={s.grid4}>
            {[
              ['temperature',    'Temperature (°C)',  'number'],
              ['pulse',          'Pulse (bpm)',        'number'],
              ['respiratoryRate','Resp. Rate (/min)',  'number'],
              ['bloodPressureSystolic','BP Systolic',  'number'],
              ['bloodPressureDiastolic','BP Diastolic','number'],
              ['spo2',           'SpO2 (%)',           'number'],
              ['painScore',      'Pain Score (0-10)', 'number'],
              ['bloodSugar',     'Blood Sugar (mg/dL)','number'],
              ['weight',         'Weight (kg)',        'number'],
            ].map(([k, label, type]) => (
              <div key={k}>
                <label style={s.label}>{label}</label>
                <input type={type} style={s.input} value={form[k]||''} onChange={e => set(k, e.target.value)} />
              </div>
            ))}
          </div>
          <div style={s.grid2}>
            <div>
              <label style={s.label}>Recorded By</label>
              <input style={s.input} value={form.recordedBy||''} onChange={e => set('recordedBy', e.target.value)} placeholder="Nurse / staff name" />
            </div>
            <div>
              <label style={s.label}>Remarks</label>
              <input style={s.input} value={form.remarks||''} onChange={e => set('remarks', e.target.value)} placeholder="Any remarks…" />
            </div>
          </div>
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save Vitals'}</button>
          </div>
        </div>
      )}

      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead>
            <tr>{['Date / Time','Temp °C','Pulse','RR','BP','SpO2','Pain','Sugar','Wt','By','Remarks'].map(h => <th key={h} style={s.th}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {vitals.length === 0 && <tr><td colSpan={11} style={s.empty}>No vitals recorded yet.</td></tr>}
            {vitals.map(v => {
              const ab = abnormal(v);
              const cell = (val, flag) => (
                <td style={{ ...s.td, color: flag ? (flag === 'red' ? '#dc2626' : '#d97706') : '#374151', fontWeight: flag ? 700 : 400 }}>{val ?? '—'}</td>
              );
              return (
                <tr key={v.id} style={s.tr}>
                  <td style={s.td}>{fmt(v.recordedAt)}</td>
                  {cell(v.temperature != null ? `${v.temperature}°C` : '—', ab.temperature)}
                  {cell(v.pulse != null ? `${v.pulse}` : '—', ab.pulse)}
                  <td style={s.td}>{v.respiratoryRate ?? '—'}</td>
                  <td style={s.td}>{(v.bloodPressureSystolic && v.bloodPressureDiastolic) ? `${v.bloodPressureSystolic}/${v.bloodPressureDiastolic}` : '—'}</td>
                  {cell(v.spo2 != null ? `${v.spo2}%` : '—', ab.spo2)}
                  {cell(v.painScore != null ? `${v.painScore}/10` : '—', ab.painScore)}
                  <td style={s.td}>{v.bloodSugar ?? '—'}</td>
                  <td style={s.td}>{v.weight != null ? `${v.weight} kg` : '—'}</td>
                  <td style={s.td}>{v.recordedBy || '—'}</td>
                  <td style={s.td}>{v.remarks || '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Section: Nursing Assessment ──────────────────────────────────────────────
function SectionNursing({ admId, nursing, setNursing, showFlash }) {
  const [show, setShow] = useState(nursing.length === 0);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ allergyConfirmed: false, ivLinePresent: false, catheterPresent: false, drainPresent: false });
  const [expanded, setExpanded] = useState(null);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const r = await api.post(`/ipd/${admId}/nursing-assessment`, form);
      setNursing(n => [r.data, ...n]);
      setShow(false);
      showFlash('Nursing assessment saved.');
    } catch { showFlash('Failed to save.', 'error'); }
    finally { setSaving(false); }
  };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Nursing Assessment</h3>
        <Can any={WARD_WRITE}><button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show ? 'Cancel' : '+ New Assessment'}</button></Can>
      </div>

      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          {/* Vitals on assessment */}
          <div style={s.cardTitle}>Vitals at Assessment</div>
          <div style={s.grid4}>
            {[['temperature','Temp (°C)'],['pulse','Pulse'],['respiratoryRate','Resp. Rate'],['spo2','SpO2 (%)'],['painScore','Pain (0-10)'],['height','Height (cm)'],['weight','Weight (kg)']].map(([k,l]) => (
              <div key={k}><label style={s.label}>{l}</label><input type="number" style={s.input} value={form[k]||''} onChange={e => set(k, e.target.value)} /></div>
            ))}
            <div>
              <label style={s.label}>BP</label>
              <input style={s.input} placeholder="120/80" value={form.bloodPressure||''} onChange={e => set('bloodPressure', e.target.value)} />
            </div>
          </div>

          {/* Clinical status */}
          <div style={s.cardTitle}>Clinical Status</div>
          <div style={s.grid3}>
            <div>
              <label style={s.label}>Patient Condition</label>
              <input style={s.input} value={form.patientCondition||''} onChange={e => set('patientCondition', e.target.value)} placeholder="Stable / Critical…" />
            </div>
            <div>
              <label style={s.label}>Source Location</label>
              <input style={s.input} value={form.sourceLocation||''} onChange={e => set('sourceLocation', e.target.value)} placeholder="ER / OPD / Ambulance" />
            </div>
            <div>
              <label style={s.label}>Diet Type</label>
              <select style={s.input} value={form.dietType||''} onChange={e => set('dietType', e.target.value)}>
                <option value="">Select…</option>
                {['Normal','Soft','Liquid','Diabetic','Renal','NPO','Tube Feeding'].map(o => <option key={o}>{o}</option>)}
              </select>
            </div>
            <div>
              <label style={s.label}>Mobility Status</label>
              <select style={s.input} value={form.mobilityStatus||''} onChange={e => set('mobilityStatus', e.target.value)}>
                <option value="">Select…</option>
                {['Ambulatory','Assisted','Bed Rest','Immobile'].map(o => <option key={o}>{o}</option>)}
              </select>
            </div>
            <div>
              <label style={s.label}>Isolation Status</label>
              <select style={s.input} value={form.isolationStatus||''} onChange={e => set('isolationStatus', e.target.value)}>
                <option value="">Select…</option>
                {['None','Contact','Droplet','Airborne'].map(o => <option key={o}>{o}</option>)}
              </select>
            </div>
          </div>

          {/* Risk scores */}
          <div style={s.cardTitle}>Risk Assessment</div>
          <div style={s.grid3}>
            <div><label style={s.label}>Fall Risk Score (0-10)</label><input type="number" style={s.input} value={form.fallRiskScore||''} onChange={e => set('fallRiskScore', e.target.value)} /></div>
            <div><label style={s.label}>Braden Score (0-23)</label><input type="number" style={s.input} value={form.bradenScore||''} onChange={e => set('bradenScore', e.target.value)} /></div>
          </div>

          {/* Lines */}
          <div style={s.cardTitle}>Lines & Devices</div>
          <div style={{ display:'flex', gap:24, marginBottom:16 }}>
            {[['ivLinePresent','IV Line'],['catheterPresent','Catheter'],['drainPresent','Drain']].map(([k,l]) => (
              <label key={k} style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer', fontSize:13, color:'#374151' }}>
                <input type="checkbox" checked={form[k]||false} onChange={e => set(k, e.target.checked)} />
                {l}
              </label>
            ))}
          </div>

          {/* Allergy */}
          <div style={s.cardTitle}>Allergy</div>
          <div style={{ marginBottom:14 }}>
            <label style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer', fontSize:13, color:'#374151', marginBottom:8 }}>
              <input type="checkbox" checked={form.allergyConfirmed||false} onChange={e => set('allergyConfirmed', e.target.checked)} />
              Allergy Confirmed
            </label>
            {form.allergyConfirmed && (
              <textarea style={s.textarea} placeholder="List allergies and reactions…" value={form.allergyDetails||''} onChange={e => set('allergyDetails', e.target.value)} />
            )}
          </div>

          {/* Attendant */}
          <div style={s.cardTitle}>Attendant</div>
          <div style={s.grid3}>
            {[['attendantName','Attendant Name'],['attendantRelation','Relation'],['attendantPhone','Phone']].map(([k,l]) => (
              <div key={k}><label style={s.label}>{l}</label><input style={s.input} value={form[k]||''} onChange={e => set(k, e.target.value)} /></div>
            ))}
          </div>

          {/* Notes */}
          <div style={s.grid2}>
            <div>
              <label style={s.label}>Handover Notes</label>
              <textarea style={s.textarea} value={form.handoverNotes||''} onChange={e => set('handoverNotes', e.target.value)} />
            </div>
            <div>
              <label style={s.label}>Nursing Notes</label>
              <textarea style={s.textarea} value={form.nursingNotes||''} onChange={e => set('nursingNotes', e.target.value)} />
            </div>
          </div>
          <div style={{ marginBottom:14 }}>
            <label style={s.label}>Nurse Name</label>
            <input style={{ ...s.input, maxWidth:300 }} value={form.nurseName||''} onChange={e => set('nurseName', e.target.value)} />
          </div>
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save Assessment'}</button>
          </div>
        </div>
      )}

      {/* Previous assessments */}
      {nursing.map(n => (
        <div key={n.id} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, marginBottom:10, overflow:'hidden' }}>
          <div onClick={() => setExpanded(expanded === n.id ? null : n.id)}
            style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'12px 16px', cursor:'pointer' }}>
            <div>
              <span style={{ fontWeight:600, color:'#0f172a', fontSize:13 }}>{n.nurseName || 'Nurse'}</span>
              <span style={{ color:'#94a3b8', fontSize:12, marginLeft:10 }}>{fmt(n.assessedAt)}</span>
              {n.patientCondition && <span style={{ marginLeft:10 }}><Badge label={n.patientCondition} color="blue" /></span>}
            </div>
            <span style={{ color:'#94a3b8', fontSize:12 }}>{expanded === n.id ? '▲' : '▼'}</span>
          </div>
          {expanded === n.id && (
            <div style={{ padding:'0 16px 16px', borderTop:'1px solid #f1f5f9' }}>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:8, marginTop:12 }}>
                {[['Temp', n.temperature != null ? `${n.temperature}°C` : '—'], ['Pulse', n.pulse ?? '—'], ['RR', n.respiratoryRate ?? '—'],
                  ['BP', n.bloodPressure || '—'], ['SpO2', n.spo2 != null ? `${n.spo2}%` : '—'], ['Pain', n.painScore != null ? `${n.painScore}/10` : '—'],
                  ['Fall Risk', n.fallRiskScore ?? '—'], ['Braden', n.bradenScore ?? '—']].map(([l, v]) => (
                  <div key={l} style={{ background:'#f8fafc', borderRadius:8, padding:'8px 10px' }}>
                    <div style={{ fontSize:10, color:'#94a3b8', fontWeight:600, textTransform:'uppercase' }}>{l}</div>
                    <div style={{ fontSize:13, fontWeight:700, color:'#0f172a', marginTop:2 }}>{v}</div>
                  </div>
                ))}
              </div>
              {n.nursingNotes && <div style={{ marginTop:10, fontSize:13, color:'#374151' }}><b>Notes:</b> {n.nursingNotes}</div>}
            </div>
          )}
        </div>
      ))}
      {nursing.length === 0 && !show && <div style={{ color:'#94a3b8', fontSize:13, textAlign:'center', padding:40 }}>No nursing assessments recorded.</div>}
    </div>
  );
}

// ─── Section: Doctor Rounds ───────────────────────────────────────────────────
function SectionRounds({ admId, rounds, setRounds, doctors, showFlash, vitals, mar, nursing, admission }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ roundType:'DAILY' });
  const [expanded, setExpanded] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPanel, setAiPanel] = useState(null); // { assessment, plan, chiefComplaint, clinicalFindings }
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const runAI = async () => {
    setAiLoading(true); setAiPanel(null);
    try {
      const lv = vitals[0] || {};
      const ln = nursing[0] || {};
      const p  = admission?.patient || {};
      const age = p.dateOfBirth ? Math.floor((Date.now()-new Date(p.dateOfBirth))/31557600000) : '?';
      const admissionDays = admission?.admissionDate ? Math.floor((Date.now()-new Date(admission.admissionDate))/86400000) : 0;
      const lastRound = rounds[0];

      // MAR summary
      const administered = mar.filter(m => m.status === 'ADMINISTERED').map(m => `${m.medicationName} ${m.dose} ${m.route}`).slice(0,8).join(', ') || 'None';
      const missed = mar.filter(m => m.status === 'MISSED').map(m => m.medicationName).join(', ') || 'None';
      const due = mar.filter(m => m.status === 'DUE').map(m => m.medicationName).join(', ') || 'None';

      const prompt = `You are an experienced hospital physician writing a doctor round note for an inpatient. Generate a concise, clinical round note based on the following patient data.

PATIENT: ${p.firstName} ${p.lastName}, ${age}y ${p.gender || ''}, Blood group: ${p.bloodGroup || 'Unknown'}
ADMISSION: Day ${admissionDays}, Reason: ${admission?.admissionReason || '?'}, Type: ${admission?.admissionType || '?'}
WARD/BED: ${admission?.ward?.wardName || '?'} / Bed ${admission?.bed?.bedNumber || '?'}

LATEST VITALS (most recent):
- Temperature: ${lv.temperature ?? '—'}°C | Pulse: ${lv.pulse ?? '—'} bpm | BP: ${lv.bloodPressureSystolic ?? '—'}/${lv.bloodPressureDiastolic ?? '—'} mmHg
- SpO2: ${lv.spo2 ?? '—'}% | RR: ${lv.respiratoryRate ?? '—'}/min | Pain score: ${lv.painScore ?? '—'}/10
- Blood Sugar: ${lv.bloodSugar ?? '—'} mg/dL | Weight: ${lv.weight ?? '—'} kg

NURSING ASSESSMENT (latest):
- Patient condition: ${ln.patientCondition || '—'} | Diet: ${ln.dietType || '—'} | Mobility: ${ln.mobilityStatus || '—'}
- Fall risk score: ${ln.fallRiskScore ?? '—'} | Braden score: ${ln.bradenScore ?? '—'}
- IV line: ${ln.ivLinePresent ? 'Yes' : 'No'} | Catheter: ${ln.catheterPresent ? 'Yes' : 'No'}
- Nursing notes: ${ln.nursingNotes || '—'}

MEDICATION (MAR):
- Administered: ${administered}
- Missed: ${missed}
- Due: ${due}

PREVIOUS ROUND (last entry):
${lastRound ? `- Type: ${lastRound.roundType}, Assessment: ${lastRound.assessment || '—'}, Plan: ${lastRound.plan || '—'}` : 'No previous rounds'}

Based on this data, generate a structured round note with exactly these sections. Be concise and clinically precise. Use plain text, no markdown.

CHIEF COMPLAINT / CURRENT STATUS:
[2-3 sentences on patient's current complaints and condition]

CLINICAL FINDINGS:
[Interpret the vitals and nursing findings clinically]

ASSESSMENT / DIAGNOSIS:
[Clinical assessment based on available data]

PLAN OF CARE:
[Specific actionable plan for today]

MEDICATION CHANGES:
[Any medication additions, removals, or dose changes today. Write "None" if no changes.]

NEW ORDERS:
[New investigations, consults, or procedures ordered today. Write "None" if no new orders.]

DISCHARGE PLAN:
[Anticipated discharge date and conditions for discharge, or "Not yet planned" if early in admission.]`;

      const res = await api.post('/ai/suggest', { prompt });
      const raw = res.data;
      const text = typeof raw === 'string' ? raw : (typeof raw?.text === 'string' ? raw.text : (typeof raw?.suggestion === 'string' ? raw.suggestion : ''));

      // Parse the structured response
      const extract = (label, next) => {
        const regex = new RegExp(`${label}:\\s*([\\s\\S]*?)(?=${next}:|$)`, 'i');
        const m = text.match(regex);
        return m ? m[1].trim() : '';
      };
      setAiPanel({
        chiefComplaint:    extract('CHIEF COMPLAINT / CURRENT STATUS', 'CLINICAL FINDINGS'),
        clinicalFindings:  extract('CLINICAL FINDINGS', 'ASSESSMENT'),
        assessment:        extract('ASSESSMENT / DIAGNOSIS', 'PLAN OF CARE'),
        plan:              extract('PLAN OF CARE', 'MEDICATION CHANGES'),
        medicationChanges: extract('MEDICATION CHANGES', 'NEW ORDERS'),
        newOrders:         extract('NEW ORDERS', 'DISCHARGE PLAN'),
        dischargePlan:     extract('DISCHARGE PLAN', '$$$'),
      });
    } catch (e) {
      showFlash('AI suggestion failed: ' + (e.response?.data?.message || e.message), 'error');
    } finally { setAiLoading(false); }
  };

  const applyAI = () => {
    if (!aiPanel) return;
    setForm(f => ({ ...f, ...aiPanel }));
    setAiPanel(null);
    setShow(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const r = await api.post(`/ipd/${admId}/rounds`, form);
      setRounds(rs => [r.data, ...rs]);
      setForm({ roundType:'DAILY' });
      setShow(false);
      showFlash('Round saved.');
    } catch { showFlash('Failed to save round.', 'error'); }
    finally { setSaving(false); }
  };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Doctor Rounds</h3>
        <Can any={DOCTOR_WRITE}><div style={{ display:'flex', gap:8 }}>
          <button style={{ ...s.btnPrimary, background:'#7c3aed', display:'flex', alignItems:'center', gap:6 }}
            onClick={runAI} disabled={aiLoading}>
            {aiLoading
              ? <><span style={{ display:'inline-block', width:12, height:12, border:'2px solid rgba(255,255,255,0.3)', borderTopColor:'#fff', borderRadius:'50%', animation:'spin 0.7s linear infinite' }} /> Analysing…</>
              : <><Sparkles size={14} /> AI Round Note</>}
          </button>
          <button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show ? 'Cancel' : '+ New Round'}</button>
        </div></Can>
      </div>

      {/* AI suggestion panel */}
      {aiPanel && (
        <div style={{ background:'#faf5ff', border:'1px solid #c4b5fd', borderRadius:12, padding:18, marginBottom:20 }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <Sparkles size={16} />
              <span style={{ fontSize:13, fontWeight:700, color:'#7c3aed' }}>AI Generated Round Note — Review before using</span>
            </div>
            <div style={{ display:'flex', gap:8 }}>
              <button onClick={applyAI} style={{ background:'#7c3aed', color:'#fff', border:'none', borderRadius:7, padding:'7px 16px', fontSize:13, fontWeight:700, cursor:'pointer' }}>
                Use this Draft ↓
              </button>
              <button onClick={() => setAiPanel(null)} style={{ background:'none', border:'1px solid #c4b5fd', color:'#7c3aed', borderRadius:7, padding:'7px 12px', fontSize:12, cursor:'pointer' }}>
                Discard
              </button>
            </div>
          </div>
          {[['Chief Complaint / Status', aiPanel.chiefComplaint], ['Clinical Findings', aiPanel.clinicalFindings], ['Assessment', aiPanel.assessment], ['Plan of Care', aiPanel.plan]].map(([l, v]) => v ? (
            <div key={l} style={{ marginBottom:12 }}>
              <div style={{ fontSize:10, color:'#7c3aed', fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:4 }}>{l}</div>
              <div style={{ fontSize:13, color:'#1e1b4b', lineHeight:1.7, background:'#fff', border:'1px solid #e9d5ff', borderRadius:6, padding:'8px 12px' }}>{v}</div>
            </div>
          ) : null)}
          <div style={{ fontSize:11, color:'#a78bfa', marginTop:8, display:'flex', alignItems:'center', gap:4 }}><Sparkles size={12} /> AI suggestion — always verify before saving to patient record.</div>
        </div>
      )}

      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={s.grid2}>
            <div>
              <label style={s.label}>Round Type</label>
              <select style={s.input} value={form.roundType} onChange={e => set('roundType', e.target.value)}>
                {['INITIAL','DAILY','CONSULTANT','DUTY'].map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label style={s.label}>Doctor</label>
              <select style={s.input} value={form.doctorId||''} onChange={e => set('doctorId', e.target.value)}>
                <option value="">Select doctor…</option>
                {doctors.map(d => <option key={d.id} value={d.id}>{doctorName(d)}</option>)}
              </select>
            </div>
          </div>
          {[['chiefComplaint','Chief Complaint / Current Complaints'],['clinicalFindings','Clinical Findings'],['assessment','Assessment / Diagnosis'],['plan','Plan of Care'],['medicationChanges','Medication Changes'],['newOrders','New Orders'],['dischargePlan','Discharge Plan']].map(([k,l]) => (
            <div key={k} style={{ marginBottom:12 }}>
              <label style={s.label}>{l}</label>
              <textarea style={s.textarea} value={form[k]||''} onChange={e => set(k, e.target.value)} rows={2} />
            </div>
          ))}
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save Round'}</button>
          </div>
        </div>
      )}

      {rounds.map(r => (
        <div key={r.id} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, marginBottom:10, overflow:'hidden' }}>
          <div onClick={() => setExpanded(expanded === r.id ? null : r.id)}
            style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'12px 16px', cursor:'pointer' }}>
            <div style={{ display:'flex', gap:10, alignItems:'center' }}>
              <Badge label={r.roundType || 'DAILY'} color="blue" />
              <span style={{ fontWeight:600, color:'#0f172a', fontSize:13 }}>{doctorName(r.doctor)}</span>
              <span style={{ color:'#94a3b8', fontSize:12 }}>{fmt(r.roundAt)}</span>
            </div>
            <span style={{ color:'#94a3b8', fontSize:12 }}>{expanded === r.id ? '▲' : '▼'}</span>
          </div>
          {expanded === r.id && (
            <div style={{ padding:'0 16px 16px', borderTop:'1px solid #f1f5f9' }}>
              {[['Chief Complaint',r.chiefComplaint],['Clinical Findings',r.clinicalFindings],['Assessment',r.assessment],['Plan',r.plan],['Medication Changes',r.medicationChanges],['New Orders',r.newOrders],['Discharge Plan',r.dischargePlan]].map(([l,v]) => v ? (
                <div key={l} style={{ marginTop:10 }}>
                  <div style={{ fontSize:11, color:'#94a3b8', fontWeight:600, textTransform:'uppercase', marginBottom:3 }}>{l}</div>
                  <div style={{ fontSize:13, color:'#374151', lineHeight:1.6 }}>{v}</div>
                </div>
              ) : null)}
            </div>
          )}
        </div>
      ))}
      {rounds.length === 0 && !show && <div style={{ color:'#94a3b8', fontSize:13, textAlign:'center', padding:40 }}>No rounds recorded yet.</div>}
    </div>
  );
}

// ─── Section: Progress Notes ──────────────────────────────────────────────────
function SectionNotes({ admId, notes, setNotes, showFlash, rounds, vitals, admission }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ noteType:'DOCTOR' });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPanel, setAiPanel] = useState(null);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const runAI = async () => {
    setAiLoading(true); setAiPanel(null);
    try {
      const lv = vitals[0] || {};
      const lr = rounds[0] || {};
      const p  = admission?.patient || {};
      const age = p.dateOfBirth ? Math.floor((Date.now()-new Date(p.dateOfBirth))/31557600000) : '?';
      const admissionDays = admission?.admissionDate ? Math.floor((Date.now()-new Date(admission.admissionDate))/86400000) : 0;

      const prompt = `You are a hospital physician writing a SOAP progress note for an inpatient. Generate a concise, clinically accurate SOAP note.

PATIENT: ${p.firstName} ${p.lastName}, ${age}y ${p.gender || ''}, Blood group: ${p.bloodGroup || 'Unknown'}
ADMISSION: Day ${admissionDays}, Reason: ${admission?.admissionReason || '?'}, Ward: ${admission?.ward?.wardName || '?'}

LATEST VITALS:
- Temperature: ${lv.temperature ?? '—'}°C | Pulse: ${lv.pulse ?? '—'} bpm | BP: ${lv.bloodPressureSystolic ?? '—'}/${lv.bloodPressureDiastolic ?? '—'} mmHg
- SpO2: ${lv.spo2 ?? '—'}% | RR: ${lv.respiratoryRate ?? '—'}/min | Pain: ${lv.painScore ?? '—'}/10
- Blood Sugar: ${lv.bloodSugar ?? '—'} mg/dL

LATEST DOCTOR ROUND:
- Assessment: ${lr.assessment || '—'}
- Plan: ${lr.plan || '—'}
- Chief Complaint: ${lr.chiefComplaint || '—'}
- Clinical Findings: ${lr.clinicalFindings || '—'}

Write a SOAP progress note based on this data. Be clinical, precise, and concise. Use plain text only.

SUBJECTIVE:
[Patient's current complaints and how they feel, referencing admission reason and any improvement or deterioration]

OBJECTIVE:
[Interpret vitals objectively — note any concerning values, trends, or stable parameters]

ASSESSMENT:
[Clinical assessment integrating the above — overall patient status on day ${admissionDays}]

PLAN:
[Today's management plan — monitoring, medications to continue, investigations needed, goals]`;

      const res = await api.post('/ai/suggest', { prompt });
      const raw = res.data;
      const text = typeof raw === 'string' ? raw : (typeof raw?.text === 'string' ? raw.text : (typeof raw?.suggestion === 'string' ? raw.suggestion : ''));

      const extract = (label, next) => {
        const regex = new RegExp(`${label}:\\s*([\\s\\S]*?)(?=${next}:|$)`, 'i');
        const m = text.match(regex);
        return m ? m[1].trim() : '';
      };
      setAiPanel({
        subjective: extract('SUBJECTIVE', 'OBJECTIVE'),
        objective:  extract('OBJECTIVE', 'ASSESSMENT'),
        assessment: extract('ASSESSMENT', 'PLAN'),
        plan:       extract('PLAN', '$$$'),
      });
    } catch (e) {
      showFlash('AI suggestion failed: ' + (e.response?.data?.message || e.message), 'error');
    } finally { setAiLoading(false); }
  };

  const applyAI = () => {
    if (!aiPanel) return;
    setForm(f => ({ ...f, ...aiPanel }));
    setAiPanel(null);
    setShow(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const r = await api.post(`/ipd/${admId}/notes`, form);
      setNotes(n => [r.data, ...n]);
      setForm({ noteType:'DOCTOR' });
      setShow(false);
      showFlash('Progress note saved.');
    } catch { showFlash('Failed to save note.', 'error'); }
    finally { setSaving(false); }
  };

  const noteColor = { DOCTOR:'blue', NURSE:'green', SHIFT:'gray', PROCEDURE:'purple', CONSULTATION:'orange', DIETICIAN:'gray', PHYSIOTHERAPY:'gray' };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Progress Notes</h3>
        <Can any={WARD_WRITE}><div style={{ display:'flex', gap:8 }}>
          <button style={{ ...s.btnPrimary, background:'#7c3aed', display:'flex', alignItems:'center', gap:6 }}
            onClick={runAI} disabled={aiLoading}>
            {aiLoading
              ? <><span style={{ display:'inline-block', width:12, height:12, border:'2px solid rgba(255,255,255,0.3)', borderTopColor:'#fff', borderRadius:'50%', animation:'spin 0.7s linear infinite' }} /> Drafting…</>
              : <><Sparkles size={14} /> AI SOAP Note</>}
          </button>
          <button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show ? 'Cancel' : '+ New Note'}</button>
        </div></Can>
      </div>

      {/* AI suggestion panel */}
      {aiPanel && (
        <div style={{ background:'#faf5ff', border:'1px solid #c4b5fd', borderRadius:12, padding:18, marginBottom:20 }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <Sparkles size={16} />
              <span style={{ fontSize:13, fontWeight:700, color:'#7c3aed' }}>AI Generated SOAP Note — Review before using</span>
            </div>
            <div style={{ display:'flex', gap:8 }}>
              <button onClick={applyAI} style={{ background:'#7c3aed', color:'#fff', border:'none', borderRadius:7, padding:'7px 16px', fontSize:13, fontWeight:700, cursor:'pointer' }}>
                Use this Draft ↓
              </button>
              <button onClick={() => setAiPanel(null)} style={{ background:'none', border:'1px solid #c4b5fd', color:'#7c3aed', borderRadius:7, padding:'7px 12px', fontSize:12, cursor:'pointer' }}>
                Discard
              </button>
            </div>
          </div>
          {[['Subjective (S)', aiPanel.subjective], ['Objective (O)', aiPanel.objective], ['Assessment (A)', aiPanel.assessment], ['Plan (P)', aiPanel.plan]].map(([l, v]) => v ? (
            <div key={l} style={{ marginBottom:12 }}>
              <div style={{ fontSize:10, color:'#7c3aed', fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:4 }}>{l}</div>
              <div style={{ fontSize:13, color:'#1e1b4b', lineHeight:1.7, background:'#fff', border:'1px solid #e9d5ff', borderRadius:6, padding:'8px 12px' }}>{v}</div>
            </div>
          ) : null)}
          <div style={{ fontSize:11, color:'#a78bfa', marginTop:8, display:'flex', alignItems:'center', gap:4 }}><Sparkles size={12} /> AI suggestion — always verify before saving to patient record.</div>
        </div>
      )}

      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={s.grid2}>
            <div>
              <label style={s.label}>Note Type</label>
              <select style={s.input} value={form.noteType} onChange={e => set('noteType', e.target.value)}>
                {['DOCTOR','NURSE','SHIFT','PROCEDURE','CONSULTATION','DIETICIAN','PHYSIOTHERAPY'].map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label style={s.label}>Entered By</label>
              <input style={s.input} value={form.enteredBy||''} onChange={e => set('enteredBy', e.target.value)} placeholder="Name / designation" />
            </div>
          </div>
          {[['subjective','Subjective (S)'],['objective','Objective (O)'],['assessment','Assessment (A)'],['plan','Plan (P)']].map(([k,l]) => (
            <div key={k} style={{ marginBottom:12 }}>
              <label style={s.label}>{l}</label>
              <textarea style={s.textarea} rows={2} value={form[k]||''} onChange={e => set(k, e.target.value)} />
            </div>
          ))}
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save Note'}</button>
          </div>
        </div>
      )}

      <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
        {notes.length === 0 && !show && <div style={{ color:'#94a3b8', fontSize:13, textAlign:'center', padding:40 }}>No progress notes recorded.</div>}
        {notes.map(n => (
          <div key={n.id} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
              <div style={{ display:'flex', gap:10, alignItems:'center' }}>
                <Badge label={n.noteType || 'NOTE'} color={noteColor[n.noteType] || 'gray'} />
                <span style={{ fontWeight:600, color:'#0f172a', fontSize:13 }}>{n.enteredBy}</span>
              </div>
              <span style={{ fontSize:12, color:'#94a3b8' }}>{fmt(n.noteAt)}</span>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
              {[['Subjective',n.subjective],['Objective',n.objective],['Assessment',n.assessment],['Plan',n.plan]].map(([l,v]) => v ? (
                <div key={l}>
                  <div style={{ fontSize:10, color:'#94a3b8', fontWeight:700, textTransform:'uppercase', marginBottom:3 }}>{l}</div>
                  <div style={{ fontSize:13, color:'#374151', lineHeight:1.6 }}>{v}</div>
                </div>
              ) : null)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Section: MAR ─────────────────────────────────────────────────────────────
function SectionMAR({ admId, mar, setMar, showFlash }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ status:'DUE', route:'IV' });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const now = new Date();
  const localNow = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0,16);

  const handleSave = async () => {
    setSaving(true);
    try {
      const r = await api.post(`/ipd/${admId}/mar`, form);
      setMar(m => [r.data, ...m]);
      setForm({ status:'DUE', route:'IV' });
      setShow(false);
      showFlash('MAR entry added.');
    } catch { showFlash('Failed to save MAR.', 'error'); }
    finally { setSaving(false); }
  };

  const markAdmin = async (id) => {
    try {
      const r = await api.put(`/ipd/mar/${id}`, { status:'ADMINISTERED' });
      setMar(m => m.map(x => x.id === id ? r.data : x));
      showFlash('Marked as administered.');
    } catch { showFlash('Failed to update.', 'error'); }
  };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Medication Administration Record (MAR)</h3>
        <Can any={WARD_WRITE}><button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show ? 'Cancel' : '+ Add Medication'}</button></Can>
      </div>

      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={s.grid3}>
            <div>
              <label style={s.label}>Medication Name</label>
              <input style={s.input} value={form.medicationName||''} onChange={e => set('medicationName', e.target.value)} placeholder="Drug name" />
            </div>
            <div>
              <label style={s.label}>Dose</label>
              <input style={s.input} value={form.dose||''} onChange={e => set('dose', e.target.value)} placeholder="e.g. 500 mg" />
            </div>
            <div>
              <label style={s.label}>Route</label>
              <select style={s.input} value={form.route} onChange={e => set('route', e.target.value)}>
                {['IV','IM','SC','Oral','SL','Topical','Inhalation','Rectal','Other'].map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label style={s.label}>Scheduled Time</label>
              <input type="datetime-local" style={s.input} defaultValue={localNow} onChange={e => set('scheduledTime', e.target.value)} />
            </div>
            <div>
              <label style={s.label}>Status</label>
              <select style={s.input} value={form.status} onChange={e => set('status', e.target.value)}>
                {['DUE','ADMINISTERED','MISSED','HELD','REFUSED'].map(st => <option key={st} value={st}>{st}</option>)}
              </select>
            </div>
            <div>
              <label style={s.label}>Administered By</label>
              <input style={s.input} value={form.administeredBy||''} onChange={e => set('administeredBy', e.target.value)} />
            </div>
          </div>
          {form.status !== 'ADMINISTERED' && (
            <div style={{ marginBottom:12 }}>
              <label style={s.label}>Reason if Missed / Held / Refused</label>
              <textarea style={s.textarea} rows={2} value={form.reasonIfMissed||''} onChange={e => set('reasonIfMissed', e.target.value)} />
            </div>
          )}
          <div style={{ marginBottom:12 }}>
            <label style={s.label}>Remarks</label>
            <input style={s.input} value={form.remarks||''} onChange={e => set('remarks', e.target.value)} />
          </div>
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Add to MAR'}</button>
          </div>
        </div>
      )}

      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead>
            <tr>{['Medication','Dose','Route','Scheduled','Administered','By','Status','Remarks','Action'].map(h => <th key={h} style={s.th}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {mar.length === 0 && <tr><td colSpan={9} style={s.empty}>No medications in MAR.</td></tr>}
            {mar.map(m => (
              <tr key={m.id} style={s.tr}>
                <td style={{ ...s.td, fontWeight:600, color:'#0f172a' }}>{m.medicationName}</td>
                <td style={s.td}>{m.dose || '—'}</td>
                <td style={s.td}>{m.route || '—'}</td>
                <td style={s.td}>{fmt(m.scheduledTime)}</td>
                <td style={s.td}>{m.administeredTime ? fmt(m.administeredTime) : '—'}</td>
                <td style={s.td}>{m.administeredBy || '—'}</td>
                <td style={s.td}><Badge label={m.status} color={marStatusColor(m.status)} /></td>
                <td style={s.td}>{m.remarks || m.reasonIfMissed || '—'}</td>
                <td style={s.td}>
                  {m.status === 'DUE' && (
                    <Can any={WARD_WRITE}><button style={s.btnView} onClick={() => markAdmin(m.id)}>Mark Admin</button></Can>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Section: OT Requests ─────────────────────────────────────────────────────
function SectionOtRequests({ admId, showFlash }) {
  const today = isoDate();
  const emptyForm = { requestDate: today, proposedProcedure:'', requestingDoctor:'', surgeonName:'', anesthesiologistName:'', priority:'ELECTIVE', surgeryType:'', specialRequirements:'', remarks:'' };
  const [form, setForm]     = useState(emptyForm);
  const [records, setRecords] = useState([]);
  const [saving, setSaving]   = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [surgeons, setSurgeons]   = useState([]);
  const [anestDrs, setAnestDrs]   = useState([]);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));

  const load = useCallback(() => {
    api.get(`/ot/${admId}/request`)
      .then(r => setRecords(Array.isArray(r.data) ? r.data : [r.data].filter(Boolean)))
      .catch(err => console.error('OT request load failed:', err));
  }, [admId]);

  useEffect(() => {
    load();
    api.get('/doctors/active?specialization=surg').then(r => setSurgeons(Array.isArray(r.data)?r.data:[])).catch(()=>{});
    api.get('/doctors/active?specialization=anesthes').then(r => setAnestDrs(Array.isArray(r.data)?r.data:[])).catch(()=>{});
  }, [load]);

  const drName = d => `Dr. ${d.firstName} ${d.lastName}`.trim() + (d.specialization ? ` — ${d.specialization}` : '');

  const save = async () => {
    setSaving(true);
    try {
      await api.post(`/ot/${admId}/request`, form);
      load();
      setForm(emptyForm);
      setShowForm(false);
      showFlash('OT surgery request submitted');
    } catch { showFlash('Failed to submit request', true); }
    finally { setSaving(false); }
  };

  const statusColor = s => ({ PENDING:'#d97706', SCHEDULED:'#3b82f6', IN_PROGRESS:'#7c3aed', COMPLETED:'#059669', CANCELLED:'#ef4444' }[s]||'#94a3b8');
  const statusBg   = s => ({ PENDING:'#fffbeb', SCHEDULED:'#eff6ff', IN_PROGRESS:'#f5f3ff', COMPLETED:'#f0fdf4', CANCELLED:'#fef2f2' }[s]||'#f1f5f9');

  const inp = { width:'100%', padding:'8px 10px', border:'1px solid #e2e8f0', borderRadius:7, fontSize:13, color:'#0f172a', background:'#fff', boxSizing:'border-box', outline:'none' };
  const lbl = { display:'block', fontSize:11, fontWeight:600, color:'#64748b', marginBottom:4, textTransform:'uppercase', letterSpacing:'0.05em' };
  const g2  = { display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:12 };
  const g3  = { display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:12, marginBottom:12 };

  return (
    <div>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:16 }}>
        <div>
          <div style={{ fontSize:15, fontWeight:700, color:'#0f172a', marginBottom:2 }}>OT Surgery Requests</div>
          <div style={{ fontSize:12, color:'#64748b' }}>Request surgery for this patient from the ward</div>
        </div>
        <Can any={OT_REQUEST}><button onClick={() => setShowForm(v=>!v)}
          style={{ background:'#1e3a5f', color:'#fff', border:'none', borderRadius:7, padding:'8px 16px', fontSize:13, fontWeight:600, cursor:'pointer', display:'flex', alignItems:'center', gap:6 }}>
          <Scissors size={14}/> {showForm ? 'Cancel' : 'Request Surgery'}
        </button></Can>
      </div>

      {showForm && (
        <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16, marginBottom:16 }}>
          <div style={{ fontSize:13, fontWeight:700, color:'#1e3a5f', marginBottom:12 }}>New Surgery Request</div>
          <div style={g3}>
            <div><label style={lbl}>Request Date</label><input type="date" style={inp} value={form.requestDate} onChange={e=>F('requestDate',e.target.value)}/></div>
            <div><label style={lbl}>Priority</label>
              <select style={inp} value={form.priority} onChange={e=>F('priority',e.target.value)}>
                <option>ELECTIVE</option><option>URGENT</option><option>EMERGENCY</option>
              </select>
            </div>
            <div><label style={lbl}>Surgery Type</label><input style={inp} placeholder="e.g. Laparotomy…" value={form.surgeryType} onChange={e=>F('surgeryType',e.target.value)}/></div>
          </div>
          <div style={{ marginBottom:12 }}>
            <label style={lbl}>Proposed Procedure</label>
            <input style={inp} value={form.proposedProcedure} onChange={e=>F('proposedProcedure',e.target.value)}/>
          </div>
          <div style={g3}>
            <div>
              <label style={lbl}>Requesting Doctor (Surgeon)</label>
              <select style={inp} value={form.requestingDoctor} onChange={e=>F('requestingDoctor',e.target.value)}>
                <option value="">— Select Surgeon —</option>
                {surgeons.map(d => <option key={d.id} value={`Dr. ${d.firstName} ${d.lastName}`}>{drName(d)}</option>)}
              </select>
            </div>
            <div>
              <label style={lbl}>Proposed Surgeon</label>
              <select style={inp} value={form.surgeonName} onChange={e=>F('surgeonName',e.target.value)}>
                <option value="">— Select Surgeon —</option>
                {surgeons.map(d => <option key={d.id} value={`Dr. ${d.firstName} ${d.lastName}`}>{drName(d)}</option>)}
              </select>
            </div>
            <div>
              <label style={lbl}>Anesthesiologist</label>
              <select style={inp} value={form.anesthesiologistName} onChange={e=>F('anesthesiologistName',e.target.value)}>
                <option value="">— Select Anesthesiologist —</option>
                {anestDrs.map(d => <option key={d.id} value={`Dr. ${d.firstName} ${d.lastName}`}>{drName(d)}</option>)}
              </select>
            </div>
          </div>
          <div style={g2}>
            <div><label style={lbl}>Special Requirements</label><textarea style={{ ...inp, minHeight:56, resize:'vertical', fontFamily:'inherit' }} value={form.specialRequirements} onChange={e=>F('specialRequirements',e.target.value)}/></div>
            <div><label style={lbl}>Remarks</label><textarea style={{ ...inp, minHeight:56, resize:'vertical', fontFamily:'inherit' }} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></div>
          </div>
          {(surgeons.length === 0 || anestDrs.length === 0) && (
            <div style={{ background:'#fffbeb', border:'1px solid #fde68a', borderRadius:6, padding:'8px 12px', fontSize:12, color:'#92400e', marginBottom:12 }}>
              {surgeons.length === 0 && <div>No surgeons found — add doctors with "Surgery" in their specialization in Master Data.</div>}
              {anestDrs.length === 0 && <div>No anesthesiologists found — add doctors with "Anesthesi" in their specialization in Master Data.</div>}
            </div>
          )}
          <button onClick={save} disabled={saving}
            style={{ background:'#1e3a5f', color:'#fff', border:'none', borderRadius:7, padding:'8px 20px', fontSize:13, fontWeight:600, cursor:'pointer', opacity:saving?0.7:1 }}>
            {saving ? 'Submitting…' : 'Submit OT Request'}
          </button>
        </div>
      )}

      {records.length === 0 && !showForm && (
        <div style={{ textAlign:'center', padding:'40px 20px', color:'#94a3b8', fontSize:13, background:'#fff', border:'1px solid #e2e8f0', borderRadius:10 }}>
          No OT requests for this admission. Click "Request Surgery" to create one.
        </div>
      )}

      {records.map(r => (
        <div key={r.id} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:'12px 16px', marginBottom:10 }}>
          <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:8 }}>
            <div>
              <span style={{ fontSize:12, fontWeight:700, color:'#1e3a5f', marginRight:8 }}>{r.requestNumber||'—'}</span>
              <span style={{ fontSize:11, fontWeight:700, color: r.priority==='EMERGENCY'?'#ef4444':r.priority==='URGENT'?'#d97706':'#059669', background: r.priority==='EMERGENCY'?'#fef2f2':r.priority==='URGENT'?'#fffbeb':'#f0fdf4', padding:'2px 8px', borderRadius:9999 }}>{r.priority||'ELECTIVE'}</span>
            </div>
            <span style={{ fontSize:11, fontWeight:700, color:statusColor(r.status), background:statusBg(r.status), padding:'2px 8px', borderRadius:9999 }}>{r.status||'PENDING'}</span>
          </div>
          <div style={{ fontSize:14, fontWeight:600, color:'#0f172a', marginBottom:4 }}>{r.proposedProcedure || r.procedureName || '—'}</div>
          <div style={{ fontSize:12, color:'#64748b' }}>
            Surgeon: {r.surgeonName||'—'} &nbsp;|&nbsp; Anest: {r.anesthesiologistName||'—'} &nbsp;|&nbsp;
            Date: {(r.requestDate||r.requestedDate) ? new Date(r.requestDate||r.requestedDate).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}) : '—'}
          </div>
          {r.specialRequirements && <div style={{ fontSize:12, color:'#94a3b8', marginTop:4 }}>Req: {r.specialRequirements}</div>}
          {r.requestingDoctor && <div style={{ fontSize:12, color:'#94a3b8', marginTop:2 }}>Requesting: {r.requestingDoctor}</div>}
        </div>
      ))}
    </div>
  );
}

// ─── Section: Reception ───────────────────────────────────────────────────────
function SectionReception({ admId, showFlash }) {
  const now = new Date();
  const localNow = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0,16);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ patientConditionOnArrival:'STABLE', belongingsReceived:false, receivedDateTime: localNow });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  useEffect(() => {
    api.get(`/nursing/${admId}/reception`)
      .then(r => {
        const list = Array.isArray(r.data) ? r.data : (r.data ? [r.data] : []);
        const rec = list[0];
        if (rec) {
          const dt = rec.receivedDateTime
            ? new Date(new Date(rec.receivedDateTime).getTime() - new Date(rec.receivedDateTime).getTimezoneOffset() * 60000).toISOString().slice(0,16)
            : localNow;
          setForm({ patientConditionOnArrival: rec.patientConditionOnArrival || 'STABLE',
            belongingsReceived: rec.belongingsReceived || false, receivedDateTime: dt,
            receivedBy: rec.receivedBy || '', sourceLocation: rec.sourceLocation || '',
            attenderName: rec.attenderName || '', attenderRelation: rec.attenderRelation || '',
            attenderPhone: rec.attenderPhone || '', handoverNotes: rec.handoverNotes || '' });
        }
      }).catch(() => {});
  }, [admId]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.post(`/nursing/${admId}/reception`, form);
      showFlash('Reception record saved.');
    } catch { showFlash('Failed to save.', 'error'); }
    finally { setSaving(false); }
  };

  return (
    <div>
      <h3 style={s.sectionHead}>Patient Reception</h3>
      <div style={s.formCard}>
        <div style={s.grid3}>
          <div>
            <label style={s.label}>Received Date / Time</label>
            <input type="datetime-local" style={s.input} value={form.receivedDateTime} onChange={e => set('receivedDateTime', e.target.value)} />
          </div>
          <div>
            <label style={s.label}>Received By</label>
            <input style={s.input} value={form.receivedBy||''} onChange={e => set('receivedBy', e.target.value)} placeholder="Nurse / staff name" />
          </div>
          <div>
            <label style={s.label}>Source Location</label>
            <input style={s.input} value={form.sourceLocation||''} onChange={e => set('sourceLocation', e.target.value)} placeholder="ER / OPD / Ambulance" />
          </div>
        </div>
        <div style={s.grid2}>
          <div>
            <label style={s.label}>Patient Condition on Arrival</label>
            <select style={s.input} value={form.patientConditionOnArrival} onChange={e => set('patientConditionOnArrival', e.target.value)}>
              {['STABLE','FAIR','SERIOUS','CRITICAL'].map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:10, paddingTop:22 }}>
            <input type="checkbox" id="bel" checked={form.belongingsReceived} onChange={e => set('belongingsReceived', e.target.checked)} style={{ width:16, height:16, cursor:'pointer' }} />
            <label htmlFor="bel" style={{ fontSize:13, color:'#374151', cursor:'pointer' }}>Belongings Checked</label>
          </div>
        </div>
        <div style={s.cardTitle}>Attendant Information</div>
        <div style={s.grid3}>
          {[['attenderName','Attender Name'],['attenderRelation','Relation'],['attenderPhone','Phone']].map(([k,l]) => (
            <div key={k}><label style={s.label}>{l}</label><input style={s.input} value={form[k]||''} onChange={e => set(k, e.target.value)} /></div>
          ))}
        </div>
        <div style={{ marginBottom:14 }}>
          <label style={s.label}>Handover Notes</label>
          <textarea style={s.textarea} value={form.handoverNotes||''} onChange={e => set('handoverNotes', e.target.value)} />
        </div>
        <div style={{ display:'flex', justifyContent:'flex-end' }}>
          <Can any={WARD_WRITE}><button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save Reception Record'}</button></Can>
        </div>
      </div>
    </div>
  );
}

// ─── Section: Discharge Summary ───────────────────────────────────────────────
function SectionDischarge({ admId, admission, rounds, vitals, mar, nursing, showFlash, onDischarged }) {
  const isAlreadyDischarged = admission?.status === 'DISCHARGED';
  const { hasPermission } = useAuth();
  const readOnly = isAlreadyDischarged || !hasPermission(...DOCTOR_WRITE);

  const emptyForm = {
    dischargeType: 'REGULAR', conditionAtDischarge: 'STABLE',
    chiefPresentingComplaints: '', hospitalCourse: '', finalDiagnosis: '',
    icd10Code: '', significantFindings: '', proceduresPerformed: '',
    medicationsOnDischarge: '', followUpInstructions: '', dietaryAdvice: '',
    activityRestrictions: '', returnToHospitalWarnings: '', followUpDate: '',
    additionalNotes: '', generatedBy: 'MANUAL',
  };
  const [form, setForm]       = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPanel, setAiPanel]     = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  // Load existing summary on mount
  useEffect(() => {
    api.get(`/ipd/${admId}/discharge-summary`)
      .then(r => { if (r.data) setForm({ ...emptyForm, ...r.data, followUpDate: r.data.followUpDate || '' }); }) // no data = not yet written
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [admId]);

  const runAI = async () => {
    setAiLoading(true); setAiPanel(null);
    try {
      const lv = vitals[0] || {};
      const ln = nursing[0] || {};
      const p  = admission?.patient || {};
      const age = p.dateOfBirth ? Math.floor((Date.now()-new Date(p.dateOfBirth))/31557600000) : '?';
      const admDate = admission?.admissionDate ? new Date(admission.admissionDate) : null;
      const los = admDate ? Math.ceil((Date.now()-admDate)/86400000) : 0;

      // Summarise rounds
      const roundsSummary = rounds.slice(0, 10).map((r, i) =>
        `Day ${i+1} (${r.roundType}): Assessment: ${r.assessment||'—'} | Plan: ${r.plan||'—'} | Findings: ${r.clinicalFindings||'—'}`
      ).join('\n') || 'No rounds recorded';

      // Administered medications (unique names)
      const adminMeds = [...new Set(mar.filter(m => m.status === 'ADMINISTERED').map(m => `${m.medicationName} ${m.dose} ${m.route}`))].slice(0,15).join(', ') || 'None documented';

      const prompt = `You are a hospital physician generating a discharge summary for a patient being discharged today. Based on the data below, produce a complete, clinically accurate discharge summary.

PATIENT: ${p.firstName} ${p.lastName}, ${age}y ${p.gender||''}, Blood Group: ${p.bloodGroup||'Unknown'}
ADMISSION: ${admission?.admissionNumber||'?'}, Admitted: ${admDate ? admDate.toDateString() : '?'}, LOS: ${los} days
REASON FOR ADMISSION: ${admission?.admissionReason||'?'}
WARD/BED: ${admission?.ward?.wardName||'?'} / Bed ${admission?.bed?.bedNumber||'?'}

ROUNDS SUMMARY (chronological):
${roundsSummary}

MEDICATIONS ADMINISTERED DURING STAY:
${adminMeds}

LATEST VITALS AT DISCHARGE:
- Temperature: ${lv.temperature??'—'}°C | Pulse: ${lv.pulse??'—'} bpm | BP: ${lv.bloodPressureSystolic??'—'}/${lv.bloodPressureDiastolic??'—'} mmHg
- SpO2: ${lv.spo2??'—'}% | RR: ${lv.respiratoryRate??'—'}/min | Pain: ${lv.painScore??'—'}/10

NURSING NOTES: ${ln.nursingNotes||'—'}
PATIENT CONDITION (nursing): ${ln.patientCondition||'—'}

Generate discharge summary with exactly these sections. Be clinical and concise. Plain text only.

CHIEF PRESENTING COMPLAINTS:
[Why the patient was admitted — symptoms, duration, severity]

HOSPITAL COURSE:
[Day-by-day summary of what happened during the admission — investigations, treatments, response to therapy, complications if any]

FINAL DIAGNOSIS:
[Primary and secondary diagnoses]

SIGNIFICANT FINDINGS:
[Key lab, radiology, or exam findings that drove management]

PROCEDURES PERFORMED:
[Any procedures, surgeries, interventions during this admission — or "None" if none]

MEDICATIONS ON DISCHARGE:
[Medications the patient should continue at home — drug name, dose, frequency, duration]

FOLLOW-UP INSTRUCTIONS:
[When to follow up, with whom, what to monitor]

DIETARY ADVICE:
[Specific dietary restrictions or recommendations]

ACTIVITY RESTRICTIONS:
[Physical activity, rest, work restrictions]

RETURN TO HOSPITAL WARNING SIGNS:
[Specific symptoms or signs that should prompt emergency return]`;

      const res = await api.post('/ai/suggest', { prompt });
      const raw = res.data;
      const text = typeof raw === 'string' ? raw : (typeof raw?.text === 'string' ? raw.text : (typeof raw?.suggestion === 'string' ? raw.suggestion : ''));

      const extract = (label, next) => {
        const regex = new RegExp(`${label}:\\s*([\\s\\S]*?)(?=${next}:|$)`, 'i');
        const m = text.match(regex);
        return m ? m[1].trim() : '';
      };
      setAiPanel({
        chiefPresentingComplaints: extract('CHIEF PRESENTING COMPLAINTS', 'HOSPITAL COURSE'),
        hospitalCourse:            extract('HOSPITAL COURSE', 'FINAL DIAGNOSIS'),
        finalDiagnosis:            extract('FINAL DIAGNOSIS', 'SIGNIFICANT FINDINGS'),
        significantFindings:       extract('SIGNIFICANT FINDINGS', 'PROCEDURES PERFORMED'),
        proceduresPerformed:       extract('PROCEDURES PERFORMED', 'MEDICATIONS ON DISCHARGE'),
        medicationsOnDischarge:    extract('MEDICATIONS ON DISCHARGE', 'FOLLOW-UP INSTRUCTIONS'),
        followUpInstructions:      extract('FOLLOW-UP INSTRUCTIONS', 'DIETARY ADVICE'),
        dietaryAdvice:             extract('DIETARY ADVICE', 'ACTIVITY RESTRICTIONS'),
        activityRestrictions:      extract('ACTIVITY RESTRICTIONS', 'RETURN TO HOSPITAL'),
        returnToHospitalWarnings:  extract('RETURN TO HOSPITAL WARNING SIGNS', '$$$'),
      });
    } catch (e) {
      showFlash('AI failed: ' + (e.response?.data?.message || e.message), 'error');
    } finally { setAiLoading(false); }
  };

  const applyAI = () => {
    if (!aiPanel) return;
    setForm(f => ({ ...f, ...aiPanel, generatedBy: 'AI' }));
    setAiPanel(null);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.post(`/ipd/${admId}/discharge-summary`, form);
      showFlash('Discharge summary saved. Patient marked as DISCHARGED.');
      setConfirmOpen(false);
      if (onDischarged) onDischarged();
    } catch (e) {
      showFlash('Save failed: ' + (e.response?.data?.message || e.message), 'error');
    } finally { setSaving(false); }
  };

  if (loading) return <div style={{ textAlign:'center', padding:40, color:'#94a3b8' }}>Loading…</div>;

  return (
    <div>
      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Discharge Summary</h3>
        {!readOnly && (
          <div style={{ display:'flex', gap:8 }}>
            <button style={{ ...s.btnPrimary, background:'#7c3aed', display:'flex', alignItems:'center', gap:6 }}
              onClick={runAI} disabled={aiLoading}>
              {aiLoading
                ? <><span style={{ display:'inline-block', width:12, height:12, border:'2px solid rgba(255,255,255,0.3)', borderTopColor:'#fff', borderRadius:'50%', animation:'spin 0.7s linear infinite' }} /> Generating…</>
                : <><Sparkles size={14} /> AI Generate Summary</>}
            </button>
          </div>
        )}
      </div>

      {isAlreadyDischarged && (
        <div style={{ background:'#f0fdf4', border:'2px solid #059669', borderRadius:10, padding:'12px 18px', marginBottom:18, color:'#065f46', fontSize:13, fontWeight:600, display:'flex', alignItems:'center', gap:4 }}>
          <Check size={13} /> Patient discharged — summary is read-only.
        </div>
      )}

      {/* AI suggestion panel */}
      {aiPanel && (
        <div style={{ background:'#faf5ff', border:'1px solid #c4b5fd', borderRadius:12, padding:18, marginBottom:20 }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <Sparkles size={16} />
              <span style={{ fontSize:13, fontWeight:700, color:'#7c3aed' }}>AI Generated Discharge Summary — Review before using</span>
            </div>
            <div style={{ display:'flex', gap:8 }}>
              <button onClick={applyAI} style={{ background:'#7c3aed', color:'#fff', border:'none', borderRadius:7, padding:'7px 16px', fontSize:13, fontWeight:700, cursor:'pointer' }}>
                Use this Draft ↓
              </button>
              <button onClick={() => setAiPanel(null)} style={{ background:'none', border:'1px solid #c4b5fd', color:'#7c3aed', borderRadius:7, padding:'7px 12px', fontSize:12, cursor:'pointer' }}>
                Discard
              </button>
            </div>
          </div>
          {[
            ['Chief Presenting Complaints', aiPanel.chiefPresentingComplaints],
            ['Hospital Course', aiPanel.hospitalCourse],
            ['Final Diagnosis', aiPanel.finalDiagnosis],
            ['Significant Findings', aiPanel.significantFindings],
            ['Procedures Performed', aiPanel.proceduresPerformed],
            ['Medications on Discharge', aiPanel.medicationsOnDischarge],
            ['Follow-Up Instructions', aiPanel.followUpInstructions],
            ['Dietary Advice', aiPanel.dietaryAdvice],
            ['Activity Restrictions', aiPanel.activityRestrictions],
            ['Return to Hospital Warnings', aiPanel.returnToHospitalWarnings],
          ].filter(([,v]) => v).map(([l, v]) => (
            <div key={l} style={{ marginBottom:10 }}>
              <div style={{ fontSize:10, color:'#7c3aed', fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:3 }}>{l}</div>
              <div style={{ fontSize:13, color:'#1e1b4b', lineHeight:1.7, background:'#fff', border:'1px solid #e9d5ff', borderRadius:6, padding:'8px 12px', whiteSpace:'pre-wrap' }}>{v}</div>
            </div>
          ))}
          <div style={{ fontSize:11, color:'#a78bfa', marginTop:8, display:'flex', alignItems:'center', gap:4 }}><Sparkles size={12} /> AI suggestion — always verify before saving to patient record.</div>
        </div>
      )}

      {/* Form */}
      <div style={s.formCard}>
        {/* Discharge type + condition */}
        <div style={s.grid2}>
          <div>
            <label style={s.label}>Discharge Type</label>
            <select style={s.input} value={form.dischargeType} onChange={e => set('dischargeType', e.target.value)} disabled={readOnly}>
              {['REGULAR','AGAINST_MEDICAL_ADVICE','ABSCONDED','EXPIRED','TRANSFERRED'].map(o => <option key={o} value={o}>{o.replace(/_/g,' ')}</option>)}
            </select>
          </div>
          <div>
            <label style={s.label}>Condition at Discharge</label>
            <select style={s.input} value={form.conditionAtDischarge} onChange={e => set('conditionAtDischarge', e.target.value)} disabled={readOnly}>
              {['STABLE','IMPROVED','UNCHANGED','DETERIORATED','EXPIRED'].map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
          <div>
            <label style={s.label}>ICD-10 Code</label>
            <input style={s.input} value={form.icd10Code} onChange={e => set('icd10Code', e.target.value)} placeholder="e.g. J18.9" disabled={readOnly} />
          </div>
          <div>
            <label style={s.label}>Follow-Up Date</label>
            <input type="date" style={s.input} value={form.followUpDate} onChange={e => set('followUpDate', e.target.value)} disabled={readOnly} />
          </div>
        </div>

        {/* Clinical narrative fields */}
        {[
          ['chiefPresentingComplaints', 'Chief Presenting Complaints', 3],
          ['hospitalCourse', 'Hospital Course', 5],
          ['finalDiagnosis', 'Final Diagnosis', 2],
          ['significantFindings', 'Significant Findings', 2],
          ['proceduresPerformed', 'Procedures Performed', 2],
          ['medicationsOnDischarge', 'Medications on Discharge', 3],
          ['followUpInstructions', 'Follow-Up Instructions', 2],
          ['dietaryAdvice', 'Dietary Advice', 2],
          ['activityRestrictions', 'Activity Restrictions', 2],
          ['returnToHospitalWarnings', 'Return to Hospital — Warning Signs', 2],
          ['additionalNotes', 'Additional Notes', 2],
        ].map(([k, l, rows]) => (
          <div key={k} style={{ marginBottom:14 }}>
            <label style={s.label}>{l}</label>
            <textarea style={s.textarea} rows={rows} value={form[k]||''} onChange={e => set(k, e.target.value)} disabled={readOnly} />
          </div>
        ))}

        {!readOnly && (
          <div style={{ display:'flex', justifyContent:'flex-end', marginTop:8 }}>
            <button style={{ ...s.btnSave, background:'#dc2626', padding:'10px 28px', fontSize:14 }}
              onClick={() => setConfirmOpen(true)}>
              Discharge Patient & Save Summary
            </button>
          </div>
        )}
      </div>

      {/* Confirm discharge modal */}
      {confirmOpen && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:2000, display:'flex', alignItems:'center', justifyContent:'center' }}>
          <div style={{ background:'#fff', borderRadius:14, padding:28, width:420, boxShadow:'0 20px 60px rgba(0,0,0,0.25)' }}>
            <div style={{ fontSize:20, fontWeight:800, color:'#dc2626', marginBottom:10 }}>Confirm Discharge</div>
            <p style={{ fontSize:13, color:'#374151', lineHeight:1.7, marginBottom:20 }}>
              This will permanently mark <strong>{admission?.patient?.firstName} {admission?.patient?.lastName}</strong> as <strong>DISCHARGED</strong>, free the bed, and close the IPD encounter.<br /><br />
              This action cannot be undone. Make sure the discharge summary is complete before proceeding.
            </p>
            <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
              <button style={s.btnSecondary} onClick={() => setConfirmOpen(false)}>Cancel</button>
              <button style={{ ...s.btnSave, background:'#dc2626' }} onClick={handleSave} disabled={saving}>
                {saving ? 'Discharging…' : 'Confirm Discharge'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function IPD() {
  const [view, setView]               = useState('list');
  const [selected, setSelected]       = useState(null);
  const [admissions, setAdmissions]   = useState([]);
  const [wards, setWards]             = useState([]);
  const [doctors, setDoctors]         = useState([]);
  const [stats, setStats]             = useState({});
  const [loading, setLoading]         = useState(false);
  const [wardFilter, setWardFilter]   = useState('');
  const [search, setSearch]           = useState('');
  const [fromDate, setFromDate]       = useState('');
  const [toDate, setToDate]           = useState('');
  const [flash, setFlash]             = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [admR, wardR, docR, statR] = await Promise.allSettled([
        api.get('/admissions?status=ADMITTED'),
        api.get('/wards/active'),
        api.get('/doctors/active'),
        api.get('/admissions/stats'),
      ]);
      if (admR.status  === 'fulfilled') setAdmissions(admR.value.data  || []);
      if (wardR.status === 'fulfilled') setWards(wardR.value.data      || []);
      if (docR.status  === 'fulfilled') setDoctors(docR.value.data     || []);
      if (statR.status === 'fulfilled') setStats(statR.value.data      || {});
    } catch {}
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleOpen = (admission) => {
    setSelected(admission);
    setView('chart');
  };

  const handleBack = () => {
    setSelected(null);
    setView('list');
    load();
  };

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f8fafc' }}>

      {/* Flash bar */}
      {flash && (
        <div style={{
          background: flash.type === 'error' ? '#fef2f2' : '#f0fdf4',
          borderBottom: `1px solid ${flash.type === 'error' ? '#fecaca' : '#bbf7d0'}`,
          color: flash.type === 'error' ? '#dc2626' : '#059669',
          padding:'9px 24px', fontSize:13, fontWeight:600, flexShrink:0,
        }}>
          {flash.msg}
        </div>
      )}

      <div style={{ flex:1, overflow: view === 'chart' ? 'hidden' : 'auto' }}>
        {view === 'list' && (
          <IPDList
            admissions={admissions} loading={loading}
            onOpen={handleOpen}
            wardFilter={wardFilter} setWardFilter={setWardFilter}
            wards={wards}
            search={search} setSearch={setSearch}
            fromDate={fromDate} setFromDate={setFromDate}
            toDate={toDate}   setToDate={setToDate}
            stats={stats} onRefresh={load}
          />
        )}
        {view === 'chart' && selected && (
          <IPDChart
            admission={selected} onBack={handleBack}
            doctors={doctors}
            flash={flash} setFlash={setFlash}
          />
        )}
      </div>
    </div>
  );
}

// ─── shared styles ────────────────────────────────────────────────────────────
const s = {
  page:        { display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' },
  title:       { color:'#0f172a', fontSize:18, fontWeight:700, margin:'0 0 2px' },
  sub:         { color:'#64748b', fontSize:12, margin:0 },
  back:        { background:'none', border:'none', color:'#1e3a5f', cursor:'pointer', fontSize:13, padding:0 },
  btnPrimary:  { background:'#1e3a5f', border:'none', color:'#fff', padding:'8px 18px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:700 },
  btnSave:     { background:'#0d9488', border:'none', color:'#fff', padding:'8px 18px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:700 },
  btnSecondary:{ background:'#fff', color:'#374151', border:'1px solid #e2e8f0', padding:'8px 18px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:600 },
  btnRefresh:  { background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 16px', borderRadius:8, cursor:'pointer', fontSize:13 },
  btnView:     { background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius:8, padding:'6px 14px', fontSize:12, cursor:'pointer' },

  tableWrap:   { background:'#fff', borderRadius:12, overflow:'auto', border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  table:       { width:'100%', borderCollapse:'collapse' },
  th:          { padding:'11px 14px', textAlign:'left', background:'#f8fafc', color:'#374151', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:'0.05em', borderBottom:'1px solid #e2e8f0', whiteSpace:'nowrap' },
  tr:          { borderBottom:'1px solid #f1f5f9' },
  td:          { padding:'11px 14px', color:'#1e293b', fontSize:13, verticalAlign:'middle' },
  empty:       { textAlign:'center', color:'#94a3b8', padding:40, fontSize:13 },

  input:       { width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'9px 12px', color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' },
  label:       { display:'block', color:'#374151', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:0.4, marginBottom:4 },
  textarea:    { width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'9px 12px', color:'#0f172a', fontSize:13, outline:'none', resize:'vertical', boxSizing:'border-box', fontFamily:'inherit', lineHeight:1.6, minHeight:70 },

  avatar:      { width:48, height:48, borderRadius:24, background:'#dbeafe', color:'#1e3a5f', display:'flex', alignItems:'center', justifyContent:'center', fontSize:18, fontWeight:700, flexShrink:0 },
  patientName: { color:'#0f172a', fontSize:18, fontWeight:700, marginBottom:6 },

  sectionHead: { color:'#0f172a', fontSize:16, fontWeight:700, margin:'0 0 16px' },
  cardTitle:   { color:'#374151', fontSize:13, fontWeight:700, marginBottom:12, paddingBottom:6, borderBottom:'1px solid #f1f5f9', marginTop:8 },
  formCard:    { background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', padding:20, marginBottom:14 },

  grid2:       { display:'grid', gridTemplateColumns:'1fr 1fr',         gap:14, marginBottom:14 },
  grid3:       { display:'grid', gridTemplateColumns:'1fr 1fr 1fr',     gap:14, marginBottom:14 },
  grid4:       { display:'grid', gridTemplateColumns:'repeat(4,1fr)',   gap:14, marginBottom:14 },
};
