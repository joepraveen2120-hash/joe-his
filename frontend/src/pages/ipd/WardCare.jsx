// What nurses write down in the wards. The ward chart and the nursing chart show the same sections.
import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Badge, Button, Card, Choice, Empty, Facts, Fold, MiniTable, Note, Two } from '../../components/module/ui';
import Form, { FormDialog } from '../../components/module/Form';
import { DoseDialog, DoseLine, GIVEN, SignCharts, allergyField, isLate, nameOf } from '../../components/module/care';
import { clash } from '../../components/module/rx';
import { useLoad, useNotify, useNow, useSave } from '../../components/module/hooks';
import { degrees, fmtShort, fmtTime, fmtWhen, isoMinute, options, toDate, words } from '../../components/module/format';
import { bmiOf, bmiWord, celsius, painWord, wardSigns } from '../../components/module/vitals';
import { DIETS, ROUTES, careFlags, dietWord, fallRisk } from './stayData';

const time = v => toDate(v).getTime();
export const soon = () => isoMinute(new Date(Date.now() + 4 * 60000));

/**
 * Records of one kind. form(done) stands above the list: always, or once the button is pressed, or while there is no record yet.
 * children are the records that were written before. heading replaces the title of the form while the form is closed. beside: form and records stand beside each other; "even": and end on one line.
 * shut: why there can be no new record now, it stands in the place of the button.
 */
export function Records({ title, heading = title, sub, button, may, always, start, onClose, count, empty, form, beside, shut, children }) {
  const [open, setOpen] = useState(!!start);
  const close = () => { setOpen(false); onClose?.(); };
  const shown = may && !shut && (always || open || !count);
  const list = count ? children : <Card><Empty>{empty}{shut && ` ${shut}`}</Empty></Card>;
  if (shown && beside) return <div className="two" style={beside === 'even' ? undefined : { alignItems: 'start' }}><Card title={title} sub={sub}>{form()}</Card><div className={beside === 'even' ? 'pile' : 'gaps'}>{list}</div></div>;
  return (
    <div className="gaps">
      {shown ? <Card title={title} sub={sub}>{form(count && !always ? close : undefined)}</Card>
        : may && count > 0 && <div className="section-bar"><h3>{heading}</h3>{shut ? <span className="aside">{shut}</span> : <Button tone="primary" icon={Plus} onClick={() => setOpen(true)}>{button}</Button>}</div>}
      {(count > 0 || !shown) && list}
    </div>
  );
}

// ─── Vital signs ─────────────────────────────────────────────────────────────

const number = (name, label, unit, min, max, whole = true) => ({ name, label, unit, type: 'number', min, max, step: whole ? 1 : 0.1, check: v => (whole && !Number.isInteger(Number(v)) ? 'Enter a whole number' : null) });
const temperature = { name: 'temperature', label: 'Temperature', unit: '°C', type: 'number', step: 0.1, check: v => (celsius(Number(v)) < 25 || celsius(Number(v)) > 45 ? 'Please check this' : null), hint: v => (v.temperature > 50 ? `This is ${celsius(Number(v.temperature))} °C` : null) };
const pain = { name: 'painScore', label: 'Pain, 0 to 10', type: 'number', min: 0, max: 10, step: 1, hint: v => painWord(v.painScore) };
const MEASURED = ['pulse', 'bloodPressureSystolic', 'bloodPressureDiastolic', 'spo2', 'respiratoryRate', 'temperature', 'painScore', 'bloodSugar', 'weight'];
const PERIODS = [['24', 'Last 24 h'], ['72', 'Last 3 days'], ['168', 'Last 7 days'], ['', 'Whole stay']];

