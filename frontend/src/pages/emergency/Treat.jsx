// Medicines, fluids and procedures, the fast tracks where minutes count, and the notes.
import { useState } from 'react';
import { Ambulance, Bandage, Brain, Check, Droplet, HeartCrack, Pill, Plus, Thermometer, Undo2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Badge, Button, Card, Choice, Empty, MiniTable, Modal, Todo, Two } from '../../components/module/ui';
import Form, { FormDialog } from '../../components/module/Form';
import { allergyField, nameOf } from '../../components/module/care';
import { clash } from '../../components/module/rx';
import { useLoad } from '../../components/module/hooks';
import { fmtShort, fmtTime, fmtWhen, isoMinute, money, plural, span } from '../../components/module/format';
import { KINDS, NOTES, PROCEDURES, ROUTES, isFluid, trackOf } from './erData';

export const KIND_ICON = { MEDICINE: Pill, FLUID: Droplet, PROCEDURE: Bandage };
const STATE = { ORDERED: ['Open', 'orange'], DONE: ['Done', 'green'], CANCELLED: ['Cancelled', 'gray'] };
const soon = () => isoMinute(new Date(Date.now() + 4 * 60000));
export const what = t => [t.name, t.dose].filter(Boolean).join(', ');

// ─── Medicines and procedures ────────────────────────────────────────────────

export function Treatments({ er, edit, busy, run, allergies, onDone }) {
  const [adding, setAdding] = useState(false), [stopping, setStopping] = useState(null), [show, setShow] = useState('');
  const list = er.treatments, open = list.filter(t => t.status === 'ORDERED').reverse(), rows = list.filter(t => !show || t.kind === show), many = kind => list.filter(t => t.kind === kind).length;
  return (
    <div className="gaps">
      {edit && (
        <Card title="Still open" sub={open.length ? undefined : 'Everything that was ordered is done.'} action={<Button small tone="primary" icon={Plus} onClick={() => setAdding(true)}>New order</Button>}>
          {open.length > 0 && <div style={{ margin: '0 -12px' }}>{open.map(t => (
            <Todo key={t.id} tone="blue" icon={KIND_ICON[t.kind]} what={what(t)} why={[t.route, t.instructions, `ordered ${span(t.recordedAt)} ago by ${t.recordedBy}`].filter(Boolean).join(', ')}>
              <Button small onClick={() => setStopping(t)} aria-label={`Cancel ${t.name}`}>Cancel</Button><Button small tone="primary" onClick={() => onDone(t)} aria-label={`${t.name} is done`}>{t.kind === 'PROCEDURE' ? 'Done' : 'Given'}</Button>
            </Todo>
          ))}</div>}
        </Card>
      )}
      <Card title="Everything at this visit" action={list.length > 0 && <Choice label="Kind" value={show} onChange={setShow} options={[['', `All ${list.length}`], ...Object.entries(KINDS).filter(([k]) => many(k)).map(([k, label]) => [k, `${label === 'Medicine' ? 'Medicines' : `${label}s`} ${many(k)}`])]} />}>
        <MiniTable rows={rows} empty="No medicine and no procedure yet." columns={[
          { label: 'What', render: t => <Two top={<strong>{t.name}</strong>} bottom={[t.dose, t.route, t.quantity > 1 && plural(t.quantity, 'piece')].filter(Boolean).join(', ')} /> },
          { label: 'Kind', nowrap: true, render: t => KINDS[t.kind] }, { label: 'Ordered', nowrap: true, render: t => <Two top={fmtShort(t.recordedAt)} bottom={t.recordedBy} /> },
          { label: 'State', nowrap: true, render: t => <Badge tone={STATE[t.status][1]}>{STATE[t.status][0]}</Badge> }, { label: 'Done', nowrap: true, render: t => (t.doneAt ? <Two top={fmtShort(t.doneAt)} bottom={t.doneBy} /> : '—') },
          { label: 'Effect or remark', render: t => [t.result, t.instructions].filter(Boolean).join('. ') || '—' },
        ]} />
      </Card>
      {adding && <OrderDialog allergies={allergies} busy={busy} run={run} onClose={() => setAdding(false)} />}
      {stopping && <FormDialog title={`Cancel ${stopping.name}?`} width={460} columns={1} busy={busy} submitTone="danger" submitLabel="Cancel this order" onClose={() => setStopping(null)} onSubmit={body => run('post', `treatments/${stopping.id}/cancel`, body, `${stopping.name} is cancelled`)} fields={[{ name: 'reason', label: 'Reason', required: true, maxLength: 500, placeholder: 'e.g. not needed any more, allergy' }]} />}
    </div>
  );
}

