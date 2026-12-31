// One request for blood: sample, group, cross-match, out of the bank, transfusion.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ban, ClipboardCheck, Droplet, FlaskConical, FolderHeart, PackageCheck, ShieldAlert, Siren, Tag, TestTube, TriangleAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Activity, Badge, Button, Card, Chip, Empty, Facts, MiniTable, Note, RecordShell, Two, WorkflowCard } from '../../components/module/ui';
import Form, { FormDialog } from '../../components/module/Form';
import Columns from '../../components/module/Columns';
import { useSure } from '../../components/module/sure';
import { useNow, useRecord } from '../../components/module/hooks';
import { doctorName, fmtDate, fmtDateTime, fmtShort, fmtWhen, isoMinute, plural, span, toDate } from '../../components/module/format';
import PaperList from '../../components/module/PaperList';
import { TubeButton, TubeNote } from './AskDialog';
import { CloseDialog } from './PatientBlood';
import Transfusion, { Group, second } from './Transfusion';
import { bagLabels, requestPapers } from './bloodPapers';
import { COMPONENT, CROSSMATCH, GROUPS, MATCH, RESULT, STEP, URGENCY, amount, endOf, givenOf, hasCells, isOpen, placeOf } from './bloodData';

const groups = GROUPS.map(g => ({ value: g, label: g })), soon = () => isoMinute(new Date(Date.now() + 4 * 60000)), upper = text => text[0].toUpperCase() + text.slice(1);
const ended = (until, now) => !!until && toDate(until).getTime() < now;

export default function RequestChart({ id, place }) {
  const { hasPermission } = useAuth(), navigate = useNavigate(), now = useNow(), { data: d, loading, error, reload, busy, run: change } = useRecord(`/blood-bank/requests/${id}`), [dialog, setDialog] = useState(null);
  const run = (method, path, body, message, refused) => change(method, `/blood-bank/requests/${id}/${path}`, body, message, refused);
  const r = d?.request, open = !!r && isOpen(r), bank = hasPermission('BLOODBANK_EDIT'), may = hasPermission('BLOODBANK_CREATE'), edit = bank && open;
  useEffect(() => { if (!open) return undefined; const timer = setInterval(reload, 60000); return () => clearInterval(timer); }, [open, reload]);

  const go = place.setSection, out = d ? d.matches.filter(m => ['ISSUED', 'RUNNING'].includes(m.status)).length : 0, old = !!d && open && !!r.sampleReceivedAt && ended(d.sampleUntil, now);
  const kept = d?.matches.filter(m => m.status === 'RESERVED') ?? [];
  const sections = !d ? [] : [
    { key: 'overview', label: 'Overview' },
    { key: 'sample', label: 'Sample and Group', hidden: !bank, flag: r.groupedAt && !old ? true : open ? 'Open' : null },
    { key: 'units', label: hasCells(r.component) ? 'Cross-Match and Units' : 'Units', hidden: !bank, flag: d.missing === 0 ? true : open && r.groupedAt ? `${d.missing} missing` : null },
    { key: 'transfusion', label: 'Transfusion', flag: out ? `${out} in the ward` : d.given >= r.units ? true : null },
    { key: 'papers', label: 'Papers' }, { key: 'activity', label: 'Activity' },
  ];
  const section = sections.some(s => s.key === place.section && !s.hidden) ? place.section : 'overview';
  const next = !edit ? (out && may ? { text: 'Transfusion', icon: Droplet, to: 'transfusion' } : null) : {
    SAMPLE: { text: 'Receive sample', icon: TestTube, to: 'sample' }, GROUP: { text: 'Enter group', icon: FlaskConical, to: 'sample' }, MATCH: { text: hasCells(r.component) ? 'Cross-match' : 'Choose units', icon: ClipboardCheck, to: 'units' },
    READY: { text: 'Hand out', icon: PackageCheck, run: () => setDialog('issue') }, ISSUED: { text: 'Transfusion', icon: Droplet, to: 'transfusion' }, RUNNING: { text: 'Transfusion', icon: Droplet, to: 'transfusion' },
  }[d.step];
  const common = { d, r, edit, bank, may, busy, run, go, now, old, onDialog: setDialog };

  return (
    <RecordShell backLabel="Blood Bank" onBack={place.close} patient={r?.patient} about={r?.requestNumber} sections={sections} section={section} onSection={go} loading={loading && !d} error={error} onRetry={reload}
      chips={d && (
        <>
          <Badge tone={STEP[d.step][1]}>{STEP[d.step][0]}</Badge>
          {r.urgency !== 'ROUTINE' && <Chip tone={URGENCY[r.urgency][1]} icon={r.urgency === 'EMERGENCY' ? Siren : undefined}>{URGENCY[r.urgency][0]}</Chip>}
          {d.late && <Chip tone="red">Late, needed {fmtWhen(r.neededAt)}</Chip>}
          {r.antibodies === 'POSITIVE' && <Chip tone="orange" icon={ShieldAlert}>Antibodies: {r.antibodyNote}</Chip>}
          {d.matchLater && <Chip tone="orange">Cross-match to be done afterwards</Chip>}
          {d.reaction && <Chip tone="red" icon={TriangleAlert}>Transfusion reaction</Chip>}
        </>
      )}
      facts={r ? [['Asked for', upper(amount(r))], ['Needed', fmtWhen(r.neededAt)], ['Where', placeOf(r)], ['Doctor', r.doctor && doctorName(r.doctor)]] : []}
      actions={d && (
        <>
          {hasPermission('EMR_VIEW') && <Button icon={FolderHeart} onClick={() => navigate(`/emr?id=${r.patient.id}&section=blood`)}>Clinical record</Button>}
          {open && may && !out && <Button icon={Ban} tone="danger" onClick={() => setDialog('close')}>{givenOf(d).length ? 'End request' : 'Cancel request'}</Button>}
          {next && next.to !== section && <Button tone="primary" icon={next.icon} busy={busy} onClick={next.run ?? (() => go(next.to))}>{next.text}</Button>}
        </>
      )}>
      {d && (
        <>
          {section === 'overview' && <Overview {...common} open={x => place.open(x)} />}
          {section === 'sample' && <Sample {...common} />}
          {section === 'units' && <Units {...common} kept={kept} />}
          {section === 'transfusion' && <Card title="Transfusion" sub="Two people compare the patient, the wrist band and the bag. After 15 minutes the first look, then every hour."><Transfusion d={d} run={run} busy={busy} may={may} bank={bank} now={now} /></Card>}
          {section === 'papers' && <PaperList title="Papers of this request" list={requestPapers(d)} />}
          {section === 'activity' && <Card title="Activity"><Activity entries={d.timeline} /></Card>}
        </>
      )}
      {dialog === 'issue' && <IssueDialog {...common} kept={kept} onClose={() => setDialog(null)} />}
      {dialog === 'atOnce' && <AtOnceDialog {...common} onClose={() => setDialog(null)} />}
      {dialog === 'close' && <CloseDialog d={d} run={run} busy={busy} onClose={() => setDialog(null)} />}
    </RecordShell>
  );
}

