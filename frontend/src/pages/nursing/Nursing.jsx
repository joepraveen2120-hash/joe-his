import { useState, useEffect, useCallback } from 'react';
import { RefreshCw, ArrowLeft, Check, X, ArrowRight, LayoutDashboard, Building2, ShieldCheck, ClipboardList, Heart, Activity, Thermometer, Droplets, Pill, Syringe, Eye, AlertTriangle, ArrowLeftRight, FileText, Stethoscope } from 'lucide-react';
import api from '../../utils/api';
import { isoDate } from '../../components/module/format';
import FilterPanel from '../../components/common/FilterPanel';
import Can from '../../components/common/Can';
import { WARD_WRITE, NURSING_WRITE } from '../../utils/permissions';

// ─── helpers ──────────────────────────────────────────────────────────────────
const fmt = d => d ? new Date(d).toLocaleString('en-IN', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }) : '—';
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }) : '—';
const daysSince = d => d ? Math.floor((Date.now() - new Date(d)) / 86400000) : 0;
const patientName = p => p ? `${p.firstName||''} ${p.lastName||''}`.trim() : '—';
const doctorName  = d => d ? `Dr. ${d.firstName||''} ${d.lastName||''}`.trim() : '—';
const calcAge     = dob => dob ? Math.floor((Date.now() - new Date(dob)) / 31557600000) : '—';
const localNow    = () => { const n = new Date(); return new Date(n.getTime() - n.getTimezoneOffset()*60000).toISOString().slice(0,16); };
const localToday  = () => isoDate();

// ─── sidebar sections ─────────────────────────────────────────────────────────
const SECTIONS = [
  { key:'overview',      label:'Patient Overview',          group:'Overview',    icon:<LayoutDashboard size={14}/> },
  { key:'reception',     label:'Patient Reception',         group:'Admission',   icon:<Building2 size={14}/>      },
  { key:'verification',  label:'Identity Verification',     group:'Admission',   icon:<ShieldCheck size={14}/>    },
  { key:'assessment',    label:'Initial Assessment',        group:'Assessment',  icon:<ClipboardList size={14}/>  },
  { key:'careplan',      label:'Nursing Care Plan',         group:'Assessment',  icon:<Heart size={14}/>          },
  { key:'vitals',        label:'Vitals Monitoring',         group:'Monitoring',  icon:<Activity size={14}/>       },
  { key:'pain',          label:'Pain Assessment',           group:'Monitoring',  icon:<Thermometer size={14}/>    },
  { key:'fluidio',       label:'Fluid Intake / Output',     group:'Monitoring',  icon:<Droplets size={14}/>       },
  { key:'mar',           label:'Medication (MAR)',           group:'Clinical',    icon:<Pill size={14}/>           },
  { key:'procedures',    label:'Nursing Procedures',        group:'Clinical',    icon:<Syringe size={14}/>        },
  { key:'obs',           label:'Observation Notes',         group:'Clinical',    icon:<Eye size={14}/>            },
  { key:'escalation',    label:'Escalation / Critical',     group:'Clinical',    icon:<AlertTriangle size={14}/>  },
  { key:'handover',      label:'Shift Handover',            group:'Handover',    icon:<ArrowLeftRight size={14}/> },
];

