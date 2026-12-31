import { useState } from 'react';
import { BedDouble, ClipboardPlus, Sparkles, UserRoundSearch } from 'lucide-react';
import { C } from '../../components/module/theme';
import { Badge, Button, Card, Empty, Facts } from '../../components/module/ui';
import { Fields, FormDialog } from '../../components/module/Form';
import Columns from '../../components/module/Columns';
import { AiCard, AiLevel } from '../../components/module/Ai';
import { DIAGNOSES, fillFromCode } from '../../components/module/codes';
import { useSave } from '../../components/module/hooks';
import { isoDate, personName } from '../../components/module/format';
import { READY } from './consultData';
import { Earlier, FromNurse, VitalCard } from './ConsultSummary';

const area = (name, label, rows, placeholder, more) => ({ name, label, type: 'textarea', rows, placeholder, ...more });

/** Subjective: what the patient says. */
export function History({ id, notes, setNote, mayEdit, signs, earlier }) {
  return (
    <Columns left={[
      <Card key="notes" title="Complaint and history">
        <Fields columns={2} values={notes} onChange={setNote} disabled={!mayEdit} fields={[
          area('subjective', 'Chief complaint and present illness', 5, 'What the patient complains of, since when, how it developed'), area('pastMedicalHistory', 'Past illnesses', 4, 'e.g. high blood pressure, diabetes', { span: 1 }), area('familyHistory', 'Family history', 4, 'Illnesses in the family that matter here', { span: 1 }),
          area('surgicalHistory', 'Operations and hospital stays', 3, 'What was done, and when'),
        ]} />
      </Card>,
    ]} right={[signs && <FromNurse key="nurse" signs={signs} id={id} />, <Earlier key="earlier" visits={earlier} />]} />
  );
}

/** Buttons that add a ready text to a field. */
function Ready({ name, notes, setNote }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, margin: '10px 0 18px' }}>
      <span style={{ color: C.mut, fontSize: 14, marginRight: 4 }}>Normal findings</span>
      {READY[name].map(([label, text]) => <Button key={label} small title={text} onClick={() => setNote(name, notes[name] ? `${notes[name]}\n${text}` : text)}>{label === 'Normal' ? 'General' : label}</Button>)}
    </div>
  );
}

/** Objective: what the doctor finds. */
export function Examination({ id, notes, setNote, mayEdit, signs }) {
  return (
    <Columns left={[
      <Card key="notes" title="Examination" sub={mayEdit ? 'The buttons fill in a normal finding' : 'What the doctor found'}>
        <Fields columns={1} values={notes} onChange={setNote} disabled={!mayEdit} fields={[area('objective', 'General examination', 5, 'General appearance, consciousness, pallor, icterus, cyanosis, clubbing, oedema, lymph nodes')]} />
        {mayEdit ? <Ready name="objective" notes={notes} setNote={setNote} /> : <div style={{ height: 14 }} />}
        <Fields columns={1} values={notes} onChange={setNote} disabled={!mayEdit} fields={[area('assessment', 'Examination of the systems', 9, 'Heart, lungs, abdomen, nerves, joints')]} />
        {mayEdit && <Ready name="assessment" notes={notes} setNote={setNote} />}
      </Card>,
    ]} right={[<VitalCard key="signs" signs={signs} id={id} />]} />
  );
}

const codeFills = fillFromCode('icd10Code', 'diagnosisDescription');
/** Assessment: what the doctor thinks it is. */
export function Assessment({ id, notes, setNotes, mayEdit, signs, ai, suggest, apply }) {
  return (
    <div className="gaps">
      <Columns left={[
        <Card key="notes" title="Diagnosis" action={mayEdit && <Button small icon={Sparkles} busy={ai.busy} onClick={suggest}>AI suggestion</Button>}>
          <Fields columns={3} values={notes} disabled={!mayEdit} onChange={(name, value) => setNotes({ [name]: value, ...codeFills({ ...notes, [name]: value }, name) })} fields={[
            { name: 'icd10Code', label: 'ICD-10 code', placeholder: 'e.g. J06.9', maxLength: 20, suggestions: DIAGNOSES }, { name: 'diagnosisDescription', label: 'Diagnosis', placeholder: 'e.g. Acute upper respiratory infection', span: 2, maxLength: 255, suggestions: DIAGNOSES.map(d => d.label) },
            area('plan', 'Clinical impression', 6, 'Why this diagnosis, and what else it could be'),
          ]} />
        </Card>,
      ]} right={[
          <Card key="findings" title="Your findings">{notes.objective || notes.assessment ? <Facts columns={1} items={[['General', notes.objective], ['Systems', notes.assessment]]} /> : <Empty>Nothing written under Objective yet.</Empty>}</Card>,
          <VitalCard key="signs" signs={signs} id={id} only />,
      ]} />
      <Suggestion ai={ai} suggest={suggest} apply={mayEdit && apply} />
    </div>
  );
}