// ─── Overview ────────────────────────────────────────────────────────────────

function Overview({ d, r, bank, go, open, edit, may, old }) {
  const cells = hasCells(r.component), link = to => (bank ? () => go(to) : undefined), given = givenOf(d), out = d.matches.filter(m => ['ISSUED', 'RUNNING', 'GIVEN'].includes(m.status)).length, over = !isOpen(r);
  const count = n => `${n} of ${r.units}`;
  return (
    <Columns
      left={[
        <WorkflowCard key="steps" title="From the request to the patient" steps={[
          { label: 'Sample', detail: old ? 'Too old for a new cross-match, ask for a new one' : r.sampleReceivedAt ? `Taken by ${r.sampleTakenBy}, ${fmtShort(r.sampleTakenAt)}` : 'Not here yet', done: !!r.sampleReceivedAt && !old, go: link('sample') },
          { label: 'Blood group and antibodies', detail: r.groupedAt ? `${r.bloodGroup}, ${r.antibodies === 'POSITIVE' ? r.antibodyNote : 'no antibodies'}` : 'Tested twice: on the cells and in the serum', done: !!r.groupedAt, go: link('sample') },
          { label: cells ? 'Cross-match' : 'Units chosen', detail: `${count(r.units - d.missing)} units`, done: d.missing === 0, go: link('units') },
          { label: 'Handed out', detail: `${count(out)} units`, done: out >= r.units || (over && out > 0), go: link('units') },
          { label: 'Transfusion', detail: `${count(given.filter(m => m.status === 'GIVEN').length)} units given${given.some(m => m.status === 'RUNNING') ? ', one runs now' : ''}`, done: d.given >= r.units || (over && d.given > 0), go: () => go('transfusion') },
        ]} />,
      ]}
      right={[
        <Card key="request" title="Request" action={d.step === 'SAMPLE' && (edit || may) && <TubeButton small request={r} />}>
          <Facts items={[
            ['What', COMPONENT[r.component]], ['Units', r.units], ['Reason', r.indication, true], ['Haemoglobin', r.haemoglobin && `${r.haemoglobin} g/dL`], ['Platelets', r.platelets !== null && `${r.platelets.toLocaleString('en-IN')} /µL`], ['Earlier transfusions', r.earlier, true], ['Special wishes', r.special, true],
            ['Consent', r.consentBy], ['Asked for by', r.requestedBy], ['On', fmtDateTime(r.requestedAt)], ['Needed at', fmtDateTime(r.neededAt)], !isOpen(r) && ['Closed', fmtDateTime(r.closedAt)], ['Why it was closed', r.closeReason, true],
          ].filter(Boolean)} />
        </Card>,
      ]}
      extra={[
        d.matches.length > 0 && <Card key="units" title="Units of this request"><MiniTable rows={d.matches} columns={[
          { label: 'Unit', nowrap: true, render: m => <Two top={<strong>{m.unit.unitNumber}</strong>} bottom={`${m.unit.bloodGroup}, ends ${fmtDate(m.unit.expiresAt)}`} /> }, ...(cells ? [{ label: 'Cross-match', nowrap: true, render: m => <Badge tone={CROSSMATCH[m.crossmatch][1]}>{CROSSMATCH[m.crossmatch][0]}</Badge> }] : []),
          { label: 'State', nowrap: true, render: m => <Badge tone={MATCH[m.status][1]}>{MATCH[m.status][0]}</Badge> },
        ]} /></Card>,
        d.earlier.length > 0 && <Card key="earlier" title="Earlier requests of this patient">{d.earlier.map(x => (
          <div key={x.request.id} className="pair" style={{ alignItems: 'center' }}>
            <span style={{ minWidth: 0 }}><strong style={{ fontWeight: 500 }}>{upper(amount(x.request))}</strong><span className="second">{[fmtDate(x.request.requestedAt), x.request.bloodGroup, x.given ? `${x.given} given` : 'nothing given', x.reaction && 'with a reaction'].filter(Boolean).join(', ')}</span></span>
            <Button small onClick={() => open(x.request.id)} aria-label={`Open ${x.request.requestNumber}`}>Open</Button>
          </div>
        ))}</Card>,
      ]} />
  );
}

