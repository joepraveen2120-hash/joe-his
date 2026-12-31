// The police case, and how the visit ends: home, a bed, another hospital, or worse.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ambulance, BedDouble, Clock, Gavel, HeartOff, House, LogOut, Plus, Repeat, ShieldCheck, TriangleAlert, Undo2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, Card, Empty, Facts, Modal, Note } from '../../components/module/ui';
import Form from '../../components/module/Form';
import RxLines, { NEW_LINE } from '../../components/module/RxLines';
import { clash, directionText, medicineOf } from '../../components/module/rx';
import { useNotify } from '../../components/module/hooks';
import { DIAGNOSES, fillFromCode } from '../../components/module/codes';
import { daysFromNow, doctorName, fmtDate, fmtDateTime, fmtWhen, isoDate, isoMinute, personName, plural, span } from '../../components/module/format';
import { STATE as FOLLOW_UP } from '../followup/followUpData';
import { CONDITION, LEGAL, OUTCOME, TRANSPORT, WANTED, isHere, legalWord } from './erData';
import { doctorOptions } from './Assess';

const pairs = words => Object.entries(words).map(([value, label]) => ({ value, label }));
const soon = () => isoMinute(new Date(Date.now() + 4 * 60000));

// ─── Police case ─────────────────────────────────────────────────────────────

export function Legal({ er, may, busy, run }) {
  const v = er.visit;
  if (!may && !v.medicoLegal) return <Card><Empty>This is not a police case.</Empty></Card>;
  const told = v.policeToldAt && <Note tone="green" icon={ShieldCheck}>The police was told on {fmtDateTime(v.policeToldAt)} by {v.policeToldBy}.</Note>;
  if (!may) return (
    <Card title="Police Case" action={<Badge tone={v.policeToldAt ? 'green' : 'orange'}>{v.policeToldAt ? 'Police told' : 'Police not told yet'}</Badge>}>
      {told}
      <Facts items={[['What happened', legalWord(v.legalKind)], ['Police station', v.policeStation], ['Number or officer', v.policeReference], ['In the words of the patient or the person who came', v.legalStory, true], ['Injuries', v.legalInjuries, true], ['Kept as evidence', v.legalEvidence, true]]} />
    </Card>
  );
  return (
    <div className="two" style={{ alignItems: 'start' }}>
      <Card title="Police Case">
        {told}
        <Form key={v.policeToldAt ?? 'open'} draftKey="legal" columns={2} least={200} keep busy={busy} submitTone="primary" submitLabel="Save police case" initial={{ ...v, policeToldAt: isoMinute() }} onSubmit={body => run('put', 'legal', body, 'Police case saved')}
          fields={[
            { name: 'medicoLegal', label: 'This is a police case', type: 'checkbox', span: 'all', disabled: !!v.policeToldAt },
            { name: 'legalKind', label: 'What happened', type: 'select', required: true, options: pairs(LEGAL), show: v => v.medicoLegal }, { name: 'legalEvidence', label: 'Kept as evidence', maxLength: 500, placeholder: 'Clothes, blood sample, bullet: where it is kept', show: v => v.medicoLegal },
            { name: 'legalStory', label: 'How it happened, as it was told, and by whom', type: 'textarea', rows: 4, show: v => v.medicoLegal }, { name: 'legalInjuries', label: 'Injuries: kind, place, size, age', type: 'textarea', rows: 5, placeholder: 'e.g. Open wound on the left forearm, 4 × 1 cm, edges clean, fresh', show: v => v.medicoLegal },
            { type: 'heading', label: 'Police', show: v => v.medicoLegal }, { name: 'policeStation', label: 'Police station', required: v => v.policeTold, maxLength: 120, show: v => v.medicoLegal }, { name: 'policeReference', label: 'Number or officer', maxLength: 120, show: v => v.medicoLegal },
            ...(v.policeToldAt ? [] : [{ name: 'policeTold', label: 'The police was told', type: 'checkbox', show: v => v.medicoLegal }, { name: 'policeToldAt', label: 'Told at', type: 'datetime', max: soon, required: true, show: v => v.medicoLegal && v.policeTold }]),
          ]} />
      </Card>
      <Card title="Before the patient leaves">
        <ul className="hints">
          {['Accidents, violence, burns, poisoning and every unclear cause are police cases.', 'Tell the police station of the place where it happened. Its number belongs into the register.', 'Write down every injury with its size, before it is cleaned and bandaged.', 'Keep clothes and samples in sealed bags with the name, and give them out against a signature only.', 'The report is under Documents. It is signed by the doctor who saw the patient.', 'Treatment never waits for the police.'].map(x => <li key={x}>{x}</li>)}
        </ul>
      </Card>
    </div>
  );
}

