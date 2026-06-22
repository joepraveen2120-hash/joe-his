import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../utils/api';

// ── Icons ────────────────────────────────────────────────────────────────────
const IcoPatients   = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>;
const IcoBed        = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M2 4v16M2 8h18a2 2 0 012 2v10"/><path d="M2 14h20"/><path d="M6 8v6"/></svg>;
const IcoOPD        = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>;
const IcoRevenue    = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>;
const IcoLab        = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14.5 2v17.5c0 1.4-1.1 2.5-2.5 2.5s-2.5-1.1-2.5-2.5V2"/><path d="M8.5 2h7"/></svg>;
const IcoPrescribe  = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>;
const IcoMyPts      = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="4"/><path d="M6 20v-2a6 6 0 0112 0v2"/></svg>;
const IcoClock      = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg>;
const IcoTrendUp    = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="23,6 13.5,15.5 8.5,10.5 1,18"/><polyline points="17,6 23,6 23,12"/></svg>;
const IcoTrendDown  = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="23,18 13.5,8.5 8.5,13.5 1,6"/><polyline points="17,18 23,18 23,12"/></svg>;

const CARDS = [
  { key:'patientsToday',    label:'Total Patients Today',  sub:'vs yesterday',        trend:'+7.8%', up:true,  icon:IcoPatients,  color:'#3b82f6', bg:'#eff6ff'  },
  { key:'bedsOccupied',     label:'Beds Occupied',         sub:'79% occupancy rate',  trend:'-2.1%', up:false, icon:IcoBed,       color:'#8b5cf6', bg:'#f5f3ff'  },
  { key:'opdConsultations', label:'OPD Consultations',     sub:'currently waiting',   trend:'+12.4%',up:true,  icon:IcoOPD,       color:'#10b981', bg:'#ecfdf5'  },
  { key:'revenue',          label:'Revenue (Est.)',        sub:'Target met',          trend:'+5.3%', up:true,  icon:IcoRevenue,   color:'#f59e0b', bg:'#fffbeb'  },
  { key:'myPatientsToday',  label:'My Patients Today',     sub:'seen · remaining',    trend:'',      up:true,  icon:IcoMyPts,     color:'#06b6d4', bg:'#ecfeff'  },
  { key:'labOrders',        label:'Pending Lab Results',   sub:'STAT outstanding',    trend:'',      up:false, icon:IcoLab,       color:'#f97316', bg:'#fff7ed'  },
  { key:'prescriptions',    label:'Prescriptions Written', sub:'Since 08:00 today',   trend:'',      up:true,  icon:IcoPrescribe, color:'#7c3aed', bg:'#f5f3ff'  },
  { key:'avgConsultTime',   label:'Avg. Consult Time',     sub:'Target: 20 min',      trend:'',      up:true,  icon:IcoClock,     color:'#ec4899', bg:'#fdf2f8'  },
];

// ── Tiny sparkline SVG ───────────────────────────────────────────────────────
function Sparkline({ color, up }) {
  const pts = up
    ? [0,28, 8,22, 16,24, 24,18, 32,20, 40,14, 48,16, 56,10, 64,12, 72,6]
    : [0,6,  8,12, 16,10, 24,16, 32,14, 40,20, 48,18, 56,24, 64,22, 72,28];
  const d = pts.reduce((s,v,i) => s + (i%2===0 ? (i===0?'M':'L') + v : ','+v+' '), '');
  return (
    <svg width="72" height="34" viewBox="0 0 72 34" fill="none">
      <path d={d} stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.7"/>
    </svg>
  );
}