// ─── badge ────────────────────────────────────────────────────────────────────
function Badge({ label, color = 'gray' }) {
  const map = {
    green:  { bg:'#f0fdf4', color:'#059669', border:'#bbf7d0' },
    red:    { bg:'#fef2f2', color:'#dc2626', border:'#fecaca' },
    orange: { bg:'#fffbeb', color:'#d97706', border:'#fde68a' },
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

function painColor(score) {
  if (score == null) return 'gray';
  if (score <= 3) return 'green';
  if (score <= 6) return 'orange';
  return 'red';
}

function Chk({ id, label, checked, onChange }) {
  return (
    <label htmlFor={id} style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer', fontSize:13, color:'#374151' }}>
      <input type="checkbox" id={id} checked={!!checked} onChange={e => onChange(e.target.checked)}
        style={{ width:15, height:15, cursor:'pointer', accentColor:'#1e3a5f' }} />
      {label}
    </label>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// NURSING LIST
// ═══════════════════════════════════════════════════════════════════════════════
function NursingList({ admissions, loading, onOpen, wards, search, setSearch, fromDate, setFromDate, toDate, setToDate, wardFilter, setWardFilter, onRefresh }) {
  const filtered = admissions.filter(a => {
    if (wardFilter && String(a.ward?.id) !== wardFilter) return false;
    if (fromDate && a.admissionDate && a.admissionDate.slice(0,10) < fromDate) return false;
    if (toDate   && a.admissionDate && a.admissionDate.slice(0,10) > toDate)   return false;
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
          <h2 style={s.title}>Nursing</h2>
          <p style={s.sub}>Active inpatient nursing workflow</p>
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
                  <select value={draft.wardId||''} onChange={e => set('wardId', e.target.value)}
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
      <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12, padding:'12px 20px', flexShrink:0 }}>
        {[
          { label:'Active Patients', value: admissions.length, color:'#10b981', bg:'rgba(16,185,129,0.1)' },
          { label:'Wards Active',    value: [...new Set(admissions.map(a => a.ward?.wardName).filter(Boolean))].length, color:'#3b82f6', bg:'rgba(59,130,246,0.1)' },
          { label:'Today Admitted',  value: admissions.filter(a => a.admissionDate?.slice(0,10) === localToday()).length, color:'#f59e0b', bg:'rgba(245,158,11,0.1)' },
        ].map(st => (
          <div key={st.label} style={{ background:'#fff', borderRadius:10, padding:'12px 16px', border:'1px solid #e2e8f0', display:'flex', alignItems:'center', gap:12, boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
            <div style={{ width:40, height:40, borderRadius:8, background:st.bg, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
              <span style={{ color:st.color, fontSize:12, fontWeight:700 }}>RN</span>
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
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead>
            <tr>{['Admission Date','IP Number','Patient','MRN','Doctor','Ward / Bed','Days','Action'].map(h => <th key={h} style={s.th}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={8} style={s.empty}>Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={8} style={s.empty}>No active patients found.</td></tr>}
            {!loading && filtered.map(a => (
              <tr key={a.id} style={s.tr}>
                <td style={s.td}>{fmtDate(a.admissionDate)}</td>
                <td style={s.td}><span style={{ fontFamily:'monospace', color:'#1e3a5f', fontWeight:700 }}>{a.admissionNumber}</span></td>
                <td style={s.td}>
                  <div style={{ fontWeight:600, color:'#0f172a' }}>{patientName(a.patient)}</div>
                  <div style={{ color:'#94a3b8', fontSize:11 }}>{calcAge(a.patient?.dateOfBirth)}y · {a.patient?.gender||'—'}</div>
                </td>
                <td style={s.td}><span style={{ color:'#1e3a5f', fontSize:12, fontFamily:'monospace' }}>{a.patient?.mrn||'—'}</span></td>
                <td style={s.td}>{doctorName(a.doctor)}</td>
                <td style={s.td}>
                  <div style={{ fontWeight:500 }}>{a.ward?.wardName||'—'}</div>
                  {a.bed && <div style={{ color:'#1e3a5f', fontSize:11, fontFamily:'monospace' }}>Bed {a.bed.bedNumber}</div>}
                </td>
                <td style={s.td}>
                  <span style={{ background:'rgba(29,78,216,0.1)', color:'#1e3a5f', padding:'2px 8px', borderRadius:10, fontSize:12, fontWeight:700 }}>
                    {daysSince(a.admissionDate)}d
                  </span>
                </td>
                <td style={s.td}><button style={s.btnView} onClick={() => onOpen(a)}>Open Chart</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </div>{/* end scrollable */}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// NURSING CHART
// ═══════════════════════════════════════════════════════════════════════════════
function NursingChart({ admission, onBack, setFlash }) {
  const [section, setSection] = useState('overview');
  const [data, setData] = useState({
    reception:[], verification:[], assessment:[], carePlan:[],
    vitals:[], pain:[], fluidIO:[], mar:[], procedures:[], obs:[], escalations:[], handover:[],
  });
  const [loading, setLoading] = useState(false);
  const admId = admission.id;

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const endpoints = [
        ['reception',    `/nursing/${admId}/reception`],
        ['verification', `/nursing/${admId}/verification`],
        ['assessment',   `/ipd/${admId}/nursing-assessment`],
        ['carePlan',     `/nursing/${admId}/care-plan`],
        ['vitals',       `/ipd/${admId}/vitals`],
        ['pain',         `/nursing/${admId}/pain`],
        ['fluidIO',      `/nursing/${admId}/fluid-io`],
        ['mar',          `/ipd/${admId}/mar`],
        ['procedures',   `/nursing/${admId}/procedures`],
        ['obs',          `/nursing/${admId}/obs-notes`],
        ['escalations',  `/nursing/${admId}/escalations`],
        ['handover',     `/nursing/${admId}/handover`],
      ];
      const results = await Promise.allSettled(endpoints.map(([,url]) => api.get(url)));
      const next = {};
      results.forEach((r, i) => { next[endpoints[i][0]] = r.status === 'fulfilled' ? (r.value.data || []) : []; });
      setData(next);
    } catch {}
    finally { setLoading(false); }
  }, [admId]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const showFlash = (msg, type = 'success') => { setFlash({ msg, type }); setTimeout(() => setFlash(null), 4000); };
  const push    = (key, item) => setData(d => ({ ...d, [key]: [item, ...d[key]] }));
  const replace = (key, item) => setData(d => ({ ...d, [key]: d[key].map(x => x.id === item.id ? item : x) }));

  const p = admission.patient || {};
  const initials = `${p.firstName?.[0]||''}${p.lastName?.[0]||''}`.toUpperCase() || 'N';
  const groups = [...new Set(SECTIONS.map(sc => sc.group))];

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden' }}>

      <div style={{ background:'#fff', borderBottom:'1px solid #e2e8f0', padding:'12px 24px', flexShrink:0 }}>
        <button onClick={onBack} style={{ ...s.back, display:'flex', alignItems:'center', gap:6 }}><ArrowLeft size={14} /> Back to Nursing List</button>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginTop:8 }}>
          <div style={{ display:'flex', gap:14, alignItems:'flex-start' }}>
            <div style={s.avatar}>{initials}</div>
            <div>
              <div style={s.patientName}>{patientName(p)}</div>
              <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                {[p.mrn, p.gender, p.dateOfBirth && `${calcAge(p.dateOfBirth)} yrs`, p.bloodGroup].filter(Boolean).map((t, i) => (
                  <span key={i} style={{ background:'#f1f5f9', borderRadius:6, padding:'2px 8px', fontSize:12, color:'#374151' }}>{t}</span>
                ))}
              </div>
            </div>
          </div>
          <div style={{ textAlign:'right' }}>
            <div style={{ fontFamily:'monospace', color:'#1e3a5f', fontWeight:700, fontSize:15 }}>{admission.admissionNumber}</div>
            <div style={{ color:'#64748b', fontSize:12, marginTop:2 }}>Admitted: {fmt(admission.admissionDate)}</div>
            <div style={{ color:'#64748b', fontSize:12 }}>{admission.ward?.wardName||'—'}{admission.bed?` · Bed ${admission.bed.bedNumber}`:''}</div>
            <div style={{ color:'#64748b', fontSize:12 }}>{doctorName(admission.doctor)}</div>
            <div style={{ marginTop:4 }}><Badge label={`${daysSince(admission.admissionDate)}d admitted`} color="blue" /></div>
          </div>
        </div>
      </div>

      <div style={{ display:'flex', flex:1, overflow:'hidden' }}>
        <div style={{ width:210, background:'#fff', borderRight:'1px solid #e2e8f0', overflowY:'auto', flexShrink:0, padding:'12px 0' }}>
          {groups.map((group, gi) => (
            <div key={group} style={{ marginBottom:8 }}>
              {gi > 0 && <div style={{ height:1, background:'#f1f5f9', margin:'0 16px 8px' }} />}
              <div style={{ color:'#94a3b8', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.8, padding:'8px 16px 4px' }}>{group}</div>
              {SECTIONS.filter(sc => sc.group === group).map(sc => (
                <button key={sc.key} onClick={() => setSection(sc.key)}
                  style={{ display:'flex', alignItems:'center', gap:8, width:'100%', border:'none', padding:'8px 16px', cursor:'pointer', textAlign:'left',
                    borderLeft: section === sc.key ? '3px solid #1e3a5f' : '3px solid transparent',
                    background:  section === sc.key ? '#eff6ff' : 'transparent' }}>
                  <span style={{ display:'flex', alignItems:'center', color: section === sc.key ? '#1e3a5f' : '#94a3b8' }}>{sc.icon}</span>
                  <span style={{ color: section === sc.key ? '#1e3a5f' : '#64748b', fontSize:13, fontWeight: section === sc.key ? 700 : 400 }}>{sc.label}</span>
                </button>
              ))}
            </div>
          ))}
        </div>

        <div style={{ flex:1, overflowY:'auto', padding:24 }}>
          {loading && <div style={{ color:'#94a3b8', textAlign:'center', paddingTop:60 }}>Loading…</div>}
          {!loading && <>
            {section === 'overview'     && <SecOverview admission={admission} data={data} />}
            {section === 'reception'    && <SecReception    admId={admId} items={data.reception}    push={i => push('reception',i)}    showFlash={showFlash} />}
            {section === 'verification' && <SecVerification admId={admId} items={data.verification} push={i => push('verification',i)} showFlash={showFlash} />}
            {section === 'assessment'   && <SecAssessment   admId={admId} items={data.assessment}   push={i => push('assessment',i)}   showFlash={showFlash} />}
            {section === 'careplan'     && <SecCarePlan     admId={admId} items={data.carePlan}     push={i => push('carePlan',i)}     showFlash={showFlash} />}
            {section === 'vitals'       && <SecVitals       admId={admId} items={data.vitals}       push={i => push('vitals',i)}       showFlash={showFlash} />}
            {section === 'pain'         && <SecPain         admId={admId} items={data.pain}         push={i => push('pain',i)}         showFlash={showFlash} />}
            {section === 'fluidio'      && <SecFluidIO      admId={admId} items={data.fluidIO}      push={i => push('fluidIO',i)}      showFlash={showFlash} />}
            {section === 'mar'          && <SecMAR          admId={admId} items={data.mar}          push={i => push('mar',i)} replace={i => replace('mar',i)} showFlash={showFlash} />}
            {section === 'procedures'   && <SecProcedures   admId={admId} items={data.procedures}   push={i => push('procedures',i)}   showFlash={showFlash} />}
            {section === 'obs'          && <SecObsNotes     admId={admId} items={data.obs}          push={i => push('obs',i)}          showFlash={showFlash} />}
            {section === 'escalation'   && <SecEscalation   admId={admId} items={data.escalations}  push={i => push('escalations',i)}  showFlash={showFlash} />}
            {section === 'handover'     && <SecHandover     admId={admId} items={data.handover}     push={i => push('handover',i)}     showFlash={showFlash} />}
          </>}
        </div>
      </div>
    </div>
  );
}

// ─── Overview ─────────────────────────────────────────────────────────────────
function SecOverview({ admission, data }) {
  const latestVitals = data.vitals[0];
  const latestPain   = data.pain[0];
  const pendingMAR   = data.mar.filter(m => m.status === 'DUE').length;
  const totalIntake  = data.fluidIO.filter(f => f.ioType === 'INTAKE').reduce((a,f) => a+(f.volume||0), 0);
  const totalOutput  = data.fluidIO.filter(f => f.ioType === 'OUTPUT').reduce((a,f) => a+(f.volume||0), 0);

  return (
    <div>
      <h3 style={s.sectionHead}>Patient Overview</h3>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:12, marginBottom:20 }}>
        {[
          { l:'Days Admitted',  v:daysSince(admission.admissionDate), c:'#1e3a5f' },
          { l:'Vitals Records', v:data.vitals.length,                 c:'#059669' },
          { l:'MAR Pending',    v:pendingMAR, c:pendingMAR>0?'#dc2626':'#059669' },
          { l:'Fluid In (mL)',  v:totalIntake,                        c:'#059669' },
          { l:'Fluid Out (mL)', v:totalOutput,                        c:'#d97706' },
        ].map(({ l,v,c }) => (
          <div key={l} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:'14px 18px', textAlign:'center' }}>
            <div style={{ fontSize:26, fontWeight:800, color:c, lineHeight:1 }}>{v}</div>
            <div style={{ fontSize:11, color:'#94a3b8', marginTop:4, fontWeight:500 }}>{l}</div>
          </div>
        ))}
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
        <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
          <div style={s.cardTitle}>Latest Vitals {latestVitals && <span style={{ fontSize:11, color:'#94a3b8', fontWeight:400 }}>{fmt(latestVitals.recordedAt)}</span>}</div>
          {latestVitals ? (
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
              {[['Temperature', latestVitals.temperature!=null?`${latestVitals.temperature}°C`:'—', latestVitals.temperature>38.5?'#dc2626':null],
                ['Pulse', latestVitals.pulse!=null?`${latestVitals.pulse} bpm`:'—', null],
                ['SpO2', latestVitals.spo2!=null?`${latestVitals.spo2}%`:'—', latestVitals.spo2<95?'#dc2626':null],
                ['BP', (latestVitals.bloodPressureSystolic&&latestVitals.bloodPressureDiastolic)?`${latestVitals.bloodPressureSystolic}/${latestVitals.bloodPressureDiastolic}`:'—', null],
              ].map(([l,v,c]) => (
                <div key={l} style={{ background:'#f8fafc', borderRadius:8, padding:'8px 10px' }}>
                  <div style={{ fontSize:10, color:'#94a3b8', fontWeight:600, textTransform:'uppercase', letterSpacing:0.4 }}>{l}</div>
                  <div style={{ fontSize:14, fontWeight:700, color:c||'#0f172a', marginTop:2 }}>{v}</div>
                </div>
              ))}
            </div>
          ) : <div style={{ color:'#94a3b8', fontSize:13, padding:'16px 0' }}>No vitals recorded yet.</div>}
        </div>

        <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
          <div style={s.cardTitle}>Pain Assessment {latestPain && <span style={{ fontSize:11, color:'#94a3b8', fontWeight:400 }}>{fmt(latestPain.assessmentDateTime)}</span>}</div>
          {latestPain ? (
            <div>
              <div style={{ display:'flex', gap:10, alignItems:'center', marginBottom:8 }}>
                <Badge label={`Score: ${latestPain.painScore}/10`} color={painColor(latestPain.painScore)} />
                {latestPain.severity && <Badge label={latestPain.severity} color="orange" />}
              </div>
              {latestPain.painLocation && <div style={{ fontSize:13, color:'#374151' }}>Location: {latestPain.painLocation}</div>}
            </div>
          ) : <div style={{ color:'#94a3b8', fontSize:13, padding:'16px 0' }}>No pain assessments recorded.</div>}

          <div style={s.cardTitle}>Critical Escalations</div>
          {data.escalations.length === 0
            ? <div style={{ color:'#94a3b8', fontSize:13 }}>No escalations.</div>
            : data.escalations.slice(0,3).map(e => (
              <div key={e.id} style={{ display:'flex', gap:8, alignItems:'flex-start', marginBottom:6 }}>
                <Badge label={e.triggerType||'ALERT'} color="red" />
                <div>
                  <div style={{ fontSize:12, color:'#374151' }}>{e.criticalFinding}</div>
                  <div style={{ fontSize:11, color:'#94a3b8' }}>{fmt(e.escalationDateTime)}</div>
                </div>
              </div>
            ))
          }
        </div>

        <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
          <div style={s.cardTitle}>Nursing Workflow Status</div>
          {[['Patient Reception',data.reception.length>0],['Identity Verification',data.verification.length>0],
            ['Initial Assessment',data.assessment.length>0],['Care Plan Created',data.carePlan.length>0],
            ['Vitals Monitored',data.vitals.length>0],['Pain Assessed',data.pain.length>0],
            ['Fluid I/O Started',data.fluidIO.length>0],['Procedures Performed',data.procedures.length>0],
            ['Obs Notes Recorded',data.obs.length>0],
          ].map(([l,done]) => (
            <div key={l} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'6px 0', borderBottom:'1px solid #f8fafc' }}>
              <span style={{ fontSize:13, color:'#374151' }}>{l}</span>
              <Badge label={done?'Done':'Pending'} color={done?'green':'gray'} />
            </div>
          ))}
        </div>

        <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
          <div style={s.cardTitle}>Recent Observation Notes</div>
          {data.obs.length === 0
            ? <div style={{ color:'#94a3b8', fontSize:13 }}>No observation notes.</div>
            : data.obs.slice(0,4).map(n => (
              <div key={n.id} style={{ borderBottom:'1px solid #f1f5f9', paddingBottom:8, marginBottom:8 }}>
                <div style={{ display:'flex', justifyContent:'space-between' }}>
                  <span style={{ fontSize:12, fontWeight:600, color:'#374151' }}>{n.enteredBy}</span>
                  <span style={{ fontSize:11, color:'#94a3b8' }}>{fmt(n.noteDateTime)}</span>
                </div>
                {n.patientCondition && <Badge label={n.patientCondition} color="blue" />}
                {n.observation && <div style={{ fontSize:12, color:'#64748b', marginTop:4 }}>{n.observation}</div>}
              </div>
            ))
          }
        </div>
      </div>
    </div>
  );
}

// ─── Reception ────────────────────────────────────────────────────────────────
function SecReception({ admId, items, push, showFlash }) {
  const [show, setShow] = useState(items.length === 0);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ receivedDateTime:localNow(), patientConditionOnArrival:'STABLE', belongingsReceived:false });
  const set = (k,v) => setForm(f => ({ ...f, [k]:v }));

  const handleSave = async () => {
    setSaving(true);
    try { const r = await api.post(`/nursing/${admId}/reception`, form); push(r.data); setShow(false); showFlash('Reception saved.'); }
    catch { showFlash('Failed to save.', 'error'); } finally { setSaving(false); }
  };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Patient Reception</h3>
        <Can any={WARD_WRITE}><button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show?'Cancel':'+ New Reception'}</button></Can>
      </div>
      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={s.grid3}>
            <div><label style={s.label}>Received Date / Time</label><input type="datetime-local" style={s.input} value={form.receivedDateTime} onChange={e => set('receivedDateTime', e.target.value)} /></div>
            <div><label style={s.label}>Received By</label><input style={s.input} value={form.receivedBy||''} onChange={e => set('receivedBy', e.target.value)} placeholder="Nurse / staff name" /></div>
            <div><label style={s.label}>Source Location</label>
              <select style={s.input} value={form.sourceLocation||''} onChange={e => set('sourceLocation', e.target.value)}>
                <option value="">Select…</option>
                {['Admission Desk','OPD','Emergency','ICU','Operation Theatre','Another Ward'].map(o => <option key={o}>{o}</option>)}
              </select>
            </div>
          </div>
          <div style={s.grid2}>
            <div><label style={s.label}>Condition on Arrival</label>
              <select style={s.input} value={form.patientConditionOnArrival} onChange={e => set('patientConditionOnArrival', e.target.value)}>
                {['STABLE','FAIR','SERIOUS','CRITICAL'].map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
            <div style={{ paddingTop:22 }}><Chk id="belRec" label="Belongings Received" checked={form.belongingsReceived} onChange={v => set('belongingsReceived',v)} /></div>
          </div>
          <div style={s.cardTitle}>Attender Details</div>
          <div style={s.grid3}>
            <div><label style={s.label}>Attender Name</label><input style={s.input} value={form.attenderName||''} onChange={e => set('attenderName', e.target.value)} /></div>
            <div><label style={s.label}>Relation</label><input style={s.input} value={form.attenderRelation||''} onChange={e => set('attenderRelation', e.target.value)} /></div>
            <div><label style={s.label}>Phone</label><input style={s.input} value={form.attenderPhone||''} onChange={e => set('attenderPhone', e.target.value)} /></div>
          </div>
          <div><label style={s.label}>Handover Notes</label><textarea style={s.textarea} value={form.handoverNotes||''} onChange={e => set('handoverNotes', e.target.value)} /></div>
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10, marginTop:14 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving?'Saving…':'Save Reception'}</button>
          </div>
        </div>
      )}
      {items.map(r => (
        <div key={r.id} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16, marginBottom:10 }}>
          <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
            <span style={{ fontWeight:600, color:'#0f172a' }}>{r.receivedBy||'—'}</span>
            <span style={{ fontSize:12, color:'#94a3b8' }}>{fmt(r.receivedDateTime)}</span>
          </div>
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            {r.sourceLocation && <Badge label={r.sourceLocation} color="blue" />}
            {r.patientConditionOnArrival && <Badge label={r.patientConditionOnArrival} color={r.patientConditionOnArrival==='STABLE'?'green':r.patientConditionOnArrival==='CRITICAL'?'red':'orange'} />}
            {r.belongingsReceived && <Badge label="Belongings Received" color="green" />}
          </div>
          {r.handoverNotes && <div style={{ fontSize:12, color:'#64748b', marginTop:8 }}>{r.handoverNotes}</div>}
        </div>
      ))}
      {items.length===0 && !show && <div style={{ color:'#94a3b8', textAlign:'center', padding:40, fontSize:13 }}>No reception records yet.</div>}
    </div>
  );
}

