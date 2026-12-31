// The donors: who can give now, and the record of one donor with the check before a donation.
import { useState } from 'react';
import { Ban, CalendarClock, HandHeart, Pencil, Phone, Printer, ShieldCheck, UserX } from 'lucide-react';
import { C } from '../../components/module/theme';
import { Activity, Badge, Button, Card, Chip, DataTable, Empty, Facts, MiniTable, Modal, Note, Pick, RecordShell, StatStrip, Two } from '../../components/module/ui';
import Form, { FormDialog } from '../../components/module/Form';
import PaperList from '../../components/module/PaperList';
import { useLoad, useRecord, useSave } from '../../components/module/hooks';
import { printDocument } from '../../components/module/print';
import { SampleData } from '../../components/module/SampleData';
import { age, ageSex, daysFromNow, fmtDate, fmtShort, isoDate, matches, options, personName, plural } from '../../components/module/format';
import { isEmail, isPhone } from '../../components/module/setup';
import { DonationActs, DonationDialog } from './Donations';
import { Group } from './Transfusion';
import { callList, donorCard, donorForm, testLine } from './bloodPapers';
import { COMPONENT, DONATION, DONOR, GROUPS, KIND, QUESTIONS, UNIT, donorName } from './bloodData';

/** When this donor may come again, in words. */
const mayGive = r => (r.state === 'READY' ? 'Now' : r.state === 'EXCLUDED' ? 'Never' : fmtDate(r.mayGiveFrom));

export default function Donors({ round, search, group, onOpen, again }) {
  const list = useLoad('/blood-bank/donors', null, round), [show, setShow] = useState(''), all = (list.data || []).map(r => ({ ...r, id: r.donor.id }));
  const rows = all.filter(r => (!show || r.state === show) && (!group || r.donor.bloodGroup === group) && matches(search, donorName(r.donor), r.donor.donorNumber, r.donor.phone, r.donor.bloodGroup)), many = state => all.filter(r => r.state === state && (!group || r.donor.bloodGroup === group)).length, tile = key => ({ active: show === key, onClick: () => setShow(show === key ? '' : key) }), callable = rows.filter(r => r.state === 'READY');
  return (
    <>
      <StatStrip ready={!!list.data} items={[
        { label: 'Can give now', value: many('READY'), icon: HandHeart, ...tile('READY') }, { label: 'Have to wait after a donation', value: many('WAITS'), icon: CalendarClock, ...tile('WAITS') },
        { label: 'Sent away for now', value: many('DEFERRED'), icon: Ban, ...tile('DEFERRED') }, { label: 'Must not give', value: many('EXCLUDED'), icon: UserX, ...tile('EXCLUDED') },
      ]} />
      {show === 'READY' && callable.length > 0 && <Note icon={Phone} style={{ margin: 0 }}><span className="hint-line"><span>{plural(callable.length, 'donor')}{group && ` with ${group}`} can give now.</span><Button small icon={Printer} onClick={() => printDocument(callList(callable, group))}>Print the list to call them</Button></span></Note>}
      <DataTable loading={list.loading} error={list.error} onRetry={list.reload} rows={list.data && rows} onOpen={r => onOpen(r.id)} openLabel="Open" empty={all.length ? 'No donor matches.' : <Empty action={<SampleData onDone={again} />}>No donor is registered yet.</Empty>} columns={[
        { label: 'Donor', minWidth: 150, render: r => <Two top={<strong>{donorName(r.donor)}</strong>} bottom={ageSex(r.donor)} /> }, { label: 'Number', nowrap: true, render: r => r.donor.donorNumber },
        { label: 'Group', width: 70, render: r => <span title={r.donor.groupTested ? 'Tested here' : 'As the donor said'} style={{ opacity: r.donor.groupTested ? 1 : 0.6 }}><Group group={r.donor.bloodGroup} /></span> }, { label: 'Phone', nowrap: true, render: r => r.donor.phone },
        { label: 'Donations', align: 'right', render: r => r.donations || '—' }, { label: 'Last one', nowrap: true, render: r => fmtDate(r.lastTaken) }, { label: 'May give', nowrap: true, render: mayGive },
        { label: 'State', minWidth: 140, render: r => <Two top={<Badge tone={DONOR[r.state][1]}>{DONOR[r.state][0]}</Badge>} bottom={['DEFERRED', 'EXCLUDED'].includes(r.state) && r.donor.deferReason} /> },
      ]} />
    </>
  );
}
export const GroupPick = ({ value, onChange }) => <Pick label="Blood group" value={value} onChange={onChange} options={GROUPS} all="All groups" width={140} />;