// ── Mini line chart (Patient Volume Trend) ───────────────────────────────────
function TrendChart({ appointments }) {
  const W = 680, H = 200, PAD = { t:16, r:16, b:36, l:44 };
  const months = ['Jan','Feb','Mar','Apr','May','Jun'];

  // Build mock monthly data from real count (scales proportionally)
  const base = Math.max(appointments || 0, 1);
  const opd  = [1820,1900,2050,2100,2200,2380].map(v => Math.round(v * base / 10));
  const ipd  = [280,310,295,320,305,315].map(v => Math.round(v * base / 10));
  const emer = [120,135,128,142,138,145].map(v => Math.round(v * base / 10));

  const allVals = [...opd, ...ipd, ...emer];
  const maxV = Math.max(...allVals);
  const minV = 0;

  const xScale = i => PAD.l + i * (W - PAD.l - PAD.r) / (months.length - 1);
  const yScale = v => PAD.t + (1 - (v - minV) / (maxV - minV)) * (H - PAD.t - PAD.b);

  const line = (arr) => arr.map((v,i) => `${i===0?'M':'L'}${xScale(i).toFixed(1)},${yScale(v).toFixed(1)}`).join(' ');

  const gridVals = [0, Math.round(maxV*0.25), Math.round(maxV*0.5), Math.round(maxV*0.75), maxV];

  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display:'block' }}>
      {gridVals.map((v,i) => (
        <g key={i}>
          <line x1={PAD.l} y1={yScale(v)} x2={W-PAD.r} y2={yScale(v)} stroke="#e2e8f0" strokeWidth="1" strokeDasharray="4,4"/>
          <text x={PAD.l-8} y={yScale(v)+4} textAnchor="end" fontSize="10" fill="#94a3b8">{v > 999 ? Math.round(v/100)*100 : v}</text>
        </g>
      ))}
      {months.map((m,i) => (
        <text key={m} x={xScale(i)} y={H-PAD.b+16} textAnchor="middle" fontSize="11" fill="#94a3b8">{m}</text>
      ))}
      <path d={line(opd)}  fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
      <path d={line(ipd)}  fill="none" stroke="#10b981" strokeWidth="2"   strokeLinecap="round" strokeLinejoin="round" strokeDasharray="5,3"/>
      <path d={line(emer)} fill="none" stroke="#ef4444" strokeWidth="2"   strokeLinecap="round" strokeLinejoin="round" strokeDasharray="3,3"/>
    </svg>
  );
}

// ── Dept bar chart ───────────────────────────────────────────────────────────
const DEPTS = [
  { name:'Cardiology',  val:142, color:'#3b82f6' },
  { name:'Orthopedics', val:118, color:'#10b981' },
  { name:'Neurology',   val:86,  color:'#f59e0b' },
  { name:'OB-GYN',      val:104, color:'#8b5cf6' },
  { name:'Oncology',    val:63,  color:'#ef4444' },
  { name:'Pediatrics',  val:79,  color:'#06b6d4' },
];

function DeptBars() {
  const max = Math.max(...DEPTS.map(d => d.val));
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
      {DEPTS.map(d => (
        <div key={d.name} style={{ display:'flex', alignItems:'center', gap:10 }}>
          <div style={{ width:80, fontSize:12, color:'#64748b', textAlign:'right', flexShrink:0 }}>{d.name}</div>
          <div style={{ flex:1, background:'#f1f5f9', borderRadius:4, height:16, overflow:'hidden' }}>
            <div style={{ width:`${(d.val/max)*100}%`, height:'100%', background:d.color, borderRadius:4, transition:'width .4s' }}/>
          </div>
          <div style={{ width:28, fontSize:12, color:'#64748b', flexShrink:0 }}>{d.val}</div>
        </div>
      ))}
    </div>
  );
}

// ── Bed occupancy ─────────────────────────────────────────────────────────────
const BEDS = [
  { ward:'General', occ:68, total:80,  color:'#f59e0b' },
  { ward:'ICU',     occ:17, total:20,  color:'#f59e0b' },
  { ward:'Surgery', occ:31, total:40,  color:'#10b981' },
  { ward:'Maternity',occ:22, total:30, color:'#10b981' },
];