/** Something was given or done: when, by whom, and what it did. */
export function DoneDialog({ treatment: t, allergies, busy, run, onClose }) {
  const { user } = useAuth(), medicine = t.kind !== 'PROCEDURE';
  return (
    <FormDialog title={what(t)} sub={[t.route, t.instructions].filter(Boolean).join(', ') || undefined} width={500} columns={2} busy={busy} submitTone="primary" submitLabel={medicine ? 'Record as given' : 'Record as done'} onClose={onClose} initial={{ doneAt: isoMinute(), doneBy: nameOf(user) }}
      onSubmit={body => run('post', `treatments/${t.id}/done`, body, `${t.name}: ${medicine ? 'given' : 'done'}`)}
      fields={[
        ...(medicine ? [allergyField(allergies, 'give this medicine', () => clash(allergies, t.name, t.medicine?.genericName))] : []),
        { name: 'doneAt', label: medicine ? 'Given at' : 'Done at', type: 'datetime', required: true, max: soon }, { name: 'doneBy', label: 'By', required: true, maxLength: 100 },
        { name: 'result', label: medicine ? 'Effect, if seen already' : 'Finding or remark', type: 'textarea', rows: 2, maxLength: 500 },
      ]} />
  );
}

function OrderDialog({ allergies, busy, run, onClose }) {
  const { user } = useAuth(), stock = useLoad('/medicines/active'), prices = useLoad('/services/active'), medicines = stock.data || [];
  const find = name => medicines.find(m => m.medicineName === name), option = m => ({ value: m.medicineName, label: m.medicineName, detail: [m.genericName, m.strength, m.dosageForm, m.stock > 0 ? `${m.stock} in stock` : 'not in stock'].filter(x => x && x !== '—').join(', ') });
  const listed = (prices.data || []).filter(s => s.serviceCategory === 'Procedure'), procedures = [...listed.map(s => ({ value: s.serviceName, label: s.serviceName, detail: Number(s.sellingPrice) > 0 ? `${money(s.sellingPrice)} on the price list` : 'On the price list' })), ...PROCEDURES.map(name => ({ value: name, label: name }))];
  const names = { MEDICINE: medicines.filter(m => !isFluid(m)).map(option), FLUID: medicines.filter(isFluid).map(option), PROCEDURE: procedures };
  const send = body => run('post', 'treatments', { ...body, medicineId: body.kind === 'PROCEDURE' ? null : find(body.name)?.id }, `${body.name}: ${body.done ? 'recorded' : 'ordered'}`);
  return (
    <FormDialog title="New order" sub="It stands on the board until somebody has carried it out." width={660} columns={2} busy={busy} submitTone="primary" submitLabel={v => (v.done === true ? 'Record' : 'Order')} onClose={onClose} onSubmit={send}
      initial={{ kind: 'MEDICINE', route: 'Into the vein', quantity: 1, doneAt: isoMinute(), doneBy: nameOf(user) }}
      change={(v, name) => (name === 'kind' ? { name: '', dose: '', route: v.kind === 'PROCEDURE' ? '' : 'Into the vein' } : name === 'name' && v.kind === 'MEDICINE' && find(v.name) ? { dose: find(v.name).strength?.replace(/^—$/, '') ?? '', ...(/tablet|capsule|syrup|suspension/i.test(find(v.name).dosageForm) && { route: 'Oral' }), ...(/inhaler/i.test(find(v.name).dosageForm) && { route: 'Inhalation' }) } : null)}
      fields={[
        { name: 'kind', label: 'Kind', type: 'choice', required: true, options: Object.entries(KINDS).map(([value, label]) => ({ value, label })) },
        { name: 'name', label: v => KINDS[v.kind] ?? 'Name', type: 'combo', free: true, required: true, span: 'all', options: v => names[v.kind] ?? [], placeholder: 'Type the name' },
        allergyField(allergies, 'order this medicine', v => v.kind !== 'PROCEDURE' && clash(allergies, v.name, find(v.name)?.genericName)),
        { name: 'dose', label: v => (v.kind === 'FLUID' ? 'Amount' : 'Dose'), required: true, maxLength: 60, placeholder: 'e.g. 1 g', show: v => v.kind !== 'PROCEDURE' }, { name: 'route', label: 'Way', type: 'select', required: true, options: ROUTES, show: v => v.kind !== 'PROCEDURE' },
        { name: 'quantity', label: v => (v.kind === 'PROCEDURE' ? 'How many times' : 'Pieces for the bill'), type: 'number', min: 1, max: 500, step: 1, required: true, hint: v => (v.kind === 'PROCEDURE' ? null : 'Tablets, ampoules or bottles') },
        { name: 'instructions', label: 'Instructions', maxLength: 500, placeholder: 'e.g. slowly over 10 minutes', span: 1 },
        { name: 'done', label: 'It is given or done already', type: 'checkbox', span: 'all' },
        { name: 'doneAt', label: 'When', type: 'datetime', required: true, max: soon, show: v => v.done }, { name: 'doneBy', label: 'By', required: true, maxLength: 100, show: v => v.done }, { name: 'result', label: 'Effect or finding', type: 'textarea', rows: 2, maxLength: 500, show: v => v.done },
      ]} />
  );
}