// ─── Sample and group ────────────────────────────────────────────────────────

function Sample({ d, r, edit, busy, run, old, go }) {
  const [again, setAgain] = useState(false), here = !!r.sampleReceivedAt, taking = edit && (!here || again), known = d.known, sure = useSure(run);
  const knownText = known && (known.at ? `Tested here on ${fmtDate(known.at)} as ${known.group} (${known.requestNumber}).` : `The record of the patient says ${known.group}. It was not tested here.`);
  return (
    <div className="two even" style={{ alignItems: 'start' }}>
      <Card title={taking ? 'Receive the sample' : 'Sample'} action={!taking && here && edit && !again && <Button small icon={TestTube} onClick={() => setAgain(true)}>New sample</Button>}>
        {old && <Note tone="orange">This sample is too old for another cross-match. New antibodies can be there by now: ask the ward for a new one.</Note>}
        {!here && !edit && <Empty>No sample was received.</Empty>}
        {taking ? (
          <>
            {!here && <div style={{ marginBottom: 14 }}><TubeNote /></div>}
            <Form columns={2} busy={busy} submitTone="primary" submitIcon={TestTube} submitLabel="Sample is here" initial={{ takenAt: isoMinute() }} onCancel={again ? () => setAgain(false) : undefined}
              onSubmit={async body => { const done = await run('post', 'sample', body, 'The sample is here'); if (done) setAgain(false); return done; }}
              fields={[
                { name: 'takenBy', label: 'Taken by', required: true, maxLength: 100, placeholder: 'As written on the tube' }, { name: 'takenAt', label: 'Taken at', type: 'datetime', required: true, max: soon },
                { name: 'labelChecked', type: 'checkbox', required: true, span: 'all', label: `The tube carries the name and the MRN ${r.patient.mrn.replace(/^MRN/, '')}, and both agree with the request` },
              ]} />
          </>
        ) : here && <Facts items={[['Taken by', r.sampleTakenBy], ['Taken', fmtDateTime(r.sampleTakenAt)], ['Received by', r.sampleReceivedBy], ['Received', fmtDateTime(r.sampleReceivedAt)], ['Good for a cross-match until', d.sampleUntil && `${fmtDateTime(d.sampleUntil)}${isOpen(r) && !old ? `, ${span(new Date(), d.sampleUntil)} left` : ''}`, true]]} />}
      </Card>
      <Card title="Blood group and antibodies" action={r.groupedAt && <span style={{ margin: '-9px 0' }}><Group group={r.bloodGroup} /></span>}>
        {!r.groupedAt && knownText && <Note tone="gray">{knownText}</Note>}
        {!here ? <Empty>The sample comes first.</Empty> : r.groupedAt || !edit ? (
          <Facts items={[['On the cells', r.cellGroup], ['In the serum', r.serumGroup], ['Antibodies', r.antibodies && (r.antibodies === 'POSITIVE' ? r.antibodyNote : 'None found'), true], ['Tested by', r.groupedBy], ['Tested', r.groupedAt && fmtDateTime(r.groupedAt)], ['Before', knownText, true]]} />
        ) : (
          <Form columns={1} busy={busy} submitTone="primary" submitIcon={FlaskConical} submitLabel={v => sure.label(v, 'Save group', 'It is the right patient, save')} extra={sure.extra}
            onSubmit={async (body, values) => { const done = await sure.send('group', body, values, data => `Blood group ${data.request.bloodGroup}`); if (done) go('units'); return done; }}
            fields={[
              { name: 'cellGroup', label: 'Group on the cells', type: 'choice', required: true, options: groups, hint: 'With anti-A, anti-B and anti-D' },
              { name: 'serumGroup', label: 'Group in the serum', type: 'choice', required: true, options: groups, hint: 'With known A and B cells', check: (v, all) => (all.cellGroup && v !== all.cellGroup ? 'Different from the cells: repeat both tests' : null) },
              { name: 'antibodies', label: 'Antibody screen', type: 'choice', required: true, options: RESULT }, { name: 'antibodyNote', label: 'Which antibody, or what is done to find out', required: true, maxLength: 200, placeholder: 'e.g. anti-K, only K negative units', show: v => v.antibodies === 'POSITIVE' },
            ]} />
        )}
      </Card>
    </div>
  );
}

