import { useState, useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { Bars } from '../../components/module/charts';
import { isoDate, moneyShort, plural } from '../../components/module/format';

// ── Icons (white, for KPI icon boxes) ─────────────────────────────────────────
const IcoUsers    = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>;
const IcoBed      = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 4v16M2 8h18a2 2 0 012 2v10"/><path d="M2 14h20M6 8v6"/></svg>;
const IcoActivity = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>;
const IcoDollar   = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>;
const IcoUser     = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4"/><path d="M6 20v-2a6 6 0 0112 0v2"/></svg>;
const IcoFlask    = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 2v17.5c0 1.4-1.1 2.5-2.5 2.5s-2.5-1.1-2.5-2.5V2"/><path d="M8.5 2h7"/></svg>;
const IcoPen      = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>;
const IcoClock    = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg>;
const IcoDownload = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7,10 12,15 17,10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>;

// ── KPI cards, all from /dashboard/stats ───────────────────────────────────────
function kpiCards(st, isDoctor) {
  const occupancy = st.totalBeds ? Math.round((st.bedsOccupied / st.totalBeds) * 100) : 0;
  const month = new Date().toLocaleDateString('en-IN', { month:'short' });
  return [
    { icon:IcoUsers,    color:'#2563eb', label:'New Patients Today', value:st.patientsToday, foot:`${st.patientsYesterday} yesterday, ${st.totalPatients} in all` },
    { icon:IcoBed,      color:'#9333ea', label:'Beds Occupied', value:`${st.bedsOccupied}/${st.totalBeds}`, foot:`${occupancy}% occupancy rate` },
    { icon:IcoActivity, color:'#14b8a6', label:'OPD Consultations', value:st.opdConsultations, foot:`${st.waiting} currently waiting` },
    st.revenue !== undefined
      ? { icon:IcoDollar, color:'#f59e0b', label:`Revenue (${month})`, value:moneyShort(st.revenue), foot:`${moneyShort(st.revenueLastMonth)} last month` }
      : { icon:IcoBed, color:'#f59e0b', label:'Admitted Today', value:st.admittedToday, foot:`${st.admissions} in the wards now` },
    { icon:IcoUser,     color:'#2563eb', label:isDoctor ? 'My Patients Today' : 'Appointments Today', value:st.myAppointments, foot:`${st.mySeen} seen, ${st.myAppointments - st.mySeen} remaining` },
    { icon:IcoFlask,    color:'#f59e0b', label:'Pending Lab Results', value:st.labOrders, foot:st.labCritical ? `${plural(st.labCritical, 'critical result')} to confirm` : 'No critical result open', footColor:st.labCritical ? '#dc2626' : null },
    { icon:IcoPen,      color:'#9333ea', label:'Prescriptions Written', value:st.prescriptions, foot:'Today, in the OPD' },
    { icon:IcoClock,    color:'#16a34a', label:'Avg. Waiting Time', value:st.averageWait === null ? '—' : `${st.averageWait} min`, foot:'From arrival to the doctor' },
  ];
}

// ── Catmull-Rom → cubic Bezier smooth path ────────────────────────────────────
function smoothPath(pts) {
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

// ── Volume Trend Chart ─────────────────────────────────────────────────────────
function VolumeTrendChart({ trendData }) {
  const [hover, setHover] = useState(null);
  const W = 1000, H = 400, m = { t:16, r:24, b:55, l:56 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;

  const months = trendData.map(d => d.month);
  const opd    = trendData.map(d => d.opd);
  const ipd    = trendData.map(d => d.ipd);
  const emg    = trendData.map(d => d.emer);

  const allVals = [...opd, ...ipd, ...emg];
  const dataMax = Math.max(...allVals, 1);
  const rough = dataMax / 4, power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map(k => k * power).find(x => x >= rough * 0.999));
  const yMax = Math.ceil(dataMax / step) * step;
  const yTicks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step);

  const xf = i => m.l + (pw * i) / (months.length - 1);
  const yf = v => m.t + ph - (ph * v) / yMax;

  const opdPts = opd.map((v, i) => [xf(i), yf(v)]);
  const ipdPts = ipd.map((v, i) => [xf(i), yf(v)]);
  const emgPts = emg.map((v, i) => [xf(i), yf(v)]);

  const opdLine = smoothPath(opdPts);
  const opdArea = `${opdLine} L ${xf(months.length-1).toFixed(1)} ${(m.t+ph).toFixed(1)} L ${xf(0).toFixed(1)} ${(m.t+ph).toFixed(1)} Z`;

  function onMouseMove(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const vbX = (e.clientX - rect.left) * (W / rect.width);
    const idx = Math.max(0, Math.min(months.length - 1, Math.round((vbX - m.l) / (pw / (months.length - 1)))));
    setHover({ idx });
  }

  const TW = 200, TH = 100;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width:'100%', height:'auto', display:'block' }}
      onMouseMove={onMouseMove} onMouseLeave={() => setHover(null)}>
      <defs>
        <linearGradient id="opdFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2563eb" stopOpacity="0.18"/>
          <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01"/>
        </linearGradient>
        <filter id="ttShd"><feDropShadow dx="0" dy="2" stdDeviation="4" floodColor="#0f172a18"/></filter>
      </defs>

      {yTicks.map(t => (
        <g key={t}>
          <line x1={m.l} y1={yf(t)} x2={W-m.r} y2={yf(t)} stroke="#eef1f6" strokeWidth="1"/>
          <text x={m.l-12} y={yf(t)+4} textAnchor="end" fontSize="18" fill="#94a3b8"
            fontFamily="'JetBrains Mono',monospace">{t}</text>
        </g>
      ))}

      <path d={opdArea} fill="url(#opdFill)"/>
      <path d={opdLine}             fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
      <path d={smoothPath(ipdPts)}  fill="none" stroke="#16a34a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
      <path d={smoothPath(emgPts)}  fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="6 5"/>

      {months.map((mo, i) => (
        <text key={mo} x={xf(i)} y={H - 16}
          textAnchor={i===0 ? 'start' : i===months.length-1 ? 'end' : 'middle'}
          fontSize="20" fill="#475569" fontWeight="500" fontFamily="'JetBrains Mono',monospace">{mo}</text>
      ))}

      {hover && (() => {
        const { idx } = hover;
        const hx = xf(idx);
        const o = opd[idx], ip = ipd[idx], eg = emg[idx];
        const txRaw = hx + 14;
        const tx = txRaw + TW > W - m.r ? hx - 14 - TW : txRaw;
        const ty = m.t;
        return [
          <line key="vl" x1={hx} y1={m.t} x2={hx} y2={m.t+ph} stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="6,4"/>,
          <circle key="c1" cx={hx} cy={yf(o)}  r="5" fill="#2563eb" stroke="#fff" strokeWidth="2"/>,
          <circle key="c2" cx={hx} cy={yf(ip)} r="5" fill="#16a34a" stroke="#fff" strokeWidth="2"/>,
          <circle key="c3" cx={hx} cy={yf(eg)} r="5" fill="#ef4444" stroke="#fff" strokeWidth="2"/>,
          <g key="tt">
            <rect x={tx} y={ty} width={TW} height={TH} rx="5" fill="#fff" stroke="#e7ebf1" strokeWidth="1.5" filter="url(#ttShd)"/>
            <text x={tx+14} y={ty+22} fontSize="16" fontWeight="700" fill="#0f172a"
              fontFamily="'JetBrains Mono',monospace">{months[idx]}</text>
            <circle cx={tx+16} cy={ty+40} r="5" fill="#2563eb"/>
            <text x={tx+26} y={ty+46} fontSize="14" fill="#2563eb" fontWeight="600"
              fontFamily="'JetBrains Mono',monospace">OPD <tspan fill="#1e293b" fontWeight="400">{o}</tspan></text>
            <circle cx={tx+16} cy={ty+60} r="5" fill="#16a34a"/>
            <text x={tx+26} y={ty+66} fontSize="14" fill="#16a34a" fontWeight="600"
              fontFamily="'JetBrains Mono',monospace">IPD <tspan fill="#1e293b" fontWeight="400">{ip}</tspan></text>
            <circle cx={tx+16} cy={ty+80} r="5" fill="#ef4444"/>
            <text x={tx+26} y={ty+86} fontSize="14" fill="#ef4444" fontWeight="600"
              fontFamily="'JetBrains Mono',monospace">Emer <tspan fill="#1e293b" fontWeight="400">{eg}</tspan></text>
          </g>,
        ];
      })()}
    </svg>
  );
}