// ─── Fast track ──────────────────────────────────────────────────────────────

const TRACKS = {
  CHEST_PAIN: [HeartCrack, 'Chest pain that may come from the heart'], STROKE: [Brain, 'Sudden weakness, face or speech not right'], TRAUMA: [Ambulance, 'Heavy accident, several injuries'], SEPSIS: [Thermometer, 'Infection with low pressure or confusion'],
};
const minutesText = n => span(new Date(0), new Date(n * 60000));
/** What became of a step: [words, tone] */
export const stepState = s => (s.at ? (s.late ? [`${minutesText(s.took - s.minutes)} too late`, 'red'] : ['In time', 'green']) : s.late ? [`${minutesText(-s.left)} too late`, 'red'] : [`${minutesText(Math.max(0, s.left))} left`, s.left <= 10 ? 'orange' : 'gray']);

export function FastTrack({ er, edit, mayWrite, busy, run, now }) {
  const v = er.visit, track = trackOf(er, now), [timing, setTiming] = useState(null), [ending, setEnding] = useState(false);
  // The last step often happens after the patient has left, so one more day is allowed
  const may = edit || (!!track && mayWrite && v.closedAt && now - new Date(v.closedAt) < 24 * 3600000);
  if (!track) return !edit ? <Card><Empty>No fast track was started at this visit.</Empty></Card> : (
    <Card title="Where minutes count" sub="Starts a clock with the steps of this illness. The doctors are told at once.">
      <div className="track-start">
        {er.pathways.map(p => { const [Icon, about] = TRACKS[p.key] ?? [Ambulance]; return <button key={p.key} type="button" disabled={busy} onClick={() => run('post', 'pathway', { pathway: p.key }, `Fast track started: ${p.name.toLowerCase()}`)}><span className="face" aria-hidden="true"><Icon size={19} /></span><span><strong>{p.name}</strong><span className="second">{about}. {plural(p.steps.length, 'step')}, the last one within {minutesText(p.steps.at(-1).minutes)}</span></span></button>; })}
      </div>
    </Card>
  );
  const step = (s, more, message) => run('post', 'pathway/step', { step: s.key, ...more }, message), done = track.steps.filter(s => s.at), good = done.filter(s => !s.late).length;
  return (
    <div className="gaps">
      <Card title={`${track.name}, ${done.length} of ${track.steps.length} steps done`} sub={`The clock runs from the arrival at ${fmtTime(v.arrivedAt)}.`} action={<>{track.late.length > 0 && <Badge tone="red">{plural(track.late.length, 'step')} too late</Badge>}{!track.late.length && done.length > 0 && <Badge tone="green">{good} in time</Badge>}</>}>
        <ol className="track">
          {track.steps.map((s, i) => {
            const [text, tone] = stepState(s);
            return (
              <li key={s.key} className={s.at ? 'done' : s === track.open[0] ? 'on' : undefined}>
                <span className={`step${s.at ? ' done' : s === track.open[0] ? ' on' : ''}`}>{s.at ? <Check size={15} strokeWidth={2.6} /> : i + 1}</span>
                <span><strong>{s.name}</strong><span className="second">Within {minutesText(s.minutes)}, until {fmtTime(s.due)}{s.at && `. Done at ${fmtTime(s.at)}, after ${minutesText(s.took)}`}</span></span>
                <Badge tone={tone}>{text}</Badge>
                {may && <span className="row-acts">{s.at ? <Button small icon={Undo2} busy={busy} onClick={() => step(s, { undo: true }, 'Step taken back')} aria-label={`Take back: ${s.name}`}>Take back</Button>
                  : <><Button small onClick={() => setTiming(s)} aria-label={`Other time: ${s.name}`}>Other time</Button><Button small tone={s === track.open[0] ? 'primary' : undefined} busy={busy} onClick={() => step(s, {}, `${s.name}, ${fmtTime(new Date())}`)} aria-label={`Done now: ${s.name}`}>Done now</Button></>}</span>}
              </li>
            );
          })}
        </ol>
        {edit && <div style={{ marginTop: 14 }}><button type="button" className="link" onClick={() => setEnding(true)}>It is something else: end this fast track</button></div>}
      </Card>
      {timing && <FormDialog title={timing.name} sub={`Goal: ${fmtShort(timing.due)}`} width={400} columns={1} busy={busy} submitTone="primary" submitLabel="Save time" onClose={() => setTiming(null)} initial={{ at: isoMinute() }} onSubmit={body => step(timing, body, 'Time saved')} fields={[{ name: 'at', label: 'Done at', type: 'datetime', required: true, max: soon, hint: 'It may lie before the arrival, for example in the ambulance' }]} />}
      {ending && <Modal title={`End the fast track “${track.name}”?`} width={440} onClose={() => setEnding(false)} footer={<><Button onClick={() => setEnding(false)}>Keep it</Button><Button tone="danger" busy={busy} onClick={async () => { if (await run('post', 'pathway', { pathway: null }, 'Fast track ended')) setEnding(false); }}>End it</Button></>}><p style={{ margin: 0 }}>The steps and their times are removed from this visit. They stay in the activity list.</p></Modal>}
    </div>
  );
}

