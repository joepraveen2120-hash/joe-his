import { CalendarClock, CheckCircle2, Stethoscope, UserRoundCheck, UserRoundX } from 'lucide-react';
import { Badge, Button, Modal, PatientCell, Two } from '../../components/module/ui';
import { ageSex, doctorName, fmtDate, matches, mrnOf, personName, toDate, words } from '../../components/module/format';

// What the pages about a clinic visit have in common: appointments, check-in, triage, consultation.

export const STATUS = {
  BOOKED: { label: 'Booked', tone: 'blue' }, CHECKED_IN: { label: 'Checked in', tone: 'green' }, IN_PROGRESS: { label: 'In progress', tone: 'orange' },
  COMPLETED: { label: 'Completed', tone: 'gray' }, NO_SHOW: { label: 'No show', tone: 'red' }, CANCELLED: { label: 'Cancelled', tone: 'gray' },
};
export const VISIT_TYPES = ['OPD', 'REVIEW', 'EMERGENCY', 'PROCEDURE', 'FOLLOW_UP'];
export const PRIORITIES = ['NORMAL', 'URGENT', 'EMERGENCY'];

/** 14:30:00 reads 14:30 */
export const clock = time => time?.slice(0, 5) || '—';
/** 14:30 is minute 870 of the day */
export const minutesOf = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
/** The days of the clinic hours, Monday first, with the key that the server knows. */
export const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(name => ({ name, short: name.slice(0, 3), key: name.slice(0, 3).toUpperCase() }));
export const weekday = day => WEEK[(toDate(day).getDay() + 6) % 7];
export const visitText = a => [a.patient && personName(a.patient), a.patient?.mrn, a.patient?.phone, a.appointmentNumber, a.tokenNumber, doctorName(a.doctor), a.doctor?.specialization, a.department?.name, STATUS[a.status]?.label, words(a.visitType), words(a.priority), a.appointmentDate, fmtDate(a.appointmentDate), a.reasonForVisit];
export const fitsVisit = (search, a) => matches(search, ...visitText(a));

export const VisitStatus = ({ status }) => <Badge tone={STATUS[status]?.tone}>{STATUS[status]?.label ?? words(status)}</Badge>;
export const Urgent = ({ priority }) => (priority && priority !== 'NORMAL' ? <Badge tone={priority === 'EMERGENCY' ? 'red' : 'orange'}>{words(priority)}</Badge> : null);

/** Columns that look the same on every one of these pages. */
export const VISIT = {
  token: { label: 'Token', render: a => <strong style={{ fontSize: 16 }}>{a.tokenNumber || '—'}</strong> },
  patient: { label: 'Patient', minWidth: 160, render: a => <PatientCell patient={a.patient} detail={ageSex(a.patient)} /> },
  mrn: { label: 'MRN', nowrap: true, render: a => <Two mono top={mrnOf(a.patient)} bottom={a.patient?.phone} /> },
  doctor: { label: 'Doctor', minWidth: 150, render: a => <Two top={doctorName(a.doctor)} bottom={a.department?.name || a.doctor?.specialization} /> },
  time: { label: 'Time', nowrap: true, render: a => clock(a.appointmentTime) },
  visit: { label: 'Visit', minWidth: 190, render: a => <Two top={words(a.visitType)} bottom={a.reasonForVisit} /> },
  status: { label: 'Status', render: a => <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}><VisitStatus status={a.status} /><Urgent priority={a.priority} /></div> },
};

export const STATUS_ICON = { BOOKED: CalendarClock, CHECKED_IN: UserRoundCheck, IN_PROGRESS: Stethoscope, COMPLETED: CheckCircle2, NO_SHOW: UserRoundX };
/** Tiles that count the visits by status and filter the list below. */
export const statusTiles = (rows, chosen, choose, keys = Object.keys(STATUS_ICON)) => keys.map(key => ({
  label: STATUS[key].label, value: rows.filter(a => a.status === key).length, icon: STATUS_ICON[key], onClick: () => choose(chosen === key ? '' : key), active: chosen === key,
}));

const ASK = {
  CANCELLED: { title: 'Cancel this appointment?', keep: 'Keep it', yes: 'Cancel appointment', done: 'The appointment is cancelled', after: 'The time becomes free for another patient.' },
  NO_SHOW: { title: 'Mark as no show?', keep: 'Not yet', yes: 'Mark as no show', done: 'Marked as no show', after: 'Do this when the patient did not come.' },
};
/** Asks before a visit is cancelled or marked as no show. asking: { visit, status } */
export function AskVisit({ asking, busy, onClose, onYes }) {
  if (!asking) return null;
  const { visit: a, status } = asking, ask = ASK[status];
  return (
    <Modal title={ask.title} width={460} onClose={onClose} footer={<><Button onClick={onClose}>{ask.keep}</Button><Button tone="danger" busy={busy} onClick={() => onYes(a, status, ask.done)}>{ask.yes}</Button></>}>
      <p style={{ margin: 0 }}><strong>{personName(a.patient)}</strong> with {doctorName(a.doctor)} on {fmtDate(a.appointmentDate)} at {clock(a.appointmentTime)}. {ask.after}</p>
    </Modal>
  );
}
