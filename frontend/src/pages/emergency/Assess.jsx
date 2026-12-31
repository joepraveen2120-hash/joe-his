// How urgent it is, what the doctor finds, and the vital signs.
import { useMemo, useState } from 'react';
import { ClipboardCheck, ListChecks } from 'lucide-react';
import { C } from '../../components/module/theme';
import { Badge, Button, Card, Empty, Facts, MiniTable, Note, Two } from '../../components/module/ui';
import Form from '../../components/module/Form';
import { SignCharts } from '../../components/module/care';
import { DIAGNOSES, fillFromCode } from '../../components/module/codes';
import { useNotify } from '../../components/module/hooks';
import { useHospital } from '../../components/module/hospital';
import { degrees, doctorName, fmtDateTime, fmtShort, fmtWhen, plural, span } from '../../components/module/format';
import { MEASURED, SIGN_FIELDS, cleanSigns, erSigns, fromEr, levelHint, sinceText, warning, warningTone, warningWord } from './erData';
import { LEVELS, Level } from './levels';

export const doctorOptions = doctors => [...(doctors || [])].sort((a, b) => /emergency/i.test(b.department?.name) - /emergency/i.test(a.department?.name) || doctorName(a).localeCompare(doctorName(b))).map(d => ({ value: d.id, label: `${doctorName(d)}, ${d.department?.name ?? d.specialization ?? ''}`.replace(/, $/, '') }));

/** The early warning score with the points of every sign. */
function ScoreBox({ values, patient }) {
  const w = warning(values, patient);
  if (!w) return null;
  return (
    <div className="score-box">
      <span className={`score ${{ red: 'red', orange: 'amb', green: 'grn' }[warningTone(w)]}`}><strong>{w.total}</strong><span>NEWS2</span></span>
      <span><strong>{warningWord(w)}</strong><span className="second">{w.parts.filter(([, n]) => n).map(([name, n]) => `${name} ${n}`).join(', ') || 'Every value is in the normal range'}{w.missing.length > 0 && `. Not measured: ${w.missing.map(x => x.toLowerCase()).join(', ')}`}</span></span>
    </div>
  );
}

// ─── Triage ──────────────────────────────────────────────────────────────────

const levelMinutes = (h, n) => (n === 1 ? 0 : h[`level${n}Minutes`]);
const inWords = minutes => (minutes ? `Doctor within ${span(new Date(0), new Date(minutes * 60000))}` : 'Doctor at once');

export function Triage({ er, edit, busy, run, doctors, free, go }) {
  const v = er.visit, p = v.patient, h = useHospital(), first = !v.level;
  if (!edit) return first ? <Card><Empty>There was no triage at this visit.</Empty></Card> : <Judged v={v} limit={levelMinutes(h, v.level)} />;
  const submit = async body => { const done = await run('post', 'triage', cleanSigns(body), `Level ${body.level}, ${LEVELS[body.level].label.toLowerCase()}`); if (done && first) go('overview'); return done; };
  return (
    <div className="two" style={{ alignItems: 'start' }}>
      <Card title={first ? 'Triage' : 'Judge again'} sub={first ? 'Measure what you can, then choose the level.' : 'When the patient gets better or worse. The time of the first triage stays.'}>
        <Form key={v.level ?? 0} draftKey="triage" columns={4} busy={busy} submitTone="primary" submitIcon={ClipboardCheck} submitLabel={first ? 'Save triage' : 'Save new level'} onSubmit={submit} initial={{ level: v.level, triageNote: v.triageNote, place: v.place, doctorId: v.doctor?.id }}
          fields={[
            ...SIGN_FIELDS,
            { type: 'part', render: (values, set) => {
              const hint = levelHint(values, p), chosen = Number(values.level) || null;
              return (
                <>
                  <ScoreBox values={values} patient={p} />
                  {hint && (
                    <Note tone={hint.level < (chosen ?? 6) && chosen ? 'orange' : 'blue'} icon={ListChecks} style={{ margin: '10px 0 0' }}>
                      <span className="hint-line"><span>The values speak for <strong>level {hint.level}, {LEVELS[hint.level].label.toLowerCase()}</strong>: {hint.why}. The complaint can make it more urgent.</span>{hint.level !== chosen && <Button small onClick={() => set('level', String(hint.level))}>Take level {hint.level}</Button>}</span>
                    </Note>
                  )}
                </>
              );
            } },
            { name: 'level', label: 'Urgency', type: 'choice', tiles: 'rows', numeric: true, required: true, span: 'all', options: Object.entries(LEVELS).map(([value, { label, about }]) => ({ value, label: <Level level={Number(value)} words />, detail: about, name: label })) },
            { name: 'triageNote', label: 'What speaks for it', type: 'textarea', rows: 2, maxLength: 500, placeholder: 'What you see and hear: skin, breathing, pain, how it happened' },
            { name: 'place', label: 'Bring to', type: 'select', span: 2, placeholder: 'Waiting room', options: [...(v.place ? [v.place] : []), ...free] }, { name: 'doctorId', label: 'Doctor', type: 'select', numeric: true, span: 2, placeholder: 'The next free doctor', options: doctorOptions(doctors) },
          ]} />
      </Card>
      <div className="gaps">
        <Card title="Why the patient came"><Facts items={[['Complaint', v.complaint, true], ['Since', v.since], ['Came', fmtWhen(v.arrivedAt)], ['Doctor who sent the patient', v.referredFrom, true]]} /></Card>
        {!first && <Judged v={v} limit={levelMinutes(h, v.level)} />}
        <Card title="The five levels" sub="How long each of them may wait for a doctor">
          <ul className="level-list">{[1, 2, 3, 4, 5].map(n => <li key={n}><Level level={n} /><span><strong>{LEVELS[n].label}</strong><span className="second">{LEVELS[n].about}</span></span><span className="second">{inWords(levelMinutes(h, n)).replace('Doctor ', '')}</span></li>)}</ul>
        </Card>
      </div>
    </div>
  );
}
const Judged = ({ v, limit }) => (
  <Card title="Triage" action={<Level level={v.level} words />}>
    <Facts items={[['First triage', `${fmtDateTime(v.triagedAt)}, ${span(v.arrivedAt, v.triagedAt)} after the arrival`, true], ['By', v.triagedBy], ['Time limit', inWords(limit)], ['What speaks for it', v.triageNote, true], ['Seen by a doctor', v.seenAt ? `${fmtDateTime(v.seenAt)}, after ${span(v.arrivedAt, v.seenAt)}` : 'Not yet', true]]} />
  </Card>
);

