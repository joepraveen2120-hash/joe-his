// What only nurses write down: identity check, care plan, pain, fluids, procedures, observations, critical findings and the handover of a shift.
import { useMemo, useState } from 'react';
import { ArrowRight, CheckCheck, ListPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Badge, Button, Card, Choice, Empty, Facts, Fold, Kpis, MiniTable, Two } from '../../components/module/ui';
import Form from '../../components/module/Form';
import { DayLines, Legend, TimeLines } from '../../components/module/charts';
import { SERIES } from '../../components/module/scale';
import { nameOf } from '../../components/module/care';
import { useSave } from '../../components/module/hooks';
import { fmtDate, fmtDay, fmtShort, fmtWhen, isoDate, isoMinute, options, personName, signed, toDate, unique, words } from '../../components/module/format';
import { painWord } from '../../components/module/vitals';
import { Records, soon } from '../ipd/WardCare';
import { fluids, litres } from '../ipd/stayData';

const when = name => ({ name, label: 'Time', type: 'datetime', max: soon, hint: 'Empty means now' });
const upper = text => text.replace(/^./, c => c.toUpperCase());
const CONDITION = ['Stable', 'Improving', 'Unchanged', 'Worse', 'Serious', 'Critical'];
const conditionTone = text => (/critical|serious|worse|deteriorat/i.test(text ?? '') ? 'red' : /stable|improv|good/i.test(text ?? '') ? 'green' : 'gray');
const SHIFTS = ['MORNING', 'AFTERNOON', 'EVENING', 'NIGHT'];
const shiftNow = () => { const h = new Date().getHours(); return h >= 6 && h < 13 ? 'MORNING' : h >= 13 && h < 17 ? 'AFTERNOON' : h >= 17 && h < 21 ? 'EVENING' : 'NIGHT'; };

/** Sends one entry of this kind. */
function useAdd(id, kind, message, onSaved, close) {
  const { user } = useAuth();
  const { busy, save } = useSave();
  return { me: nameOf(user), busy, onSubmit: async body => { const done = await save('post', `/nursing/${id}/${kind}`, body, message); if (done) { onSaved(); close?.(); } return done; } };
}

// ─── Identity check ──────────────────────────────────────────────────────────

const CHECKS = [
  ['patientNameVerified', 'Name', p => personName(p)], ['mrnVerified', 'MRN', p => p.mrn], ['bedVerified', 'Bed', (p, stay) => stay.bed?.bedNumber ?? 'no bed yet'],
  ['wristbandChecked', 'Wristband', () => 'is on and can be read'], ['allergyAlertChecked', 'Allergy mark', (p, stay, allergies) => (allergies ? allergies.join(', ') || 'none on record' : 'see the record')],
];

export function Identity({ id, patient, stay, allergies, list, may, onSaved }) {
  return (
    <Records title="Check who the patient is" heading="Identity Verification" sub="Compare with the wristband and ask the patient for the name." button="New check" may={may} count={list.length} empty="The identity was not checked yet."
      form={close => <IdentityForm {...{ id, patient, stay, allergies, onSaved, close }} />}>
      <Card title="Checks">
        <MiniTable rows={list} columns={[
          { label: 'Time', nowrap: true, render: v => fmtShort(v.verifiedDateTime) }, { label: 'Checked by', render: v => v.verifiedBy || '—' },
          { label: 'Result', render: v => { const open = CHECKS.filter(([key]) => !v[key]); return <Badge tone={open.length ? 'orange' : 'green'}>{open.length ? `Not confirmed: ${open.map(([, label]) => label.toLowerCase().replace('mrn', 'MRN')).join(', ')}` : 'All right'}</Badge>; } },
          { label: 'Remarks', render: v => v.remarks || '—' },
        ]} />
      </Card>
    </Records>
  );
}