/** A new donor, or other details of a known one. onDone(view) */
export function DonorDialog({ donor, onClose, onDone, onKnown }) {
  const { busy, save } = useSave(), [known, setKnown] = useState(null);
  const send = async (body, sure) => {
    const done = await save(donor ? 'put' : 'post', `/blood-bank/donors${donor ? `/${donor.id}` : ''}`, { ...body, sure }, donor ? 'Details saved' : data => `${donorName(data.donor)} is registered as a donor`, data => { if (data?.question === 'known') setKnown({ ...data, body }); return data?.question === 'known'; });
    if (done) { onClose(); onDone(done); }
    return done;
  };
  return (
    <Modal title={known ? 'Is it one of these?' : donor ? 'Change details' : 'New donor'} sub={donor?.donorNumber} width={760} onClose={onClose}>
      {known && (
        <>
          <Note>{known.message} Open that record, so that earlier tests are not overlooked.</Note>
          <ul className="known-list">{known.donors.map(x => <li key={x.id}><span><strong>{x.name}</strong><span className="second">{x.number}, {x.phone}</span></span><Button small tone="primary" onClick={() => { onClose(); onKnown(x.id); }}>Open this donor</Button></li>)}</ul>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}><Button onClick={() => setKnown(null)}>Back</Button><Button busy={busy} onClick={() => send(known.body, true)}>Somebody else, register as new</Button></div>
        </>
      )}
      <div hidden={!!known}>
        <Form inDialog keep columns={3} busy={busy} submitTone="primary" submitLabel={donor ? 'Save changes' : 'Register donor'} onCancel={onClose} onSubmit={body => send(body)} initial={donor}
          fields={[
            { name: 'firstName', label: 'First name', required: true, maxLength: 60 }, { name: 'lastName', label: 'Last name', maxLength: 60 }, { name: 'gender', label: 'Sex', type: 'select', required: true, options: options(['MALE', 'FEMALE', 'OTHER']) },
            { name: 'dateOfBirth', label: 'Date of birth', type: 'date', required: true, max: isoDate(), hint: v => (v.dateOfBirth && v.dateOfBirth.length === 10 ? `${age(v.dateOfBirth)}. Donors are 18 to 65 years old.` : 'Donors are 18 to 65 years old') }, { name: 'phone', label: 'Phone', required: true, maxLength: 20, check: isPhone }, { name: 'email', label: 'Email', maxLength: 100, check: isEmail },
            { name: 'bloodGroup', label: 'Blood group, if known', type: 'select', options: GROUPS, disabled: !!donor?.groupTested, hint: donor?.groupTested ? 'Tested here' : 'It is tested at every donation' }, { name: 'address', label: 'Address', maxLength: 300, span: 2 }, { name: 'note', label: 'Note', maxLength: 300, span: 'all', placeholder: 'e.g. comes only on Saturdays' },
          ]} />
      </div>
    </Modal>
  );
}

// ─── One donor ───────────────────────────────────────────────────────────────