function Suggestion({ ai, suggest, apply }) {
  return (
    <AiCard ai={ai} title="AI suggestion" busyText="Reading the notes and thinking about a diagnosis…" onRetry={suggest} onClose={ai.clear} parts={d => [
      ['Most likely', <><strong>{d.primaryDiagnosis}</strong>{d.icd10Code && <> <Badge>{d.icd10Code}</Badge></>}</>], ['Urgency', d.urgency && <AiLevel>{d.urgency}</AiLevel>], ['Also possible', d.differentials], ['Findings', d.examinationFindings],
      ['Recommended tests', d.recommendedTests], ['Treatment', d.treatmentPlan], ['Medicines', d.prescription], ['Advice', d.advice], ['Watch for', d.redFlags],
    ]}>
      {apply && <div style={{ marginTop: 18 }}><Button tone="primary" onClick={apply}>Take over into the notes</Button></div>}
    </AiCard>
  );
}

/** Plan: what happens next, also outside this room. */
export function Plan({ id, visit, p, notes, setNote, mayEdit, admitted, old, go, hasPermission, navigate }) {
  const [asking, setAsking] = useState(false);
  const { busy, save } = useSave();
  const next = (icon, label, onClick) => <Button icon={icon} onClick={onClick} style={{ justifyContent: 'flex-start' }}>{label}</Button>;
  return (
    <div className="two" style={{ alignItems: 'start' }}>
      <Card title="Plan">
        <Fields columns={3} values={notes} onChange={setNote} disabled={!mayEdit} fields={[
          area('treatmentPlan', 'Treatment and procedures', 5, 'What is done, ordered and referred'), area('advice', 'Advice to the patient', 4, 'Rest, food, what to watch for', { maxLength: 255, hint: v => v.advice.length > 200 && `${255 - v.advice.length} characters left` }),
          { name: 'followUpDate', label: 'Follow-up on', type: 'date', min: isoDate() },
        ]} />
      </Card>
      <Card title="Next steps">
        <div style={{ display: 'grid', gap: 8 }}>
          {mayEdit && next(ClipboardPlus, 'Order tests and scans', () => go('orders'))}
          {hasPermission('EMR_VIEW') && next(UserRoundSearch, 'Ask a specialist', () => navigate(`/emr?id=${p.id}&section=referrals`))}
          {admitted ? <div style={{ color: C.grn }}>Admitted to the ward{old.ipdEncounterNumber && `, ${old.ipdEncounterNumber}`}</div> : mayEdit && next(BedDouble, 'Admit patient', () => setAsking(true))}
        </div>
      </Card>
      {asking && (
        <FormDialog title="Request admission" sub={`${personName(p)} · ${p.mrn}`} width={520} onClose={() => setAsking(false)} busy={busy} columns={1} submitTone="primary" submitLabel="Send request" initial={{ admissionType: 'Transfer from OPD', admissionReason: notes.diagnosisDescription }}
          note={<p style={{ margin: '0 0 16px', color: C.mut }}>The admission desk checks the payment and gives the patient a bed.</p>}
          fields={[{ name: 'admissionReason', label: 'Reason or first diagnosis', type: 'textarea', required: true, placeholder: 'e.g. acute appendicitis, for surgical review' }, { name: 'admissionType', label: 'Type of admission', type: 'select', required: true, options: ['Transfer from OPD', 'Elective', 'Emergency', 'Urgent', 'Observation', 'Daycare'] }]}
          onSubmit={body => save('post', '/admissions/request', { ...body, patientId: p.id, doctorId: visit.doctor?.id, departmentId: visit.department?.id ?? null, appointmentId: id }, 'The admission desk has your request')} />
      )}
    </div>
  );
}
