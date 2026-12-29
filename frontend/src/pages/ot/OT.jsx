import { useState, useEffect, useCallback } from 'react';
import api from '../../utils/api';
import { isoDate } from '../../components/module/format';
import { useAuth } from '../../context/AuthContext';
import { OT_WRITE } from '../../utils/permissions';
import {
  LayoutDashboard, ClipboardList, Calendar, BookOpen, Stethoscope,
  Wind, FileCheck, Package, ArrowRight, ShieldCheck, Zap, Scissors,
  Box, Heart, Activity, ArrowLeft, FileText, ChevronDown,
  ChevronUp, Trash2, Receipt
} from 'lucide-react';

/* ─── Shared styles ─────────────────────────────────────────── */
const S = {
  input:    { width:'100%', padding:'7px 10px', border:'1px solid #e2e8f0', borderRadius:6, fontSize:13, color:'#0f172a', background:'#fff', boxSizing:'border-box', outline:'none' },
  textarea: { width:'100%', padding:'7px 10px', border:'1px solid #e2e8f0', borderRadius:6, fontSize:13, color:'#0f172a', background:'#fff', boxSizing:'border-box', outline:'none', minHeight:56, resize:'vertical', fontFamily:'inherit' },
  select:   { width:'100%', padding:'7px 32px 7px 10px', border:'1px solid #e2e8f0', borderRadius:6, fontSize:13, color:'#0f172a', background:`#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 10 10'%3E%3Cpath fill='%2364748b' d='M5 7L0 2h10z'/%3E%3C/svg%3E") no-repeat right 10px center`, boxSizing:'border-box', outline:'none', appearance:'none', cursor:'pointer' },
  label:    { display:'block', fontSize:11, fontWeight:600, color:'#64748b', marginBottom:4, textTransform:'uppercase', letterSpacing:'0.05em' },
  formCard: { background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16, marginBottom:12 },
  grid2:    { display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:12 },
  grid3:    { display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:12, marginBottom:12 },
  grid4:    { display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap:12, marginBottom:12 },
  saveBtn:  { background:'#1e3a5f', color:'#fff', border:'none', borderRadius:7, padding:'8px 20px', fontSize:13, fontWeight:600, cursor:'pointer' },
  card:     { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'10px 14px', marginBottom:8, fontSize:13, color:'#334155' },
};

function Fld({ label, children }) {
  return <div><label style={S.label}>{label}</label>{children}</div>;
}

function localNow() {
  const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0,16);
}

/* ─── Shared doctor dropdowns hook ─────────────────────────── */
function useDoctorDropdowns() {
  const [allDoctors, setAllDoctors] = useState([]);
  useEffect(() => {
    api.get('/doctors/active').then(r => setAllDoctors(Array.isArray(r.data)?r.data:[])).catch(()=>{});
  }, []);
  const surgeons  = allDoctors.filter(d => /surg/i.test(d.specialization || ''));
  const anestDrs  = allDoctors.filter(d => /anest|anaest/i.test(d.specialization || ''));
  const drLabel = d => `Dr. ${d.firstName} ${d.lastName}`.trim() + (d.specialization ? ` — ${d.specialization}` : '');
  const drValue = d => `Dr. ${d.firstName} ${d.lastName}`.trim();
  return { surgeons, anestDrs, allDoctors, drLabel, drValue };
}

function DoctorSelect({ style, value, onChange, list, placeholder }) {
  return (
    <select style={style} value={value} onChange={onChange}>
      <option value="">{placeholder}</option>
      {list.map(d => (
        <option key={d.id} value={`Dr. ${d.firstName} ${d.lastName}`.trim()}>
          {`Dr. ${d.firstName} ${d.lastName}`.trim()}{d.specialization ? ` — ${d.specialization}` : ''}
        </option>
      ))}
    </select>
  );
}

