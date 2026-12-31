import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { CalendarClock, CalendarPlus, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { C } from '../../components/module/theme';
import Form from '../../components/module/Form';
import { Button, Empty, Facts, Note, PageHead, Pick, Problem, SearchBox, Spinner } from '../../components/module/ui';
import { useLoad, useNotify, useSave } from '../../components/module/hooks';
import { ageSex, doctorName, fmtDate, initials, isoDate, isoMinute, matches, money, options, personName, plural, toDate, unique, words } from '../../components/module/format';
import { PRIORITIES, STATUS, VISIT_TYPES, clock, minutesOf, weekday } from './visitData';

const asTime = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const move = (day, n) => { const d = toDate(day); d.setDate(d.getDate() + n); return isoDate(d); };
/** Monday to Sunday */
const weekOf = day => Array.from({ length: 7 }, (_, i) => move(day, i - (toDate(day).getDay() + 6) % 7));
const longDay = day => toDate(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const isPast = (day, time) => `${day}T${time}` < isoMinute();

/** Half hours from 8 to 18, for a day without clinic hours. */
const PLAIN_DAY = Array.from({ length: 20 }, (_, i) => ({ time: asTime(480 + i * 30), endTime: asTime(510 + i * 30), available: true }));

/** The doctor on the left, the free times of the day in the middle, the patient on the right. */
export default function BookAppointment({ place, onDone }) {
  const notify = useNotify();
  const { busy, save } = useSave();
  const doctors = useLoad('/doctors/active');
  const wanted = place.param('patient'), known = useLoad(wanted ? `/patients/${wanted}` : null), who = wanted ? known.data : null;
  const [doctor, setDoctor] = useState(null);
  const [day, setDay] = useState(isoDate);
  const [time, setTime] = useState('');
  const [round, setRound] = useState(0);
  const [booked, setBooked] = useState(null);
  const leave = () => { onDone(); place.go({ new: null, patient: null }); }, setHours = () => { onDone(); place.go({ new: null, patient: null, tab: 'hours', doctor: doctor.id }); };

  const submit = async ({ patient, ...visit }) => {
    if (!doctor || !time) { notify('Choose a doctor and a free time first.', 'error'); return null; }
    if (isPast(day, time)) { notify('This time has passed. Choose a later one.', 'error'); return null; }
    const made = await save('post', '/appointments', { ...visit, patientMrn: patient, doctor: { id: doctor.id }, department: doctor.department ? { id: doctor.department.id } : null, appointmentDate: day, appointmentTime: time });
    setRound(n => n + 1);  // also after a refusal: somebody else may have taken the time
    if (made) setBooked(made);
    return made;
  };

  if (booked) return <Booked appointment={booked} onAgain={() => { setBooked(null); setTime(''); place.go({ patient: null }); }} onLeave={leave} />;

  return (
    <>
      <PageHead back={{ label: 'Appointments', go: leave }} title="Book appointment" sub="Choose a doctor and a free time, then the patient" />
      <div className="book">
        <Doctors list={doctors} chosen={doctor} onChoose={d => { setDoctor(d); setTime(''); }} />
        <Times doctor={doctor} day={day} onDay={d => { setDay(d); setTime(''); }} time={time} onTime={setTime} round={round} onHours={setHours} />
        <section className="card card-pad">
          <div className="card-head" style={{ marginBottom: 14 }}><h2>Appointment</h2></div>
          <Note tone={time ? 'blue' : 'gray'} icon={CalendarClock}>
            {time ? <><strong style={{ display: 'block' }}>{longDay(day)}, {time}</strong>{doctorName(doctor)}{doctor.specialization && `, ${doctor.specialization}`}</> : doctor ? 'Now choose a free time.' : 'Choose a doctor, then a free time.'}
          </Note>
          {wanted && known.loading ? <Spinner /> : (
            <Form key={who?.id ?? 'new'} columns={2} keep busy={busy} onSubmit={submit} submitTone="primary" submitIcon={CalendarPlus} submitLabel="Book appointment"
              initial={{ patient: who?.mrn, visitType: 'OPD', priority: 'NORMAL' }} fields={[
                { name: 'patient', label: 'Patient', type: 'patient', use: 'mrn', patient: who, required: true, span: 'all' },
                { name: 'visitType', label: 'Visit type', type: 'select', required: true, options: options(VISIT_TYPES) }, { name: 'priority', label: 'Priority', type: 'select', required: true, options: options(PRIORITIES) },
                { name: 'reasonForVisit', label: 'Reason for visit', required: true, span: 'all', maxLength: 255, placeholder: 'Chief complaint' }, { name: 'remarks', label: 'Remarks', type: 'textarea', rows: 2, maxLength: 255, placeholder: 'Optional' },
              ]} />
          )}
        </section>
      </div>
    </>
  );
}

function Doctors({ list, chosen, onChoose }) {
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const all = list.data || [];
  const shown = all.filter(d => (!department || d.department?.name === department) && matches(search, doctorName(d), d.specialization, d.department?.name));
  return (
    <section className="card card-pad">
      <div className="card-head" style={{ marginBottom: 14 }}><h2>Doctor</h2></div>
      <div style={{ display: 'grid', gap: 8 }}>
        <Pick label="Department" value={department} onChange={setDepartment} all="All departments" options={unique(all.map(d => d.department?.name))} width="100%" />
        <SearchBox value={search} onChange={setSearch} placeholder="Search doctor…" width="100%" />
      </div>
      <div className="pick-list">
        {list.error ? <Problem text={list.error} onRetry={list.reload} /> : !list.data ? <Spinner /> : !shown.length && <Empty>No doctor matches.</Empty>}
        {shown.map(d => (
          <button key={d.id} type="button" className="pick-row" aria-pressed={chosen?.id === d.id} onClick={() => onChoose(d)}>
            <span className="face" aria-hidden="true">{initials(d)}</span>
            <span><strong>{doctorName(d)}</strong><span className="second">{[d.consultationFee > 0 && money(d.consultationFee), d.specialization || d.department?.name || 'General'].filter(Boolean).join(' · ')}</span></span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** One day of a doctor, hour by hour: free times to press, taken ones with the name of the patient. */
function Times({ doctor, day, onDay, time, onTime, round, onHours }) {
  const { hasPermission } = useAuth(), clinics = useLoad(doctor ? `/doctor-schedules/doctor/${doctor.id}` : null);
  const slots = useLoad(doctor ? '/doctor-schedules/slots' : null, { doctorId: doctor?.id, date: day }, round);
  const visits = useLoad(doctor ? `/appointments/doctor/${doctor.id}` : null, null, round);
  const today = isoDate(), week = weekOf(day), step = n => onDay([move(day, n), today].sort()[1]);

  const noHours = slots.data?.length === 0, clinic = slots.data?.length ? slots.data : PLAIN_DAY;
  const closed = d => !!clinics.data && !clinics.data.some(c => c.dayOfWeek === weekday(d).key), never = clinics.data?.length === 0;
  const taken = (visits.data || []).filter(a => a.appointmentDate === day && a.appointmentTime && !['CANCELLED', 'NO_SHOW'].includes(a.status)).map(a => ({ time: clock(a.appointmentTime), visit: a }));
  // The server knows which times of a clinic are taken. On other days a visit at 09:10 also blocks the half hours that it runs into
  const free = clinic.filter(s => s.available && !(noHours && taken.some(t => Math.abs(minutesOf(t.time) - minutesOf(s.time)) < 30))).map(s => ({ time: s.time }));
  const open = free.filter(s => !isPast(day, s.time)).length;
  const per = Math.min(6, Math.max(2, Math.round(60 / Math.min(...clinic.map(s => minutesOf(s.endTime) - minutesOf(s.time)))))), column = t => ({ gridColumn: Math.min(per, Math.floor(Number(t.slice(3)) / (60 / per)) + 1) });
  const cells = [...free, ...taken].sort((a, b) => a.time.localeCompare(b.time)), hours = [...new Set(cells.map(c => c.time.slice(0, 2)))];
  const ready = slots.data && visits.data;

  return (
    <section className="card card-pad">
      <div className="card-head">
        <div>
          <h2>{longDay(day)}</h2>
          <span className="second">{!doctor ? 'No doctor chosen yet' : <>{doctorName(doctor)}{ready && `, ${open ? `${plural(open, 'free time')}` : 'no free time'}`}</>}</span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button square icon={ChevronLeft} aria-label="Week before" title="Week before" disabled={week[0] <= today} onClick={() => step(-7)} />
          <input type="date" className="field" aria-label="Day" style={{ width: 150 }} value={day} min={today} onChange={e => e.target.value >= today && onDay(e.target.value)} />
          <Button square icon={ChevronRight} aria-label="Next week" title="Next week" onClick={() => step(7)} />
        </div>
      </div>
      <div className="week">
        {week.map(d => (
          <button key={d} type="button" className={[d === today && 'today', closed(d) && 'closed'].filter(Boolean).join(' ') || undefined} aria-pressed={d === day} disabled={d < today} onClick={() => onDay(d)} title={closed(d) ? 'No clinic' : undefined} aria-label={`${longDay(d)}${closed(d) ? ', no clinic' : ''}`}>
            <span>{toDate(d).toLocaleDateString('en-GB', { weekday: 'short' })}</span>{toDate(d).getDate()}
          </button>
        ))}
      </div>
      {!doctor ? <Empty>Choose a doctor to see the free times.</Empty> : slots.error || visits.error ? <Problem text={slots.error || visits.error} onRetry={() => { slots.reload(); visits.reload(); }} /> : !ready ? <Spinner /> : (
        <>
          {noHours && (
            <Note>
              {never ? 'No clinic hours are set for this doctor yet.' : 'This doctor has no clinic on this day.'} You can book a time all the same.
              {hasPermission('MASTERS_EDIT') && <> <button type="button" className="link" onClick={onHours}>{never ? 'Set the hours' : 'Change the hours'}</button></>}
            </Note>
          )}
          {hours.map(hour => (
            <div key={hour} className={day === today && hour === isoMinute().slice(11, 13) ? 'hour now' : 'hour'}>
              <span>{hour}:00</span>
              <div style={{ '--n': per }}>
                {cells.filter(c => c.time.startsWith(hour)).map(c => (c.visit
                  ? <Taken key={c.visit.id} {...c} style={column(c.time)} right={column(c.time).gridColumn > per / 2} />
                  : <button key={c.time} type="button" className="slot" style={column(c.time)} aria-pressed={c.time === time} disabled={isPast(day, c.time)} onClick={() => onTime(c.time)}>{c.time}</button>))}
              </div>
            </div>
          ))}
          <label className="key" style={{ marginTop: 14, color: C.mut, fontSize: 14 }}>
            Another time
            <input type="time" className="field" step={300} value={time} onChange={e => onTime(e.target.value)} style={{ width: 120 }} />
          </label>
        </>
      )}
    </section>
  );
}

function Taken({ time, visit: a, style, right }) {
  return (
    <div className="slot taken" style={style} tabIndex={0} aria-label={`${time}, ${personName(a.patient)}, ${STATUS[a.status].label}`}>
      <span>{time} {personName(a.patient)}</span>
      <div className="tip" style={right ? { left: 'auto', right: 0 } : undefined}>
        <strong>{time}, {personName(a.patient)}</strong>
        <div style={{ color: C.mut }}>{[a.patient?.mrn, ageSex(a.patient), a.patient?.phone].filter(Boolean).join(' · ')}</div>
        <div>{[STATUS[a.status].label, words(a.visitType), a.priority !== 'NORMAL' && words(a.priority)].filter(Boolean).join(', ')}</div>
        {a.reasonForVisit && <div style={{ maxWidth: 260, whiteSpace: 'normal' }}>{a.reasonForVisit}</div>}
      </div>
    </div>
  );
}

function Booked({ appointment: a, onAgain, onLeave }) {
  return (
    <>
      <PageHead back={{ label: 'Appointments', go: onLeave }} title="Appointment booked" sub={a.appointmentNumber}>
        <Button icon={CalendarPlus} onClick={onAgain}>Book another</Button>
        <Button tone="primary" onClick={onLeave}>Go to appointments</Button>
      </PageHead>
      <div className="page-body">
        <section className="card card-pad" style={{ maxWidth: 760 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 18 }}>
            <span className="sign grn"><Check size={22} /></span>
            <div><strong style={{ fontSize: 18 }}>{fmtDate(a.appointmentDate)}, {clock(a.appointmentTime)}</strong><span className="second">{doctorName(a.doctor)}</span></div>
          </div>
          <Facts columns={3} items={[
            ['Patient', personName(a.patient)], ['MRN', a.patient?.mrn], ['Phone', a.patient?.phone], ['Department', a.department?.name || a.doctor?.specialization], ['Visit type', words(a.visitType)], ['Priority', words(a.priority)],
            ['Reason for visit', a.reasonForVisit, true], ['Remarks', a.remarks, true],
          ]} />
        </section>
      </div>
    </>
  );
}
