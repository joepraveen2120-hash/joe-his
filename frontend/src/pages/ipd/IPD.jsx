import { useState, useEffect, useCallback } from 'react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import FilterPanel from '../../components/common/FilterPanel';

// ─── helpers ──────────────────────────────────────────────────────────────────
const fmt     = d => d ? new Date(d).toLocaleString('en-IN',  { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }) : '—';
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }) : '—';
const daysSince = d => d ? Math.floor((Date.now() - new Date(d)) / 86400000) : 0;
const patientName = p => p ? `${p.firstName||''} ${p.lastName||''}`.trim() : '—';
const doctorName  = d => d ? `Dr. ${d.firstName||''} ${d.lastName||''}`.trim() : '—';
const calcAge     = dob => dob ? Math.floor((Date.now() - new Date(dob)) / 31557600000) : '—';

// ─── section definitions ──────────────────────────────────────────────────────
const SECTIONS = [
  { key:'overview',   label:'Patient Overview',     group:'Overview' },
  { key:'vitals',     label:'Vitals',               group:'Monitoring' },
  { key:'nursing',    label:'Nursing Assessment',   group:'Monitoring' },
  { key:'rounds',     label:'Doctor Rounds',        group:'Clinical' },
  { key:'notes',      label:'Progress Notes',       group:'Clinical' },
  { key:'mar',        label:'Medication (MAR)',      group:'Clinical' },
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
          <button onClick={onRefresh} style={s.btnRefresh}>↻ Refresh</button>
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
function IPDChart({ admission, onBack, doctors, flash, setFlash }) {
  const [section, setSection] = useState('overview');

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
  const initials = `${p.firstName?.[0]||''}${p.lastName?.[0]||''}`.toUpperCase() || 'IP';
  const groups = [...new Set(SECTIONS.map(s => s.group))];

  const showFlash = (msg, type='success') => {
    setFlash({ msg, type });
    setTimeout(() => setFlash(null), 4000);
  };

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden' }}>

      {/* Patient banner */}
      <div style={{ background:'#fff', borderBottom:'1px solid #e2e8f0', padding:'12px 24px', flexShrink:0 }}>
        <button onClick={onBack} style={s.back}>← Back to IPD List</button>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginTop:8 }}>
          <div style={{ display:'flex', gap:14, alignItems:'flex-start' }}>
            <div style={s.avatar}>{initials}</div>
            <div>
              <div style={s.patientName}>{patientName(p)}</div>
              <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                {[
                  p.mrn && { label: p.mrn },
                  p.gender && { label: p.gender },
                  p.dateOfBirth && { label: `${calcAge(p.dateOfBirth)} yrs` },
                  p.bloodGroup && { label: p.bloodGroup },
                ].filter(Boolean).map((t, i) => (
                  <span key={i} style={{ background:'#f1f5f9', borderRadius:6, padding:'2px 8px', fontSize:12, color:'#374151' }}>{t.label}</span>
                ))}
              </div>
            </div>
          </div>
          <div style={{ textAlign:'right' }}>
            <div style={{ fontFamily:'monospace', color:'#1e3a5f', fontWeight:700, fontSize:15 }}>{admission.admissionNumber}</div>
            <div style={{ color:'#64748b', fontSize:12, marginTop:2 }}>Admitted: {fmt(admission.admissionDate)}</div>
            <div style={{ color:'#64748b', fontSize:12 }}>{admission.ward?.wardName || '—'}{admission.bed ? ` · Bed ${admission.bed.bedNumber}` : ''}</div>
            <div style={{ color:'#64748b', fontSize:12 }}>{doctorName(admission.doctor)}</div>
            <div style={{ marginTop:4 }}><Badge label={`${daysSince(admission.admissionDate)}d admitted`} color="blue" /></div>
          </div>
        </div>
      </div>

      {/* Body: sidebar + content */}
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
              {section === 'overview'  && <SectionOverview admission={admission} vitals={vitals} nursing={nursing} rounds={rounds} notes={notes} mar={mar} />}
              {section === 'vitals'    && <SectionVitals admId={admId} vitals={vitals} setVitals={setVitals} showFlash={showFlash} />}
              {section === 'nursing'   && <SectionNursing admId={admId} nursing={nursing} setNursing={setNursing} showFlash={showFlash} />}
              {section === 'rounds'    && <SectionRounds admId={admId} rounds={rounds} setRounds={setRounds} doctors={doctors} showFlash={showFlash} />}
              {section === 'notes'     && <SectionNotes admId={admId} notes={notes} setNotes={setNotes} showFlash={showFlash} />}
              {section === 'mar'       && <SectionMAR admId={admId} mar={mar} setMar={setMar} showFlash={showFlash} />}
              {section === 'reception' && <SectionReception admId={admId} showFlash={showFlash} />}
              {section === 'discharge' && <SectionDischarge admission={admission} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Section: Overview ────────────────────────────────────────────────────────
function SectionOverview({ admission, vitals, nursing, rounds, notes, mar }) {
  const latest = vitals[0];
  const lastRound = rounds[0];
  const pendingMAR = mar.filter(m => m.status === 'DUE').length;

  const StatCard = ({ label, value, color }) => (
    <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:'14px 18px', textAlign:'center' }}>
      <div style={{ fontSize:26, fontWeight:800, color: color || '#0f172a', lineHeight:1 }}>{value}</div>
      <div style={{ fontSize:11, color:'#94a3b8', marginTop:4, fontWeight:500 }}>{label}</div>
    </div>
  );

  return (
    <div>
      <h3 style={s.sectionHead}>Patient Overview</h3>

      {/* KPI strip */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:12, marginBottom:20 }}>
        <StatCard label="Days Admitted"   value={daysSince(admission.admissionDate)} color="#1e3a5f" />
        <StatCard label="Vitals Records"  value={vitals.length}   color="#059669" />
        <StatCard label="Doctor Rounds"   value={rounds.length}   color="#7c3aed" />
        <StatCard label="Progress Notes"  value={notes.length}    color="#d97706" />
        <StatCard label="MAR Pending"     value={pendingMAR}      color={pendingMAR > 0 ? '#dc2626' : '#059669'} />
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
        {/* Admission details */}
        <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
          <div style={s.cardTitle}>Admission Details</div>
          {[
            ['IP Number',       admission.admissionNumber],
            ['Admission Date',  fmt(admission.admissionDate)],
            ['Admission Type',  admission.admissionType || '—'],
            ['Doctor',          doctorName(admission.doctor)],
            ['Department',      admission.department?.name || '—'],
            ['Ward',            admission.ward?.wardName || '—'],
            ['Bed',             admission.bed ? `Bed ${admission.bed.bedNumber}` : '—'],
            ['Payer',           admission.payer || '—'],
            ['Reason',          admission.admissionReason || '—'],
          ].map(([l, v]) => (
            <div key={l} style={{ display:'flex', gap:8, marginBottom:6 }}>
              <span style={{ fontSize:12, color:'#94a3b8', fontWeight:600, minWidth:110 }}>{l}</span>
              <span style={{ fontSize:13, color:'#0f172a' }}>{v}</span>
            </div>
          ))}
        </div>

        {/* Latest vitals */}
        <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
          <div style={s.cardTitle}>Latest Vitals {latest && <span style={{ fontSize:11, color:'#94a3b8', fontWeight:400 }}>{fmt(latest.recordedAt)}</span>}</div>
          {latest ? (
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
              {[
                ['Temperature', latest.temperature != null ? `${latest.temperature} °C` : '—',  latest.temperature > 38.5 ? '#dc2626' : '#059669'],
                ['Pulse',       latest.pulse != null ? `${latest.pulse} bpm` : '—',             (latest.pulse > 100 || latest.pulse < 60) ? '#d97706' : '#059669'],
                ['Resp. Rate',  latest.respiratoryRate != null ? `${latest.respiratoryRate}/min` : '—', null],
                ['BP',          (latest.bloodPressureSystolic && latest.bloodPressureDiastolic) ? `${latest.bloodPressureSystolic}/${latest.bloodPressureDiastolic} mmHg` : '—', null],
                ['SpO2',        latest.spo2 != null ? `${latest.spo2}%` : '—',                  latest.spo2 < 95 ? '#dc2626' : '#059669'],
                ['Pain Score',  latest.painScore != null ? `${latest.painScore}/10` : '—',      latest.painScore >= 7 ? '#d97706' : null],
                ['Blood Sugar', latest.bloodSugar != null ? `${latest.bloodSugar} mg/dL` : '—', null],
                ['Weight',      latest.weight != null ? `${latest.weight} kg` : '—', null],
              ].map(([l, v, col]) => (
                <div key={l} style={{ background:'#f8fafc', borderRadius:8, padding:'8px 10px' }}>
                  <div style={{ fontSize:10, color:'#94a3b8', fontWeight:600, textTransform:'uppercase', letterSpacing:0.4 }}>{l}</div>
                  <div style={{ fontSize:14, fontWeight:700, color: col || '#0f172a', marginTop:2 }}>{v}</div>
                </div>
              ))}
            </div>
          ) : <div style={{ color:'#94a3b8', fontSize:13, padding:'20px 0' }}>No vitals recorded yet.</div>}
        </div>

        {/* Last round */}
        <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
          <div style={s.cardTitle}>Last Doctor Round {lastRound && <span style={{ fontSize:11, color:'#94a3b8', fontWeight:400 }}>{fmt(lastRound.roundAt)}</span>}</div>
          {lastRound ? (
            <div>
              <div style={{ marginBottom:8 }}>
                <Badge label={lastRound.roundType || 'DAILY'} color="blue" />
                <span style={{ marginLeft:8, fontSize:12, color:'#64748b' }}>{doctorName(lastRound.doctor)}</span>
              </div>
              {[['Assessment', lastRound.assessment], ['Plan', lastRound.plan]].map(([l, v]) => v ? (
                <div key={l} style={{ marginBottom:8 }}>
                  <div style={{ fontSize:11, color:'#94a3b8', fontWeight:600, textTransform:'uppercase', marginBottom:2 }}>{l}</div>
                  <div style={{ fontSize:13, color:'#374151' }}>{v}</div>
                </div>
              ) : null)}
            </div>
          ) : <div style={{ color:'#94a3b8', fontSize:13, padding:'20px 0' }}>No rounds recorded yet.</div>}
        </div>

        {/* Recent notes */}
        <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
          <div style={s.cardTitle}>Recent Progress Notes</div>
          {notes.length === 0
            ? <div style={{ color:'#94a3b8', fontSize:13, padding:'20px 0' }}>No notes recorded yet.</div>
            : notes.slice(0, 4).map(n => (
              <div key={n.id} style={{ borderBottom:'1px solid #f1f5f9', paddingBottom:8, marginBottom:8 }}>
                <div style={{ display:'flex', justifyContent:'space-between', marginBottom:2 }}>
                  <Badge label={n.noteType || 'NOTE'} color="gray" />
                  <span style={{ fontSize:11, color:'#94a3b8' }}>{fmt(n.noteAt)}</span>
                </div>
                <div style={{ fontSize:12, color:'#374151', marginTop:4 }}>{n.enteredBy}</div>
                {n.assessment && <div style={{ fontSize:12, color:'#64748b', marginTop:2 }}>{n.assessment}</div>}
              </div>
            ))
          }
        </div>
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
        <button style={s.btnPrimary} onClick={() => setShow(x => !x)}>
          {show ? 'Cancel' : '+ Record Vitals'}
        </button>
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
        <button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show ? 'Cancel' : '+ New Assessment'}</button>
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
function SectionRounds({ admId, rounds, setRounds, doctors, showFlash }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ roundType:'DAILY' });
  const [expanded, setExpanded] = useState(null);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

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
        <button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show ? 'Cancel' : '+ New Round'}</button>
      </div>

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
function SectionNotes({ admId, notes, setNotes, showFlash }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ noteType:'DOCTOR' });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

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
        <button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show ? 'Cancel' : '+ New Note'}</button>
      </div>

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
        <button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show ? 'Cancel' : '+ Add Medication'}</button>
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
                    <button style={s.btnView} onClick={() => markAdmin(m.id)}>Mark Admin</button>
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