// ── Department load: patients in the wards and in the OPD today ────────────────
function DeptBars({ departments }) {
  const rows = departments.map(d => ({ name:d.name, value:d.admitted + d.opd, detail:`${d.admitted} in the wards, ${d.opd} in the OPD` }));
  const others = rows.slice(9);
  return (
    <>
      <Bars label="Patients of each department today" rows={rows.slice(0, 9)} nameWidth={158} />
      {others.length > 0 && (
        <div style={{ marginTop:8, fontSize:11.5, lineHeight:1.5, color:'#64748b' }}>
          And {plural(others.reduce((n, d) => n + d.value, 0), 'patient')} in {others.map(d => d.name).join(', ')}
        </div>
      )}
    </>
  );
}

// ── Bed Occupancy ──────────────────────────────────────────────────────────────
function BedOccupancy({ wards }) {
  const total = wards.reduce((s, w) => s + w.total, 0);
  const beds = wards.map(w => ({ ...w, occ: w.occupied }));
  if (!total) return <div style={{ padding:32, textAlign:'center', color:'#94a3b8', fontSize:13 }}>No beds yet. Add wards and beds in the Ward master.</div>;

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
      {beds.map(b => {
        const pct = b.total > 0 ? Math.round((b.occ / b.total) * 100) : 0;
        const color = pct >= 80 ? '#f59e0b' : '#10b981';
        return (
          <div key={b.ward}>
            <div style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
              <span style={{ fontSize:12.5, color:'#1e293b', fontWeight:600 }}>{b.ward}</span>
              <span style={{ fontSize:11, color, fontWeight:700, fontFamily:"'JetBrains Mono',monospace" }}>
                {b.occ}/{b.total} &nbsp;{pct}%
              </span>
            </div>
            <div style={{ background:'#eef2f7', borderRadius:999, height:7 }}>
              <div style={{ width:`${pct}%`, height:'100%', background:color, borderRadius:999 }}/>
            </div>
          </div>
        );
      })}
      <div style={{ borderTop:'1px solid #e7ebf1', paddingTop:14,
        display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <span style={{ fontSize:12.5, color:'#64748b' }}>Total capacity</span>
        <span style={{ fontSize:13, fontWeight:700, color:'#0f172a' }}>{total} beds</span>
      </div>
    </div>
  );
}

// ── Status badge ───────────────────────────────────────────────────────────────
const STATUS_MAP = {
  BOOKED:      { label:'Confirmed',   bg:'#dcfce7', fg:'#16a34a' },
  CONFIRMED:   { label:'Confirmed',   bg:'#dcfce7', fg:'#16a34a' },
  CHECKED_IN:  { label:'Checked In',  bg:'#dbeafe', fg:'#1e3a5f' },
  IN_PROGRESS: { label:'In Progress', bg:'#2563eb', fg:'#fff'    },
  WAITING:     { label:'Waiting',     bg:'#fef3c7', fg:'#b45309' },
  COMPLETED:   { label:'Completed',   bg:'#f1f5f9', fg:'#475569' },
  NO_SHOW:     { label:'No Show',     bg:'#fee2e2', fg:'#dc2626' },
};
const AVATAR_COLORS = ['#2563eb','#16a34a','#f59e0b','#8b5cf6','#ef4444','#06b6d4','#ec4899','#f97316'];

// ── Dashboard ──────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const { user, hasPermission } = useAuth();
  const seesFigures      = hasPermission('DASHBOARD_VIEW');
  const seesAppointments = hasPermission('APPOINTMENTS_VIEW', 'CHECKIN_VIEW', 'TRIAGE_VIEW', 'OPD_VIEW');
  const [stats,     setStats]     = useState(null);
  const [appts,     setAppts]     = useState([]);
  const [trendData, setTrendData] = useState([]);
  const [loading,   setLoading]   = useState(true);

  useEffect(() => {
    const today = isoDate();
    Promise.all([
      seesFigures      ? api.get('/dashboard/stats').catch(() => ({ data: null }))       : { data: null },
      seesAppointments ? api.get('/appointments').catch(() => ({ data: [] }))            : { data: [] },
      seesFigures      ? api.get('/dashboard/monthly-trend').catch(() => ({ data: [] })) : { data: [] },
    ]).then(([s, a, t]) => {
      setStats(s.data);
      setTrendData(Array.isArray(t.data) ? t.data : []);
      setAppts(
        (Array.isArray(a.data) ? a.data : [])
          .filter(ap => ap.appointmentDate === today)
          .sort((x, y) => (x.appointmentTime||'').localeCompare(y.appointmentTime||''))
          .slice(0, 8)
      );
    }).finally(() => setLoading(false));
  }, [seesFigures, seesAppointments]);

  const exportTrend = () => {
    const csv = ['Month,OPD,IPD,Emergency', ...trendData.map(d => [d.month, d.opd, d.ipd, d.emer].join(','))].join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type:'text/csv' }));
    link.download = `patient-volume-${isoDate()}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div style={{ background:'#eef1f6', minHeight:'100%', padding:'6px 26px 30px', display:'flex', flexDirection:'column', gap:18 }}>

      {/* ── KPI grid — 8 cards, 4 per row ── */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:16 }}>
        {(stats ? kpiCards(stats, user?.role === 'DOCTOR') : []).map(k => {
          const Icon = k.icon;
          return (
            <div key={k.label} style={cs.card}>
              <div style={{ padding:'10px 14px 10px' }}>
                <div style={{ width:32, height:32, borderRadius:8, background:k.color,
                  display:'grid', placeItems:'center',
                  boxShadow:'0 3px 8px rgba(15,23,42,0.12)' }}>
                  <Icon />
                </div>
                <div style={{ fontSize:22, fontWeight:800, color:'#0f172a', marginTop:8, letterSpacing:'-0.5px' }}>
                  {k.value}
                </div>
                <div style={{ fontSize:12, color:'#64748b', marginTop:2 }}>{k.label}</div>
                <div style={{ height:1, background:'#e7ebf1', margin:'8px 0 6px' }}/>
                <div style={{ fontSize:10.5, color: k.footColor || '#64748b',
                  fontFamily:"'JetBrains Mono',monospace" }}>
                  {k.foot}
                </div>
              </div>
            </div>
          );
        })}
        {!stats && <div style={{ ...cs.card, gridColumn:'1 / -1', padding:32, textAlign:'center', color:'#64748b', fontSize:13 }}>{loading ? 'Loading…' : seesFigures ? 'The figures could not be loaded.' : 'Welcome. Choose a page in the menu on the left.'}</div>}
      </div>

      {/* ── Charts row ── */}
      {seesFigures && <div style={{ display:'grid', gridTemplateColumns:'1.62fr 1fr', gap:18, alignItems:'start' }}>

        {/* Trend chart */}
        <div style={cs.card}>
          <div style={{ padding:'16px 20px 14px' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
              <div>
                <div style={cs.panelTitle}>Patient Volume Trend</div>
                <div style={cs.panelSub}>
                  OPD · IPD · Emergency
                  {trendData.length > 0 ? ` · ${trendData[0].month} to ${trendData[trendData.length-1].month} ${new Date().getFullYear()}` : ''}
                </div>
              </div>
              <button style={cs.ghostBtn} disabled={!trendData.length} onClick={exportTrend}><IcoDownload /> &nbsp;Export</button>
            </div>
            {trendData.length > 0
              ? <VolumeTrendChart trendData={trendData} />
              : <div style={{ height:200, display:'flex', alignItems:'center', justifyContent:'center',
                  color:'#94a3b8', fontSize:13 }}>
                  {loading ? 'Loading chart…' : 'No trend data available'}
                </div>
            }
            <div style={{ display:'flex', justifyContent:'center', gap:26, marginTop:8,
              fontSize:11.5, color:'#64748b', fontFamily:"'JetBrains Mono',monospace" }}>
              <span style={{ display:'inline-flex', alignItems:'center', gap:7 }}>
                <span style={{ width:14, height:3, borderRadius:2, background:'#2563eb', display:'inline-block' }}/>OPD
              </span>
              <span style={{ display:'inline-flex', alignItems:'center', gap:7 }}>
                <span style={{ width:14, height:3, borderRadius:2, background:'#16a34a', display:'inline-block' }}/>IPD
              </span>
              <span style={{ display:'inline-flex', alignItems:'center', gap:7 }}>
                <span style={{ width:14, height:3, borderRadius:2,
                  backgroundImage:'repeating-linear-gradient(90deg,#ef4444 0 4px,transparent 4px 7px)',
                  display:'inline-block' }}/>Emergency
              </span>
            </div>
          </div>
        </div>

        {/* Dept bars */}
        <div style={cs.card}>
          <div style={{ padding:'16px 20px 16px' }}>
            <div style={cs.panelTitle}>Dept. Patient Load</div>
            <div style={cs.panelSub}>In the wards now and in the OPD today</div>
            <div style={{ marginTop:16 }}><DeptBars departments={stats?.departments ?? []} /></div>
          </div>
        </div>
      </div>}

      {/* ── Bottom row ── */}
      <div style={{ display:'grid', gridTemplateColumns:seesFigures && seesAppointments ? '1.62fr 1fr' : '1fr', gap:18, alignItems:'start' }}>

        {/* Appointments */}
        {seesAppointments && <div style={cs.card}>
          <div style={{ padding:'16px 20px 14px' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:4 }}>
              <div>
                <div style={cs.panelTitle}>Today's Appointments</div>
                <div style={cs.panelSub}>
                  {new Date().toLocaleDateString('en-GB', { day:'numeric', month:'long', year:'numeric' })}
                </div>
              </div>
              {hasPermission('APPOINTMENTS_VIEW') && <a href="/appointments" style={{ ...cs.viewAllBtn, display:'flex', alignItems:'center', gap:4 }}><ArrowRight size={12} /> View All</a>}
            </div>
            <div>
              {loading ? (
                <div style={{ padding:32, textAlign:'center', color:'#94a3b8' }}>Loading…</div>
              ) : appts.length === 0 ? (
                <div style={{ padding:32, textAlign:'center', color:'#94a3b8', fontSize:13 }}>No appointments today</div>
              ) : appts.map((a, idx) => {
                const sc = STATUS_MAP[a.status] || STATUS_MAP.BOOKED;
                const initials = `${a.patient?.firstName?.[0]??''}${a.patient?.lastName?.[0]??''}`.toUpperCase() || '?';
                const subtext = [a.visitType, a.department?.name, a.room].filter(Boolean).join(' · ')
                  || `Dr. ${(a.doctor?.firstName??'')} ${(a.doctor?.lastName??'')}`.trim();
                return (
                  <div key={a.id} style={{ display:'flex', alignItems:'center', gap:14,
                    padding:'13px 0',
                    borderTop: idx === 0 ? 'none' : '1px solid #f1f5f9' }}>
                    <div style={{ fontSize:11.5, color:'#94a3b8', width:38, flexShrink:0,
                      fontFamily:"'JetBrains Mono',monospace" }}>
                      {(a.appointmentTime||'').slice(0,5)}
                    </div>
                    <div style={{ width:30, height:30, borderRadius:'50%',
                      background: AVATAR_COLORS[idx % AVATAR_COLORS.length] + '22',
                      color: AVATAR_COLORS[idx % AVATAR_COLORS.length],
                      display:'grid', placeItems:'center',
                      fontSize:10.5, fontWeight:700, flexShrink:0,
                      fontFamily:"'JetBrains Mono',monospace" }}>
                      {initials}
                    </div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:13.5, fontWeight:700, color:'#1e293b' }}>
                        {a.patient?.firstName} {a.patient?.lastName}
                      </div>
                      <div style={{ fontSize:11, color:'#94a3b8', marginTop:2,
                        fontFamily:"'JetBrains Mono',monospace" }}>{subtext}</div>
                    </div>
                    <span style={{ fontSize:10.5, fontWeight:600, padding:'4px 11px',
                      borderRadius:999, whiteSpace:'nowrap',
                      background:sc.bg, color:sc.fg,
                      fontFamily:"'JetBrains Mono',monospace" }}>
                      {sc.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>}

        {/* Bed Occupancy */}
        {seesFigures && <div style={cs.card}>
          <div style={{ padding:'16px 20px 16px' }}>
            <div style={cs.panelTitle}>Bed Occupancy</div>
            <div style={cs.panelSub}>Live ward status</div>
            <div style={{ marginTop:16 }}><BedOccupancy wards={stats?.wards ?? []} /></div>
          </div>
        </div>}
      </div>
    </div>
  );
}

// ── Shared styles ──────────────────────────────────────────────────────────────
const cs = {
  card: {
    background:'#ffffff', borderRadius:14,
    border:'1px solid #e7ebf1',
    boxShadow:'0 1px 2px rgba(15,23,42,0.04)',
  },
  panelTitle: { fontSize:15, fontWeight:700, color:'#0f172a', marginBottom:2 },
  panelSub:   { fontSize:11.5, color:'#94a3b8', fontFamily:"'JetBrains Mono',monospace" },
  ghostBtn: {
    display:'inline-flex', alignItems:'center', gap:5,
    background:'#fff', border:'1px solid #e7ebf1', borderRadius:7,
    padding:'6px 13px', fontSize:12, color:'#64748b', cursor:'pointer',
    fontFamily:"'JetBrains Mono',monospace",
  },
  viewAllBtn: {
    display:'inline-flex', alignItems:'center',
    background:'#eff6ff', color:'#2563eb', border:'1px solid #bfdbfe',
    borderRadius:7, padding:'5px 14px', fontSize:12, fontWeight:600,
    textDecoration:'none', whiteSpace:'nowrap',
    fontFamily:"'JetBrains Mono',monospace",
  },
};
