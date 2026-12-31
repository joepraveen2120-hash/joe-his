// One step of an operation: its records, a form for a new one, and changing, cancelling or deleting one. What is asked and shown stands in steps.js.
import { useMemo, useState } from 'react';
import { Ban, Check, Minus, Pencil, Trash2 } from 'lucide-react';
import { C, grid } from '../../components/module/theme';
import { Badge, Button, Card, Facts, Fold, MiniTable, Modal, Note, Two } from '../../components/module/ui';
import Form, { Fields, FormDialog } from '../../components/module/Form';
import { AiDraft } from '../../components/module/Ai';
import { SignCharts } from '../../components/module/care';
import { intoView, useLoad, useSave } from '../../components/module/hooks';
import { degrees, fmtShort, money, words } from '../../components/module/format';
import { fromWard, wardSigns } from '../../components/module/vitals';
import { Records } from '../ipd/WardCare';
import { AWAKE, BLEEDING, usedBy } from './steps';
import { RoomChoice } from './Rooms';
import { dayAfter } from './roomTimes';

const OWN = ['id', 'admission', 'active', 'createdDate', 'createdBy', 'modifiedDate', 'modifiedBy'];
/** Everything that a record holds. The server replaces all of it on every change, so a change always sends the rest along. */
export const whole = r => Object.fromEntries(Object.entries(r).filter(([key]) => !OWN.includes(key)));

/** Points with a tick for each one that is done. groups: [title, [[name, label]], when] */
export function Checks({ r, groups }) {
  return (
    <div style={{ ...grid('repeat(auto-fit, minmax(210px, 1fr))', '18px 26px'), alignItems: 'start' }}>
      {groups.map(([title, points, when]) => (
        <div key={title} className={groups.length > 1 ? 'points' : 'points alone'}>
          <h4>{title}<span>{points.filter(([name]) => r[name]).length} of {points.length}</span></h4>
          {when && <p>{when}</p>}
          <ul>{points.map(([name, label]) => <li key={name} className={r[name] ? 'on' : undefined}>{r[name] ? <Check size={16} strokeWidth={2.4} aria-label="Done:" /> : <Minus size={16} aria-label="Not ticked:" />}<span>{label}</span></li>)}</ul>
        </div>
      ))}
    </div>
  );
}

const Tags = ({ list }) => list.filter(Boolean).map(([text, tone]) => <Badge key={text} tone={tone ?? 'gray'}>{text}</Badge>);

/** may: { write, edit, remove }. x: what the steps know of each other. onSaved(step, record) loads the list again. */
export default function Step({ step, x, list, may, onSaved }) {
  const { busy, save } = useSave();
  const [open, setOpen] = useState(null);  // { what: 'edit' | 'end' | 'delete', r }
  const { end } = step, close = () => setOpen(null), over = r => end?.over.includes(r[end.field]);
  const used = step.meant && usedBy(step, list, x.all('procedure'));  // they stay as they are

  // The server may ask something before it saves. ask(question) waits for the answer, which then goes along; without one nothing is saved.
  const put = async (old, full, ask) => {
    let question = null;
    const done = await save(old ? 'put' : 'post', old ? `/ot/${step.path}/${old.id}` : `/ot/${x.id}/${step.path}`, full, step.saved, data => { question = data?.question ? data : null; return !!question; });
    if (done) { onSaved(step, { ...full, id: done.id }); return done; }
    const answer = question && await ask(question);
    return answer ? put(old, { ...full, ...answer }, ask) : null;
  };
  const send = old => (body, ask) => put(old, { ...(old ? whole(old) : step.base?.(x)), ...body, ...step.send?.(body, x, old) }, ask);
  const cancel = async (r, why) => {
    const full = { ...whole(r), [end.field]: 'CANCELLED', remarks: [r.remarks, why.trim() && `Cancelled: ${why.trim()}`].filter(Boolean).join('\n') || null };
    if (await save('put', `/ot/${step.path}/${r.id}`, full, end.done)) { close(); onSaved(step, full); }
  };
  const remove = async r => { if (await save('delete', `/ot/${step.path}/${r.id}`, null, 'Deleted')) { close(); onSaved(step, null); } };

  const acts = (r, icons) => {
    const all = [
      may.edit && !(end?.final && over(r)) && ['edit', 'Edit', Pencil], may.edit && end && !over(r) && !used?.has(r.id) && ['end', 'Cancel', Ban], may.remove && step.remove && !used?.has(r.id) && ['delete', 'Delete', Trash2],
    ].filter(Boolean);
    return all.map(([what, label, icon]) => (icons
      ? <Button key={what} small square icon={icon} tone={what === 'edit' ? undefined : 'danger'} title={label} aria-label={`${label}: ${step.name(r)}`} onClick={() => setOpen({ what, r })} />
      : <Button key={what} small icon={icon} tone={what === 'edit' ? undefined : 'danger'} onClick={() => setOpen({ what, r })}>{what === 'edit' && step.again ? step.again : label}</Button>));
  };
  const line = r => <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}><Tags list={step.tags(r)} /></span>;
  const body = r => (
    <div className="gaps">
      {step.lines && <Bill lines={step.lines(r)} total={step.total(r)} />}
      {step.facts(r).some(([, value]) => value) && <Facts columns={step.wide ?? 3} items={step.facts(r)} />}
      {step.checks && <Checks r={r} groups={step.checks} />}
    </div>
  );

  return (
    <>
      <Records title={step.title} heading={step.heading ?? step.label} sub={step.about} button={step.button} may={may.write} always={step.always} shut={step.shut?.(x)} count={list.length} empty={step.empty}
        form={done => <StepForm {...{ step, x, busy }} draftKey={`theatre-${step.key}`} onSubmit={send()} onCancel={done} />}>
        {step.view === 'items' ? <Items list={list} acts={acts} /> : step.view === 'signs' ? <Readings list={list} patient={x.patient} acts={acts} /> : list.map((r, i) => {
          const buttons = acts(r);
          return i === 0
            ? <Card key={r.id} title={step.name(r)} sub={step.sub(r)} action={<span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>{line(r)}{buttons}</span>}>{body(r)}</Card>
            : <Fold key={r.id} title={step.name(r)} sub={step.sub(r)} badges={line(r)}>{body(r)}{buttons.length > 0 && <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>{buttons}</div>}</Fold>;
        })}
      </Records>
      {open?.what === 'edit' && <StepForm {...{ step, x, busy }} old={open.r} onSubmit={send(open.r)} onClose={close} />}
      {open?.what === 'end' && <End {...{ step, x, busy }} r={open.r} onClose={close} onEnd={why => cancel(open.r, why)} />}
      {open?.what === 'delete' && (
        <Modal title={`Delete ${step.name(open.r)}?`} width={460} onClose={close} footer={<><Button onClick={close}>Keep it</Button><Button tone="danger" busy={busy} onClick={() => remove(open.r)}>Delete</Button></>}>
          <p style={{ margin: 0 }}>It disappears from the record for good.</p>
        </Modal>
      )}
    </>
  );
}