// ─── Outcome ─────────────────────────────────────────────────────────────────

const ENDS = [
  ['HOME', House, 'Goes home', 'With advice and a prescription'], ['ADMITTED', BedDouble, 'Needs a bed', 'The admission desk gets the request'], ['TRANSFERRED', Ambulance, 'Another hospital', 'With a letter for the next team'],
  ['AGAINST_ADVICE', TriangleAlert, 'Leaves against advice', 'Risks were explained'], ['LEFT', LogOut, 'Has left already', 'Before a doctor saw the patient'], ['DIED', HeartOff, 'Died', 'In the department'], ['BROUGHT_DEAD', HeartOff, 'Brought dead', 'No sign of life on arrival'],
];

export function Outcome({ er, edit, isDoctor, busy, run, save, doctors, medicines, allergies, onChange, go, mayWrite }) {
  const v = er.visit;
  if (!isHere(v) || v.status === 'BED') return <Decided er={er} busy={busy} run={run} mayBack={mayWrite && (isDoctor || v.outcome === 'LEFT')} />;
  if (!edit) return <Card><Empty>Nothing is decided yet.</Empty></Card>;
  return <Decide {...{ er, isDoctor, busy, save, doctors, medicines, allergies, onChange, go }} />;
}

function Decide({ er, isDoctor, busy, save, doctors, medicines, allergies, onChange, go }) {
  const { user } = useAuth(), notify = useNotify(), v = er.visit, waiting = er.treatments.filter(t => t.status === 'ORDERED');
  const [outcome, setOutcome] = useState(''), [rows, setRows] = useState([]), [asking, setAsking] = useState(null);
  const may = key => (key === 'LEFT' ? !v.seenAt : isDoctor), needsTriage = !v.level && !['LEFT', 'BROUGHT_DEAD', ''].includes(outcome), stock = medicines || [];

  const send = async (body, sure) => {
    const written = rows.filter(r => r.drugName), strange = outcome === 'HOME' ? written.filter(r => !medicineOf(r, stock)) : [];
    if (strange.length) { notify(`Choose ${strange.map(r => r.drugName).join(', ')} from the medicine list first.`, 'error'); return null; }
    const all = { ...body, outcome, sure, medicines: outcome === 'HOME' ? written.map(r => ({ ...r, medicineId: r.medicineId || medicineOf(r, stock)?.id })) : [] };
    const done = await save('post', `/emergency/${v.id}/end`, all, `${personName(v.patient)}: ${ENDS.find(([key]) => key === outcome)[2].toLowerCase()}`, data => { if (data?.question === 'open') setAsking({ message: data.message, body }); return data?.question === 'open'; });
    if (done) { setAsking(null); onChange(done); }
    return done;
  };

  const allergic = outcome === 'HOME' && rows.some(r => clash(allergies, r.drugName, medicineOf(r, stock)?.genericName));
  const dx = [{ name: 'diagnosis', label: 'Diagnosis', required: true, span: 2, maxLength: 500 }, { name: 'icd10Code', label: 'ICD-10 code', suggestions: DIAGNOSES, maxLength: 20 }], condition = { name: 'conditionAtEnd', label: 'Condition when leaving', type: 'select', required: true, options: pairs(CONDITION) };
  const text = (name, label, more) => ({ name, label, type: 'textarea', rows: 3, ...more });
  const FIELDS = {
    HOME: [
      ...dx, condition, text('summary', 'What was done', { rows: 3 }), text('advice', 'Advice for home', { required: true, rows: 4, placeholder: 'Rest, wound care, what to eat, which medicines to go on with' }), text('warningSigns', 'Come back at once when', { rows: 3, placeholder: 'e.g. chest pain, fever above 39 °C, vomiting that does not stop' }),
      { name: 'reviewOn', label: 'Next visit', type: 'date', min: isoDate(), max: daysFromNow(365), hint: 'Then the patient is in the follow-up list' }, { name: 'reviewWith', label: 'With', span: 2, maxLength: 150, placeholder: 'e.g. General Medicine clinic' },
    ],
    ADMITTED: [
      ...dx, { name: 'doctorId', label: 'Who takes the patient over', type: 'select', numeric: true, required: true, span: 2, options: doctorOptions(doctors) }, { name: 'placeWanted', label: 'Kind of bed', type: 'choice', required: true, options: pairs(WANTED) },
      { name: 'payer', label: 'Who pays', type: 'select', required: true, options: ['Cash', 'Insurance', 'Corporate', 'Government', 'TPA'] }, condition, text('summary', 'Summary for the ward', { rows: 4, placeholder: 'What was found, what was done, what comes next' }),
    ],
    TRANSFERRED: [...dx, condition, { name: 'sentTo', label: 'Hospital', required: true, span: 2, maxLength: 150 }, { name: 'transport', label: 'How the patient travels', suggestions: TRANSPORT, maxLength: 150 }, text('summary', 'Summary for the next team', { required: true, rows: 5, placeholder: 'Findings, treatment with times, reason for the transfer' }), text('advice', 'To watch on the way', { rows: 2 })],
    AGAINST_ADVICE: [...dx, condition, text('summary', 'What the patient was told, and who was there', { required: true, rows: 4, placeholder: 'Risks that were explained, in which language, who signed' }), text('advice', 'Advice for home', { rows: 3 }), text('warningSigns', 'Come back at once when', { rows: 2 }), { type: 'note', tone: 'blue', label: 'The patient is in the follow-up list from now on and is called tomorrow.' }],
    LEFT: [text('summary', 'When it was noticed, and what was tried', { rows: 3, placeholder: 'e.g. Called three times at 14:10, nobody answered the phone' })],
    DIED: [...dx, { name: 'diedAt', label: 'Time of death', type: 'datetime', required: true, max: soon, min: isoMinute(new Date(v.arrivedAt)) }, { name: 'causeOfDeath', label: 'Cause of death', required: true, span: 2, maxLength: 300 }, text('summary', 'Course and resuscitation', { rows: 4 })],
    BROUGHT_DEAD: [{ name: 'diedAt', label: 'Found without a sign of life at', type: 'datetime', required: true, max: soon }, { name: 'causeOfDeath', label: 'Cause, if known', span: 2, maxLength: 300 }, text('summary', 'What was found, and who came with the patient', { rows: 4 })],
  }[outcome];
  const initial = { ...v, conditionAtEnd: outcome === 'HOME' ? 'GOOD' : outcome === 'ADMITTED' ? 'STABLE' : '', placeWanted: 'WARD', payer: v.patient.insurancePayer ? 'Insurance' : 'Cash', diedAt: outcome === 'BROUGHT_DEAD' ? v.arrivedAt : isoMinute() };

  return (
    <div className="gaps">
      <Card title="What happens next?" sub={isDoctor ? undefined : `Only a doctor decides this. ${user?.role === 'NURSE' ? 'A nurse' : 'Your account'} can record that a patient has left without being seen.`}>
        <div className="choice-tiles ends">
          {ENDS.map(([key, Icon, label, about]) => <button key={key} type="button" className="choice-tile" aria-pressed={outcome === key} disabled={!may(key)} onClick={() => setOutcome(outcome === key ? '' : key)}><strong><Icon size={17} />{label}</strong><span>{about}</span></button>)}
        </div>
      </Card>
      {needsTriage && <Note tone="orange">There is no triage yet. <button type="button" className="link" onClick={() => go('triage')}>Do the triage first</button></Note>}
      {waiting.length > 0 && outcome && <Note tone="orange">{plural(waiting.length, 'order')} not carried out yet: {waiting.map(t => t.name).join(', ')}. What is still open is cancelled when the visit ends.</Note>}
      {v.medicoLegal && !v.policeToldAt && outcome && <Note tone="orange" icon={Gavel}>The police was not told about this case yet. <button type="button" className="link" onClick={() => go('legal')}>Open the police case</button></Note>}
      {FIELDS && !needsTriage && (
        <Card title={ENDS.find(([key]) => key === outcome)[2]}>
          <Form key={outcome} columns={4} keep busy={busy} submitTone={['DIED', 'BROUGHT_DEAD'].includes(outcome) ? 'danger' : 'primary'} submitLabel={{ HOME: 'End the visit', ADMITTED: 'Ask for a bed', TRANSFERRED: 'End the visit', AGAINST_ADVICE: 'End the visit', LEFT: 'End the visit', DIED: 'Record the death', BROUGHT_DEAD: 'Record the death' }[outcome]}
            initial={initial} fields={FIELDS} change={fillFromCode('icd10Code', 'diagnosis')} onSubmit={body => send(body)}
            extra={outcome === 'HOME' && (
              <div style={{ marginTop: 18 }}>
                <div className="section-bar"><h4 style={{ margin: 0 }}>Medicines for home</h4><Button small icon={Plus} onClick={() => setRows([...rows, NEW_LINE])}>Add medicine</Button></div>
                {!rows.length ? <p className="second">None. What you add goes to the pharmacy as a prescription.</p> : <RxLines rows={rows} setRows={setRows} medicines={stock} allergies={allergies} mayEdit />}
                {allergic && <Note tone="red" style={{ margin: '12px 0 0' }}>One of these medicines does not go with the allergies on record. Please check it before you end the visit.</Note>}
              </div>
            )} />
        </Card>
      )}
      {asking && (
        <Modal title="End the visit now?" width={480} onClose={() => setAsking(null)} footer={<><Button onClick={() => setAsking(null)}>Back</Button><Button tone="primary" busy={busy} onClick={() => send(asking.body, true)}>End and cancel these orders</Button></>}>
          <p style={{ margin: 0 }}>{asking.message}</p>
        </Modal>
      )}
    </div>
  );
}