// ─── Identity Verification ────────────────────────────────────────────────────
function SecVerification({ admId, items, push, showFlash }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ verifiedDateTime:localNow(), patientNameVerified:false, mrnVerified:false, wristbandChecked:false, allergyAlertChecked:false, bedVerified:false });
  const set = (k,v) => setForm(f => ({ ...f, [k]:v }));

  const handleSave = async () => {
    setSaving(true);
    try { const r = await api.post(`/nursing/${admId}/verification`, form); push(r.data); setShow(false); showFlash('Verification saved.'); }
    catch { showFlash('Failed.', 'error'); } finally { setSaving(false); }
  };

  const allOk = form.patientNameVerified && form.mrnVerified && form.wristbandChecked && form.allergyAlertChecked && form.bedVerified;

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Identity Verification</h3>
        <Can any={NURSING_WRITE}><button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show?'Cancel':'+ New Verification'}</button></Can>
      </div>
      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={s.cardTitle}>Verification Checklist</div>
          <div style={{ display:'flex', flexDirection:'column', gap:12, marginBottom:16 }}>
            <Chk id="vnm"  label="Patient Name Verified"  checked={form.patientNameVerified}  onChange={v => set('patientNameVerified',v)} />
            <Chk id="vmrn" label="MRN Verified"           checked={form.mrnVerified}           onChange={v => set('mrnVerified',v)} />
            <Chk id="vwb"  label="Wristband Checked"      checked={form.wristbandChecked}      onChange={v => set('wristbandChecked',v)} />
            <Chk id="vaa"  label="Allergy Alert Checked"  checked={form.allergyAlertChecked}   onChange={v => set('allergyAlertChecked',v)} />
            <Chk id="vbd"  label="Bed Verified"           checked={form.bedVerified}           onChange={v => set('bedVerified',v)} />
          </div>
          {allOk && <div style={{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:8, padding:'8px 12px', color:'#059669', fontSize:13, fontWeight:600, marginBottom:12 }}>All verification checks complete.</div>}
          <div style={s.grid2}>
            <div><label style={s.label}>Verified By</label><input style={s.input} value={form.verifiedBy||''} onChange={e => set('verifiedBy', e.target.value)} /></div>
            <div><label style={s.label}>Verified Date / Time</label><input type="datetime-local" style={s.input} value={form.verifiedDateTime} onChange={e => set('verifiedDateTime', e.target.value)} /></div>
          </div>
          <div><label style={s.label}>Remarks</label><textarea style={s.textarea} value={form.remarks||''} onChange={e => set('remarks', e.target.value)} /></div>
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10, marginTop:14 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving?'Saving…':'Save Verification'}</button>
          </div>
        </div>
      )}
      {items.map(v => (
        <div key={v.id} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16, marginBottom:10 }}>
          <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
            <span style={{ fontWeight:600, color:'#0f172a' }}>{v.verifiedBy||'—'}</span>
            <span style={{ fontSize:12, color:'#94a3b8' }}>{fmt(v.verifiedDateTime)}</span>
          </div>
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            {[['Patient Name',v.patientNameVerified],['MRN',v.mrnVerified],['Wristband',v.wristbandChecked],['Allergy Alert',v.allergyAlertChecked],['Bed',v.bedVerified]].map(([l,ok]) => (
              <Badge key={l} label={<>{l}: {ok ? <Check size={11} /> : <X size={11} />}</>} color={ok?'green':'red'} />
            ))}
          </div>
          {v.remarks && <div style={{ fontSize:12, color:'#64748b', marginTop:8 }}>{v.remarks}</div>}
        </div>
      ))}
      {items.length===0 && !show && <div style={{ color:'#94a3b8', textAlign:'center', padding:40, fontSize:13 }}>No verifications recorded.</div>}
    </div>
  );
}