/** The form of a step: on the page for a new record, in a dialog to change one. */
function StepForm({ step, x, old, draftKey, busy, onSubmit, onCancel, onClose }) {
  const start = useMemo(() => old ?? step.initial(x), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [asked, setAsked] = useState(null), ask = question => new Promise(done => setAsked({ ...question, answer: more => { setAsked(null); done(more); } }));
  const [day, setDay] = useState(step.rooms ? start.scheduledDate : null), rooms = useRooms(day, x.id);
  const known = step.rooms ? { ...x, rooms, roomPart: (values, onChange) => <RoomChoice {...{ rooms, values }} onRoom={room => onChange('otRoom', room)} /> } : x;
  const form = {
    fields: step.fields(known, old), columns: step.columns ?? 3, busy, draftKey, submitLabel: step.submit ?? (old ? 'Save changes' : 'Save'),
    onSubmit: async body => { const done = await onSubmit(body, ask); if (done) onCancel?.(); return done; },
    change: (v, name) => { asked?.answer(null); if (step.rooms && name === 'scheduledDate') setDay(v.scheduledDate); return step.change?.(v, name); },
    extra: asked && <Question {...{ asked, busy }} />,
    note: step.ai && ((values, fill) => <AiDraft names={step.ai.names} title={step.ai.title} question={v => step.ai.question(v, x)} values={values} fill={fill} />),
  };
  if (old) return <FormDialog {...form} title={step.again ? step.title : 'Change this entry'} sub={step.again ? undefined : step.name(old)} width={step.columns > 3 ? 1040 : 920} initial={old} onClose={onClose} />;
  return <Form {...form} initial={() => step.initial(x)} onCancel={onCancel} />;
}

/** The rooms on the day of a plan and on the next one, which a long operation can reach. The plans of this stay do not stand in its own way: the server asks whether the new one replaces them. */
function useRooms(day, stay) {
  const rooms = useLoad(day ? '/ot/rooms/plan' : null, day ? { from: day, to: dayAfter(day, 1) } : undefined);
  const data = useMemo(() => rooms.data && { ...rooms.data, day, uses: rooms.data.uses.filter(u => u.admissionId !== stay) }, [rooms.data]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...rooms, data: data?.day === day ? data : null };
}

/** Stands above the button until it is answered or something in the form is changed. */
function Question({ asked, busy }) {
  const [label, more, text] = asked.question === 'moves' ? ['Move it to the new time', { replaces: asked.plan }, 'If the patient needs a second operation, save a request for it first.'] : ['Plan it all the same', { sure: true }];
  return (
    <div role="alert" ref={intoView} style={{ marginTop: 18, scrollMarginBottom: 80 }}>
      <Note tone="orange" style={{ margin: 0 }}>
        <strong style={{ display: 'block' }}>{asked.message}</strong>{text}
        <div style={{ marginTop: 10 }}><Button small busy={busy} onClick={() => asked.answer(more)}>{label}</Button></div>
      </Note>
    </div>
  );
}

const WHY = [{ name: 'why', label: 'Reason', type: 'textarea', rows: 2 }];
function End({ step, x, r, busy, onClose, onEnd }) {
  const [why, setWhy] = useState(''), also = step.end.also?.(x);
  return (
    <Modal title={`Cancel this ${step.end.what}?`} sub={step.name(r)} width={480} onClose={onClose} footer={<><Button onClick={onClose}>Keep it</Button><Button tone="danger" busy={busy} onClick={() => onEnd(why)}>Cancel the {step.end.what}</Button></>}>
      <p style={{ margin: '0 0 14px' }}>It stays in the record with all its details, marked as cancelled.{also && ` ${also}`}</p>
      <Fields columns={1} fields={WHY} values={{ why }} onChange={(_, value) => setWhy(value)} />
    </Modal>
  );
}

const Bill = ({ lines, total }) => (
  <dl className="charges">
    {lines.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{money(value)}</dd></div>)}
    <div className="sum"><dt>Together</dt><dd>{money(total)}</dd></div>
  </dl>
);

