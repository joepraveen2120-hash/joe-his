// At the bed: compare, start, watch, end. The wards, the emergency and the blood bank show the same.
import { useState } from 'react';
import { ChevronDown, ChevronRight, Droplet, TriangleAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Badge, Button, Empty, MiniTable, Note } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { nameOf } from '../../components/module/care';
import { useSure } from '../../components/module/sure';
import { ageSex, degrees, fmtAt, fmtDate, fmtShort, mrnOf, personName, span } from '../../components/module/format';
import { SIGN_FIELDS, cleanSigns } from '../emergency/erData';
import { COMPONENT, CROSSMATCH, MATCH, REACTION, hasCells, runOf } from './bloodData';

const NEEDED = ['temperature', 'pulse', 'systolic'], ORDER = ['RUNNING', 'ISSUED', 'GIVEN', 'RETURNED'], OUT_OF_FRIDGE = 30;
/** What is measured before and during a transfusion. */
const READING = ['temperature', 'pulse', 'systolic', 'diastolic', 'respiratoryRate', 'spo2'].map(name => ({ ...SIGN_FIELDS.find(f => f.name === name), required: NEEDED.includes(name) }));
const minutes = (from, to = Date.now()) => Math.round((to - new Date(from)) / 60000);
/** Somebody else than the one who is signed in has to look at it too. */
export const second = (name, label, user, more) => ({ name, label, required: true, maxLength: 100, check: v => (v.trim().toLowerCase() === nameOf(user)?.toLowerCase() ? 'This has to be a second person' : null), ...more });
export const Group = ({ group }) => <span className="blood" title={group ? `Blood group ${group}` : 'Blood group not known yet'}>{group ?? '?'}</span>;

/** What speaks for a reaction when the newest reading is compared with the one before the start. */
function strange(list) {
  const [first, last] = [list[0], list.at(-1)];
  if (list.length < 2) return null;
  return [last.temperature - first.temperature >= 1 && `the temperature went up by ${(last.temperature - first.temperature).toFixed(1)} °C`, first.systolic - last.systolic >= 30 && `the blood pressure fell by ${first.systolic - last.systolic}`, last.pulse - first.pulse >= 30 && `the pulse went up by ${last.pulse - first.pulse}`].filter(Boolean).join(', ') || null;
}