function fmtDt(s) {
  if (!s) return '—';
  return new Date(s).toLocaleString('en-IN', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' });
}

function fmtD(s) {
  if (!s) return '—';
  return new Date(s).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
}

/* ─── SECTIONS config ───────────────────────────────────────── */
const SECTIONS = [
  { key:'overview',        label:'OT Overview',         group:'Workflow',         icon:<LayoutDashboard size={14}/> },
  { key:'request',         label:'Surgery Request',      group:'Workflow',         icon:<ClipboardList size={14}/> },
  { key:'schedule',        label:'OT Scheduling',        group:'Pre-Operative',    icon:<Calendar size={14}/> },
  { key:'booking',         label:'OT Booking',           group:'Pre-Operative',    icon:<BookOpen size={14}/> },
  { key:'preop',           label:'Pre-Op Assessment',    group:'Pre-Operative',    icon:<Stethoscope size={14}/> },
  { key:'preanesthesia',   label:'Pre-Anesthesia',       group:'Pre-Operative',    icon:<Wind size={14}/> },
  { key:'consent',         label:'Consent',              group:'Pre-Operative',    icon:<FileCheck size={14}/> },
  { key:'preparation',     label:'Patient Preparation',  group:'Pre-Operative',    icon:<Package size={14}/> },
  { key:'shift',           label:'Patient Shift',        group:'Pre-Operative',    icon:<ArrowRight size={14}/> },
  { key:'checklist',       label:'Safety Checklist',     group:'Intra-Operative',  icon:<ShieldCheck size={14}/> },
  { key:'anesthesia',      label:'Anesthesia',           group:'Intra-Operative',  icon:<Zap size={14}/> },
  { key:'procedure',       label:'Surgical Procedure',   group:'Intra-Operative',  icon:<Scissors size={14}/> },
  { key:'implants',        label:'Implants & Consumables',group:'Intra-Operative', icon:<Box size={14}/> },
  { key:'recovery',        label:'Recovery (PACU)',       group:'Post-Operative',  icon:<Heart size={14}/> },
  { key:'postanesthesia',  label:'Post-Anesthesia',       group:'Post-Operative',  icon:<Activity size={14}/> },
  { key:'return',          label:'Return Transfer',       group:'Post-Operative',  icon:<ArrowLeft size={14}/> },
  { key:'opnote',          label:'Operative Notes',       group:'Post-Operative',  icon:<FileText size={14}/> },
  { key:'billing',         label:'OT Billing',            group:'Post-Operative',  icon:<Receipt size={14}/> },
];

const GROUPS = ['Workflow','Pre-Operative','Intra-Operative','Post-Operative'];

/* ═══════════════════════════════════════════════════════════
   OT LIST VIEW
═══════════════════════════════════════════════════════════ */
function OtList({ onOpen }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/ot/requests').then(r => setRows(Array.isArray(r.data) ? r.data : [])).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const statusColor = s => ({ PENDING:'#f59e0b', SCHEDULED:'#3b82f6', IN_PROGRESS:'#8b5cf6', COMPLETED:'#22c55e', CANCELLED:'#ef4444' }[s]||'#94a3b8');

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%' }}>
      <div style={{ padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', display:'flex', alignItems:'center', gap:16 }}>
        <div style={{ flex:1 }}>
          <h2 style={{ color:'#0f172a', fontSize:18, fontWeight:700, margin:'0 0 2px' }}>Operation Theatre</h2>
          <p style={{ color:'#64748b', fontSize:12, margin:0 }}>OT scheduling, workflow, and operative records</p>
        </div>
      </div>
      <div style={{ flex:1, overflowY:'auto', padding:20 }}>
        {loading ? <p style={{ color:'#64748b', fontSize:13 }}>Loading…</p> : rows.length === 0 ? (
          <div style={{ textAlign:'center', padding:'60px 20px', color:'#94a3b8', fontSize:13 }}>No surgery requests found.</div>
        ) : (
          <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, overflow:'hidden' }}>
            <table style={{ width:'100%', borderCollapse:'collapse', fontSize:13 }}>
              <thead>
                <tr style={{ background:'#f8fafc', borderBottom:'2px solid #e2e8f0' }}>
                  {['Req #','Patient','Procedure','Surgeon','Priority','Status','Date',''].map(h => (
                    <th key={h} style={{ padding:'10px 14px', textAlign:'left', color:'#64748b', fontWeight:600, fontSize:11, textTransform:'uppercase', letterSpacing:'0.05em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r,i) => (
                  <tr key={r.id} style={{ borderBottom:'1px solid #f1f5f9', background: i%2===0?'#fff':'#fafbfc' }}>
                    <td style={{ padding:'10px 14px', fontWeight:600, color:'#1e3a5f' }}>{r.requestNumber||'—'}</td>
                    <td style={{ padding:'10px 14px' }}>{r.admission?.patient ? `${r.admission.patient.firstName||''} ${r.admission.patient.lastName||''}`.trim()||'—' : '—'}<br/><span style={{ fontSize:11, color:'#94a3b8' }}>{r.admission?.admissionNumber}</span></td>
                    <td style={{ padding:'10px 14px' }}>{r.proposedProcedure||'—'}</td>
                    <td style={{ padding:'10px 14px' }}>{r.requestingDoctor||'—'}</td>
                    <td style={{ padding:'10px 14px' }}>
                      <span style={{ fontSize:11, fontWeight:700, color: r.priority==='EMERGENCY'?'#ef4444':r.priority==='URGENT'?'#f59e0b':'#22c55e', background: r.priority==='EMERGENCY'?'#fef2f2':r.priority==='URGENT'?'#fffbeb':'#f0fdf4', padding:'2px 8px', borderRadius:9999 }}>{r.priority||'—'}</span>
                    </td>
                    <td style={{ padding:'10px 14px' }}>
                      <span style={{ fontSize:11, fontWeight:700, color:statusColor(r.status), background:statusColor(r.status)+'1a', padding:'2px 8px', borderRadius:9999 }}>{r.status||'—'}</span>
                    </td>
                    <td style={{ padding:'10px 14px', color:'#64748b' }}>{fmtD(r.requestDate||r.createdDate)}</td>
                    <td style={{ padding:'10px 14px' }}>
                      <button onClick={() => onOpen(r.admission)} style={{ background:'#1e3a5f', color:'#fff', border:'none', borderRadius:6, padding:'5px 12px', fontSize:12, fontWeight:600, cursor:'pointer' }}>Open OT Chart</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   OT CHART (patient-level)
═══════════════════════════════════════════════════════════ */
function OtChart({ admission, onBack }) {
  const [section, setSection] = useState('overview');
  const admId = admission?.id;

  const pt = admission?.patient;
  const patientName = pt ? `${pt.firstName||''} ${pt.lastName||''}`.trim() || '—' : '—';
  const admNo = admission?.admissionNumber || '—';

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%' }}>
      {/* Header */}
      <div style={{ padding:'10px 20px', background:'#1e3a5f', display:'flex', alignItems:'center', gap:16, flexShrink:0 }}>
        <button onClick={onBack} style={{ background:'rgba(255,255,255,0.15)', border:'none', borderRadius:6, padding:'5px 10px', color:'#fff', fontSize:12, cursor:'pointer', display:'flex', alignItems:'center', gap:4 }}>
          <ArrowLeft size={14}/> Back
        </button>
        <div style={{ flex:1 }}>
          <div style={{ color:'#fff', fontSize:15, fontWeight:700 }}>{patientName}</div>
          <div style={{ color:'rgba(255,255,255,0.6)', fontSize:11 }}>Admission: {admNo}</div>
        </div>
        <div style={{ color:'rgba(255,255,255,0.8)', fontSize:12 }}>OT Chart</div>
      </div>

      <div style={{ flex:1, display:'flex', overflow:'hidden' }}>
        {/* Sidebar */}
        <div style={{ width:210, background:'#fff', borderRight:'1px solid #e2e8f0', overflowY:'auto', padding:'12px 0', flexShrink:0 }}>
          {GROUPS.map((group, gi) => (
            <div key={group} style={{ marginBottom:8 }}>
              {gi > 0 && <div style={{ height:1, background:'#f1f5f9', margin:'0 16px 8px' }}/>}
              <div style={{ color:'#94a3b8', fontSize:10, fontWeight:700, padding:'0 16px 4px', textTransform:'uppercase', letterSpacing:'0.08em' }}>{group}</div>
              {SECTIONS.filter(sc => sc.group === group).map(sc => (
                <button key={sc.key} onClick={() => setSection(sc.key)}
                  style={{ width:'100%', textAlign:'left', background: section===sc.key ? '#eff6ff' : 'transparent', border:'none', borderLeft: section===sc.key ? '3px solid #1e3a5f' : '3px solid transparent', padding:'7px 14px 7px 12px', cursor:'pointer', display:'flex', alignItems:'center', gap:8 }}>
                  <span style={{ display:'flex', alignItems:'center', color: section===sc.key ? '#1e3a5f' : '#94a3b8' }}>{sc.icon}</span>
                  <span style={{ color: section===sc.key ? '#1e3a5f' : '#64748b', fontSize:12, fontWeight: section===sc.key ? 600 : 400 }}>{sc.label}</span>
                </button>
              ))}
            </div>
          ))}
        </div>

        {/* Content */}
        <div style={{ flex:1, overflowY:'auto', padding:20, background:'#f1f5f9' }}>
          {section === 'overview'       && <SecOverview admId={admId} setSection={setSection}/>}
          {section === 'request'        && <SecRequest admId={admId}/>}
          {section === 'schedule'       && <SecSchedule admId={admId}/>}
          {section === 'booking'        && <SecBooking admId={admId}/>}
          {section === 'preop'          && <SecPreOp admId={admId} admission={admission}/>}
          {section === 'preanesthesia'  && <SecPreAnesthesia admId={admId}/>}
          {section === 'consent'        && <SecConsent admId={admId} admission={admission}/>}
          {section === 'preparation'    && <SecPreparation admId={admId}/>}
          {section === 'shift'          && <SecShift admId={admId} admission={admission}/>}
          {section === 'checklist'      && <SecChecklist admId={admId}/>}
          {section === 'anesthesia'     && <SecAnesthesia admId={admId}/>}
          {section === 'procedure'      && <SecProcedure admId={admId}/>}
          {section === 'implants'       && <SecImplants admId={admId}/>}
          {section === 'recovery'       && <SecRecovery admId={admId}/>}
          {section === 'postanesthesia' && <SecPostAnesthesia admId={admId}/>}
          {section === 'return'         && <SecReturn admId={admId}/>}
          {section === 'opnote'         && <SecOpNote admId={admId}/>}
          {section === 'billing'        && <SecBilling admId={admId}/>}
        </div>
      </div>
    </div>
  );
}

/* ─── Section heading ─────────────────────────────────────── */
function SecTitle({ icon, title }) {
  return (
    <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:14 }}>
      <span style={{ display:'flex', alignItems:'center', color:'#1e3a5f' }}>{icon}</span>
      <h3 style={{ margin:0, fontSize:15, fontWeight:700, color:'#0f172a' }}>{title}</h3>
    </div>
  );
}

/* ─── Collapsible form wrapper ────────────────────────────── */
function CollapseForm({ title, children, onSave, saving, defaultOpen = true, editId, onCancelEdit }) {
  const { hasPermission } = useAuth();
  const [open, setOpen] = useState(defaultOpen);
  if (!hasPermission(...OT_WRITE)) return <div style={{ color:'#94a3b8', fontSize:12.5 }}>View only: your account cannot add or change theatre records.</div>;
  return (
    <div style={S.formCard}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom: open?12:0, cursor:'pointer' }} onClick={() => setOpen(o=>!o)}>
        <div style={{ fontSize:13, fontWeight:700, color:'#1e3a5f' }}>{title}</div>
        <span style={{ color:'#94a3b8' }}>{open ? <ChevronUp size={15}/> : <ChevronDown size={15}/>}</span>
      </div>
      {open && (
        <>
          {children}
          <div style={{ marginTop:12, display:'flex', gap:8, alignItems:'center' }}>
            <button style={{ ...S.saveBtn, opacity: saving?0.7:1 }} onClick={onSave} disabled={saving}>{saving ? (editId?'Updating…':'Saving…') : (editId?'Update':'Save')}</button>
            {editId && <button type="button" onClick={onCancelEdit} style={{ background:'none', border:'none', color:'#64748b', fontSize:13, cursor:'pointer' }}>Cancel Edit</button>}
          </div>
        </>
      )}
    </div>
  );
}

/* ─── Edit, cancel and delete buttons of a record ─────────── */
function RowButton({ remove, ...button }) {
  const { hasPermission } = useAuth();
  return hasPermission('OT_EDIT') || (remove && hasPermission('OT_DELETE')) ? <button {...button}/> : null;
}

/* ─── Record card ─────────────────────────────────────────── */
function RecCard({ children, extra }) {
  return (
    <div style={S.card}>
      {children}
      {extra && <div style={{ marginTop:6, display:'flex', gap:8, flexWrap:'wrap' }}>{extra}</div>}
    </div>
  );
}

function Badge({ label, color='#64748b', bg='#f1f5f9' }) {
  return <span style={{ background:bg, color, fontSize:11, fontWeight:700, padding:'2px 8px', borderRadius:9999 }}>{label}</span>;
}

/* ─── AI Button ────────────────────────────────────────────── */
(function injectSpinKeyframe() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('ot-spin-kf')) return;
  const s = document.createElement('style');
  s.id = 'ot-spin-kf';
  s.textContent = '@keyframes spin { to { transform: rotate(360deg); } }';
  document.head.appendChild(s);
})();

function AiBtn({ label, onClick, loading }) {
  return (
    <button onClick={onClick} disabled={loading}
      style={{ background: loading?'#7c3aed22':'#f5f3ff', border:'1px solid #c4b5fd', color:'#7c3aed', borderRadius:6, padding:'5px 12px', fontSize:12, fontWeight:600, cursor: loading?'not-allowed':'pointer', display:'flex', alignItems:'center', gap:6, opacity: loading?0.7:1 }}>
      {loading ? <span style={{ display:'inline-block', width:10, height:10, border:'2px solid #7c3aed', borderTopColor:'transparent', borderRadius:'50%', animation:'spin 0.8s linear infinite' }}/> : '✦'}
      {loading ? 'Thinking…' : label}
    </button>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: OVERVIEW
═══════════════════════════════════════════════════════════ */
function SecOverview({ admId, setSection }) {
  const steps = [
    { key:'request', label:'Surgery Request', group:'Workflow' },
    { key:'schedule', label:'OT Scheduling', group:'Pre-Op' },
    { key:'booking', label:'OT Booking', group:'Pre-Op' },
    { key:'preop', label:'Pre-Op Assessment', group:'Pre-Op' },
    { key:'preanesthesia', label:'Pre-Anesthesia', group:'Pre-Op' },
    { key:'consent', label:'Consent', group:'Pre-Op' },
    { key:'preparation', label:'Preparation', group:'Pre-Op' },
    { key:'shift', label:'Patient Shift', group:'Pre-Op' },
    { key:'checklist', label:'Safety Checklist', group:'Intra-Op' },
    { key:'anesthesia', label:'Anesthesia', group:'Intra-Op' },
    { key:'procedure', label:'Procedure', group:'Intra-Op' },
    { key:'implants', label:'Implants/Consumables', group:'Intra-Op' },
    { key:'recovery', label:'Recovery', group:'Post-Op' },
    { key:'postanesthesia', label:'Post-Anesthesia', group:'Post-Op' },
    { key:'return', label:'Return Transfer', group:'Post-Op' },
    { key:'opnote', label:'Operative Notes', group:'Post-Op' },
    { key:'billing', label:'OT Billing', group:'Post-Op' },
  ];
  const [statuses, setStatuses] = useState({});

  useEffect(() => {
    const endpoints = { request:'request', schedule:'schedule', booking:'booking', preop:'pre-op-assessment', preanesthesia:'pre-anesthesia', consent:'consent', preparation:'preparation', shift:'patient-shift', checklist:'safety-checklist', anesthesia:'anesthesia', procedure:'procedure', implants:'implant-consumable', recovery:'recovery', postanesthesia:'post-anesthesia', return:'return-transfer', opnote:'operative-note', billing:'billing' };
    const map = {};
    Promise.allSettled(steps.map(s => api.get(`/ot/${admId}/${endpoints[s.key]}`).then(r => { const d = Array.isArray(r.data) ? r.data : [r.data]; map[s.key] = d.filter(Boolean).length > 0; })))
      .then(() => setStatuses({...map}));
  }, [admId]);

  const groupColors = { 'Workflow':'#1e3a5f', 'Pre-Op':'#7c3aed', 'Intra-Op':'#dc2626', 'Post-Op':'#059669' };

  return (
    <div>
      <SecTitle icon={<LayoutDashboard size={16}/>} title="OT Overview"/>
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap:10, marginBottom:16 }}>
        {['Workflow','Pre-Op','Intra-Op','Post-Op'].map(g => {
          const gSteps = steps.filter(s => s.group === g);
          const done = gSteps.filter(s => statuses[s.key]).length;
          return (
            <div key={g} style={{ background:'#fff', border:`1px solid ${groupColors[g]}33`, borderRadius:10, padding:'12px 14px', textAlign:'center' }}>
              <div style={{ fontSize:22, fontWeight:800, color:groupColors[g] }}>{done}/{gSteps.length}</div>
              <div style={{ fontSize:12, color:'#64748b', fontWeight:600 }}>{g}</div>
            </div>
          );
        })}
      </div>
      <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, overflow:'hidden' }}>
        <table style={{ width:'100%', borderCollapse:'collapse', fontSize:13 }}>
          <thead><tr style={{ background:'#f8fafc', borderBottom:'2px solid #e2e8f0' }}>
            <th style={{ padding:'10px 14px', textAlign:'left', color:'#64748b', fontWeight:600, fontSize:11, textTransform:'uppercase' }}>Step</th>
            <th style={{ padding:'10px 14px', textAlign:'left', color:'#64748b', fontWeight:600, fontSize:11, textTransform:'uppercase' }}>Phase</th>
            <th style={{ padding:'10px 14px', textAlign:'left', color:'#64748b', fontWeight:600, fontSize:11, textTransform:'uppercase' }}>Status</th>
            <th style={{ padding:'10px 14px' }}></th>
          </tr></thead>
          <tbody>
            {steps.map((s,i) => (
              <tr key={s.key} style={{ borderBottom:'1px solid #f1f5f9', background: i%2===0?'#fff':'#fafbfc' }}>
                <td style={{ padding:'9px 14px', fontWeight:500 }}>{s.label}</td>
                <td style={{ padding:'9px 14px' }}><Badge label={s.group} color={groupColors[s.group]} bg={groupColors[s.group]+'1a'}/></td>
                <td style={{ padding:'9px 14px' }}>{statuses[s.key] ? <Badge label="Recorded" color="#059669" bg="#f0fdf4"/> : <Badge label="Pending" color="#94a3b8" bg="#f1f5f9"/>}</td>
                <td style={{ padding:'9px 14px' }}><button onClick={() => setSection(s.key)} style={{ background:'transparent', border:'1px solid #e2e8f0', borderRadius:5, padding:'4px 10px', fontSize:12, cursor:'pointer', color:'#1e3a5f' }}>Go</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: SURGERY REQUEST
═══════════════════════════════════════════════════════════ */
function SecRequest({ admId }) {
  const empty = { requestDate:'', proposedProcedure:'', requestingDoctor:'', surgeonName:'', anesthesiologistName:'', priority:'ELECTIVE', surgeryType:'', specialRequirements:'', status:'PENDING', remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState(null);
  const { surgeons, anestDrs } = useDoctorDropdowns();
  const F = (k,v) => setForm(f => ({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/request`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);
  const startEdit = (r) => { setForm({ requestDate:r.requestDate||'', proposedProcedure:r.proposedProcedure||'', requestingDoctor:r.requestingDoctor||'', surgeonName:r.surgeonName||'', anesthesiologistName:r.anesthesiologistName||'', priority:r.priority||'ELECTIVE', surgeryType:r.surgeryType||'', specialRequirements:r.specialRequirements||'', status:r.status||'PENDING', remarks:r.remarks||'' }); setEditId(r.id); };
  const cancelEdit = () => { setForm(empty); setEditId(null); };
  const cancelRecord = async (id) => { if (!window.confirm('Cancel this surgery request?')) return; await api.put(`/ot/request/${id}`, { status:'CANCELLED' }); load(); };
  const save = async () => {
    setSaving(true);
    try {
      if (editId) { await api.put(`/ot/request/${editId}`, form); } else { await api.post(`/ot/${admId}/request`, form); }
      load(); setForm(empty); setEditId(null);
    } finally { setSaving(false); }
  };

  return (
    <div>
      <SecTitle icon={<ClipboardList size={16}/>} title="Surgery Request"/>
      {records.map(r => (
        <RecCard key={r.id} extra={[<Badge key="p" label={r.priority} color={r.priority==='EMERGENCY'?'#dc2626':'#d97706'} bg={r.priority==='EMERGENCY'?'#fef2f2':'#fffbeb'}/>,<Badge key="s" label={r.status} color="#1e3a5f" bg="#eff6ff"/>]}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
            <div>
              <div style={{ fontWeight:700, marginBottom:4 }}>{r.requestNumber} — {r.proposedProcedure}</div>
              <div>Surgeon: {r.surgeonName||'—'} | Anest: {r.anesthesiologistName||'—'} | Date: {fmtD(r.requestDate)}</div>
              {r.specialRequirements && <div style={{ color:'#64748b', marginTop:4 }}>Special: {r.specialRequirements}</div>}
            </div>
            <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
              <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
              <RowButton onClick={() => cancelRecord(r.id)} disabled={r.status==='CANCELLED'} style={{ background:'none', border:'1px solid #fed7aa', color:'#d97706', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer', opacity:r.status==='CANCELLED'?0.4:1 }}>Cancel</RowButton>
            </div>
          </div>
        </RecCard>
      ))}
      <CollapseForm key={editId??'new'} title={editId ? 'Edit Surgery Request' : 'New Surgery Request'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        <div style={S.grid3}>
          <Fld label="Request Date"><input type="date" style={S.input} value={form.requestDate} onChange={e=>F('requestDate',e.target.value)}/></Fld>
          <Fld label="Priority"><select style={S.select} value={form.priority} onChange={e=>F('priority',e.target.value)}><option>ELECTIVE</option><option>URGENT</option><option>EMERGENCY</option></select></Fld>
          <Fld label="Status"><select style={S.select} value={form.status} onChange={e=>F('status',e.target.value)}><option>PENDING</option><option>SCHEDULED</option><option>IN_PROGRESS</option><option>COMPLETED</option><option>CANCELLED</option></select></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Proposed Procedure"><input style={S.input} value={form.proposedProcedure} onChange={e=>F('proposedProcedure',e.target.value)}/></Fld>
          <Fld label="Surgery Type"><input style={S.input} placeholder="e.g. Laparotomy, Arthroscopy…" value={form.surgeryType} onChange={e=>F('surgeryType',e.target.value)}/></Fld>
        </div>
        <div style={S.grid3}>
          <Fld label="Requesting Doctor"><DoctorSelect style={S.select} value={form.requestingDoctor} onChange={e=>F('requestingDoctor',e.target.value)} list={surgeons} placeholder="— Select Surgeon —"/></Fld>
          <Fld label="Surgeon"><DoctorSelect style={S.select} value={form.surgeonName} onChange={e=>F('surgeonName',e.target.value)} list={surgeons} placeholder="— Select Surgeon —"/></Fld>
          <Fld label="Anesthesiologist"><DoctorSelect style={S.select} value={form.anesthesiologistName} onChange={e=>F('anesthesiologistName',e.target.value)} list={anestDrs} placeholder="— Select Anesthesiologist —"/></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Special Requirements"><textarea style={S.textarea} value={form.specialRequirements} onChange={e=>F('specialRequirements',e.target.value)}/></Fld>
          <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
        </div>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: OT SCHEDULING
═══════════════════════════════════════════════════════════ */
function SecSchedule({ admId }) {
  const empty = { scheduledDate:'', scheduledTime:'', otRoom:'', otType:'', estimatedDurationMinutes:'', surgeonName:'', anesthesiologistName:'', scrubNurse:'', circulatingNurse:'', status:'SCHEDULED', remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const { surgeons, anestDrs } = useDoctorDropdowns();
  const F = (k,v) => setForm(f=>({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/schedule`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!form.scheduledDate) { setRooms([]); return; }
    setRoomsLoading(true);
    api.get(`/ot/rooms/availability?date=${form.scheduledDate}&excludeAdmId=${admId}`)
      .then(r => setRooms(r.data))
      .catch(() => setRooms([]))
      .finally(() => setRoomsLoading(false));
  }, [form.scheduledDate, admId]);

  const selectedRoom = rooms.find(r => r.id === form.otRoom);

  const [deletingId, setDeletingId] = useState(null);
  const deleteSchedule = async (id) => {
    if (!window.confirm('Delete this schedule entry?')) return;
    setDeletingId(id);
    try { await api.delete(`/ot/schedule/${id}`); load(); }
    catch { alert('Failed to delete.'); }
    finally { setDeletingId(null); }
  };

  const startEdit = (r) => { setForm({ scheduledDate:r.scheduledDate||'', scheduledTime:r.scheduledTime||'', otRoom:r.otRoom||'', otType:r.otType||'', estimatedDurationMinutes:r.estimatedDurationMinutes||'', surgeonName:r.surgeonName||'', anesthesiologistName:r.anesthesiologistName||'', scrubNurse:r.scrubNurse||'', circulatingNurse:r.circulatingNurse||'', status:r.status||'SCHEDULED', remarks:r.remarks||'' }); setEditId(r.id); };
  const cancelEdit = () => { setForm(empty); setEditId(null); setRooms([]); };
  const cancelRecord = async (id) => { if (!window.confirm('Cancel this schedule?')) return; await api.put(`/ot/schedule/${id}`, { status:'CANCELLED' }); load(); };

  const save = async () => {
    setSaving(true);
    try {
      if (editId) { await api.put(`/ot/schedule/${editId}`, form); } else { await api.post(`/ot/${admId}/schedule`, form); }
      load(); setForm(empty); setEditId(null); setRooms([]);
    } finally { setSaving(false); }
  };

  return (
    <div>
      <SecTitle icon={<Calendar size={16}/>} title="OT Scheduling"/>
      {records.map(r => (
        <RecCard key={r.id}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
            <div>
              <div style={{ fontWeight:700, marginBottom:4 }}>OT {r.otRoom||'—'} — {fmtD(r.scheduledDate)} {r.scheduledTime||''}</div>
              <div>Surgeon: {r.surgeonName||'—'} | Anest: {r.anesthesiologistName||'—'} | Duration: {r.estimatedDurationMinutes||'—'} min</div>
              <div>Scrub: {r.scrubNurse||'—'} | Circulating: {r.circulatingNurse||'—'}</div>
            </div>
            <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
              <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
              <RowButton remove onClick={() => deleteSchedule(r.id)} disabled={deletingId===r.id} style={{ background:'none', border:'1px solid #fca5a5', color:'#dc2626', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>{deletingId===r.id?'Deleting…':'Delete'}</RowButton>
              <RowButton onClick={() => cancelRecord(r.id)} disabled={r.status==='CANCELLED'} style={{ background:'none', border:'1px solid #fed7aa', color:'#d97706', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer', opacity:r.status==='CANCELLED'?0.4:1 }}>Cancel</RowButton>
            </div>
          </div>
        </RecCard>
      ))}
      <CollapseForm key={editId??'new'} title={editId?'Edit Schedule':'Schedule Surgery'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        <div style={S.grid4}>
          <Fld label="Date">
            <input type="date" style={S.input} value={form.scheduledDate} onChange={e=>{ F('scheduledDate',e.target.value); F('otRoom',''); }}/>
          </Fld>
          <Fld label="Time">
            <input type="time" style={S.input} value={form.scheduledTime} onChange={e=>F('scheduledTime',e.target.value)}/>
          </Fld>
          <Fld label="OT Room">
            <select style={{ ...S.select, borderColor: selectedRoom ? (selectedRoom.available ? '#059669' : '#dc2626') : undefined }}
              value={form.otRoom} onChange={e=>F('otRoom',e.target.value)} disabled={!form.scheduledDate || roomsLoading}>
              <option value="">{roomsLoading ? 'Checking availability…' : form.scheduledDate ? '— Select OT Room —' : '— Pick a date first —'}</option>
              {rooms.map(r => (
                <option key={r.id} value={r.id} disabled={!r.available}>
                  {r.name}{r.available ? ' ✓' : ' ✗ Booked'}
                </option>
              ))}
            </select>
            {selectedRoom && (
              <div style={{ marginTop:4, fontSize:11, fontWeight:700,
                color: selectedRoom.available ? '#059669' : '#dc2626' }}>
                {selectedRoom.available ? '✓ Room is free on this date' : '✗ Already booked on this date'}
              </div>
            )}
          </Fld>
          <Fld label="OT Type">
            <select style={S.select} value={form.otType} onChange={e=>F('otType',e.target.value)}>
              <option value="">Select…</option>
              {['GENERAL','ORTHO','NEURO','CARDIAC','PEDIATRIC','ENT','OPHTHALMOLOGY','GYNAE','UROLOGY'].map(o=><option key={o}>{o}</option>)}
            </select>
          </Fld>
        </div>
        <div style={S.grid4}>
          <Fld label="Surgeon"><DoctorSelect style={S.select} value={form.surgeonName} onChange={e=>F('surgeonName',e.target.value)} list={surgeons} placeholder="— Select Surgeon —"/></Fld>
          <Fld label="Anesthesiologist"><DoctorSelect style={S.select} value={form.anesthesiologistName} onChange={e=>F('anesthesiologistName',e.target.value)} list={anestDrs} placeholder="— Select Anesthesiologist —"/></Fld>
          <Fld label="Scrub Nurse"><input style={S.input} value={form.scrubNurse} onChange={e=>F('scrubNurse',e.target.value)}/></Fld>
          <Fld label="Circulating Nurse"><input style={S.input} value={form.circulatingNurse} onChange={e=>F('circulatingNurse',e.target.value)}/></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Est. Duration (min)"><input type="number" style={S.input} value={form.estimatedDurationMinutes} onChange={e=>F('estimatedDurationMinutes',e.target.value)}/></Fld>
          <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
        </div>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: OT BOOKING
═══════════════════════════════════════════════════════════ */
function SecBooking({ admId }) {
  const empty = { bookingDateTime:'', otRoom:'', surgeonName:'', anesthesiologistName:'', confirmedBy:'', bookingStatus:'CONFIRMED', patientReadiness:'READY', preOpChecklistDone:false, consentObtained:false, bloodArranged:false, specialEquipmentReady:false, remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [schedule, setSchedule] = useState(null);
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState(null);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));

  const load = useCallback(() => api.get(`/ot/${admId}/booking`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    api.get(`/ot/${admId}/schedule`).then(r => {
      const list = Array.isArray(r.data) ? r.data : [r.data].filter(Boolean);
      if (list.length > 0) {
        const s = list[0];
        setSchedule(s);
        const dt = s.scheduledDate && s.scheduledTime ? `${s.scheduledDate}T${s.scheduledTime}` : s.scheduledDate ? `${s.scheduledDate}T00:00` : '';
        setForm(f => ({ ...f, bookingDateTime: dt, otRoom: s.otRoom || '', surgeonName: s.surgeonName || '', anesthesiologistName: s.anesthesiologistName || '' }));
      }
    }).catch(() => {});
  }, [admId]);

  const startEdit = (r) => { setForm({ bookingDateTime:r.bookingDateTime||'', otRoom:r.otRoom||'', surgeonName:r.surgeonName||'', anesthesiologistName:r.anesthesiologistName||'', confirmedBy:r.confirmedBy||'', bookingStatus:r.bookingStatus||'CONFIRMED', patientReadiness:r.patientReadiness||'READY', preOpChecklistDone:r.preOpChecklistDone||false, consentObtained:r.consentObtained||false, bloodArranged:r.bloodArranged||false, specialEquipmentReady:r.specialEquipmentReady||false, remarks:r.remarks||'' }); setEditId(r.id); };
  const cancelEdit = () => { setForm(empty); setEditId(null); };
  const cancelRecord = async (id) => { if (!window.confirm('Cancel this booking?')) return; await api.put(`/ot/booking/${id}`, { bookingStatus:'CANCELLED' }); load(); };
  const save = async () => {
    setSaving(true);
    try {
      if (editId) { await api.put(`/ot/booking/${editId}`, form); } else { await api.post(`/ot/${admId}/booking`, form); }
      load(); setForm(empty); setEditId(null);
    } finally { setSaving(false); }
  };

  const checks = [['preOpChecklistDone','Pre-Op Checklist Done'],['consentObtained','Consent Obtained'],['bloodArranged','Blood Arranged'],['specialEquipmentReady','Special Equipment Ready']];

  return (
    <div>
      <SecTitle icon={<BookOpen size={16}/>} title="OT Booking"/>

      {records.map(r => (
        <RecCard key={r.id} extra={[<Badge key="s" label={r.bookingStatus} color="#1e3a5f" bg="#eff6ff"/>,<Badge key="r" label={r.patientReadiness} color={r.patientReadiness==='READY'?'#059669':'#d97706'} bg={r.patientReadiness==='READY'?'#f0fdf4':'#fffbeb'}/>]}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
            <div>
              <div style={{ fontWeight:700, marginBottom:4 }}>OT Room {r.otRoom||'—'} — {fmtDt(r.bookingDateTime)}</div>
              <div>Surgeon: {r.surgeonName||'—'} | Anest: {r.anesthesiologistName||'—'}</div>
              <div>Confirmed by: {r.confirmedBy||'—'}</div>
            </div>
            <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
              <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
              <RowButton onClick={() => cancelRecord(r.id)} disabled={r.bookingStatus==='CANCELLED'} style={{ background:'none', border:'1px solid #fed7aa', color:'#d97706', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer', opacity:r.bookingStatus==='CANCELLED'?0.4:1 }}>Cancel</RowButton>
            </div>
          </div>
        </RecCard>
      ))}

      {/* Schedule summary banner */}
      {schedule && (
        <div style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:10, padding:'10px 16px', marginBottom:14, fontSize:13, color:'#1e3a5f' }}>
          <span style={{ fontWeight:700 }}>From OT Schedule: </span>
          {schedule.otRoom || '—'} &nbsp;|&nbsp; {fmtD(schedule.scheduledDate)} {schedule.scheduledTime || ''} &nbsp;|&nbsp;
          Surgeon: {schedule.surgeonName || '—'} &nbsp;|&nbsp; Anest: {schedule.anesthesiologistName || '—'} &nbsp;|&nbsp; Duration: {schedule.estimatedDurationMinutes || '—'} min
        </div>
      )}

      <CollapseForm key={editId??'new'} title={editId?'Edit OT Booking':'OT Booking Confirmation'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        <div style={S.grid3}>
          <Fld label="Booking Date & Time"><input type="datetime-local" style={S.input} value={form.bookingDateTime} onChange={e=>F('bookingDateTime',e.target.value)}/></Fld>
          <Fld label="OT Room"><input style={{ ...S.input, background:'#f8fafc' }} value={form.otRoom} onChange={e=>F('otRoom',e.target.value)}/></Fld>
          <Fld label="Confirmed By"><input style={S.input} value={form.confirmedBy} onChange={e=>F('confirmedBy',e.target.value)}/></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Surgeon"><input style={{ ...S.input, background:'#f8fafc' }} value={form.surgeonName} onChange={e=>F('surgeonName',e.target.value)}/></Fld>
          <Fld label="Anesthesiologist"><input style={{ ...S.input, background:'#f8fafc' }} value={form.anesthesiologistName} onChange={e=>F('anesthesiologistName',e.target.value)}/></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Booking Status"><select style={S.select} value={form.bookingStatus} onChange={e=>F('bookingStatus',e.target.value)}><option>CONFIRMED</option><option>TENTATIVE</option><option>RESCHEDULED</option><option>CANCELLED</option></select></Fld>
          <Fld label="Patient Readiness"><select style={S.select} value={form.patientReadiness} onChange={e=>F('patientReadiness',e.target.value)}><option>READY</option><option>PARTIAL</option><option>NOT_READY</option></select></Fld>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:12 }}>
          {checks.map(([k,l]) => (
            <label key={k} style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, cursor:'pointer' }}>
              <input type="checkbox" checked={form[k]||false} onChange={e=>F(k,e.target.checked)}/> {l}
            </label>
          ))}
        </div>
        <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: PRE-OP ASSESSMENT
═══════════════════════════════════════════════════════════ */
function SecPreOp({ admId, admission }) {
  const empty = { assessmentDate:'', conductedBy:'', height:'', weight:'', bloodPressure:'', pulse:'', respiratoryRate:'', temperature:'', spo2:'', asaGrade:'', airwayAssessment:'', mouthOpening:'', neckMobility:'', mallampatiScore:'', dentition:'', allergies:'', currentMedications:'', previousAnesthesia:'', previousSurgery:'', comorbidities:'', labFindings:'', ecgFindings:'', echoFindings:'', xrayFindings:'', fitForAnesthesia:'', remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState(null);
  const [autoFilled, setAutoFilled] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPanel, setAiPanel] = useState(null);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/pre-op-assessment`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (editId) return;
    if (!admission) return;
    const today = isoDate();
    const pt = admission.patient || {};
    let filled = false;
    setForm(f => {
      const n = { ...f,
        assessmentDate: f.assessmentDate || today,
        allergies: f.allergies || pt.allergies || '',
        comorbidities: f.comorbidities || pt.medicalHistory || '',
        currentMedications: f.currentMedications || pt.currentMedications || '',
      };
      if (n.assessmentDate !== f.assessmentDate || n.allergies !== f.allergies || n.comorbidities !== f.comorbidities || n.currentMedications !== f.currentMedications) filled = true;
      return n;
    });
    if (filled || (pt.allergies || pt.medicalHistory || pt.currentMedications)) setAutoFilled(true);
  }, [admission, editId]);

  const startEdit = (r) => { setAutoFilled(false); setAiPanel(null); setForm(Object.fromEntries(Object.keys(empty).map(k => [k, r[k]??'']))); setEditId(r.id); };
  const cancelEdit = () => { setForm(empty); setEditId(null); setAutoFilled(false); setAiPanel(null); };
  const save = async () => { setSaving(true); try { if (editId) { await api.put(`/ot/pre-op-assessment/${editId}`, form); } else { await api.post(`/ot/${admId}/pre-op-assessment`, form); } load(); setForm(empty); setEditId(null); setAutoFilled(false); setAiPanel(null); } finally { setSaving(false); } };

  const runAi = async () => {
    setAiLoading(true);
    setAiPanel(null);
    try {
      const prompt = `Patient pre-operative clinical summary:
- BP: ${form.bloodPressure||'N/A'}, Pulse: ${form.pulse||'N/A'} bpm, SpO2: ${form.spo2||'N/A'}%, Temp: ${form.temperature||'N/A'}°C, RR: ${form.respiratoryRate||'N/A'}/min
- Height: ${form.height||'N/A'}cm, Weight: ${form.weight||'N/A'}kg
- ASA Grade: ${form.asaGrade||'N/A'}
- Airway: ${form.airwayAssessment||'N/A'}, Mallampati: ${form.mallampatiScore||'N/A'}
- Allergies: ${form.allergies||'None'}
- Comorbidities: ${form.comorbidities||'None'}
- Current Medications: ${form.currentMedications||'None'}
- Lab Findings: ${form.labFindings||'N/A'}
- Fit for Anesthesia: ${form.fitForAnesthesia||'N/A'}
Write a concise pre-operative clinical risk summary and anesthesia fitness remarks in 3-4 sentences for the medical record.`;
      const r = await api.post('/ai/suggest', { prompt });
      setAiPanel(r.data?.text || r.data?.suggestion || '');
    } catch { setAiPanel('AI suggestion unavailable. Please try again.'); }
    finally { setAiLoading(false); }
  };
  const applyAi = () => { F('remarks', aiPanel); setAiPanel(null); };

  return (
    <div>
      <SecTitle icon={<Stethoscope size={16}/>} title="Pre-Operative Assessment"/>
      {records.map(r => (
        <RecCard key={r.id} extra={[r.asaGrade&&<Badge key="asa" label={`ASA ${r.asaGrade}`} color="#7c3aed" bg="#f5f3ff"/>,r.fitForAnesthesia&&<Badge key="f" label={r.fitForAnesthesia} color={r.fitForAnesthesia==='FIT'?'#059669':'#dc2626'} bg={r.fitForAnesthesia==='FIT'?'#f0fdf4':'#fef2f2'}/>].filter(Boolean)}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
            <div style={{ flex:1 }}>
              <div style={{ fontWeight:700, marginBottom:6 }}>Pre-Op Assessment — {fmtD(r.assessmentDate)}</div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'3px 24px', fontSize:13, color:'#374151' }}>
                <span>Conducted By: <b>{r.conductedBy||'—'}</b></span>
                <span>BP: <b>{r.bloodPressure||'—'}</b> | Pulse: <b>{r.pulse||'—'}</b> bpm</span>
                <span>RR: <b>{r.respiratoryRate||'—'}</b>/min | Temp: <b>{r.temperature||'—'}</b>°C</span>
                <span>SpO2: <b>{r.spo2||'—'}</b>% | Height: <b>{r.height||'—'}</b> cm | Weight: <b>{r.weight||'—'}</b> kg</span>
                <span>Airway: <b>{r.airwayAssessment||'—'}</b> | Mallampati: <b>{r.mallampatiScore||'—'}</b></span>
                <span>Mouth Opening: <b>{r.mouthOpening||'—'}</b> | Neck: <b>{r.neckMobility||'—'}</b></span>
              </div>
              {r.allergies && <div style={{ marginTop:6, color:'#dc2626', fontSize:13 }}>⚠ Allergies: {r.allergies}</div>}
              {r.comorbidities && <div style={{ marginTop:4, fontSize:13, color:'#64748b' }}>Comorbidities: {r.comorbidities}</div>}
              {r.currentMedications && <div style={{ marginTop:4, fontSize:13, color:'#64748b' }}>Medications: {r.currentMedications}</div>}
              {(r.labFindings||r.ecgFindings||r.echoFindings||r.xrayFindings) && (
                <div style={{ marginTop:6, borderTop:'1px solid #f1f5f9', paddingTop:6, fontSize:13, color:'#374151' }}>
                  {r.labFindings && <div>Lab: {r.labFindings}</div>}
                  {r.ecgFindings && <div>ECG: {r.ecgFindings}</div>}
                  {r.echoFindings && <div>Echo: {r.echoFindings}</div>}
                  {r.xrayFindings && <div>X-Ray: {r.xrayFindings}</div>}
                </div>
              )}
              {r.remarks && <div style={{ marginTop:4, fontSize:13, color:'#64748b', fontStyle:'italic' }}>Remarks: {r.remarks}</div>}
            </div>
            <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
              <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
            </div>
          </div>
        </RecCard>
      ))}
      {aiPanel && (
        <div style={{ background:'#f5f3ff', border:'2px solid #c4b5fd', borderRadius:8, padding:12, marginBottom:10, position:'sticky', top:0, zIndex:10 }}>
          <div style={{ fontSize:11, fontWeight:700, color:'#7c3aed', marginBottom:6 }}>✦ AI RISK SUMMARY — Review before using</div>
          <div style={{ fontSize:13, color:'#4c1d95', lineHeight:1.6, whiteSpace:'pre-wrap' }}>{aiPanel}</div>
          <div style={{ marginTop:8, display:'flex', gap:8 }}>
            <button onClick={applyAi} style={{ background:'#7c3aed', color:'#fff', border:'none', borderRadius:6, padding:'5px 14px', fontSize:12, fontWeight:600, cursor:'pointer' }}>Use this ↓ (fills Remarks)</button>
            <button onClick={() => setAiPanel(null)} style={{ background:'none', border:'1px solid #c4b5fd', color:'#7c3aed', borderRadius:6, padding:'5px 14px', fontSize:12, cursor:'pointer' }}>Discard</button>
          </div>
        </div>
      )}
      <CollapseForm key={editId??'new'} title={editId?'Edit Pre-Op Assessment':'Pre-Op Assessment'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        {autoFilled && (
          <div style={{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:6, padding:'6px 12px', marginBottom:10, fontSize:12, color:'#166534' }}>
            ✓ Some fields auto-filled from existing records. Review and adjust as needed.
          </div>
        )}
        <div style={S.grid3}>
          <Fld label="Assessment Date"><input type="date" style={S.input} value={form.assessmentDate} onChange={e=>F('assessmentDate',e.target.value)}/></Fld>
          <Fld label="Conducted By"><input style={S.input} value={form.conductedBy} onChange={e=>F('conductedBy',e.target.value)}/></Fld>
          <Fld label="ASA Grade"><select style={S.select} value={form.asaGrade} onChange={e=>F('asaGrade',e.target.value)}><option value="">Select…</option><option>I</option><option>II</option><option>III</option><option>IV</option><option>V</option><option>VI</option></select></Fld>
        </div>
        <div style={S.grid4}>
          <Fld label="Height (cm)"><input type="number" style={S.input} value={form.height} onChange={e=>F('height',e.target.value)}/></Fld>
          <Fld label="Weight (kg)"><input type="number" style={S.input} value={form.weight} onChange={e=>F('weight',e.target.value)}/></Fld>
          <Fld label="BP (mmHg)"><input style={S.input} placeholder="120/80" value={form.bloodPressure} onChange={e=>F('bloodPressure',e.target.value)}/></Fld>
          <Fld label="Pulse (bpm)"><input type="number" style={S.input} value={form.pulse} onChange={e=>F('pulse',e.target.value)}/></Fld>
        </div>
        <div style={S.grid4}>
          <Fld label="RR (/min)"><input type="number" style={S.input} value={form.respiratoryRate} onChange={e=>F('respiratoryRate',e.target.value)}/></Fld>
          <Fld label="Temp (°C)"><input type="number" style={S.input} step="0.1" value={form.temperature} onChange={e=>F('temperature',e.target.value)}/></Fld>
          <Fld label="SpO2 (%)"><input type="number" style={S.input} value={form.spo2} onChange={e=>F('spo2',e.target.value)}/></Fld>
          <Fld label="Mallampati Score"><select style={S.select} value={form.mallampatiScore} onChange={e=>F('mallampatiScore',e.target.value)}><option value="">Select…</option><option>I</option><option>II</option><option>III</option><option>IV</option></select></Fld>
        </div>
        <div style={S.grid3}>
          <Fld label="Airway Assessment"><select style={S.select} value={form.airwayAssessment} onChange={e=>F('airwayAssessment',e.target.value)}><option value="">Select…</option><option>EASY</option><option>MODERATE</option><option>DIFFICULT</option></select></Fld>
          <Fld label="Mouth Opening"><select style={S.select} value={form.mouthOpening} onChange={e=>F('mouthOpening',e.target.value)}><option value="">Select…</option><option>ADEQUATE</option><option>RESTRICTED</option></select></Fld>
          <Fld label="Neck Mobility"><select style={S.select} value={form.neckMobility} onChange={e=>F('neckMobility',e.target.value)}><option value="">Select…</option><option>FULL</option><option>RESTRICTED</option></select></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Dentition"><select style={S.select} value={form.dentition} onChange={e=>F('dentition',e.target.value)}><option value="">Select…</option><option>NORMAL</option><option>LOOSE_TEETH</option><option>CAPS_CROWNS</option><option>EDENTULOUS</option></select></Fld>
          <Fld label="Fit for Anesthesia"><select style={S.select} value={form.fitForAnesthesia} onChange={e=>F('fitForAnesthesia',e.target.value)}><option value="">Select…</option><option>FIT</option><option>FIT_WITH_PRECAUTIONS</option><option>NOT_FIT</option></select></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Allergies"><textarea style={S.textarea} value={form.allergies} onChange={e=>F('allergies',e.target.value)}/></Fld>
          <Fld label="Current Medications"><textarea style={S.textarea} value={form.currentMedications} onChange={e=>F('currentMedications',e.target.value)}/></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Previous Anesthesia / Complications"><textarea style={S.textarea} value={form.previousAnesthesia} onChange={e=>F('previousAnesthesia',e.target.value)}/></Fld>
          <Fld label="Previous Surgeries"><textarea style={S.textarea} value={form.previousSurgery} onChange={e=>F('previousSurgery',e.target.value)}/></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Comorbidities"><textarea style={S.textarea} value={form.comorbidities} onChange={e=>F('comorbidities',e.target.value)}/></Fld>
          <Fld label="Lab Findings"><textarea style={S.textarea} value={form.labFindings} onChange={e=>F('labFindings',e.target.value)}/></Fld>
        </div>
        <div style={S.grid3}>
          <Fld label="ECG Findings"><textarea style={S.textarea} value={form.ecgFindings} onChange={e=>F('ecgFindings',e.target.value)}/></Fld>
          <Fld label="Echo Findings"><textarea style={S.textarea} value={form.echoFindings} onChange={e=>F('echoFindings',e.target.value)}/></Fld>
          <Fld label="X-Ray Findings"><textarea style={S.textarea} value={form.xrayFindings} onChange={e=>F('xrayFindings',e.target.value)}/></Fld>
        </div>
        <div style={{ marginBottom:12 }}>
          <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:8 }}>
            <label style={S.label}>REMARKS</label>
            <AiBtn label="AI Risk Summary" onClick={runAi} loading={aiLoading}/>
          </div>
          <textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/>
        </div>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: PRE-ANESTHESIA
═══════════════════════════════════════════════════════════ */
function SecPreAnesthesia({ admId }) {
  const empty = { assessmentDate:'', anesthesiologist:'', plannedAnesthesiaType:'', anesthesiaPlan:'', asaClassification:'', alternativePlan:'', premedication:'', fastingStatus:'', fastingDuration:'', ivAccess:'', ivAccessSite:'', anticipatedDifficultAirway:false, rapidSequenceInduction:false, airwayAssessment:'', regionalAnesthesiaPlan:'', equipmentChecked:false, machineChecked:false, drugsChecked:false, remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState(null);
  const [autoFilled, setAutoFilled] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPanel, setAiPanel] = useState(null);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/pre-anesthesia`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (editId) return;
    // fetch latest pre-op
    api.get(`/ot/${admId}/pre-op-assessment`).then(r => {
      const list = Array.isArray(r.data) ? r.data : [r.data].filter(Boolean);
      if (list.length > 0) {
        const p = list[0];
        const today = isoDate();
        setForm(f => ({
          ...f,
          assessmentDate: f.assessmentDate || today,
          airwayAssessment: f.airwayAssessment || p.airwayAssessment || '',
          fastingStatus: f.fastingStatus || 'FASTED',
        }));
        setAutoFilled(true);
      }
    }).catch(()=>{});
    // fetch latest schedule for anesthesiologist
    api.get(`/ot/${admId}/schedule`).then(r => {
      const list = Array.isArray(r.data) ? r.data : [r.data].filter(Boolean);
      if (list.length > 0) {
        const s = list[0];
        setForm(f => ({
          ...f,
          anesthesiologist: f.anesthesiologist || s.anesthesiologistName || '',
        }));
        if (s.anesthesiologistName) setAutoFilled(true);
      }
    }).catch(()=>{});
  }, [admId, editId]);

  const startEdit = (r) => { setAutoFilled(false); setAiPanel(null); setForm(Object.fromEntries(Object.keys(empty).map(k => [k, r[k]??'']))); setEditId(r.id); };
  const cancelEdit = () => { setForm(empty); setEditId(null); setAutoFilled(false); setAiPanel(null); };
  const save = async () => { setSaving(true); try { if (editId) { await api.put(`/ot/pre-anesthesia/${editId}`, form); } else { await api.post(`/ot/${admId}/pre-anesthesia`, form); } load(); setForm(empty); setEditId(null); setAutoFilled(false); setAiPanel(null); } finally { setSaving(false); } };

  const runAi = async () => {
    setAiLoading(true);
    setAiPanel(null);
    try {
      const prompt = `Patient pre-anesthesia planning:
- Planned Procedure: surgical procedure
- Airway Assessment: ${form.airwayAssessment||'N/A'}
- Fasting Status: ${form.fastingStatus||'N/A'}, Duration: ${form.fastingDuration||'N/A'} hours
- Anticipated Difficult Airway: ${form.anticipatedDifficultAirway ? 'Yes' : 'No'}
- ASA Classification: ${form.asaClassification||'N/A'}
- IV Access: ${form.ivAccess||'N/A'}
- Premedication: ${form.premedication||'None'}
Suggest the most appropriate anesthesia plan (type, induction approach, maintenance, monitoring) in 3-4 sentences for the anesthesia record.`;
      const r = await api.post('/ai/suggest', { prompt });
      const suggestion = r.data?.text || r.data?.suggestion || '';
      setAiPanel(suggestion);
    } catch { setAiPanel('AI suggestion unavailable. Please try again.'); }
    finally { setAiLoading(false); }
  };
  const applyAi = () => {
    const text = aiPanel || '';
    F('anesthesiaPlan', text);
    // try to extract anesthesia type from suggestion
    const upper = text.toUpperCase();
    const types = ['GENERAL','SPINAL','EPIDURAL','LOCAL','REGIONAL','COMBINED','SEDATION'];
    const found = types.find(t => upper.includes(t));
    if (found) F('plannedAnesthesiaType', found);
    setAiPanel(null);
  };

  const checks = [['anticipatedDifficultAirway','Anticipated Difficult Airway'],['rapidSequenceInduction','Rapid Sequence Induction'],['equipmentChecked','Equipment Checked'],['machineChecked','Machine Checked'],['drugsChecked','Drugs Checked']];

  return (
    <div>
      <SecTitle icon={<Wind size={16}/>} title="Pre-Anesthesia Assessment"/>
      {records.map(r => (
        <RecCard key={r.id}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
            <div style={{ flex:1 }}>
              <div style={{ fontWeight:700, marginBottom:6 }}>Pre-Anesthesia — {fmtD(r.assessmentDate)}</div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'3px 24px', fontSize:13, color:'#374151' }}>
                <span>Anesthesiologist: <b>{r.anesthesiologist||'—'}</b></span>
                <span>Planned Type: <b>{r.plannedAnesthesiaType||'—'}</b></span>
                <span>Fasting: <b>{r.fastingStatus||'—'}</b> | Duration: <b>{r.fastingDuration||'—'}</b> hrs</span>
                <span>IV Access: <b>{r.ivAccess||'—'}</b> at <b>{r.ivAccessSite||'—'}</b></span>
                <span>Premedication: <b>{r.premedication||'—'}</b></span>
                <span>Alternative Plan: <b>{r.alternativePlan||'—'}</b></span>
              </div>
              {r.anticipatedDifficultAirway && <div style={{ color:'#dc2626', marginTop:6, fontWeight:700, fontSize:13 }}>⚠ Difficult Airway Anticipated</div>}
              {r.rapidSequenceInduction && <div style={{ color:'#d97706', marginTop:2, fontWeight:600, fontSize:13 }}>⚡ Rapid Sequence Induction</div>}
              <div style={{ marginTop:6, display:'flex', gap:6, flexWrap:'wrap' }}>
                {[['equipmentChecked','Equipment ✓'],['machineChecked','Machine ✓'],['drugsChecked','Drugs ✓']].map(([k,l]) => r[k] && <Badge key={k} label={l} color="#059669" bg="#f0fdf4"/>)}
              </div>
              {r.remarks && <div style={{ marginTop:6, fontSize:13, color:'#64748b', fontStyle:'italic' }}>Remarks: {r.remarks}</div>}
            </div>
            <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
              <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
            </div>
          </div>
        </RecCard>
      ))}
      {aiPanel && (
        <div style={{ background:'#f5f3ff', border:'2px solid #c4b5fd', borderRadius:8, padding:12, marginBottom:10, position:'sticky', top:0, zIndex:10 }}>
          <div style={{ fontSize:11, fontWeight:700, color:'#7c3aed', marginBottom:6 }}>✦ AI ANESTHESIA PLAN — Review before using</div>
          <div style={{ fontSize:13, color:'#4c1d95', lineHeight:1.6, whiteSpace:'pre-wrap' }}>{aiPanel}</div>
          <div style={{ marginTop:8, display:'flex', gap:8 }}>
            <button onClick={applyAi} style={{ background:'#7c3aed', color:'#fff', border:'none', borderRadius:6, padding:'5px 14px', fontSize:12, fontWeight:600, cursor:'pointer' }}>Use this ↓ (fills Plan + Type)</button>
            <button onClick={() => setAiPanel(null)} style={{ background:'none', border:'1px solid #c4b5fd', color:'#7c3aed', borderRadius:6, padding:'5px 14px', fontSize:12, cursor:'pointer' }}>Discard</button>
          </div>
        </div>
      )}
      <CollapseForm key={editId??'new'} title={editId?'Edit Pre-Anesthesia':'Pre-Anesthesia Evaluation'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        {autoFilled && (
          <div style={{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:6, padding:'6px 12px', marginBottom:10, fontSize:12, color:'#166534' }}>
            ✓ Some fields auto-filled from existing records. Review and adjust as needed.
          </div>
        )}
        <div style={S.grid3}>
          <Fld label="Assessment Date"><input type="date" style={S.input} value={form.assessmentDate} onChange={e=>F('assessmentDate',e.target.value)}/></Fld>
          <Fld label="Anesthesiologist"><input style={S.input} value={form.anesthesiologist} onChange={e=>F('anesthesiologist',e.target.value)}/></Fld>
          <Fld label="Planned Anesthesia Type"><select style={S.select} value={form.plannedAnesthesiaType} onChange={e=>F('plannedAnesthesiaType',e.target.value)}><option value="">Select…</option><option>GENERAL</option><option>SPINAL</option><option>EPIDURAL</option><option>LOCAL</option><option>REGIONAL</option><option>COMBINED</option><option>SEDATION</option></select></Fld>
        </div>
        <div style={S.grid4}>
          <Fld label="Fasting Status"><select style={S.select} value={form.fastingStatus} onChange={e=>F('fastingStatus',e.target.value)}><option value="">Select…</option><option>FASTED</option><option>NOT_FASTED</option><option>PARTIAL</option></select></Fld>
          <Fld label="Fasting Duration (hrs)"><input type="number" style={S.input} value={form.fastingDuration} onChange={e=>F('fastingDuration',e.target.value)}/></Fld>
          <Fld label="IV Access"><select style={S.select} value={form.ivAccess} onChange={e=>F('ivAccess',e.target.value)}><option value="">Select…</option><option>PERIPHERAL</option><option>CENTRAL</option><option>BOTH</option><option>NONE</option></select></Fld>
          <Fld label="ASA Classification"><select style={S.select} value={form.asaClassification} onChange={e=>F('asaClassification',e.target.value)}><option value="">Select…</option><option>I</option><option>II</option><option>III</option><option>IV</option><option>V</option><option>VI</option></select></Fld>
        </div>
        <div style={S.grid3}>
          <Fld label="IV Access Site"><input style={S.input} value={form.ivAccessSite} onChange={e=>F('ivAccessSite',e.target.value)}/></Fld>
          <Fld label="Airway Assessment"><select style={S.select} value={form.airwayAssessment} onChange={e=>F('airwayAssessment',e.target.value)}><option value="">Select…</option><option>EASY</option><option>MODERATE</option><option>DIFFICULT</option></select></Fld>
          <Fld label="Alternative Plan"><textarea style={S.textarea} value={form.alternativePlan} onChange={e=>F('alternativePlan',e.target.value)}/></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Premedication"><textarea style={S.textarea} value={form.premedication} onChange={e=>F('premedication',e.target.value)}/></Fld>
          <Fld label="Regional Anesthesia Plan"><textarea style={S.textarea} value={form.regionalAnesthesiaPlan} onChange={e=>F('regionalAnesthesiaPlan',e.target.value)}/></Fld>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:8, marginBottom:12 }}>
          {checks.map(([k,l]) => (
            <label key={k} style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, cursor:'pointer' }}>
              <input type="checkbox" checked={form[k]||false} onChange={e=>F(k,e.target.checked)}/> {l}
            </label>
          ))}
        </div>
        <div style={{ marginBottom:12 }}>
          <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:8 }}>
            <label style={S.label}>ANESTHESIA PLAN</label>
            <AiBtn label="AI Suggest Anesthesia Plan" onClick={runAi} loading={aiLoading}/>
          </div>
          <textarea style={S.textarea} value={form.anesthesiaPlan} onChange={e=>F('anesthesiaPlan',e.target.value)}/>
        </div>
        <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: CONSENT
═══════════════════════════════════════════════════════════ */
function SecConsent({ admId, admission }) {
  const empty = { consentDate:'', consentObtainedBy:'', patientName:'', guardianName:'', relationship:'', consentFor:'', risksExplained:false, benefitsExplained:false, alternativesExplained:false, patientUnderstood:false, patientSigned:false, guardianSigned:false, witnessSigned:false, witnessName:'', languageUsed:'ENGLISH', interpreterRequired:false, remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState(null);
  const [autoFilled, setAutoFilled] = useState(false);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/consent`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (editId) return;
    if (!admission) return;
    const pt = admission.patient || {};
    const today = isoDate();
    const patName = `${pt.firstName||''} ${pt.lastName||''}`.trim();
    setForm(f => ({
      ...f,
      consentDate: f.consentDate || today,
      patientName: f.patientName || patName,
      languageUsed: f.languageUsed || 'ENGLISH',
    }));
    if (patName) setAutoFilled(true);
    // fetch surgery request for procedure name
    api.get(`/ot/${admId}/request`).then(r => {
      const list = Array.isArray(r.data) ? r.data : [r.data].filter(Boolean);
      if (list.length > 0) {
        setForm(f => ({
          ...f,
          consentFor: f.consentFor || list[0].proposedProcedure || '',
        }));
        if (list[0].proposedProcedure) setAutoFilled(true);
      }
    }).catch(()=>{});
  }, [admId, admission, editId]);

  const startEdit = (r) => { setAutoFilled(false); setForm(Object.fromEntries(Object.keys(empty).map(k => [k, r[k]??'']))); setEditId(r.id); };
  const cancelEdit = () => { setForm(empty); setEditId(null); setAutoFilled(false); };
  const save = async () => { setSaving(true); try { if (editId) { await api.put(`/ot/consent/${editId}`, form); } else { await api.post(`/ot/${admId}/consent`, form); } load(); setForm(empty); setEditId(null); setAutoFilled(false); } finally { setSaving(false); } };

  const checks = [['risksExplained','Risks Explained'],['benefitsExplained','Benefits Explained'],['alternativesExplained','Alternatives Explained'],['patientUnderstood','Patient Understood'],['patientSigned','Patient Signed'],['guardianSigned','Guardian Signed'],['witnessSigned','Witness Signed'],['interpreterRequired','Interpreter Required']];

  return (
    <div>
      <SecTitle icon={<FileCheck size={16}/>} title="Consent"/>
      {records.map(r => (
        <RecCard key={r.id} extra={[r.patientSigned&&<Badge key="ps" label="Patient Signed" color="#059669" bg="#f0fdf4"/>,r.guardianSigned&&<Badge key="gs" label="Guardian Signed" color="#7c3aed" bg="#f5f3ff"/>,r.witnessSigned&&<Badge key="ws" label="Witness Signed" color="#1e3a5f" bg="#eff6ff"/>].filter(Boolean)}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
            <div style={{ flex:1 }}>
              <div style={{ fontWeight:700, marginBottom:6 }}>Consent — {fmtD(r.consentDate)}</div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'3px 24px', fontSize:13, color:'#374151' }}>
                <span>For: <b>{r.consentFor||'—'}</b></span>
                <span>Obtained By: <b>{r.consentObtainedBy||'—'}</b></span>
                <span>Patient: <b>{r.patientName||'—'}</b></span>
                <span>Guardian: <b>{r.guardianName||'—'}</b> ({r.relationship||'—'})</span>
                <span>Language: <b>{r.languageUsed||'—'}</b></span>
                <span>Witness: <b>{r.witnessName||'—'}</b></span>
              </div>
              <div style={{ marginTop:6, display:'flex', gap:6, flexWrap:'wrap' }}>
                {[['risksExplained','Risks ✓'],['benefitsExplained','Benefits ✓'],['alternativesExplained','Alternatives ✓'],['patientUnderstood','Understood ✓'],['interpreterRequired','Interpreter Used']].map(([k,l]) => r[k] && <Badge key={k} label={l} color="#059669" bg="#f0fdf4"/>)}
              </div>
              {r.remarks && <div style={{ marginTop:6, fontSize:13, color:'#64748b', fontStyle:'italic' }}>Remarks: {r.remarks}</div>}
            </div>
            <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
              <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
            </div>
          </div>
        </RecCard>
      ))}
      <CollapseForm key={editId??'new'} title={editId?'Edit Consent':'Consent Documentation'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        {autoFilled && (
          <div style={{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:6, padding:'6px 12px', marginBottom:10, fontSize:12, color:'#166534' }}>
            ✓ Some fields auto-filled from existing records. Review and adjust as needed.
          </div>
        )}
        <div style={S.grid3}>
          <Fld label="Consent Date"><input type="date" style={S.input} value={form.consentDate} onChange={e=>F('consentDate',e.target.value)}/></Fld>
          <Fld label="Obtained By"><input style={S.input} value={form.consentObtainedBy} onChange={e=>F('consentObtainedBy',e.target.value)}/></Fld>
          <Fld label="Language Used"><select style={S.select} value={form.languageUsed} onChange={e=>F('languageUsed',e.target.value)}><option>ENGLISH</option><option>HINDI</option><option>TAMIL</option><option>TELUGU</option><option>KANNADA</option><option>MALAYALAM</option><option>OTHER</option></select></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Patient Name"><input style={S.input} value={form.patientName} onChange={e=>F('patientName',e.target.value)}/></Fld>
          <Fld label="Consent For (Procedure)"><input style={S.input} value={form.consentFor} onChange={e=>F('consentFor',e.target.value)}/></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Guardian Name (if applicable)"><input style={S.input} value={form.guardianName} onChange={e=>F('guardianName',e.target.value)}/></Fld>
          <Fld label="Relationship"><input style={S.input} value={form.relationship} onChange={e=>F('relationship',e.target.value)}/></Fld>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap:8, marginBottom:12 }}>
          {checks.map(([k,l]) => (
            <label key={k} style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, cursor:'pointer' }}>
              <input type="checkbox" checked={form[k]||false} onChange={e=>F(k,e.target.checked)}/> {l}
            </label>
          ))}
        </div>
        <div style={S.grid2}>
          <Fld label="Witness Name"><input style={S.input} value={form.witnessName} onChange={e=>F('witnessName',e.target.value)}/></Fld>
          <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
        </div>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: PATIENT PREPARATION
═══════════════════════════════════════════════════════════ */
function SecPreparation({ admId }) {
  const empty = { preparedBy:'', preparedAt:'', skinPreparation:false, ivLineInserted:false, foleyInserted:false, ngtInserted:false, jewelryRemoved:false, nailPolishRemoved:false, dentalProsthesisRemoved:false, hearingAidRemoved:false, patientGownOn:false, idBandVerified:false, siteMarked:false, siteMarkingBy:'', premedicationGiven:false, premedicationDetails:'', patientWeighed:false, bloodGroupVerified:false, crossmatchDone:false, remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState(null);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/preparation`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (editId) return;
    setForm(f => ({
      ...f,
      preparedAt: f.preparedAt || localNow(),
    }));
  }, [editId]);

  const startEdit = (r) => { setForm(Object.fromEntries(Object.keys(empty).map(k => [k, r[k]??'']))); setEditId(r.id); };
  const cancelEdit = () => { setForm(empty); setEditId(null); };
  const save = async () => { setSaving(true); try { if (editId) { await api.put(`/ot/preparation/${editId}`, form); } else { await api.post(`/ot/${admId}/preparation`, form); } load(); setForm(empty); setEditId(null); } finally { setSaving(false); } };

  const checkboxes = [
    ['skinPreparation','Skin Preparation'],['ivLineInserted','IV Line Inserted'],['foleyInserted','Foley Catheter'],['ngtInserted','NGT Inserted'],
    ['jewelryRemoved','Jewellery Removed'],['nailPolishRemoved','Nail Polish Removed'],['dentalProsthesisRemoved','Dental Prosthesis Removed'],['hearingAidRemoved','Hearing Aid Removed'],
    ['patientGownOn','Patient Gown On'],['idBandVerified','ID Band Verified'],['siteMarked','Site Marked'],['premedicationGiven','Premedication Given'],
    ['patientWeighed','Patient Weighed'],['bloodGroupVerified','Blood Group Verified'],['crossmatchDone','Crossmatch Done'],
  ];

  return (
    <div>
      <SecTitle icon={<Package size={16}/>} title="Patient Preparation"/>
      {records.map(r => (
        <RecCard key={r.id}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
          <div style={{ flex:1 }}>
          <div style={{ fontWeight:700, marginBottom:6 }}>Patient Preparation — {fmtDt(r.preparedAt)}</div>
          <div style={{ fontSize:13, color:'#374151', marginBottom:6 }}>
            Prepared By: <b>{r.preparedBy||'—'}</b>{r.siteMarkingBy ? <> | Site Marking By: <b>{r.siteMarkingBy}</b></> : ''}
          </div>
          <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
            {[['skinPreparation','Skin Prep'],['ivLineInserted','IV Line'],['foleyInserted','Foley'],['ngtInserted','NGT'],
              ['siteMarked','Site Marked'],['idBandVerified','ID Band'],['patientGownOn','Gown On'],
              ['jewelryRemoved','Jewellery Out'],['nailPolishRemoved','Nail Polish Out'],['dentalProsthesisRemoved','Prosthesis Out'],
              ['premedicationGiven','Premedication'],['patientWeighed','Weighed'],['bloodGroupVerified','Blood Group ✓'],['crossmatchDone','Crossmatch ✓']
            ].map(([k,l]) => r[k] && <Badge key={k} label={l} color="#059669" bg="#f0fdf4"/>)}
          </div>
          {r.premedicationDetails && <div style={{ marginTop:6, fontSize:13, color:'#374151' }}>Premedication: {r.premedicationDetails}</div>}
          {r.remarks && <div style={{ marginTop:4, fontSize:13, color:'#64748b', fontStyle:'italic' }}>Remarks: {r.remarks}</div>}
          </div>
          <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
            <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
          </div>
          </div>
        </RecCard>
      ))}
      <CollapseForm key={editId??'new'} title={editId?'Edit Patient Preparation':'Pre-Surgery Preparation Checklist'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        <div style={S.grid3}>
          <Fld label="Prepared By"><input style={S.input} value={form.preparedBy} onChange={e=>F('preparedBy',e.target.value)}/></Fld>
          <Fld label="Prepared At"><input type="datetime-local" style={S.input} value={form.preparedAt} onChange={e=>F('preparedAt',e.target.value)}/></Fld>
          <Fld label="Site Marking By"><input style={S.input} value={form.siteMarkingBy} onChange={e=>F('siteMarkingBy',e.target.value)}/></Fld>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:8, marginBottom:12 }}>
          {checkboxes.map(([k,l]) => (
            <label key={k} style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, cursor:'pointer' }}>
              <input type="checkbox" checked={form[k]||false} onChange={e=>F(k,e.target.checked)}/> {l}
            </label>
          ))}
        </div>
        <div style={S.grid2}>
          <Fld label="Premedication Details"><textarea style={S.textarea} value={form.premedicationDetails} onChange={e=>F('premedicationDetails',e.target.value)}/></Fld>
          <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
        </div>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: PATIENT SHIFT
═══════════════════════════════════════════════════════════ */
function SecShift({ admId, admission }) {
  const empty = { shiftDateTime:'', shiftedFrom:'', shiftedBy:'', escortedBy:'', transportMode:'STRETCHER', patientCondition:'STABLE', oxygenAdministered:false, ivRunning:false, monitorAttached:false, handoverGiven:false, receivedBy:'', remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState(null);
  const [autoFilled, setAutoFilled] = useState(false);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/patient-shift`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (editId) return;
    if (!admission) return;
    const wardName = admission.ward?.wardName || '';
    setForm(f => ({
      ...f,
      shiftDateTime: f.shiftDateTime || localNow(),
      shiftedFrom: f.shiftedFrom || wardName,
      patientCondition: f.patientCondition || 'STABLE',
    }));
    if (wardName) setAutoFilled(true);
  }, [admission, editId]);

  const startEdit = (r) => { setAutoFilled(false); setForm(Object.fromEntries(Object.keys(empty).map(k => [k, r[k]??'']))); setEditId(r.id); };
  const cancelEdit = () => { setForm(empty); setEditId(null); setAutoFilled(false); };
  const save = async () => { setSaving(true); try { if (editId) { await api.put(`/ot/patient-shift/${editId}`, form); } else { await api.post(`/ot/${admId}/patient-shift`, form); } load(); setForm(empty); setEditId(null); setAutoFilled(false); } finally { setSaving(false); } };

  const checks = [['oxygenAdministered','Oxygen Given'],['ivRunning','IV Running'],['monitorAttached','Monitor Attached'],['handoverGiven','Handover Given']];

  return (
    <div>
      <SecTitle icon={<ArrowRight size={16}/>} title="Patient Shift to OT"/>
      {records.map(r => (
        <RecCard key={r.id} extra={[<Badge key="c" label={r.patientCondition} color={r.patientCondition==='STABLE'?'#059669':'#dc2626'} bg={r.patientCondition==='STABLE'?'#f0fdf4':'#fef2f2'}/>]}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
            <div style={{ flex:1 }}>
              <div style={{ fontWeight:700, marginBottom:6 }}>Patient Shift — {fmtDt(r.shiftDateTime)}</div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'3px 24px', fontSize:13, color:'#374151' }}>
                <span>From: <b>{r.shiftedFrom||'—'}</b></span>
                <span>Transport: <b>{r.transportMode||'—'}</b></span>
                <span>Shifted By: <b>{r.shiftedBy||'—'}</b></span>
                <span>Escorted By: <b>{r.escortedBy||'—'}</b></span>
                <span>Received By (OT): <b>{r.receivedBy||'—'}</b></span>
              </div>
              <div style={{ marginTop:6, display:'flex', gap:6, flexWrap:'wrap' }}>
                {[['oxygenAdministered','O₂ Given'],['ivRunning','IV Running'],['monitorAttached','Monitor'],['handoverGiven','Handover ✓']].map(([k,l]) => r[k] && <Badge key={k} label={l} color="#059669" bg="#f0fdf4"/>)}
              </div>
              {r.remarks && <div style={{ marginTop:6, fontSize:13, color:'#64748b', fontStyle:'italic' }}>Remarks: {r.remarks}</div>}
            </div>
            <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
              <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
            </div>
          </div>
        </RecCard>
      ))}
      <CollapseForm key={editId??'new'} title={editId?'Edit Patient Shift':'Patient Shift Record'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        {autoFilled && (
          <div style={{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:6, padding:'6px 12px', marginBottom:10, fontSize:12, color:'#166534' }}>
            ✓ Some fields auto-filled from existing records. Review and adjust as needed.
          </div>
        )}
        <div style={S.grid3}>
          <Fld label="Shift Date & Time"><input type="datetime-local" style={S.input} value={form.shiftDateTime} onChange={e=>F('shiftDateTime',e.target.value)}/></Fld>
          <Fld label="Shifted From"><input style={S.input} placeholder="Ward / Room" value={form.shiftedFrom} onChange={e=>F('shiftedFrom',e.target.value)}/></Fld>
          <Fld label="Transport Mode"><select style={S.select} value={form.transportMode} onChange={e=>F('transportMode',e.target.value)}><option>STRETCHER</option><option>WHEELCHAIR</option><option>BED</option><option>AMBULATORY</option></select></Fld>
        </div>
        <div style={S.grid4}>
          <Fld label="Patient Condition"><select style={S.select} value={form.patientCondition} onChange={e=>F('patientCondition',e.target.value)}><option>STABLE</option><option>CRITICAL</option><option>ANXIOUS</option><option>SEDATED</option></select></Fld>
          <Fld label="Shifted By"><input style={S.input} value={form.shiftedBy} onChange={e=>F('shiftedBy',e.target.value)}/></Fld>
          <Fld label="Escorted By"><input style={S.input} value={form.escortedBy} onChange={e=>F('escortedBy',e.target.value)}/></Fld>
          <Fld label="Received By (OT)"><input style={S.input} value={form.receivedBy} onChange={e=>F('receivedBy',e.target.value)}/></Fld>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap:8, marginBottom:12 }}>
          {checks.map(([k,l]) => (
            <label key={k} style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, cursor:'pointer' }}>
              <input type="checkbox" checked={form[k]||false} onChange={e=>F(k,e.target.checked)}/> {l}
            </label>
          ))}
        </div>
        <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: SAFETY CHECKLIST (WHO)
═══════════════════════════════════════════════════════════ */
function SecChecklist({ admId }) {
  const empty = {
    conductedBy:'', checklistDate:'',
    signInPatientIdentityConfirmed:false, signInSiteMarked:false, signInConsentConfirmed:false, signInAnesthesiaMachineChecked:false, signInPulseOximeter:false,
    signInKnownAllergy:false, signInDifficultAirway:false, signInRiskOfBloodLoss:false,
    timeOutTeamIntroduced:false, timeOutPatientNameConfirmed:false, timeOutSiteConfirmed:false, timeOutProcedureConfirmed:false, timeOutAntibioticGiven:false,
    timeOutEssentialImagingDisplayed:false, timeOutSpecialConcerns:false,
    signOutProcedureRecorded:false, signOutSpecimenLabeled:false, signOutEquipmentCounted:false, signOutPatientRecoveryAddressed:false,
    remarks:''
  };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/safety-checklist`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);
  const [editId, setEditId] = useState(null);

  useEffect(() => {
    if (editId) return;
    const today = isoDate();
    setForm(f => ({
      ...f,
      checklistDate: f.checklistDate || today,
    }));
  }, [editId]);

  const startEdit = (r) => { setForm(Object.fromEntries(Object.keys(empty).map(k => [k, r[k]??'']))); setEditId(r.id); };
  const cancelEdit = () => { setForm(empty); setEditId(null); };
  const save = async () => { setSaving(true); try { if (editId) { await api.put(`/ot/safety-checklist/${editId}`, form); } else { await api.post(`/ot/${admId}/safety-checklist`, form); } load(); setForm(empty); setEditId(null); } finally { setSaving(false); } };

  const CheckGroup = ({ title, color, items }) => (
    <div style={{ background: color+'0d', border:`1px solid ${color}33`, borderRadius:8, padding:'10px 14px', marginBottom:10 }}>
      <div style={{ fontSize:11, fontWeight:800, color, textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:8 }}>{title}</div>
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6 }}>
        {items.map(([k,l]) => (
          <label key={k} style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, cursor:'pointer' }}>
            <input type="checkbox" checked={form[k]||false} onChange={e=>F(k,e.target.checked)}/> {l}
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <div>
      <SecTitle icon={<ShieldCheck size={16}/>} title="WHO Surgical Safety Checklist"/>
      {records.map(r => (
        <RecCard key={r.id}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
          <div style={{ flex:1 }}>
          <div style={{ fontWeight:700, marginBottom:6 }}>WHO Safety Checklist — {fmtD(r.checklistDate)}</div>
          <div style={{ fontSize:13, color:'#374151', marginBottom:8 }}>Conducted By: <b>{r.conductedBy||'—'}</b></div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:6 }}>
            {[
              ['signInPatientIdentityConfirmed','Sign-In: ID ✓'],['signInSiteMarked','Sign-In: Site ✓'],['signInConsentConfirmed','Sign-In: Consent ✓'],
              ['signInAnesthesiaMachineChecked','Sign-In: Machine ✓'],['signInPulseOximeter','Sign-In: Pulse Ox ✓'],['signInKnownAllergy','Sign-In: Allergy ✓'],
              ['timeOutTeamIntroduced','Time-Out: Team ✓'],['timeOutPatientNameConfirmed','Time-Out: Name ✓'],['timeOutProcedureConfirmed','Time-Out: Procedure ✓'],
              ['timeOutAntibioticGiven','Time-Out: Antibiotic ✓'],['signOutProcedureRecorded','Sign-Out: Recorded ✓'],['signOutSpecimenLabeled','Sign-Out: Specimen ✓'],
              ['signOutEquipmentCounted','Sign-Out: Equipment ✓'],['signOutPatientRecoveryAddressed','Sign-Out: Recovery ✓'],
            ].map(([k,l]) => (
              <span key={k} style={{ fontSize:11, color: r[k]?'#059669':'#dc2626', fontWeight:600 }}>
                {r[k] ? '✓' : '✗'} {l.split(': ')[1]||l}
              </span>
            ))}
          </div>
          {r.remarks && <div style={{ marginTop:6, fontSize:13, color:'#64748b', fontStyle:'italic' }}>Remarks: {r.remarks}</div>}
          </div>
          <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
            <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
          </div>
          </div>
        </RecCard>
      ))}
      <CollapseForm key={editId??'new'} title={editId?'Edit Safety Checklist':'Safety Checklist'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        <div style={S.grid2}>
          <Fld label="Conducted By"><input style={S.input} value={form.conductedBy} onChange={e=>F('conductedBy',e.target.value)}/></Fld>
          <Fld label="Date"><input type="date" style={S.input} value={form.checklistDate} onChange={e=>F('checklistDate',e.target.value)}/></Fld>
        </div>
        <CheckGroup title="Sign-In (Before Anesthesia)" color="#1e3a5f" items={[
          ['signInPatientIdentityConfirmed','Patient Identity Confirmed'],['signInSiteMarked','Site Marked'],
          ['signInConsentConfirmed','Consent Confirmed'],['signInAnesthesiaMachineChecked','Anesthesia Machine Checked'],
          ['signInPulseOximeter','Pulse Oximeter Functioning'],['signInKnownAllergy','Allergy Status Known'],
          ['signInDifficultAirway','Difficult Airway Plan'],['signInRiskOfBloodLoss','Blood Loss Risk Assessed'],
        ]}/>
        <CheckGroup title="Time-Out (Before Skin Incision)" color="#7c3aed" items={[
          ['timeOutTeamIntroduced','Team Introduced'],['timeOutPatientNameConfirmed','Patient Name Confirmed'],
          ['timeOutSiteConfirmed','Operative Site Confirmed'],['timeOutProcedureConfirmed','Procedure Confirmed'],
          ['timeOutAntibioticGiven','Antibiotic Prophylaxis Given'],['timeOutEssentialImagingDisplayed','Imaging Displayed'],
          ['timeOutSpecialConcerns','Critical Concerns Addressed'],
        ]}/>
        <CheckGroup title="Sign-Out (Before Patient Leaves OT)" color="#059669" items={[
          ['signOutProcedureRecorded','Procedure Recorded'],['signOutSpecimenLabeled','Specimen Labeled'],
          ['signOutEquipmentCounted','Equipment Counted'],['signOutPatientRecoveryAddressed','Recovery Plan Addressed'],
        ]}/>
        <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: ANESTHESIA
═══════════════════════════════════════════════════════════ */
function SecAnesthesia({ admId }) {
  const empty = { anesthesiologist:'', anesthesiaType:'', inductionAgent:'', inductionDose:'', maintenanceAgent:'', maintenanceDose:'', muscleRelaxant:'', muscleRelaxantDose:'', airwayManagement:'', intubationAttempts:'', startTime:'', endTime:'', totalDuration:'', reversal:'', reversalAgent:'', complications:'', remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/anesthesia`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);
  const [editId, setEditId] = useState(null);

  useEffect(() => {
    if (editId) return;
    api.get(`/ot/${admId}/pre-anesthesia`).then(r => {
      const list = Array.isArray(r.data) ? r.data : [r.data].filter(Boolean);
      if (list.length > 0) {
        const p = list[0];
        setForm(f => ({
          ...f,
          anesthesiologist: f.anesthesiologist || p.anesthesiologist || '',
          anesthesiaType: f.anesthesiaType || p.plannedAnesthesiaType || '',
          startTime: f.startTime || localNow(),
        }));
      }
    }).catch(()=>{});
  }, [admId, editId]);

  const startEdit = (r) => { setForm(Object.fromEntries(Object.keys(empty).map(k => [k, r[k]??'']))); setEditId(r.id); };
  const cancelEdit = () => { setForm(empty); setEditId(null); };
  const save = async () => { setSaving(true); try { if (editId) { await api.put(`/ot/anesthesia/${editId}`, form); } else { await api.post(`/ot/${admId}/anesthesia`, form); } load(); setForm(empty); setEditId(null); } finally { setSaving(false); } };

  return (
    <div>
      <SecTitle icon={<Zap size={16}/>} title="Anesthesia Record"/>
      {records.map(r => (
        <RecCard key={r.id} extra={[r.anesthesiaType&&<Badge key="t" label={r.anesthesiaType} color="#7c3aed" bg="#f5f3ff"/>]}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
          <div style={{ flex:1 }}>
          <div style={{ fontWeight:700, marginBottom:6 }}>Anesthesia — {r.anesthesiologist||'—'}</div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'3px 24px', fontSize:13, color:'#374151' }}>
            <span>Type: <b>{r.anesthesiaType||'—'}</b></span>
            <span>Airway: <b>{r.airwayManagement||'—'}</b></span>
            <span>Duration: <b>{r.totalDuration||'—'}</b> min</span>
            <span>Induction Agent: <b>{r.inductionAgent||'—'}</b></span>
            <span>Maintenance: <b>{r.maintenanceAgent||'—'}</b></span>
            <span>Reversal: <b>{r.reversalAgent||'—'}</b></span>
            <span>Regional Technique: <b>{r.regionalTechnique||'—'}</b></span>
            <span>Monitoring: <b>{r.monitoring||'—'}</b></span>
          </div>
          {r.complications && <div style={{ color:'#dc2626', marginTop:6, fontSize:13, fontWeight:600 }}>⚠ Complications: {r.complications}</div>}
          {r.remarks && <div style={{ marginTop:4, fontSize:13, color:'#64748b', fontStyle:'italic' }}>Remarks: {r.remarks}</div>}
          </div>
          <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
            <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
          </div>
          </div>
        </RecCard>
      ))}
      <CollapseForm key={editId??'new'} title={editId?'Edit Anesthesia':'Anesthesia Administration'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        <div style={S.grid3}>
          <Fld label="Anesthesiologist"><input style={S.input} value={form.anesthesiologist} onChange={e=>F('anesthesiologist',e.target.value)}/></Fld>
          <Fld label="Anesthesia Type"><select style={S.select} value={form.anesthesiaType} onChange={e=>F('anesthesiaType',e.target.value)}><option value="">Select…</option><option>GENERAL</option><option>SPINAL</option><option>EPIDURAL</option><option>LOCAL</option><option>REGIONAL</option><option>COMBINED</option><option>SEDATION</option></select></Fld>
          <Fld label="Airway Management"><select style={S.select} value={form.airwayManagement} onChange={e=>F('airwayManagement',e.target.value)}><option value="">Select…</option><option>ETT</option><option>LMA</option><option>MASK</option><option>AWAKE_INTUBATION</option><option>TRACHEOSTOMY</option></select></Fld>
        </div>
        <div style={S.grid4}>
          <Fld label="Start Time"><input type="datetime-local" style={S.input} value={form.startTime} onChange={e=>F('startTime',e.target.value)}/></Fld>
          <Fld label="End Time"><input type="datetime-local" style={S.input} value={form.endTime} onChange={e=>F('endTime',e.target.value)}/></Fld>
          <Fld label="Duration (min)"><input type="number" style={S.input} value={form.totalDuration} onChange={e=>F('totalDuration',e.target.value)}/></Fld>
          <Fld label="Intubation Attempts"><input type="number" style={S.input} value={form.intubationAttempts} onChange={e=>F('intubationAttempts',e.target.value)}/></Fld>
        </div>
        <div style={S.grid3}>
          <Fld label="Induction Agent"><input style={S.input} value={form.inductionAgent} onChange={e=>F('inductionAgent',e.target.value)}/></Fld>
          <Fld label="Induction Dose"><input style={S.input} value={form.inductionDose} onChange={e=>F('inductionDose',e.target.value)}/></Fld>
          <Fld label="Muscle Relaxant"><input style={S.input} value={form.muscleRelaxant} onChange={e=>F('muscleRelaxant',e.target.value)}/></Fld>
        </div>
        <div style={S.grid3}>
          <Fld label="Maintenance Agent"><input style={S.input} value={form.maintenanceAgent} onChange={e=>F('maintenanceAgent',e.target.value)}/></Fld>
          <Fld label="Maintenance Dose"><input style={S.input} value={form.maintenanceDose} onChange={e=>F('maintenanceDose',e.target.value)}/></Fld>
          <Fld label="Reversal Agent"><input style={S.input} value={form.reversalAgent} onChange={e=>F('reversalAgent',e.target.value)}/></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Complications"><textarea style={S.textarea} value={form.complications} onChange={e=>F('complications',e.target.value)}/></Fld>
          <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
        </div>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: SURGICAL PROCEDURE
═══════════════════════════════════════════════════════════ */
function SecProcedure({ admId }) {
  const empty = { surgeon:'', assistantSurgeon:'', scrubNurse:'', circulatingNurse:'', procedureName:'', approach:'', position:'', startTime:'', endTime:'', skinIncisionTime:'', closureTime:'', drainInserted:false, drainDetails:'', packingDone:false, electrocauteryUsed:false, tourniquet:false, tourniquetTime:'', intraOpFindings:'', complications:'', bloodLossMl:'', urineOutputMl:'', fluidIn:'', fluidOut:'', remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const [autoFilled, setAutoFilled] = useState(false);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/procedure`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);
  const [editId, setEditId] = useState(null);

  useEffect(() => {
    if (editId) return;
    // from surgery request
    api.get(`/ot/${admId}/request`).then(r => {
      const list = Array.isArray(r.data) ? r.data : [r.data].filter(Boolean);
      if (list.length > 0) {
        const req = list[0];
        setForm(f => ({
          ...f,
          procedureName: f.procedureName || req.proposedProcedure || '',
          surgeon: f.surgeon || req.surgeonName || '',
        }));
        if (req.proposedProcedure || req.surgeonName) setAutoFilled(true);
      }
    }).catch(()=>{});
    // from booking
    api.get(`/ot/${admId}/booking`).then(r => {
      const list = Array.isArray(r.data) ? r.data : [r.data].filter(Boolean);
      if (list.length > 0) {
        const b = list[0];
        setForm(f => ({
          ...f,
          surgeon: f.surgeon || b.surgeonName || '',
          startTime: f.startTime || localNow(),
        }));
        if (b.surgeonName) setAutoFilled(true);
      }
    }).catch(()=>{});
  }, [admId, editId]);

  const startEdit = (r) => { setAutoFilled(false); setForm(Object.fromEntries(Object.keys(empty).map(k => [k, r[k]??'']))); setEditId(r.id); };
  const cancelEdit = () => { setForm(empty); setEditId(null); setAutoFilled(false); };
  const save = async () => { setSaving(true); try { if (editId) { await api.put(`/ot/procedure/${editId}`, form); } else { await api.post(`/ot/${admId}/procedure`, form); } load(); setForm(empty); setEditId(null); setAutoFilled(false); } finally { setSaving(false); } };

  const checks = [['drainInserted','Drain Inserted'],['packingDone','Packing Done'],['electrocauteryUsed','Electrocautery Used'],['tourniquet','Tourniquet Used']];

  return (
    <div>
      <SecTitle icon={<Scissors size={16}/>} title="Surgical Procedure"/>
      {records.map(r => (
        <RecCard key={r.id}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
          <div style={{ flex:1 }}>
          <div style={{ fontWeight:700, marginBottom:6 }}>{r.procedureName||'Surgical Procedure'} — {r.surgeon||'—'}</div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'3px 24px', fontSize:13, color:'#374151' }}>
            <span>Approach: <b>{r.approach||'—'}</b></span>
            <span>Position: <b>{r.position||'—'}</b></span>
            <span>Blood Loss: <b>{r.bloodLossMl||'—'}</b> ml</span>
            <span>Duration: <b>{r.durationMinutes||'—'}</b> min</span>
            <span>Assistant Surgeon: <b>{r.assistantSurgeon||'—'}</b></span>
            <span>Scrub Nurse: <b>{r.scrubNurse||'—'}</b></span>
            <span>Specimen Sent: <b>{r.specimenSent||'—'}</b></span>
            <span>Drain Inserted: <b>{r.drainInserted ? 'Yes' : 'No'}</b></span>
          </div>
          {r.intraOpFindings && <div style={{ marginTop:6, fontSize:13, color:'#374151' }}>Findings: {r.intraOpFindings}</div>}
          {r.complications && <div style={{ color:'#dc2626', marginTop:4, fontSize:13, fontWeight:600 }}>⚠ Complications: {r.complications}</div>}
          {r.remarks && <div style={{ marginTop:4, fontSize:13, color:'#64748b', fontStyle:'italic' }}>Remarks: {r.remarks}</div>}
          </div>
          <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
            <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
          </div>
          </div>
        </RecCard>
      ))}
      <CollapseForm key={editId??'new'} title={editId?'Edit Surgical Procedure':'Intra-Operative Record'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        {autoFilled && (
          <div style={{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:6, padding:'6px 12px', marginBottom:10, fontSize:12, color:'#166534' }}>
            ✓ Some fields auto-filled from existing records. Review and adjust as needed.
          </div>
        )}
        <div style={S.grid4}>
          <Fld label="Surgeon"><input style={S.input} value={form.surgeon} onChange={e=>F('surgeon',e.target.value)}/></Fld>
          <Fld label="Assistant Surgeon"><input style={S.input} value={form.assistantSurgeon} onChange={e=>F('assistantSurgeon',e.target.value)}/></Fld>
          <Fld label="Scrub Nurse"><input style={S.input} value={form.scrubNurse} onChange={e=>F('scrubNurse',e.target.value)}/></Fld>
          <Fld label="Circulating Nurse"><input style={S.input} value={form.circulatingNurse} onChange={e=>F('circulatingNurse',e.target.value)}/></Fld>
        </div>
        <div style={S.grid3}>
          <Fld label="Procedure Name"><input style={S.input} value={form.procedureName} onChange={e=>F('procedureName',e.target.value)}/></Fld>
          <Fld label="Approach"><input style={S.input} placeholder="Open / Laparoscopic / Endoscopic…" value={form.approach} onChange={e=>F('approach',e.target.value)}/></Fld>
          <Fld label="Patient Position"><select style={S.select} value={form.position} onChange={e=>F('position',e.target.value)}><option value="">Select…</option><option>SUPINE</option><option>PRONE</option><option>LATERAL</option><option>LITHOTOMY</option><option>TRENDELENBURG</option><option>REVERSE_TRENDELENBURG</option><option>SITTING</option></select></Fld>
        </div>
        <div style={S.grid4}>
          <Fld label="Start Time"><input type="datetime-local" style={S.input} value={form.startTime} onChange={e=>F('startTime',e.target.value)}/></Fld>
          <Fld label="Skin Incision"><input type="datetime-local" style={S.input} value={form.skinIncisionTime} onChange={e=>F('skinIncisionTime',e.target.value)}/></Fld>
          <Fld label="Closure Time"><input type="datetime-local" style={S.input} value={form.closureTime} onChange={e=>F('closureTime',e.target.value)}/></Fld>
          <Fld label="End Time"><input type="datetime-local" style={S.input} value={form.endTime} onChange={e=>F('endTime',e.target.value)}/></Fld>
        </div>
        <div style={S.grid4}>
          <Fld label="Blood Loss (ml)"><input type="number" style={S.input} value={form.bloodLossMl} onChange={e=>F('bloodLossMl',e.target.value)}/></Fld>
          <Fld label="Urine Output (ml)"><input type="number" style={S.input} value={form.urineOutputMl} onChange={e=>F('urineOutputMl',e.target.value)}/></Fld>
          <Fld label="Fluid In (ml)"><input type="number" style={S.input} value={form.fluidIn} onChange={e=>F('fluidIn',e.target.value)}/></Fld>
          <Fld label="Fluid Out (ml)"><input type="number" style={S.input} value={form.fluidOut} onChange={e=>F('fluidOut',e.target.value)}/></Fld>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap:8, marginBottom:12 }}>
          {checks.map(([k,l]) => (
            <label key={k} style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, cursor:'pointer' }}>
              <input type="checkbox" checked={form[k]||false} onChange={e=>F(k,e.target.checked)}/> {l}
            </label>
          ))}
        </div>
        {form.tourniquet && <div style={{ marginBottom:12 }}><Fld label="Tourniquet Time (min)"><input type="number" style={S.input} value={form.tourniquetTime} onChange={e=>F('tourniquetTime',e.target.value)}/></Fld></div>}
        {form.drainInserted && <div style={{ marginBottom:12 }}><Fld label="Drain Details"><input style={S.input} value={form.drainDetails} onChange={e=>F('drainDetails',e.target.value)}/></Fld></div>}
        <div style={S.grid2}>
          <Fld label="Intra-Op Findings"><textarea style={S.textarea} value={form.intraOpFindings} onChange={e=>F('intraOpFindings',e.target.value)}/></Fld>
          <Fld label="Complications"><textarea style={S.textarea} value={form.complications} onChange={e=>F('complications',e.target.value)}/></Fld>
        </div>
        <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: IMPLANTS & CONSUMABLES
