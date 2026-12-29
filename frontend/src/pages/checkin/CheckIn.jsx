import { useState, useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import api from '../../utils/api';
import { isoDate } from '../../components/module/format';
import { useAuth } from '../../context/AuthContext';
import FilterPanel from '../../components/common/FilterPanel';

const STATUS_CFG = {
  BOOKED:      { label:'Waiting',     color:'#1e3a5f', bg:'#dbeafe'  },
  CHECKED_IN:  { label:'Checked In',  color:'#16a34a', bg:'#dcfce7'  },
  IN_PROGRESS: { label:'In Progress', color:'#ca8a04', bg:'#fef9c3'  },
  COMPLETED:   { label:'Completed',   color:'#475569', bg:'#f1f5f9'  },
  NO_SHOW:     { label:'No Show',     color:'#dc2626', bg:'#fee2e2'  },
  CANCELLED:   { label:'Cancelled',   color:'#dc2626', bg:'#fee2e2'  },
};

const PRIORITY_COLOR = {
  NORMAL:'#6b7280', URGENT:'#f59e0b', EMERGENCY:'#ef4444',
};

export default function CheckIn() {
  const { hasPermission } = useAuth();
  const canCheckIn = hasPermission('CHECKIN_CREATE', 'CHECKIN_EDIT');
  const canEdit    = hasPermission('CHECKIN_EDIT');

  const [appointments, setAppts]   = useState([]);
  const [loading, setLoading]      = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [queueFilter, setQueueFilter] = useState('ALL');
  const [queueSearch, setQueueSearch] = useState('');
  const [error, setError] = useState('');

  const _now = new Date();
  const todayStr = isoDate(_now);
  const todayLabel = _now.toLocaleDateString('en-US', { weekday:'long', year:'numeric', month:'long', day:'numeric' });
  const [fromDate, setFromDate] = useState(todayStr);
  const [toDate, setToDate]     = useState(todayStr);

  useEffect(() => {
    load(fromDate, toDate);
    let interval;
    if (autoRefresh) interval = setInterval(() => load(fromDate, toDate), 30000);
    return () => clearInterval(interval);
  }, [autoRefresh, fromDate, toDate]);

  async function load(from, to) {
    const f = from !== undefined ? from : fromDate;
    const t = to   !== undefined ? to   : toDate;
    const qs = (f || t)
      ? '?' + (f ? 'from=' + f : '') + (f && t ? '&' : '') + (t ? 'to=' + t : '')
      : '';
    setLoading(true);
    try { setAppts((await api.get(`/appointments${qs}`)).data); }
    catch { setAppts([]); }
    finally { setLoading(false); }
  }

  // Shows why the server refused, then the queue as it is now
  async function save(request) {
    setError('');
    try { await request; }
    catch (e) { setError(typeof e.response?.data === 'string' ? e.response.data : 'This could not be saved. Please try again.'); }
    load(fromDate, toDate);
  }
  // The server gives the patient the next token of the day
  const checkIn    = id => save(api.post(`/appointments/${id}/checkin`));
  const markNoShow = id => save(api.patch(`/appointments/${id}/status?status=NO_SHOW`));

  // ── Derived queue data ────────────────────────────────────
  const queue = appointments.filter(a => !['CANCELLED'].includes(a.status));
  const waiting    = queue.filter(a => a.status === 'BOOKED').length;
  const checkedIn  = queue.filter(a => a.status === 'CHECKED_IN').length;
  const inProgress = queue.filter(a => a.status === 'IN_PROGRESS').length;
  const completed  = queue.filter(a => a.status === 'COMPLETED').length;
  const noShow     = queue.filter(a => a.status === 'NO_SHOW').length;

  const displayAppts = queue
    .filter(a => queueFilter === 'ALL' || a.status === queueFilter)
    .filter(a => {
      if (!queueSearch) return true;
      const q = queueSearch.toLowerCase();
      return (
        a.patient?.firstName?.toLowerCase().includes(q) ||
        a.patient?.lastName?.toLowerCase().includes(q)  ||
        a.patient?.mrn?.toLowerCase().includes(q)       ||
        a.appointmentNumber?.toLowerCase().includes(q)  ||
        String(a.tokenNumber || '').toLowerCase().includes(q) ||
        `${a.doctor?.firstName || ''} ${a.doctor?.lastName || ''}`.toLowerCase().includes(q) ||
        (a.department?.name || '').toLowerCase().includes(q) ||
        (a.status || '').toLowerCase().includes(q) ||
        (a.visitType || '').toLowerCase().includes(q) ||
        (a.priority || '').toLowerCase().includes(q) ||
        (a.appointmentDate || '').toLowerCase().includes(q) ||
        (a.patient?.phone || '').toLowerCase().includes(q)
      );
    });

  // ── Sort: BOOKED first, then CHECKED_IN, then IN_PROGRESS, then rest
  const ORDER = { BOOKED:0, CHECKED_IN:1, IN_PROGRESS:2, COMPLETED:3, NO_SHOW:4 };
  const sorted = [...displayAppts].sort((a, b) =>
    (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) ||
    (a.appointmentTime || '').localeCompare(b.appointmentTime || '')
  );

  return (
    <div style={s.page}>

      {/* ── Header ── */}
      <div style={s.header}>
        <div style={{ flex:1 }}>
          <h2 style={s.title}>Patient Check-In</h2>
          <p style={s.sub}>{todayLabel}</p>
        </div>
        <input
          placeholder="Search patients, MRN, appointment…"
          value={queueSearch}
          onChange={e => setQueueSearch(e.target.value)}
          style={{ flex:1, maxWidth:320, background:'#f8fafc', border:'1px solid #e2e8f0',
                   borderRadius:8, padding:'8px 14px', color:'#0f172a', fontSize:13, outline:'none' }}
        />
        <div style={{ display:'flex', gap:10, alignItems:'center' }}>
          <label style={{ color:'#64748b', fontSize:12, display:'flex', alignItems:'center', gap:6, cursor:'pointer' }}>
            <input type="checkbox" checked={autoRefresh} onChange={e => setAutoRefresh(e.target.checked)} />
            Auto-refresh (30s)
          </label>
          <button style={{ ...s.btnRefresh, display:'flex', alignItems:'center', gap:5 }} onClick={() => load(fromDate, toDate)}>{loading ? '...' : <><RefreshCw size={14} /> Refresh</>}</button>
          <FilterPanel
            filters={{ search: queueSearch, fromDate, toDate, status: queueFilter }}
            onApply={f => {
              setQueueSearch(f.search || '');
              setFromDate(f.fromDate || '');
              setToDate(f.toDate || '');
              setQueueFilter(f.status || 'ALL');
              load(f.fromDate || '', f.toDate || '');
            }}
            onReset={() => {
              setQueueSearch(''); setFromDate(todayStr); setToDate(todayStr);
              setQueueFilter('ALL'); load(todayStr, todayStr);
            }}
            statusOptions={[
              { value: 'BOOKED',      label: 'Waiting / Booked' },
              { value: 'CHECKED_IN',  label: 'Checked In' },
              { value: 'IN_PROGRESS', label: 'In Progress' },
              { value: 'COMPLETED',   label: 'Completed' },
              { value: 'NO_SHOW',     label: 'No Show' },
            ]}
          />
        </div>
      </div>

      {error && <div role="alert" style={{ margin:'12px 20px 0', padding:'10px 14px', background:'#fee2e2', border:'1px solid #fca5a5', color:'#b91c1c', borderRadius:8, fontSize:13 }}>{error}</div>}

      {/* Stats strip */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:12, padding:'12px 20px', flexShrink:0 }}>
        {[
          { label:'Waiting', value:waiting,    color:'#3b82f6', bg:'rgba(59,130,246,0.1)' },
          { label:'Checked In', value:checkedIn, color:'#10b981', bg:'rgba(16,185,129,0.1)' },
          { label:'In Progress', value:inProgress, color:'#f59e0b', bg:'rgba(245,158,11,0.1)' },
          { label:'Completed', value:completed, color:'#8b5cf6', bg:'rgba(139,92,246,0.1)' },
          { label:'No Show', value:noShow,     color:'#ef4444', bg:'rgba(239,68,68,0.1)' },
        ].map(st => (
          <div key={st.label} style={{ background:'#fff', borderRadius:10, padding:'12px 16px', border:'1px solid #e2e8f0', display:'flex', alignItems:'center', gap:12, boxShadow:'0 1px 3px rgba(0,0,0,0.04)', cursor:'pointer' }}
            onClick={() => setQueueFilter(st.label === 'Waiting' ? 'BOOKED' : st.label === 'Checked In' ? 'CHECKED_IN' : st.label === 'In Progress' ? 'IN_PROGRESS' : st.label === 'Completed' ? 'COMPLETED' : 'NO_SHOW')}>
            <div style={{ width:40, height:40, borderRadius:8, background:st.bg, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
              <span style={{ color:st.color, fontSize:14, fontWeight:700 }}>CI</span>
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
      {/* Queue Table */}
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead>
            <tr>
              {['Token','Patient','MRN','Doctor','Time','Visit Type','Reason','Status','Actions'].map(h => (
                <th key={h} style={s.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr><td colSpan={9} style={s.empty}>
                {queueFilter === 'ALL' ? 'No appointments found' : `No ${STATUS_CFG[queueFilter]?.label} patients`}
              </td></tr>
            ) : sorted.map(a => {
              return (
                <tr key={a.id} style={s.tr}>
                  {/* Token */}
                  <td style={{ ...s.td, fontWeight:700, color:'#ca8a04', fontSize:18 }}>
                    {a.tokenNumber || '—'}
                  </td>

                  {/* Patient */}
                  <td style={s.td}>
                    <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                      <span style={{ fontWeight:600, color:'#0f172a' }}>
                        {a.patient?.firstName} {a.patient?.lastName}
                      </span>
                      {a.priority !== 'NORMAL' && (
                        <span style={{ background:`${PRIORITY_COLOR[a.priority]}22`, color:PRIORITY_COLOR[a.priority], fontSize:10, fontWeight:700, padding:'1px 6px', borderRadius:20 }}>
                          {a.priority}
                        </span>
                      )}
                    </div>
                    {a.arrivalTime && (
                      <div style={{ fontSize:12, color:'#16a34a' }}>Arrived: {a.arrivalTime.slice(0, 8)}</div>
                    )}
                  </td>

                  {/* MRN */}
                  <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f' }}>{a.patient?.mrn}</td>

                  {/* Doctor */}
                  <td style={s.td}>Dr. {a.doctor?.firstName} {a.doctor?.lastName}</td>

                  {/* Time */}
                  <td style={{ ...s.td, fontFamily:'monospace' }}>{a.appointmentTime}</td>

                  {/* Visit Type */}
                  <td style={s.td}>{a.visitType || '—'}</td>

                  {/* Reason */}
                  <td style={{ ...s.td, maxWidth:160, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', color:'#64748b' }}>
                    {a.reasonForVisit || '—'}
                  </td>

                  {/* Status */}
                  <td style={s.td}><StatusBadge status={a.status} /></td>

                  {/* Actions */}
                  <td style={s.td}>
                    {a.status === 'BOOKED' && (
                      <div style={{ display:'flex', gap:6 }}>
                        {canCheckIn && <button onClick={() => checkIn(a.id)} style={s.btnSave}>Check In</button>}
                        {canEdit && <button onClick={() => markNoShow(a.id)} style={s.btnView}>No Show</button>}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      </div>{/* end scrollable */}
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatusBadge({ status }) {
  const sc = STATUS_CFG[status] || { label: status, color:'#9ca3af', bg:'rgba(107,114,128,.15)' };
  return (
    <span style={{ padding:'3px 10px', borderRadius:20, fontSize:11, fontWeight:600, background:sc.bg, color:sc.color, whiteSpace:'nowrap' }}>
      {sc.label}
    </span>
  );
}



const s = {
  page:       { display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' },
  header:     { display:'flex', alignItems:'center', gap:16, padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 },
  title:      { color:'#0f172a', fontSize:18, fontWeight:700, margin:'0 0 2px' },
  sub:        { color:'#64748b', fontSize:12, margin:0 },
  btnRefresh: { background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 16px', borderRadius:8, cursor:'pointer', fontSize:14 },
  tableWrap:  { background:'#ffffff', borderRadius:12, overflow:'auto', border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  table:      { width:'100%', borderCollapse:'collapse' },
  th:         { padding:'8px 12px', textAlign:'left', background:'#f8fafc', color:'#374151', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:'0.05em', borderBottom:'1px solid #e2e8f0' },
  tr:         { borderBottom:'1px solid #f1f5f9' },
  td:         { padding:'8px 12px', color:'#1e293b', fontSize:13, verticalAlign:'middle' },
  empty:      { textAlign:'center', color:'#64748b', padding:40, fontSize:15 },
  btnPrimary: { background:'#1e3a5f', color:'#fff', border:'none', borderRadius:7, padding:'5px 12px', fontSize:12, fontWeight:600, cursor:'pointer' },
  btnSave:    { background:'#0d9488', color:'#fff', border:'none', borderRadius:7, padding:'5px 12px', fontSize:12, fontWeight:600, cursor:'pointer' },
  btnView:    { background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius:7, padding:'5px 12px', fontSize:12, cursor:'pointer' },
};