function IdentityForm({ id, patient, stay, allergies, onSaved, close }) {
  const { me, busy, onSubmit } = useAdd(id, 'verification', 'Identity check saved', onSaved, close), all = v => CHECKS.every(([key]) => v[key]);
  return (
    <Form draftKey="identity" columns={3} busy={busy} submitLabel="Save check" onCancel={close} initial={{ verifiedBy: me }} onSubmit={onSubmit}
      note={(values, fill) => <div style={{ marginBottom: 14 }}><Button small icon={CheckCheck} disabled={all(values)} onClick={() => fill(Object.fromEntries(CHECKS.map(([key]) => [key, true])))}>Everything is right</Button></div>}
      fields={[
        ...CHECKS.map(([name, label, text]) => ({ name, label: `${label}: ${text(patient, stay, allergies)}`, type: 'checkbox' })), { type: 'heading', label: 'Checked by' },
        { name: 'verifiedBy', label: 'Name', required: true }, when('verifiedDateTime'), { name: 'remarks', label: 'Remarks', required: v => !all(v), hint: v => (all(v) ? null : 'Say what was missing or wrong') },
      ]} />
  );
}

// ─── Care plan ───────────────────────────────────────────────────────────────

const PLAN = [['nursingDiagnosis', 'Nursing diagnosis'], ['goals', 'Goals'], ['interventions', 'What to do'], ['precautions', 'Precautions'], ['specialInstructions', 'Special instructions']];
const PLAN_TONE = { ACTIVE: 'green', RESOLVED: 'gray', DISCONTINUED: 'gray' };

export function CarePlans({ id, list, may, onSaved }) {
  return (
    <Records title="New care plan" heading="Nursing Care Plan" button="New care plan" may={may} count={list.length} empty="No care plan yet." form={close => <PlanForm {...{ id, onSaved, close }} />}>
      {list.map(plan => (
        <Card key={plan.id} title={plan.nursingDiagnosis || 'Care plan'} sub={[plan.createdBy && `By ${plan.createdBy}`, fmtWhen(plan.createdDateTime)].filter(Boolean).join(', ')} action={<Badge tone={PLAN_TONE[plan.status]}>{words(plan.status)}</Badge>}>
          <Facts items={[...PLAN.slice(1).map(([name, label]) => [label, plan[name]]), ['How often to check', plan.monitoringFrequency]]} />
        </Card>
      ))}
    </Records>
  );
}

function PlanForm({ id, onSaved, close }) {
  const { me, busy, onSubmit } = useAdd(id, 'care-plan', 'Care plan saved', onSaved, close);
  return (
    <Form draftKey="care-plan" columns={3} busy={busy} submitLabel="Save care plan" onCancel={close} initial={{ createdBy: me, status: 'ACTIVE' }} onSubmit={onSubmit}
      fields={[
        { name: 'nursingDiagnosis', label: 'Nursing diagnosis', required: true, span: 'all' }, ...PLAN.slice(1, 3).map(([name, label]) => ({ name, label, type: 'textarea', span: 'all', rows: 2 })), ...PLAN.slice(3).map(([name, label], i) => ({ name, label, type: 'textarea', rows: 2, span: i ? 2 : 1 })),
        { name: 'monitoringFrequency', label: 'How often to check', suggestions: ['Every hour', 'Every 2 hours', 'Every 4 hours', 'Every 6 hours', 'Once a shift', 'Once a day'] }, { name: 'createdBy', label: 'Written by', required: true }, { name: 'status', label: 'Status', type: 'select', required: true, options: options(Object.keys(PLAN_TONE)) },
      ]} />
  );
}

// ─── Pain ────────────────────────────────────────────────────────────────────

const severity = score => (score === '' || score === null || score === undefined ? '' : score >= 10 ? 'CRITICAL' : score >= 7 ? 'SEVERE' : score >= 4 ? 'MODERATE' : score >= 1 ? 'MILD' : 'NONE');
const painTone = score => (score >= 7 ? 'red' : score >= 4 ? 'orange' : 'green');

