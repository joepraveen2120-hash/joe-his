import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarCheck2, ClipboardPenLine, PhoneCall, Stethoscope } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C, S } from '../../components/module/theme';
import { Activity, Badge, Button, Card, Chip, Empty, Facts, MiniTable, Note, Problem, RecordShell, Spinner, Stack, Two, WorkflowCard } from '../../components/module/ui';
import Form, { FormDialog } from '../../components/module/Form';
import Columns from '../../components/module/Columns';
import { useLoad, useRecord, useSave } from '../../components/module/hooks';
import { daysFromNow, doctorName, fmtDate, fmtDateTime, fmtTime, isoDate } from '../../components/module/format';
import { WEEK, weekday } from '../appointment/visitData';
import { CHANNEL, CONDITION, MEDICINES, RESULT, SOURCE, STATE, choices, dueText, isOpen, needsDoctor, warningSigns } from './followUpData';

const at = ap => `${fmtDate(ap.appointmentDate)}, ${fmtTime(`${ap.appointmentDate}T${ap.appointmentTime}`)}`;

export default function FollowUpChart({ id, place }) {
  const { hasPermission } = useAuth();
  const { data: d, loading, error, reload, busy, run } = useRecord(`/followups/${id}`);
  const [moving, setMoving] = useState(false);
  const f = d?.followUp, state = d?.state, base = `/followups/${id}`, go = place.setSection, section = place.section || 'overview';
  const open = !!f && isOpen(state);
  const mayFinish = hasPermission('DISCHARGE_EDIT'), mayCall = mayFinish || ['DISCHARGE_CREATE', 'NURSING_EDIT', 'APPOINTMENTS_EDIT'].some(hasPermission);
  const reached = (d?.contacts || []).filter(c => c.result === 'REACHED');
  const worse = d && needsDoctor({ state, lastContact: d.contacts[0] });
  const common = { d, f, state, base, run, busy, go, open, mayFinish, mayCall, reached, worse, move: open && mayCall ? () => setMoving(true) : null, hasPermission };

  const sections = [
    { key: 'overview', label: 'Overview' },
    { key: 'contacts', label: 'Calls', count: d?.contacts.length || null },
    { key: 'appointment', label: 'Appointment', flag: ['BOOKED', 'VISITED'].includes(state) || (state === 'COMPLETED' && !!f?.appointment) || null },
    { key: 'outcome', label: 'Outcome', flag: state === 'COMPLETED' || null },
    { key: 'advice', label: 'Advice Given' },
    { key: 'activity', label: 'Activity' },
  ];

  return (
    <>
      <RecordShell backLabel="All follow-ups" onBack={place.close} patient={f?.patient} sections={sections} section={section} onSection={go} loading={loading && !d} error={error} onRetry={reload}
        chips={f && <><Badge tone={STATE[state].tone}>{STATE[state].label}</Badge><Chip>{SOURCE[f.source]}</Chip>{f.priority === 'HIGH' && <Chip tone="red">High priority</Chip>}</>}
        about={f?.followUpNumber}
        facts={f ? [['Review due', fmtDate(f.dueDate)], ['Doctor', doctorName(f.doctor)], ['Department', f.department?.name], ['Phone', f.patient.phone]] : []}>
        {d && (
          <>
            {worse && <Note tone="red" icon={Stethoscope}>The patient {d.contacts[0].condition === 'WORSE' ? 'feels worse' : 'has a problem'}{d.contacts[0].symptoms ? `: ${d.contacts[0].symptoms}` : ''}. A doctor has to look at this.</Note>}
            {section === 'overview' && <Overview {...common} />}
            {section === 'contacts' && <Contacts {...common} />}
            {section === 'appointment' && <Appointment {...common} />}
            {section === 'outcome' && <Outcome {...common} />}
            {section === 'advice' && <Advice f={f} summary={d.summary} emergency={d.emergency} mayOpen={hasPermission('EMERGENCY_VIEW')} />}
            {section === 'activity' && <Card title="Activity"><Activity entries={d.timeline} /></Card>}
          </>
        )}
      </RecordShell>
      {moving && (
        <FormDialog title="Move the review" sub={f.appointment && state === 'BOOKED' ? `The appointment on ${at(f.appointment)} is cancelled.` : undefined} width={440} columns={1} busy={busy} onClose={() => setMoving(false)} submitLabel="Move review" submitTone="primary" initial={{ dueDate: f.dueDate > isoDate() ? f.dueDate : daysFromNow(1) }} onSubmit={body => run('post', `${base}/reschedule`, body, 'Review moved')}
          fields={[{ name: 'dueDate', label: 'New date', type: 'date', required: true, min: isoDate(), check: v => (v === f.dueDate ? 'This is the date it already has' : null) }, { name: 'reason', label: 'Reason', required: true, maxLength: 255, suggestions: ['Patient is travelling', 'Patient asked for a later date', 'Result is not ready yet', 'Doctor is on leave', 'Has to come earlier'] }]} />
      )}
    </>
  );
}

