// The forms of the laboratory: a new order, the sample, the result, the check and the call to the ward.
import { useState } from 'react';
import { PhoneCall, X } from 'lucide-react';
import { C, S } from '../../components/module/theme';
import { Button, Note } from '../../components/module/ui';
import Form, { Combo, FormDialog } from '../../components/module/Form';
import { AiDraft } from '../../components/module/Ai';
import { useDrafts, useNotify, useSave } from '../../components/module/hooks';
import { doctorName, isoMinute, personName, plural } from '../../components/module/format';
import { limitsFor } from '../../components/module/results';
import { normalText } from '../../components/module/scale';
import { SAMPLES, activeTests, dangers, partsOf, rangeText, resultText, sampleName, testOf, unitText } from '../../components/module/labtests';
import { PRIORITY, aiQuestion } from './labData';

const doctorOptions = doctors => (doctors || []).map(d => ({ value: d.id, label: doctorName(d), detail: d.specialization }));
const PRIORITIES = [{ value: 'ROUTINE', label: 'Routine' }, { value: 'URGENT', label: 'Urgent' }, { value: 'STAT', label: 'STAT, at once' }];
const OFTEN = ['Complete Blood Count (CBC)', 'KFT Panel', 'LFT Panel', 'Blood Glucose (Fasting)', 'HbA1c', 'CRP', 'PT / INR', 'Urine Routine & Microscopy'];
const asked = doctors => [
  { name: 'doctorId', label: 'Asked for by', type: 'combo', numeric: true, options: doctorOptions(doctors), placeholder: 'Name of the doctor' }, { name: 'priority', label: 'Priority', type: 'choice', required: true, options: PRIORITIES, span: 2 },
  { name: 'clinicalNotes', label: 'Clinical question', type: 'textarea', rows: 2, span: 'all', maxLength: 500, placeholder: 'Why the test is needed, illnesses, medicines' },
];
const testOptions = () => activeTests().map(t => ({ value: t.name, label: t.name, detail: [t.kind, sampleName(t.sample)].filter(Boolean).join(' · ') }));

// ─── Order ───────────────────────────────────────────────────────────────────

/** Several tests for one patient at once: each becomes an order of its own. onSaved(the first one) */
export function NewOrder({ patient, doctors, me, onClose, onSaved }) {
  const { busy, save } = useSave(), notify = useNotify();
  const send = async (body, { tests = [] }) => {
    if (!tests.length) { notify('Choose at least one test.', 'error'); return false; }
    let first = null;
    for (const name of tests) {
      const done = await save('post', '/lab/orders', { ...body, testName: name, testCategory: testOf(name)?.kind ?? 'Other' });
      if (!done) break;
      first ??= done;
    }
    if (first) { notify(tests.length === 1 ? 'Order saved' : `${plural(tests.length, 'order')} saved`); onSaved(first); }
    return !!first;
  };
  return (
    <FormDialog title="New order" width={760} columns={3} busy={busy} onClose={onClose} submitTone="primary" submitLabel={v => (v.tests?.length > 1 ? `Save ${v.tests.length} orders` : 'Save order')} onSubmit={send} initial={{ patientId: patient?.id, priority: 'ROUTINE', doctorId: me }}
      fields={[{ name: 'patientId', label: 'Patient', type: 'patient', required: true, span: 'all', patient }, ...asked(doctors)]} extra={(values, fill) => <TestPicker chosen={values.tests ?? []} onChange={tests => fill({ tests })} />} />
  );
}