/** vitals: pain is also asked for with the vital signs, so the chart shows both. */
export function Pain({ id, list, vitals, may, onSaved }) {
  const course = [...list.map(p => ({ x: toDate(p.assessmentDateTime).getTime(), y: p.painScore })), ...vitals.map(v => ({ x: toDate(v.recordedAt).getTime(), y: v.painScore }))].filter(p => p.y !== null && p.y !== undefined);
  return (
    <Records always beside title="Ask for the pain" may={may} count={list.length + course.length} empty="Nobody has asked for the pain yet." form={() => <PainForm {...{ id, onSaved }} />}>
      {course.length > 1 && <Card title="Course" sub="Whole stay, with the vital signs"><TimeLines label="Pain" height={190} ending tone="warn" limits={[{ name: 'Bearable up to', value: 3, side: 'high' }]} series={[{ name: 'Pain', points: course }]} /></Card>}
      {list.map((p, i) => (
        <Fold key={p.id} first={i === 0} title={`${p.painScore ?? '—'} of 10${p.painLocation ? `, ${p.painLocation}` : ''}`} sub={`${upper(fmtWhen(p.assessmentDateTime))}${p.recordedBy ? `, ${p.recordedBy}` : ''}`} badges={<Badge tone={painTone(p.painScore)}>{p.severity ? words(p.severity) : painWord(p.painScore)}</Badge>}>
          <Facts items={[['Kind', p.painType], ['Trigger', p.painTrigger], ['Done against it', p.reliefMeasuresGiven, true], ['Effect', p.responseToTreatment, true]]} />
        </Fold>
      ))}
    </Records>
  );
}

function PainForm({ id, onSaved }) {
  const { me, busy, onSubmit } = useAdd(id, 'pain', 'Pain assessment saved', onSaved);
  return (
    <Form draftKey="pain" columns={2} busy={busy} submitLabel="Save pain" initial={{ recordedBy: me }} onSubmit={onSubmit} change={(v, name) => (name === 'painScore' ? { severity: severity(v.painScore) } : null)}
      fields={[
        { name: 'painScore', label: 'Pain, 0 to 10', type: 'number', min: 0, max: 10, step: 1, required: true, placeholder: '0 = none, 10 = worst' }, { name: 'severity', label: 'How strong', type: 'select', options: [{ value: 'NONE', label: 'No pain' }, ...options(['MILD', 'MODERATE', 'SEVERE']), { value: 'CRITICAL', label: 'Unbearable' }], hint: 'Follows the number' },
        { name: 'painLocation', label: 'Where', placeholder: 'Abdomen, chest, left knee…' }, { name: 'painType', label: 'Kind of pain', suggestions: ['Sharp', 'Dull', 'Burning', 'Throbbing', 'Stabbing', 'Cramping', 'Radiating', 'Aching'] },
        { name: 'painTrigger', label: 'What brings it on', placeholder: 'Movement, breathing, eating…', span: 'all' }, { name: 'reliefMeasuresGiven', label: 'What was done against it', type: 'textarea', span: 'all', rows: 2 }, { name: 'responseToTreatment', label: 'Effect', type: 'textarea', span: 'all', rows: 2 },
        { name: 'recordedBy', label: 'Recorded by' }, when('assessmentDateTime'),
      ]} />
  );
}

// ─── Fluids ──────────────────────────────────────────────────────────────────

const KINDS = { INTAKE: ['Oral Fluids', 'IV Fluids', 'Tube Feeding', 'Blood Transfusion', 'Other'], OUTPUT: ['Urine', 'Stool', 'Vomiting', 'Drain Output', 'Catheter Output', 'NG Output', 'Other'] };
const amount = v => `${v.toLocaleString('en-IN')} mL`;