export function VitalSigns({ id, patient, list, may, onSaved }) {
  const { user } = useAuth();
  const { busy, save } = useSave();
  const notify = useNotify();
  const [hours, setHours] = useState('72');
  const signs = useMemo(() => wardSigns(patient), [patient]);
  const newest = list[0] ? time(list[0].recordedAt) : 0, shown = list.filter(v => !hours || time(v.recordedAt) >= newest - hours * 3600000);
  const send = body => {
    if (!MEASURED.some(key => body[key] !== null)) { notify('Enter at least one value first.', 'error'); return null; }
    return save('post', `/ipd/${id}/vitals`, { ...body, temperature: body.temperature && celsius(body.temperature) }, 'Vital signs saved').then(done => { if (done) onSaved(); return done; });
  };
  return (
    <div className="gaps">
      {may && (
        <Card title="Record vital signs">
          <Form draftKey="vitals" columns={6} busy={busy} submitLabel="Save vital signs" initial={{ recordedBy: nameOf(user) }} onSubmit={send}
            fields={[
              number('pulse', 'Pulse', '/min', 0, 300), number('bloodPressureSystolic', 'Upper pressure', 'mmHg', 0, 300),
              { ...number('bloodPressureDiastolic', 'Lower pressure', 'mmHg', 0, 200), check: (v, all) => (all.bloodPressureSystolic && Number(v) > Number(all.bloodPressureSystolic) ? 'Higher than the upper one' : null) },
              number('spo2', 'Oxygen', '%', 0, 100), number('respiratoryRate', 'Breaths', '/min', 0, 120), temperature, pain, number('bloodSugar', 'Blood sugar', 'mg/dL', 5, 2000, false), number('weight', 'Weight', 'kg', 0.3, 400, false),
              { name: 'recordedBy', label: 'Recorded by', span: 3 }, { name: 'remarks', label: 'Remarks', span: 'all' },
            ]} />
        </Card>
      )}
      {!list.length ? <Card><Empty>No vital signs yet.</Empty></Card> : (
        <>
          <Choice label="Period" options={PERIODS} value={hours} onChange={setHours} />
          <SignCharts list={shown} signs={signs} about="green: usual values at this age" />
          <Card title="All readings" sub={`${shown.length} of ${list.length}, newest first`}><div style={{ maxHeight: 440, overflow: 'auto' }}><Readings rows={shown} signs={signs} /></div></Card>
        </>
      )}
    </div>
  );
}

function Readings({ rows, signs }) {
  const cell = s => r => {
    const v = r[s.key], [low, high] = s.zone;
    if (v === null || v === undefined) return <span style={{ color: C.mut }}>—</span>;
    const side = v < low ? '▼' : v > high ? '▲' : '';
    return <span style={{ whiteSpace: 'nowrap', color: s.alarm(v) ? C.red : side ? C.amber : undefined, fontWeight: side ? 600 : undefined }}>{side && `${side} `}{s.key === 'temperature' ? degrees(v) : v}{s.second && `/${r[s.second] ?? '—'}`}</span>;
  };
  const SHORT = { systolic: 'Pressure', temperature: 'Temp.', bloodSugar: 'Sugar' };
  return <MiniTable rows={rows} columns={[
    { label: 'Time', nowrap: true, render: r => fmtShort(r.recordedAt) }, ...signs.map(s => ({ label: SHORT[s.key] ?? s.label, align: 'right', render: cell(s) })),
    { label: 'By', render: r => <Two top={r.recordedBy} bottom={r.remarks} /> },
  ]} />;
}

// ─── Medicines ───────────────────────────────────────────────────────────────

const DOSE = { DUE: ['Planned', 'blue'], ADMINISTERED: ['Given', 'green'], COMPLETED: ['Given', 'green'], HELD: ['Held back', 'orange'], REFUSED: ['Refused', 'orange'], MISSED: ['Missed', 'red'] };
const HOW_OFTEN = [{ value: 24, label: 'Only once' }, { value: 12, label: 'Every 12 hours' }, { value: 8, label: 'Every 8 hours' }, { value: 6, label: 'Every 6 hours' }, { value: 4, label: 'Every 4 hours' }];
/** The doses of the first 24 hours */
const doses = (first, every) => Array.from({ length: Math.round(24 / (Number(every) || 24)) }, (_, i) => isoMinute(new Date(time(first) + i * every * 3600000)));