function TestPicker({ chosen, onChange }) {
  const add = name => name && !chosen.includes(name) && onChange([...chosen, name]), drop = name => onChange(chosen.filter(x => x !== name));
  return (
    <div style={{ marginTop: 16 }}>
      <label htmlFor="add-test" style={S.label}>Tests<span aria-hidden="true" style={{ color: C.red, marginLeft: 3 }}>*</span></label>
      <Combo key={chosen.length} common={{ id: 'add-test', name: 'test', className: 'field' }} value="" placeholder="Search a test and choose it" options={testOptions().filter(o => !chosen.includes(o.value))} onChange={add} free={text => `Order another test: ${text}`} />
      <div className="lab-often">{OFTEN.filter(x => testOf(x)?.active && !chosen.includes(x)).map(x => <Button key={x} small onClick={() => add(x)}>+ {x.replace(' (CBC)', '')}</Button>)}</div>
      {chosen.length > 0 && <ul className="lab-chosen" aria-label="Chosen tests">{chosen.map(x => <li key={x}><span><strong>{x}</strong><span className="second">{testOf(x) ? sampleName(testOf(x).sample) : 'Not on the list'}</span></span><button type="button" className="close" aria-label={`Leave out ${x}`} title="Leave out" onClick={() => drop(x)}><X size={17} /></button></li>)}</ul>}
    </div>
  );
}

export function ChangeOrder({ o, doctors, onClose, onSaved, onStale }) {
  const { busy, save } = useSave();
  const send = async body => {
    const done = await save('put', `/lab/orders/${o.id}`, { ...body, clinicalNotes: body.clinicalNotes ?? '', testCategory: testOf(body.testName)?.kind ?? o.testCategory }, 'Order changed');
    if (done) onSaved(done); else onStale();
    return done;
  };
  return (
    <FormDialog title="Change the order" sub={[personName(o.patient), o.orderNumber].join(', ')} width={760} columns={3} busy={busy} onClose={onClose} submitLabel="Save changes" onSubmit={send} initial={{ ...o, doctorId: o.doctor?.id }}
      fields={[{ name: 'testName', label: 'Test', type: 'combo', required: true, span: 'all', options: testOptions(), free: true, check: v => (v.length > 100 ? 'At most 100 letters' : null) }, ...asked(doctors)]} />
  );
}

// ─── Sample ──────────────────────────────────────────────────────────────────

/** The forms stand in the panel beside the list: act(what, body, message) sends one and gives back the order as it is now. */
export function CollectForm({ o, me, busy, act, onCancel }) {
  return (
    <Form columns={2} draftKey={`collect-${o.id}`} busy={busy} submitTone="primary" submitLabel="Mark as collected" onCancel={onCancel} initial={{ sampleType: o.sampleType || testOf(o.testName)?.sample, collectedBy: me }} onSubmit={body => act('collect', body, 'The sample is collected')}
      fields={[
        { name: 'sampleType', label: 'Sample', type: 'select', required: true, span: 'all', options: Object.keys(SAMPLES).map(value => ({ value, label: sampleName(value) })), hint: v => SAMPLES[v.sampleType]?.[1] },
        { name: 'collectedBy', label: 'Taken by', required: true, span: 'all', maxLength: 100 }, { name: 'collectionDate', label: 'When', type: 'datetime', span: 'all', max: isoMinute(), hint: 'Empty means now' },
      ]} />
  );
}

const FAULTS = { HEMOLYZED: 'Red from burst cells (haemolysed)', CLOTTED: 'Clotted', INSUFFICIENT: 'Not enough', WRONG_CONTAINER: 'Wrong tube', UNLABELED: 'No label or a wrong one', LEAKING: 'Leaking or broken', LATE: 'Too old when it arrived' };
export function RejectForm({ o, me, busy, act, onCancel }) {
  return (
    <Form columns={1} draftKey={`reject-${o.id}`} busy={busy} submitTone="danger" submitLabel="Reject the sample" onCancel={onCancel} onSubmit={({ sampleCondition, note }) => act('receive', { sampleCondition, receivedBy: me, rejectionReason: [FAULTS[sampleCondition], note].filter(Boolean).join(', ') }, 'The sample is rejected. A new one has to be taken.')}
      fields={[{ name: 'sampleCondition', label: 'What is wrong with the sample', type: 'select', required: true, options: Object.entries(FAULTS).map(([value, label]) => ({ value, label })) }, { name: 'note', label: 'Note', maxLength: 200 }]} />
  );
}