export function Fluids({ id, list, now, may, onSaved }) {
  const [show, setShow] = useState('');
  const day = fluids(list, now - 24 * 3600000), stay = fluids(list), rows = list.filter(f => !show || f.ioType === show);
  const days = useMemo(() => {
    const byDay = new Map();
    [...list].reverse().forEach(f => { const key = isoDate(toDate(f.recordedDateTime)); if (!byDay.has(key)) byDay.set(key, []); byDay.get(key).push(f); });
    return [...byDay].slice(-14).map(([key, some]) => { const sum = fluids(some); return { label: fmtDay(key), title: fmtDate(key), values: [sum.intake, sum.output] }; });
  }, [list]);
  return (
    <div className="gaps">
      {list.length > 0 && <div style={{ marginBottom: -18 }}><Kpis items={[{ label: 'In, last 24 hours', value: day.ins ? amount(day.intake) : '—' }, { label: 'Out, last 24 hours', value: day.outs ? amount(day.output) : '—' }, { label: 'Balance, last 24 hours', value: day.ins || day.outs ? `${signed(day.balance)} mL` : '—', tone: Math.abs(day.balance) > 2000 ? 'orange' : undefined }, { label: 'Balance of the whole stay', value: `${signed(stay.balance)} mL` }]} /></div>}
      <Records always beside="even" title="Record fluids" may={may} count={days.length} empty="No fluids recorded yet." form={() => <FluidForm {...{ id, onSaved }} />}>
        <Card className="grows" title="In and out by day" sub="Millilitres" action={<Legend items={[{ name: 'In', color: SERIES[0] }, { name: 'Out', color: SERIES[1] }]} />}>
          {days.length > 1 ? <div className="grown"><DayLines label="Fluids by day" days={days} names={['In', 'Out']} running={days.at(-1).title === fmtDate(isoDate())} every={Math.ceil(days.length / 5)} /></div> : <Empty>The curve begins with the second day.</Empty>}
        </Card>
      </Records>
      {list.length > 0 && (
        <Card title="All entries" action={<Choice label="In or out" value={show} onChange={setShow} options={[['', `All ${list.length}`], ['INTAKE', `In ${list.filter(f => f.ioType === 'INTAKE').length}`], ['OUTPUT', `Out ${list.filter(f => f.ioType === 'OUTPUT').length}`]]} />}>
          <div style={{ maxHeight: 440, overflow: 'auto' }}>
            <MiniTable rows={rows} empty="No entry here." columns={[
              { label: 'Time', nowrap: true, render: f => fmtShort(f.recordedDateTime) }, { label: 'In or out', render: f => (f.ioType === 'INTAKE' ? 'In' : 'Out') }, { label: 'Kind', render: f => <Two top={f.category} bottom={f.routeOrSource} /> },
              { label: 'Amount', align: 'right', render: f => <Two mono top={<strong>{f.volume === null ? '—' : `${f.volume.toLocaleString('en-IN')} ${f.unit || 'mL'}`}</strong>} bottom={f.unit && f.unit !== 'mL' && f.volume !== null && `= ${amount(Math.round(litres(f)))}`} /> },
              { label: 'By', render: f => <Two top={f.recordedBy} bottom={f.remarks} /> },
            ]} />
          </div>
        </Card>
      )}
    </div>
  );
}

function FluidForm({ id, onSaved }) {
  const { me, busy, onSubmit } = useAdd(id, 'fluid-io', body => `${body.ioType === 'INTAKE' ? 'Intake' : 'Output'} saved: ${body.volume} ${body.unit}`, onSaved);
  return (
    <Form draftKey="fluids" keep={['ioType', 'recordedBy', 'unit']} columns={2} busy={busy} submitLabel="Save fluids" initial={{ ioType: 'INTAKE', unit: 'mL', recordedBy: me }} onSubmit={onSubmit} change={(v, name) => (name === 'ioType' ? { category: '' } : null)}
      fields={[
        { name: 'ioType', label: 'In or out', type: 'choice', span: 1, required: true, options: [{ value: 'INTAKE', label: 'In' }, { value: 'OUTPUT', label: 'Out' }] }, { name: 'category', label: 'Kind', type: 'select', required: true, options: v => KINDS[v.ioType] ?? [] },
        { name: 'volume', label: 'Amount', type: 'number', min: 0, max: v => (v.unit === 'L' ? 10 : v.unit === 'oz' ? 340 : 10000), step: 'any', required: true, check: v => (Number(v) > 0 ? null : 'Must be more than 0') }, { name: 'unit', label: 'Unit', type: 'select', required: true, options: ['mL', 'L', 'oz'], hint: v => (v.unit !== 'mL' && v.volume > 0 ? `This is ${amount(Math.round(litres({ volume: Number(v.volume), unit: v.unit })))}` : null) },
        { name: 'routeOrSource', label: 'Route or source', suggestions: ['Mouth', 'Peripheral IV', 'Central line', 'NG tube', 'Urine catheter', 'Drain'] }, when('recordedDateTime'), { name: 'recordedBy', label: 'Recorded by' }, { name: 'remarks', label: 'Remarks' },
      ]} />
  );
}