export function DonorChart({ id, place, onBack, onUnit }) {
  const { data: d, loading, error, reload, setData, busy, run } = useRecord(`/blood-bank/donors/${id}`), [dialog, setDialog] = useState(null), x = d?.donor, open = d?.visits.find(v => ['CHECKED', 'TAKEN', 'TESTED'].includes(v.donation.status));
  const sections = !d ? [] : [{ key: 'overview', label: 'Overview' }, { key: 'check', label: 'Check for a Donation', flag: open?.donation.status === 'CHECKED' ? 'May give' : null }, { key: 'donations', label: 'Donations', count: d.visits.length }, { key: 'papers', label: 'Papers' }, { key: 'activity', label: 'Activity' }];
  const section = sections.some(s => s.key === place.section) ? place.section : 'overview', go = place.setSection, close = () => setDialog(null), send = (path, body, message) => run('post', `/blood-bank/donors/${id}/${path}`, body, message);
  const out = ['EXCLUDED', 'DEFERRED'].includes(d?.state), shown = section === 'donations' || (section === 'check' && open?.donation.status === 'CHECKED');  // the section has the same buttons
  return (
    <RecordShell backLabel="Donors" onBack={onBack} name={x && donorName(x)} short={x && `${x.firstName[0]}${x.lastName?.[0] ?? ''}`.toUpperCase()} about={x?.donorNumber} sections={sections} section={section} onSection={go} loading={loading && !d} error={error} onRetry={reload}
      chips={d && <><Badge tone={DONOR[d.state][1]}>{DONOR[d.state][0]}</Badge>{out && <Chip tone={DONOR[d.state][1]}>{x.deferReason}</Chip>}{open && <Chip tone="blue">{open.donation.donationNumber}: {DONATION[open.donation.status][0].toLowerCase()}</Chip>}</>}
      facts={x ? [['Age', ageSex(x)], ['Blood group', x.bloodGroup && `${x.bloodGroup}${x.groupTested ? '' : ', as told'}`], ['Phone', x.phone], ['Donations', d.donations], ['Last one', d.lastTaken && fmtDate(d.lastTaken)], ['May give', mayGive(d)]] : []}
      actions={d && (
        <>
          <Button icon={Pencil} onClick={() => setDialog({ kind: 'edit' })}>Change details</Button>
          {out ? <Button icon={ShieldCheck} onClick={() => setDialog({ kind: 'allow' })}>Allow again</Button> : <Button tone="danger" icon={Ban} onClick={() => setDialog({ kind: 'defer' })}>Send away</Button>}
          {open ? !shown && <DonationActs entry={open} onDo={setDialog} /> : d.state === 'READY' && section !== 'check' && <Button tone="primary" icon={HandHeart} onClick={() => go('check')}>Check for a donation</Button>}
        </>
      )}>
      {d && (
        <>
          {section === 'overview' && <Overview d={d} go={go} onUnit={onUnit} />}
          {section === 'check' && <Check d={d} open={open} busy={busy} send={send} onDo={setDialog} />}
          {section === 'donations' && <Visits list={d.visits} onDo={setDialog} onUnit={onUnit} />}
          {section === 'papers' && <PaperList list={[{ key: 'card', name: 'Donor card', about: 'Group and donations, for the donor', doc: () => donorCard(d) }, d.state !== 'EXCLUDED' && { key: 'form', name: 'Questions and consent', about: 'The donor fills it in and signs it before the donation', doc: () => donorForm(d) }].filter(Boolean)} />}
          {section === 'activity' && <Card title="Activity"><Activity entries={d.timeline} /></Card>}
        </>
      )}
      {dialog?.kind === 'edit' && <DonorDialog donor={x} onClose={close} onDone={setData} />}
      {dialog?.kind === 'defer' && <FormDialog title="Send this donor away" width={480} columns={1} busy={busy} onClose={close} submitTone="danger" submitLabel="Save" initial={{ until: daysFromNow(30) }} onSubmit={body => send('defer', body, body.never ? 'This donor must not give blood any more' : `May come again on ${fmtDate(body.until)}`)}
        fields={[{ name: 'reason', label: 'Reason', required: true, maxLength: 300 }, { name: 'never', type: 'checkbox', label: 'For ever' }, { name: 'until', label: 'May come again on', type: 'date', required: true, min: daysFromNow(1), show: v => !v.never }]} />}
      {dialog?.kind === 'allow' && <FormDialog title="May this donor give again?" sub={x.deferReason} width={480} columns={1} busy={busy} onClose={close} submitTone="primary" submitLabel="Allow" onSubmit={body => send('allow', body, 'This donor may give blood again')} fields={[{ name: 'reason', label: 'Why the reason does not count any more', required: true, maxLength: 300 }]} />}
      {['take', 'tests', 'release', 'reject', 'stop'].includes(dialog?.kind) && <DonationDialog {...dialog} onClose={close} onDone={reload} />}
    </RecordShell>
  );
}

