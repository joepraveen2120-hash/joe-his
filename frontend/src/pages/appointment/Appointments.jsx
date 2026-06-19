import { useState, useEffect } from 'react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

const VISIT_TYPES = ['OPD','REVIEW','EMERGENCY','PROCEDURE','FOLLOW_UP'];
const PRIORITIES  = ['NORMAL','URGENT','EMERGENCY'];
const DAYS        = ['MON','TUE','WED','THU','FRI','SAT','SUN'];

const STATUS_STYLE = {
  BOOKED:      { bg:'rgba(59,130,246,.15)',  color:'#60a5fa'  },
  CHECKED_IN:  { bg:'rgba(16,185,129,.15)',  color:'#10b981'  },
  IN_PROGRESS: { bg:'rgba(245,158,11,.15)',  color:'#f59e0b'  },
  COMPLETED:   { bg:'rgba(107,114,128,.15)', color:'#9ca3af'  },
  CANCELLED:   { bg:'rgba(239,68,68,.15)',   color:'#f87171'  },
  NO_SHOW:     { bg:'rgba(239,68,68,.10)',   color:'#ef4444'  },
};

const PRIORITY_STYLE = {
  NORMAL:    { bg:'rgba(107,114,128,.15)', color:'#9ca3af' },
  URGENT:    { bg:'rgba(245,158,11,.15)',  color:'#f59e0b' },
  EMERGENCY: { bg:'rgba(239,68,68,.25)',   color:'#ef4444' },
};