// ─── Procedures ──────────────────────────────────────────────────────────────

const PROCEDURES = ['Dressing Change', 'IV Cannula Care', 'Catheter Care', 'NG Tube Care', 'Suctioning', 'Nebulization', 'Wound Care', 'Blood Sugar Monitoring', 'Specimen Collection', 'Oral Care', 'Turning / Repositioning', 'Pressure Sore Care', 'Drain Care', 'Other'];
const DONE = { COMPLETED: ['Done', 'green'], IN_PROGRESS: ['Not finished', 'orange'], CANCELLED: ['Cancelled', 'gray'] };

export function Procedures({ id, list, may, onSaved }) {
  return (
    <Records title="Record a procedure" heading="Nursing Procedures" button="Record procedure" may={may} count={list.length} empty="No procedure recorded yet." form={close => <ProcedureForm {...{ id, onSaved, close }} />}>
      <Card>
        <MiniTable rows={list} columns={[
          { label: 'Time', nowrap: true, render: p => fmtShort(p.procedureDateTime) }, { label: 'Procedure', render: p => <Two top={<strong>{p.procedureName}</strong>} bottom={p.performedBy} /> }, { label: 'State', render: p => <Badge tone={DONE[p.procedureStatus]?.[1]}>{DONE[p.procedureStatus]?.[0] ?? words(p.procedureStatus)}</Badge> },
          { label: 'What was seen', render: p => <Two top={p.observations} bottom={p.remarks} /> }, { label: 'Complications', render: p => <span style={{ color: p.complications && !/^(no|none|nil)\b/i.test(p.complications) ? C.red : undefined }}>{p.complications || '—'}</span> },
        ]} />
      </Card>
    </Records>
  );
}

function ProcedureForm({ id, onSaved, close }) {
  const { me, busy, onSubmit } = useAdd(id, 'procedures', 'Procedure saved', onSaved, close);
  return (
    <Form draftKey="procedure" columns={3} busy={busy} submitLabel="Save procedure" onCancel={close} initial={{ procedureStatus: 'COMPLETED', performedBy: me }} onSubmit={({ other, ...body }) => onSubmit({ ...body, procedureName: body.procedureName === 'Other' ? other : body.procedureName })}
      fields={[
        { name: 'procedureName', label: 'Procedure', type: 'select', required: true, options: PROCEDURES }, { name: 'other', label: 'Which one', required: true, show: v => v.procedureName === 'Other' }, { name: 'procedureStatus', label: 'State', type: 'select', required: true, options: Object.entries(DONE).map(([value, [label]]) => ({ value, label })) },
        { name: 'performedBy', label: 'Done by', required: true }, when('procedureDateTime'), { type: 'heading', label: 'Findings' },
        { name: 'observations', label: 'What was seen', type: 'textarea', span: 1, rows: 2 }, { name: 'complications', label: 'Complications', type: 'textarea', span: 1, rows: 2 }, { name: 'remarks', label: 'Remarks', type: 'textarea', span: 1, rows: 2 },
      ]} />
  );
}

// ─── Observations ────────────────────────────────────────────────────────────

