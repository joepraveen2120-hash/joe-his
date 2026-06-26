import { useState, useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import api from '../../utils/api';

// ── Icons (white, for KPI icon boxes) ─────────────────────────────────────────
const IcoUsers    = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>;
const IcoBed      = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 4v16M2 8h18a2 2 0 012 2v10"/><path d="M2 14h20M6 8v6"/></svg>;
const IcoActivity = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>;
const IcoDollar   = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>;
const IcoUser     = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4"/><path d="M6 20v-2a6 6 0 0112 0v2"/></svg>;
const IcoFlask    = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 2v17.5c0 1.4-1.1 2.5-2.5 2.5s-2.5-1.1-2.5-2.5V2"/><path d="M8.5 2h7"/></svg>;
const IcoPen      = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>;
const IcoClock    = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg>;
const IcoTrendUp  = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23,6 13.5,15.5 8.5,10.5 1,18"/><polyline points="17,6 23,6 23,12"/></svg>;
const IcoTrendDn  = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23,18 13.5,8.5 8.5,13.5 1,6"/><polyline points="17,18 23,18 23,12"/></svg>;
const IcoDownload = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7,10 12,15 17,10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>;

// ── KPI card data ──────────────────────────────────────────────────────────────
const KPI_DATA = [
  { key:'patientsToday',    icon:IcoUsers,    color:'#2563eb', trend:'+7.8%',  up:true,  label:'Total Patients Today',  foot:'↑ 18 vs yesterday',    footColor:'#16a34a' },
  { key:'bedsOccupied',     icon:IcoBed,      color:'#9333ea', trend:'-2.1%',  up:false, label:'Beds Occupied',         foot:'79% occupancy rate',   footColor:null },
  { key:'opdConsultations', icon:IcoActivity, color:'#14b8a6', trend:'+12.4%', up:true,  label:'OPD Consultations',     foot:'14 currently waiting', footColor:null },
  { key:'revenue',          icon:IcoDollar,   color:'#f59e0b', trend:'+5.3%',  up:true,  label:'Revenue (Jun)',         foot:'Target: ₹340K — 105%', footColor:null },
  { key:'myPatientsToday',  icon:IcoUser,     color:'#2563eb', trend:null,     up:true,  label:'My Patients Today',     foot:'6 seen, 8 remaining',  footColor:null },
  { key:'labOrders',        icon:IcoFlask,    color:'#f59e0b', trend:null,     up:false, label:'Pending Lab Results',   foot:'2 STAT outstanding',   footColor:null },
  { key:'prescriptions',    icon:IcoPen,      color:'#9333ea', trend:null,     up:true,  label:'Prescriptions Written', foot:'Since 08:00 today',    footColor:null },
  { key:'avgConsultTime',   icon:IcoClock,    color:'#16a34a', trend:null,     up:true,  label:'Avg. Consult Time',     foot:'Target: 20 min ✓',     footColor:null },
];

// ── Bed data comes from admissions count, ward breakdown is static config ─────
const WARD_CONFIG = [
  { ward:'General',   total:80  },
  { ward:'ICU',       total:20  },
  { ward:'Maternity', total:30  },
  { ward:'Pediatric', total:25  },
  { ward:'Surgical',  total:35  },
];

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
  const step = 600;
  const yMax = Math.ceil(dataMax / step) * step || step;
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

// ── Dept bars (pure SVG, matches reference exactly) ───────────────────────────
const DEPTS = [
  { label:'Cardiology',  v:148, c:'#2563eb' },
  { label:'Orthopedics', v:112, c:'#10b981' },
  { label:'Neurology',   v:88,  c:'#f59e0b' },
  { label:'OB-GYN',      v:104, c:'#8b5cf6' },
  { label:'Oncology',    v:71,  c:'#ef4444' },
  { label:'Pediatrics',  v:92,  c:'#06b6d4' },
];

function DeptBars() {
  const W = 520, rowH = 34, gap = 13, top = 8, bot = 30;
  const H = top + DEPTS.length * (rowH + gap) - gap + bot;
  const ml = 86, mr = 16;
  const pw = W - ml - mr;
  const xMax = 160;
  const ticks = [0, 40, 80, 120, 160];
  const bx = v => ml + (pw * v) / xMax;
  const baseY = top + DEPTS.length * (rowH + gap) - gap;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width:'100%', height:'auto', display:'block' }}>
      {ticks.map(t => (
        <line key={t} x1={bx(t)} y1={top} x2={bx(t)} y2={baseY} stroke="#f1f5f9" strokeWidth="1"/>
      ))}
      {DEPTS.map((d, i) => {
        const yy = top + i * (rowH + gap);
        return (
          <g key={d.label}>
            <text x={ml - 12} y={yy + rowH / 2 + 4} textAnchor="end"
              fontSize="12.5" fill="#475569"
              fontFamily="'JetBrains Mono',monospace">{d.label}</text>
            <rect x={ml} y={yy} width={bx(d.v) - ml} height={rowH} rx="5" fill={d.c}/>
          </g>
        );
      })}
      {ticks.map(t => (
        <text key={t} x={bx(t)} y={baseY + 20} textAnchor="middle"
          fontSize="12.5" fill="#94a3b8"
          fontFamily="'JetBrains Mono',monospace">{t}</text>
      ))}
    </svg>
  );
}