/** The units that left the blood bank. d: the request; may: this account may give blood; bank: it belongs to the blood bank. */
export default function Transfusion({ d, run, busy, may, bank, now, empty = 'No unit has left the blood bank yet.' }) {
  const list = ORDER.flatMap(status => d.matches.filter(m => m.status === status)), [dialog, setDialog] = useState(null), [shown, setShown] = useState({});
  const next = list.find(m => m.status === 'ISSUED' && m.crossmatch !== 'INCOMPATIBLE'), Dialog = dialog && { start: Start, reading: Reading, finish: Finish, reaction: Reaction, back: Back, finding: Finding, later: Later }[dialog.kind];
  if (!list.length) return <Empty>{empty}</Empty>;
  return (
    <>
      <ul className="bags">
        {list.map(m => {
          const u = m.unit, readings = d.readings[m.id] || [], running = m.status === 'RUNNING', given = m.status === 'GIVEN', open = running || shown[m.id], act = (kind, text, more) => <Button small busy={busy} onClick={() => setDialog({ kind, m })} aria-label={`${text}: ${u.unitNumber}`} {...more}>{text}</Button>;
          const [state, tone] = MATCH[m.status], due = running && runOf(m, readings, now), odd = running && strange(readings), warm = m.status === 'ISSUED' && hasCells(u.component) && minutes(m.issuedAt, now) > OUT_OF_FRIDGE;
          return (
            <li key={m.id}>
              <Group group={u.bloodGroup} />
              <div style={{ minWidth: 0 }}>
                <div className="tags" style={{ alignItems: 'center', gap: 8 }}>
                  <strong style={{ whiteSpace: 'nowrap' }}>{u.unitNumber}</strong><Badge tone={tone}>{state}</Badge>
                  {m.reactionAt && <Badge tone="red">Reaction: {REACTION[m.reaction]?.[0].toLowerCase()}</Badge>}
                  {['NOT_DONE', 'INCOMPATIBLE'].includes(m.crossmatch) && m.status !== 'RETURNED' && <Badge tone={CROSSMATCH[m.crossmatch][1]}>{m.crossmatch === 'NOT_DONE' ? 'Without a cross-match' : 'Cross-match: does not fit'}</Badge>}
                </div>
                <div className="second">{[COMPONENT[u.component], u.volume && `${m.volumeGiven ?? u.volume} mL`].filter(Boolean).join(', ')}. {{
                  ISSUED: `Left the blood bank ${fmtAt(m.issuedAt)} with ${m.collectedBy}`, RUNNING: `Started ${fmtAt(m.startedAt)} by ${m.startedBy}, checked with ${m.secondCheck}`,
                  GIVEN: `${fmtShort(m.startedAt)} to ${fmtShort(m.endedAt).split(', ').at(-1)}, given by ${m.startedBy}, checked with ${m.secondCheck}${m.stopped ? ', stopped early' : ''}`, RETURNED: `Came back ${fmtAt(m.returnedAt)}: ${m.returnReason}`,
                }[m.status]}</div>
                {warm && <div className="second" style={{ color: C.red }}>Out of the fridge for {span(m.issuedAt, now)}. Without a cool box it has to go back.</div>}
                {m.status === 'ISSUED' && !warm && hasCells(u.component) && <div className="second">Start within {Math.max(1, OUT_OF_FRIDGE - minutes(m.issuedAt, now))} min, or send it back</div>}
                {running && <div className="second" style={{ color: due.tooLong || due.late ? C.red : undefined }}>Runs for {span(m.startedAt, now)}{due.tooLong ? '. A bag has to be empty after 4 hours.' : `. ${due.first ? 'First reading' : 'Next reading'} ${due.late ? 'was due' : 'due'} ${fmtAt(new Date(due.due))}`}</div>}
                {m.reactionAt && <div style={{ marginTop: 6 }}><strong style={{ fontWeight: 500 }}>{m.reactionNote}</strong>{m.reactionTreatment && <span className="second">Treatment: {m.reactionTreatment}</span>}<span className="second">{m.finding ? `Finding of the blood bank: ${m.finding}` : 'The blood bank examines it.'}</span></div>}
              </div>
              <span className="row-acts">
                {m.status === 'ISSUED' && bank && act('back', 'Came back')}
                {bank && m.crossmatch === 'NOT_DONE' && m.status !== 'RETURNED' && act('later', 'Enter cross-match')}
                {m.status === 'ISSUED' && may && m.crossmatch !== 'INCOMPATIBLE' && act('start', 'Start', m === next ? { tone: 'primary' } : {})}
                {running && may && <>{act('reaction', 'Reaction', { tone: 'danger' })}{act('finish', 'Finish')}{act('reading', 'Reading', { tone: 'primary' })}</>}
                {given && may && !m.reactionAt && act('reaction', 'Late reaction')}
                {bank && m.reactionAt && !m.finding && act('finding', 'Enter finding')}
                {given && readings.length > 0 && <Button small icon={open ? ChevronDown : ChevronRight} aria-expanded={!!open} onClick={() => setShown({ ...shown, [m.id]: !open })}>Readings</Button>}
              </span>
              {odd && <Note tone="red" icon={TriangleAlert} style={{ margin: 0 }}>Since the start {odd}. Look at the patient at once: this can be a reaction.</Note>}
              {open && readings.length > 0 && <div className="bag-more"><Readings list={readings} /></div>}
            </li>
          );
        })}
      </ul>
      {dialog && <Dialog d={d} m={dialog.m} run={run} busy={busy} onClose={() => setDialog(null)} />}
    </>
  );
}