/** infusions: what runs beside the doses, in the ICU */
export function Medicines({ id, patient, allergies, list, infusions, may, onChange }) {
  const { user } = useAuth();
  const now = useNow();
  const { busy, save } = useSave();
  const stock = useLoad(may ? '/medicines/active' : null);
  const [show, setShow] = useState('');
  const [dose, setDose] = useState(null);
  const [adding, setAdding] = useState(false);
  const kind = m => (m.status === 'DUE' ? 'DUE' : ['ADMINISTERED', 'COMPLETED'].includes(m.status) ? 'GIVEN' : 'NOT');
  const rows = list.filter(m => !show || kind(m) === show), many = k => list.filter(m => kind(m) === k).length;
  const against = name => clash(allergies, name, (stock.data || []).find(m => m.medicineName === name)?.genericName);
  const names = [...new Map((stock.data || []).map(m => [m.medicineName, { value: m.medicineName, label: m.medicineName, detail: [m.genericName, m.strength, m.dosageForm].filter(Boolean).join(', ') }])).values()].sort((a, b) => a.label.localeCompare(b.label));

  const add = async ({ every, scheduledTime, ...body }) => {
    const times = body.status === 'DUE' ? doses(scheduledTime, every) : [scheduledTime];
    for (const [i, at] of times.entries()) {
      const last = i === times.length - 1;
      if (!await save('post', `/ipd/${id}/mar`, { ...body, scheduledTime: at, administeredTime: body.status === 'ADMINISTERED' ? at : null }, last && `${body.medicationName}: ${times.length > 1 ? `${times.length} doses planned` : DOSE[body.status][0].toLowerCase()}`)) { if (i) onChange(); return null; }
    }
    onChange();
    return true;
  };

  return (
    <div className="gaps">
      <DoseLine list={list} infusions={infusions} now={now} onGive={may ? setDose : null} action={may && <Button small tone="primary" icon={Plus} onClick={() => setAdding(true)}>Add medicine</Button>} />
      <Card title="All doses" action={<Choice label="Doses" value={show} onChange={setShow} options={[['', `All ${list.length}`], ['DUE', `Planned ${many('DUE')}`], ['GIVEN', `Given ${many('GIVEN')}`], ['NOT', `Not given ${many('NOT')}`]]} />}>
        <div style={{ maxHeight: 560, overflow: 'auto' }}>
          <MiniTable rows={rows} empty="No dose here." columns={[
            { label: 'Medicine', render: m => <Two top={<strong>{m.medicationName}</strong>} bottom={[m.dose, m.route].filter(Boolean).join(', ')} /> },
            { label: 'Planned for', nowrap: true, render: m => fmtShort(m.scheduledTime) },
            { label: 'State', nowrap: true, render: m => <Badge tone={isLate(m, now) ? 'orange' : DOSE[m.status]?.[1]}>{isLate(m, now) ? 'Late' : DOSE[m.status]?.[0] ?? words(m.status)}</Badge> },
            { label: 'Given', render: m => (kind(m) === 'NOT' ? m.reasonIfMissed || '—' : kind(m) === 'GIVEN' ? <Two top={m.administeredTime ? fmtShort(m.administeredTime) : 'Time not recorded'} bottom={[m.administeredBy, m.remarks].filter(Boolean).join(' · ')} /> : m.remarks || '—') },
            { label: '', align: 'right', render: m => m.status === 'DUE' && may && <Button small onClick={() => setDose(m)} aria-label={`Give ${m.medicationName}, ${fmtTime(m.scheduledTime)}`}>Give</Button> },
          ]} />
        </div>
      </Card>
      {dose && <DoseDialog dose={dose} patient={patient} allergies={allergies} onClose={() => setDose(null)} onSaved={onChange} />}
      {adding && (
        <FormDialog title="Add medicine" sub="It appears in the plan of this patient at once." width={640} columns={2} busy={busy} onClose={() => setAdding(false)} onSubmit={add} submitTone="primary"
          submitLabel={v => (v.status === 'DUE' && v.every < 24 ? `Plan ${24 / v.every} doses` : 'Add medicine')}
          initial={{ status: 'DUE', route: 'Oral', every: 24, scheduledTime: isoMinute(), administeredBy: nameOf(user) }}
          change={(v, name) => (name === 'medicationName' && !v.dose ? { dose: (stock.data || []).find(m => m.medicineName === v.medicationName)?.strength ?? '' } : null)}
          fields={[
            { name: 'medicationName', label: 'Medicine', type: 'combo', free: true, required: true, span: 'all', options: names, placeholder: 'Type the name' },
            allergyField(allergies, 'plan or give this medicine', v => against(v.medicationName)),
            { name: 'dose', label: 'Dose', required: true, placeholder: 'e.g. 500 mg' }, { name: 'route', label: 'Route', type: 'select', required: true, options: ROUTES },
            { name: 'scheduledTime', label: v => (v.status === 'DUE' ? 'First dose' : 'Planned for'), type: 'datetime', required: true },
            { name: 'every', label: 'How often', type: 'select', numeric: true, required: true, options: HOW_OFTEN, show: v => v.status === 'DUE', hint: v => (v.every < 24 && v.scheduledTime ? `${doses(v.scheduledTime, v.every).map(fmtTime).join(', ')}` : null) },
            { name: 'status', label: 'State', type: 'select', required: true, options: [{ value: 'DUE', label: 'Planned' }, ...Object.entries(GIVEN).map(([value, label]) => ({ value, label: value === 'ADMINISTERED' ? 'Given already' : label }))] },
            { name: 'administeredBy', label: 'Given by', required: true, show: v => v.status === 'ADMINISTERED' },
            { name: 'reasonIfMissed', label: 'Reason', required: true, show: v => ['HELD', 'REFUSED', 'MISSED'].includes(v.status) },
            { name: 'remarks', label: 'Remarks', span: 'all' },
          ]} />
      )}
    </div>
  );
}