// ── Bed Occupancy ──────────────────────────────────────────────────────────────
function BedOccupancy({ admittedCount }) {
  const total = WARD_CONFIG.reduce((s, w) => s + w.total, 0);
  // Distribute admitted count across wards proportionally
  const beds = WARD_CONFIG.map(w => ({
    ...w,
    occ: Math.min(w.total, Math.round((admittedCount ?? 0) * w.total / total)),
  }));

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
  const [stats,     setStats]     = useState({});
  const [appts,     setAppts]     = useState([]);
  const [trendData, setTrendData] = useState([]);
  const [loading,   setLoading]   = useState(true);

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    Promise.all([
      api.get('/dashboard/stats').catch(() => ({ data: {} })),
      api.get('/appointments').catch(() => ({ data: [] })),
      api.get('/dashboard/monthly-trend').catch(() => ({ data: [] })),
    ]).then(([s, a, t]) => {
      setStats(s.data || {});
      setTrendData(Array.isArray(t.data) ? t.data : []);
      setAppts(
        (Array.isArray(a.data) ? a.data : [])
          .filter(ap => ap.appointmentDate === today)
          .sort((x, y) => (x.appointmentTime||'').localeCompare(y.appointmentTime||''))
          .slice(0, 8)
      );
    }).finally(() => setLoading(false));
  }, []);

  const totalBeds   = WARD_CONFIG.reduce((s, w) => s + w.total, 0);
  const bedsOccStr  = loading ? '—' : `${stats.bedsOccupied ?? 0}/${totalBeds}`;
  const occupancyPct = loading ? 0 : Math.round(((stats.bedsOccupied ?? 0) / totalBeds) * 100);

  const val = {
    patientsToday:    loading ? '—' : (stats.patientsToday    ?? 0),
    bedsOccupied:     bedsOccStr,
    opdConsultations: loading ? '—' : (stats.opdConsultations ?? 0),
    revenue:          loading ? '—' : (stats.revenue ? `₹${Math.round(stats.revenue / 1000)}K` : '—'),
    myPatientsToday:  loading ? '—' : (stats.patientsToday    ?? 0),
    labOrders:        loading ? '—' : (stats.labOrders        ?? 0),
    prescriptions:    loading ? '—' : (stats.prescriptions    ?? 0),
    avgConsultTime:   '—',
  };

  const kpiFootOverrides = {
    bedsOccupied: loading ? '' : `${occupancyPct}% occupancy rate`,
    labOrders:    loading ? '' : (stats.labCritical > 0 ? `${stats.labCritical} STAT outstanding` : '0 STAT outstanding'),
  };

  const dateStr = new Date().toLocaleDateString('en-US',
    { weekday:'long', year:'numeric', month:'long', day:'numeric' });

  return (
    <div style={{ background:'#eef1f6', minHeight:'100%', padding:'6px 26px 30px', display:'flex', flexDirection:'column', gap:18 }}>

      {/* ── KPI grid — 8 cards, 4 per row ── */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:16 }}>
        {KPI_DATA.map(k => {
          const Icon = k.icon;
          return (
            <div key={k.key} style={cs.card}>
              <div style={{ padding:'10px 14px 10px' }}>
                <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between' }}>
                  <div style={{ width:32, height:32, borderRadius:8, background:k.color,
                    display:'grid', placeItems:'center',
                    boxShadow:'0 3px 8px rgba(15,23,42,0.12)' }}>
                    <Icon />
                  </div>
                  {k.trend && (
                    <span style={{ display:'inline-flex', alignItems:'center', gap:3,
                      fontSize:11, fontWeight:600,
                      color: k.up ? '#16a34a' : '#dc2626' }}>
                      {k.up ? <IcoTrendUp/> : <IcoTrendDn/>}
                      <span style={{ fontFamily:"'JetBrains Mono',monospace" }}>{k.trend}</span>
                    </span>
                  )}
                </div>
                <div style={{ fontSize:22, fontWeight:800, color:'#0f172a', marginTop:8, letterSpacing:'-0.5px' }}>
                  {val[k.key]}
                </div>
                <div style={{ fontSize:12, color:'#64748b', marginTop:2 }}>{k.label}</div>
                <div style={{ height:1, background:'#e7ebf1', margin:'8px 0 6px' }}/>
                <div style={{ fontSize:10.5, color: k.footColor || '#94a3b8',
                  fontFamily:"'JetBrains Mono',monospace" }}>
                  {kpiFootOverrides[k.key] ?? k.foot}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Charts row ── */}
      <div style={{ display:'grid', gridTemplateColumns:'1.62fr 1fr', gap:18, alignItems:'start' }}>

        {/* Trend chart */}
        <div style={cs.card}>
          <div style={{ padding:'16px 20px 14px' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
              <div>
                <div style={cs.panelTitle}>Patient Volume Trend</div>
                <div style={cs.panelSub}>
                  OPD · IPD · Emergency
                  {trendData.length > 0 ? ` — ${trendData[0].month}–${trendData[trendData.length-1].month} ${new Date().getFullYear()}` : ''}
                </div>
              </div>
              <button style={cs.ghostBtn}><IcoDownload /> &nbsp;Export</button>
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
            <div style={cs.panelSub}>Current active patients</div>
            <div style={{ marginTop:16 }}><DeptBars /></div>
          </div>
        </div>
      </div>

      {/* ── Bottom row ── */}
      <div style={{ display:'grid', gridTemplateColumns:'1.62fr 1fr', gap:18, alignItems:'start' }}>

        {/* Appointments */}
        <div style={cs.card}>
          <div style={{ padding:'16px 20px 14px' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:4 }}>
              <div>
                <div style={cs.panelTitle}>Today's Appointments</div>
                <div style={cs.panelSub}>
                  {new Date().toLocaleDateString('en-GB', { day:'numeric', month:'long', year:'numeric' })}
                </div>
              </div>
              <a href="/appointments" style={{ ...cs.viewAllBtn, display:'flex', alignItems:'center', gap:4 }}><ArrowRight size={12} /> View All</a>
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
        </div>

        {/* Bed Occupancy */}
        <div style={cs.card}>
          <div style={{ padding:'16px 20px 16px' }}>
            <div style={cs.panelTitle}>Bed Occupancy</div>
            <div style={cs.panelSub}>Live ward status</div>
            <div style={{ marginTop:16 }}><BedOccupancy admittedCount={stats.admissions ?? 0} /></div>
          </div>
        </div>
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