═══════════════════════════════════════════════════════════ */
function SecImplants({ admId }) {
  const empty = { itemType:'IMPLANT', itemName:'', manufacturer:'', batchNumber:'', quantity:'', unitCost:'', totalCost:'', implantedBy:'', implantSite:'', remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState(null);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/implant-consumable`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);
  const startEdit = (r) => { setForm(Object.fromEntries(Object.keys(empty).map(k => [k, r[k]??'']))); setEditId(r.id); };
  const cancelEdit = () => { setForm(empty); setEditId(null); };
  const save = async () => { setSaving(true); try { if (editId) { await api.put(`/ot/implant-consumable/${editId}`, form); } else { await api.post(`/ot/${admId}/implant-consumable`, form); } load(); setForm(empty); setEditId(null); } finally { setSaving(false); } };
  const del = async (id) => { if (!window.confirm('Delete this item?')) return; await api.delete(`/ot/implant-consumable/${id}`); load(); };

  return (
    <div>
      <SecTitle icon={<Box size={16}/>} title="Implants & Consumables"/>
      <CollapseForm key={editId??'new'} title={editId?'Edit Item':'Add Item'} onSave={save} saving={saving} editId={editId} onCancelEdit={cancelEdit}>
        <div style={S.grid4}>
          <Fld label="Item Type"><select style={S.select} value={form.itemType} onChange={e=>F('itemType',e.target.value)}><option>IMPLANT</option><option>CONSUMABLE</option></select></Fld>
          <Fld label="Item Name"><input style={S.input} value={form.itemName} onChange={e=>F('itemName',e.target.value)}/></Fld>
          <Fld label="Manufacturer"><input style={S.input} value={form.manufacturer} onChange={e=>F('manufacturer',e.target.value)}/></Fld>
          <Fld label="Batch Number"><input style={S.input} value={form.batchNumber} onChange={e=>F('batchNumber',e.target.value)}/></Fld>
        </div>
        <div style={S.grid4}>
          <Fld label="Quantity"><input type="number" style={S.input} value={form.quantity} onChange={e=>F('quantity',e.target.value)}/></Fld>
          <Fld label="Unit Cost (₹)"><input type="number" style={S.input} value={form.unitCost} onChange={e=>F('unitCost',e.target.value)}/></Fld>
          <Fld label="Total Cost (₹)"><input type="number" style={S.input} value={form.totalCost} onChange={e=>F('totalCost',e.target.value)}/></Fld>
          <Fld label="Implant Site"><input style={S.input} value={form.implantSite} onChange={e=>F('implantSite',e.target.value)}/></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Implanted By"><input style={S.input} value={form.implantedBy} onChange={e=>F('implantedBy',e.target.value)}/></Fld>
          <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
        </div>
      </CollapseForm>
      {records.length > 0 && (
        <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, overflow:'hidden', marginBottom:12 }}>
          <table style={{ width:'100%', borderCollapse:'collapse', fontSize:13 }}>
            <thead><tr style={{ background:'#f8fafc', borderBottom:'2px solid #e2e8f0' }}>
              {['Type','Item','Batch','Qty','Cost','By',''].map(h => <th key={h} style={{ padding:'9px 12px', textAlign:'left', color:'#64748b', fontWeight:600, fontSize:11, textTransform:'uppercase' }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {records.map((r,i) => (
                <tr key={r.id} style={{ borderBottom:'1px solid #f1f5f9', background: i%2===0?'#fff':'#fafbfc' }}>
                  <td style={{ padding:'9px 12px' }}><Badge label={r.itemType} color={r.itemType==='IMPLANT'?'#1e3a5f':'#7c3aed'} bg={r.itemType==='IMPLANT'?'#eff6ff':'#f5f3ff'}/></td>
                  <td style={{ padding:'9px 12px', fontWeight:500 }}>{r.itemName||'—'}<br/><span style={{ fontSize:11, color:'#94a3b8' }}>{r.manufacturer}</span></td>
                  <td style={{ padding:'9px 12px' }}>{r.batchNumber||'—'}</td>
                  <td style={{ padding:'9px 12px' }}>{r.quantity||'—'}</td>
                  <td style={{ padding:'9px 12px' }}>₹{r.totalCost||r.unitCost||'—'}</td>
                  <td style={{ padding:'9px 12px' }}>{r.implantedBy||'—'}</td>
                  <td style={{ padding:'9px 12px' }}>
                    <div style={{ display:'flex', gap:6, alignItems:'center' }}>
                      <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:5, padding:'2px 8px', fontSize:11, cursor:'pointer' }}>Edit</RowButton>
                      <RowButton remove onClick={() => del(r.id)} style={{ background:'transparent', border:'none', cursor:'pointer', color:'#ef4444', display:'flex', alignItems:'center' }}><Trash2 size={14}/></RowButton>
                    </div>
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

/* ═══════════════════════════════════════════════════════════
   SEC: RECOVERY (PACU)
═══════════════════════════════════════════════════════════ */
function SecRecovery({ admId }) {
  const empty = { recordedAt:localNow(), bloodPressureSystolic:'', bloodPressureDiastolic:'', pulse:'', respiratoryRate:'', temperature:'', painScore:'', spo2:'', consciousness:'ALERT', drainStatus:'', bleeding:'NONE', aldretteScore:'', recordedBy:'', remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState(null);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/recovery`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);
  const startEdit = (r) => { setForm({ recordedAt:r.recordedAt||localNow(), bloodPressureSystolic:r.bloodPressureSystolic||'', bloodPressureDiastolic:r.bloodPressureDiastolic||'', pulse:r.pulse||'', respiratoryRate:r.respiratoryRate||'', temperature:r.temperature||'', painScore:r.painScore||'', spo2:r.spo2||'', consciousness:r.consciousness||'ALERT', drainStatus:r.drainStatus||'', bleeding:r.bleeding||'NONE', aldretteScore:r.aldretteScore||'', recordedBy:r.recordedBy||'', remarks:r.remarks||'' }); setEditId(r.id); };
  const cancelEdit = () => { setForm({...empty, recordedAt:localNow()}); setEditId(null); };
  const deleteRecord = async (id) => { if (!window.confirm('Delete this recovery record?')) return; await api.delete(`/ot/recovery/${id}`); load(); };
  const save = async () => { setSaving(true); try { if (editId) { await api.put(`/ot/recovery/${editId}`, form); } else { await api.post(`/ot/${admId}/recovery`, form); } load(); setForm({...empty, recordedAt:localNow()}); setEditId(null); } finally { setSaving(false); } };

  return (
    <div>
      <SecTitle icon={<Heart size={16}/>} title="Recovery (PACU)"/>
      {records.map(r => (
        <RecCard key={r.id} extra={[r.consciousness&&<Badge key="c" label={r.consciousness} color="#1e3a5f" bg="#eff6ff"/>,r.aldretteScore!=null&&<Badge key="a" label={`Aldrette: ${r.aldretteScore}`} color={r.aldretteScore>=9?'#059669':'#d97706'} bg={r.aldretteScore>=9?'#f0fdf4':'#fffbeb'}/>].filter(Boolean)}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
          <div style={{ flex:1 }}>
          <div style={{ fontWeight:700, marginBottom:6 }}>PACU Recovery — {fmtDt(r.recordedAt)}</div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'3px 24px', fontSize:13, color:'#374151' }}>
            <span>BP: <b>{r.bloodPressureSystolic||'—'}/{r.bloodPressureDiastolic||'—'}</b> mmHg | Pulse: <b>{r.pulse||'—'}</b> bpm</span>
            <span>SpO2: <b>{r.spo2||'—'}</b>% | RR: <b>{r.respiratoryRate||'—'}</b>/min | Temp: <b>{r.temperature||'—'}</b>°C</span>
            <span>Pain: <b>{r.painScore||'—'}</b>/10 | Aldrette: <b>{r.aldretteScore??'—'}</b>/10</span>
            <span>Consciousness: <b>{r.consciousness||'—'}</b></span>
            <span>Drain: <b>{r.drainStatus||'—'}</b></span>
          </div>
          {r.remarks && <div style={{ marginTop:6, fontSize:13, color:'#64748b', fontStyle:'italic' }}>Remarks: {r.remarks}</div>}
          </div>
          <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
            <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
            <RowButton remove onClick={() => deleteRecord(r.id)} style={{ background:'none', border:'1px solid #fca5a5', color:'#dc2626', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Delete</RowButton>
          </div>
          </div>
        </RecCard>
      ))}
      <CollapseForm key={editId??'new'} title={editId?'Edit Recovery Record':'Add Recovery Record'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        <div style={S.grid4}>
          <Fld label="Recorded At"><input type="datetime-local" style={S.input} value={form.recordedAt} onChange={e=>F('recordedAt',e.target.value)}/></Fld>
          <Fld label="Recorded By"><input style={S.input} value={form.recordedBy} onChange={e=>F('recordedBy',e.target.value)}/></Fld>
          <Fld label="Consciousness"><select style={S.select} value={form.consciousness} onChange={e=>F('consciousness',e.target.value)}><option>ALERT</option><option>VERBAL</option><option>PAIN</option><option>UNRESPONSIVE</option></select></Fld>
          <Fld label="Bleeding"><select style={S.select} value={form.bleeding} onChange={e=>F('bleeding',e.target.value)}><option>NONE</option><option>MINIMAL</option><option>MODERATE</option><option>SEVERE</option></select></Fld>
        </div>
        <div style={S.grid4}>
          <Fld label="BP Systolic"><input type="number" style={S.input} value={form.bloodPressureSystolic} onChange={e=>F('bloodPressureSystolic',e.target.value)}/></Fld>
          <Fld label="BP Diastolic"><input type="number" style={S.input} value={form.bloodPressureDiastolic} onChange={e=>F('bloodPressureDiastolic',e.target.value)}/></Fld>
          <Fld label="Pulse (bpm)"><input type="number" style={S.input} value={form.pulse} onChange={e=>F('pulse',e.target.value)}/></Fld>
          <Fld label="RR (/min)"><input type="number" style={S.input} value={form.respiratoryRate} onChange={e=>F('respiratoryRate',e.target.value)}/></Fld>
        </div>
        <div style={S.grid4}>
          <Fld label="Temp (°C)"><input type="number" style={S.input} step="0.1" value={form.temperature} onChange={e=>F('temperature',e.target.value)}/></Fld>
          <Fld label="SpO2 (%)"><input type="number" style={S.input} value={form.spo2} onChange={e=>F('spo2',e.target.value)}/></Fld>
          <Fld label="Pain Score (0-10)"><input type="number" style={S.input} min="0" max="10" value={form.painScore} onChange={e=>F('painScore',e.target.value)}/></Fld>
          <Fld label="Aldrette Score (0-10)"><input type="number" style={S.input} min="0" max="10" value={form.aldretteScore} onChange={e=>F('aldretteScore',e.target.value)}/></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Drain Status"><input style={S.input} value={form.drainStatus} onChange={e=>F('drainStatus',e.target.value)}/></Fld>
          <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
        </div>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: POST-ANESTHESIA
═══════════════════════════════════════════════════════════ */
function SecPostAnesthesia({ admId }) {
  const empty = { anesthesiologist:'', assessmentTime:localNow(), airwayStatus:'PATENT', consciousnessLevel:'ALERT', painScore:'', nausea:false, vomiting:false, shivering:false, hypotension:false, desaturation:false, complications:'', decision:'FIT_FOR_WARD', remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/post-anesthesia`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);
  const [editId, setEditId] = useState(null);

  useEffect(() => {
    if (editId) return;
    api.get(`/ot/${admId}/anesthesia`).then(r => {
      const list = Array.isArray(r.data) ? r.data : [r.data].filter(Boolean);
      if (list.length > 0) {
        setForm(f => ({
          ...f,
          anesthesiologist: f.anesthesiologist || list[0].anesthesiologist || '',
        }));
      }
    }).catch(()=>{});
  }, [admId, editId]);

  const startEdit = (r) => { setForm(Object.fromEntries(Object.keys(empty).map(k => [k, r[k]??'']))); setEditId(r.id); };
  const cancelEdit = () => { setForm({...empty, assessmentTime:localNow()}); setEditId(null); };
  const save = async () => { setSaving(true); try { if (editId) { await api.put(`/ot/post-anesthesia/${editId}`, form); } else { await api.post(`/ot/${admId}/post-anesthesia`, form); } load(); setForm({...empty, assessmentTime:localNow()}); setEditId(null); } finally { setSaving(false); } };

  const checks = [['nausea','Nausea'],['vomiting','Vomiting'],['shivering','Shivering'],['hypotension','Hypotension'],['desaturation','Desaturation']];

  return (
    <div>
      <SecTitle icon={<Activity size={16}/>} title="Post-Anesthesia Care"/>
      {records.map(r => (
        <RecCard key={r.id} extra={[r.decision&&<Badge key="d" label={r.decision.replace(/_/g,' ')} color={r.decision==='FIT_FOR_WARD'?'#059669':'#dc2626'} bg={r.decision==='FIT_FOR_WARD'?'#f0fdf4':'#fef2f2'}/>].filter(Boolean)}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
          <div style={{ flex:1 }}>
          <div style={{ fontWeight:700, marginBottom:6 }}>Post-Anesthesia — {fmtDt(r.assessmentTime)}</div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'3px 24px', fontSize:13, color:'#374151' }}>
            <span>By: <b>{r.anesthesiologist||'—'}</b></span>
            <span>Airway: <b>{r.airwayStatus||'—'}</b></span>
            <span>Consciousness: <b>{r.consciousnessLevel||'—'}</b></span>
            <span>Pain Score: <b>{r.painScore??'—'}</b>/10</span>
          </div>
          <div style={{ marginTop:6, display:'flex', gap:6, flexWrap:'wrap' }}>
            {[['oxygenRequired','O₂ Required'],['nausea','Nausea'],['shivering','Shivering'],['urinaryRetention','Urinary Retention']].map(([k,l]) => r[k] && <Badge key={k} label={l} color="#d97706" bg="#fffbeb"/>)}
          </div>
          {r.complications && <div style={{ color:'#dc2626', marginTop:6, fontSize:13, fontWeight:600 }}>⚠ Complications: {r.complications}</div>}
          {r.remarks && <div style={{ marginTop:4, fontSize:13, color:'#64748b', fontStyle:'italic' }}>Remarks: {r.remarks}</div>}
          </div>
          <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
            <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
          </div>
          </div>
        </RecCard>
      ))}
      <CollapseForm key={editId??'new'} title={editId?'Edit Post-Anesthesia':'Post-Anesthesia Assessment'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        <div style={S.grid3}>
          <Fld label="Anesthesiologist"><input style={S.input} value={form.anesthesiologist} onChange={e=>F('anesthesiologist',e.target.value)}/></Fld>
          <Fld label="Assessment Time"><input type="datetime-local" style={S.input} value={form.assessmentTime} onChange={e=>F('assessmentTime',e.target.value)}/></Fld>
          <Fld label="Decision"><select style={S.select} value={form.decision} onChange={e=>F('decision',e.target.value)}><option>FIT_FOR_WARD</option><option>FIT_FOR_ICU</option><option>REQUIRES_VENTILATOR</option><option>NEEDS_MONITORING</option></select></Fld>
        </div>
        <div style={S.grid3}>
          <Fld label="Airway Status"><select style={S.select} value={form.airwayStatus} onChange={e=>F('airwayStatus',e.target.value)}><option>PATENT</option><option>MAINTAINED</option><option>PROTECTED</option></select></Fld>
          <Fld label="Consciousness"><select style={S.select} value={form.consciousnessLevel} onChange={e=>F('consciousnessLevel',e.target.value)}><option>ALERT</option><option>DROWSY</option><option>SEDATED</option><option>UNCONSCIOUS</option></select></Fld>
          <Fld label="Pain Score (0-10)"><input type="number" style={S.input} min="0" max="10" value={form.painScore} onChange={e=>F('painScore',e.target.value)}/></Fld>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr 1fr', gap:8, marginBottom:12 }}>
          {checks.map(([k,l]) => (
            <label key={k} style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, cursor:'pointer' }}>
              <input type="checkbox" checked={form[k]||false} onChange={e=>F(k,e.target.checked)}/> {l}
            </label>
          ))}
        </div>
        <div style={S.grid2}>
          <Fld label="Complications"><textarea style={S.textarea} value={form.complications} onChange={e=>F('complications',e.target.value)}/></Fld>
          <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
        </div>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: RETURN TRANSFER
═══════════════════════════════════════════════════════════ */
function SecReturn({ admId }) {
  const empty = { destination:'WARD', destinationDetail:'', transferTime:localNow(), transferredBy:'', receivedBy:'', patientCondition:'STABLE', remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/return-transfer`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);
  const [editId, setEditId] = useState(null);
  const startEdit = (r) => { setForm(Object.fromEntries(Object.keys(empty).map(k => [k, r[k]??'']))); setEditId(r.id); };
  const cancelEdit = () => { setForm({...empty, transferTime:localNow()}); setEditId(null); };
  const save = async () => { setSaving(true); try { if (editId) { await api.put(`/ot/return-transfer/${editId}`, form); } else { await api.post(`/ot/${admId}/return-transfer`, form); } load(); setForm({...empty, transferTime:localNow()}); setEditId(null); } finally { setSaving(false); } };

  return (
    <div>
      <SecTitle icon={<ArrowLeft size={16}/>} title="Return Transfer from OT"/>
      {records.map(r => (
        <RecCard key={r.id} extra={[r.destination&&<Badge key="d" label={r.destination} color="#1e3a5f" bg="#eff6ff"/>,r.patientCondition&&<Badge key="c" label={r.patientCondition} color={r.patientCondition==='STABLE'?'#059669':'#dc2626'} bg={r.patientCondition==='STABLE'?'#f0fdf4':'#fef2f2'}/>].filter(Boolean)}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
          <div style={{ flex:1 }}>
          <div style={{ fontWeight:700, marginBottom:6 }}>Return Transfer — {fmtDt(r.transferTime)}</div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'3px 24px', fontSize:13, color:'#374151' }}>
            <span>Destination: <b>{r.destinationDetail||r.destination||'—'}</b></span>
            <span>Condition: <b>{r.patientCondition||'—'}</b></span>
            <span>Transferred By: <b>{r.transferredBy||'—'}</b></span>
            <span>Received By: <b>{r.receivedBy||'—'}</b></span>
          </div>
          {r.remarks && <div style={{ marginTop:6, fontSize:13, color:'#64748b', fontStyle:'italic' }}>Remarks: {r.remarks}</div>}
          </div>
          <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
            <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
          </div>
          </div>
        </RecCard>
      ))}
      <CollapseForm key={editId??'new'} title={editId?'Edit Return Transfer':'Return Transfer Record'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        <div style={S.grid3}>
          <Fld label="Destination"><select style={S.select} value={form.destination} onChange={e=>F('destination',e.target.value)}><option>WARD</option><option>ICU</option><option>NICU</option><option>PICU</option><option>STEP_DOWN_UNIT</option><option>HDU</option></select></Fld>
          <Fld label="Destination Detail (Ward/Bed)"><input style={S.input} value={form.destinationDetail} onChange={e=>F('destinationDetail',e.target.value)}/></Fld>
          <Fld label="Transfer Time"><input type="datetime-local" style={S.input} value={form.transferTime} onChange={e=>F('transferTime',e.target.value)}/></Fld>
        </div>
        <div style={S.grid3}>
          <Fld label="Transferred By"><input style={S.input} value={form.transferredBy} onChange={e=>F('transferredBy',e.target.value)}/></Fld>
          <Fld label="Received By"><input style={S.input} value={form.receivedBy} onChange={e=>F('receivedBy',e.target.value)}/></Fld>
          <Fld label="Patient Condition"><select style={S.select} value={form.patientCondition} onChange={e=>F('patientCondition',e.target.value)}><option>STABLE</option><option>CRITICAL</option><option>GUARDED</option></select></Fld>
        </div>
        <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: OPERATIVE NOTES
═══════════════════════════════════════════════════════════ */
function SecOpNote({ admId }) {
  const empty = { completedBy:'', completedAt:localNow(), operationNote:'', findings:'', procedurePerformed:'', complications:'', bloodLossMl:'', specimenDetails:'', postOpOrders:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const [autoFilled, setAutoFilled] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPanel, setAiPanel] = useState(null);
  const F = (k,v) => setForm(f=>({...f,[k]:v}));
  const load = useCallback(() => api.get(`/ot/${admId}/operative-note`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);
  const [editId, setEditId] = useState(null);

  useEffect(() => {
    if (editId) return;
    api.get(`/ot/${admId}/procedure`).then(r => {
      const list = Array.isArray(r.data) ? r.data : [r.data].filter(Boolean);
      if (list.length > 0) {
        const p = list[0];
        setForm(f => ({
          ...f,
          completedBy: f.completedBy || p.surgeon || p.primarySurgeon || '',
          bloodLossMl: f.bloodLossMl || p.bloodLossMl || '',
          procedurePerformed: f.procedurePerformed || p.procedureName || '',
          findings: f.findings || p.intraOpFindings || '',
          completedAt: f.completedAt || localNow(),
        }));
        if (p.surgeon || p.procedureName || p.intraOpFindings) setAutoFilled(true);
      }
    }).catch(()=>{});
  }, [admId, editId]);

  const runAi = async () => {
    setAiLoading(true);
    setAiPanel(null);
    try {
      const prompt = `Generate a formal operative note for the medical record:
- Surgeon: ${form.completedBy||'N/A'}
- Procedure: ${form.procedurePerformed||'N/A'}
- Operative Findings: ${form.findings||'N/A'}
- Blood Loss: ${form.bloodLossMl||'N/A'} ml
- Specimen Details: ${form.specimenDetails||'N/A'}
- Complications: ${form.complications||'None'}
Write a professional 4-5 sentence operative note narrative suitable for a hospital medical record.`;
      const r = await api.post('/ai/suggest', { prompt });
      setAiPanel(r.data?.text || r.data?.suggestion || '');
    } catch { setAiPanel('AI suggestion unavailable. Please try again.'); }
    finally { setAiLoading(false); }
  };
  const applyAi = () => { F('operationNote', aiPanel); setAiPanel(null); };

  const startEdit = (r) => { setAutoFilled(false); setAiPanel(null); setForm(Object.fromEntries(Object.keys(empty).map(k => [k, r[k]??'']))); setEditId(r.id); };
  const cancelEdit = () => { setForm({...empty, completedAt:localNow()}); setEditId(null); setAutoFilled(false); setAiPanel(null); };
  const save = async () => { setSaving(true); try { if (editId) { await api.put(`/ot/operative-note/${editId}`, form); } else { await api.post(`/ot/${admId}/operative-note`, form); } load(); setForm({...empty, completedAt:localNow()}); setEditId(null); setAutoFilled(false); setAiPanel(null); } finally { setSaving(false); } };

  return (
    <div>
      <SecTitle icon={<FileText size={16}/>} title="Operative Notes"/>
      {records.map(r => (
        <RecCard key={r.id}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
          <div style={{ flex:1 }}>
          <div style={{ fontWeight:700, marginBottom:4 }}>Op Note — {fmtDt(r.completedAt)}</div>
          <div>By: {r.completedBy||'—'} | Blood Loss: {r.bloodLossMl||'—'} ml</div>
          {r.procedurePerformed && <div style={{ marginTop:6, color:'#334155' }}><span style={{ fontWeight:600 }}>Procedure:</span> {r.procedurePerformed}</div>}
          {r.findings && <div style={{ marginTop:4, color:'#334155' }}><span style={{ fontWeight:600 }}>Findings:</span> {r.findings}</div>}
          {r.postOpOrders && <div style={{ marginTop:4, color:'#334155' }}><span style={{ fontWeight:600 }}>Post-Op Orders:</span> {r.postOpOrders}</div>}
          </div>
          <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
            <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
          </div>
          </div>
        </RecCard>
      ))}
      {aiPanel && (
        <div style={{ background:'#f5f3ff', border:'2px solid #c4b5fd', borderRadius:8, padding:12, marginBottom:10, position:'sticky', top:0, zIndex:10 }}>
          <div style={{ fontSize:11, fontWeight:700, color:'#7c3aed', marginBottom:6 }}>✦ AI OPERATIVE NOTE — Review before using</div>
          <div style={{ fontSize:13, color:'#4c1d95', lineHeight:1.6, whiteSpace:'pre-wrap' }}>{aiPanel}</div>
          <div style={{ marginTop:8, display:'flex', gap:8 }}>
            <button onClick={applyAi} style={{ background:'#7c3aed', color:'#fff', border:'none', borderRadius:6, padding:'5px 14px', fontSize:12, fontWeight:600, cursor:'pointer' }}>Use this ↓ (fills Narrative)</button>
            <button onClick={() => setAiPanel(null)} style={{ background:'none', border:'1px solid #c4b5fd', color:'#7c3aed', borderRadius:6, padding:'5px 14px', fontSize:12, cursor:'pointer' }}>Discard</button>
          </div>
        </div>
      )}
      <CollapseForm key={editId??'new'} title={editId?'Edit Operative Note':'Operative Note'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        {autoFilled && (
          <div style={{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:6, padding:'6px 12px', marginBottom:10, fontSize:12, color:'#166534' }}>
            ✓ Some fields auto-filled from existing records. Review and adjust as needed.
          </div>
        )}
        <div style={S.grid3}>
          <Fld label="Completed By (Surgeon)"><input style={S.input} value={form.completedBy} onChange={e=>F('completedBy',e.target.value)}/></Fld>
          <Fld label="Completed At"><input type="datetime-local" style={S.input} value={form.completedAt} onChange={e=>F('completedAt',e.target.value)}/></Fld>
          <Fld label="Blood Loss (ml)"><input type="number" style={S.input} value={form.bloodLossMl} onChange={e=>F('bloodLossMl',e.target.value)}/></Fld>
        </div>
        <div style={{ marginBottom:12 }}>
          <Fld label="Procedure Performed"><textarea style={{ ...S.textarea, minHeight:72 }} value={form.procedurePerformed} onChange={e=>F('procedurePerformed',e.target.value)}/></Fld>
        </div>
        <div style={S.grid2}>
          <Fld label="Operative Findings"><textarea style={{ ...S.textarea, minHeight:80 }} value={form.findings} onChange={e=>F('findings',e.target.value)}/></Fld>
          <div>
            <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:8 }}>
              <label style={S.label}>OPERATION NOTES (NARRATIVE)</label>
              <AiBtn label="AI Generate Note" onClick={runAi} loading={aiLoading}/>
            </div>
            <textarea style={{ ...S.textarea, minHeight:80 }} value={form.operationNote} onChange={e=>F('operationNote',e.target.value)}/>
          </div>
        </div>
        <div style={S.grid2}>
          <Fld label="Complications"><textarea style={S.textarea} value={form.complications} onChange={e=>F('complications',e.target.value)}/></Fld>
          <Fld label="Specimen Details"><textarea style={S.textarea} value={form.specimenDetails} onChange={e=>F('specimenDetails',e.target.value)}/></Fld>
        </div>
        <Fld label="Post-Op Orders"><textarea style={{ ...S.textarea, minHeight:72 }} value={form.postOpOrders} onChange={e=>F('postOpOrders',e.target.value)}/></Fld>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SEC: OT BILLING
═══════════════════════════════════════════════════════════ */
function SecBilling({ admId }) {
  const today = isoDate();
  const empty = { billingDate: today, otCharges:'', surgeonCharges:'', anesthesiologistCharges:'', consumableCharges:'', implantCharges:'', nursingCharges:'', miscCharges:'', totalAmount:'', paymentStatus:'PENDING', billedBy:'', remarks:'' };
  const [form, setForm] = useState(empty);
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);
  const F = (k,v) => setForm(f => { const n = {...f,[k]:v}; n.totalAmount = autoTotal(n); return n; });
  const load = useCallback(() => api.get(`/ot/${admId}/billing`).then(r => setRecords(Array.isArray(r.data)?r.data:[r.data].filter(Boolean))).catch(()=>{}), [admId]);
  useEffect(() => { load(); }, [load]);

  const autoTotal = (f) => {
    const sum = ['otCharges','surgeonCharges','anesthesiologistCharges','consumableCharges','implantCharges','nursingCharges','miscCharges']
      .reduce((acc, k) => acc + (parseFloat(f[k])||0), 0);
    return sum > 0 ? sum.toFixed(2) : '';
  };

  const [editId, setEditId] = useState(null);
  const startEdit = (r) => { setForm({ billingDate:r.billingDate||isoDate(), otCharges:r.otCharges||'', surgeonCharges:r.surgeonCharges||'', anesthesiologistCharges:r.anesthesiologistCharges||'', consumableCharges:r.consumableCharges||'', implantCharges:r.implantCharges||'', nursingCharges:r.nursingCharges||'', miscCharges:r.miscCharges||'', totalAmount:r.totalAmount||'', paymentStatus:r.paymentStatus||'PENDING', billedBy:r.billedBy||'', remarks:r.remarks||'' }); setEditId(r.id); };
  const cancelEdit = () => { setForm(empty); setEditId(null); };
  const save = async () => {
    setSaving(true);
    try { if (editId) { await api.put(`/ot/billing/${editId}`, form); } else { await api.post(`/ot/${admId}/billing`, form); } load(); setForm(empty); setEditId(null); }
    finally { setSaving(false); }
  };

  const statusColor = s => ({ PENDING:'#d97706', PARTIAL:'#7c3aed', PAID:'#059669', WAIVED:'#64748b' }[s]||'#94a3b8');
  const statusBg   = s => ({ PENDING:'#fffbeb', PARTIAL:'#f5f3ff', PAID:'#f0fdf4', WAIVED:'#f8fafc' }[s]||'#f1f5f9');

  return (
    <div>
      <SecTitle icon={<Receipt size={16}/>} title="OT Billing & Charges"/>
      {records.map(r => {
        const breakdown = [
          ['OT', r.otCharges], ['Surgeon', r.surgeonCharges], ['Anest.', r.anesthesiologistCharges],
          ['Nursing', r.nursingCharges], ['Consumables', r.consumableCharges], ['Implants', r.implantCharges], ['Misc', r.miscCharges]
        ].filter(([,v]) => v);
        return (
          <RecCard key={r.id} extra={[<Badge key="s" label={r.paymentStatus} color={statusColor(r.paymentStatus)} bg={statusBg(r.paymentStatus)}/>]}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
              <div>
                <div style={{ fontWeight:700, marginBottom:4 }}>OT Bill — {fmtD(r.billingDate)}</div>
                <div>Billed by: {r.billedBy||'—'}</div>
                <div style={{ marginTop:6, display:'flex', gap:6, flexWrap:'wrap' }}>
                  {breakdown.map(([l,v]) => <span key={l} style={{ fontSize:11, color:'#64748b', background:'#f1f5f9', borderRadius:4, padding:'2px 6px' }}>{l}: ₹{v}</span>)}
                </div>
              </div>
              <div style={{ fontSize:22, fontWeight:800, color:'#1e3a5f', textAlign:'right' }}>₹{r.totalAmount||'—'}</div>
            </div>
            <div style={{ display:'flex', gap:6, flexShrink:0, marginLeft:12 }}>
              <RowButton onClick={() => startEdit(r)} style={{ background:'none', border:'1px solid #bfdbfe', color:'#1e3a5f', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Edit</RowButton>
            </div>
          </RecCard>
        );
      })}
      <CollapseForm key={editId??'new'} title={editId?'Edit OT Bill':'Generate OT Bill'} onSave={save} saving={saving} defaultOpen={editId!==null||records.length===0} editId={editId} onCancelEdit={cancelEdit}>
        <div style={S.grid3}>
          <Fld label="Billing Date"><input type="date" style={S.input} value={form.billingDate} onChange={e=>F('billingDate',e.target.value)}/></Fld>
          <Fld label="Billed By"><input style={S.input} value={form.billedBy} onChange={e=>F('billedBy',e.target.value)}/></Fld>
          <Fld label="Payment Status"><select style={S.select} value={form.paymentStatus} onChange={e=>F('paymentStatus',e.target.value)}><option>PENDING</option><option>PARTIAL</option><option>PAID</option><option>WAIVED</option></select></Fld>
        </div>
        <div style={S.grid4}>
          <Fld label="OT Charges (₹)"><input type="number" style={S.input} value={form.otCharges} onChange={e=>F('otCharges',e.target.value)}/></Fld>
          <Fld label="Surgeon Charges (₹)"><input type="number" style={S.input} value={form.surgeonCharges} onChange={e=>F('surgeonCharges',e.target.value)}/></Fld>
          <Fld label="Anesthesiologist (₹)"><input type="number" style={S.input} value={form.anesthesiologistCharges} onChange={e=>F('anesthesiologistCharges',e.target.value)}/></Fld>
          <Fld label="Nursing Charges (₹)"><input type="number" style={S.input} value={form.nursingCharges} onChange={e=>F('nursingCharges',e.target.value)}/></Fld>
        </div>
        <div style={S.grid3}>
          <Fld label="Consumables (₹)"><input type="number" style={S.input} value={form.consumableCharges} onChange={e=>F('consumableCharges',e.target.value)}/></Fld>
          <Fld label="Implants (₹)"><input type="number" style={S.input} value={form.implantCharges} onChange={e=>F('implantCharges',e.target.value)}/></Fld>
          <Fld label="Miscellaneous (₹)"><input type="number" style={S.input} value={form.miscCharges} onChange={e=>F('miscCharges',e.target.value)}/></Fld>
        </div>
        <div style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:8, padding:'12px 16px', marginBottom:12, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <span style={{ fontSize:14, fontWeight:600, color:'#1e3a5f' }}>Total Amount</span>
          <span style={{ fontSize:20, fontWeight:800, color:'#1e3a5f' }}>₹ {form.totalAmount || '0.00'}</span>
        </div>
        <Fld label="Remarks"><textarea style={S.textarea} value={form.remarks} onChange={e=>F('remarks',e.target.value)}/></Fld>
      </CollapseForm>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   ROOT EXPORT
═══════════════════════════════════════════════════════════ */
export default function OT() {
  const [view, setView] = useState('list');
  const [admission, setAdmission] = useState(null);

  const openChart = (adm) => { setAdmission(adm); setView('chart'); };
  const backToList = () => { setAdmission(null); setView('list'); };

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' }}>
      {view === 'list'  && <OtList onOpen={openChart}/>}
      {view === 'chart' && <OtChart admission={admission} onBack={backToList}/>}
    </div>
  );
}