// ─── Overview ────────────────────────────────────────────────────────────────

function Overview({ d, f, state, go, open, reached, move, hasPermission }) {
  const navigate = useNavigate();
  const last = d.contacts[0], came = ['VISITED', 'COMPLETED'].includes(state);
  return (
    <Columns
      left={[
        <WorkflowCard key="steps" title="Steps of the follow-up" steps={[
          { label: 'Review planned', done: true, detail: `${SOURCE[f.source]}, due ${fmtDate(f.dueDate)}` },
          { label: 'Speak to the patient', done: reached.length > 0, optional: state === 'COMPLETED' || !!f.appointment, detail: last ? `${RESULT[last.result]?.label}, ${fmtDateTime(last.contactedAt)}` : 'Not called yet', go: () => go('contacts') },
          { label: 'Book the visit', done: !!f.appointment && state !== 'MISSED', optional: state === 'COMPLETED', detail: f.appointment ? at(f.appointment) : 'No appointment yet', go: () => go('appointment') },
          { label: 'Patient comes', done: came, problem: state === 'MISSED', detail: state === 'MISSED' ? 'Did not come' : came ? 'Seen by the doctor' : dueText(f.appointment?.appointmentDate ?? f.dueDate) },
          { label: 'Write the outcome', done: state === 'COMPLETED', detail: state === 'CLOSED' ? 'Closed without a review' : f.closedAt ? `${f.closedBy}, ${fmtDateTime(f.closedAt)}` : 'By the doctor', go: () => go('outcome') },
        ]} />,
      ]}
      right={[
        <Card key="review" title="Review" action={move && <Button small onClick={move}>Move review</Button>}>
          <Facts items={[['Due', `${fmtDate(f.dueDate)}${open ? ` (${dueText(f.dueDate)})` : ''}`], ['Doctor', doctorName(f.doctor)], ['Reason', f.reason, true], ['What the patient was told', f.instructions, true], ['Outcome', f.outcome, true], ['Closed because', f.closedReason, true]]} />
        </Card>,
      ]}
      extra={[
        last && (
          <Card key="last" title="Last contact" sub={`${CHANNEL[last.channel] ?? last.channel}, ${fmtDateTime(last.contactedAt)}, by ${last.contactedBy}`} action={<Badge tone={RESULT[last.result]?.tone}>{RESULT[last.result]?.label}</Badge>}>
            <Facts items={[['Condition', last.condition && CONDITION[last.condition]?.label], ['Medicines', MEDICINES[last.medicationAdherence]], ['Complaints', last.symptoms, true], ['Notes', last.notes, true], ['Call again on', last.nextContactOn && fmtDate(last.nextContactOn)]]} />
          </Card>
        ),
        <PatientContact key="phone" p={f.patient} />,
        <Card key="records" title="Records">
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Button small onClick={() => go('advice')}>{f.source === 'IPD' ? 'Discharge summary' : 'Advice Given'}</Button>
            {hasPermission('EMR_VIEW') && <Button small onClick={() => navigate(`/emr?id=${f.patient.id}`)}>Clinical record</Button>}
          </div>
        </Card>,
      ]} />
  );
}

