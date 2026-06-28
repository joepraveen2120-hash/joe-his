import { useState, useEffect, useRef } from 'react';
import { Check, ArrowLeft, ArrowRight } from 'lucide-react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import FilterPanel from '../../components/common/FilterPanel';

const VISIT_TYPES = ['OPD','REVIEW','EMERGENCY','PROCEDURE','FOLLOW_UP'];
const PRIORITIES  = ['NORMAL','URGENT','EMERGENCY'];
const DAYS        = ['MON','TUE','WED','THU','FRI','SAT','SUN'];

function makeDefaultSlots() {
  function f12(hh, mm) {
    const ap = hh >= 12 ? 'PM' : 'AM';
    const h12 = hh % 12 === 0 ? 12 : hh % 12;
    return `${h12}:${String(mm).padStart(2,'0')} ${ap}`;
  }
  const result = [];
  for (let h = 8; h < 18; h++) {
    for (let m = 0; m < 60; m += 30) {
      const time = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
      const endTotalMins = h * 60 + m + 30;
      const eh = Math.floor(endTotalMins / 60);
      const em = endTotalMins % 60;
      const endTime = `${String(eh).padStart(2,'0')}:${String(em).padStart(2,'0')}`;
      result.push({
        time, endTime,
        display: `${f12(h, m)} – ${f12(eh, em)}`,
        available: true, bookedCount: 0, maxPatients: 1,
        slotDurationMinutes: 30,
      });
    }
  }
  return result;
}

const STATUS_STYLE = {
  BOOKED:      { bg:'#dbeafe', color:'#1e3a5f' },
  CHECKED_IN:  { bg:'#dcfce7', color:'#16a34a' },
  IN_PROGRESS: { bg:'#fef9c3', color:'#ca8a04' },
  COMPLETED:   { bg:'#f0fdf4', color:'#15803d' },
  NO_SHOW:     { bg:'#fee2e2', color:'#dc2626' },
  CANCELLED:   { bg:'#f1f5f9', color:'#64748b' },
};

const PRIORITY_STYLE = {
  NORMAL:    { bg:'#f1f5f9', color:'#64748b' },
  URGENT:    { bg:'#fef9c3', color:'#ca8a04' },
  EMERGENCY: { bg:'#fee2e2', color:'#dc2626' },
};

// Department → color mapping for avatar circles
const DEPT_COLORS = [
  '#3b82f6','#8b5cf6','#10b981','#f59e0b','#ef4444',
  '#06b6d4','#ec4899','#84cc16','#f97316','#6366f1',
];
function deptColor(deptId) {
  if (!deptId) return '#6b7280';
  return DEPT_COLORS[Number(deptId) % DEPT_COLORS.length];
}

const emptyForm = {
  doctorId:'', departmentId:'',
  appointmentDate:'', appointmentTime:'',
  patientMrn:'', visitType:'OPD', priority:'NORMAL',
  reasonForVisit:'', remarks:'',
};

// Build 7 ISO date strings starting from Sunday of the week containing `date`
// Format a Date object to local YYYY-MM-DD (avoids UTC offset shifting the date)
function localISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getWeekDates(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  const sunday = new Date(d);
  sunday.setDate(d.getDate() - d.getDay());
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(sunday);
    x.setDate(sunday.getDate() + i);
    return localISO(x);
  });
}

// Format ISO date → "Thursday, 19 Jun 2026"
function fmtLongDate(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-GB', {
    weekday:'long', day:'2-digit', month:'short', year:'numeric'
  });
}

// Format ISO date → "Mon 19"
function fmtShortDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  const wd = d.toLocaleDateString('en-GB', { weekday:'short' });
  return `${wd} ${d.getDate()}`;
}

// "08:30" → pixel offset from top of grid (grid starts at 08:00, each 30min = 48px)
function timeToOffset(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return ((h - 8) * 60 + m) / 30 * 48;
}

// Duration in minutes → pixel height
function durationToHeight(mins) {
  return (mins / 30) * 48;
}

// Patient search for the left panel — search by name or MRN, pick from dropdown
function LeftPanelPatientSearch({ patientInfo, setPatientInfo, set }) {
  const [query, setQuery]         = useState('');
  const [results, setResults]     = useState([]);
  const [searching, setSearching] = useState(false);
  const [showDrop, setShowDrop]   = useState(false);
  const debounceRef               = useRef(null);

  function handleChange(e) {
    const v = e.target.value;
    setQuery(v);
    setPatientInfo(null);
    set('patientMrn', '');
    if (!v.trim()) { setResults([]); setShowDrop(false); return; }
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const r = await api.get(`/patients/search?q=${encodeURIComponent(v.trim())}`);
        setResults(r.data.slice(0, 8));
        setShowDrop(true);
      } catch { setResults([]); }
      finally { setSearching(false); }
    }, 280);
  }

  function selectPatient(p) {
    setPatientInfo(p);
    set('patientMrn', p.mrn);
    setQuery(`${p.title ? p.title + ' ' : ''}${p.firstName} ${p.lastName}`);
    setResults([]);
    setShowDrop(false);
  }

  function clearPatient() {
    setPatientInfo(null);
    set('patientMrn', '');
    setQuery('');
    setResults([]);
    setShowDrop(false);
  }

  if (patientInfo) {
    return (
      <div style={{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:7, padding:'8px 10px', display:'flex', alignItems:'flex-start', justifyContent:'space-between' }}>
        <div>
          <div style={{ color:'#15803d', fontWeight:700, fontSize:12, display:'flex', alignItems:'center', gap:4 }}>
            <Check size={13} /> {patientInfo.title} {patientInfo.firstName} {patientInfo.lastName}
          </div>
          <div style={{ color:'#16a34a', fontSize:11, marginTop:2 }}>{patientInfo.mrn} · {patientInfo.gender}</div>
          {patientInfo.phone && <div style={{ color:'#15803d', fontSize:11 }}>{patientInfo.phone}</div>}
        </div>
        <button onClick={clearPatient} style={{ background:'none', border:'none', color:'#94a3b8', cursor:'pointer', fontSize:14, padding:'0 2px', flexShrink:0 }}>✕</button>
      </div>
    );
  }

  return (
    <div style={{ position:'relative' }}>
      <div style={{ position:'relative' }}>
        <input
          style={{
            width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0',
            borderRadius:6, padding:'6px 28px 6px 8px', color:'#0f172a',
            fontSize:12, outline:'none', boxSizing:'border-box',
          }}
          value={query}
          onChange={handleChange}
          onFocus={() => results.length > 0 && setShowDrop(true)}
          onBlur={() => setTimeout(() => setShowDrop(false), 150)}
          placeholder="Search by name or MRN..."
        />
        <span style={{ position:'absolute', right:8, top:'50%', transform:'translateY(-50%)', color:'#94a3b8', fontSize:12, pointerEvents:'none' }}>
          {searching ? '⟳' : '↗'}
        </span>
      </div>
      {showDrop && results.length > 0 && (
        <div style={{
          position:'absolute', top:'calc(100% + 4px)', left:0, right:0, zIndex:500,
          background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:8,
          boxShadow:'0 8px 24px rgba(0,0,0,.1)', maxHeight:200, overflowY:'auto',
        }}>
          {results.map(p => (
            <div key={p.id}
              onMouseDown={() => selectPatient(p)}
              style={{ padding:'8px 10px', cursor:'pointer', borderBottom:'1px solid #f1f5f9' }}
              onMouseEnter={e => e.currentTarget.style.background='#f8fafc'}
              onMouseLeave={e => e.currentTarget.style.background=''}
            >
              <div style={{ color:'#0f172a', fontSize:12, fontWeight:600 }}>
                {p.title} {p.firstName} {p.lastName}
              </div>
              <div style={{ color:'#64748b', fontSize:11 }}>{p.mrn} · {p.phone}</div>
            </div>
          ))}
        </div>
      )}
      {showDrop && results.length === 0 && !searching && query.length > 1 && (
        <div style={{
          position:'absolute', top:'calc(100% + 4px)', left:0, right:0, zIndex:500,
          background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:8,
          padding:'8px 10px', color:'#64748b', fontSize:12,
        }}>
          No patients found
        </div>
      )}
    </div>
  );
}