export function Observations({ id, list, may, onSaved }) {
  return (
    <Records always beside title="New observation" may={may} count={list.length} empty="No observation yet." form={() => <ObservationForm {...{ id, onSaved }} />}>
      {list.map((n, i) => (
        <Fold key={n.id} first={i === 0} title={upper(fmtWhen(n.noteDateTime))} sub={[n.shift && `${words(n.shift)} shift`, n.enteredBy].filter(Boolean).join(', ')} badges={n.patientCondition && <Badge tone={conditionTone(n.patientCondition)}>{words(n.patientCondition)}</Badge>}>
          <Facts columns={1} items={[['Observation', n.observation], ['What was done', n.interventionDone], ['Doctor told', n.doctorInformed && [n.doctorName || 'Yes', n.doctorInformedTime && fmtWhen(n.doctorInformedTime)].filter(Boolean).join(', ')], ['What comes next', n.planFollowUp]]} />
        </Fold>
      ))}
    </Records>
  );
}

function ObservationForm({ id, onSaved }) {
  const { me, busy, onSubmit } = useAdd(id, 'obs-notes', 'Observation saved', onSaved);
  return (
    <Form draftKey="observation" columns={2} busy={busy} submitLabel="Save observation" initial={{ shift: shiftNow(), enteredBy: me }} onSubmit={onSubmit}
      fields={[
        { name: 'shift', label: 'Shift', type: 'select', required: true, options: options(SHIFTS) }, { name: 'enteredBy', label: 'Written by', required: true }, { name: 'patientCondition', label: 'Condition', suggestions: CONDITION, span: 'all' },
        { name: 'observation', label: 'Observation', type: 'textarea', required: true, span: 'all', rows: 3 }, { name: 'interventionDone', label: 'What was done', type: 'textarea', span: 'all', rows: 2 }, { name: 'planFollowUp', label: 'What comes next', type: 'textarea', span: 'all', rows: 2 },
        { name: 'doctorInformed', label: 'The doctor was told', type: 'checkbox', span: 'all' }, { name: 'doctorName', label: 'Doctor', required: true, show: v => v.doctorInformed }, { name: 'doctorInformedTime', label: 'Told at', type: 'datetime', max: soon, show: v => v.doctorInformed },
      ]} />
  );
}

// ─── Critical findings ───────────────────────────────────────────────────────

const TRIGGERS = ['Low BP', 'Low SpO2', 'Altered Sensorium', 'Critical Pain', 'Low Urine Output', 'Fever Spike', 'Allergic Reaction', 'Medication Reaction', 'Abnormal Lab Critical Alert', 'Cardiac Event', 'Respiratory Distress', 'Other'];

/** start: the form is open at once. doctor: the one who treats the patient, offered as the one to call. */
export function Escalations({ id, list, doctor, start, onClose, may, onSaved }) {
  return (
    <Records title="Report a critical finding" heading="Escalation / Critical" sub="It stays on the first page of this patient for two days, also for the doctors." button="Report a critical finding" start={start} onClose={onClose} may={may} count={list.length} empty="No critical finding was reported." form={close => <EscalationForm {...{ id, doctor, onSaved, close }} />}>
      {list.map(e => (
        <Card key={e.id} title={e.criticalFinding || e.triggerType || 'Critical finding'} sub={`Reported ${fmtWhen(e.escalationDateTime)}`} action={e.triggerType && <Badge tone="red">{e.triggerType}</Badge>}>
          <Facts items={[['Doctor told', [e.doctorNotified, e.notificationTime && fmtWhen(e.notificationTime)].filter(Boolean).join(', ')], ['Confirmed by', e.acknowledgedBy], ['What was done', e.actionTaken, true], ['Remarks', e.remarks, true]]} />
        </Card>
      ))}
    </Records>
  );
}

