// Somebody comes in: a known patient, a new one, or a person whose name nobody knows.
import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button, Modal, Note } from '../../components/module/ui';
import Form from '../../components/module/Form';
import { useNotify, useSave } from '../../components/module/hooks';
import { ageSex, fmtDate, isoDate, isoMinute, mrnOf, options, personName } from '../../components/module/format';
import { normalizePhone, phoneError } from '../../utils/validation';
import { COMPLAINTS, LEGAL, MODES } from './erData';
import { LEVELS } from './levels';

const WHO = [{ value: 'KNOWN', label: 'Was here before', detail: 'Name, MRN or phone' }, { value: 'NEW', label: 'New patient', detail: 'A few details are enough' }, { value: 'UNKNOWN', label: 'Name not known', detail: 'Cannot speak, no papers' }];
const list = words => Object.entries(words).map(([value, label]) => ({ value, label }));
const phone = (name, label, more) => ({ name, label, inputMode: 'numeric', placeholder: '10-digit mobile number', check: value => phoneError(value, false), ...more });
/** Of the person who came along: a mobile, a landline, or 108. */
const reachable = v => (/^[+\d][\d\s()/-]{2,19}$/.test(v) ? null : 'This is not a phone number');
const AGE = { YEARS: 'years', MONTHS: 'months', DAYS: 'days' };

/** Name, sex and age. shown(values) says when they are asked for; about: the age is only a guess; guessed: one is on record already. */
const personFields = (shown, about = () => false, guessed) => [
  { name: 'firstName', label: 'First name', required: true, maxLength: 50, show: v => shown(v) && !about(v) }, { name: 'lastName', label: 'Last name', maxLength: 50, show: v => shown(v) && !about(v) }, phone('phone', 'Phone number', { show: v => shown(v) && !about(v) }),
  { name: 'gender', label: 'Sex', type: 'select', required: true, options: options(['MALE', 'FEMALE', 'OTHER']), show: shown },
  { name: 'age', label: v => (about(v) ? 'Age, about' : 'Age'), type: 'number', min: 0, max: 120, step: 1, required: v => !guessed && !v.dateOfBirth, hint: guessed && 'Empty: as estimated', disabled: v => !!v.dateOfBirth, show: shown, check: v => (Number.isInteger(Number(v)) ? null : 'Enter a whole number') },
  { name: 'ageIn', label: 'in', type: 'select', required: true, options: list(AGE), initial: 'YEARS', disabled: v => !!v.dateOfBirth, show: v => shown(v) && !v.dateOfBirth },
  { name: 'dateOfBirth', label: 'Date of birth, if known', type: 'date', max: isoDate(), show: v => shown(v) && !about(v) },
];

/** The answer to "is this the same person?": those who are registered with this name, or somebody new. */
function Known({ question, what, busy, onPick, onNew, onBack }) {
  return (
    <>
      <Note>{question.message} {what}</Note>
      <ul className="known-list">
        {question.patients.map(p => (
          <li key={p.id}>
            <span style={{ minWidth: 0 }}><strong>{p.name}</strong><span className="second">{[`MRN ${mrnOf(p)}`, ageSex(p), `born ${fmtDate(p.dateOfBirth)}`, p.phone].filter(Boolean).join(', ')}</span></span>
            <Button small tone="primary" busy={busy} onClick={() => onPick(p)}>This is the patient</Button>
          </li>
        ))}
      </ul>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}><Button onClick={onBack}>Back</Button><Button icon={UserPlus} busy={busy} onClick={onNew}>Somebody else, register as new</Button></div>
    </>
  );
}