// ─── Initial Assessment ───────────────────────────────────────────────────────
function SecAssessment({ admId, items, push, showFlash }) {
  const [show, setShow] = useState(items.length===0);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ allergyConfirmed:false, ivLinePresent:false, catheterPresent:false, drainPresent:false });
  const [expanded, setExpanded] = useState(null);
  const set = (k,v) => setForm(f => ({ ...f, [k]:v }));

  const handleSave = async () => {
    setSaving(true);
    try { const r = await api.post(`/ipd/${admId}/nursing-assessment`, form); push(r.data); setShow(false); showFlash('Assessment saved.'); }
    catch { showFlash('Failed.', 'error'); } finally { setSaving(false); }
  };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Initial Nursing Assessment</h3>
        <Can any={WARD_WRITE}><button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show?'Cancel':'+ New Assessment'}</button></Can>
      </div>
      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={s.cardTitle}>Baseline Vitals</div>
          <div style={s.grid4}>
            {[['temperature','Temp (°C)'],['pulse','Pulse (bpm)'],['respiratoryRate','Resp. Rate'],['spo2','SpO2 (%)'],['painScore','Pain (0-10)'],['height','Height (cm)'],['weight','Weight (kg)']].map(([k,l]) => (
              <div key={k}><label style={s.label}>{l}</label><input type="number" style={s.input} value={form[k]||''} onChange={e => set(k, e.target.value)} /></div>
            ))}
            <div><label style={s.label}>Blood Pressure</label><input style={s.input} placeholder="120/80" value={form.bloodPressure||''} onChange={e => set('bloodPressure', e.target.value)} /></div>
          </div>
          <div style={s.cardTitle}>Clinical Status</div>
          <div style={s.grid3}>
            <div><label style={s.label}>General Condition</label><input style={s.input} value={form.patientCondition||''} onChange={e => set('patientCondition', e.target.value)} /></div>
            <div><label style={s.label}>Mobility Status</label><input style={s.input} value={form.mobilityStatus||''} onChange={e => set('mobilityStatus', e.target.value)} /></div>
            <div><label style={s.label}>Isolation</label><input style={s.input} value={form.isolationStatus||''} onChange={e => set('isolationStatus', e.target.value)} /></div>
            <div><label style={s.label}>Diet Type</label>
              <select style={s.input} value={form.dietType||''} onChange={e => set('dietType', e.target.value)}>
                <option value="">Select…</option>
                {['Normal','Soft','Liquid','Diabetic','Renal','NPO','Tube Feeding'].map(o => <option key={o}>{o}</option>)}
              </select>
            </div>
            <div><label style={s.label}>Fall Risk Score</label><input type="number" style={s.input} value={form.fallRiskScore||''} onChange={e => set('fallRiskScore', e.target.value)} /></div>
            <div><label style={s.label}>Braden Score</label><input type="number" style={s.input} value={form.bradenScore||''} onChange={e => set('bradenScore', e.target.value)} /></div>
          </div>
          <div style={s.cardTitle}>Lines / Devices / Allergy</div>
          <div style={{ display:'flex', gap:20, marginBottom:12, flexWrap:'wrap' }}>
            <Chk id="aiv" label="IV Line Present"   checked={form.ivLinePresent}    onChange={v => set('ivLinePresent',v)} />
            <Chk id="aca" label="Catheter Present"  checked={form.catheterPresent}  onChange={v => set('catheterPresent',v)} />
            <Chk id="adr" label="Drain Present"     checked={form.drainPresent}     onChange={v => set('drainPresent',v)} />
            <Chk id="aal" label="Allergy Confirmed" checked={form.allergyConfirmed} onChange={v => set('allergyConfirmed',v)} />
          </div>
          {form.allergyConfirmed && (
            <div style={{ marginBottom:14 }}><label style={s.label}>Allergy Details</label><textarea style={s.textarea} value={form.allergyDetails||''} onChange={e => set('allergyDetails', e.target.value)} placeholder="List allergies…" /></div>
          )}
          <div style={s.grid2}>
            <div><label style={s.label}>Nurse Name</label><input style={s.input} value={form.nurseName||''} onChange={e => set('nurseName', e.target.value)} /></div>
          </div>
          <div style={{ marginBottom:14 }}><label style={s.label}>Nursing Notes</label><textarea style={s.textarea} value={form.nursingNotes||''} onChange={e => set('nursingNotes', e.target.value)} /></div>
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving?'Saving…':'Save Assessment'}</button>
          </div>
        </div>
      )}
      {items.map(n => (
        <div key={n.id} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, marginBottom:10, overflow:'hidden' }}>
          <div onClick={() => setExpanded(expanded===n.id?null:n.id)} style={{ display:'flex', justifyContent:'space-between', padding:'12px 16px', cursor:'pointer' }}>
            <div>
              <span style={{ fontWeight:600, color:'#0f172a' }}>{n.nurseName||'Nurse'}</span>
              <span style={{ color:'#94a3b8', fontSize:12, marginLeft:10 }}>{fmt(n.assessedAt)}</span>
              {n.patientCondition && <span style={{ marginLeft:8 }}><Badge label={n.patientCondition} color="blue" /></span>}
            </div>
            <span style={{ color:'#94a3b8' }}>{expanded===n.id?'▲':'▼'}</span>
          </div>
          {expanded===n.id && (
            <div style={{ padding:'0 16px 16px', borderTop:'1px solid #f1f5f9' }}>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:8, marginTop:12 }}>
                {[['Temp',n.temperature!=null?`${n.temperature}°C`:'—'],['Pulse',n.pulse??'—'],['RR',n.respiratoryRate??'—'],['BP',n.bloodPressure||'—'],['SpO2',n.spo2!=null?`${n.spo2}%`:'—'],['Pain',n.painScore!=null?`${n.painScore}/10`:'—'],['Fall Risk',n.fallRiskScore??'—'],['Braden',n.bradenScore??'—']].map(([l,v]) => (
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
      {items.length===0 && !show && <div style={{ color:'#94a3b8', textAlign:'center', padding:40, fontSize:13 }}>No assessments recorded.</div>}
    </div>
  );
}

// ─── Care Plan ────────────────────────────────────────────────────────────────
function SecCarePlan({ admId, items, push, showFlash }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ status:'ACTIVE' });
  const set = (k,v) => setForm(f => ({ ...f, [k]:v }));

  const handleSave = async () => {
    setSaving(true);
    try { const r = await api.post(`/nursing/${admId}/care-plan`, form); push(r.data); setForm({ status:'ACTIVE' }); setShow(false); showFlash('Care plan saved.'); }
    catch { showFlash('Failed.', 'error'); } finally { setSaving(false); }
  };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Nursing Care Plan</h3>
        <Can any={NURSING_WRITE}><button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show?'Cancel':'+ New Care Plan'}</button></Can>
      </div>
      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:12 }}>
            {[['nursingDiagnosis','Nursing Diagnosis'],['goals','Goals'],['interventions','Interventions'],['precautions','Precautions']].map(([k,l]) => (
              <div key={k}><label style={s.label}>{l}</label><textarea style={s.textarea} rows={2} value={form[k]||''} onChange={e => set(k, e.target.value)} /></div>
            ))}
          </div>
          <div style={{ marginBottom:12 }}><label style={s.label}>Special Instructions</label><textarea style={s.textarea} rows={2} value={form.specialInstructions||''} onChange={e => set('specialInstructions', e.target.value)} /></div>
          <div style={s.grid3}>
            <div><label style={s.label}>Monitoring Frequency</label><input style={s.input} value={form.monitoringFrequency||''} onChange={e => set('monitoringFrequency', e.target.value)} placeholder="e.g. Every 4 hours" /></div>
            <div><label style={s.label}>Created By</label><input style={s.input} value={form.createdBy||''} onChange={e => set('createdBy', e.target.value)} /></div>
            <div><label style={s.label}>Status</label>
              <select style={s.input} value={form.status} onChange={e => set('status', e.target.value)}>
                {['ACTIVE','RESOLVED','DISCONTINUED'].map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving?'Saving…':'Save Care Plan'}</button>
          </div>
        </div>
      )}
      {items.map(cp => (
        <div key={cp.id} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16, marginBottom:10 }}>
          <div style={{ display:'flex', justifyContent:'space-between', marginBottom:10 }}>
            <div><Badge label={cp.status||'ACTIVE'} color={cp.status==='ACTIVE'?'green':'gray'} /><span style={{ marginLeft:10, fontSize:12, color:'#94a3b8' }}>{cp.createdBy} · {fmt(cp.createdDateTime)}</span></div>
            {cp.monitoringFrequency && <Badge label={cp.monitoringFrequency} color="blue" />}
          </div>
          {[['Nursing Diagnosis',cp.nursingDiagnosis],['Goals',cp.goals],['Interventions',cp.interventions],['Precautions',cp.precautions],['Special Instructions',cp.specialInstructions]].map(([l,v]) => v ? (
            <div key={l} style={{ marginBottom:8 }}>
              <div style={{ fontSize:10, color:'#94a3b8', fontWeight:700, textTransform:'uppercase', marginBottom:2 }}>{l}</div>
              <div style={{ fontSize:13, color:'#374151', lineHeight:1.6 }}>{v}</div>
            </div>
          ) : null)}
        </div>
      ))}
      {items.length===0 && !show && <div style={{ color:'#94a3b8', textAlign:'center', padding:40, fontSize:13 }}>No care plans created.</div>}
    </div>
  );
}