function Overview({ d, go, onUnit }) {
  const x = d.donor, last = d.visits.find(v => v.donation.takenAt);
  return (
    <div className="two" style={{ alignItems: 'start' }}>
      <div className="gaps">
        <Visits list={d.visits.slice(0, 5)} onUnit={onUnit} action={d.visits.length > 5 && <button type="button" className="link" onClick={() => go('donations')}>All {d.visits.length}</button>} />
      </div>
      <div className="gaps">
        <Card title="Can this donor give?">
          <Facts items={[
            ['State', DONOR[d.state][0]], ['May give', mayGive(d)], ['Reason', ['DEFERRED', 'EXCLUDED'].includes(d.state) ? x.deferReason : d.state === 'WAITS' ? `${d.waitDays} days have to pass between two donations` : null, true],
            ['Last haemoglobin', last && `${last.donation.haemoglobin} g/dL`], ['Last weight', last && `${last.donation.weight} kg`],
          ]} />
        </Card>
        <Card title="Details"><Facts items={[['Date of birth', fmtDate(x.dateOfBirth)], ['Sex', x.gender[0] + x.gender.slice(1).toLowerCase()], ['Phone', x.phone], ['Email', x.email], ['Address', x.address, true], ['Note', x.note, true]]} /></Card>
      </div>
    </div>
  );
}

const Visits = ({ list, onDo, onUnit, action }) => (
  <Card title="Donations" action={action}>
    <MiniTable rows={list} rowKey={v => v.donation.id} empty="This donor has not given blood here yet." columns={[
      { label: 'Donation', nowrap: true, render: ({ donation: v }) => <Two top={<strong>{v.donationNumber}</strong>} bottom={fmtShort(v.takenAt ?? v.checkedAt)} /> }, { label: 'Kind', render: ({ donation: v }) => <Two top={KIND[v.kind]} bottom={v.forPatient && personName(v.forPatient)} /> },
      { label: 'Haemoglobin', align: 'right', nowrap: true, render: ({ donation: v }) => <span style={{ color: v.haemoglobin < 12.5 ? C.red : undefined }}>{v.haemoglobin}</span> },
      { label: 'State', render: ({ donation: v }) => <Two top={<Badge tone={DONATION[v.status][1]}>{DONATION[v.status][0]}</Badge>} bottom={v.refuseReason || v.rejectReason || testLine(v)} /> },
      { label: 'Units', render: ({ units }) => (units.length ? units.map(u => <button key={u.id} type="button" className="link" style={{ display: 'block', fontWeight: 500, fontSize: 14 }} onClick={() => onUnit(u.id)}>{COMPONENT[u.component]}: {UNIT[u.status][0].toLowerCase()}</button>) : '—') },
      ...(onDo ? [{ label: '', align: 'right', render: v => <span className="row-acts">{['TAKEN', 'TESTED'].includes(v.donation.status) && <Button small tone="danger" onClick={() => onDo({ kind: 'reject', entry: v })} aria-label={`Throw away ${v.donation.donationNumber}`}>Throw away</Button>}<DonationActs entry={v} onDo={onDo} small /></span> }] : []),
    ]} />
  </Card>
);

const number = (name, label, unit, min, max, hint, step = 1) => ({ name, label, unit, type: 'number', min, max, step, required: true, hint, check: v => (step === 1 && !Number.isInteger(Number(v)) ? 'Enter a whole number' : null) });