// ─── Nursing assessment ──────────────────────────────────────────────────────

const ASSESSMENT = [
  { type: 'heading', label: 'Measurements' },
  temperature, number('pulse', 'Pulse', '/min', 0, 300), number('respiratoryRate', 'Breaths', '/min', 0, 120), { name: 'bloodPressure', label: 'Blood pressure', unit: 'mmHg', placeholder: '120/80', check: v => (/^\s*\d{2,3}\s*\/\s*\d{2,3}\s*$/.test(v) ? null : 'Write it as 120/80') },
  number('spo2', 'Oxygen', '%', 0, 100), pain, number('height', 'Height', 'cm', 20, 250, false), { ...number('weight', 'Weight', 'kg', 0.3, 400, false), hint: v => { const bmi = bmiOf(v.height, v.weight); return bmi && `BMI ${bmi}, ${bmiWord(bmi).toLowerCase()}`; } },
  { type: 'heading', label: 'Condition and care' },
  { name: 'patientCondition', label: 'Condition', placeholder: 'Stable, weak, breathless…', suggestions: ['Stable', 'Improving', 'Unchanged', 'Worse', 'Serious', 'Critical'] }, { name: 'sourceLocation', label: 'Came from', suggestions: ['Admission desk', 'Outpatients', 'Emergency', 'ICU', 'Operation theatre', 'Another ward'] },
  { name: 'dietType', label: 'Diet', type: 'select', options: DIETS }, { name: 'mobilityStatus', label: 'Mobility', type: 'select', options: ['Ambulatory', 'Assisted', 'Bed Rest', 'Immobile'] },
  { name: 'isolationStatus', label: 'Isolation', type: 'select', options: ['None', 'Contact', 'Droplet', 'Airborne'] },
  { name: 'fallRiskScore', label: 'Risk of falling', type: 'number', min: 0, max: 125, step: 1, placeholder: '0 to 10, or Morse scale', hint: v => { const risk = fallRisk(v.fallRiskScore); return risk && `${risk.text}: ${risk.word} risk`; } }, { name: 'bradenScore', label: 'Braden score, 6 to 23', type: 'number', min: 0, max: 23, step: 1, hint: '12 or less: high risk of bedsores' },
  { name: 'nurseName', label: 'Nurse' },
  { name: 'ivLinePresent', label: 'IV line in place', type: 'checkbox' }, { name: 'catheterPresent', label: 'Catheter in place', type: 'checkbox' }, { name: 'drainPresent', label: 'Drain in place', type: 'checkbox' }, { name: 'allergyConfirmed', label: 'Has an allergy', type: 'checkbox' },
  { name: 'allergyDetails', label: 'Allergic to', type: 'textarea', rows: 2, required: true, show: v => v.allergyConfirmed, placeholder: 'Substance and what happens' },
  { type: 'heading', label: 'Attendant and notes' },
  { name: 'attendantName', label: 'Attendant' }, { name: 'attendantRelation', label: 'Relation' }, { name: 'attendantPhone', label: 'Phone' },
  { name: 'handoverNotes', label: 'Handover notes', type: 'textarea', rows: 2, span: 2 }, { name: 'nursingNotes', label: 'Nursing notes', type: 'textarea', rows: 2, span: 2 },
];