const Readings = ({ list }) => <MiniTable dense rows={list} columns={[
  { label: 'Time', nowrap: true, render: x => fmtShort(x.recordedAt) }, { label: 'Temp.', align: 'right', render: x => degrees(x.temperature) ?? '—' }, { label: 'Pulse', align: 'right', render: x => x.pulse ?? '—' }, { label: 'Pressure', align: 'right', nowrap: true, render: x => (x.systolic ? `${x.systolic}/${x.diastolic ?? '—'}` : '—') },
  { label: 'Breaths', align: 'right', render: x => x.respiratoryRate ?? '—' }, { label: 'Oxygen', align: 'right', render: x => (x.spo2 ? `${x.spo2}%` : '—') }, { label: <span style={{ paddingLeft: 12 }}>By</span>, render: x => <div style={{ paddingLeft: 12 }}>{[x.recordedBy, x.note].filter(Boolean).join(': ')}</div> },
]} />;

// ─── At the bed ──────────────────────────────────────────────────────────────

const at = (m, what) => `units/${m.id}/${what}`;

function Start({ d, m, run, busy, onClose }) {
  const { user } = useAuth(), sure = useSure(run), r = d.request, p = r.patient;
  return (
    <FormDialog title="Start the transfusion" sub={`${personName(p)}, ${ageSex(p)}, MRN ${mrnOf(p)}, blood group ${r.bloodGroup ?? 'not known yet'}`} width={720} columns={3} busy={busy} onClose={onClose} submitTone="primary" submitIcon={Droplet} submitLabel={v => sure.label(v, 'Start', 'It was cool, start it')}
      onSubmit={(body, values) => sure.send(at(m, 'start'), cleanSigns(body), values, 'The transfusion runs. The next reading is due in 15 minutes.')} extra={sure.extra}
      fields={[
        { name: 'unitNumber', label: 'Number on the bag', required: true, span: 2, maxLength: 60, placeholder: 'Scan the label, or type the last 5 characters' }, second('secondCheck', 'Checked together with', user, { placeholder: 'Second person at the bed' }),
        { name: 'identityChecked', type: 'checkbox', required: true, span: 'all', label: `The patient said the name and the date of birth (${fmtDate(p.dateOfBirth)}). Both are the same on the wrist band and on the label of the bag.` },
        { type: 'heading', label: 'Before the start' }, ...READING,
      ]} />
  );
}

const Reading = ({ m, run, busy, onClose }) => (
  <FormDialog title="Reading during the transfusion" sub={`${m.unit.unitNumber}, runs for ${span(m.startedAt)}`} width={640} columns={3} busy={busy} onClose={onClose} submitTone="primary" submitLabel="Save reading" onSubmit={body => run('post', at(m, 'reading'), cleanSigns(body), 'Reading saved')}
    fields={[...READING, { name: 'note', label: 'Remark', maxLength: 200, span: 'all', placeholder: 'e.g. no complaints' }]} />
);

const volume = (m, more) => ({ name: 'volumeGiven', label: 'Volume given', type: 'number', unit: 'mL', min: 0, max: 600, step: 1, required: true, ...more });
const Finish = ({ m, run, busy, onClose }) => (
  <FormDialog title="Finish the transfusion" sub={`${m.unit.unitNumber}, runs for ${span(m.startedAt)}`} width={440} columns={1} busy={busy} onClose={onClose} submitTone="primary" submitLabel="Finish" initial={{ volumeGiven: m.unit.volume }} onSubmit={body => run('post', at(m, 'finish'), body, 'The transfusion is finished')}
    fields={[volume(m, { hint: 'Something is wrong with the patient? Close this and press “Reaction”.' })]} />
);

