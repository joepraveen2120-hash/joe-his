import { useState, useEffect, useRef } from 'react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import FilterPanel from '../../components/common/FilterPanel';

const STATUS_CFG = {
  BOOKED:      { label:'Waiting',     color:'#1d4ed8', bg:'#dbeafe'  },
  CHECKED_IN:  { label:'Checked In',  color:'#16a34a', bg:'#dcfce7'  },
  IN_PROGRESS: { label:'In Progress', color:'#ca8a04', bg:'#fef9c3'  },
  COMPLETED:   { label:'Completed',   color:'#475569', bg:'#f1f5f9'  },
  NO_SHOW:     { label:'No Show',     color:'#dc2626', bg:'#fee2e2'  },
  CANCELLED:   { label:'Cancelled',   color:'#dc2626', bg:'#fee2e2'  },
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
        <div>
          <h2 style={s.title}>Patient Check-In</h2>
          <p style={s.sub}>{todayLabel}</p>
        </div>
        <div style={{ display:'flex', gap:10, alignItems:'center' }}>
          <label style={{ color:'#64748b', fontSize:12, display:'flex', alignItems:'center', gap:6, cursor:'pointer' }}>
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
            <div style={{ display:'flex', background:'#f1f5f9', borderRadius:8, padding:3, marginBottom:14 }}>
              {[{ k:'appt', label:'Appointment No.' }, { k:'mrn', label:'Patient MRN' }].map(m => (
                <button key={m.k} onClick={() => { setSearchMode(m.k); resetSearch(); }} style={{
                  flex:1, padding:'7px 0', borderRadius:6, border:'none', cursor:'pointer', fontSize:13, fontWeight:600,
                  background: searchMode===m.k ? '#1d4ed8' : 'transparent',
                  color:      searchMode===m.k ? '#fff'    : '#64748b',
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
              <div style={{ color:'#dc2626', fontSize:12, marginBottom:12, padding:'8px 12px', background:'#fee2e2', borderRadius:6 }}>
                {searchError}
              </div>
            )}

            {/* ── VERIFY STEP ── */}
            {workflowStep === 'verify' && searchResult && (
              <div>
                <div style={{ borderTop:'1px solid #e2e8f0', margin:'14px 0' }} />
                <div style={s.cardTitle}>Verify Patient</div>

                {/* Patient card */}
                <div style={{ background:'#f8fafc', borderRadius:10, padding:16, marginBottom:14, border:'1px solid #e2e8f0' }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:10 }}>
                    <div>
                      <div style={{ color:'#0f172a', fontWeight:700, fontSize:15 }}>
                        {searchResult.patient?.title} {searchResult.patient?.firstName} {searchResult.patient?.lastName}
                      </div>
                      <div style={{ color:'#1d4ed8', fontFamily:'monospace', fontSize:12, marginTop:2 }}>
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
                        <button style={{ ...s.btnPrimary, flex:1, background:'#16a34a', fontSize:15, padding:'12px' }}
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
                  <div style={{ background: searchResult.status==='CHECKED_IN'?'#dcfce7':'#f1f5f9', borderRadius:8, padding:'10px 14px', textAlign:'center' }}>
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
            <div style={{ ...s.card, border:'1px solid #16a34a', marginTop:14 }}>
              <div style={{ textAlign:'center', padding:'8px 0 16px' }}>
                <div style={{ fontSize:40, marginBottom:8 }}>✅</div>
                <div style={{ color:'#16a34a', fontWeight:700, fontSize:16, marginBottom:4 }}>
                  Patient Checked In!
                </div>
                <div style={{ color:'#64748b', fontSize:13, marginBottom:16 }}>
                  {checkedInAppt.patient?.firstName} {checkedInAppt.patient?.lastName}
                </div>
                <div style={{ background:'#dcfce7', border:'1px solid #16a34a', borderRadius:10, padding:'14px 20px', marginBottom:16 }}>
                  <div style={{ color:'#16a34a', fontSize:11, marginBottom:4, fontWeight:600 }}>TOKEN NUMBER</div>
                  <div style={{ color:'#15803d', fontSize:36, fontWeight:900, fontFamily:'monospace' }}>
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
          {/* Queue list */}
          <div style={s.card}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:16, marginBottom:14 }}>
              <div style={s.cardTitle}>
                {queueFilter === 'ALL' ? `Queue (${sorted.length})` : `${STATUS_CFG[queueFilter]?.label || queueFilter} (${sorted.length})`}
              </div>
              <div style={{ position:'relative', flex:'0 1 280px', minWidth:180 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round"
                  style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', pointerEvents:'none' }}>
                  <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
                </svg>
                <input
                  placeholder="Search patients, MRN, appointment…"
                  value={queueSearch}
                  onChange={e => setQueueSearch(e.target.value)}
                  style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0',
                           borderRadius:8, padding:'8px 12px 8px 32px',
                           color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' }}
                />
              </div>
              <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                {noShow > 0 && (
                  <span style={{ color:'#f87171', fontSize:12 }}>{noShow} No Show{noShow>1?'s':''}</span>
                )}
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
                    setQueueSearch(''); setFromDate(''); setToDate('');
                    setQueueFilter('ALL'); load('', '');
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

            {sorted.length === 0 ? (
              <div style={{ textAlign:'center', padding:40, color:'#94a3b8' }}>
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
                      background: isActive ? '#f0fdf4' : isWaiting ? '#eff6ff' : '#ffffff',
                      border: `1px solid ${isActive ? '#bbf7d0' : isWaiting ? '#bfdbfe' : '#e2e8f0'}`,
                      borderRadius:10, padding:'14px 16px',
                      display:'flex', alignItems:'center', gap:14,
                    }}>
                      {/* Token */}
                      <div style={{
                        width:44, height:44, borderRadius:10, flexShrink:0, display:'flex', alignItems:'center', justifyContent:'center',
                        background: a.tokenNumber ? sc.bg : '#f1f5f9',
                        border: `2px solid ${a.tokenNumber ? sc.color : '#e2e8f0'}`,
                        fontWeight:900, fontSize:16, color: a.tokenNumber ? sc.color : '#94a3b8',
                        fontFamily:'monospace',
                      }}>
                        {a.tokenNumber ? `#${a.tokenNumber}` : String(idx+1).padStart(2,'0')}
                      </div>

                      {/* Patient info */}
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:2 }}>
                          <span style={{ color:'#0f172a', fontWeight:700, fontSize:14 }}>
                            {a.patient?.firstName} {a.patient?.lastName}
                          </span>
                          {a.priority !== 'NORMAL' && (
                            <span style={{ background:`${PRIORITY_COLOR[a.priority]}22`, color:PRIORITY_COLOR[a.priority], fontSize:10, fontWeight:700, padding:'1px 6px', borderRadius:20 }}>
                              {a.priority}
                            </span>
                          )}
                        </div>
                        <div style={{ color:'#64748b', fontSize:11 }}>
                          <span style={{ fontFamily:'monospace', color:'#1d4ed8' }}>{a.patient?.mrn}</span>
                          {' · '}Dr. {a.doctor?.firstName} {a.doctor?.lastName}
                          {' · '}{a.appointmentTime}
                        </div>
                        {a.reasonForVisit && (
                          <div style={{ color:'#94a3b8', fontSize:11, marginTop:2, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                            {a.reasonForVisit}
                          </div>
                        )}
                        {a.arrivalTime && (
                          <div style={{ color:'#16a34a', fontSize:11, marginTop:2 }}>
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
      <span style={{ color: color || '#64748b', fontSize:12 }}>{value}</span>
    </div>
  );
}

function DetailBox({ label, value, mono }) {
  return (
    <div style={{ background:'#f8fafc', borderRadius:6, padding:'8px 12px', border:'1px solid #e2e8f0' }}>
      <div style={{ color:'#64748b', fontSize:10, fontWeight:600, textTransform:'uppercase', letterSpacing:.5, marginBottom:3 }}>{label}</div>
      <div style={{ color:'#0f172a', fontSize:13, fontWeight:600, fontFamily: mono?'monospace':'inherit' }}>{value || '—'}</div>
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
  title: { color:'#0f172a', fontSize:22, fontWeight:700, margin:'0 0 4px' },
  sub: { color:'#64748b', fontSize:13, margin:0 },
  btnPrimary: { background:'#1d4ed8', color:'#fff', border:'none', borderRadius:8, padding:'10px 20px', fontSize:14, fontWeight:600, cursor:'pointer' },
  btnSec: { background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius:8, padding:'9px 16px', fontSize:13, cursor:'pointer' },
  btnDanger: { background:'#fee2e2', color:'#dc2626', border:'1px solid #fca5a5', borderRadius:8, fontSize:13, fontWeight:600, cursor:'pointer' },
  btnRefresh: { background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius:8, padding:'9px 16px', fontSize:13, cursor:'pointer' },
  card: { background:'#ffffff', borderRadius:12, padding:20, border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  cardTitle: { color:'#0f172a', fontSize:14, fontWeight:600, marginBottom:14 },
  input: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'9px 12px', color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' },
};