export const assessmentFacts = a => [
  ['Condition', words(a.patientCondition)], ['Diet', dietWord(a.dietType)], ['Mobility', a.mobilityStatus], ['Isolation', a.isolationStatus], ['Risk of falling', fallRisk(a.fallRiskScore) && `${fallRisk(a.fallRiskScore).text} (${fallRisk(a.fallRiskScore).word})`], ['Braden score', a.bradenScore !== null && `${a.bradenScore} of 23`],
  ['In place', [a.ivLinePresent && 'IV line', a.catheterPresent && 'catheter', a.drainPresent && 'drain'].filter(Boolean).join(', ') || 'No line, catheter or drain'], ['Allergy', a.allergyConfirmed && (a.allergyDetails || 'Yes, not described')],
];

export function Assessments({ id, name = 'Nursing Assessment', list, may, onSaved }) {
  const { user } = useAuth();
  const { busy, save } = useSave();
  return (
    <Records title={name} button="New assessment" may={may} count={list.length} empty="No nursing assessment yet."
      form={close => (
        <Form draftKey="assessment" columns={4} busy={busy} submitLabel="Save assessment" onCancel={close} fields={ASSESSMENT} initial={{ nurseName: nameOf(user), isolationStatus: 'None' }}
          onSubmit={async body => { const done = await save('post', `/ipd/${id}/nursing-assessment`, { ...body, temperature: body.temperature && celsius(body.temperature), bmi: bmiOf(body.height, body.weight) }, 'Assessment saved'); if (done) { onSaved(done); close?.(); } return done; }} />
      )}>
      {list.map((a, i) => (
        <Fold key={a.id} first={i === 0} title={fmtWhen(a.assessedAt).replace(/^./, c => c.toUpperCase())} sub={a.nurseName && `By ${a.nurseName}`} badges={<span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{careFlags(a).map(([text, tone]) => <Badge key={text} tone={tone}>{text}</Badge>)}{a.patientCondition && <Badge>{words(a.patientCondition)}</Badge>}</span>}>
          <Facts columns={4} items={[
            ['Temperature', a.temperature && `${a.temperature} °C`], ['Pulse', a.pulse && `${a.pulse} /min`], ['Breaths', a.respiratoryRate && `${a.respiratoryRate} /min`], ['Blood pressure', a.bloodPressure && `${a.bloodPressure} mmHg`], ['Oxygen', a.spo2 && `${a.spo2} %`],
            ['Pain', a.painScore !== null && `${a.painScore} of 10`], ['Height', a.height && `${a.height} cm`], ['Weight', a.weight && `${a.weight} kg`], ...assessmentFacts(a).filter(([label]) => label !== 'Condition'),
            ['Came from', a.sourceLocation], ['Attendant', [a.attendantName, a.attendantRelation && `(${a.attendantRelation.toLowerCase()})`, a.attendantPhone].filter(Boolean).join(' ')], ['Handover', a.handoverNotes, true], ['Notes', a.nursingNotes, true],
          ]} />
        </Fold>
      ))}
    </Records>
  );
}