// ─── Result ──────────────────────────────────────────────────────────────────

const WORDS = { Negative: ['Negative', 'Positive'], 'No growth': ['No growth'], 'Normal flora': ['Normal flora'] };
const field = i => `p${i}`, valuesOf = (test, v) => test.parts.map((_, i) => v[field(i)]);

/** Known tests are entered value by value with their normal range, all others as text with unit and range. */
export function ResultForm({ o, busy, act, onCancel }) {
  // As single values or as text, what this way started with, and the test as it was then: the fields stay when somebody changes the catalogue now. It survives a look at another order, like the typed values.
  const drafts = useDrafts(), wayKey = `result-way-${o.id}`;
  const [{ start, asText, test }, setWay] = useState(() => { const known = testOf(o.testName); return drafts?.current[wayKey] ?? { start: { ...o, critical: !!o.isCritical }, asText: !partsOf(known, o.result), test: known }; });
  const old = partsOf(test, start.result), parts = !asText && test.parts, forget = () => { if (drafts) delete drafts.current[wayKey]; };
  const send = async (body, values) => {
    const more = parts ? { result: resultText(test, valuesOf(test, values)), unit: unitText(test), referenceRange: rangeText(test) } : { result: body.result, unit: body.unit ?? '', referenceRange: body.referenceRange ?? '' };
    const done = await act(null, { ...more, remarks: body.remarks ?? '', isCritical: !!body.critical, criticalMessage: body.critical ? body.criticalMessage : '', status: 'RESULT_ENTERED' }, o.result ? 'Result changed' : 'Result saved');
    if (done) forget();
    return done;
  };
  const hint = (p, i) => v => {
    const { low, high } = limitsFor(p.normal, o.patient), value = v[field(i)], n = Number(value), given = value !== '' && value !== undefined;
    const word = !given ? '' : n < p.low || n > p.high ? 'Critical' : n > high ? 'High' : n < low ? 'Low' : '';
    return <>{word && <strong style={{ color: word === 'Critical' ? C.red : C.amber }}>{word}. </strong>}{(low ?? high) !== undefined && `Normal ${normalText(low, high)}`}</>;
  };
  const fields = [
    ...(parts
      ? parts.map((p, i) => ({ name: field(i), label: p.name, type: 'number', unit: p.unit, step: 'any', min: 0, hint: hint(p, i), required: v => parts.every((_, k) => !v[field(k)]) && i === 0 }))
      : [
        { name: 'result', label: 'Result', type: 'textarea', rows: 3, span: 'all', required: true, placeholder: test?.expected ? `Expected: ${test.expected}` : 'Every value with its name, like Urea 32, Creatinine 0.9' },
        { name: 'unit', label: 'Unit', placeholder: 'mg/dL' }, { name: 'referenceRange', label: 'Normal', placeholder: '70-100' },
      ]),
    { name: 'critical', label: 'Critical, the ward must be told', type: 'checkbox', span: 'all' }, { name: 'criticalMessage', label: 'What is critical', required: true, show: v => v.critical, span: 'all', maxLength: 300 },
    { name: 'remarks', label: 'Comment for the ward', type: 'textarea', rows: 2, span: 'all', placeholder: 'For example: sample is slightly haemolysed' },
  ];
  const { result, unit, remarks, critical, criticalMessage } = start;
  const initial = { ...Object.fromEntries((old ?? []).map((value, i) => [field(i), value])), result, unit, remarks, critical, criticalMessage, referenceRange: start.referenceRange || (test ? rangeText(test) : '') };
  // A dangerous value ticks the box by itself
  const change = (v, name) => {
    if (!parts || !/^p\d/.test(name)) return null;
    const found = dangers(test, valuesOf(test, v));
    return { critical: found.length > 0, criticalMessage: found.map(x => x.text).join('; ') };
  };
  // The other way of writing starts with what was typed so far
  const turn = v => { const way = { start: { ...v, ...typed(v) }, asText: !asText, test }; if (drafts) { drafts.current[wayKey] = way; delete drafts.current[`result-${o.id}-${asText}`]; } setWay(way); };
  const typed = v => (parts ? { result: resultText(test, valuesOf(test, v)), unit: unitText(test), referenceRange: rangeText(test) } : v);
  return (
    <Form key={String(asText)} columns={2} draftKey={`result-${o.id}-${asText}`} busy={busy} submitTone="primary" submitLabel={o.result ? 'Save changes' : 'Save result'} onCancel={() => { forget(); onCancel(); }} initial={initial} change={change} onSubmit={send} fields={fields}
      note={(values, fill) => (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          {!parts && (WORDS[test?.expected] ?? []).map(word => <Button key={word} small onClick={() => fill({ result: word })}>{word}</Button>)}
          {test?.parts && (!asText || partsOf(test, values.result)) && <Button small onClick={() => turn(values)}>{asText ? 'Enter single values' : 'Write as text'}</Button>}
        </div>
      )}
      extra={(values, fill) => (
        <div style={{ marginTop: 14 }}>
          <AiDraft title="Draft of the comment" button="Draft the comment with AI" missing={typed(values).result ? '' : 'Enter the result first'} values={values} fill={fill} question={v => aiQuestion(o, typed(v))}
            names={[['remarks', 'Comment for the ward'], ...(parts ? [] : [['unit', 'Unit'], ['referenceRange', 'Normal']])]} />
        </div>
      )} />
  );
}