/** The running fast track on the first page of the record. */
export function TrackCard({ track, onOpen }) {
  return (
    <Card title={`Fast track: ${track.name.toLowerCase()}`} action={<button type="button" className="link" onClick={onOpen}>All steps</button>}>
      <ul className="track-line" style={{ '--n': track.steps.length }}>
        {track.steps.map(s => { const [text, tone] = stepState(s); return <li key={s.key} className={s.at ? 'done' : s.late ? 'late' : undefined}><i /><strong>{s.name}</strong><span style={{ color: tone === 'red' ? C.red : undefined }}>{s.at ? `after ${minutesText(s.took)}` : text}</span></li>; })}
      </ul>
    </Card>
  );
}

// ─── Notes ───────────────────────────────────────────────────────────────────

export function Notes({ er, edit, busy, run }) {
  const { user } = useAuth(), [wanted, setKind] = useState(''), list = er.notes, kinds = [...new Set(list.map(n => n.kind))], kind = kinds.includes(wanted) ? wanted : '', shown = list.filter(n => !kind || n.kind === kind);
  const notes = (
    <Card title="Notes" action={kinds.length > 1 && <Choice label="Kind of note" value={kind} onChange={setKind} options={[['', `All ${list.length}`], ...kinds.map(k => [k, NOTES[k]])]} />}>
      {!shown.length && <Empty>No note yet.</Empty>}
      {shown.map((n, i) => (
        <div key={n.id} style={{ padding: '12px 0', borderTop: i ? `1px solid ${C.line}` : 0 }}>
          <div className="pair" style={{ padding: 0, alignItems: 'center' }}><span><strong>{n.recordedBy}</strong> <span className="aside">{fmtWhen(n.recordedAt)}</span></span><Badge>{NOTES[n.kind]}</Badge></div>
          <p style={{ margin: '4px 0 0', whiteSpace: 'pre-line' }}>{n.text}</p>
        </div>
      ))}
    </Card>
  );
  if (!edit) return notes;
  return (
    <div className="two" style={{ alignItems: 'start' }}>
      {notes}
      <Card title="New note">
        <Form draftKey="note" columns={1} busy={busy} submitTone="primary" submitLabel="Save note" initial={{ kind: user?.role === 'NURSE' ? 'NURSING' : 'PROGRESS' }} onSubmit={body => run('post', 'notes', body, 'Note saved')}
          fields={[{ name: 'kind', label: 'Kind', type: 'choice', required: true, options: Object.entries(NOTES).map(([value, label]) => ({ value, label })) }, { name: 'text', label: 'Note', type: 'textarea', rows: 6, required: true }]} />
      </Card>
    </div>
  );
}