// ─── Section: Reception ───────────────────────────────────────────────────────
function SectionReception({ admId, showFlash }) {
  const now = new Date();
  const localNow = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0,16);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ conditionOnArrival:'STABLE', belongingsChecked:false, receivedDateTime: localNow });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.post(`/ipd/${admId}/nursing-assessment`, { ...form, assessmentType:'RECEPTION' });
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
            <select style={s.input} value={form.conditionOnArrival} onChange={e => set('conditionOnArrival', e.target.value)}>
              {['STABLE','FAIR','SERIOUS','CRITICAL'].map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:10, paddingTop:22 }}>
            <input type="checkbox" id="bel" checked={form.belongingsChecked} onChange={e => set('belongingsChecked', e.target.checked)} style={{ width:16, height:16, cursor:'pointer' }} />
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
          <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save Reception Record'}</button>
        </div>
      </div>
    </div>
  );
}

// ─── Section: Discharge Planning ──────────────────────────────────────────────
function SectionDischarge({ admission }) {
  return (
    <div>
      <h3 style={s.sectionHead}>Discharge Planning</h3>
      <div style={{ background:'#fffbeb', border:'1px solid #fde68a', borderRadius:10, padding:'12px 16px', marginBottom:16, color:'#92400e', fontSize:13 }}>
        Full discharge workflow is handled in the <strong>Discharge module</strong>. Use this section for discharge planning notes only.
      </div>
      <div style={s.formCard}>
        {[
          ['Expected Discharge Date', 'date', 'expectedDischargeDate'],
          ['Discharge Needs', 'textarea', 'dischargeNeeds'],
          ['Home Medication Plan', 'textarea', 'homeMedPlan'],
          ['Follow-Up Plan', 'textarea', 'followUpPlan'],
          ['Physiotherapy / Diet Advice', 'textarea', 'physioAdvice'],
          ['Discharge Barrier Notes', 'textarea', 'barrierNotes'],
        ].map(([l, t, k]) => (
          <div key={k} style={{ marginBottom:14 }}>
            <label style={s.label}>{l}</label>
            {t === 'textarea'
              ? <textarea style={s.textarea} placeholder={`${l}…`} />
              : <input type={t} style={{ ...s.input, maxWidth:220 }} />
            }
          </div>
        ))}
        <div style={{ display:'flex', justifyContent:'flex-end' }}>
          <button style={s.btnSave} onClick={() => alert('Discharge planning saved (local only). Use Discharge module for final discharge.')}>Save Planning Notes</button>
        </div>
      </div>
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