// ─── Check and call ──────────────────────────────────────────────────────────

export const VerifyForm = ({ o, me, busy, act, onCancel }) => (
  <Form columns={1} draftKey={`verify-${o.id}`} busy={busy} submitTone="primary" submitLabel="Verify" onCancel={onCancel} initial={{ technician: me }} onSubmit={body => act('verify', body, 'The result is verified')}
    fields={[{ name: 'technician', label: 'Verified by', required: true, maxLength: 100 }, { name: 'techNotes', label: 'Notes', type: 'textarea', rows: 2, placeholder: 'For example: compared with the printout of the analyser' }]} />
);

export function CallForm({ o, spot, me, busy, act, onCancel }) {
  return (
    <Form columns={1} draftKey={`call-${o.id}`} busy={busy} submitTone="primary" submitLabel="Record the call" onCancel={onCancel} initial={{ toldBy: me, remarks: o.remarks }} onSubmit={({ toldTo, toldBy, remarks }) => act('acknowledge-critical', { acknowledgedBy: toldTo, toldBy, remarks }, 'The call is recorded')}
      note={(
        <Note icon={PhoneCall} style={{ marginBottom: 14 }}>
          {spot?.ward && <>The patient is in <strong>{[spot.ward, spot.bed && `bed ${spot.bed}`].filter(Boolean).join(', ')}</strong>. </>}
          {o.doctor && <><strong>{doctorName(o.doctor)}</strong> asked for the test{o.doctor.mobile && `: ${o.doctor.mobile}`}.</>}
          {!spot?.ward && !o.doctor && 'Call first, then write down who was told.'}
        </Note>
      )}
      fields={[{ name: 'toldTo', label: 'Who was told', required: true, maxLength: 100, placeholder: 'Name of the nurse or the doctor' }, { name: 'toldBy', label: 'Told by', required: true, maxLength: 100 }, { name: 'remarks', label: 'Comment for the ward', type: 'textarea', rows: 2, placeholder: 'For example: sample is slightly haemolysed' }]} />
  );
}

export const DoneForm = ({ o, busy, act, onCancel }) => (
  <Form columns={1} draftKey={`done-${o.id}`} busy={busy} submitTone="primary" submitLabel="Mark as done" onCancel={onCancel} onSubmit={({ result }) => act(null, { result: result || 'Done', status: 'RELEASED' }, 'The procedure is done')} fields={[{ name: 'result', label: 'What was done', type: 'textarea', rows: 3 }]} />
);

export const priorityTag = o => (PRIORITY[o.priority]?.[1] ? PRIORITY[o.priority] : null);
