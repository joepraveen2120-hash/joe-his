import { useState, useEffect, useRef } from 'react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

const STATUS_CFG = {
  BOOKED:      { label:'Waiting',     color:'#3b82f6', bg:'rgba(59,130,246,.15)'  },
  CHECKED_IN:  { label:'Checked In',  color:'#10b981', bg:'rgba(16,185,129,.15)'  },
  IN_PROGRESS: { label:'In Progress', color:'#f59e0b', bg:'rgba(245,158,11,.15)'  },
  COMPLETED:   { label:'Completed',   color:'#6b7280', bg:'rgba(107,114,128,.15)' },
  NO_SHOW:     { label:'No Show',     color:'#ef4444', bg:'rgba(239,68,68,.15)'   },
  CANCELLED:   { label:'Cancelled',   color:'#f87171', bg:'rgba(239,68,68,.10)'   },
};

const PRIORITY_COLOR = {
  NORMAL:'#6b7280', URGENT:'#f59e0b', EMERGENCY:'#ef4444',
};

// ── Workflow: 'search' | 'verify' | 'done'
export default function CheckIn() {
  const { hasPermission } = useAuth();
  const canEdit = hasPermission('CHECKIN_EDIT');

  const [appointments, setAppts]   = useState([]);
  const [loading, setLoading]      = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [queueFilter, setQueueFilter] = useState('ALL');
  const [queueSearch, setQueueSearch] = useState('');

  // Search workflow
  const [searchMode, setSearchMode] = useState('appt');  // 'appt' | 'mrn'
  const [searchVal, setSearchVal]   = useState('');
  const [searching, setSearching]   = useState(false);
  const [searchResult, setSearchResult] = useState(null);  // single appointment
  const [searchError, setSearchError]   = useState('');
  const [workflowStep, setWorkflowStep] = useState('search'); // 'search'|'verify'|'done'
  const [checkedInAppt, setCheckedInAppt] = useState(null);

  const searchRef = useRef();
  const _now = new Date();
  const todayLabel = _now.toLocaleDateString('en-US', { weekday:'long', year:'numeric', month:'long', day:'numeric' });
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate]     = useState('');

  useEffect(() => {
    load(fromDate, toDate);
    let interval;
    if (autoRefresh) interval = setInterval(() => load(fromDate, toDate), 30000);
    return () => clearInterval(interval);
  }, [autoRefresh]);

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

  // ── Search appointment ────────────────────────────────────
  async function doSearch() {
    if (!searchVal.trim()) return;
    setSearching(true); setSearchError(''); setSearchResult(null);
    try {
      if (searchMode === 'appt') {
        const r = await api.get(`/appointments/number/${searchVal.trim().toUpperCase()}`);
        setSearchResult(r.data);
        setWorkflowStep('verify');
      } else {
        // MRN — returns array of today's appointments
        const r = await api.get(`/appointments/today/mrn/${searchVal.trim().toUpperCase()}`);
        if (!r.data || r.data.length === 0) {
          setSearchError('No appointment found for this MRN today.');
        } else if (r.data.length === 1) {
          setSearchResult(r.data[0]);
          setWorkflowStep('verify');
        } else {
          // multiple appointments today — pick the first BOOKED one
          const booked = r.data.find(a => a.status === 'BOOKED') || r.data[0];
          setSearchResult(booked);
          setWorkflowStep('verify');
        }
      }
    } catch {
      setSearchError(searchMode === 'appt'
        ? 'Appointment not found. Check the appointment number.'
        : 'No appointment found for this MRN today.');
    } finally { setSearching(false); }
  }

  // ── Check in ──────────────────────────────────────────────
  async function doCheckIn() {
    if (!searchResult) return;
    try {
      const r = await api.post(`/appointments/${searchResult.id}/checkin`);
      setCheckedInAppt(r.data);
      setWorkflowStep('done');
      setQueueFilter('CHECKED_IN');
      load(fromDate, toDate);
    } catch { setSearchError('Check-in failed. Please try again.'); }
  }

  async function markNoShow(id) {
    try { await api.patch(`/appointments/${id}/status?status=NO_SHOW`); load(fromDate, toDate); } catch {}
  }
  async function updateStatus(id, status) {
    try { await api.patch(`/appointments/${id}/status?status=${status}`); load(fromDate, toDate); } catch {}
  }

  function resetSearch() {
    setSearchVal(''); setSearchResult(null); setSearchError('');
    setWorkflowStep('search'); setCheckedInAppt(null);
    setTimeout(() => searchRef.current?.focus(), 100);
  }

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
        String(a.tokenNumber || '').toLowerCase().includes(q)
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
        <div>
          <h2 style={s.title}>Patient Check-In</h2>
          <p style={s.sub}>{todayLabel}</p>
        </div>
        <div style={{ display:'flex', gap:10, alignItems:'center' }}>
          <label style={{ color:'#6b7280', fontSize:12, display:'flex', alignItems:'center', gap:6, cursor:'pointer' }}>
            <input type="checkbox" checked={autoRefresh} onChange={e => setAutoRefresh(e.target.checked)} />
            Auto-refresh (30s)
          </label>
          <button style={s.btnRefresh} onClick={() => load(fromDate, toDate)}>{loading ? '...' : '↻ Refresh'}</button>
        </div>
      </div>



      <div style={{ display:'grid', gridTemplateColumns:'380px 1fr', gap:20, alignItems:'start' }}>

        {/* ── LEFT PANEL: Search + Verify ── */}
        <div>
          {/* Search panel */}
          <div style={s.card}>
            <div style={s.cardTitle}>Search Appointment</div>

            {/* Mode toggle */}
            <div style={{ display:'flex', background:'#111827', borderRadius:8, padding:3, marginBottom:14 }}>
              {[{ k:'appt', label:'Appointment No.' }, { k:'mrn', label:'Patient MRN' }].map(m => (
                <button key={m.k} onClick={() => { setSearchMode(m.k); resetSearch(); }} style={{
                  flex:1, padding:'7px 0', borderRadius:6, border:'none', cursor:'pointer', fontSize:13, fontWeight:600,
                  background: searchMode===m.k ? '#3b82f6' : 'transparent',
                  color:      searchMode===m.k ? '#fff'    : '#6b7280',
                }}>{m.label}</button>
              ))}
            </div>

            <div style={{ display:'flex', gap:8, marginBottom: searchError ? 8 : 0 }}>
              <input ref={searchRef} style={{ ...s.input, flex:1 }}
                value={searchVal}
                onChange={e => { setSearchVal(e.target.value.toUpperCase()); setSearchError(''); setSearchResult(null); setWorkflowStep('search'); }}
                onKeyDown={e => e.key === 'Enter' && doSearch()}
                placeholder={searchMode === 'appt' ? 'e.g. APT20250115' : 'e.g. MRN20250101'} />
              <button style={s.btnPrimary} onClick={doSearch} disabled={searching}>
                {searching ? '...' : '🔍'}
              </button>
            </div>

            {searchError && (
              <div style={{ color:'#f87171', fontSize:12, marginBottom:12, padding:'8px 12px', background:'rgba(239,68,68,.1)', borderRadius:6 }}>
                {searchError}
              </div>
            )}

            {/* ── VERIFY STEP ── */}
            {workflowStep === 'verify' && searchResult && (
              <div>
                <div style={{ borderTop:'1px solid #374151', margin:'14px 0' }} />
                <div style={s.cardTitle}>Verify Patient</div>

                {/* Patient card */}
                <div style={{ background:'#111827', borderRadius:10, padding:16, marginBottom:14, border:'1px solid #374151' }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:10 }}>
                    <div>
                      <div style={{ color:'#f9fafb', fontWeight:700, fontSize:15 }}>
                        {searchResult.patient?.title} {searchResult.patient?.firstName} {searchResult.patient?.lastName}
                      </div>
                      <div style={{ color:'#60a5fa', fontFamily:'monospace', fontSize:12, marginTop:2 }}>
                        {searchResult.patient?.mrn}
                      </div>
                    </div>
                    <StatusBadge status={searchResult.status} />
                  </div>

                  <InfoRow icon="👨‍⚕️" value={`Dr. ${searchResult.doctor?.firstName} ${searchResult.doctor?.lastName} · ${searchResult.doctor?.specialization || ''}`} />
                  <InfoRow icon="📅" value={`${searchResult.appointmentDate}  ${searchResult.appointmentTime}`} />
                  <InfoRow icon="🏷" value={`${searchResult.visitType} · ${searchResult.priority}`} color={PRIORITY_COLOR[searchResult.priority]} />
                  {searchResult.reasonForVisit && <InfoRow icon="📝" value={searchResult.reasonForVisit} />}
                  {searchResult.patient?.phone && <InfoRow icon="📞" value={searchResult.patient.phone} />}
                </div>

                {/* Appointment details */}
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:14 }}>
                  <DetailBox label="Appointment No." value={searchResult.appointmentNumber} mono />
                  <DetailBox label="Arrival Time" value={searchResult.arrivalTime || 'Not checked in'} />
                  <DetailBox label="Token No." value={searchResult.tokenNumber ? `#${searchResult.tokenNumber}` : 'Not assigned'} />
                  <DetailBox label="Check-In Status" value={STATUS_CFG[searchResult.status]?.label || searchResult.status} />
                </div>

                {/* Actions */}
                {searchResult.status === 'BOOKED' ? (
                  <div style={{ display:'flex', gap:8 }}>
                    {canEdit && (
                      <>
                        <button style={{ ...s.btnPrimary, flex:1, background:'#10b981', fontSize:15, padding:'12px' }}
                          onClick={doCheckIn}>
                          ✓ Mark Checked-In
                        </button>
                        <button style={{ ...s.btnDanger, padding:'12px 14px' }}
                          onClick={async () => { await markNoShow(searchResult.id); resetSearch(); }}>
                          No Show
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <div style={{ background: searchResult.status==='CHECKED_IN'?'rgba(16,185,129,.1)':'rgba(107,114,128,.1)', borderRadius:8, padding:'10px 14px', textAlign:'center' }}>
                    <span style={{ color: STATUS_CFG[searchResult.status]?.color, fontWeight:600, fontSize:13 }}>
                      {STATUS_CFG[searchResult.status]?.label} — {searchResult.status==='CHECKED_IN'?`Token #${searchResult.tokenNumber}`:searchResult.status}
                    </span>
                  </div>
                )}

                <button style={{ ...s.btnSec, width:'100%', marginTop:10, fontSize:12 }} onClick={resetSearch}>
                  ← Search Another
                </button>
              </div>
            )}
          </div>

          {/* ── DONE / CONFIRMATION ── */}
          {workflowStep === 'done' && checkedInAppt && (
            <div style={{ ...s.card, border:'1px solid #10b981', marginTop:14 }}>
              <div style={{ textAlign:'center', padding:'8px 0 16px' }}>
                <div style={{ fontSize:40, marginBottom:8 }}>✅</div>
                <div style={{ color:'#10b981', fontWeight:700, fontSize:16, marginBottom:4 }}>
                  Patient Checked In!
                </div>
                <div style={{ color:'#6b7280', fontSize:13, marginBottom:16 }}>
                  {checkedInAppt.patient?.firstName} {checkedInAppt.patient?.lastName}
                </div>
                <div style={{ background:'#064e3b', borderRadius:10, padding:'14px 20px', marginBottom:16 }}>
                  <div style={{ color:'#6ee7b7', fontSize:11, marginBottom:4 }}>TOKEN NUMBER</div>
                  <div style={{ color:'#fff', fontSize:36, fontWeight:900, fontFamily:'monospace' }}>
                    #{checkedInAppt.tokenNumber}
                  </div>
                </div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, textAlign:'left', marginBottom:14 }}>
                  <DetailBox label="Arrival Time" value={checkedInAppt.arrivalTime} />
                  <DetailBox label="Doctor" value={`Dr. ${checkedInAppt.doctor?.firstName} ${checkedInAppt.doctor?.lastName}`} />
                </div>
                {canEdit && (
                  <button style={{ ...s.btnPrimary, width:'100%' }} onClick={resetSearch}>
                    Check In Next Patient
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ── RIGHT PANEL: Queue ── */}
        <div>
          {/* Unified filter bar */}
          <div style={{ display:'flex', gap:10, marginBottom:16, flexWrap:'wrap', alignItems:'center' }}>
            <input placeholder="Search patient, MRN, appointment…" value={queueSearch} onChange={e => setQueueSearch(e.target.value)}
              style={{ background:'#111827', border:'1px solid #374151', borderRadius:8, padding:'8px 12px',
                       color:'#f9fafb', fontSize:13, outline:'none', flex:'1 1 200px', minWidth:150 }} />
            <input type="date" value={fromDate} onChange={e => { setFromDate(e.target.value); load(e.target.value, toDate); }}
              style={{ background:'#111827', border:'1px solid #374151', borderRadius:8, padding:'8px 10px', color:'#f9fafb', fontSize:13, colorScheme:'dark', outline:'none' }} />
            <span style={{ color:'#6b7280', fontSize:12 }}>to</span>
            <input type="date" value={toDate} onChange={e => { setToDate(e.target.value); load(fromDate, e.target.value); }}
              style={{ background:'#111827', border:'1px solid #374151', borderRadius:8, padding:'8px 10px', color:'#f9fafb', fontSize:13, colorScheme:'dark', outline:'none' }} />
            <select value={queueFilter} onChange={e => setQueueFilter(e.target.value)}
              style={{ background:'#111827', border:'1px solid #374151', borderRadius:8, padding:'8px 12px', color:'#f9fafb', fontSize:13, outline:'none' }}>
              <option value="ALL">All Statuses</option>
              <option value="BOOKED">Waiting/Booked</option>
              <option value="CHECKED_IN">Checked In</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="NO_SHOW">No Show</option>
            </select>
            {(queueSearch || fromDate || toDate || queueFilter !== 'ALL') && (
              <button onClick={() => { setQueueSearch(''); setFromDate(''); setToDate(''); setQueueFilter('ALL'); load('',''); }}
                style={{ background:'#374151', border:'none', borderRadius:8, padding:'8px 12px', color:'#9ca3af', fontSize:12, cursor:'pointer' }}>
                Clear ✕
              </button>
            )}
          </div>

          {/* Queue list */}
          <div style={s.card}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
              <div style={s.cardTitle}>
                {queueFilter === 'ALL' ? `Queue (${sorted.length})` : `${STATUS_CFG[queueFilter]?.label || queueFilter} (${sorted.length})`}
              </div>
              {noShow > 0 && (
                <span style={{ color:'#f87171', fontSize:12 }}>{noShow} No Show{noShow>1?'s':''}</span>
              )}
            </div>

            {sorted.length === 0 ? (
              <div style={{ textAlign:'center', padding:40, color:'#4b5563' }}>
                {queueFilter === 'ALL' ? 'No appointments found' : `No ${STATUS_CFG[queueFilter]?.label} patients`}
              </div>
            ) : (
              <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                {sorted.map((a, idx) => {
                  const sc   = STATUS_CFG[a.status] || {};
                  const isWaiting = a.status === 'BOOKED';
                  const isActive  = a.status === 'CHECKED_IN';
                  return (
                    <div key={a.id} style={{
                      background: isActive ? 'rgba(16,185,129,.06)' : isWaiting ? 'rgba(59,130,246,.04)' : '#111827',
                      border: `1px solid ${isActive ? '#10b98133' : isWaiting ? '#3b82f633' : '#374151'}`,
                      borderRadius:10, padding:'14px 16px',
                      display:'flex', alignItems:'center', gap:14,
                    }}>
                      {/* Token */}
                      <div style={{
                        width:44, height:44, borderRadius:10, flexShrink:0, display:'flex', alignItems:'center', justifyContent:'center',
                        background: a.tokenNumber ? sc.bg : '#1f2937',
                        border: `2px solid ${a.tokenNumber ? sc.color : '#374151'}`,
                        fontWeight:900, fontSize:16, color: a.tokenNumber ? sc.color : '#4b5563',
                        fontFamily:'monospace',
                      }}>
                        {a.tokenNumber ? `#${a.tokenNumber}` : String(idx+1).padStart(2,'0')}
                      </div>

                      {/* Patient info */}
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:2 }}>
                          <span style={{ color:'#f9fafb', fontWeight:700, fontSize:14 }}>
                            {a.patient?.firstName} {a.patient?.lastName}
                          </span>
                          {a.priority !== 'NORMAL' && (
                            <span style={{ background:`${PRIORITY_COLOR[a.priority]}22`, color:PRIORITY_COLOR[a.priority], fontSize:10, fontWeight:700, padding:'1px 6px', borderRadius:20 }}>
                              {a.priority}
                            </span>
                          )}
                        </div>
                        <div style={{ color:'#6b7280', fontSize:11 }}>
                          <span style={{ fontFamily:'monospace', color:'#60a5fa' }}>{a.patient?.mrn}</span>
                          {' · '}Dr. {a.doctor?.firstName} {a.doctor?.lastName}
                          {' · '}{a.appointmentTime}
                        </div>
                        {a.reasonForVisit && (
                          <div style={{ color:'#4b5563', fontSize:11, marginTop:2, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                            {a.reasonForVisit}
                          </div>
                        )}
                        {a.arrivalTime && (
                          <div style={{ color:'#10b981', fontSize:11, marginTop:2 }}>
                            Arrived: {a.arrivalTime}
                          </div>
                        )}
                      </div>

                      {/* Status + Actions */}
                      <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:6, flexShrink:0 }}>
                        <StatusBadge status={a.status} />
                        {canEdit && a.status === 'BOOKED' && (
                          <div style={{ display:'flex', gap:4 }}>
                            <QueueBtn color="#10b981" onClick={() => updateStatus(a.id,'CHECKED_IN')}>Check In</QueueBtn>
                            <QueueBtn color="#6b7280" onClick={() => markNoShow(a.id)}>No Show</QueueBtn>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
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

function InfoRow({ icon, value, color }) {
  return (
    <div style={{ display:'flex', gap:8, alignItems:'flex-start', marginBottom:6 }}>
      <span style={{ fontSize:13 }}>{icon}</span>
      <span style={{ color: color || '#9ca3af', fontSize:12 }}>{value}</span>
    </div>
  );
}

function DetailBox({ label, value, mono }) {
  return (
    <div style={{ background:'#1f2937', borderRadius:6, padding:'8px 12px' }}>
      <div style={{ color:'#6b7280', fontSize:10, fontWeight:600, textTransform:'uppercase', letterSpacing:.5, marginBottom:3 }}>{label}</div>
      <div style={{ color:'#f9fafb', fontSize:13, fontWeight:600, fontFamily: mono?'monospace':'inherit' }}>{value || '—'}</div>
    </div>
  );
}

function QueueBtn({ children, color, onClick }) {
  return (
    <button onClick={onClick} style={{
      background:'transparent', border:`1px solid ${color}44`, color, borderRadius:6,
      padding:'3px 10px', fontSize:11, cursor:'pointer', fontWeight:600,
    }}>{children}</button>
  );
}

const s = {
  page: { padding:24 },
  header: { display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:20 },
  title: { color:'#f9fafb', fontSize:22, fontWeight:700, margin:'0 0 4px' },
  sub: { color:'#6b7280', fontSize:13, margin:0 },
  btnPrimary: { background:'#3b82f6', color:'#fff', border:'none', borderRadius:8, padding:'10px 20px', fontSize:14, fontWeight:600, cursor:'pointer' },
  btnSec: { background:'transparent', color:'#9ca3af', border:'1px solid #374151', borderRadius:8, padding:'9px 16px', fontSize:13, cursor:'pointer' },
  btnDanger: { background:'rgba(239,68,68,.1)', color:'#f87171', border:'1px solid #f8717144', borderRadius:8, fontSize:13, fontWeight:600, cursor:'pointer' },
  btnRefresh: { background:'transparent', color:'#9ca3af', border:'1px solid #374151', borderRadius:8, padding:'9px 16px', fontSize:13, cursor:'pointer' },
  card: { background:'#1f2937', borderRadius:12, padding:20, border:'1px solid #374151' },
  cardTitle: { color:'#60a5fa', fontSize:12, fontWeight:700, textTransform:'uppercase', letterSpacing:1, marginBottom:14 },
  input: { background:'#374151', border:'1px solid #4b5563', borderRadius:6, padding:'9px 12px', color:'#f9fafb', fontSize:14, outline:'none', boxSizing:'border-box' },
};