// ─── Units ───────────────────────────────────────────────────────────────────

const MANY = 12;
function Units({ d, r, edit, busy, run, old, kept, now, go, onDialog }) {
  const cells = hasCells(r.component), [testing, setTesting] = useState(null), [freeing, setFreeing] = useState(null), [all, setAll] = useState(false), fitting = d.fitting || [], shown = all ? fitting : fitting.slice(0, MANY);
  const keep = u => run('post', 'match', { unitId: u.id }, `${u.unitNumber} is kept for the patient`), same = u => u.bloodGroup === r.bloodGroup;
  const blocked = !r.groupedAt ? <>The sample and the group come first. <button type="button" className="link" onClick={() => go('sample')}>Sample and Group</button></> : old ? <>The sample is too old for another cross-match. <button type="button" className="link" onClick={() => go('sample')}>Receive a new one</button></> : null;
  return (
    <div className="gaps">
      {edit && r.urgency === 'EMERGENCY' && d.missing > 0 && r.component !== 'WHOLE_BLOOD' && (
        <Note tone="red" icon={Siren} style={{ margin: 0 }}>
          <span className="hint-line"><span>Life is in danger. {cells ? `${r.bloodGroup ? 'Units that fit the group' : 'Red cells of group O'} can go out before the cross-match when a doctor signs for it.` : 'The units can go out at once.'}</span><Button small tone="danger" disabled={!fitting.length} onClick={() => onDialog('atOnce')}>{cells ? 'Hand out without a cross-match' : 'Hand out at once'}</Button></span>
        </Note>
      )}
      <Card title="Units of this request" sub={`${r.units - d.missing} of ${r.units} ${cells ? 'fit and are kept or in the ward' : 'are kept or in the ward'}`}
        action={kept.length > 0 && <span className="row-acts"><Button small icon={Tag} onClick={() => bagLabels(d)}>Labels</Button>{edit && <Button small tone="primary" icon={PackageCheck} onClick={() => onDialog('issue')}>Hand out</Button>}</span>}>
        <MiniTable rows={d.matches} empty="No unit yet." columns={[
          { label: '', width: 60, render: m => <Group group={m.unit.bloodGroup} /> }, { label: 'Unit', render: m => <Two top={<strong>{m.unit.unitNumber}</strong>} bottom={[m.unit.volume && `${m.unit.volume} mL`, endOf(m.unit, now)].filter(Boolean).join(', ')} /> },
          ...(cells ? [{ label: 'Cross-match', render: m => <Two top={<Badge tone={CROSSMATCH[m.crossmatch][1]}>{CROSSMATCH[m.crossmatch][0]}</Badge>} bottom={`${m.matchedBy}, ${fmtShort(m.matchedAt)}`} /> }] : []),
          { label: 'State', render: m => <Two top={<Badge tone={MATCH[m.status][1]}>{MATCH[m.status][0]}</Badge>} bottom={m.status === 'RESERVED' ? `until ${fmtShort(m.reservedUntil)}` : m.note || (m.issuedAt && `out ${fmtShort(m.issuedAt)}, ${m.collectedBy}`)} /> },
          { label: '', align: 'right', render: m => edit && m.status === 'RESERVED' && <Button small onClick={() => setFreeing(m)} aria-label={`Do not keep ${m.unit.unitNumber} any more`}>Do not keep</Button> },
        ]} />
      </Card>
      {edit && d.missing > 0 && (
        <Card title="Units in the stock that fit" sub={r.bloodGroup ? `For a patient with ${r.bloodGroup}. The same group comes first, then what ends first.` : 'The group is not known yet: only units that are safe for everybody.'}>
          {blocked && <Note tone="orange">{blocked}</Note>}
          <MiniTable rows={shown} empty={`No ${COMPONENT[r.component].toLowerCase()} in the stock ${r.bloodGroup ? `fit ${r.bloodGroup}` : 'can be used'}. Ask another blood bank, or call donors.`} columns={[
            { label: '', width: 60, render: u => <Group group={u.bloodGroup} /> }, { label: 'Unit', render: u => <Two top={<strong>{u.unitNumber}</strong>} bottom={[u.volume && `${u.volume} mL`, u.source].filter(Boolean).join(', ')} /> },
            { label: 'Group', nowrap: true, render: u => (!r.bloodGroup ? '—' : same(u) ? <Badge tone="green">Same group</Badge> : <Badge>Fits, other group</Badge>) }, { label: 'Good for', nowrap: true, render: u => <Two top={endOf(u, now)} bottom={fmtDate(u.expiresAt)} /> }, { label: 'Place', render: u => u.storedIn || '—' },
            { label: '', align: 'right', render: (u) => !blocked && <Button small tone={u === shown[0] ? 'primary' : undefined} busy={busy} onClick={() => (cells ? setTesting(u) : keep(u))} aria-label={`${cells ? 'Cross-match' : 'Keep'} ${u.unitNumber}`}>{cells ? 'Cross-match' : 'Keep'}</Button> },
          ]} />
          {fitting.length > shown.length && <div style={{ textAlign: 'center', marginTop: 12 }}><Button small onClick={() => setAll(true)}>Show all {fitting.length}</Button></div>}
        </Card>
      )}
      {testing && <FormDialog title={`Cross-match with ${testing.unitNumber}`} sub={`Unit ${testing.bloodGroup}, patient ${r.bloodGroup}`} width={500} columns={1} busy={busy} onClose={() => setTesting(null)} submitTone="primary" submitLabel="Save result" onSubmit={body => run('post', 'match', { ...body, unitId: testing.id }, body.result === 'COMPATIBLE' ? `${testing.unitNumber} fits and is kept` : `${testing.unitNumber} does not fit`)}
        fields={[
          { name: 'result', label: 'Result', type: 'choice', tiles: 2, required: true, options: [{ value: 'COMPATIBLE', label: 'Fits', detail: 'No clumping, no haemolysis' }, { value: 'INCOMPATIBLE', label: 'Does not fit', detail: 'The unit stays for others' }] },
          { name: 'note', label: 'Remark', maxLength: 200 },
        ]} />}
      {freeing && <FormDialog title={`Do not keep ${freeing.unit.unitNumber} any more?`} sub="It becomes free for other patients." width={460} columns={1} busy={busy} onClose={() => setFreeing(null)} submitTone="primary" submitLabel="Make it free" onSubmit={body => run('post', `units/${freeing.id}/free`, body, `${freeing.unit.unitNumber} is free again`)} fields={[{ name: 'reason', label: 'Reason', required: true, maxLength: 200, suggestions: ['Not needed any more', 'Needed for an emergency', 'Another unit fits better'] }]} />}
    </div>
  );
}