// ─── Reception in the ward ───────────────────────────────────────────────────

const ARRIVAL = { STABLE: 'green', FAIR: 'blue', SERIOUS: 'orange', CRITICAL: 'red' };

export function Reception({ id, stay, list, may, onSaved }) {
  const { user } = useAuth();
  const { busy, save } = useSave();
  return (
    <Records title="Patient Reception" sub="Who took over the patient, in which condition, and who came along." button="New reception" may={may} count={list.length} empty="The reception was not written down."
      form={close => (
        <Form draftKey="reception" columns={3} busy={busy} submitLabel="Save reception" onCancel={close}
          initial={{ receivedDateTime: isoMinute(), receivedBy: nameOf(user), patientConditionOnArrival: 'STABLE', attenderName: stay.patient?.emergencyContactName, attenderRelation: stay.patient?.emergencyContactRelationship, attenderPhone: stay.patient?.emergencyContactPhone }}
          onSubmit={async body => { const done = await save('post', `/nursing/${id}/reception`, body, 'Reception saved'); if (done) { onSaved(done); close?.(); } return done; }}
          fields={[
            { name: 'receivedDateTime', label: 'Received at', type: 'datetime', required: true, max: soon }, { name: 'receivedBy', label: 'Received by', required: true },
            { name: 'sourceLocation', label: 'Came from', type: 'select', options: ['Admission Desk', 'OPD', 'Emergency', 'ICU', 'Operation Theatre', 'Another Ward'] },
            { name: 'patientConditionOnArrival', label: 'Condition on arrival', type: 'select', required: true, options: options(Object.keys(ARRIVAL)) }, { name: 'belongingsReceived', label: 'Belongings received', type: 'checkbox', span: 2 },
            { type: 'heading', label: 'Attendant' },
            { name: 'attenderName', label: 'Name' }, { name: 'attenderRelation', label: 'Relation' }, { name: 'attenderPhone', label: 'Phone' }, { name: 'handoverNotes', label: 'Handover notes', type: 'textarea' },
          ]} />
      )}>
      {list.map(r => (
        <Card key={r.id} title={`Received ${fmtWhen(r.receivedDateTime)}`} sub={r.receivedBy && `By ${r.receivedBy}`} action={r.patientConditionOnArrival && <Badge tone={ARRIVAL[r.patientConditionOnArrival]}>{words(r.patientConditionOnArrival)}</Badge>}>
          <Facts columns={3} items={[['Came from', r.sourceLocation], ['Belongings', r.belongingsReceived ? 'Received' : 'None handed over'], ['Attendant', [r.attenderName, r.attenderRelation && `(${r.attenderRelation.toLowerCase()})`, r.attenderPhone].filter(Boolean).join(' ')], ['Handover', r.handoverNotes, true]]} />
        </Card>
      ))}
    </Records>
  );
}

export const ViewOnly = ({ children = 'Your account can read this record but not write in it.' }) => <Note tone="gray" style={{ margin: 0 }}>{children}</Note>;