const emptyForm = {
  doctorId:'', departmentId:'',
  appointmentDate:'', appointmentTime:'',
  patientMrn:'', visitType:'OPD', priority:'NORMAL',
  reasonForVisit:'', remarks:'',
};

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
  const [dateFilter, setDateFilter] = useState(today());
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [doctorFilter, setDoctorFilter] = useState('ALL');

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

  useEffect(() => { loadDoctors(); loadDepts(); }, []);
  useEffect(() => { loadAppts(); }, [dateFilter]);

  function today() { return new Date().toISOString().split('T')[0]; }

  async function loadAppts() {
    setLoading(true);
    try { setAppts((await api.get(`/appointments?date=${dateFilter}`)).data); }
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
      setSlots(r.data);
    } catch { setSlots([]); }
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
    setForm(emptyForm); setStep(0); setSelDoctor(null);
    setPatientInfo(null); setMrnLookup(''); setMrnError('');
    setSlots([]); setError(''); setBookedAppt(null); setDoctorAppts([]); setView('book');
  }

  function fmt12(timeStr) {
    if (!timeStr) return '';
    const [h, m] = timeStr.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m).padStart(2,'0')} ${ampm}`;
  }

  // ── Save appointment ───────────────────────────────────────
  async function save() {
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
    } catch (e) { setError(e.response?.data?.message || 'Booking failed'); }
    finally { setSaving(false); }
  }

  async function updateStatus(id, status) {
    try { await api.patch(`/appointments/${id}/status?status=${status}`); loadAppts(); }
    catch {}
  }

  // ── Filtered list ──────────────────────────────────────────
  const filtered = appointments.filter(a => {
    const ms = statusFilter === 'ALL' || a.status === statusFilter;
    const md = doctorFilter === 'ALL' || String(a.doctor?.id) === doctorFilter;
    return ms && md;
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
          <div style={{ fontSize: 60, marginBottom: 16 }}>✅</div>
          <h2 style={{ color:'#10b981', fontSize: 24, fontWeight: 700, margin:'0 0 8px' }}>Appointment Confirmed!</h2>
          <p style={{ color:'#9ca3af', fontSize: 14, marginBottom: 32 }}>The appointment has been booked successfully.</p>

          <div style={{ background:'#1f2937', borderRadius: 16, padding: 28, maxWidth: 480, margin:'0 auto', border:'1px solid #374151' }}>
            <div style={{ background:'#1e3a5f', borderRadius: 10, padding: '16px 20px', marginBottom: 20 }}>
              <div style={{ color:'#9ca3af', fontSize: 12, marginBottom: 4 }}>APPOINTMENT NUMBER</div>
              <div style={{ color:'#60a5fa', fontFamily:'monospace', fontSize: 24, fontWeight: 700 }}>{bookedAppt.appointmentNumber}</div>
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
              <div style={{ marginTop: 16, textAlign:'left', borderTop:'1px solid #374151', paddingTop: 14 }}>
                <div style={{ color:'#6b7280', fontSize: 11, marginBottom: 4 }}>REASON FOR VISIT</div>
                <div style={{ color:'#f9fafb', fontSize: 13 }}>{form.reasonForVisit}</div>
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
  // BOOKING WIZARD
  // ════════════════════════════════════════════════════════════
  if (view === 'book') {
    const doc = doctors.find(d => String(d.id) === String(form.doctorId));

    return (
      <div style={s.page}>
        <div style={s.header}>
          <div>
            <h2 style={s.title}>Book Appointment</h2>
            <p style={s.sub}>Follow the steps to schedule a patient appointment</p>
          </div>
          <button style={s.btnSec} onClick={() => setView('list')}>← Back</button>
        </div>



        <div style={s.card}>

          {/* ── STEP 0: Select Doctor ── */}
          {step === 0 && (
            <div>
              <SectionTitle>Select Doctor</SectionTitle>
              <p style={{ color:'#6b7280', fontSize: 13, marginBottom: 20 }}>Choose the doctor for this appointment. You can filter by department.</p>

              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap: 12, marginBottom: 16 }}>
                <div>
                  <label style={s.label}>Filter by Department</label>
                  <select style={s.select} value={form.departmentId}
                    onChange={e => { set('departmentId', e.target.value); set('doctorId', ''); setSelDoctor(null); }}>
                    <option value="">All Departments</option>
                    {depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
              </div>

              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap: 12, marginBottom: form.doctorId ? 20 : 0 }}>
                {doctors
                  .filter(d => d.status === 'ACTIVE' && (!form.departmentId || String(d.department?.id) === String(form.departmentId)))
                  .map(d => {
                    const isSelected = String(form.doctorId) === String(d.id);
                    return (
                      <button key={d.id} onClick={() => {
                        set('doctorId', String(d.id)); setSelDoctor(d);
                        set('departmentId', String(d.department?.id || ''));
                        loadDoctorAppts(d.id);
                      }}
                        style={{
                          background: isSelected ? 'rgba(59,130,246,.15)' : '#111827',
                          border: `2px solid ${isSelected ? '#3b82f6' : '#374151'}`,
                          borderRadius: 10, padding: 16, cursor:'pointer', textAlign:'left', transition:'all .15s',
                        }}>
                        <div style={{ color:'#f9fafb', fontWeight: 700, fontSize: 14 }}>Dr. {d.firstName} {d.lastName}</div>
                        <div style={{ color:'#60a5fa', fontSize: 12, marginTop: 4 }}>{d.specialization || 'General'}</div>
                        <div style={{ color:'#6b7280', fontSize: 11, marginTop: 2 }}>{d.department?.name || '—'}</div>
                        {d.consultationFee && (
                          <div style={{ color:'#10b981', fontSize: 12, marginTop: 6 }}>₹{d.consultationFee}</div>
                        )}
                      </button>
                    );
                  })}
                {doctors.filter(d => d.status === 'ACTIVE').length === 0 && (
                  <div style={{ gridColumn:'1/-1', textAlign:'center', color:'#6b7280', padding: 40 }}>
                    No active doctors found. Add doctors in Master Management first.
                  </div>
                )}
              </div>

              {/* ── Existing appointments for selected doctor ── */}
              {form.doctorId && (() => {
                const grouped = doctorAppts.reduce((acc, a) => {
                  const key = a.appointmentDate;
                  if (!acc[key]) acc[key] = [];
                  acc[key].push(a);
                  return acc;
                }, {});
                const dates = Object.keys(grouped).sort().reverse();
                return (
                  <div>
                    <div style={{ color:'#9ca3af', fontSize:12, fontWeight:600, textTransform:'uppercase', letterSpacing:1, marginBottom:10 }}>
                      Existing Appointments · Dr. {selectedDoctor?.firstName} {selectedDoctor?.lastName}
                      <span style={{ marginLeft:8, color:'#4b5563', fontWeight:400, textTransform:'none', fontSize:11 }}>
                        ({doctorAppts.length} active)
                      </span>
                    </div>
                    {dates.length === 0 ? (
                      <div style={{ background:'#111827', borderRadius:8, padding:'14px 16px', color:'#4b5563', fontSize:13 }}>
                        No appointments booked yet for this doctor.
                      </div>
                    ) : (
                      <div style={{ display:'flex', flexDirection:'column', gap:8, maxHeight:260, overflowY:'auto' }}>
                        {dates.map(date => (
                          <div key={date} style={{ background:'#111827', borderRadius:8, overflow:'hidden', border:'1px solid #1f2937' }}>
                            <div style={{ background:'#1a1d27', padding:'8px 14px', display:'flex', alignItems:'center', gap:10 }}>
                              <span style={{ color:'#60a5fa', fontWeight:700, fontSize:13 }}>
                                {new Date(date + 'T00:00').toLocaleDateString('en-GB', { weekday:'short', day:'2-digit', month:'short', year:'numeric' })}
                              </span>
                              <span style={{ color:'#4b5563', fontSize:11 }}>{grouped[date].length} appointment{grouped[date].length > 1 ? 's' : ''}</span>
                            </div>
                            <div style={{ display:'flex', flexWrap:'wrap', gap:6, padding:'10px 14px' }}>
                              {grouped[date]
                                .sort((a, b) => (a.appointmentTime > b.appointmentTime ? 1 : -1))
                                .map(a => {
                                  const ss = STATUS_STYLE[a.status] || {};
                                  return (
                                    <div key={a.id} style={{ background:'#1e293b', border:`1px solid #2d3748`, borderRadius:6, padding:'6px 10px', fontSize:12 }}>
                                      <div style={{ color:'#f9fafb', fontWeight:600 }}>{fmt12(a.appointmentTime)}</div>
                                      <div style={{ color:'#9ca3af', fontSize:11 }}>{a.patient?.firstName} {a.patient?.lastName}</div>
                                      <span style={{ ...ss, padding:'1px 6px', borderRadius:10, fontSize:10, fontWeight:600, background:ss.bg, color:ss.color, marginTop:2, display:'inline-block' }}>
                                        {a.status}
                                      </span>
                                    </div>
                                  );
                                })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* ── STEP 1: Date & Slot ── */}
          {step === 1 && (
            <div>
              <SectionTitle>Select Date & Time Slot</SectionTitle>
              {doc && (
                <div style={{ background:'#111827', borderRadius: 8, padding: '10px 16px', marginBottom: 20, display:'flex', gap: 16, alignItems:'center' }}>
                  <span style={{ color:'#60a5fa', fontWeight: 700 }}>Dr. {doc.firstName} {doc.lastName}</span>
                  <span style={{ color:'#6b7280', fontSize: 13 }}>{doc.specialization}</span>
                  <span style={{ color:'#6b7280', fontSize: 13 }}>{doc.department?.name}</span>
                </div>
              )}

              <div style={{ marginBottom: 20 }}>
                <label style={s.label}>Appointment Date *</label>
                <input style={{ ...s.input, colorScheme:'dark', maxWidth: 220 }}
                  type="date" value={form.appointmentDate}
                  min={today()}
                  onChange={e => {
                    set('appointmentDate', e.target.value);
                    set('appointmentTime', '');
                    loadSlots(form.doctorId, e.target.value);
                  }} />
              </div>

              {form.appointmentDate && (
                <div>
                  <label style={s.label}>Available Time Slots *</label>
                  {loadingSlots ? (
                    <div style={{ color:'#6b7280', padding: 20 }}>Loading slots...</div>
                  ) : slots.length === 0 ? (
                    <div style={{ background:'#111827', borderRadius: 8, padding: 20, color:'#6b7280' }}>
                      No schedule found for this doctor on {new Date(form.appointmentDate + 'T00:00').toLocaleDateString('en-US', { weekday:'long' })}.
                      <div style={{ fontSize: 12, marginTop: 8, color:'#4b5563' }}>Configure doctor schedule in Doctor Master → Schedule tab.</div>
                    </div>
                  ) : (
                    <>
                      <div style={{ display:'flex', alignItems:'center', gap:16, marginBottom:10, marginTop:6 }}>
                        <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                          <div style={{ width:12, height:12, borderRadius:3, background:'#374151', border:'2px solid #4b5563' }} />
                          <span style={{ color:'#9ca3af', fontSize:11 }}>Available</span>
                        </div>
                        <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                          <div style={{ width:12, height:12, borderRadius:3, background:'rgba(239,68,68,.15)', border:'2px solid #ef4444' }} />
                          <span style={{ color:'#9ca3af', fontSize:11 }}>Booked / Full</span>
                        </div>
                        <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                          <div style={{ width:12, height:12, borderRadius:3, background:'rgba(59,130,246,.2)', border:'2px solid #3b82f6' }} />
                          <span style={{ color:'#9ca3af', fontSize:11 }}>Selected</span>
                        </div>
                      </div>
                      <div style={{ display:'flex', flexWrap:'wrap', gap: 10 }}>
                        {slots.map(slot => {
                          const isSelected = form.appointmentTime === slot.time;
                          const isFull = !slot.available;
                          return (
                            <button key={slot.time}
                              disabled={isFull}
                              onClick={() => set('appointmentTime', slot.time)}
                              style={{
                                padding: '10px 14px', borderRadius: 8,
                                cursor: isFull ? 'not-allowed' : 'pointer',
                                border: `2px solid ${isSelected ? '#3b82f6' : isFull ? '#7f1d1d' : '#374151'}`,
                                background: isSelected ? 'rgba(59,130,246,.2)' : isFull ? 'rgba(239,68,68,.08)' : '#111827',
                                color: isSelected ? '#60a5fa' : isFull ? '#6b7280' : '#f9fafb',
                                fontSize: 13, fontWeight: 600, textAlign:'center', minWidth: 130,
                                opacity: isFull ? 0.6 : 1,
                              }}>
                              <div>{slot.display}</div>
                              {isFull && (
                                <div style={{ fontSize: 10, color:'#ef4444', marginTop:2, fontWeight:400 }}>Booked · {slot.bookedCount}/{slot.maxPatients}</div>
                              )}
                              {!isFull && slot.bookedCount > 0 && (
                                <div style={{ fontSize: 10, color:'#f59e0b', marginTop:2, fontWeight:400 }}>{slot.bookedCount}/{slot.maxPatients} booked</div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                  {/* Manual time fallback */}
                  <div style={{ marginTop: 16 }}>
                    <label style={{ ...s.label, marginBottom: 4 }}>Or enter time manually</label>
                    <input style={{ ...s.input, maxWidth: 160, colorScheme:'dark' }}
                      type="time" value={form.appointmentTime}
                      onChange={e => set('appointmentTime', e.target.value)} />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── STEP 2: Patient & Details ── */}
          {step === 2 && (
            <div>
              <SectionTitle>Patient & Appointment Details</SectionTitle>

              {/* MRN lookup */}
              <div style={{ background:'#111827', borderRadius: 10, padding: 16, marginBottom: 20 }}>
                <div style={{ color:'#9ca3af', fontSize: 12, fontWeight: 600, marginBottom: 10 }}>PATIENT MRN *</div>
                <div style={{ display:'flex', gap: 10, alignItems:'flex-start' }}>
                  <input style={{ ...s.input, flex: 1 }}
                    value={mrnLookup} onChange={e => { setMrnLookup(e.target.value.toUpperCase()); setMrnError(''); setPatientInfo(null); }}
                    onKeyDown={e => e.key === 'Enter' && lookupMrn()}
                    placeholder="Type MRN and press Verify (e.g. MRN20250101)" />
                  <button style={s.btnPrimary} onClick={lookupMrn} disabled={mrnLoading}>
                    {mrnLoading ? 'Searching...' : 'Verify'}
                  </button>
                </div>
                {mrnError && <div style={{ color:'#f87171', fontSize: 12, marginTop: 8 }}>{mrnError}</div>}
                {patientInfo && (
                  <div style={{ marginTop: 12, background:'#064e3b', borderRadius: 8, padding: '10px 14px', display:'flex', gap: 16, alignItems:'center' }}>
                    <div style={{ fontSize: 20 }}>✓</div>
                    <div>
                      <div style={{ color:'#6ee7b7', fontWeight: 700 }}>
                        {patientInfo.title} {patientInfo.firstName} {patientInfo.lastName}
                      </div>
                      <div style={{ color:'#a7f3d0', fontSize: 12 }}>
                        {patientInfo.mrn} · {patientInfo.gender} · {patientInfo.phone}
                        {patientInfo.insurancePayer && ` · 🛡 ${patientInfo.insurancePayer.payerName}`}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap: 14, marginBottom: 14 }}>
                <div>
                  <label style={s.label}>Visit Type</label>
                  <select style={s.select} value={form.visitType} onChange={e => set('visitType', e.target.value)}>
                    {VISIT_TYPES.map(v => <option key={v}>{v}</option>)}
                  </select>
                </div>
                <div>
                  <label style={s.label}>Priority</label>
                  <select style={s.select} value={form.priority} onChange={e => set('priority', e.target.value)}>
                    {PRIORITIES.map(p => <option key={p}>{p}</option>)}
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={s.label}>Reason for Visit *</label>
                <input style={s.input} value={form.reasonForVisit}
                  onChange={e => set('reasonForVisit', e.target.value)}
                  placeholder="Chief complaint / reason for appointment" />
              </div>

              <div>
                <label style={s.label}>Remarks</label>
                <textarea style={{ ...s.input, resize:'vertical', minHeight: 70 }}
                  value={form.remarks} onChange={e => set('remarks', e.target.value)}
                  placeholder="Additional notes or instructions" />
              </div>
            </div>
          )}

          {/* ── STEP 3: Confirm ── */}
          {step === 3 && (
            <div>
              <SectionTitle>Confirm Appointment</SectionTitle>
              <p style={{ color:'#6b7280', fontSize: 13, marginBottom: 20 }}>Review the details before confirming the booking.</p>

              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap: 16, marginBottom: 20 }}>
                <SummaryCard title="Patient">
                  <ConfirmRow label="Name" value={`${patientInfo?.title} ${patientInfo?.firstName} ${patientInfo?.lastName}`} />
                  <ConfirmRow label="MRN" value={patientInfo?.mrn} mono />
                  <ConfirmRow label="Phone" value={patientInfo?.phone} />
                  {patientInfo?.insurancePayer && <ConfirmRow label="Insurance" value={patientInfo.insurancePayer.payerName} />}
                </SummaryCard>

                <SummaryCard title="Doctor">
                  <ConfirmRow label="Name" value={`Dr. ${doc?.firstName} ${doc?.lastName}`} />
                  <ConfirmRow label="Specialization" value={doc?.specialization} />
                  <ConfirmRow label="Department" value={doc?.department?.name} />
                  {doc?.consultationFee && <ConfirmRow label="Fee" value={`₹${doc.consultationFee}`} />}
                </SummaryCard>

                <SummaryCard title="Schedule">
                  <ConfirmRow label="Date" value={form.appointmentDate} />
                  <ConfirmRow label="Time" value={slots.find(sl => sl.time === form.appointmentTime)?.display || form.appointmentTime} />
                  <ConfirmRow label="Visit Type" value={form.visitType} />
                  <ConfirmRow label="Priority" value={form.priority} />
                </SummaryCard>

                <SummaryCard title="Notes">
                  <ConfirmRow label="Reason" value={form.reasonForVisit} />
                  {form.remarks && <ConfirmRow label="Remarks" value={form.remarks} />}
                </SummaryCard>
              </div>
            </div>
          )}

          {error && <div style={{ color:'#f87171', fontSize: 13, marginTop: 12 }}>{error}</div>}

          <div style={{ display:'flex', justifyContent:'space-between', marginTop: 24 }}>
            <div>
              {step > 0 && <button style={s.btnSec} onClick={prevStep}>← Back</button>}
            </div>
            <div style={{ display:'flex', gap: 10 }}>
              <button style={s.btnSec} onClick={() => setView('list')}>Cancel</button>
              {step < 3
                ? <button style={s.btnPrimary} onClick={nextStep}>Next →</button>
                : <button style={{ ...s.btnPrimary, background:'#10b981' }} onClick={save} disabled={saving}>
                    {saving ? 'Booking...' : '✓ Confirm Appointment'}
                  </button>
              }
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ════════════════════════════════════════════════════════════
  // LIST VIEW
  // ════════════════════════════════════════════════════════════
  return (
    <div style={s.page}>
      <div style={s.header}>
        <div>
          <h2 style={s.title}>Appointment Management</h2>
          <p style={s.sub}>Schedule and manage patient appointments</p>
        </div>
        {canCreate && <button style={s.btnPrimary} onClick={startBook}>+ Book Appointment</button>}
      </div>

      {/* Date filter row */}
      <div style={{ display:'flex', gap: 12, alignItems:'center', marginBottom: 16, flexWrap:'wrap' }}>
        <div style={{ display:'flex', alignItems:'center', gap: 8 }}>
          <label style={{ color:'#9ca3af', fontSize: 13 }}>Date:</label>
          <input type="date" style={{ ...s.input, width: 170, colorScheme:'dark' }}
            value={dateFilter} onChange={e => setDateFilter(e.target.value)} />
        </div>
        <button style={{ ...s.btnSec, padding:'8px 14px', fontSize: 13 }}
          onClick={() => setDateFilter(today())}>Today</button>
        <button style={{ ...s.btnSec, padding:'8px 14px', fontSize: 13 }}
          onClick={() => { const d = new Date(dateFilter); d.setDate(d.getDate()-1); setDateFilter(d.toISOString().split('T')[0]); }}>‹ Prev</button>
        <button style={{ ...s.btnSec, padding:'8px 14px', fontSize: 13 }}
          onClick={() => { const d = new Date(dateFilter); d.setDate(d.getDate()+1); setDateFilter(d.toISOString().split('T')[0]); }}>Next ›</button>
      </div>

      {/* Status stats */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(6,1fr)', gap: 10, marginBottom: 16 }}>
        {Object.entries(STATUS_STYLE).map(([status, st]) => (
          <div key={status} style={{ background:'#1f2937', borderRadius: 8, padding: '10px 12px', cursor:'pointer', border:`1px solid ${statusFilter===status?st.color:'transparent'}` }}
            onClick={() => setStatusFilter(statusFilter===status?'ALL':status)}>
            <div style={{ color:'#6b7280', fontSize: 10, marginBottom: 2 }}>{status.replace(/_/g,' ')}</div>
            <div style={{ color: st.color, fontSize: 20, fontWeight: 700 }}>{stats[status] || 0}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={{ display:'flex', gap: 10, marginBottom: 16 }}>
        <select style={{ ...s.select, maxWidth: 220 }} value={doctorFilter} onChange={e => setDoctorFilter(e.target.value)}>
          <option value="ALL">All Doctors</option>
          {doctors.map(d => <option key={d.id} value={String(d.id)}>Dr. {d.firstName} {d.lastName}</option>)}
        </select>
        {statusFilter !== 'ALL' && (
          <button style={{ ...s.btnSec, padding:'8px 14px', fontSize: 13 }} onClick={() => setStatusFilter('ALL')}>
            Clear Filter ✕
          </button>
        )}
      </div>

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
                No appointments {statusFilter !== 'ALL' ? `with status ${statusFilter}` : ''} for {dateFilter}
              </td></tr>
            ) : filtered.map(a => {
              const ss = STATUS_STYLE[a.status] || {};
              const ps = PRIORITY_STYLE[a.priority] || {};
              return (
                <tr key={a.id} style={{ borderBottom:'1px solid #111827' }}>
                  <td style={s.td}>
                    <span style={{ background:'#1e3a5f', color:'#60a5fa', padding:'2px 8px', borderRadius:4, fontFamily:'monospace', fontSize:12, fontWeight:700 }}>
                      {a.appointmentNumber}
                    </span>
                  </td>
                  <td style={s.td}>
                    <div style={{ fontWeight:600, color:'#f3f4f6' }}>{a.patient?.firstName} {a.patient?.lastName}</div>
                    <div style={{ color:'#6b7280', fontSize:11 }}>{a.patient?.mrn}</div>
                  </td>
                  <td style={s.td}>
                    <div style={{ color:'#d1d5db' }}>Dr. {a.doctor?.firstName} {a.doctor?.lastName}</div>
                    <div style={{ color:'#6b7280', fontSize:11 }}>{a.doctor?.specialization}</div>
                  </td>
                  <td style={s.td}>
                    <div style={{ color:'#f9fafb', fontWeight:600 }}>{a.appointmentTime}</div>
                    {a.tokenNumber && <div style={{ color:'#6b7280', fontSize:11 }}>Token #{a.tokenNumber}</div>}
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
                        <>
                          <ActionBtn color="#f59e0b" onClick={() => updateStatus(a.id,'IN_PROGRESS')}>Start</ActionBtn>
                          <ActionBtn color="#f87171" onClick={() => updateStatus(a.id,'CANCELLED')}>Cancel</ActionBtn>
                        </>
                      )}
                      {canEdit && a.status === 'IN_PROGRESS' && (
                        <ActionBtn color="#10b981" onClick={() => updateStatus(a.id,'COMPLETED')}>Complete</ActionBtn>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function SectionTitle({ children }) {
  return <div style={{ color:'#60a5fa', fontSize:13, fontWeight:700, textTransform:'uppercase', letterSpacing:1, marginBottom:16 }}>{children}</div>;
}

function SummaryCard({ title, children }) {
  return (
    <div style={{ background:'#111827', borderRadius:10, padding:16, border:'1px solid #374151' }}>
      <div style={{ color:'#6b7280', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:1, marginBottom:12, paddingBottom:8, borderBottom:'1px solid #374151' }}>{title}</div>
      {children}
    </div>
  );
}

function ConfirmRow({ label, value, mono }) {
  return (
    <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
      <span style={{ color:'#6b7280', fontSize:12 }}>{label}</span>
      <span style={{ color:'#f9fafb', fontSize:12, fontWeight:500, fontFamily: mono?'monospace':'inherit' }}>{value||'—'}</span>
    </div>
  );
}

function ActionBtn({ children, color, onClick }) {
  return (
    <button onClick={onClick} style={{
      background:'transparent', border:`1px solid ${color}33`, color, borderRadius:6,
      padding:'4px 10px', fontSize:11, cursor:'pointer', fontWeight:600,
    }}>{children}</button>
  );
}

const s = {
  page: { padding:24 },
  header: { display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:20 },
  title: { color:'#f9fafb', fontSize:22, fontWeight:700, margin:'0 0 4px' },
  sub: { color:'#6b7280', fontSize:13, margin:0 },
  btnPrimary: { background:'#3b82f6', color:'#fff', border:'none', borderRadius:8, padding:'10px 20px', fontSize:14, fontWeight:600, cursor:'pointer' },
  btnSec: { background:'transparent', color:'#9ca3af', border:'1px solid #374151', borderRadius:8, padding:'10px 20px', fontSize:14, cursor:'pointer' },
  card: { background:'#1f2937', borderRadius:12, padding:24, border:'1px solid #374151' },
  table: { width:'100%', borderCollapse:'collapse' },
  th: { textAlign:'left', color:'#6b7280', fontSize:11, fontWeight:600, padding:'12px 14px', borderBottom:'1px solid #374151', textTransform:'uppercase', letterSpacing:.5 },
  td: { color:'#d1d5db', fontSize:13, padding:'12px 14px', borderBottom:'1px solid #111827' },
  label: { display:'block', color:'#9ca3af', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:.5, marginBottom:6 },
  input: { background:'#374151', border:'1px solid #4b5563', borderRadius:6, padding:'8px 10px', color:'#f9fafb', fontSize:14, outline:'none', width:'100%', boxSizing:'border-box' },
  select: { background:'#374151', border:'1px solid #4b5563', borderRadius:6, padding:'8px 10px', color:'#f9fafb', fontSize:14, outline:'none', width:'100%' },
};