// Tooltip popover for booked slots — shown on hover
function SlotTooltip({ appt }) {
  const ss = STATUS_STYLE[appt.status] || {};
  function fmt12t(t) {
    if (!t) return '';
    const [h, m] = t.split(':').map(Number);
    const ap = h >= 12 ? 'PM' : 'AM';
    return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2,'0')} ${ap}`;
  }
  return (
    <div style={{
      background:'#ffffff', border:'1px solid #e2e8f0',
      borderRadius:10, padding:'12px 14px', boxShadow:'0 8px 32px rgba(0,0,0,.1)',
      minWidth:210, maxWidth:270, pointerEvents:'none',
    }}>
      {/* Patient name */}
      <div style={{ color:'#0f172a', fontWeight:700, fontSize:13, marginBottom:2 }}>
        {appt.patient?.title} {appt.patient?.firstName} {appt.patient?.lastName}
      </div>
      <div style={{ color:'#64748b', fontSize:11, marginBottom:8 }}>{appt.patient?.mrn}</div>

      {/* Time + status badges */}
      <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:8 }}>
        <span style={{ padding:'2px 8px', borderRadius:10, fontSize:11, fontWeight:700, background: ss.bg, color: ss.color }}>
          {appt.status?.replace(/_/g,' ')}
        </span>
        <span style={{ padding:'2px 8px', borderRadius:10, fontSize:11, fontWeight:600, background:'#dbeafe', color:'#1e3a5f' }}>
          {fmt12t(appt.appointmentTime)}
        </span>
      </div>

      {/* Details grid */}
      <div style={{ display:'flex', flexDirection:'column', gap:3 }}>
        {appt.visitType && (
          <div style={{ display:'flex', gap:6 }}>
            <span style={{ color:'#94a3b8', fontSize:11, width:72 }}>Visit Type</span>
            <span style={{ color:'#374151', fontSize:11, fontWeight:600 }}>{appt.visitType}</span>
          </div>
        )}
        {appt.priority && appt.priority !== 'NORMAL' && (
          <div style={{ display:'flex', gap:6 }}>
            <span style={{ color:'#94a3b8', fontSize:11, width:72 }}>Priority</span>
            <span style={{ color:'#ca8a04', fontSize:11, fontWeight:600 }}>{appt.priority}</span>
          </div>
        )}
        {appt.reasonForVisit && (
          <div style={{ display:'flex', gap:6 }}>
            <span style={{ color:'#94a3b8', fontSize:11, width:72, flexShrink:0 }}>Reason</span>
            <span style={{ color:'#374151', fontSize:11 }}>{appt.reasonForVisit}</span>
          </div>
        )}
        {appt.patient?.phone && (
          <div style={{ display:'flex', gap:6 }}>
            <span style={{ color:'#94a3b8', fontSize:11, width:72 }}>Phone</span>
            <span style={{ color:'#374151', fontSize:11 }}>{appt.patient.phone}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Appointments() {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('APPOINTMENTS_CREATE');
  const canEdit   = hasPermission('APPOINTMENTS_EDIT');

  const [view, setView]           = useState('list');   // 'list' | 'book'
  const [step, setStep]           = useState(0);

  // Reference data
  const [doctors, setDoctors]     = useState([]);
  const [depts, setDepts]         = useState([]);
  const [slots, setSlots]         = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [doctorAppts, setDoctorAppts] = useState([]);   // appointments for selected doctor

  // List view
  const [appointments, setAppts]  = useState([]);
  const [loading, setLoading]     = useState(false);
  const [fromDate, setFromDate]           = useState('');
  const [toDate, setToDate]               = useState('');
  const [statusFilter, setStatusFilter]   = useState('ALL');
  const [doctorFilter, setDoctorFilter]   = useState('ALL');
  const [apptSearch, setApptSearch]       = useState('');

  // Booking form
  const [form, setForm]           = useState(emptyForm);
  const [selectedDoctor, setSelDoctor] = useState(null);
  const [patientInfo, setPatientInfo]  = useState(null);
  const [mrnLookup, setMrnLookup]  = useState('');
  const [mrnLoading, setMrnLoading] = useState(false);
  const [mrnError, setMrnError]    = useState('');
  const [saving, setSaving]        = useState(false);
  const [error, setError]          = useState('');
  const [bookedAppt, setBookedAppt] = useState(null);   // confirmation

  // Calendar / Teams-style state
  const [calDate, setCalDate]         = useState(today());
  const [weekDates, setWeekDates]     = useState(() => getWeekDates(today()));
  const [deptFilter, setDeptFilter]   = useState('');
  const [tooltip, setTooltip]         = useState(null); // { appt, x, y }
  const [hoveredSlot, setHoveredSlot] = useState(null); // slot.time string
  const gridRef = useRef(null);

  // Drag-to-book state
  const [drag, setDrag]               = useState(null);  // { startY, currentY, startTime, endTime }
  const [dragPopup, setDragPopup]     = useState(null);  // { startTime, endTime, anchorY }
  const isDragging = useRef(false);

  useEffect(() => { loadDoctors(); loadDepts(); }, []);
  useEffect(() => { loadAppts(); }, [fromDate, toDate]);

  // When doctor or calDate changes in book view, reload slots + appts
  useEffect(() => {
    if (view === 'book' && form.doctorId) {
      loadSlots(form.doctorId, calDate);
      loadDoctorAppts(form.doctorId);
    }
  }, [form.doctorId, calDate, view]);

  // Keep weekDates in sync with calDate
  useEffect(() => {
    setWeekDates(getWeekDates(calDate));
  }, [calDate]);

  function today() { return localISO(new Date()); }

  async function loadAppts() {
    setLoading(true);
    try {
      const params = (fromDate || toDate) ? `?from=${fromDate || ''}&to=${toDate || ''}` : '';
      setAppts((await api.get(`/appointments${params}`)).data);
    }
    catch { setAppts([]); } finally { setLoading(false); }
  }
  async function loadDoctors() {
    try { setDoctors((await api.get('/doctors')).data); } catch {}
  }
  async function loadDepts() {
    try { setDepts((await api.get('/departments/active')).data); } catch {}
  }
  async function loadSlots(doctorId, date) {
    if (!doctorId || !date) return;
    setLoadingSlots(true); setSlots([]);
    try {
      const r = await api.get(`/doctor-schedules/slots?doctorId=${doctorId}&date=${date}`);
      setSlots(r.data.length > 0 ? r.data : makeDefaultSlots());
    } catch { setSlots(makeDefaultSlots()); }
    finally { setLoadingSlots(false); }
  }
  async function loadDoctorAppts(doctorId) {
    if (!doctorId) { setDoctorAppts([]); return; }
    try {
      const r = await api.get(`/appointments/doctor/${doctorId}`);
      setDoctorAppts(r.data.filter(a => a.status !== 'CANCELLED' && a.status !== 'NO_SHOW'));
    } catch { setDoctorAppts([]); }
  }

  // ── MRN lookup ────────────────────────────────────────────
  async function lookupMrn() {
    if (!mrnLookup.trim()) return;
    setMrnLoading(true); setMrnError(''); setPatientInfo(null);
    try {
      const r = await api.get(`/patients/mrn/${mrnLookup.trim().toUpperCase()}`);
      setPatientInfo(r.data);
      set('patientMrn', r.data.mrn);
    } catch {
      setMrnError('Patient not found. Check MRN or register first.');
    } finally { setMrnLoading(false); }
  }

  function set(f, v) { setForm(x => ({ ...x, [f]: v })); }

  // ── Step navigation ────────────────────────────────────────
  function nextStep() {
    if (step === 0) {
      if (!form.doctorId) return setError('Please select a doctor');
    }
    if (step === 1) {
      if (!form.appointmentDate) return setError('Please select a date');
      if (!form.appointmentTime) return setError('Please select a time slot');
    }
    if (step === 2) {
      if (!patientInfo) return setError('Please verify patient MRN');
      if (!form.reasonForVisit.trim()) return setError('Reason for Visit is required');
    }
    setError('');
    setStep(s => s + 1);
  }
  function prevStep() { setError(''); setStep(s => s - 1); }

  function startBook() {
    if (!canCreate) return;
    const t = today();
    setForm(emptyForm); setStep(0); setSelDoctor(null);
    setPatientInfo(null); setMrnLookup(''); setMrnError('');
    setSlots([]); setError(''); setBookedAppt(null); setDoctorAppts([]);
    setCalDate(t); setWeekDates(getWeekDates(t));
    setDeptFilter(''); setTooltip(null); setHoveredSlot(null);
    setView('book');
  }

  function fmt12(timeStr) {
    if (!timeStr) return '';
    const [h, m] = timeStr.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m).padStart(2,'0')} ${ampm}`;
  }

  // Convert pixel Y offset (relative to grid top) to "HH:MM" snapped to 15-min
  function yToTime(y, gridHeight) {
    const GRID_START_H = 8, SLOT_H = 48;
    const clampedY = Math.max(0, Math.min(y, gridHeight));
    const totalMins = (clampedY / SLOT_H) * 30 + GRID_START_H * 60;
    const snapped = Math.round(totalMins / 15) * 15;
    const hh = Math.floor(snapped / 60);
    const mm = snapped % 60;
    const safeh = Math.max(8, Math.min(19, hh));
    return `${String(safeh).padStart(2,'0')}:${String(mm).padStart(2,'0')}`;
  }

  function onGridMouseDown(e) {
    if (!form.doctorId) return;   // must have doctor selected
    if (e.button !== 0) return;
    e.preventDefault();
    const rect = gridRef.current.getBoundingClientRect();
    const startY = e.clientY - rect.top + gridRef.current.parentElement.scrollTop;
    const startTime = yToTime(startY, gridRef.current.offsetHeight);
    isDragging.current = true;
    setDrag({ startY, currentY: startY, startTime, endTime: startTime });
    setDragPopup(null);
    setTooltip(null);
  }

  function onGridMouseMove(e) {
    if (!isDragging.current || !drag) return;
    const rect = gridRef.current.getBoundingClientRect();
    const currentY = e.clientY - rect.top + gridRef.current.parentElement.scrollTop;
    const endTime = yToTime(currentY, gridRef.current.offsetHeight);
    setDrag(d => ({ ...d, currentY, endTime }));
  }

  function onGridMouseUp(e) {
    if (!isDragging.current || !drag) return;
    isDragging.current = false;
    const rect = gridRef.current.getBoundingClientRect();
    const endY = e.clientY - rect.top + gridRef.current.parentElement.scrollTop;
    const endTime = yToTime(endY, gridRef.current.offsetHeight);

    // Determine order (drag up or down)
    let startTime = drag.startTime;
    let finalEnd  = endTime;
    if (startTime > finalEnd) { [startTime, finalEnd] = [finalEnd, startTime]; }

    // Minimum 15 min
    if (startTime === finalEnd) {
      const [h, m] = startTime.split(':').map(Number);
      const nm = h * 60 + m + 15;
      finalEnd = `${String(Math.floor(nm/60)).padStart(2,'0')}:${String(nm%60).padStart(2,'0')}`;
    }

    // Block drag on past date/time
    if (isPast(calDate, startTime)) {
      setDrag(null);
      setError('Cannot book an appointment in the past.');
      return;
    }

    // Snap form time to startTime
    set('appointmentDate', calDate);
    set('appointmentTime', startTime);

    // Show popup anchored to mouse position on screen
    setDragPopup({ startTime, endTime: finalEnd, anchorY: e.clientY, anchorX: e.clientX });
    setDrag(null);
  }

  function onGridMouseLeave() {
    if (isDragging.current && drag) {
      isDragging.current = false;
      setDrag(null);
    }
  }

  // Returns true if the given date+time is in the past
  function isPast(dateStr, timeStr) {
    if (!dateStr) return false;
    const t = timeStr ? timeStr.slice(0, 5) : '00:00';
    return new Date(`${dateStr}T${t}:00`) < new Date();
  }

  // ── Save appointment ───────────────────────────────────────
  async function save() {
    if (isPast(form.appointmentDate, form.appointmentTime)) {
      setError('Cannot book an appointment in the past.');
      return;
    }
    setSaving(true); setError('');
    try {
      const payload = {
        patientMrn: form.patientMrn,
        doctor: { id: Number(form.doctorId) },
        department: form.departmentId ? { id: Number(form.departmentId) } : null,
        appointmentDate: form.appointmentDate,
        appointmentTime: form.appointmentTime,
        visitType: form.visitType,
        priority: form.priority,
        reasonForVisit: form.reasonForVisit,
        remarks: form.remarks,
      };
      const r = await api.post('/appointments', payload);
      setBookedAppt(r.data);
      await loadAppts();
      // Refresh doctor calendar so the new slot appears immediately
      if (form.doctorId) await loadDoctorAppts(form.doctorId);
    } catch (e) {
      const msg = e.response?.data?.message || e.response?.data || 'Booking failed';
      setError(typeof msg === 'string' ? msg : 'This time slot is already booked for the selected doctor.');
    }
    finally { setSaving(false); }
  }

  async function updateStatus(id, status) {
    try {
      await api.patch(`/appointments/${id}/status?status=${status}`);
      setStatusFilter('ALL');
      loadAppts();
    }
    catch {}
  }

  // ── Filtered list ──────────────────────────────────────────
  const filtered = appointments.filter(a => {
    const ms = statusFilter === 'ALL' || a.status === statusFilter;
    const md = doctorFilter === 'ALL' || String(a.doctor?.id) === doctorFilter;
    const q = apptSearch.toLowerCase();
    const matchSearch = !q ||
      `${a.patient?.firstName || ''} ${a.patient?.lastName || ''}`.toLowerCase().includes(q) ||
      (a.patient?.mrn || '').toLowerCase().includes(q) ||
      (a.appointmentNumber || '').toLowerCase().includes(q) ||
      `${a.doctor?.firstName || ''} ${a.doctor?.lastName || ''}`.toLowerCase().includes(q) ||
      (a.doctor?.specialization || '').toLowerCase().includes(q) ||
      (a.department?.name || '').toLowerCase().includes(q) ||
      (a.status || '').toLowerCase().includes(q) ||
      (a.visitType || '').toLowerCase().includes(q) ||
      (a.priority || '').toLowerCase().includes(q) ||
      (a.appointmentDate || '').toLowerCase().includes(q) ||
      (a.appointmentTime || '').toLowerCase().includes(q) ||
      (a.patient?.phone || '').toLowerCase().includes(q) ||
      String(a.tokenNumber || '').toLowerCase().includes(q);
    return ms && md && matchSearch;
  });

  const stats = {};
  Object.keys(STATUS_STYLE).forEach(s => { stats[s] = appointments.filter(a => a.status === s).length; });

  // ════════════════════════════════════════════════════════════
  // BOOKING CONFIRMATION SCREEN
  // ════════════════════════════════════════════════════════════
  if (view === 'book' && bookedAppt) {
    const doc = doctors.find(d => String(d.id) === String(form.doctorId));
    return (
      <div style={s.page}>
        <div style={{ textAlign:'center', padding: '40px 20px' }}>
          <div style={{ fontSize:48, color:'#0891b2', fontWeight:900, marginBottom:16 }}><Check size={48} /></div>
          <h2 style={{ color:'#15803d', fontSize: 24, fontWeight: 700, margin:'0 0 8px' }}>Appointment Confirmed!</h2>
          <p style={{ color:'#64748b', fontSize: 14, marginBottom: 32 }}>The appointment has been booked successfully.</p>

          <div style={{ background:'#ffffff', borderRadius: 16, padding: 28, maxWidth: 480, margin:'0 auto', border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
            <div style={{ background:'#dbeafe', borderRadius: 10, padding: '16px 20px', marginBottom: 20 }}>
              <div style={{ color:'#64748b', fontSize: 12, marginBottom: 4 }}>APPOINTMENT NUMBER</div>
              <div style={{ color:'#1e3a5f', fontFamily:'monospace', fontSize: 24, fontWeight: 700 }}>{bookedAppt.appointmentNumber}</div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap: 16, textAlign:'left' }}>
              <ConfirmRow label="Patient" value={`${patientInfo?.firstName} ${patientInfo?.lastName}`} />
              <ConfirmRow label="MRN" value={patientInfo?.mrn} mono />
              <ConfirmRow label="Doctor" value={`Dr. ${doc?.firstName} ${doc?.lastName}`} />
              <ConfirmRow label="Specialization" value={doc?.specialization} />
              <ConfirmRow label="Date" value={form.appointmentDate} />
              <ConfirmRow label="Time" value={slots.find(sl => sl.time === form.appointmentTime)?.display || form.appointmentTime} />
              <ConfirmRow label="Visit Type" value={form.visitType} />
              <ConfirmRow label="Priority" value={form.priority} />
            </div>
            {form.reasonForVisit && (
              <div style={{ marginTop: 16, textAlign:'left', borderTop:'1px solid #f1f5f9', paddingTop: 14 }}>
                <div style={{ color:'#64748b', fontSize: 11, marginBottom: 4 }}>REASON FOR VISIT</div>
                <div style={{ color:'#0f172a', fontSize: 13 }}>{form.reasonForVisit}</div>
              </div>
            )}
          </div>

          <div style={{ display:'flex', gap: 12, justifyContent:'center', marginTop: 24 }}>
            {canCreate && <button style={s.btnPrimary} onClick={startBook}>+ Book Another</button>}
            <button style={s.btnSec} onClick={() => { setView('list'); setBookedAppt(null); }}>Go to Appointments</button>
          </div>
        </div>
      </div>
    );
  }

  // ════════════════════════════════════════════════════════════
  // BOOKING WIZARD — Teams/Outlook-style calendar UI
  // ════════════════════════════════════════════════════════════
  if (view === 'book') {
    const doc = doctors.find(d => String(d.id) === String(form.doctorId));

    // Doctors filtered by dept selector in left panel
    const visibleDoctors = doctors.filter(d =>
      d.status === 'ACTIVE' && (!deptFilter || String(d.department?.id) === deptFilter)
    );

    // Appointments for the selected day (for calendar rendering)
    // Guard: skip appts whose time falls outside the 08:00-20:00 grid
    const dayAppts = doctorAppts.filter(a => {
      if (a.appointmentDate !== calDate) return false;
      if (!a.appointmentTime) return false;
      const h = parseInt(a.appointmentTime.split(':')[0], 10);
      return h >= 8 && h < 20;
    });

    // Free slots for the selected day
    const freeSlots = slots.filter(sl => sl.available);

    // Grid constants
    const GRID_START_H = 8;   // 08:00
    const GRID_END_H   = 20;  // 20:00
    const SLOT_H       = 48;  // px per 30-min row
    const TOTAL_ROWS   = (GRID_END_H - GRID_START_H) * 2; // 24 rows
    const GRID_HEIGHT  = TOTAL_ROWS * SLOT_H; // 1152px
    const TIME_GUTTER  = 56;  // px

    // Build time labels for left gutter
    const timeLabels = [];
    for (let h = GRID_START_H; h < GRID_END_H; h++) {
      for (let m = 0; m < 60; m += 30) {
        const hh = h % 12 === 0 ? 12 : h % 12;
        const ampm = h >= 12 ? 'PM' : 'AM';
        const label = m === 0 ? `${hh}:00 ${ampm}` : `${hh}:30`;
        timeLabels.push({ label, h, m });
      }
    }

    // Slot click handler
    function handleSlotClick(slot) {
      if (isPast(calDate, slot.time)) return;
      set('appointmentDate', calDate);
      set('appointmentTime', slot.time);
      setTooltip(null);
    }

    // Booked appt click — show tooltip
    function handleApptClick(e, appt) {
      e.stopPropagation();
      const rect = e.currentTarget.getBoundingClientRect();
      setTooltip({ appt, x: rect.right + 8, y: rect.top });
    }

    // Confirm button enabled check
    const isSlotPast = isPast(form.appointmentDate, form.appointmentTime);
    const canConfirm = !!form.doctorId && !!form.appointmentTime && !!patientInfo && !!form.reasonForVisit.trim() && !isSlotPast;

    // Week nav: go to prev/next week
    function prevWeek() {
      const d = new Date(weekDates[0] + 'T00:00:00');
      d.setDate(d.getDate() - 7);
      setCalDate(localISO(d));
    }
    function nextWeek() {
      const d = new Date(weekDates[0] + 'T00:00:00');
      d.setDate(d.getDate() + 7);
      setCalDate(localISO(d));
    }

    return (
      <div style={s.page} onClick={() => setTooltip(null)}>
        {/* Page header */}
        <div style={s.header}>
          <div>
            <h2 style={s.title}>Book Appointment</h2>
            <p style={s.sub}>Teams-style scheduler — select doctor, pick a slot, fill details</p>
          </div>
          <button style={{ ...s.btnSec, display:'flex', alignItems:'center', gap:6 }} onClick={() => setView('list')}><ArrowLeft size={14} /> Back to List</button>
        </div>

        {error && (
          <div style={{ background:'#fef2f2', border:'1px solid #fecaca', color:'#dc2626', borderRadius:8, padding:'10px 16px', marginBottom:16, fontSize:13 }}>
            {error}
          </div>
        )}

        {/* Two-column layout */}
        <div style={{ display:'flex', gap:0, height:'calc(100vh - 160px)', minHeight:600, background:'#ffffff', borderRadius:12, border:'1px solid #e2e8f0', overflow:'hidden', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>

          {/* ── LEFT PANEL ── */}
          <div style={{
            width:280, minWidth:280, maxWidth:280,
            borderRight:'1px solid #e2e8f0',
            display:'flex', flexDirection:'column',
            background:'#f8fafc',
            overflowY:'auto',
          }}>

            {/* 1. Department filter */}
            <div style={{ padding:'16px 14px 10px', borderBottom:'1px solid #e2e8f0' }}>
              <div style={{ color:'#94a3b8', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:1, marginBottom:6 }}>Department</div>
              <select
                style={{ ...s.select, fontSize:12, padding:'6px 8px', background:'#f8fafc' }}
                value={deptFilter}
                onChange={e => setDeptFilter(e.target.value)}
              >
                <option value="">All Departments</option>
                {depts.map(d => <option key={d.id} value={String(d.id)}>{d.name}</option>)}
              </select>
            </div>

            {/* 2. Doctor list */}
            <div style={{ padding:'10px 10px 0', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
              <div style={{ color:'#94a3b8', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:1, marginBottom:8, paddingLeft:4 }}>Doctor</div>
              <div style={{ display:'flex', flexDirection:'column', gap:2, maxHeight:220, overflowY:'auto', paddingBottom:10 }}>
                {visibleDoctors.length === 0 && (
                  <div style={{ color:'#94a3b8', fontSize:12, padding:'12px 4px' }}>No active doctors found.</div>
                )}
                {visibleDoctors.map(d => {
                  const isSelected = String(form.doctorId) === String(d.id);
                  const color = deptColor(d.department?.id);
                  const initials = `${d.firstName?.[0] || ''}${d.lastName?.[0] || ''}`.toUpperCase();
                  return (
                    <button key={d.id}
                      onClick={() => {
                        set('doctorId', String(d.id));
                        setSelDoctor(d);
                        set('departmentId', String(d.department?.id || ''));
                        set('appointmentTime', '');
                      }}
                      style={{
                        display:'flex', alignItems:'center', gap:10,
                        background: isSelected ? '#dbeafe' : 'transparent',
                        border: `1px solid ${isSelected ? '#93c5fd' : 'transparent'}`,
                        borderRadius:8, padding:'8px 10px', cursor:'pointer', textAlign:'left',
                        transition:'background .12s',
                      }}
                    >
                      {/* Avatar */}
                      <div style={{
                        width:34, height:34, borderRadius:'50%', background:color,
                        display:'flex', alignItems:'center', justifyContent:'center',
                        color:'#fff', fontWeight:700, fontSize:12, flexShrink:0,
                      }}>{initials}</div>
                      {/* Info */}
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ color: isSelected ? '#1e3a5f' : '#0f172a', fontWeight:600, fontSize:12, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
                          Dr. {d.firstName} {d.lastName}
                        </div>
                        <div style={{ color:'#64748b', fontSize:11, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
                          {d.specialization || 'General'}
                        </div>
                      </div>
                      {/* Fee */}
                      {d.consultationFee && (
                        <div style={{ color:'#16a34a', fontSize:11, fontWeight:600, flexShrink:0 }}>
                          ₹{d.consultationFee}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Week navigator */}
            <div style={{ padding:'12px 14px 10px', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
              <div style={{ color:'#94a3b8', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:1, marginBottom:8 }}>Date</div>
              {/* Month label + arrows */}
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:8 }}>
                <button onClick={prevWeek} style={calNavBtn}>‹</button>
                <span style={{ color:'#374151', fontSize:11, fontWeight:600 }}>
                  {new Date(weekDates[0] + 'T00:00').toLocaleDateString('en-GB',{ month:'short', year:'numeric' })}
                </span>
                <button onClick={nextWeek} style={calNavBtn}>›</button>
              </div>
              {/* Day header row */}
              <div style={{ display:'grid', gridTemplateColumns:'repeat(7,1fr)', gap:2, marginBottom:2 }}>
                {['S','M','T','W','T','F','S'].map((d,i) => (
                  <div key={i} style={{ textAlign:'center', color:'#94a3b8', fontSize:9, fontWeight:700, textTransform:'uppercase', paddingBottom:2 }}>{d}</div>
                ))}
              </div>
              {/* Date buttons row */}
              <div style={{ display:'grid', gridTemplateColumns:'repeat(7,1fr)', gap:2 }}>
                {weekDates.map(wd => {
                  const isToday  = wd === today();
                  const isSel    = wd === calDate;
                  const isPastDay = wd < today();
                  return (
                    <button key={wd}
                      onClick={() => { if (!isPastDay) { setCalDate(wd); set('appointmentTime',''); } }}
                      disabled={isPastDay}
                      style={{
                        display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center',
                        height:34, borderRadius:6,
                        cursor: isPastDay ? 'not-allowed' : 'pointer',
                        border:'none',
                        background: isSel ? '#1e3a5f' : isToday ? '#dbeafe' : 'transparent',
                        color: isPastDay ? '#cbd5e1' : isSel ? '#fff' : isToday ? '#1e3a5f' : '#374151',
                        fontWeight: isSel || isToday ? 700 : 400,
                        fontSize:13, transition:'background .1s',
                        outline: isSel ? 'none' : isToday ? '1px solid #93c5fd' : 'none',
                        textDecoration: isPastDay ? 'line-through' : 'none',
                        opacity: isPastDay ? 0.4 : 1,
                      }}>
                      {new Date(wd + 'T00:00').getDate()}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Patient search */}
            <div style={{ padding:'12px 14px', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
              <div style={{ color:'#94a3b8', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:1, marginBottom:8 }}>Patient *</div>
              <LeftPanelPatientSearch
                patientInfo={patientInfo}
                setPatientInfo={setPatientInfo}
                set={set}
              />
            </div>

            {/* 5. Visit details */}
            <div style={{ padding:'12px 14px', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
              <div style={{ color:'#94a3b8', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:1, marginBottom:8 }}>Visit Details</div>

              <div style={{ marginBottom:8 }}>
                <label style={{ ...s.label, fontSize:10, marginBottom:4 }}>Visit Type</label>
                <select style={{ ...s.select, fontSize:12, padding:'6px 8px', background:'#f8fafc' }}
                  value={form.visitType} onChange={e => set('visitType', e.target.value)}>
                  {VISIT_TYPES.map(v => <option key={v}>{v}</option>)}
                </select>
              </div>

              <div style={{ marginBottom:8 }}>
                <label style={{ ...s.label, fontSize:10, marginBottom:4 }}>Priority</label>
                <select style={{ ...s.select, fontSize:12, padding:'6px 8px', background:'#f8fafc' }}
                  value={form.priority} onChange={e => set('priority', e.target.value)}>
                  {PRIORITIES.map(p => <option key={p}>{p}</option>)}
                </select>
              </div>

              <div>
                <label style={{ ...s.label, fontSize:10, marginBottom:4 }}>Reason for Visit *</label>
                <input style={{ ...s.input, fontSize:12, padding:'6px 8px', background:'#f8fafc' }}
                  value={form.reasonForVisit}
                  onChange={e => set('reasonForVisit', e.target.value)}
                  placeholder="Chief complaint..." />
              </div>
            </div>

            {/* 6. Selected slot summary */}
            {form.appointmentTime && (
              <div style={{ padding:'10px 14px', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
                <div style={{ color:'#94a3b8', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:1, marginBottom:6 }}>Selected Slot</div>
                <div style={{ background:'#dbeafe', border:'1px solid #93c5fd', borderRadius:7, padding:'8px 10px' }}>
                  <div style={{ color:'#1e3a5f', fontWeight:700, fontSize:13 }}>{fmt12(form.appointmentTime)}</div>
                  <div style={{ color:'#64748b', fontSize:11 }}>{fmtLongDate(calDate)}</div>
                </div>
              </div>
            )}

            {/* 7. Confirm button */}
            <div style={{ padding:'14px', marginTop:'auto' }}>
              <button
                onClick={save}
                disabled={!canConfirm || saving}
                style={{
                  width:'100%', padding:'11px 0', borderRadius:8, border:'none',
                  background: canConfirm ? '#1e3a5f' : '#e2e8f0',
                  color: canConfirm ? '#fff' : '#94a3b8',
                  fontWeight:700, fontSize:13, cursor: canConfirm ? 'pointer' : 'not-allowed',
                  transition:'background .15s',
                  display:'flex', alignItems:'center', justifyContent:'center', gap:6,
                }}
              >
                {saving ? 'Booking...' : <><Check size={14} /> Confirm Appointment</>}
              </button>
              {!canConfirm && (
                <div style={{ color: isSlotPast ? '#dc2626' : '#94a3b8', fontSize:10, textAlign:'center', marginTop:6 }}>
                  {!form.doctorId ? 'Select a doctor' :
                   !form.appointmentTime ? 'Select a time slot' :
                   isSlotPast ? 'Cannot book a past date/time' :
                   !patientInfo ? 'Select a patient' :
                   'Enter reason for visit'}
                </div>
              )}
            </div>
          </div>

          {/* ── RIGHT PANEL — Calendar grid ── */}
          <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden', background:'#ffffff' }}>

            {/* Calendar header */}
            <div style={{
              padding:'14px 20px', borderBottom:'1px solid #e2e8f0',
              display:'flex', alignItems:'center', justifyContent:'space-between', flexShrink:0,
            }}>
              <div>
                <div style={{ color:'#0f172a', fontSize:18, fontWeight:700 }}>{fmtLongDate(calDate)}</div>
                {doc && (
                  <div style={{ color:'#64748b', fontSize:12, marginTop:2 }}>
                    Dr. {doc.firstName} {doc.lastName}
                    {doc.specialization && <span style={{ color:'#94a3b8' }}> · {doc.specialization}</span>}
                  </div>
                )}
              </div>
              {/* Legend */}
              <div style={{ display:'flex', gap:14, alignItems:'center' }}>
                {[
                  { color:'#1e3a5f', label:'Booked' },
                  { color:'#16a34a', label:'Checked In' },
                  { color:'#ca8a04', label:'In Progress' },
                  { color:'#15803d', label:'Completed' },
                  { color:'#dcfce7', label:'Free Slot', border:'#16a34a' },
                ].map(l => (
                  <div key={l.label} style={{ display:'flex', alignItems:'center', gap:5 }}>
                    <div style={{ width:10, height:10, borderRadius:2, background:l.color, border: l.border ? `1px solid ${l.border}` : 'none' }} />
                    <span style={{ color:'#64748b', fontSize:11 }}>{l.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Scrollable grid area */}
            <div style={{ flex:1, overflowY:'auto', overflowX:'hidden' }}>
              {!form.doctorId ? (
                <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:'100%', color:'#64748b' }}>
                  <div style={{ marginBottom:12, color:'#8b5cf6' }}><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></div>
                  <div style={{ color:'#374151', fontSize:15, fontWeight:600 }}>Select a doctor to view schedule</div>
                  <div style={{ color:'#94a3b8', fontSize:12, marginTop:6 }}>Choose a doctor from the left panel to see available slots</div>
                </div>
              ) : loadingSlots ? (
                <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100%', color:'#64748b', fontSize:14 }}>
                  Loading schedule...
                </div>
              ) : (
                <div style={{ display:'flex', paddingTop:8, paddingBottom:16 }}>

                  {/* Time gutter */}
                  <div style={{ width:TIME_GUTTER, flexShrink:0 }}>
                    {timeLabels.map((tl, i) => (
                      <div key={i} style={{
                        height:SLOT_H, display:'flex', alignItems:'flex-start', justifyContent:'flex-end',
                        paddingRight:8, paddingTop:2,
                        color:'#94a3b8', fontSize:10, fontWeight:500, userSelect:'none',
                      }}>
                        {tl.m === 0 ? tl.label : ''}
                      </div>
                    ))}
                  </div>

                  {/* Grid column */}
                  <div
                    style={{ flex:1, position:'relative', marginRight:16, cursor: form.doctorId ? 'crosshair' : 'default', userSelect:'none' }}
                    ref={gridRef}
                    onMouseDown={onGridMouseDown}
                    onMouseMove={onGridMouseMove}
                    onMouseUp={onGridMouseUp}
                    onMouseLeave={onGridMouseLeave}
                  >

                    {/* Background row stripes */}
                    {timeLabels.map((tl, i) => (
                      <div key={i} style={{
                        height:SLOT_H,
                        borderTop: tl.m === 0 ? '1px solid #e2e8f0' : '1px dashed #f1f5f9',
                        boxSizing:'border-box',
                      }} />
                    ))}

                    {/* Absolute-positioned container for blocks */}
                    <div style={{ position:'absolute', top:0, left:0, right:0, height:GRID_HEIGHT, pointerEvents:'none' }}>

                      {/* Free slots — subtle green, clickable */}
                      {freeSlots.map(slot => {
                        const top = timeToOffset(slot.time);
                        const ht  = durationToHeight(slot.slotDurationMinutes || 30);
                        const isSelSlot = form.appointmentTime === slot.time && form.appointmentDate === calDate;
                        return (
                          <div key={slot.time}
                            onClick={() => handleSlotClick(slot)}
                            onMouseEnter={() => setHoveredSlot(slot.time)}
                            onMouseLeave={() => setHoveredSlot(null)}
                            style={{
                              position:'absolute', top, left:2, right:2, height:ht - 2,
                              background: isSelSlot
                                ? '#dbeafe'
                                : hoveredSlot === slot.time
                                  ? '#dcfce7'
                                  : '#f0fdf4',
                              border: isSelSlot
                                ? '1.5px solid #1e3a5f'
                                : hoveredSlot === slot.time
                                  ? '1px solid #86efac'
                                  : '1px solid #bbf7d0',
                              borderRadius:4, cursor:'pointer', pointerEvents:'all',
                              display:'flex', alignItems:'center', paddingLeft:8,
                              transition:'background .1s, border .1s',
                              zIndex:1,
                            }}
                          >
                            {isSelSlot ? (
                              <span style={{ color:'#1e3a5f', fontSize:11, fontWeight:700 }}>
                                New Appointment · {fmt12(slot.time)}
                              </span>
                            ) : (
                              <span style={{ color:hoveredSlot === slot.time ? '#15803d' : '#16a34a', fontSize:10, fontWeight:600 }}>
                                {fmt12(slot.time)}
                              </span>
                            )}
                          </div>
                        );
                      })}

                      {/* Booked appointments as colored blocks */}
                      {dayAppts.map(appt => {
                        const top = timeToOffset(appt.appointmentTime);
                        const ht  = durationToHeight(30);
                        const ss  = STATUS_STYLE[appt.status] || {};
                        const isHovered = hoveredSlot === `appt-${appt.id}`;
                        return (
                          <div key={appt.id}
                            onMouseEnter={e => {
                              setHoveredSlot(`appt-${appt.id}`);
                              const rect = e.currentTarget.getBoundingClientRect();
                              setTooltip({ appt, x: rect.right + 10, y: rect.top });
                            }}
                            onMouseLeave={() => { setHoveredSlot(null); setTooltip(null); }}
                            onClick={e => handleApptClick(e, appt)}
                            style={{
                              position:'absolute', top, left:2, right:2, height:ht - 2,
                              background: isHovered
                                ? (ss.color ? ss.color + '33' : 'rgba(100,100,100,.35)')
                                : (ss.bg || 'rgba(100,100,100,.2)'),
                              border: `1.5px solid ${ss.color || '#6b7280'}`,
                              borderRadius:4, cursor:'pointer', pointerEvents:'all',
                              padding:'3px 8px', zIndex:2, overflow:'hidden',
                              boxSizing:'border-box',
                              transition:'background .1s',
                              boxShadow: isHovered ? `0 2px 12px ${ss.color || '#6b7280'}44` : 'none',
                            }}
                          >
                            <div style={{ color: ss.color, fontWeight:700, fontSize:11, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
                              {appt.patient?.firstName} {appt.patient?.lastName}
                            </div>
                            <div style={{ color:'#6b7280', fontSize:10 }}>
                              {fmt12(appt.appointmentTime)} · {appt.status?.replace(/_/g,' ')}
                            </div>
                          </div>
                        );
                      })}

                      {/* No available slots message */}
                      {freeSlots.length === 0 && dayAppts.length === 0 && (
                        <div style={{ position:'absolute', top:0, left:0, right:0, bottom:0, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', pointerEvents:'none' }}>
                          <div style={{ color:'#94a3b8', fontSize:13 }}>All slots are booked for this day</div>
                        </div>
                      )}
                    </div>

                    {/* Past-time dimming overlay (today: dim rows before now; past days: dim entire grid) */}
                    {(() => {
                      if (calDate < today()) {
                        // Entire day is past — full overlay
                        return (
                          <div style={{
                            position:'absolute', top:0, left:0, right:0, height:GRID_HEIGHT,
                            background:'rgba(241,245,249,.7)', zIndex:15, pointerEvents:'none',
                            display:'flex', alignItems:'center', justifyContent:'center',
                          }}>
                            <span style={{ color:'#94a3b8', fontSize:13, fontWeight:600, letterSpacing:1 }}>PAST DATE</span>
                          </div>
                        );
                      }
                      if (calDate === today()) {
                        const now = new Date();
                        const h = now.getHours(), m = now.getMinutes();
                        if (h < GRID_START_H) return null;
                        const pastH = Math.min(h, GRID_END_H);
                        const pastHeight = timeToOffset(`${String(pastH).padStart(2,'0')}:${String(pastH >= GRID_END_H ? 0 : m).padStart(2,'0')}`);
                        if (pastHeight <= 0) return null;
                        return (
                          <div style={{
                            position:'absolute', top:0, left:0, right:0, height:pastHeight,
                            background:'rgba(241,245,249,.55)', zIndex:15, pointerEvents:'none',
                          }} />
                        );
                      }
                      return null;
                    })()}

                    {/* Current time indicator (only if calDate === today) */}
                    {calDate === today() && (() => {
                      const now = new Date();
                      const h = now.getHours(), m = now.getMinutes();
                      if (h < GRID_START_H || h >= GRID_END_H) return null;
                      const top = timeToOffset(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`);
                      return (
                        <div style={{
                          position:'absolute', top, left:0, right:0, height:2,
                          background:'#ef4444', zIndex:16, pointerEvents:'none',
                          boxShadow:'0 0 4px #ef4444',
                        }}>
                          <div style={{ position:'absolute', left:-4, top:-4, width:10, height:10, borderRadius:'50%', background:'#ef4444' }} />
                        </div>
                      );
                    })()}

                    {/* Live drag selection rectangle */}
                    {drag && (() => {
                      const top    = Math.min(drag.startY, drag.currentY);
                      const height = Math.max(8, Math.abs(drag.currentY - drag.startY));
                      const t0 = drag.startY < drag.currentY ? drag.startTime : drag.endTime;
                      const t1 = drag.startY < drag.currentY ? drag.endTime   : drag.startTime;
                      return (
                        <div style={{
                          position:'absolute', top, left:2, right:2, height,
                          background:'rgba(29,78,216,.12)',
                          border:'1.5px solid #1e3a5f',
                          borderRadius:6, zIndex:20, pointerEvents:'none',
                          display:'flex', flexDirection:'column', justifyContent:'space-between',
                          padding:'3px 8px', boxSizing:'border-box',
                        }}>
                          <span style={{ color:'#1e3a5f', fontSize:10, fontWeight:700 }}>{fmt12(t0)}</span>
                          {height > 24 && <span style={{ color:'#1e3a5f', fontSize:10, fontWeight:700, alignSelf:'flex-end' }}>{fmt12(t1)}</span>}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Hover tooltip for booked slots */}
        {tooltip && (
          <div style={{
            position:'fixed', top:tooltip.y, left:tooltip.x, zIndex:9999,
            transform: tooltip.x > window.innerWidth - 290 ? 'translateX(calc(-100% - 20px))' : 'none',
          }}>
            <SlotTooltip appt={tooltip.appt} />
          </div>
        )}

        {/* Drag-to-book popup */}
        {dragPopup && (
          <DragBookPopup
            startTime={dragPopup.startTime}
            endTime={dragPopup.endTime}
            anchorY={dragPopup.anchorY}
            anchorX={dragPopup.anchorX}
            calDate={calDate}
            doctor={doctors.find(d => String(d.id) === String(form.doctorId))}
            patientInfo={patientInfo}
            setPatientInfo={setPatientInfo}
            form={form}
            set={set}
            saving={saving}
            error={error}
            onConfirm={() => { save(); setDragPopup(null); }}
            onClose={() => { setDragPopup(null); set('appointmentTime',''); setPatientInfo(null); }}
            fmt12={fmt12}
            fmtLongDate={fmtLongDate}
          />
        )}
      </div>
    );
  }

  // ════════════════════════════════════════════════════════════
  // LIST VIEW
  // ════════════════════════════════════════════════════════════
  return (
    <div style={s.page}>
      <div style={s.header}>
        <div style={{ flexShrink: 0 }}>
          <h2 style={s.title}>Appointment Management</h2>
          <p style={s.sub}>Schedule and manage patient appointments</p>
        </div>
        <input
          placeholder="Search appointments, patients, doctors…"
          value={apptSearch}
          onChange={e => setApptSearch(e.target.value)}
          style={{ flex:1, maxWidth:320, background:'#f8fafc', border:'1px solid #e2e8f0',
                   borderRadius:8, padding:'8px 12px',
                   color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' }}
        />
        <div style={{ display:'flex', gap:10, alignItems:'center' }}>
          <FilterPanel
            filters={{ search: apptSearch, fromDate, toDate, status: statusFilter, doctor: doctorFilter }}
            onApply={f => {
              setApptSearch(f.search || '');
              setFromDate(f.fromDate || '');
              setToDate(f.toDate || '');
              setStatusFilter(f.status || 'ALL');
              setDoctorFilter(f.doctor || 'ALL');
            }}
            onReset={() => {
              setApptSearch(''); setFromDate(''); setToDate('');
              setStatusFilter('ALL'); setDoctorFilter('ALL');
            }}
            statusOptions={Object.entries(STATUS_STYLE).map(([key]) => ({ value: key, label: key.replace(/_/g,' ') }))}
            extraFilters={(draft, set) => (
              <>
                <div style={{ color:'#94a3b8', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:8 }}>Doctor</div>
                <div style={{ position:'relative' }}>
                  <select value={draft.doctor || 'ALL'} onChange={e => set('doctor', e.target.value)}
                    style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8,
                             padding:'9px 36px 9px 12px', color:'#0f172a', fontSize:13, outline:'none',
                             appearance:'none', cursor:'pointer', boxSizing:'border-box' }}>
                    <option value="ALL">All Doctors</option>
                    {doctors.map(d => <option key={d.id} value={String(d.id)}>Dr. {d.firstName} {d.lastName}</option>)}
                  </select>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5"
                    style={{ position:'absolute', right:12, top:'50%', transform:'translateY(-50%)', pointerEvents:'none' }}>
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </div>
              </>
            )}
          />
          {canCreate && <button style={s.btnPrimary} onClick={startBook}>+ Book Appointment</button>}
        </div>
      </div>

      {/* Stats strip */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:12, padding:'12px 20px', flexShrink:0 }}>
        {[
          { label:'Booked',      value: stats['BOOKED']      || 0, color:'#3b82f6', bg:'rgba(59,130,246,0.1)' },
          { label:'Checked In',  value: stats['CHECKED_IN']  || 0, color:'#10b981', bg:'rgba(16,185,129,0.1)' },
          { label:'In Progress', value: stats['IN_PROGRESS'] || 0, color:'#f59e0b', bg:'rgba(245,158,11,0.1)' },
          { label:'Completed',   value: stats['COMPLETED']   || 0, color:'#8b5cf6', bg:'rgba(139,92,246,0.1)' },
          { label:'No Show',     value: stats['NO_SHOW']     || 0, color:'#ef4444', bg:'rgba(239,68,68,0.1)'  },
        ].map(st => (
          <div key={st.label} style={{ background:'#fff', borderRadius:10, padding:'12px 16px', border:'1px solid #e2e8f0', display:'flex', alignItems:'center', gap:12, boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
            <div style={{ width:40, height:40, borderRadius:8, background:st.bg, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
              <span style={{ color:st.color, fontSize:13, fontWeight:700 }}>Apt</span>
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
      <div style={s.card}>
        <table style={s.table}>
          <thead>
            <tr>
              {['Appt. No','Patient / MRN','Doctor','Time','Visit','Priority','Status','Actions'].map(h => (
                <th key={h} style={s.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} style={{ padding:40, textAlign:'center', color:'#6b7280' }}>Loading...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={8} style={{ padding:40, textAlign:'center', color:'#6b7280' }}>
                No appointments match the current filters.
              </td></tr>
            ) : filtered.map(a => {
              const ss = STATUS_STYLE[a.status] || {};
              const ps = PRIORITY_STYLE[a.priority] || {};
              return (
                <tr key={a.id} style={{ borderBottom:'1px solid #f1f5f9' }}>
                  <td style={s.td}>
                    <span style={{ background:'#dbeafe', color:'#1e3a5f', padding:'2px 8px', borderRadius:4, fontFamily:'monospace', fontSize:12, fontWeight:700 }}>
                      {a.appointmentNumber}
                    </span>
                  </td>
                  <td style={s.td}>
                    <div style={{ fontWeight:600, color:'#0f172a' }}>{a.patient?.firstName} {a.patient?.lastName}</div>
                    <div style={{ color:'#64748b', fontSize:11 }}>{a.patient?.mrn}</div>
                  </td>
                  <td style={s.td}>
                    <div style={{ color:'#374151' }}>Dr. {a.doctor?.firstName} {a.doctor?.lastName}</div>
                    <div style={{ color:'#64748b', fontSize:11 }}>{a.doctor?.specialization}</div>
                  </td>
                  <td style={s.td}>
                    <div style={{ color:'#0f172a', fontWeight:600 }}>{a.appointmentTime}</div>
                    {a.tokenNumber && <div style={{ color:'#64748b', fontSize:11 }}>Token #{a.tokenNumber}</div>}
                  </td>
                  <td style={s.td}>{a.visitType}</td>
                  <td style={s.td}>
                    <span style={{ padding:'3px 8px', borderRadius:20, fontSize:11, fontWeight:600, background:ps.bg, color:ps.color }}>
                      {a.priority}
                    </span>
                  </td>
                  <td style={s.td}>
                    <span style={{ padding:'3px 10px', borderRadius:20, fontSize:11, fontWeight:600, background:ss.bg, color:ss.color }}>
                      {a.status?.replace(/_/g,' ')}
                    </span>
                  </td>
                  <td style={s.td}>
                    <div style={{ display:'flex', gap:4, flexWrap:'wrap' }}>
                      {canEdit && a.status === 'BOOKED' && (
                        <>
                          <ActionBtn color="#10b981" onClick={() => updateStatus(a.id,'CHECKED_IN')}>Check In</ActionBtn>
                          <ActionBtn color="#f87171" onClick={() => updateStatus(a.id,'CANCELLED')}>Cancel</ActionBtn>
                          <ActionBtn color="#6b7280" onClick={() => updateStatus(a.id,'NO_SHOW')}>No Show</ActionBtn>
                        </>
                      )}
                      {canEdit && a.status === 'CHECKED_IN' && (
                        <ActionBtn color="#f87171" onClick={() => updateStatus(a.id,'CANCELLED')}>Cancel</ActionBtn>
                      )}
                    </div>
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

function SectionTitle({ children }) {
  return <div style={{ color:'#1e3a5f', fontSize:13, fontWeight:700, textTransform:'uppercase', letterSpacing:1, marginBottom:16 }}>{children}</div>;
}

function SummaryCard({ title, children }) {
  return (
    <div style={{ background:'#f8fafc', borderRadius:10, padding:16, border:'1px solid #e2e8f0' }}>
      <div style={{ color:'#64748b', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:1, marginBottom:12, paddingBottom:8, borderBottom:'1px solid #e2e8f0' }}>{title}</div>
      {children}
    </div>
  );
}

function ConfirmRow({ label, value, mono }) {
  return (
    <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
      <span style={{ color:'#64748b', fontSize:12 }}>{label}</span>
      <span style={{ color:'#0f172a', fontSize:12, fontWeight:500, fontFamily: mono?'monospace':'inherit' }}>{value||'—'}</span>
    </div>
  );
}

function ActionBtn({ children, color, onClick }) {
  return (
    <button onClick={onClick} style={{
      background:'transparent', border:`1px solid ${color}55`, color, borderRadius:6,
      padding:'4px 10px', fontSize:11, cursor:'pointer', fontWeight:600,
    }}>{children}</button>
  );
}

function DragBookPopup({
  startTime, endTime, anchorY, anchorX, calDate, doctor,
  form, set, saving, error, onConfirm, onClose, fmt12, fmtLongDate,
  patientInfo, setPatientInfo,
}) {
  const [query, setQuery]         = useState('');
  const [results, setResults]     = useState([]);
  const [searching, setSearching] = useState(false);
  const [showDrop, setShowDrop]   = useState(false);
  const debounceRef               = useRef(null);

  const VISIT_TYPES = ['OPD','REVIEW','EMERGENCY','PROCEDURE','FOLLOW_UP'];
  const PRIORITIES  = ['NORMAL','URGENT','EMERGENCY'];

  // Position popup: prefer right of click, flip left if near right edge
  const popW = 340, popH = 520;
  const vw = window.innerWidth, vh = window.innerHeight;
  let left = anchorX + 14;
  if (left + popW > vw - 12) left = anchorX - popW - 14;
  let top = anchorY - 40;
  if (top + popH > vh - 12) top = vh - popH - 12;
  if (top < 12) top = 12;

  const canConfirm = !!patientInfo && !!form.reasonForVisit?.trim();

  function handleQueryChange(e) {
    const v = e.target.value;
    setQuery(v);
    setPatientInfo(null);
    if (!v.trim()) { setResults([]); setShowDrop(false); return; }
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const r = await api.get(`/patients/search?q=${encodeURIComponent(v.trim())}`);
        setResults(r.data.slice(0, 8));
        setShowDrop(true);
      } catch { setResults([]); }
      finally { setSearching(false); }
    }, 280);
  }

  function selectPatient(p) {
    setPatientInfo(p);
    set('patientMrn', p.mrn);
    setQuery(`${p.title ? p.title + ' ' : ''}${p.firstName} ${p.lastName} — ${p.mrn}`);
    setResults([]);
    setShowDrop(false);
  }

  function clearPatient() {
    setPatientInfo(null);
    set('patientMrn', '');
    setQuery('');
    setResults([]);
    setShowDrop(false);
  }

  return (
    <div
      style={{
        position:'fixed', top, left, width:popW, zIndex:10000,
        background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:12,
        boxShadow:'0 16px 48px rgba(0,0,0,.12)',
        display:'flex', flexDirection:'column', overflow:'visible',
      }}
      onClick={e => e.stopPropagation()}
    >
      {/* Header */}
      <div style={{ background:'#f8fafc', padding:'14px 16px', display:'flex', alignItems:'center', justifyContent:'space-between', borderBottom:'1px solid #e2e8f0', borderRadius:'12px 12px 0 0' }}>
        <div>
          <div style={{ color:'#0f172a', fontWeight:700, fontSize:14 }}>New Appointment</div>
          <div style={{ color:'#64748b', fontSize:11, marginTop:2 }}>{fmtLongDate(calDate)}</div>
        </div>
        <button onClick={onClose} style={{ background:'none', border:'none', color:'#94a3b8', cursor:'pointer', fontSize:20, lineHeight:1, padding:'2px 6px' }}>×</button>
      </div>

      <div style={{ padding:'14px 16px', display:'flex', flexDirection:'column', gap:12, overflowY:'auto', overflowX:'visible' }}>

        {/* Time range badge */}
        <div style={{ background:'#dbeafe', border:'1px solid #93c5fd', borderRadius:8, padding:'10px 14px', display:'flex', alignItems:'center', gap:10 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1e3a5f" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg>
          <div>
            <div style={{ color:'#1e3a5f', fontWeight:700, fontSize:15 }}>
              {fmt12(startTime)} — {fmt12(endTime)}
            </div>
            {doctor && (
              <div style={{ color:'#64748b', fontSize:11, marginTop:1 }}>
                Dr. {doctor.firstName} {doctor.lastName}
                {doctor.specialization && <span> · {doctor.specialization}</span>}
              </div>
            )}
          </div>
        </div>

        {/* Patient search */}
        <div style={{ position:'relative' }}>
          <label style={{ color:'#94a3b8', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:1, display:'block', marginBottom:5 }}>Patient *</label>

          {patientInfo ? (
            /* Selected patient card */
            <div style={{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:8, padding:'9px 12px', display:'flex', alignItems:'center', justifyContent:'space-between' }}>
              <div>
                <div style={{ color:'#15803d', fontWeight:700, fontSize:13, display:'flex', alignItems:'center', gap:4 }}>
                  <Check size={13} /> {patientInfo.title} {patientInfo.firstName} {patientInfo.lastName}
                </div>
                <div style={{ color:'#16a34a', fontSize:11, marginTop:2 }}>
                  {patientInfo.mrn} · {patientInfo.gender} · {patientInfo.phone}
                </div>
              </div>
              <button onClick={clearPatient}
                style={{ background:'none', border:'none', color:'#94a3b8', cursor:'pointer', fontSize:16, padding:'2px 4px' }}>✕</button>
            </div>
          ) : (
            /* Search input */
            <>
              <div style={{ position:'relative' }}>
                <input
                  autoFocus
                  style={{
                    width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0',
                    borderRadius:6, padding:'8px 32px 8px 10px', color:'#0f172a',
                    fontSize:13, outline:'none', boxSizing:'border-box',
                  }}
                  value={query}
                  onChange={handleQueryChange}
                  onFocus={() => results.length > 0 && setShowDrop(true)}
                  onBlur={() => setTimeout(() => setShowDrop(false), 150)}
                  placeholder="Search by name or MRN..."
                />
                <div style={{ position:'absolute', right:9, top:'50%', transform:'translateY(-50%)', color:'#94a3b8', fontSize:13, pointerEvents:'none' }}>
                  {searching ? '⟳' : '↗'}
                </div>
              </div>

              {/* Dropdown results */}
              {showDrop && results.length > 0 && (
                <div style={{
                  position:'absolute', top:'100%', left:0, right:0, zIndex:10001,
                  background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:8,
                  boxShadow:'0 8px 24px rgba(0,0,0,.1)', marginTop:4,
                  maxHeight:220, overflowY:'auto',
                }}>
                  {results.map(p => (
                    <div key={p.id}
                      onMouseDown={() => selectPatient(p)}
                      style={{
                        padding:'9px 12px', cursor:'pointer', borderBottom:'1px solid #f1f5f9',
                        display:'flex', justifyContent:'space-between', alignItems:'center',
                      }}
                      onMouseEnter={e => e.currentTarget.style.background='#f8fafc'}
                      onMouseLeave={e => e.currentTarget.style.background=''}
                    >
                      <div>
                        <div style={{ color:'#0f172a', fontSize:13, fontWeight:600 }}>
                          {p.title} {p.firstName} {p.lastName}
                        </div>
                        <div style={{ color:'#64748b', fontSize:11, marginTop:1 }}>
                          {p.mrn} · {p.gender} · {p.phone}
                        </div>
                      </div>
                      <div style={{ color:'#1e3a5f', fontSize:11, fontWeight:600, flexShrink:0, marginLeft:8 }}>Select</div>
                    </div>
                  ))}
                </div>
              )}
              {showDrop && results.length === 0 && !searching && query.length > 1 && (
                <div style={{
                  position:'absolute', top:'100%', left:0, right:0, zIndex:10001,
                  background:'#ffffff', border:'1px solid #e2e8f0', borderRadius:8,
                  padding:'10px 12px', marginTop:4, color:'#64748b', fontSize:12,
                }}>
                  No patients found for "{query}"
                </div>
              )}
            </>
          )}
        </div>

        {/* Visit Type + Priority */}
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
          <div>
            <label style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:1, display:'block', marginBottom:4 }}>Visit Type</label>
            <select style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:6, padding:'7px 8px', color:'#0f172a', fontSize:12, outline:'none' }}
              value={form.visitType} onChange={e => set('visitType', e.target.value)}>
              {VISIT_TYPES.map(v => <option key={v}>{v}</option>)}
            </select>
          </div>
          <div>
            <label style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:1, display:'block', marginBottom:4 }}>Priority</label>
            <select style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:6, padding:'7px 8px', color:'#0f172a', fontSize:12, outline:'none' }}
              value={form.priority} onChange={e => set('priority', e.target.value)}>
              {PRIORITIES.map(p => <option key={p}>{p}</option>)}
            </select>
          </div>
        </div>

        {/* Reason for visit */}
        <div>
          <label style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:1, display:'block', marginBottom:4 }}>Reason for Visit *</label>
          <input
            style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:6, padding:'7px 10px', color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' }}
            value={form.reasonForVisit}
            onChange={e => set('reasonForVisit', e.target.value)}
            placeholder="Chief complaint..."
          />
        </div>

        {/* Remarks */}
        <div>
          <label style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:1, display:'block', marginBottom:4 }}>Remarks</label>
          <textarea
            rows={2}
            style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:6, padding:'7px 10px', color:'#0f172a', fontSize:13, outline:'none', resize:'none', boxSizing:'border-box' }}
            value={form.remarks}
            onChange={e => set('remarks', e.target.value)}
            placeholder="Optional notes..."
          />
        </div>

        {error && <div style={{ color:'#dc2626', fontSize:12, background:'#fef2f2', border:'1px solid #fecaca', borderRadius:6, padding:'6px 10px' }}>{error}</div>}
      </div>

      {/* Footer */}
      <div style={{ padding:'12px 16px', borderTop:'1px solid #e2e8f0', display:'flex', gap:8 }}>
        <button onClick={onClose}
          style={{ flex:1, background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', borderRadius:8, padding:'9px 0', fontSize:13, cursor:'pointer' }}>
          Cancel
        </button>
        <button
          onClick={onConfirm}
          disabled={!canConfirm || saving}
          style={{
            flex:2, background: canConfirm ? '#1e3a5f' : '#e2e8f0',
            color: canConfirm ? '#fff' : '#94a3b8',
            border:'none', borderRadius:8, padding:'9px 0', fontSize:13,
            fontWeight:700, cursor: canConfirm ? 'pointer' : 'not-allowed',
            display:'flex', alignItems:'center', justifyContent:'center', gap:6,
          }}>
          {saving ? 'Booking...' : canConfirm ? <><Check size={14} /> Book Appointment</> : !patientInfo ? 'Select a patient' : 'Enter reason'}
        </button>
      </div>
    </div>
  );
}

const calNavBtn = {
  background:'transparent', border:'1px solid #e2e8f0', color:'#64748b',
  borderRadius:6, padding:'4px 8px', cursor:'pointer', fontSize:14, lineHeight:1,
  flexShrink:0,
};

const s = {
  page: { display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' },
  header: { display:'flex', alignItems:'center', gap:16, padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 },
  title: { color:'#0f172a', fontSize:18, fontWeight:700, margin:'0 0 2px' },
  sub: { color:'#64748b', fontSize:12, margin:0 },
  btnPrimary: { background:'#1e3a5f', color:'#fff', border:'none', borderRadius:8, padding:'8px 18px', fontSize:13, fontWeight:600, cursor:'pointer' },
  btnSec: { background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 18px', fontSize:13, cursor:'pointer' },
  card: { background:'#ffffff', borderRadius:12, border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  table: { width:'100%', borderCollapse:'collapse' },
  th: { textAlign:'left', background:'#f8fafc', color:'#374151', fontSize:11, fontWeight:600, padding:'12px 14px', borderBottom:'1px solid #e2e8f0', textTransform:'uppercase', letterSpacing:.5 },
  td: { color:'#374151', fontSize:13, padding:'12px 14px', borderBottom:'1px solid #f1f5f9' },
  label: { display:'block', color:'#374151', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:.5, marginBottom:6 },
  input: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 10px', color:'#0f172a', fontSize:13, outline:'none', width:'100%', boxSizing:'border-box' },
  select: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 10px', color:'#0f172a', fontSize:13, outline:'none', width:'100%' },
};