function EscalationForm({ id, doctor, onSaved, close }) {
  const { busy, onSubmit } = useAdd(id, 'escalations', 'The critical finding is reported', onSaved, close);
  return (
    <Form draftKey="escalation" columns={3} busy={busy} submitLabel="Report finding" submitTone="danger" onCancel={close} initial={{ doctorNotified: doctor, notificationTime: isoMinute() }} onSubmit={onSubmit}
      fields={[
        { name: 'triggerType', label: 'What is it', type: 'select', required: true, options: TRIGGERS }, { name: 'doctorNotified', label: 'Doctor told', required: true }, { name: 'notificationTime', label: 'Told at', type: 'datetime', max: soon },
        { name: 'criticalFinding', label: 'Finding', type: 'textarea', required: true, span: 'all', rows: 2, placeholder: 'What you saw or measured' }, { name: 'actionTaken', label: 'What was done', type: 'textarea', span: 2, rows: 2 }, { name: 'remarks', label: 'Remarks', type: 'textarea', span: 1, rows: 2 },
        { name: 'acknowledgedBy', label: 'Confirmed by', hint: 'Who took the message' },
      ]} />
  );
}

// ─── Handover ────────────────────────────────────────────────────────────────

const HANDOVER = [['pendingTasks', 'Still to do'], ['pendingMedications', 'Medicines still to give'], ['pendingInvestigations', 'Tests still open'], ['specialInstructions', 'Special instructions'], ['handoverNotes', 'Notes']];
export const handoverFacts = h => HANDOVER.map(([name, label]) => [label, h[name] && <span style={{ whiteSpace: 'pre-line' }}>{h[name]}</span>, name === 'handoverNotes']);

/** open: what the record says is still to be done: { pendingTasks, pendingMedications, pendingInvestigations }. */
export function Handovers({ id, list, open, may, onSaved }) {
  return (
    <Records title="Hand over the patient" heading="Shift Handover" button="New handover" may={may} count={list.length} empty="No handover yet." form={close => <HandoverForm {...{ id, list, open, onSaved, close }} />}>
      {list.map(h => (
        <Card key={h.id} title={<span style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>{h.outgoingNurse || 'Not named'}<ArrowRight size={17} aria-label="to" style={{ color: C.mut }} />{h.incomingNurse || 'Not named'}</span>}
          sub={[`${words(h.shiftTime)} shift, ${fmtDate(h.shiftDate)}`, h.handoverDateTime && `written ${fmtWhen(h.handoverDateTime)}`].filter(Boolean).join(', ')} action={h.patientCondition && <Badge tone={conditionTone(h.patientCondition)}>{words(h.patientCondition)}</Badge>}>
          <Facts items={handoverFacts(h)} />
        </Card>
      ))}
    </Records>
  );
}

function HandoverForm({ id, list, open, onSaved, close }) {
  const { me, busy, onSubmit } = useAdd(id, 'handover', 'Handover saved', onSaved, close), known = unique(list.flatMap(h => [h.incomingNurse, h.outgoingNurse])), found = Object.entries(open).filter(([, text]) => text);
  return (
    <Form draftKey="handover" columns={3} busy={busy} submitLabel="Save handover" onCancel={close} initial={{ outgoingNurse: me, shiftDate: isoDate(), shiftTime: shiftNow() }} onSubmit={onSubmit}
      note={(values, fill) => found.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 12px', marginBottom: 14 }}><Button small icon={ListPlus} onClick={() => fill(Object.fromEntries(found))}>Fill in what is open</Button><span className="second" style={{ marginTop: 0 }}>{HANDOVER.filter(([name]) => open[name]).map(([, label]) => label).join(', ').toLowerCase().replace(/^./, c => c.toUpperCase())}</span></div>}
      fields={[
        { name: 'outgoingNurse', label: 'From', required: true, suggestions: known }, { name: 'incomingNurse', label: 'To', required: true, suggestions: known, check: (v, all) => (v.trim() === all.outgoingNurse?.trim() ? 'The same name as the one who hands over' : null) }, { name: 'patientCondition', label: 'Condition', suggestions: CONDITION },
        { name: 'shiftDate', label: 'Date of the shift', type: 'date', required: true }, { name: 'shiftTime', label: 'Shift', type: 'select', required: true, options: options(SHIFTS) }, { type: 'heading', label: 'What the next nurse must know' },
        ...HANDOVER.map(([name, label], i) => ({ name, label, type: 'textarea', rows: i < 3 ? 3 : 2, span: i === 4 ? 2 : 1 })),
      ]} />
  );
}