// ─── Vitals ───────────────────────────────────────────────────────────────────
function SecVitals({ admId, items, push, showFlash }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({});
  const set = (k,v) => setForm(f => ({ ...f, [k]:v }));

  const handleSave = async () => {
    setSaving(true);
    try { const r = await api.post(`/ipd/${admId}/vitals`, form); push(r.data); setForm({}); setShow(false); showFlash('Vitals recorded.'); }
    catch { showFlash('Failed.', 'error'); } finally { setSaving(false); }
  };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Vitals Monitoring</h3>
        <Can any={WARD_WRITE}><button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show?'Cancel':'+ Record Vitals'}</button></Can>
      </div>
      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={s.grid4}>
            {[['temperature','Temp (°C)'],['pulse','Pulse (bpm)'],['respiratoryRate','Resp. Rate (/min)'],['bloodPressureSystolic','BP Systolic'],['bloodPressureDiastolic','BP Diastolic'],['spo2','SpO2 (%)'],['painScore','Pain (0-10)'],['bloodSugar','Blood Sugar (mg/dL)'],['weight','Weight (kg)']].map(([k,l]) => (
              <div key={k}><label style={s.label}>{l}</label><input type="number" style={s.input} value={form[k]||''} onChange={e => set(k, e.target.value)} /></div>
            ))}
          </div>
          <div style={s.grid2}>
            <div><label style={s.label}>Recorded By</label><input style={s.input} value={form.recordedBy||''} onChange={e => set('recordedBy', e.target.value)} /></div>
            <div><label style={s.label}>Remarks</label><input style={s.input} value={form.remarks||''} onChange={e => set('remarks', e.target.value)} /></div>
          </div>
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving?'Saving…':'Save Vitals'}</button>
          </div>
        </div>
      )}
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead><tr>{['Date/Time','Temp','Pulse','RR','BP','SpO2','Pain','Sugar','Wt','By'].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {items.length===0 && <tr><td colSpan={10} style={s.empty}>No vitals recorded.</td></tr>}
            {items.map(v => (
              <tr key={v.id} style={s.tr}>
                <td style={s.td}>{fmt(v.recordedAt)}</td>
                <td style={{ ...s.td, color:v.temperature>38.5?'#dc2626':undefined, fontWeight:v.temperature>38.5?700:undefined }}>{v.temperature!=null?`${v.temperature}°C`:'—'}</td>
                <td style={s.td}>{v.pulse??'—'}</td>
                <td style={s.td}>{v.respiratoryRate??'—'}</td>
                <td style={s.td}>{v.bloodPressureSystolic&&v.bloodPressureDiastolic?`${v.bloodPressureSystolic}/${v.bloodPressureDiastolic}`:'—'}</td>
                <td style={{ ...s.td, color:v.spo2<95?'#dc2626':undefined, fontWeight:v.spo2<95?700:undefined }}>{v.spo2!=null?`${v.spo2}%`:'—'}</td>
                <td style={{ ...s.td, color:v.painScore>=7?'#d97706':undefined }}>{v.painScore!=null?`${v.painScore}/10`:'—'}</td>
                <td style={s.td}>{v.bloodSugar??'—'}</td>
                <td style={s.td}>{v.weight!=null?`${v.weight}kg`:'—'}</td>
                <td style={s.td}>{v.recordedBy||'—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Pain Assessment ──────────────────────────────────────────────────────────
function SecPain({ admId, items, push, showFlash }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ assessmentDateTime:localNow() });
  const set = (k,v) => setForm(f => ({ ...f, [k]:v }));

  const handleSave = async () => {
    setSaving(true);
    try { const r = await api.post(`/nursing/${admId}/pain`, form); push(r.data); setForm({ assessmentDateTime:localNow() }); setShow(false); showFlash('Pain assessment saved.'); }
    catch { showFlash('Failed.', 'error'); } finally { setSaving(false); }
  };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Pain Assessment</h3>
        <Can any={NURSING_WRITE}><button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show?'Cancel':'+ Record Pain'}</button></Can>
      </div>
      <div style={{ display:'flex', gap:6, marginBottom:16, flexWrap:'wrap' }}>
        {[[0,'No Pain','#059669'],[1,'Mild (1-3)','#84cc16'],[4,'Moderate (4-6)','#d97706'],[7,'Severe (7-10)','#dc2626']].map(([n,l,c]) => (
          <span key={n} style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'4px 10px', fontSize:12 }}>
            <span style={{ color:c, fontWeight:700 }}>{l}</span>
          </span>
        ))}
      </div>
      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={s.grid3}>
            <div><label style={s.label}>Date / Time</label><input type="datetime-local" style={s.input} value={form.assessmentDateTime} onChange={e => set('assessmentDateTime', e.target.value)} /></div>
            <div><label style={s.label}>Pain Score (0-10)</label><input type="number" min={0} max={10} style={s.input} value={form.painScore||''} onChange={e => set('painScore', e.target.value)} /></div>
            <div><label style={s.label}>Severity</label>
              <select style={s.input} value={form.severity||''} onChange={e => set('severity', e.target.value)}>
                <option value="">Select…</option>
                {['NONE','MILD','MODERATE','SEVERE','CRITICAL'].map(o => <option key={o}>{o}</option>)}
              </select>
            </div>
            <div><label style={s.label}>Pain Location</label><input style={s.input} value={form.painLocation||''} onChange={e => set('painLocation', e.target.value)} placeholder="e.g. Abdomen, Chest" /></div>
            <div><label style={s.label}>Pain Type</label>
              <select style={s.input} value={form.painType||''} onChange={e => set('painType', e.target.value)}>
                <option value="">Select…</option>
                {['Sharp','Dull','Burning','Throbbing','Stabbing','Cramping','Radiating','Aching'].map(o => <option key={o}>{o}</option>)}
              </select>
            </div>
            <div><label style={s.label}>Recorded By</label><input style={s.input} value={form.recordedBy||''} onChange={e => set('recordedBy', e.target.value)} /></div>
          </div>
          <div style={s.grid2}>
            <div><label style={s.label}>Pain Trigger</label><textarea style={s.textarea} rows={2} value={form.painTrigger||''} onChange={e => set('painTrigger', e.target.value)} /></div>
            <div><label style={s.label}>Relief Measures Given</label><textarea style={s.textarea} rows={2} value={form.reliefMeasuresGiven||''} onChange={e => set('reliefMeasuresGiven', e.target.value)} /></div>
          </div>
          <div><label style={s.label}>Response to Treatment</label><textarea style={s.textarea} rows={2} value={form.responseToTreatment||''} onChange={e => set('responseToTreatment', e.target.value)} /></div>
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10, marginTop:14 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving?'Saving…':'Save'}</button>
          </div>
        </div>
      )}
      <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
        {items.length===0 && !show && <div style={{ color:'#94a3b8', textAlign:'center', padding:40, fontSize:13 }}>No pain assessments recorded.</div>}
        {items.map(p => (
          <div key={p.id} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
            <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
              <div style={{ display:'flex', gap:8 }}>
                <Badge label={`Score: ${p.painScore}/10`} color={painColor(p.painScore)} />
                {p.severity && <Badge label={p.severity} color={painColor(p.painScore)} />}
                {p.painType && <Badge label={p.painType} color="gray" />}
              </div>
              <span style={{ fontSize:12, color:'#94a3b8' }}>{fmt(p.assessmentDateTime)}</span>
            </div>
            {p.painLocation && <div style={{ fontSize:13, color:'#374151', marginBottom:4 }}>Location: {p.painLocation}</div>}
            {p.responseToTreatment && <div style={{ fontSize:12, color:'#64748b' }}>{p.responseToTreatment}</div>}
            <div style={{ fontSize:11, color:'#94a3b8', marginTop:4 }}>By {p.recordedBy||'—'}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Fluid I/O ────────────────────────────────────────────────────────────────
function SecFluidIO({ admId, items, push, showFlash }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ioTab, setIoTab] = useState('ALL');
  const [form, setForm] = useState({ recordedDateTime:localNow(), ioType:'INTAKE', unit:'mL' });
  const set = (k,v) => setForm(f => ({ ...f, [k]:v }));

  const INTAKE_CATS = ['Oral Fluids','IV Fluids','Tube Feeding','Blood Transfusion','Other'];
  const OUTPUT_CATS = ['Urine','Stool','Vomiting','Drain Output','Catheter Output','NG Output','Other'];

  const handleSave = async () => {
    setSaving(true);
    try { const r = await api.post(`/nursing/${admId}/fluid-io`, form); push(r.data); setForm({ recordedDateTime:localNow(), ioType:form.ioType, unit:'mL' }); setShow(false); showFlash('Recorded.'); }
    catch { showFlash('Failed.', 'error'); } finally { setSaving(false); }
  };

  const filtered = ioTab==='ALL' ? items : items.filter(i => i.ioType===ioTab);
  const totalIn  = items.filter(i => i.ioType==='INTAKE').reduce((a,f) => a+(f.volume||0), 0);
  const totalOut = items.filter(i => i.ioType==='OUTPUT').reduce((a,f) => a+(f.volume||0), 0);
  const balance  = totalIn - totalOut;

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Fluid Intake / Output</h3>
        <Can any={NURSING_WRITE}><button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show?'Cancel':'+ Record'}</button></Can>
      </div>
      <div style={{ display:'flex', gap:12, marginBottom:16 }}>
        {[['Total Intake',`${totalIn} mL`,'#059669'],['Total Output',`${totalOut} mL`,'#d97706'],['Balance',`${balance>=0?'+':''}${balance} mL`,balance>=0?'#1e3a5f':'#dc2626']].map(([l,v,c]) => (
          <div key={l} style={{ flex:1, background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:'12px 16px', textAlign:'center' }}>
            <div style={{ fontSize:18, fontWeight:800, color:c }}>{v}</div>
            <div style={{ fontSize:11, color:'#94a3b8', fontWeight:500, marginTop:2 }}>{l}</div>
          </div>
        ))}
      </div>
      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={s.grid3}>
            <div><label style={s.label}>Type</label>
              <select style={s.input} value={form.ioType} onChange={e => { set('ioType', e.target.value); set('category',''); }}>
                <option value="INTAKE">Intake</option><option value="OUTPUT">Output</option>
              </select>
            </div>
            <div><label style={s.label}>Category</label>
              <select style={s.input} value={form.category||''} onChange={e => set('category', e.target.value)}>
                <option value="">Select…</option>
                {(form.ioType==='INTAKE'?INTAKE_CATS:OUTPUT_CATS).map(o => <option key={o}>{o}</option>)}
              </select>
            </div>
            <div><label style={s.label}>Volume</label>
              <div style={{ display:'flex', gap:8 }}>
                <input type="number" style={{ ...s.input, flex:2 }} value={form.volume||''} onChange={e => set('volume', e.target.value)} placeholder="Amount" />
                <select style={{ ...s.input, flex:1 }} value={form.unit} onChange={e => set('unit', e.target.value)}>
                  {['mL','L','oz'].map(u => <option key={u}>{u}</option>)}
                </select>
              </div>
            </div>
            <div><label style={s.label}>Date / Time</label><input type="datetime-local" style={s.input} value={form.recordedDateTime} onChange={e => set('recordedDateTime', e.target.value)} /></div>
            <div><label style={s.label}>Route / Source</label><input style={s.input} value={form.routeOrSource||''} onChange={e => set('routeOrSource', e.target.value)} /></div>
            <div><label style={s.label}>Recorded By</label><input style={s.input} value={form.recordedBy||''} onChange={e => set('recordedBy', e.target.value)} /></div>
          </div>
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving?'Saving…':'Record'}</button>
          </div>
        </div>
      )}
      <div style={{ display:'flex', gap:8, marginBottom:12 }}>
        {['ALL','INTAKE','OUTPUT'].map(t => (
          <button key={t} onClick={() => setIoTab(t)} style={{ border:'1px solid', borderColor:ioTab===t?'#1e3a5f':'#e2e8f0', background:ioTab===t?'#1e3a5f':'#fff', color:ioTab===t?'#fff':'#374151', borderRadius:8, padding:'6px 14px', fontSize:12, cursor:'pointer', fontWeight:ioTab===t?700:400 }}>{t}</button>
        ))}
      </div>
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead><tr>{['Date/Time','Type','Category','Volume','Route/Source','By'].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {filtered.length===0 && <tr><td colSpan={6} style={s.empty}>No records.</td></tr>}
            {filtered.map(f => (
              <tr key={f.id} style={s.tr}>
                <td style={s.td}>{fmt(f.recordedDateTime)}</td>
                <td style={s.td}><Badge label={f.ioType} color={f.ioType==='INTAKE'?'green':'orange'} /></td>
                <td style={s.td}>{f.category||'—'}</td>
                <td style={s.td}><span style={{ fontWeight:700, color:f.ioType==='INTAKE'?'#059669':'#d97706' }}>{f.volume} {f.unit}</span></td>
                <td style={s.td}>{f.routeOrSource||'—'}</td>
                <td style={s.td}>{f.recordedBy||'—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── MAR ──────────────────────────────────────────────────────────────────────
function SecMAR({ admId, items, push, replace, showFlash }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ status:'DUE', route:'IV' });
  const set = (k,v) => setForm(f => ({ ...f, [k]:v }));
  const marCol = { ADMINISTERED:'green', COMPLETED:'gray', MISSED:'red', HELD:'orange', REFUSED:'red', DUE:'blue' };

  const handleSave = async () => {
    setSaving(true);
    try { const r = await api.post(`/ipd/${admId}/mar`, form); push(r.data); setForm({ status:'DUE', route:'IV' }); setShow(false); showFlash('MAR entry added.'); }
    catch { showFlash('Failed.', 'error'); } finally { setSaving(false); }
  };
  const markAdmin = async (id) => {
    try { const r = await api.put(`/ipd/mar/${id}`, { status:'ADMINISTERED' }); replace(r.data); showFlash('Marked administered.'); }
    catch { showFlash('Failed.', 'error'); }
  };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Medication Administration Record</h3>
        <Can any={WARD_WRITE}><button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show?'Cancel':'+ Add Medication'}</button></Can>
      </div>
      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={s.grid3}>
            <div><label style={s.label}>Medication Name</label><input style={s.input} value={form.medicationName||''} onChange={e => set('medicationName', e.target.value)} /></div>
            <div><label style={s.label}>Dose</label><input style={s.input} value={form.dose||''} onChange={e => set('dose', e.target.value)} placeholder="e.g. 500 mg" /></div>
            <div><label style={s.label}>Route</label>
              <select style={s.input} value={form.route} onChange={e => set('route', e.target.value)}>
                {['IV','IM','SC','Oral','SL','Topical','Inhalation','Rectal','Other'].map(r => <option key={r}>{r}</option>)}
              </select>
            </div>
            <div><label style={s.label}>Frequency</label><input style={s.input} value={form.frequency||''} onChange={e => set('frequency', e.target.value)} placeholder="e.g. QID, BD" /></div>
            <div><label style={s.label}>Scheduled Time</label><input type="datetime-local" style={s.input} defaultValue={localNow()} onChange={e => set('scheduledTime', e.target.value)} /></div>
            <div><label style={s.label}>Status</label>
              <select style={s.input} value={form.status} onChange={e => set('status', e.target.value)}>
                {['DUE','ADMINISTERED','MISSED','HELD','REFUSED'].map(st => <option key={st}>{st}</option>)}
              </select>
            </div>
            <div><label style={s.label}>Administered By</label><input style={s.input} value={form.administeredBy||''} onChange={e => set('administeredBy', e.target.value)} /></div>
          </div>
          {form.status!=='DUE' && form.status!=='ADMINISTERED' && (
            <div style={{ marginBottom:12 }}><label style={s.label}>Reason (if Missed/Held/Refused)</label><textarea style={s.textarea} rows={2} value={form.reasonIfMissed||''} onChange={e => set('reasonIfMissed', e.target.value)} /></div>
          )}
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving?'Saving…':'Add to MAR'}</button>
          </div>
        </div>
      )}
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead><tr>{['Medication','Dose','Route','Scheduled','Administered','By','Status','Action'].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {items.length===0 && <tr><td colSpan={8} style={s.empty}>No medications in MAR.</td></tr>}
            {items.map(m => (
              <tr key={m.id} style={s.tr}>
                <td style={{ ...s.td, fontWeight:600 }}>{m.medicationName}</td>
                <td style={s.td}>{m.dose||'—'}</td><td style={s.td}>{m.route||'—'}</td>
                <td style={s.td}>{fmt(m.scheduledTime)}</td>
                <td style={s.td}>{m.administeredTime?fmt(m.administeredTime):'—'}</td>
                <td style={s.td}>{m.administeredBy||'—'}</td>
                <td style={s.td}><Badge label={m.status} color={marCol[m.status]||'gray'} /></td>
                <td style={s.td}>{m.status==='DUE' && <Can any={WARD_WRITE}><button style={s.btnView} onClick={() => markAdmin(m.id)}>Mark Admin</button></Can>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Nursing Procedures ───────────────────────────────────────────────────────
function SecProcedures({ admId, items, push, showFlash }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ procedureDateTime:localNow(), procedureStatus:'COMPLETED' });
  const set = (k,v) => setForm(f => ({ ...f, [k]:v }));

  const PROCEDURES = ['Dressing Change','IV Cannula Care','Catheter Care','NG Tube Care','Suctioning','Nebulization','Wound Care','Blood Sugar Monitoring','Specimen Collection','Oral Care','Turning / Repositioning','Pressure Sore Prevention','Blood Transfusion','Other'];

  const handleSave = async () => {
    setSaving(true);
    try { const r = await api.post(`/nursing/${admId}/procedures`, { ...form, procedureName: form.procedureName==='Other' ? form.customProcedure : form.procedureName }); push(r.data); setForm({ procedureDateTime:localNow(), procedureStatus:'COMPLETED' }); setShow(false); showFlash('Procedure recorded.'); }
    catch { showFlash('Failed.', 'error'); } finally { setSaving(false); }
  };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Nursing Procedures / Bedside Care</h3>
        <Can any={NURSING_WRITE}><button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show?'Cancel':'+ Record Procedure'}</button></Can>
      </div>
      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={s.grid3}>
            <div><label style={s.label}>Procedure</label>
              <select style={s.input} value={form.procedureName||''} onChange={e => set('procedureName', e.target.value)}>
                <option value="">Select…</option>{PROCEDURES.map(o => <option key={o}>{o}</option>)}
              </select>
            </div>
            {form.procedureName==='Other' && <div><label style={s.label}>Specify Procedure</label><input style={s.input} value={form.customProcedure||''} onChange={e => set('customProcedure', e.target.value)} /></div>}
            <div><label style={s.label}>Date / Time</label><input type="datetime-local" style={s.input} value={form.procedureDateTime} onChange={e => set('procedureDateTime', e.target.value)} /></div>
            <div><label style={s.label}>Performed By</label><input style={s.input} value={form.performedBy||''} onChange={e => set('performedBy', e.target.value)} /></div>
            <div><label style={s.label}>Status</label>
              <select style={s.input} value={form.procedureStatus} onChange={e => set('procedureStatus', e.target.value)}>
                {['COMPLETED','IN_PROGRESS','CANCELLED'].map(o => <option key={o}>{o}</option>)}
              </select>
            </div>
          </div>
          <div style={s.grid2}>
            <div><label style={s.label}>Observations</label><textarea style={s.textarea} rows={2} value={form.observations||''} onChange={e => set('observations', e.target.value)} /></div>
            <div><label style={s.label}>Complications</label><textarea style={s.textarea} rows={2} value={form.complications||''} onChange={e => set('complications', e.target.value)} /></div>
          </div>
          <div><label style={s.label}>Remarks</label><textarea style={s.textarea} rows={2} value={form.remarks||''} onChange={e => set('remarks', e.target.value)} /></div>
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10, marginTop:14 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving?'Saving…':'Save Procedure'}</button>
          </div>
        </div>
      )}
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead><tr>{['Date/Time','Procedure','Performed By','Status','Observations','Complications'].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {items.length===0 && <tr><td colSpan={6} style={s.empty}>No procedures recorded.</td></tr>}
            {items.map(p => (
              <tr key={p.id} style={s.tr}>
                <td style={s.td}>{fmt(p.procedureDateTime)}</td>
                <td style={{ ...s.td, fontWeight:600 }}>{p.procedureName}</td>
                <td style={s.td}>{p.performedBy||'—'}</td>
                <td style={s.td}><Badge label={p.procedureStatus} color={p.procedureStatus==='COMPLETED'?'green':'orange'} /></td>
                <td style={s.td}>{p.observations||'—'}</td>
                <td style={{ ...s.td, color:p.complications?'#dc2626':undefined }}>{p.complications||'—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Observation Notes ────────────────────────────────────────────────────────
function SecObsNotes({ admId, items, push, showFlash }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ shift:'MORNING', doctorInformed:false });
  const set = (k,v) => setForm(f => ({ ...f, [k]:v }));

  const handleSave = async () => {
    setSaving(true);
    try { const r = await api.post(`/nursing/${admId}/obs-notes`, form); push(r.data); setForm({ shift:'MORNING', doctorInformed:false }); setShow(false); showFlash('Note saved.'); }
    catch { showFlash('Failed.', 'error'); } finally { setSaving(false); }
  };

  const shiftColor = { MORNING:'blue', AFTERNOON:'orange', EVENING:'purple', NIGHT:'gray' };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Observation Notes</h3>
        <Can any={NURSING_WRITE}><button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show?'Cancel':'+ Add Note'}</button></Can>
      </div>
      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={s.grid3}>
            <div><label style={s.label}>Shift</label>
              <select style={s.input} value={form.shift} onChange={e => set('shift', e.target.value)}>
                {['MORNING','AFTERNOON','EVENING','NIGHT'].map(sh => <option key={sh}>{sh}</option>)}
              </select>
            </div>
            <div><label style={s.label}>Entered By</label><input style={s.input} value={form.enteredBy||''} onChange={e => set('enteredBy', e.target.value)} /></div>
            <div><label style={s.label}>Patient Condition</label><input style={s.input} value={form.patientCondition||''} onChange={e => set('patientCondition', e.target.value)} placeholder="Stable / Deteriorating…" /></div>
          </div>
          <div style={s.grid2}>
            <div><label style={s.label}>Observation</label><textarea style={s.textarea} rows={3} value={form.observation||''} onChange={e => set('observation', e.target.value)} /></div>
            <div><label style={s.label}>Intervention Done</label><textarea style={s.textarea} rows={3} value={form.interventionDone||''} onChange={e => set('interventionDone', e.target.value)} /></div>
          </div>
          <div style={{ marginBottom:14 }}><Chk id="di" label="Doctor Informed" checked={form.doctorInformed} onChange={v => set('doctorInformed',v)} /></div>
          {form.doctorInformed && (
            <div style={s.grid2}>
              <div><label style={s.label}>Doctor Name</label><input style={s.input} value={form.doctorName||''} onChange={e => set('doctorName', e.target.value)} /></div>
              <div><label style={s.label}>Informed Time</label><input type="datetime-local" style={s.input} defaultValue={localNow()} onChange={e => set('doctorInformedTime', e.target.value)} /></div>
            </div>
          )}
          <div><label style={s.label}>Plan / Follow-Up Notes</label><textarea style={s.textarea} rows={2} value={form.planFollowUp||''} onChange={e => set('planFollowUp', e.target.value)} /></div>
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10, marginTop:14 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving?'Saving…':'Save Note'}</button>
          </div>
        </div>
      )}
      <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
        {items.length===0 && !show && <div style={{ color:'#94a3b8', textAlign:'center', padding:40, fontSize:13 }}>No observation notes recorded.</div>}
        {items.map(n => (
          <div key={n.id} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
            <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
              <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                <Badge label={n.shift||'SHIFT'} color={shiftColor[n.shift]||'gray'} />
                <span style={{ fontWeight:600, color:'#0f172a', fontSize:13 }}>{n.enteredBy}</span>
                {n.patientCondition && <Badge label={n.patientCondition} color="blue" />}
                {n.doctorInformed && <Badge label="Doctor Informed" color="orange" />}
              </div>
              <span style={{ fontSize:12, color:'#94a3b8' }}>{fmt(n.noteDateTime)}</span>
            </div>
            {n.observation && <div style={{ fontSize:13, color:'#374151', marginBottom:6 }}>{n.observation}</div>}
            {n.interventionDone && <div style={{ fontSize:12, color:'#64748b' }}><b>Intervention:</b> {n.interventionDone}</div>}
            {n.planFollowUp && <div style={{ fontSize:12, color:'#64748b' }}><b>Plan:</b> {n.planFollowUp}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Escalation ───────────────────────────────────────────────────────────────
function SecEscalation({ admId, items, push, showFlash }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({});
  const set = (k,v) => setForm(f => ({ ...f, [k]:v }));

  const TRIGGERS = ['Low BP','Low SpO2','Altered Sensorium','Critical Pain','Low Urine Output','Fever Spike','Allergic Reaction','Medication Reaction','Abnormal Lab Critical Alert','Cardiac Event','Respiratory Distress','Other'];

  const handleSave = async () => {
    setSaving(true);
    try { const r = await api.post(`/nursing/${admId}/escalations`, form); push(r.data); setForm({}); setShow(false); showFlash('Escalation recorded.'); }
    catch { showFlash('Failed.', 'error'); } finally { setSaving(false); }
  };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Escalation / Critical Finding</h3>
        <Can any={NURSING_WRITE}><button style={{ ...s.btnPrimary, background:'#dc2626' }} onClick={() => setShow(x => !x)}>{show?'Cancel':'+ Report Critical Finding'}</button></Can>
      </div>
      {show && (
        <div style={{ ...s.formCard, border:'1px solid #fecaca', marginBottom:20 }}>
          <div style={{ background:'#fef2f2', border:'1px solid #fecaca', borderRadius:8, padding:'8px 12px', color:'#dc2626', fontSize:13, fontWeight:600, marginBottom:14 }}>
            Critical Alert — This will be logged as an escalation event.
          </div>
          <div style={s.grid2}>
            <div><label style={s.label}>Trigger Type</label>
              <select style={s.input} value={form.triggerType||''} onChange={e => set('triggerType', e.target.value)}>
                <option value="">Select…</option>{TRIGGERS.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div><label style={s.label}>Doctor Notified</label><input style={s.input} value={form.doctorNotified||''} onChange={e => set('doctorNotified', e.target.value)} placeholder="Doctor name" /></div>
          </div>
          <div style={{ marginBottom:14 }}><label style={s.label}>Critical Finding / Observation</label><textarea style={s.textarea} rows={3} value={form.criticalFinding||''} onChange={e => set('criticalFinding', e.target.value)} /></div>
          <div style={s.grid2}>
            <div><label style={s.label}>Action Taken</label><textarea style={s.textarea} rows={2} value={form.actionTaken||''} onChange={e => set('actionTaken', e.target.value)} /></div>
            <div><label style={s.label}>Remarks</label><textarea style={s.textarea} rows={2} value={form.remarks||''} onChange={e => set('remarks', e.target.value)} /></div>
          </div>
          <div><label style={s.label}>Acknowledged By</label><input style={{ ...s.input, maxWidth:300 }} value={form.acknowledgedBy||''} onChange={e => set('acknowledgedBy', e.target.value)} /></div>
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10, marginTop:14 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={{ ...s.btnPrimary, background:'#dc2626' }} onClick={handleSave} disabled={saving}>{saving?'Saving…':'Record Escalation'}</button>
          </div>
        </div>
      )}
      {items.length===0 && !show && <div style={{ color:'#94a3b8', textAlign:'center', padding:40, fontSize:13 }}>No escalations recorded.</div>}
      {items.map(e => (
        <div key={e.id} style={{ background:'#fff', border:'1px solid #fecaca', borderRadius:10, padding:16, marginBottom:10 }}>
          <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
            <div style={{ display:'flex', gap:8, alignItems:'center' }}>
              <Badge label={e.triggerType||'ALERT'} color="red" />
              {e.doctorNotified && <span style={{ fontSize:12, color:'#374151' }}>Dr. {e.doctorNotified} notified</span>}
            </div>
            <span style={{ fontSize:12, color:'#94a3b8' }}>{fmt(e.escalationDateTime)}</span>
          </div>
          {e.criticalFinding && <div style={{ fontSize:13, color:'#374151', marginBottom:6, fontWeight:500 }}>{e.criticalFinding}</div>}
          {e.actionTaken && <div style={{ fontSize:12, color:'#64748b' }}><b>Action:</b> {e.actionTaken}</div>}
          {e.acknowledgedBy && <div style={{ fontSize:11, color:'#94a3b8', marginTop:4 }}>Acknowledged by {e.acknowledgedBy}</div>}
        </div>
      ))}
    </div>
  );
}

// ─── Shift Handover ───────────────────────────────────────────────────────────
function SecHandover({ admId, items, push, showFlash }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ shiftDate:localToday(), shiftTime:'MORNING' });
  const set = (k,v) => setForm(f => ({ ...f, [k]:v }));

  const handleSave = async () => {
    setSaving(true);
    try { const r = await api.post(`/nursing/${admId}/handover`, form); push(r.data); setForm({ shiftDate:localToday(), shiftTime:'MORNING' }); setShow(false); showFlash('Handover saved.'); }
    catch { showFlash('Failed.', 'error'); } finally { setSaving(false); }
  };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <h3 style={s.sectionHead}>Shift Handover</h3>
        <Can any={NURSING_WRITE}><button style={s.btnPrimary} onClick={() => setShow(x => !x)}>{show?'Cancel':'+ New Handover'}</button></Can>
      </div>
      {show && (
        <div style={{ ...s.formCard, marginBottom:20 }}>
          <div style={s.grid3}>
            <div><label style={s.label}>Outgoing Nurse</label><input style={s.input} value={form.outgoingNurse||''} onChange={e => set('outgoingNurse', e.target.value)} /></div>
            <div><label style={s.label}>Incoming Nurse</label><input style={s.input} value={form.incomingNurse||''} onChange={e => set('incomingNurse', e.target.value)} /></div>
            <div><label style={s.label}>Patient Condition</label><input style={s.input} value={form.patientCondition||''} onChange={e => set('patientCondition', e.target.value)} placeholder="Stable / Critical…" /></div>
            <div><label style={s.label}>Shift Date</label><input type="date" style={s.input} value={form.shiftDate} onChange={e => set('shiftDate', e.target.value)} /></div>
            <div><label style={s.label}>Shift</label>
              <select style={s.input} value={form.shiftTime} onChange={e => set('shiftTime', e.target.value)}>
                {['MORNING','AFTERNOON','EVENING','NIGHT'].map(sh => <option key={sh}>{sh}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:12 }}>
            {[['pendingTasks','Pending Tasks'],['pendingMedications','Pending Medications'],['pendingInvestigations','Pending Investigations'],['specialInstructions','Special Instructions']].map(([k,l]) => (
              <div key={k}><label style={s.label}>{l}</label><textarea style={s.textarea} rows={2} value={form[k]||''} onChange={e => set(k, e.target.value)} /></div>
            ))}
          </div>
          <div style={{ marginBottom:12 }}><label style={s.label}>Handover Notes</label><textarea style={s.textarea} rows={2} value={form.handoverNotes||''} onChange={e => set('handoverNotes', e.target.value)} /></div>
          <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnSave} onClick={handleSave} disabled={saving}>{saving?'Saving…':'Save Handover'}</button>
          </div>
        </div>
      )}
      {items.length===0 && !show && <div style={{ color:'#94a3b8', textAlign:'center', padding:40, fontSize:13 }}>No handovers recorded.</div>}
      {items.map(h => (
        <div key={h.id} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16, marginBottom:10 }}>
          <div style={{ display:'flex', justifyContent:'space-between', marginBottom:10 }}>
            <div>
              <Badge label={h.shiftTime||'SHIFT'} color="blue" />
              <span style={{ fontWeight:600, color:'#0f172a', marginLeft:10, display:'flex', alignItems:'center', gap:6 }}>{h.outgoingNurse} <ArrowRight size={12} /> {h.incomingNurse}</span>
              {h.patientCondition && <span style={{ marginLeft:8 }}><Badge label={h.patientCondition} color={h.patientCondition?.toLowerCase().includes('critical')?'red':'green'} /></span>}
            </div>
            <span style={{ fontSize:12, color:'#94a3b8' }}>{fmtDate(h.shiftDate)}</span>
          </div>
          {[['Pending Tasks',h.pendingTasks],['Pending Meds',h.pendingMedications],['Pending Investigations',h.pendingInvestigations],['Special Instructions',h.specialInstructions],['Notes',h.handoverNotes]].map(([l,v]) => v ? (
            <div key={l} style={{ marginBottom:6 }}>
              <span style={{ fontSize:11, color:'#94a3b8', fontWeight:600, textTransform:'uppercase' }}>{l}: </span>
              <span style={{ fontSize:12, color:'#374151' }}>{v}</span>
            </div>
          ) : null)}
        </div>
      ))}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════════════════