const PatientContact = ({ p }) => {
  const call = number => number && <a href={`tel:${number}`} style={{ color: C.brand, fontWeight: 600, textDecoration: 'none' }}>{number}</a>;
  return <Card title="Phone numbers"><Facts items={[['Patient', call(p.phone)], ['Second number', call(p.alternatePhone)], [['Family', p.emergencyContactName, p.emergencyContactRelationship && `(${p.emergencyContactRelationship.toLowerCase()})`].filter(Boolean).join(' '), call(p.emergencyContactPhone)], ['Town', p.city]]} /></Card>;
};

// ─── Calls ───────────────────────────────────────────────────────────────────

function Contacts({ d, f, base, run, busy, go, open, mayCall }) {
  const signs = warningSigns(f.department?.name);
  const spoken = v => v.result === 'REACHED';
  const submit = async (body, values) => {
    const ticked = signs.filter((s, i) => values[`sign${i}`] === true && spoken(values));
    const ok = await run('post', `${base}/contacts`, {
      channel: body.channel, result: body.result, condition: body.condition, medicationAdherence: body.medicationAdherence, symptoms: [...ticked, body.symptoms].filter(Boolean).join(', ') || null,
      notes: body.notes, escalated: body.escalated, nextContactOn: body.nextContactOn,
    }, body.escalated ? 'Saved. The doctors have been told.' : 'Contact saved');
    if (ok && spoken(values) && !f.appointment) go('appointment');
    return ok;
  };
  return (
    <Stack side columns={open && mayCall ? 'minmax(0,1.7fr) minmax(0,1fr)' : 1}>
      {open && mayCall && (
        <Card title="Call the patient" sub={f.instructions ? `The patient was told: ${f.instructions}` : undefined}>
          <Form draftKey="contact" columns={2} busy={busy} submitTone="primary" submitIcon={PhoneCall} submitLabel="Save contact" initial={{ channel: 'CALL' }} onSubmit={submit}
            change={(v, name) => ((name.startsWith('sign') && v[name]) || (name === 'condition' && v.condition === 'WORSE') ? { escalated: true } : null)}
            fields={[
              { name: 'channel', label: 'How', type: 'select', required: true, options: choices(CHANNEL) }, { name: 'result', label: 'Result', type: 'select', required: true, options: choices(RESULT) },
              { name: 'condition', label: 'How does the patient feel?', type: 'select', required: true, options: choices(CONDITION), show: spoken }, { name: 'medicationAdherence', label: 'Medicines', type: 'select', required: true, options: choices(MEDICINES), show: spoken },
              { type: 'heading', label: `Ask about these signs${f.department?.name ? ` (${f.department.name})` : ''}`, show: spoken },
              ...signs.map((label, i) => ({ name: `sign${i}`, label, type: 'checkbox', show: spoken })),
              { name: 'symptoms', label: 'Other complaints', span: 'all', maxLength: 500, show: spoken },
              { name: 'notes', label: 'Notes', type: 'textarea', rows: 2, maxLength: 1000 },
              { name: 'nextContactOn', label: 'Call again on', type: 'date', min: v => (v.result === 'CALL_BACK' ? isoDate() : daysFromNow(1)), required: v => v.result === 'CALL_BACK' },
              { name: 'escalated', label: 'A doctor has to look at this today', type: 'checkbox', hint: 'The doctors get a message', show: spoken },
            ]} />
        </Card>
      )}
      <Stack>
        <PatientContact p={f.patient} />
        <Card title="Contacts so far">
          {d.contacts.length === 0 ? <Empty>Nobody has called yet.</Empty> : d.contacts.map((c, i) => (
            <div key={c.id} style={{ padding: '10px 0', borderTop: i ? `1px solid ${C.line}` : 'none', fontSize: 14 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}><Badge tone={RESULT[c.result]?.tone}>{RESULT[c.result]?.label}</Badge>{c.condition && <Badge tone={CONDITION[c.condition]?.tone}>{CONDITION[c.condition]?.label}</Badge>}{c.escalated && <Badge tone="red">Doctor told</Badge>}</div>
              {c.symptoms && <div style={{ color: C.ink, fontWeight: 600 }}>{c.symptoms}</div>}
              {c.medicationAdherence && c.medicationAdherence !== 'TAKING' && <div style={{ color: C.ink }}>{MEDICINES[c.medicationAdherence]}</div>}
              {c.notes && <div style={{ color: C.ink }}>{c.notes}</div>}
              <div style={{ color: C.mut, fontSize: 13, marginTop: 2 }}>{[CHANNEL[c.channel], c.contactedBy, fmtDateTime(c.contactedAt), c.nextContactOn && `again on ${fmtDate(c.nextContactOn)}`].filter(Boolean).join(' · ')}</div>
            </div>
          ))}
        </Card>
      </Stack>
    </Stack>
  );
}

// ─── Appointment ─────────────────────────────────────────────────────────────

function Appointment({ f, state, base, run, busy, go, open, mayCall, move }) {
  const ap = f.appointment;
  return (
    <Stack>
      {ap && (
        <Card title="Appointment" action={<div style={{ display: 'flex', gap: 8 }}>{state === 'BOOKED' && move && <Button small onClick={move}>Move review</Button>}{state === 'VISITED' && <Button small tone="primary" onClick={() => go('outcome')}>Write outcome</Button>}</div>}>
          {state === 'MISSED' && <Note tone="red">The patient did not come. Call the patient and book a new visit.</Note>}
          <Facts columns={3} items={[['Number', ap.appointmentNumber], ['Date and time', at(ap)], ['Doctor', doctorName(ap.doctor)], ['Status', { BOOKED: 'Booked', CHECKED_IN: 'Arrived', COMPLETED: 'Seen by the doctor', CANCELLED: 'Cancelled', NO_SHOW: 'Did not come' }[ap.status] ?? ap.status], ['Token', ap.tokenNumber], ['Reason', ap.reasonForVisit]]} />
        </Card>
      )}
      {open && ['OVERDUE', 'TODAY', 'UPCOMING', 'MISSED'].includes(state) && (mayCall ? <Booking f={f} base={base} run={run} busy={busy} /> : !ap && <Card title="Appointment"><Empty>No appointment is booked yet.</Empty></Card>)}
      {!open && !ap && <Card title="Appointment"><Empty>There was no appointment for this follow-up.</Empty></Card>}
    </Stack>
  );
}

function Booking({ f, base, run, busy }) {
  const today = isoDate(), now = new Date().toTimeString().slice(0, 5);
  const [doctorId, setDoctorId] = useState(String(f.doctor?.id ?? ''));
  const [date, setDate] = useState(f.dueDate > today ? f.dueDate : today);
  const [time, setTime] = useState('');
  const doctors = useLoad('/doctors/active');
  const slots = useLoad(doctorId && date ? '/doctor-schedules/slots' : null, { doctorId, date });
  const hours = useLoad(doctorId ? `/doctor-schedules/doctor/${doctorId}` : null);
  const visits = useLoad(`/appointments/patient/${f.patient.id}`);
  const { busy: booking, save } = useSave();
  const doctor = (doctors.data || []).find(d => String(d.id) === doctorId);
  const free = (slots.data || []).filter(s => s.available && (date !== today || s.time > now));
  const known = (visits.data || []).filter(a => a.status === 'BOOKED' && a.appointmentDate >= today);
  const clinic = WEEK.filter(day => (hours.data || []).some(h => h.dayOfWeek === day.key)).map(day => day.short);
  const nextClinicDay = () => {
    const open = new Set((hours.data || []).map(h => h.dayOfWeek)), day = new Date(`${date}T00:00:00`);
    for (let i = 0; i < 14; i++) { day.setDate(day.getDate() + 1); if (open.has(weekday(day).key)) { setDate(isoDate(day)); setTime(''); return; } }
  };
  const link = appointmentId => run('post', `${base}/book`, { appointmentId }, 'The visit is booked');

  const book = async () => {
    const made = await save('post', '/appointments', { patientMrn: f.patient.mrn, doctor: { id: Number(doctorId) }, department: doctor?.department && { id: doctor.department.id }, appointmentDate: date, appointmentTime: time, visitType: 'FOLLOW_UP', reasonForVisit: (f.reason || 'Follow-up').slice(0, 250) });
    if (!made) { slots.reload(); return; }
    if (!await link(made.id)) visits.reload();  // the new appointment is then offered above
  };

  return (
    <>
      {known.length > 0 && (
        <Card title="The patient already has an appointment">
          <MiniTable rows={known} columns={[{ label: 'Date', render: a => <Two top={at(a)} bottom={a.appointmentNumber} /> }, { label: 'Doctor', render: a => <Two top={doctorName(a.doctor)} bottom={a.department?.name} /> }, { label: 'For', render: a => a.reasonForVisit || '—' }, { label: '', align: 'right', render: a => <Button small tone="soft" busy={busy} onClick={() => link(a.id)}>Use this one</Button> }]} />
        </Card>
      )}
      <Card title="Book a visit" sub={`The review is due on ${fmtDate(f.dueDate)}, ${dueText(f.dueDate)}.`}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14, marginBottom: 14 }}>
          <div><label htmlFor="fu-doctor" style={S.label}>Doctor</label><select id="fu-doctor" value={doctorId} onChange={e => { setDoctorId(e.target.value); setTime(''); }} style={S.input}><option value="">Select…</option>{(doctors.data || []).map(d => <option key={d.id} value={d.id}>{doctorName(d)}{d.department ? `, ${d.department.name}` : ''}</option>)}</select></div>
          <div><label htmlFor="fu-date" style={S.label}>Date</label><input id="fu-date" type="date" value={date} min={today} onChange={e => { setDate(e.target.value); setTime(''); }} style={S.input} /></div>
          <div style={{ alignSelf: 'end', fontSize: 13, color: C.mut, paddingBottom: 9 }}>{hours.data && (clinic.length ? `Clinic days: ${clinic.join(', ')}` : 'This doctor has no clinic hours yet.')}</div>
        </div>
        {slots.error ? <Problem text={slots.error} onRetry={slots.reload} /> : !doctorId || !date ? <Empty>Choose a doctor and a date.</Empty> : !slots.data ? <Spinner /> : free.length === 0 ? <Empty action={clinic.length > 0 && <Button small tone="soft" onClick={nextClinicDay}>Next clinic day</Button>}>{slots.data.length ? 'No free time is left on this day.' : `${doctorName(doctor)} has no clinic on this day.`}</Empty> : (
          <div role="group" aria-label="Free times" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))', gap: 8, opacity: slots.loading ? 0.5 : 1 }}>
            {free.map(s => <button key={s.time} type="button" aria-pressed={time === s.time} onClick={() => setTime(s.time)} style={{ padding: '7px 0', borderRadius: 10, fontFamily: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer', border: `1px solid ${time === s.time ? C.brand : C.line}`, background: time === s.time ? C.btn : C.card, color: time === s.time ? '#fff' : C.ink }}>{fmtTime(`${date}T${s.time}`)}</button>)}
          </div>
        )}
        <div style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
          <Button tone="primary" icon={CalendarCheck2} busy={busy || booking} disabled={!time} onClick={book}>Book visit</Button>
          {time && <span style={{ fontSize: 14, color: C.ink }}>{doctorName(doctor)}, {fmtDate(date)}, {fmtTime(`${date}T${time}`)}</span>}
        </div>
      </Card>
    </>
  );
}

// ─── Outcome ─────────────────────────────────────────────────────────────────

function Outcome({ f, state, base, run, busy, open, mayFinish, mayCall }) {
  if (!open) return (
    <Card title="Outcome" sub={`${state === 'COMPLETED' ? 'Completed' : 'Closed'} by ${f.closedBy}, ${fmtDateTime(f.closedAt)}`}><Facts columns={1} items={[['Outcome', f.outcome], ['Closed without a review because', f.closedReason]]} /></Card>
  );
  return (
    <Stack side columns={mayFinish && mayCall ? 'minmax(0,1.4fr) minmax(0,1fr)' : 1}>
      {mayFinish ? (
        <Card title="Write the outcome" sub={state === 'VISITED' ? `The patient came on ${fmtDate(f.appointment.appointmentDate)}.` : 'After the visit, or when the call was enough.'}>
          <Form draftKey="outcome" columns={2} busy={busy} submitTone="primary" submitIcon={ClipboardPenLine} submitLabel="Finish follow-up" onSubmit={(body, values) => run('post', `${base}/complete`, body, values.nextReviewOn ? 'Finished, and the next review is planned' : 'Follow-up finished')} fields={[
            { name: 'outcome', label: 'Outcome', type: 'textarea', rows: 4, required: true, maxLength: 2000, placeholder: 'Findings, changes in the treatment, results' },
            { name: 'nextReviewOn', label: 'Next review on', type: 'date', min: daysFromNow(1), hint: 'Leave empty when no further review is needed' },
          ]} />
        </Card>
      ) : <Card title="Outcome"><Empty>The doctor writes the outcome after the review.</Empty></Card>}
      {mayCall && (
        <Card title="Close without a review" sub="Not reached, or does not want to come.">
          <Form columns={1} busy={busy} submitTone="danger" submitLabel="Close follow-up" onSubmit={body => run('post', `${base}/close`, body, 'Follow-up closed')} fields={[
            { name: 'reason', label: 'Reason', required: true, maxLength: 255, suggestions: ['Not reachable after three attempts', 'Treated in another hospital', 'Does not want to come', 'Moved to another town', 'Recovered, no review needed'] },
          ]} note={state === 'BOOKED' ? <Note tone="orange">The appointment on {at(f.appointment)} is cancelled as well.</Note> : null} />
        </Card>
      )}
    </Stack>
  );
}

// ─── Advice ──────────────────────────────────────────────────────────────────

function Advice({ f, summary: s, emergency: e, mayOpen }) {
  const v = f.consultation, navigate = useNavigate();
  if (s) return (
    <Card title="Discharge summary" sub={`Admission ${f.admission.admissionNumber}, ${fmtDate(f.admission.admissionDate)} to ${fmtDate(f.admission.dischargeDate)}`}>
      <Facts items={[['Final diagnosis', s.finalDiagnosis, true], ['Course in the hospital', s.hospitalCourse, true], ['Medicines to take at home', s.medicationsOnDischarge, true], ['When to come back at once', s.returnToHospitalWarnings, true], ['Diet', s.dietaryAdvice], ['Activity', s.activityRestrictions], ['Follow-up', s.followUpInstructions, true]]} />
    </Card>
  );
  if (e) return (
    <Card title="Visit in the emergency department" sub={`${e.visitNumber}, ${fmtDateTime(e.arrivedAt)}`} action={mayOpen && <Button small onClick={() => navigate(`/emergency?id=${e.id}`)}>Open visit</Button>}>
      <Facts items={[['Diagnosis', [e.diagnosis, e.icd10Code && `(${e.icd10Code})`].filter(Boolean).join(' '), true], ['Why the patient came', e.complaint, true], ['Summary', e.summary, true], ['Advice', e.advice, true], ['When to come back at once', e.warningSigns, true], ['Next visit', e.reviewOn && [fmtDate(e.reviewOn), e.reviewWith].filter(Boolean).join(', ')]]} />
    </Card>
  );
  if (v) return (
    <Card title="OPD visit" sub={`${doctorName(v.doctor ?? f.doctor)}, ${fmtDateTime(v.consultedAt)}`}>
      <Facts items={[['Diagnosis', [v.diagnosisDescription, v.icd10Code && `(${v.icd10Code})`].filter(Boolean).join(' '), true], ['Complaints', v.subjective, true], ['Findings', v.objective, true], ['Plan', v.treatmentPlan || v.plan, true], ['Advice', v.advice, true]]} />
    </Card>
  );
  return <Card title="Advice Given"><Facts columns={1} items={[['Reason', f.reason], ['What the patient was told', f.instructions]]} /></Card>;
}