/** The questions and measurements before the bag. The server compares them with the limits. */
function Check({ d, open, busy, send, onDo }) {
  const x = d.donor, last = d.visits[0]?.donation;
  if (open?.donation.status === 'CHECKED') {
    const v = open.donation;
    return (
      <Card title="May give blood" sub={`Checked ${fmtShort(v.checkedAt)} by ${v.checkedBy}`} action={<span className="row-acts"><DonationActs entry={open} onDo={onDo} /></span>}>
        <Facts columns={4} items={[['Weight', `${v.weight} kg`], ['Haemoglobin', `${v.haemoglobin} g/dL`], ['Blood pressure', `${v.systolic}/${v.diastolic}`], ['Pulse', v.pulse], ['Temperature', `${v.temperature} °C`], ['Kind', KIND[v.kind]], ['For', v.forPatient && personName(v.forPatient)], ['Largest bag', v.weight >= 55 ? '450 mL' : '350 mL']]} />
      </Card>
    );
  }
  if (d.state !== 'READY') return <Card><Empty>{d.state === 'EXCLUDED' ? 'This donor must not give blood any more' : `This donor may give again on ${fmtDate(d.mayGiveFrom)}`}{d.donor.deferReason && d.state !== 'WAITS' && `: ${d.donor.deferReason}`}.</Empty></Card>;
  if (open) return <Card><Empty>The last bag ({open.donation.donationNumber}) is not finished yet: {DONATION[open.donation.status][0].toLowerCase()}.</Empty></Card>;
  const submit = body => {
    const answers = d.questions.filter(q => body[`q_${q.key}`]).map(q => q.key), rest = Object.fromEntries(Object.entries(body).filter(([k]) => !k.startsWith('q_')));
    return send('check', { ...rest, answers }, data => (data.visits[0].donation.status === 'CHECKED' ? `${donorName(x)} may give blood` : `Not today: ${data.visits[0].donation.refuseReason}`));
  };
  return (
    <div className="two" style={{ alignItems: 'start' }}>
      <Card title="Check before the donation" sub="Ask every question. Tick what applies to the donor." action={<Button small icon={Printer} onClick={() => printDocument(donorForm(d))}>Questions on paper</Button>}>
        <Form draftKey="check" columns={3} busy={busy} submitTone="primary" submitIcon={HandHeart} submitLabel="Compare with the limits" initial={{ kind: 'VOLUNTARY' }} onSubmit={submit}
          fields={[
            ...Object.entries(QUESTIONS).flatMap(([part, label]) => [{ type: 'heading', label }, ...d.questions.filter(q => q.part === part).map(q => ({ name: `q_${q.key}`, type: 'checkbox', span: 'all', label: q.text }))]),
            { name: 'asked', type: 'checkbox', required: true, span: 'all', label: <strong>Every question was asked. What is not ticked does not apply.</strong> },
            { type: 'heading', label: 'Measured today' },
            number('weight', 'Weight', 'kg', 25, 250, 'At least 45 kg', 0.1), number('haemoglobin', 'Haemoglobin', 'g/dL', 3, 25, 'At least 12.5', 0.1), number('temperature', 'Temperature', '°C', 34, 42, 'Up to 37', 0.1),
            number('systolic', 'Upper pressure', 'mmHg', 50, 260, '100 to 140'), number('diastolic', 'Lower pressure', 'mmHg', 30, 160, '60 to 90'), number('pulse', 'Pulse', '/min', 30, 220, '60 to 100'),
            { type: 'heading', label: 'This donation' }, { name: 'kind', label: 'Kind', type: 'choice', required: true, options: Object.entries(KIND).map(([value, label]) => ({ value, label })) }, { name: 'patientId', label: 'Patient', type: 'patient', numeric: true, span: 'all', show: v => v.kind === 'REPLACEMENT' },
          ]} />
      </Card>
      <div className="gaps">
        {last && <Card title="Last check" sub={fmtShort(last.checkedAt)}><Facts items={[['Weight', `${last.weight} kg`], ['Haemoglobin', `${last.haemoglobin} g/dL`], ['Blood pressure', `${last.systolic}/${last.diastolic}`], ['Pulse', last.pulse], ['Result', last.refuseReason || DONATION[last.status][0], true]]} /></Card>}
        <Card title="Good to know"><ul className="hints">{['The donor signs the consent on paper before the blood is taken.', 'Everything in the limits: the bag can be taken at once.', 'Something outside: the donor is sent away, and the day to come again is worked out from the answer.', 'After the donation: 15 minutes of rest, something to drink, no heavy work today.', `The next donation is possible after ${d.waitDays} days.`, 'The limits are modelled on the Indian guideline of 2017 for choosing donors. The doctor of the blood bank decides.'].map(t => <li key={t}>{t}</li>)}</ul></Card>
      </div>
    </div>
  );
}