export default function Nursing() {
  const [view, setView]             = useState('list');
  const [selected, setSelected]     = useState(null);
  const [admissions, setAdmissions] = useState([]);
  const [wards, setWards]           = useState([]);
  const [loading, setLoading]       = useState(false);
  const [wardFilter, setWardFilter] = useState('');
  const [search, setSearch]         = useState('');
  const [fromDate, setFromDate]     = useState('');
  const [toDate, setToDate]         = useState('');
  const [flash, setFlash]           = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [admR, wardR] = await Promise.allSettled([
        api.get('/admissions?status=ADMITTED'),
        api.get('/wards/active'),
      ]);
      if (admR.status  === 'fulfilled') setAdmissions(admR.value.data  || []);
      if (wardR.status === 'fulfilled') setWards(wardR.value.data      || []);
    } catch {}
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f8fafc' }}>
      {flash && (
        <div style={{ background:flash.type==='error'?'#fef2f2':'#f0fdf4', borderBottom:`1px solid ${flash.type==='error'?'#fecaca':'#bbf7d0'}`, color:flash.type==='error'?'#dc2626':'#059669', padding:'9px 24px', fontSize:13, fontWeight:600, flexShrink:0 }}>
          {flash.msg}
        </div>
      )}
      <div style={{ flex:1, overflow:view==='chart'?'hidden':'auto' }}>
        {view === 'list' && (
          <NursingList admissions={admissions} loading={loading}
            onOpen={a => { setSelected(a); setView('chart'); }}
            wards={wards} search={search} setSearch={setSearch}
            fromDate={fromDate} setFromDate={setFromDate}
            toDate={toDate} setToDate={setToDate}
            wardFilter={wardFilter} setWardFilter={setWardFilter}
            onRefresh={load}
          />
        )}
        {view === 'chart' && selected && (
          <NursingChart admission={selected}
            onBack={() => { setSelected(null); setView('list'); load(); }}
            flash={flash} setFlash={setFlash}
          />
        )}
      </div>
    </div>
  );
}