/** places: those that are free. onDone(id): the visit that was opened. */
export default function ArrivalDialog({ places, onClose, onDone }) {
  const { hasPermission } = useAuth(), notify = useNotify(), { busy, save } = useSave(), [known, setKnown] = useState(null);
  const mayTriage = hasPermission('EMERGENCY_EDIT'), named = v => v.who !== 'KNOWN' && !!v.who, unknown = v => v.who === 'UNKNOWN';

  const send = async (body, sure) => {
    const done = await save('post', '/emergency', { ...body, sure }, data => `${personName(data.visit.patient)} is registered in the emergency department`, data => { if (data?.question === 'known') setKnown({ ...data, body }); return data?.question === 'known'; });
    if (done) { onClose(); onDone(done.visit.id, !done.visit.level && mayTriage); }
    return done;
  };
  const submit = ({ who, patientId, ...body }) => {
    if (who === 'KNOWN' && !patientId) { notify('Choose the patient first.', 'error'); return null; }
    return send({ ...body, patientId: who === 'KNOWN' ? patientId : null, unknown: who === 'UNKNOWN', phone: body.phone && normalizePhone(body.phone) });
  };

  return (
    <Modal title={known ? 'Is it one of these?' : 'New arrival'} sub={known ? undefined : 'Only what is needed now. Everything else can follow later.'} width={820} onClose={onClose}>
      {known && <Known question={known} what="Choose the right record, so that the earlier results can be seen." busy={busy} onBack={() => setKnown(null)} onPick={p => send({ ...known.body, patientId: p.id })} onNew={() => send(known.body, true)} />}
      <div hidden={!!known}>
        <Form inDialog keep columns={6} least={104} busy={busy} submitTone="primary" submitLabel="Register arrival" onCancel={onClose} onSubmit={submit} initial={{ who: 'KNOWN', arrivalMode: 'WALKED', arrivedAt: isoMinute(), ageIn: 'YEARS' }}
          fields={[
            { name: 'who', label: 'Who is it?', type: 'choice', tiles: 3, required: true, options: WHO, span: 'all' },
            { name: 'patientId', label: 'Patient', type: 'patient', numeric: true, required: true, span: 'all', show: v => v.who === 'KNOWN' },
            ...personFields(named, unknown).map(f => ({ ...f, span: ['age', 'ageIn'].includes(f.name) ? 1 : 2 })),
            { type: 'heading', label: 'What happened' },
            { name: 'complaint', label: 'What is wrong', required: true, span: 4, maxLength: 500, suggestions: COMPLAINTS, placeholder: 'e.g. Chest pain' }, { name: 'since', label: 'Since when', span: 2, maxLength: 80, suggestions: ['30 minutes', '1 hour', '2 hours', '4 hours', 'this morning', 'last night', 'yesterday', '3 days'], placeholder: 'e.g. 2 hours' },
            { name: 'arrivalMode', label: 'How the patient came', type: 'choice', required: true, options: list(MODES) },
            { name: 'referredFrom', label: 'Which hospital or doctor', span: 'all', maxLength: 150, show: v => v.arrivalMode === 'REFERRED' },
            { name: 'broughtBy', label: 'Who came with the patient', span: 2, maxLength: 120, placeholder: 'e.g. Ravi Kumar, son' }, { name: 'broughtByPhone', label: 'Phone of this person', span: 2, maxLength: 20, placeholder: 'Mobile or landline', check: reachable }, { name: 'arrivedAt', label: 'Arrived at', type: 'datetime', required: true, span: 2, max: () => isoMinute(new Date(Date.now() + 4 * 60000)) },
            ...(mayTriage ? [
              { name: 'level', label: 'How urgent, at first look', type: 'choice', numeric: true, options: Object.entries(LEVELS).map(([value, { label }]) => ({ value, label: `${value}  ${label}` })), hint: v => (v.level ? LEVELS[v.level].about : 'Leave it open when the triage comes later') },
              { name: 'place', label: 'Bring to', type: 'select', span: 'all', placeholder: 'Waiting room', options: places, show: v => !!v.level },
            ] : []),
            { name: 'medicoLegal', label: 'Police case: accident, assault, burn, poisoning or an unclear cause', type: 'checkbox', span: 'all' },
            { name: 'legalKind', label: 'Kind of case', type: 'select', span: 2, options: list(LEGAL), show: v => v.medicoLegal }, { name: 'policeStation', label: 'Police station, if known', span: 2, maxLength: 120, show: v => v.medicoLegal }, { name: 'policeReference', label: 'Number or officer', span: 2, maxLength: 120, show: v => v.medicoLegal },
          ]} />
      </div>
    </Modal>
  );
}

/** The person has a name now: a new one, or the record from an earlier visit. */
export function IdentifyDialog({ id, patient, onClose, onDone }) {
  const { busy, save } = useSave(), [known, setKnown] = useState(null), isNew = v => v.who === 'NEW';
  const send = async (body, sure) => {
    const done = await save('post', `/emergency/${id}/identify`, { ...body, sure }, data => `This is ${personName(data.visit.patient)}`, data => { if (data?.question === 'known') setKnown({ ...data, body }); return data?.question === 'known'; });
    if (done) { onDone(done); onClose(); }
    return done;
  };
  return (
    <Modal title={known ? 'Is it one of these?' : 'Who is it?'} sub={known ? undefined : `Until now: ${personName(patient)}`} width={680} onClose={onClose}>
      {known && <Known question={known} what="Everything that was written today moves to the record you choose." busy={busy} onBack={() => setKnown(null)} onPick={p => send({ patientId: p.id })} onNew={() => send(known.body, true)} />}
      <div hidden={!!known}>
        <Form inDialog keep columns={6} least={92} busy={busy} submitTone="primary" submitLabel="Save the name" onCancel={onClose} initial={{ who: 'NEW', gender: patient.gender, ageIn: 'YEARS' }}
          onSubmit={({ who, patientId, ...body }) => send(who === 'KNOWN' ? { patientId } : { ...body, phone: body.phone && normalizePhone(body.phone) })}
          fields={[
            { name: 'who', label: 'Record', type: 'choice', tiles: 2, required: true, span: 'all', options: [{ value: 'NEW', label: 'First visit', detail: 'The temporary record gets the name' }, { value: 'KNOWN', label: 'Was here before', detail: 'The visit moves to the old record' }] },
            { name: 'patientId', label: 'Patient', type: 'patient', numeric: true, required: true, span: 'all', show: v => v.who === 'KNOWN' },
            ...personFields(isNew, undefined, true).map(f => ({ ...f, span: ['age', 'ageIn'].includes(f.name) ? 1 : 2 })),
          ]} />
      </div>
    </Modal>
  );
}
