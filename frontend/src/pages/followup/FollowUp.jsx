import { useEffect, useRef, useState } from 'react';
import { CalendarCheck2, CalendarClock, ClipboardPenLine, PhoneCall, PhoneOutgoing, Plus, Stethoscope } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C, S } from '../../components/module/theme';
import { Badge, Button, DataTable, DateRange, ListHeader, ModulePage, PatientCell, Pick, StatStrip, Tabs, Two } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { useLoad, usePlace, useSave } from '../../components/module/hooks';
import { ageSex, daysFromNow, doctorName, fmtDate, fmtTime, inDates, isoDate, matches, personName, plural, signedInDoctor, unique } from '../../components/module/format';
import api from '../../utils/api';
import { CONDITION, RESULT, SOURCE, STATE, callReason, choices, dueText, isOpen, needsDoctor } from './followUpData';
import FollowUpChart from './FollowUpChart';

export default function FollowUp() {
  return <ModulePage><FollowUpHome /></ModulePage>;
}

function FollowUpHome() {
  const { hasPermission } = useAuth();
  const [round, setRound] = useState(0);
  const again = () => setRound(n => n + 1);
  const place = usePlace('calls', again);
  const list = useLoad('/followups', null, round);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [state, setState] = useState('');
  const [[from, to], setDates] = useState([daysFromNow(-30), daysFromNow(30)]);
  const [adding, setAdding] = useState(false);
  const { busy, save } = useSave();

  // Review dates that doctors wrote in OPD and in discharge summaries become follow-ups by themselves.
  const synced = useRef(false);
  useEffect(() => {
    if (synced.current) return;
    synced.current = true;
    api.post('/followups/sync', {}).then(r => { if (r.data?.created) setRound(n => n + 1); }).catch(() => {});
  }, []);

  if (place.id) return <FollowUpChart key={place.id} id={place.id} place={place} />;

  const rows = (list.data || []).map(r => ({ ...r, id: r.followUp.id, patient: r.followUp.patient, call: callReason(r), worse: needsDoctor(r) }));
  const calls = rows.filter(r => r.call).sort((a, b) => a.call.rank - b.call.rank || (b.followUp.priority === 'HIGH') - (a.followUp.priority === 'HIGH') || a.followUp.dueDate.localeCompare(b.followUp.dueDate));
  const worse = rows.filter(r => r.worse), came = rows.filter(r => r.state === 'VISITED'), booked = rows.filter(r => ['BOOKED', 'MISSED'].includes(r.state));
  const due = rows.filter(r => ['OVERDUE', 'TODAY', 'UPCOMING'].includes(r.state));
  const month = rows.filter(r => inDates(r.followUp.dueDate, daysFromNow(-30), daysFromNow(-1)));
  const kept = month.filter(r => ['COMPLETED', 'VISITED'].includes(r.state));
  const phoned = rows.filter(r => r.lastContact && inDates(r.lastContact.contactedAt, daysFromNow(-30), isoDate())), reached = phoned.filter(r => r.lastContact.result === 'REACHED');
  const share = (part, all) => (all.length ? `${Math.round((part.length / all.length) * 100)}%` : '—');
  const fits = r => matches(search, personName(r.patient), r.patient.mrn, r.patient.phone, r.followUp.followUpNumber, r.followUp.reason, doctorName(r.followUp.doctor)) && (!department || r.followUp.department?.name === department);
  const tab = place.tab;

  const who = { label: 'Patient', minWidth: 130, render: r => <PatientCell patient={r.patient} detail={r.patient.mrn} /> };
  const phone = { label: 'Phone', nowrap: true, render: r => (r.patient.phone ? <a href={`tel:${r.patient.phone}`} style={{ color: C.navy, fontWeight: 600, textDecoration: 'none' }}>{r.patient.phone}</a> : '—') };
  const doctor = { label: 'Doctor', render: r => <Two top={doctorName(r.followUp.doctor)} bottom={r.followUp.department?.name} /> };
  const reason = { label: 'Follow-up for', minWidth: 190, render: r => <><div style={{ fontSize: 12 }}>{r.followUp.reason}</div><div style={{ fontSize: 11, color: C.sub, marginTop: 1 }}>{SOURCE[r.followUp.source]}{r.followUp.priority === 'HIGH' && <strong style={{ color: C.red }}> · high priority</strong>}</div></> };
  const dueOn = { label: 'Review due', nowrap: true, render: r => <><div>{fmtDate(r.followUp.dueDate)}</div><div style={{ fontSize: 11, color: r.state === 'OVERDUE' ? C.red : C.sub, fontWeight: r.state === 'OVERDUE' ? 700 : 400, marginTop: 1 }}>{isOpen(r.state) ? dueText(r.followUp.dueDate) : ''}</div></> };
  const last = { label: 'Last contact', nowrap: true, render: r => (r.lastContact ? <><div style={{ display: 'flex', gap: 4 }}><Badge tone={RESULT[r.lastContact.result]?.tone}>{RESULT[r.lastContact.result]?.label}</Badge>{r.lastContact.condition && r.lastContact.condition !== 'BETTER' && <Badge tone={CONDITION[r.lastContact.condition].tone}>{CONDITION[r.lastContact.condition].label}</Badge>}</div><div style={{ fontSize: 11, color: C.sub, marginTop: 3 }}>{fmtDate(r.lastContact.contactedAt)} · {plural(r.attempts, 'contact')}</div></> : <span style={{ color: C.sub }}>None yet</span>) };
  const status = { label: 'Status', render: r => <Badge tone={STATE[r.state].tone}>{STATE[r.state].label}</Badge> };
  const table = { loading: list.loading, error: list.error, onRetry: list.reload, openLabel: 'Open' };
  const mayAdd = ['DISCHARGE_CREATE', 'DISCHARGE_EDIT', 'NURSING_EDIT', 'APPOINTMENTS_EDIT'].some(hasPermission);

  return (
    <>
      <ListHeader title="Follow-Up" sub="Calls and reviews after a discharge or an OPD visit" search={search} onSearch={setSearch} placeholder="Search patient, phone, doctor…" onRefresh={again} loading={list.loading}>
        {mayAdd && <Button tone="primary" icon={Plus} onClick={() => setAdding(true)}>Plan a Review</Button>}
      </ListHeader>
      <StatStrip items={[
        { label: 'Calls to make', value: calls.length, icon: PhoneOutgoing, tone: 'blue', onClick: () => place.setTab('calls'), active: tab === 'calls' },
        { label: 'Worse, a doctor has to look', value: worse.length, icon: Stethoscope, tone: 'red', onClick: () => place.setTab('worse'), active: tab === 'worse' },
        { label: 'Reviews overdue', value: rows.filter(r => r.state === 'OVERDUE').length, icon: CalendarClock, tone: 'orange', onClick: () => { place.setTab('due'); setState('OVERDUE'); }, active: tab === 'due' && state === 'OVERDUE' },
        { label: 'Came, outcome to write', value: came.length, icon: ClipboardPenLine, tone: 'purple', onClick: () => place.setTab('came'), active: tab === 'came' },
        { label: 'Reviews kept, last 30 days', value: share(kept, month), icon: CalendarCheck2, tone: 'green', hint: `${kept.length} of ${plural(month.length, 'review')} that were due` },
        { label: 'Reached by phone, last 30 days', value: share(reached, phoned), icon: PhoneCall, tone: 'green', hint: `${reached.length} of ${plural(phoned.length, 'patient')} who were called` },
      ]} />
      <Tabs value={tab} onChange={key => { place.setTab(key); setState(''); }} tabs={[
        { key: 'calls', label: 'To Call', count: calls.length }, { key: 'worse', label: 'Needs a Doctor', count: worse.length, alert: true }, { key: 'due', label: 'Not Booked', count: due.length }, { key: 'booked', label: 'Booked', count: booked.length }, { key: 'came', label: 'Outcome to Write', count: came.length }, { key: 'all', label: 'All' },
      ]}>
        {tab === 'all' && <DateRange from={from} to={to} onChange={(a, b) => setDates([a, b])} />}
        {tab === 'due' && <Pick label="Status" value={state} onChange={setState} all="All dates" options={['OVERDUE', 'TODAY', 'UPCOMING'].map(value => ({ value, label: STATE[value].label }))} width={130} />}
        <Pick label="Department" value={department} onChange={setDepartment} all="All departments" options={unique(rows.map(r => r.followUp.department?.name))} width={tab === 'all' ? 140 : 190} />
      </Tabs>
      <div style={S.scroll}>
        {tab === 'calls' && <DataTable {...table} rows={list.data && calls.filter(fits)} onOpen={r => place.open(r.id, 'contacts')} openLabel="Call" empty={calls.length ? 'No patient matches.' : 'Everybody has been called.'} columns={[who, phone, { label: 'Why call', render: r => <Badge tone={r.call.tone}>{r.call.text}</Badge> }, reason, doctor, dueOn, last]} />}
        {tab === 'worse' && <DataTable {...table} rows={list.data && worse.filter(fits)} onOpen={r => place.open(r.id)} empty="No patient reported a problem." columns={[
          who, phone, { label: 'Complaints', minWidth: 200, render: r => <><Badge tone="red">{r.lastContact.condition === 'WORSE' ? 'Worse' : 'Doctor asked for'}</Badge><div style={{ fontSize: 12, marginTop: 4 }}>{r.lastContact.symptoms || r.lastContact.notes}</div></> }, { label: 'Told', nowrap: true, render: r => <Two top={fmtDate(r.lastContact.contactedAt)} bottom={`to ${r.lastContact.contactedBy}`} /> }, reason, doctor, status,
        ]} />}
        {tab === 'due' && <DataTable {...table} rows={list.data && due.filter(r => fits(r) && (!state || r.state === state))} onOpen={r => place.open(r.id, 'appointment')} openLabel="Book" empty="No review matches." columns={[who, phone, dueOn, status, reason, doctor, last]} />}
        {tab === 'booked' && <DataTable {...table} rows={list.data && booked.filter(fits)} onOpen={r => place.open(r.id)} empty="No review is booked." columns={[
          who, phone, { label: 'Appointment', nowrap: true, render: r => <Two top={`${fmtDate(r.followUp.appointment.appointmentDate)}, ${fmtTime(`${r.followUp.appointment.appointmentDate}T${r.followUp.appointment.appointmentTime}`)}`} bottom={r.followUp.appointment.appointmentNumber} /> }, status, reason, doctor, last,
        ]} />}
        {tab === 'came' && <DataTable {...table} rows={list.data && came.filter(fits)} onOpen={r => place.open(r.id, 'outcome')} openLabel="Write Outcome" empty="No outcome is waiting." columns={[who, { label: 'Came on', nowrap: true, render: r => fmtDate(r.followUp.appointment.appointmentDate) }, reason, doctor, last]} />}
        {tab === 'all' && <DataTable {...table} rows={list.data && rows.filter(r => fits(r) && inDates(r.followUp.dueDate, from, to))} onOpen={r => place.open(r.id)} empty="No follow-up in this period." columns={[
          { label: 'Follow-up', render: r => <Two mono top={r.followUp.followUpNumber} bottom={SOURCE[r.followUp.source]} /> }, who, dueOn, status, { ...reason, render: r => <span style={{ fontSize: 12 }}>{r.followUp.reason}</span> }, doctor, last,
        ]} />}
      </div>
      {adding && <PlanDialog busy={busy} onClose={() => setAdding(false)} onSubmit={async body => { const made = await save('post', '/followups', body, 'Review planned'); if (made) place.open(made.followUp.id); return made; }} />}
    </>
  );
}