// ─── Out of the bank ─────────────────────────────────────────────────────────

const pick = (list, first) => list.map((x, i) => ({ name: `u${x.id}`, type: 'checkbox', span: 'all', initial: i < first, label: <span style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 10px' }}><strong>{(x.unit ?? x).bloodGroup}</strong><span style={{ whiteSpace: 'nowrap' }}>{(x.unit ?? x).unitNumber}</span><span className="second" style={{ margin: 0 }}>{endOf(x.unit ?? x)}</span></span> }));
const chosen = body => { const ids = Object.keys(body).filter(k => /^u\d+$/.test(k) && body[k]).map(k => Number(k.slice(1))), rest = Object.fromEntries(Object.entries(body).filter(([k]) => !/^u\d+$/.test(k))); return { ids, rest }; };
const people = user => [second('checkedBy', 'Compared by a second person', user, { placeholder: 'Unit, label and request agree' }), { name: 'collectedBy', label: 'Taken along by', required: true, maxLength: 100, placeholder: 'Name and ward' }];

function IssueDialog({ d, r, busy, run, kept, onClose }) {
  const { user } = useAuth();
  return (
    <FormDialog title="Hand out blood" sub={`For ${upper(r.patient.firstName)} ${r.patient.lastName ?? ''}, ${r.bloodGroup}. Only as much as will be started now.`} width={560} columns={2} busy={busy} onClose={onClose} submitTone="primary" submitIcon={PackageCheck} submitLabel="Hand out"
      onSubmit={body => { const { ids, rest } = chosen(body); return run('post', 'issue', { ...rest, matchIds: ids }, data => `${plural(ids.length, 'unit')} handed out, ${data.ready ? `${data.ready} still kept` : 'nothing kept any more'}`); }}
      extra={<p className="second" style={{ margin: '14px 0 0' }}>{hasCells(r.component) ? 'Red cells that come back after more than 30 minutes have to be thrown away.' : 'Use it at once, it does not go back into the freezer.'}{d.matches.some(m => m.crossmatch === 'NOT_DONE') ? ' A cross-match of an earlier unit is still open.' : ''}</p>}
      fields={[{ type: 'heading', label: 'Units' }, ...pick(kept, 1), { type: 'heading', label: 'People' }, ...people(user)]} />
  );
}

function AtOnceDialog({ d, r, busy, run, onClose }) {
  const { user } = useAuth(), sure = useSure(run), list = (d.fitting || []).slice(0, Math.max(6, d.missing)), cells = hasCells(r.component);
  return (
    <FormDialog title={cells ? 'Hand out without a cross-match' : 'Hand out at once'} sub={r.bloodGroup ? `The patient has ${r.bloodGroup}.` : cells ? 'The group is not known: only O, and O− for girls and women below 50.' : 'The group is not known: only AB.'} width={600} columns={2} busy={busy} onClose={onClose} submitTone="danger" submitIcon={Siren} submitLabel={v => sure.label(v, 'Hand out now', 'There is no O−, hand out now')} extra={sure.extra}
      initial={{ signedBy: r.doctor ? doctorName(r.doctor) : '' }} onSubmit={(body, values) => { const { ids, rest } = chosen(body); return sure.send('issue-at-once', { ...rest, unitIds: ids }, values, `${plural(ids.length, 'unit')} handed out${cells ? '. Do the cross-match now, with a sample of the same units.' : ''}`); }}
      fields={[{ type: 'heading', label: `Units, ${d.missing} needed` }, ...pick(list, Math.min(2, d.missing)), { type: 'heading', label: 'People' }, { name: 'signedBy', label: 'Doctor who answers for it', required: true, maxLength: 100, span: 'all' }, ...people(user)]} />
  );
}