/** What was decided, and the way back while it can still be put right. */
export function Decided({ er, busy, run, mayBack, short }) {
  const v = er.visit, o = OUTCOME[v.outcome], bed = v.status === 'BED', a = v.admission, rx = !short && er.prescription, next = er.followUp, [asking, setAsking] = useState(false), { hasPermission } = useAuth(), navigate = useNavigate();
  const recent = bed || (v.closedAt && Date.now() - new Date(v.closedAt) < 24 * 3600000);
  const facts = [
    ['Diagnosis', [v.diagnosis, v.icd10Code && `(${v.icd10Code})`].filter(Boolean).join(' '), true],
    bed ? ['Bed asked for', `${fmtWhen(v.decidedAt)}, ${span(v.decidedAt)} ago`] : ['Left the department', fmtDateTime(v.closedAt)], ['Decided by', v.decidedBy], !bed && ['Time in the department', span(v.arrivedAt, v.closedAt)], ['Condition', CONDITION[v.conditionAtEnd]],
    a && ['Taken over by', a.doctor && doctorName(a.doctor)], a && ['Department', a.department?.name], a && (a.bed ? ['Bed', [a.ward?.wardName, a.bed.bedNumber].filter(Boolean).join(', ')] : ['Kind of bed', WANTED[a.placeWanted]]), a && ['Stay', a.admissionNumber],
    ['Hospital', v.sentTo], ['Transport', v.transport], ['Time of death', v.diedAt && fmtDateTime(v.diedAt)], ['Cause of death', v.causeOfDeath, true],
    ...(short ? [] : [['Summary', v.summary, true], ['Advice', v.advice, true], ['Come back at once when', v.warningSigns, true]]), ['Next visit', v.reviewOn && [fmtDate(v.reviewOn), v.reviewWith].filter(Boolean).join(', ')],
    next && ['Follow-up', `${next.number}, ${(FOLLOW_UP[next.state]?.label ?? next.state).toLowerCase()}`],
  ].filter(Boolean);
  return (
    <div className="gaps">
      {bed && !short && <Note icon={Clock}>The admission desk has the request. As soon as it gives a bed, this visit ends and everything can be read in the ward.</Note>}
      <Card title={bed ? 'Waits for a bed' : 'How the visit ended'} action={<Badge tone={bed ? 'purple' : o?.tone}>{bed ? `${WANTED[a?.placeWanted] ?? 'Ward'} wanted` : o?.label}</Badge>}>
        <Facts columns={short ? 2 : 3} items={facts} />
        {rx && <div style={{ marginTop: 14 }}><div className="second">Medicines for home, order {rx.orderNumber} at the pharmacy</div><ul className="hints" style={{ marginTop: 6 }}>{rx.items.map((i, n) => <li key={n}><strong style={{ fontWeight: 600 }}>{i.name}</strong> {directionText({ dose: i.dose, often: i.often, long: i.long })}{i.about && ` (${i.about})`}</li>)}</ul></div>}
        {((a?.bed && hasPermission('IPD_VIEW')) || (next && hasPermission('DISCHARGE_VIEW')) || (mayBack && recent && run)) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
            {a?.bed && hasPermission('IPD_VIEW') && <Button icon={BedDouble} onClick={() => navigate(`/ipd?id=${a.id}`)}>Open the stay</Button>}
            {next && hasPermission('DISCHARGE_VIEW') && <Button icon={Repeat} onClick={() => navigate(`/followup?id=${next.id}`)}>Open the follow-up</Button>}
            {mayBack && recent && run && <Button icon={Undo2} onClick={() => setAsking(true)}>{bed ? 'Take back the request' : 'Open the visit again'}</Button>}
          </div>
        )}
      </Card>
      {asking && (
        <Modal title={bed ? 'Take back the request for a bed?' : 'Open this visit again?'} width={470} onClose={() => setAsking(false)} footer={<><Button onClick={() => setAsking(false)}>Keep it</Button><Button tone="primary" busy={busy} onClick={async () => { if (await run('post', 'take-back', {}, 'The visit is open again')) setAsking(false); }}>{bed ? 'Take it back' : 'Open it again'}</Button></>}>
          <p style={{ margin: 0 }}>{bed ? 'The admission desk no longer sees it, and you can decide again.' : 'The decision is removed and you can decide again. A prescription that was sent to the pharmacy is cancelled, unless the medicines were given out already.'}</p>
        </Modal>
      )}
    </div>
  );
}