// ─── Shared styles ────────────────────────────────────────────────────────────
const s = {
  page:         { display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' },
  title:        { color:'#0f172a', fontSize:18, fontWeight:700, margin:'0 0 2px' },
  sub:          { color:'#64748b', fontSize:12, margin:0 },
  back:         { background:'none', border:'none', color:'#1e3a5f', cursor:'pointer', fontSize:13, padding:0 },
  btnPrimary:   { background:'#1e3a5f', border:'none', color:'#fff', padding:'8px 18px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:700 },
  btnSave:      { background:'#0d9488', border:'none', color:'#fff', padding:'8px 18px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:700 },
  btnSecondary: { background:'#fff', color:'#374151', border:'1px solid #e2e8f0', padding:'8px 18px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:600 },
  btnRefresh:   { background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 16px', borderRadius:8, cursor:'pointer', fontSize:13 },
  btnView:      { background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius:8, padding:'6px 14px', fontSize:12, cursor:'pointer' },
  tableWrap:    { background:'#fff', borderRadius:12, overflow:'auto', border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  table:        { width:'100%', borderCollapse:'collapse' },
  th:           { padding:'11px 14px', textAlign:'left', background:'#f8fafc', color:'#374151', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:'0.05em', borderBottom:'1px solid #e2e8f0', whiteSpace:'nowrap' },
  tr:           { borderBottom:'1px solid #f1f5f9' },
  td:           { padding:'11px 14px', color:'#1e293b', fontSize:13, verticalAlign:'middle' },
  empty:        { textAlign:'center', color:'#94a3b8', padding:40, fontSize:13 },
  input:        { width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'7px 10px', color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' },
  label:        { display:'block', color:'#374151', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:0.4, marginBottom:4 },
  textarea:     { width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'7px 10px', color:'#0f172a', fontSize:13, outline:'none', resize:'vertical', boxSizing:'border-box', fontFamily:'inherit', lineHeight:1.6, minHeight:56 },
  avatar:       { width:48, height:48, borderRadius:24, background:'#dbeafe', color:'#1e3a5f', display:'flex', alignItems:'center', justifyContent:'center', fontSize:18, fontWeight:700, flexShrink:0 },
  patientName:  { color:'#0f172a', fontSize:18, fontWeight:700, marginBottom:6 },
  sectionHead:  { color:'#0f172a', fontSize:16, fontWeight:700, margin:'0 0 16px' },
  cardTitle:    { color:'#374151', fontSize:13, fontWeight:700, marginBottom:12, paddingBottom:6, borderBottom:'1px solid #f1f5f9', marginTop:8 },
  formCard:     { background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', padding:16, marginBottom:14 },
  grid2:        { display:'grid', gridTemplateColumns:'1fr 1fr',       gap:12, marginBottom:12 },
  grid3:        { display:'grid', gridTemplateColumns:'1fr 1fr 1fr',   gap:12, marginBottom:12 },
  grid4:        { display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:12 },
};