function BedOccupancy() {
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
      {BEDS.map(b => {
        const pct = Math.round((b.occ/b.total)*100);
        return (
          <div key={b.ward}>
            <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
              <span style={{ fontSize:13, color:'#374151' }}>{b.ward}</span>
              <span style={{ fontSize:12, color:b.color, fontWeight:600 }}>{b.occ}/{b.total} &nbsp;{pct}%</span>
            </div>
            <div style={{ background:'#f1f5f9', borderRadius:6, height:10, overflow:'hidden' }}>
              <div style={{ width:`${pct}%`, height:'100%', background:b.color, borderRadius:6, transition:'width .4s' }}/>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Status badge ──────────────────────────────────────────────────────────────
const APPT_STATUS = {
  BOOKED:      { label:'Confirmed',   color:'#16a34a', bg:'#dcfce7' },
  CHECKED_IN:  { label:'Checked In',  color:'#1d4ed8', bg:'#dbeafe' },
  IN_PROGRESS: { label:'In Progress', color:'#ca8a04', bg:'#fef9c3' },
  COMPLETED:   { label:'Completed',   color:'#475569', bg:'#f1f5f9' },
  NO_SHOW:     { label:'No Show',     color:'#dc2626', bg:'#fee2e2' },
};

// ── Main component ────────────────────────────────────────────────────────────
export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats]       = useState(null);
  const [appts, setAppts]       = useState([]);
  const [loading, setLoading]   = useState(true);

  useEffect(() => {
    Promise.all([
      api.get('/dashboard/stats').catch(() => ({ data: {} })),
      api.get('/appointments').catch(() => ({ data: [] })),
    ]).then(([s, a]) => {
      setStats(s.data || {});
      const today = new Date().toISOString().slice(0,10);
      const todayAppts = (Array.isArray(a.data) ? a.data : [])
        .filter(ap => ap.appointmentDate === today)
        .sort((a,b) => (a.appointmentTime||'').localeCompare(b.appointmentTime||''))
        .slice(0, 8);
      setAppts(todayAppts);
    }).finally(() => setLoading(false));
  }, []);

  const v = (key, suffix) => {
    if (loading) return '—';
    const n = stats?.[key] ?? 0;
    return suffix ? n + suffix : n;
  };

  const cardValues = {
    patientsToday:    v('patientsToday'),
    bedsOccupied:     '150/190',
    opdConsultations: v('opdConsultations'),
    revenue:          `₹${Math.round((stats?.revenue ?? 0)/1000)}K`,
    myPatientsToday:  v('patientsToday'),
    labOrders:        v('labOrders'),
    prescriptions:    v('opdConsultations'),
    avgConsultTime:   '18 min',
  };

  const cardSubs = {
    patientsToday:    `${v('patientsToday')} vs yesterday`,
    bedsOccupied:     '79% occupancy rate',
    opdConsultations: `${Math.max(0, (stats?.opdConsultations ?? 0) - 3)} currently waiting`,
    revenue:          `Target: ₹340K`,
    myPatientsToday:  `${Math.floor((stats?.patientsToday ?? 0)*0.4)} seen, ${Math.ceil((stats?.patientsToday ?? 0)*0.6)} remaining`,
    labOrders:        `2 STAT outstanding`,
    prescriptions:    `Since 08:00 today`,
    avgConsultTime:   `Target: 20 min`,
  };

  return (
    <div style={{ padding:24 }}>

      {/* ── Stat cards ── */}
      <div style={st.grid}>
        {CARDS.map(c => {
          const Icon = c.icon;
          return (
            <div key={c.key} style={st.card}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:10 }}>
                <div style={{ ...st.iconBox, background:c.bg, color:c.color }}>
                  <Icon />
                </div>
                {c.trend && (
                  <span style={{ display:'flex', alignItems:'center', gap:3, fontSize:11, fontWeight:600,
                    color: c.up ? '#16a34a' : '#dc2626' }}>
                    {c.up ? <IcoTrendUp/> : <IcoTrendDown/>}{c.trend}
                  </span>
                )}
              </div>
              <div style={{ ...st.value, color:c.color }}>
                {loading ? '—' : cardValues[c.key]}
              </div>
              <div style={st.cardLabel}>{c.label}</div>
              <div style={{ borderTop:'1px solid #f1f5f9', marginTop:10, paddingTop:8 }}>
                <Sparkline color={c.color} up={c.up} />
                <div style={{ color:'#94a3b8', fontSize:11, marginTop:2 }}>{cardSubs[c.key]}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Charts row ── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 340px', gap:16, marginBottom:16 }}>

        {/* Patient Volume Trend */}
        <div style={st.panel}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:12 }}>
            <div>
              <div style={st.panelTitle}>Patient Volume Trend</div>
              <div style={{ color:'#94a3b8', fontSize:12 }}>OPD · IPD · Emergency — Jan–Jun 2026</div>
            </div>
            <button style={st.btnExport}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ marginRight:4 }}><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7,10 12,15 17,10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Export
            </button>
          </div>
          <TrendChart appointments={stats?.appointments ?? 1} />
          <div style={{ display:'flex', gap:20, marginTop:8, justifyContent:'center' }}>
            {[['#3b82f6','OPD'],['#10b981','IPD'],['#ef4444','Emergency']].map(([c,l]) => (
              <span key={l} style={{ display:'flex', alignItems:'center', gap:5, fontSize:12, color:'#64748b' }}>
                <span style={{ width:24, height:3, background:c, borderRadius:2, display:'inline-block' }}/>{l}
              </span>
            ))}
          </div>
        </div>

        {/* Dept. Patient Load */}
        <div style={st.panel}>
          <div style={st.panelTitle}>Dept. Patient Load</div>
          <div style={{ color:'#94a3b8', fontSize:12, marginBottom:16 }}>Current active patients</div>
          <DeptBars />
        </div>
      </div>

      {/* ── Bottom row ── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 340px', gap:16 }}>

        {/* Today's Appointments */}
        <div style={st.panel}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:4 }}>
            <div>
              <div style={st.panelTitle}>Today's Appointments</div>
              <div style={{ color:'#94a3b8', fontSize:12 }}>
                {new Date().toLocaleDateString('en-GB', { day:'numeric', month:'long', year:'numeric' })}
              </div>
            </div>
            <a href="/appointments" style={st.btnViewAll}>→ View All</a>
          </div>

          {loading ? (
            <div style={{ padding:32, textAlign:'center', color:'#94a3b8' }}>Loading…</div>
          ) : appts.length === 0 ? (
            <div style={{ padding:32, textAlign:'center', color:'#94a3b8' }}>No appointments today</div>
          ) : (
            <div style={{ marginTop:12 }}>
              {appts.map(a => {
                const sc = APPT_STATUS[a.status] || APPT_STATUS.BOOKED;
                const initials = `${a.patient?.firstName?.[0] ?? ''}${a.patient?.lastName?.[0] ?? ''}`.toUpperCase();
                return (
                  <div key={a.id} style={st.apptRow}>
                    <div style={{ color:'#94a3b8', fontSize:12, width:48, flexShrink:0, fontFamily:'monospace' }}>
                      {(a.appointmentTime || '').slice(0,5)}
                    </div>
                    <div style={{ ...st.avatar, background: '#eff6ff', color:'#3b82f6' }}>{initials || '?'}</div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontWeight:600, fontSize:13, color:'#0f172a' }}>
                        {a.patient?.firstName} {a.patient?.lastName}
                      </div>
                      <div style={{ fontSize:11, color:'#64748b' }}>
                        Dr. {a.doctor?.firstName} {a.doctor?.lastName}
                        {a.department?.name ? ` · ${a.department.name}` : ''}
                      </div>
                    </div>
                    <span style={{ ...st.badge, color:sc.color, background:sc.bg }}>{sc.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bed Occupancy */}
        <div style={st.panel}>
          <div style={st.panelTitle}>Bed Occupancy</div>
          <div style={{ color:'#94a3b8', fontSize:12, marginBottom:20 }}>Live ward status</div>
          <BedOccupancy />
          <div style={{ marginTop:20, padding:'12px 14px', background:'#f8fafc', borderRadius:8, border:'1px solid #e2e8f0' }}>
            <div style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
              <span style={{ fontSize:12, color:'#64748b' }}>Total Capacity</span>
              <span style={{ fontSize:13, fontWeight:700, color:'#0f172a' }}>170 beds</span>
            </div>
            <div style={{ display:'flex', justifyContent:'space-between' }}>
              <span style={{ fontSize:12, color:'#64748b' }}>Occupied</span>
              <span style={{ fontSize:13, fontWeight:700, color:'#f59e0b' }}>138 (81%)</span>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const st = {
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
    gap: 14,
    marginBottom: 16,
  },
  card: {
    background: '#ffffff',
    borderRadius: 12,
    padding: '18px 20px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  },
  iconBox: {
    width: 46, height: 46, borderRadius: 12,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  value:     { fontSize: 28, fontWeight: 800, lineHeight: 1, marginBottom: 4, marginTop: 8 },
  cardLabel: { color: '#64748b', fontSize: 12, fontWeight: 500 },
  panel: {
    background: '#ffffff',
    borderRadius: 12,
    padding: '20px 22px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  },
  panelTitle: { color: '#0f172a', fontSize: 15, fontWeight: 700, marginBottom: 2 },
  btnExport: {
    display:'flex', alignItems:'center', background:'#f8fafc', border:'1px solid #e2e8f0',
    borderRadius:6, padding:'5px 10px', fontSize:12, color:'#64748b', cursor:'pointer',
  },
  btnViewAll: {
    background:'#eff6ff', color:'#1d4ed8', border:'1px solid #bfdbfe',
    borderRadius:6, padding:'5px 12px', fontSize:12, fontWeight:600,
    textDecoration:'none', whiteSpace:'nowrap',
  },
  apptRow: {
    display:'flex', alignItems:'center', gap:10,
    padding:'10px 0', borderBottom:'1px solid #f1f5f9',
  },
  avatar: {
    width:34, height:34, borderRadius:'50%', flexShrink:0,
    display:'flex', alignItems:'center', justifyContent:'center',
    fontWeight:700, fontSize:12,
  },
  badge: {
    padding:'3px 9px', borderRadius:20, fontSize:11, fontWeight:600, whiteSpace:'nowrap',
  },
};