function Reaction({ m, run, busy, onClose }) {
  const running = m.status === 'RUNNING';
  return (
    <FormDialog title={running ? 'Transfusion reaction' : 'Reaction after the transfusion'} width={680} columns={1} busy={busy} onClose={onClose} submitTone="danger" submitLabel={running ? 'Stopped, report the reaction' : 'Report the reaction'} initial={{ volumeGiven: running ? '' : null }}
      note={running && <Note tone="red" icon={TriangleAlert}>Stop the blood first. Keep the vein open with saline through a new line. Send the bag and a new sample to the blood bank.</Note>}
      onSubmit={body => run('post', at(m, 'reaction'), body, 'The doctor and the blood bank were told')}
      fields={[
        { name: 'reaction', label: 'What does it look like?', type: 'choice', tiles: true, required: true, options: Object.entries(REACTION).map(([value, [label, detail]]) => ({ value, label, detail })) },
        { name: 'reactionNote', label: 'What you see and measure', type: 'textarea', rows: 3, required: true, maxLength: 500, placeholder: 'e.g. chills, 38.9 °C, pulse 118, no rash' }, { name: 'reactionTreatment', label: 'What was done', type: 'textarea', rows: 2, maxLength: 500 },
        ...(running ? [volume(m, { label: 'Volume that ran in', required: false })] : []),
      ]} />
  );
}

// ─── Back in the blood bank ──────────────────────────────────────────────────

const Back = ({ m, run, busy, onClose }) => {
  const out = minutes(m.issuedAt), late = out > OUT_OF_FRIDGE;
  return (
    <FormDialog title="The unit came back" sub={`${m.unit.unitNumber}, out of the fridge for ${span(m.issuedAt)}`} width={520} columns={1} busy={busy} onClose={onClose} submitTone={late ? 'danger' : 'primary'} submitLabel={v => (v.untouched === true && !late ? 'Back into the stock' : 'Take back and throw away')}
      note={late && <Note tone="orange">After more than {OUT_OF_FRIDGE} minutes it may not be used any more.</Note>} onSubmit={body => run('post', at(m, 'back'), body, data => (data.matches.find(x => x.id === m.id).unit.status === 'AVAILABLE' ? 'The unit is in the stock again' : 'The unit is thrown away'))}
      fields={[{ name: 'reason', label: 'Reason', required: true, maxLength: 200, suggestions: ['Not needed any more', 'Fever before the start', 'No vein found', 'Operation was put off'] }, { name: 'untouched', type: 'checkbox', label: 'The bag is closed, cool and without damage', show: () => !late }]} />
  );
};
const Finding = ({ m, run, busy, onClose }) => (
  <FormDialog title="What did the examination show?" sub={`${REACTION[m.reaction]?.[0]}: ${m.reactionNote}`} width={560} columns={1} busy={busy} onClose={onClose} submitTone="primary" submitLabel="Save finding" onSubmit={body => run('post', at(m, 'finding'), body, 'Finding saved')}
    fields={[{ name: 'finding', label: 'Finding', type: 'textarea', rows: 5, required: true, maxLength: 500, placeholder: 'Label and papers, group and cross-match repeated with the old and the new sample, direct Coombs test, culture of the bag' }]} />
);
const Later = ({ m, run, busy, onClose }) => (
  <FormDialog title="Cross-match afterwards" sub={`${m.unit.unitNumber} went out without one`} width={480} columns={1} busy={busy} onClose={onClose} submitTone="primary" submitLabel="Save result" onSubmit={body => run('post', at(m, 'match'), body, body.result === 'COMPATIBLE' ? 'The unit fits' : 'The ward was told to stop at once')}
    fields={[{ name: 'result', label: 'Result', type: 'choice', tiles: 2, required: true, options: [{ value: 'COMPATIBLE', label: 'Fits', detail: 'No clumping' }, { value: 'INCOMPATIBLE', label: 'Does not fit', detail: 'The ward is told to stop at once' }] }]} />
);