// ─── Assessment of the doctor ────────────────────────────────────────────────

export const ABCDE = [
  ['airway', 'A  Airway', 'Open, speaks whole sentences'], ['breathing', 'B  Breathing', 'Normal rate, same air entry on both sides'], ['circulation', 'C  Circulation', 'Warm hands, strong pulse, no bleeding'],
  ['disability', 'D  Brain', 'Awake and clear, pupils equal, moves arms and legs'], ['exposure', 'E  Whole body', 'No wound, no rash, normal temperature'],
];
const TEXTS = [['history', 'What happened'], ['background', 'Illnesses, medicines and allergies'], ['examination', 'Examination'], ['plan', 'Plan']];

export function Assessment({ er, edit, isDoctor, busy, run, go }) {
  const v = er.visit, last = er.observations[0] && fromEr(er.observations[0]), writes = edit && isDoctor;
  const known = (
    <Card title="Known so far" action={<Level level={v.level} words />}>
      <Facts items={[['Complaint', [v.complaint, sinceText(v.since)].filter(Boolean).join(', '), true], ['From the triage', v.triageNote, true],
        ['Vital signs', last && [last.bloodPressure && `BP ${last.bloodPressure}`, last.pulse && `pulse ${last.pulse}`, last.spo2 && `oxygen ${last.spo2}%`, last.respiratoryRate && `${last.respiratoryRate} breaths`, last.temperature && `${last.temperature} °C`, last.gcs && `coma score ${last.gcs}`, last.bloodSugar && `sugar ${last.bloodSugar}`].filter(Boolean).join(', '), true], ['Measured', last && fmtWhen(last.recordedAt)], ['Pain', last && last.painScore !== null && `${last.painScore} of 10`]]} />
      {last && <div style={{ marginTop: 14 }}><ScoreBox values={last} patient={v.patient} /></div>}
    </Card>
  );
  if (!writes) return (
    <div className="two" style={{ alignItems: 'start' }}>
      <div className="gaps">
        {!v.assessedAt ? <Card><Empty>{edit ? 'No assessment yet. The doctor writes it.' : 'No assessment was written.'}</Empty></Card> : (
          <>
            <Card title="Diagnosis and plan" sub={`${v.assessedBy}, ${fmtWhen(v.assessedAt)}`}><Facts items={[['Diagnosis', [v.diagnosis, v.icd10Code && `(${v.icd10Code})`].filter(Boolean).join(' '), true], ['Plan', v.plan, true]]} /></Card>
            <Card title="History and examination"><Facts columns={1} items={TEXTS.slice(0, 3).map(([key, label]) => [label, v[key]])} /></Card>
          </>
        )}
      </div>
      <div className="gaps">{known}{ABCDE.some(([key]) => v[key]) && <Card title="First look, A to E"><Facts columns={1} items={ABCDE.map(([key, label]) => [label.slice(3), v[key]])} /></Card>}</div>
    </div>
  );
  if (!v.level) return <Card><Empty action={<Button tone="primary" onClick={() => go('triage')}>Go to the triage</Button>}>The triage comes first.</Empty></Card>;
  const area = (key, more) => ({ name: key, label: TEXTS.find(([name]) => name === key)[1], type: 'textarea', rows: 3, ...more });
  return (
    <div className="two" style={{ alignItems: 'start' }}>
      <Card title={v.assessedAt ? 'Assessment' : 'New assessment'} sub={v.assessedAt ? `Last written ${fmtWhen(v.assessedAt)} by ${v.assessedBy}` : 'The first one ends the waiting time of this patient.'}>
        <Form draftKey="assessment" columns={2} least={220} keep busy={busy} submitTone="primary" submitLabel="Save assessment" initial={v} change={fillFromCode('icd10Code', 'diagnosis')} onSubmit={body => run('put', 'assessment', body, 'Assessment saved')}
          note={(values, fill) => (ABCDE.every(([key]) => !values[key]) ? <div className="hint-line" style={{ marginBottom: 14 }}><span className="second" style={{ margin: 0 }}>Is the first look normal?</span><Button small onClick={() => fill(Object.fromEntries(ABCDE.map(([key, , normal]) => [key, normal])))}>Fill in normal findings from A to E</Button></div> : null)}
          fields={[
            area('history', { span: 1 }), area('background', { span: 1 }),
            { type: 'heading', label: 'First look' }, ...ABCDE.map(([key, label, normal]) => ({ name: key, label, type: 'textarea', rows: 2, span: key === 'exposure' ? 'all' : 1, maxLength: 300, placeholder: normal })),
            { type: 'heading', label: 'Then' }, area('examination'),
            { name: 'diagnosis', label: 'Diagnosis', span: 1, maxLength: 500, placeholder: 'Also a first suspicion' }, { name: 'icd10Code', label: 'ICD-10 code', suggestions: DIAGNOSES, maxLength: 20, hint: 'Type a code or a word' }, area('plan'),
          ]} />
      </Card>
      {known}
    </div>
  );
}

