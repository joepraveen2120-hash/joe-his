import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Badge, Card, Choice, Empty, Facts, Fold } from '../../components/module/ui';
import Form from '../../components/module/Form';
import { AiDraft } from '../../components/module/Ai';
import { nameOf } from '../../components/module/care';
import { useSave } from '../../components/module/hooks';
import { doctorName, fmtWhen, signedInDoctor } from '../../components/module/format';
import { Records } from './WardCare';
import { NOTES, ROUNDS, nameIn, noteQuestion, roundQuestion } from './stayData';

const big = text => text.replace(/^./, c => c.toUpperCase());

/** A form with a draft from the AI service. names: which texts of the answer belong to which field: [name, label]. */
function Drafted({ names, question, button, title, fields, ...form }) {
  return <Form {...form} fields={fields} note={form.disabled ? null : (values, fill) => <AiDraft {...{ names, question, button, title, values, fill }} />} />;
}

const ROUND = [['chiefComplaint', 'Complaints and condition now'], ['clinicalFindings', 'Findings'], ['assessment', 'Assessment'], ['plan', 'Plan'], ['medicationChanges', 'Changes of medicines'], ['newOrders', 'New orders'], ['dischargePlan', 'Plan for discharge']];

export function Rounds({ id, stay, rounds, doctors, may, onSaved, record }) {
  const { user } = useAuth();
  const { busy, save } = useSave();
  const me = signedInDoctor(doctors, user)?.id ?? stay.doctor?.id;
  const send = async body => { const done = await save('post', `/ipd/${id}/rounds`, body, 'Round saved'); if (done) onSaved(done); return done; };
  return (
    <Records always beside title="New round" may={may} count={rounds.length} empty="No round yet." form={() => (
      <Drafted key={doctors.length ? 'ready' : 'wait'} names={ROUND} question={() => roundQuestion(record)} button="Draft with AI" title="Draft of the round note" draftKey="round" columns={2} busy={busy} submitLabel="Save round" initial={{ roundType: rounds.length ? 'DAILY' : 'INITIAL', doctorId: me }} onSubmit={send}
        fields={[
          { name: 'roundType', label: 'Kind of round', type: 'select', required: true, options: Object.entries(ROUNDS).map(([value, label]) => ({ value, label })) }, { name: 'doctorId', label: 'Doctor', type: 'select', numeric: true, required: true, options: doctors.map(d => ({ value: d.id, label: doctorName(d) })) },
          ...ROUND.map(([name, label]) => ({ name, label, type: 'textarea', rows: name === 'plan' || name === 'clinicalFindings' ? 3 : 2, required: name === 'plan' })),
        ]} />
    )}>
      {rounds.map((r, i) => (
        <Fold key={r.id} first={i === 0} title={r.doctor ? doctorName(r.doctor) : 'Doctor not named'} sub={big(fmtWhen(r.roundAt))} badges={<Badge>{nameIn(ROUNDS, r.roundType, 'Round')}</Badge>}>
          <Facts columns={1} items={[...ROUND.map(([name, label]) => [label, r[name]]), ['Plan for transfer', r.transferPlan]]} />
        </Fold>
      ))}
    </Records>
  );
}

const SOAP = [['subjective', 'Subjective: what the patient says'], ['objective', 'Objective: what was found'], ['assessment', 'Assessment'], ['plan', 'Plan']];

export function ProgressNotes({ id, notes, may, onSaved, record }) {
  const { user } = useAuth();
  const { busy, save } = useSave();
  const [kind, setKind] = useState('');
  const send = async body => {
    const done = await save('post', `/ipd/${id}/notes`, body, 'Note saved');
    if (done) onSaved(done);
    return done;
  };
  const kinds = [...new Set(notes.map(n => n.noteType).filter(Boolean))], shown = notes.filter(n => !kind || n.noteType === kind);
  return (
    <Records always beside title="New note" may={may} count={notes.length} empty="No note yet." form={() => (
      <Drafted names={SOAP} question={() => noteQuestion(record)} button="Draft with AI" title="Draft of the note" draftKey="note" columns={2} busy={busy} submitLabel="Save note" initial={{ noteType: user?.role === 'NURSE' ? 'NURSE' : 'DOCTOR', enteredBy: nameOf(user) }} onSubmit={send}
        fields={[
          { name: 'noteType', label: 'Kind of note', type: 'select', required: true, options: Object.entries(NOTES).map(([value, label]) => ({ value, label })) }, { name: 'enteredBy', label: 'Written by', required: true },
          ...SOAP.map(([name, label]) => ({ name, label, type: 'textarea', required: v => !SOAP.some(([key]) => v[key]) && name === 'subjective' })),
        ]} />
    )}>
      {kinds.length > 1 && <Choice label="Kind of note" value={kind} onChange={setKind} options={[['', 'All'], ...kinds.map(k => [k, nameIn(NOTES, k)])]} />}
      {!shown.length && <Card><Empty>No note of this kind.</Empty></Card>}
      {shown.map((n, i) => (
        <Fold key={n.id} first={i === 0} title={n.enteredBy || 'Not signed'} sub={big(fmtWhen(n.noteAt))} badges={<Badge>{nameIn(NOTES, n.noteType, 'Note')}</Badge>}>
          <Facts columns={1} items={SOAP.map(([name, label]) => [label.split(':')[0], n[name]])} />
        </Fold>
      ))}
    </Records>
  );
}

export { Drafted };