function PlanDialog({ busy, onClose, onSubmit }) {
  const { user } = useAuth();
  const patients = useLoad('/patients'), doctors = useLoad('/doctors/active');
  if (!doctors.data && !doctors.error) return null;  // so that the doctor is filled in from the start
  return (
    <FormDialog title="Plan a review" sub="For a patient who has to be called or seen again." width={600} columns={2} busy={busy} onClose={onClose} submitLabel="Plan Review" submitTone="primary" initial={{ dueDate: daysFromNow(7), priority: 'NORMAL', doctorId: signedInDoctor(doctors.data || [], user)?.id }} onSubmit={onSubmit} fields={[
      { name: 'patientId', label: 'Patient', type: 'combo', numeric: true, required: true, span: 'all', options: (patients.data || []).filter(p => p.status !== 'DECEASED').map(p => ({ value: p.id, label: `${personName(p)} · ${p.mrn}`, detail: [ageSex(p), p.phone].filter(Boolean).join(' · ') })), hint: patients.error },
      { name: 'doctorId', label: 'Doctor', type: 'combo', numeric: true, required: true, span: 'all', options: (doctors.data || []).map(d => ({ value: d.id, label: doctorName(d), detail: d.department?.name })) },
      { name: 'dueDate', label: 'Due on', type: 'date', required: true, min: isoDate() }, { name: 'priority', label: 'Priority', type: 'select', required: true, options: choices({ NORMAL: 'Normal', HIGH: 'High' }) },
      { name: 'reason', label: 'Reason', required: true, span: 'all', maxLength: 500, placeholder: 'Blood pressure check, result of the biopsy…' }, { name: 'instructions', label: 'What the patient was told', type: 'textarea', rows: 2, maxLength: 1000 },
    ]} />
  );
}