// ─── Vital signs ─────────────────────────────────────────────────────────────

export function Signs({ er, edit, busy, run }) {
  const notify = useNotify(), p = er.visit.patient, list = useMemo(() => er.observations.map(fromEr), [er.observations]), signs = useMemo(() => erSigns(p), [p]), [typed, setTyped] = useState({});
  const send = body => {
    if (!MEASURED.some(key => body[key] !== null)) { notify('Enter at least one value first.', 'error'); return null; }
    return run('post', 'observations', cleanSigns(body), 'Vital signs saved').then(done => { if (done) setTyped({}); return done; });
  };
  return (
    <div className="gaps">
      {edit && (
        <Card title="Record vital signs" sub={er.signsEvery ? `At level ${er.visit.level} they are due every ${span(new Date(0), new Date(er.signsEvery * 60000))}.` : undefined} action={warning(typed, p) && <Badge tone={warningTone(warning(typed, p))}>Score {warning(typed, p).total}</Badge>}>
          <Form draftKey="signs" columns={6} busy={busy} submitTone="primary" submitLabel="Save vital signs" onSubmit={send} change={values => { setTyped(values); return null; }} fields={[...SIGN_FIELDS, { name: 'note', label: 'Remark', span: 3, maxLength: 300, placeholder: 'e.g. after 1 L of fluid' }]} />
        </Card>
      )}
      {!list.length ? <Card><Empty>No vital signs yet.</Empty></Card> : (
        <>
          <SignCharts list={list} signs={signs} about="green: usual values at this age" />
          <Card title="All readings" sub={`${plural(list.length, 'reading')}, newest first`}><div style={{ maxHeight: 440, overflow: 'auto' }}><Readings rows={list} signs={signs} patient={p} /></div></Card>
        </>
      )}
    </div>
  );
}

function Readings({ rows, signs, patient }) {
  const cell = s => r => {
    const v = r[s.key], [low, high] = s.zone;
    if (v === null || v === undefined) return <span style={{ color: C.mut }}>—</span>;
    const side = v < low ? '▼' : v > high ? '▲' : '';
    return <span style={{ whiteSpace: 'nowrap', color: s.alarm(v) ? C.red : side ? C.amber : undefined, fontWeight: side ? 600 : undefined }}>{side && `${side} `}{s.key === 'temperature' ? degrees(v) : v}{s.second && `/${r[s.second] ?? '—'}`}</span>;
  };
  const SHORT = { systolic: 'Pressure', temperature: 'Temp.', bloodSugar: 'Sugar', gcs: 'Coma' }, oxygen = rows.some(r => r.oxygen), scores = rows.some(r => warning(r, patient));
  return <MiniTable rows={rows} columns={[
    { label: 'Time', nowrap: true, render: r => fmtShort(r.recordedAt) },
    scores && { label: 'Score', render: r => { const w = warning(r, patient); return w ? <Badge tone={warningTone(w)}>{w.total}</Badge> : '—'; } },
    ...signs.filter(s => rows.some(r => r[s.key] !== null && r[s.key] !== undefined)).map(s => ({ label: SHORT[s.key] ?? s.label, align: 'right', render: cell(s) })),
    oxygen && { label: 'Oxygen given', render: r => r.oxygen || '—' }, { label: 'By', render: r => <Two top={r.recordedBy} bottom={r.note} /> },
  ].filter(Boolean)} />;
}