function Items({ list, acts }) {
  const priced = list.filter(i => i.totalCost), sum = priced.reduce((all, i) => all + i.totalCost, 0);
  return (
    <Card title="Used in this operation" sub={priced.length ? `${money(sum)} together${priced.length < list.length ? `, ${list.length - priced.length} without a price` : ''}` : undefined}>
      <MiniTable rows={list} columns={[
        { label: 'Item', render: i => <Two top={<strong>{i.itemName || 'Not named'}</strong>} bottom={i.manufacturer} /> }, { label: 'Kind', render: i => <Badge tone={i.itemType === 'IMPLANT' ? 'blue' : 'gray'}>{words(i.itemType)}</Badge> },
        { label: 'Batch', nowrap: true, render: i => <Two top={i.batchNumber} bottom={i.serialNumber} /> }, { label: 'Quantity', nowrap: true, render: i => [i.quantity, i.unit?.toLowerCase()].filter(Boolean).join(' ') || '—' },
        { label: 'Price', align: 'right', nowrap: true, render: i => money(i.totalCost ?? i.unitCost) }, { label: 'Put in', render: i => <Two top={i.implantSite} bottom={i.implantedBy} /> }, { label: '', align: 'right', nowrap: true, render: i => <span style={{ display: 'inline-flex', gap: 6 }}>{acts(i, true)}</span> },
      ]} />
      {list.some(i => i.remarks) && <Facts columns={1} items={list.filter(i => i.remarks).map(i => [i.itemName, i.remarks])} />}
    </Card>
  );
}

/** Aldrete: nine or ten points are needed to leave the recovery room. */
const Score = ({ value }) => (value === null || value === undefined ? '—' : <Badge tone={value >= 9 ? 'green' : 'orange'}>{value} of 10</Badge>);

function Readings({ list, patient, acts }) {
  const signs = useMemo(() => wardSigns(patient), [patient]), rows = useMemo(() => list.map(fromWard), [list]);
  return (
    <>
      {rows.length > 1 && <SignCharts list={rows} signs={signs} about="green: usual values at this age" />}
      <Card title="All readings">
        <MiniTable rows={list} columns={[
          { label: 'Time', nowrap: true, render: r => <Two top={fmtShort(r.recordedAt)} bottom={r.recordedBy} /> }, { label: 'Aldrete', nowrap: true, render: r => <Score value={r.aldretteScore} /> }, { label: 'Awake', render: r => <Two top={AWAKE[r.consciousness] ?? words(r.consciousness)} bottom={r.remarks} /> },
          { label: 'Pressure', align: 'right', render: r => fromWard(r).bloodPressure ?? '—' }, { label: 'Pulse', align: 'right', render: r => r.pulse ?? '—' }, { label: 'Oxygen', align: 'right', render: r => (r.spo2 ? `${r.spo2}%` : '—') }, { label: 'Breaths', align: 'right', render: r => r.respiratoryRate ?? '—' },
          { label: 'Temp.', align: 'right', render: r => degrees(r.temperature) ?? '—' }, { label: 'Pain', align: 'right', render: r => r.painScore ?? '—' }, { label: 'Bleeding, drain', render: r => <Two top={<span style={{ color: ['MODERATE', 'SEVERE'].includes(r.bleeding) ? C.red : undefined }}>{BLEEDING[r.bleeding] ?? '—'}</span>} bottom={r.drainStatus} /> },
          { label: '', align: 'right', nowrap: true, render: r => <span style={{ display: 'inline-flex', gap: 6 }}>{acts(r, true)}</span> },
        ]} />
      </Card>
    </>
  );
}
