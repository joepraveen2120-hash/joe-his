// One donation from the check to the release: the list of all, and the steps, which the record of a donor uses too.
import { useState } from 'react';
import { CheckCircle2, Droplet, FlaskConical, HandHeart, ShieldCheck, Tag, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, DataTable, Empty, Facts, Note, Problem, StatStrip, Two } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { nameOf } from '../../components/module/care';
import { useLoad, useSave } from '../../components/module/hooks';
import { useSure } from '../../components/module/sure';
import { fmtShort, matches, personName } from '../../components/module/format';
import { testLine, unitLabels } from './bloodPapers';
import { Group } from './Transfusion';
import { COMPONENT, DONATION, GROUPS, KIND, RESULT, TESTS, donorName } from './bloodData';

const STEPS = { CHECKED: 'To give blood', TAKEN: 'Tests are open', TESTED: 'Wait for the release', RELEASED: 'Released' };

export default function Donations({ round, again, dates, search, onDonor }) {
  const list = useLoad('/blood-bank/donations', { from: dates[0], to: dates[1] }, round), [show, setShow] = useState(''), [dialog, setDialog] = useState(null), all = (list.data || []).map(x => ({ ...x, id: x.donation.id }));
  const rows = all.filter(({ donation: x, units }) => (!show || (show === 'NONE' ? ['REFUSED', 'REJECTED'].includes(x.status) : x.status === show)) && matches(search, donorName(x.donor), x.donor.donorNumber, x.donationNumber, x.donor.bloodGroup, x.donor.phone, x.forPatient && personName(x.forPatient), ...units.map(u => u.unitNumber)));
  const many = status => all.filter(x => x.donation.status === status).length, tile = key => ({ active: show === key, onClick: () => setShow(show === key ? '' : key) });
  return (
    <>
      <StatStrip chain ready={!!list.data} items={[
        { label: STEPS.CHECKED, value: many('CHECKED'), icon: HandHeart, next: true, ...tile('CHECKED') }, { label: STEPS.TAKEN, value: many('TAKEN'), icon: FlaskConical, tone: 'orange', next: true, ...tile('TAKEN') },
        { label: STEPS.TESTED, value: many('TESTED'), icon: ShieldCheck, tone: 'orange', next: true, ...tile('TESTED') }, { label: STEPS.RELEASED, value: many('RELEASED'), icon: CheckCircle2, ...tile('RELEASED') },
        { label: 'No blood or thrown away', value: many('REFUSED') + many('REJECTED'), icon: Trash2, ...tile('NONE') },
      ]} />
      <DataTable loading={list.loading} error={list.error} onRetry={list.reload} rows={list.data && rows} empty={all.length ? 'No donation matches.' : <Empty>No donation in this time. Choose a donor under Donors and start with the check.</Empty>} onOpen={r => onDonor(r.donation.donor.id)} openLabel="Donor" acts={r => <DonationActs entry={r} onDo={setDialog} small />} columns={[
        { label: 'Donation', nowrap: true, render: ({ donation: x }) => <Two mono top={x.donationNumber} bottom={fmtShort(x.takenAt ?? x.checkedAt)} /> },
        { label: 'Donor', minWidth: 130, render: ({ donation: x }) => <Two top={<strong>{donorName(x.donor)}</strong>} bottom={x.donor.phone} /> }, { label: 'Group', width: 70, render: ({ donation: x }) => <Group group={x.donor.bloodGroup} /> },
        { label: 'Kind', render: ({ donation: x }) => <Two top={KIND[x.kind]} bottom={x.forPatient && personName(x.forPatient)} /> }, { label: 'Bag', minWidth: 150, render: ({ donation: x, units }) => (x.volume ? <Two top={`${x.volume} mL`} bottom={units.map(u => COMPONENT[u.component]).join(', ')} /> : '—') },
        { label: 'State', minWidth: 160, render: ({ donation: x }) => <Two top={<Badge tone={DONATION[x.status][1]}>{DONATION[x.status][0]}</Badge>} bottom={x.refuseReason || x.rejectReason || testLine(x)} /> },
      ]} />
      {dialog && <DonationDialog {...dialog} onClose={() => setDialog(null)} onDone={again} />}
    </>
  );
}

/** The next step of a donation as buttons. onDo({ kind, entry }) opens its form. */
export function DonationActs({ entry, onDo, small }) {
  const { donation: x, units } = entry, act = (kind, text, more) => <Button small={small} onClick={() => onDo({ kind, entry })} aria-label={`${text}: ${x.donationNumber}`} {...more}>{text}</Button>;
  if (x.status === 'CHECKED') return <>{act('stop', 'End visit')}{act('take', 'Take blood', { tone: small ? 'plain' : 'primary' })}</>;
  if (x.status === 'TAKEN') return <><Button small={small} square={small} icon={Tag} title="Labels for the bags" aria-label={`Labels for ${x.donationNumber}`} onClick={() => unitLabels(units)}>{small ? null : 'Labels'}</Button>{act('tests', 'Enter tests', { tone: small ? 'plain' : 'primary' })}</>;
  if (x.status === 'TESTED') return act('release', 'Release', { tone: small ? 'plain' : 'primary' });
  return null;
}

/** kind: take, tests, release, reject or stop. entry: { donation, units } */
export function DonationDialog({ kind, entry, onClose, onDone }) {
  const { busy, save } = useSave(), { donation: x } = entry, Dialog = { take: Take, tests: Tests, release: Release, reject: Reject, stop: Stop }[kind];
  const run = async (method, path, body, message, refused) => { const done = await save(method, `/blood-bank/donations/${x.id}/${path}`, body, message, refused); if (done) onDone(done); return done; };
  return <Dialog x={x} entry={entry} run={run} busy={busy} onClose={onClose} />;
}
const about = x => `${donorName(x.donor)}, ${x.donationNumber}`;

const SETS = [['RED_CELLS,PLASMA,PLATELETS', 'Three parts', 'Red cells, plasma, platelets'], ['RED_CELLS,PLASMA', 'Two parts', 'Red cells and plasma'], ['RED_CELLS,PLATELETS,CRYO', 'With cryoprecipitate', 'Red cells, platelets, cryo'], ['WHOLE_BLOOD', 'Whole blood', 'Stays in one bag']];
const Take = ({ x, run, busy, onClose }) => (
  <FormDialog title="Take blood" sub={`${about(x)}, ${x.weight} kg, haemoglobin ${x.haemoglobin}`} width={680} columns={2} busy={busy} onClose={onClose} submitTone="primary" submitIcon={Droplet} submitLabel="The bag is full" initial={{ volume: x.weight >= 55 ? '450' : '350', components: SETS[0][0], storedIn: 'Quarantine fridge' }}
    onSubmit={({ components, ...body }) => run('post', 'take', { ...body, components: components.split(',') }, data => `${data.donation.donationNumber}: print the labels now, then send the tubes for the tests`)}
    fields={[
      { name: 'volume', label: 'Bag', type: 'choice', tiles: 2, required: true, span: 'all', options: [{ value: '350', label: '350 mL', detail: 'From 45 kg on' }, { value: '450', label: '450 mL', detail: 'From 55 kg on' }], check: v => (v === '450' && x.weight < 55 ? `The donor weighs ${x.weight} kg: only the small bag` : null) },
      { name: 'components', label: 'What is made of it', type: 'choice', tiles: true, required: true, span: 'all', options: SETS.map(([value, label, detail]) => ({ value, label, detail })) },
      { name: 'storedIn', label: 'Kept until the tests are ready', maxLength: 60 }, { name: 'donorReaction', label: 'How the donor felt, if not well', maxLength: 200, suggestions: ['Dizzy for a short time', 'Fainted', 'Bruise at the arm', 'Nausea'] },
      { name: 'consent', type: 'checkbox', required: true, span: 'all', label: 'The donor said the name and date of birth, and signed the consent' },
    ]} />
);

const groups = GROUPS.map(g => ({ value: g, label: g }));
const Tests = ({ x, run, busy, onClose }) => (
  <FormDialog title="Tests of the bag" sub={about(x)} width={760} columns={2} busy={busy} onClose={onClose} submitTone="primary" submitLabel="Save results" initial={x}
    onSubmit={body => run('post', 'tests', body, data => (data.donation.status === 'REJECTED' ? 'A test is positive: the bag is thrown away, the donor may not give again' : 'Saved. A second person has to release the bag.'))}
    extra={(values, fill) => (Object.keys(TESTS).some(key => !values[key]) ? <div className="hint-line" style={{ marginTop: 14 }}><span className="second" style={{ margin: 0 }}>Are all five infection tests on the print-out negative?</span><Button small onClick={() => fill(Object.fromEntries(Object.keys(TESTS).map(key => [key, 'NEGATIVE'])))}>Set all five to negative</Button></div> : Object.keys(TESTS).some(key => values[key] === 'POSITIVE') ? <Note tone="red" style={{ margin: '14px 0 0' }}>The bag will be thrown away. Tell the donor in person, and send the donor to a doctor.</Note> : null)}
    fields={[
      { name: 'cellGroup', label: 'Group on the cells', type: 'choice', required: true, options: groups, span: 'all' }, { name: 'serumGroup', label: 'Group in the serum', type: 'choice', required: true, options: groups, span: 'all', check: (v, all) => (all.cellGroup && v !== all.cellGroup ? 'Different from the cells: repeat both tests' : null) },
      { name: 'antibodies', label: 'Antibody screen', type: 'choice', required: true, options: RESULT, span: 1 }, ...Object.entries(TESTS).map(([name, label]) => ({ name, label, type: 'choice', required: true, options: RESULT, span: 1 })),
    ]} />
);

function Release({ x, entry, run, busy, onClose }) {
  const { user } = useAuth(), sure = useSure(run), self = nameOf(user) === x.testedBy;
  return (
    <FormDialog title="Release the bag?" sub={about(x)} width={620} columns={1} busy={busy} onClose={onClose} submitTone="primary" submitIcon={ShieldCheck} submitLabel={v => sure.label(v, 'Release', 'Release it all the same')} extra={sure.extra} onSubmit={(body, values) => sure.send('release', body, values, 'The units are free for patients now')}
      note={<div className="gaps" style={{ marginBottom: 16 }}>
        <Facts columns={3} items={[['Group', x.cellGroup], ['Antibodies', x.antibodies === 'POSITIVE' ? 'Found' : 'None'], ...Object.entries(TESTS).map(([key, name]) => [name, x[key] === 'POSITIVE' ? 'Positive' : 'Negative']), ['Tested by', `${x.testedBy}, ${fmtShort(x.testedAt)}`], ['Units', entry.units.filter(u => u.status === 'QUARANTINE').length]]} />
        {x.antibodies === 'POSITIVE' && <Note tone="orange" style={{ margin: 0 }}>The donor has antibodies: only the red cells are released, plasma and platelets are thrown away.</Note>}
        {self && <Note tone="gray" style={{ margin: 0 }}>You entered these results yourself. A second person should release them.</Note>}
      </div>}
      fields={[{ name: 'compared', type: 'checkbox', required: true, label: 'I compared every result with the print-out of the analyser' }]} />
  );
}

const Reject = ({ x, run, busy, onClose }) => (
  <FormDialog title="Throw the bag away?" sub={about(x)} width={460} columns={1} busy={busy} onClose={onClose} submitTone="danger" submitLabel="Throw away" onSubmit={body => run('post', 'reject', body, 'The bag is thrown away')} fields={[{ name: 'reason', label: 'Reason', required: true, maxLength: 200, suggestions: ['Bag leaks', 'Bag is not full', 'Fridge was too warm', 'Donor asked for it'] }]} />
);
const Stop = ({ x, run, busy, onClose }) => (
  <FormDialog title="End this visit without a donation?" sub={about(x)} width={460} columns={1} busy={busy} onClose={onClose} submitTone="primary" submitLabel="End visit" onSubmit={body => run('post', 'stop', body, 'The visit has ended')} fields={[{ name: 'reason', label: 'Reason', required: true, maxLength: 200, suggestions: ['No vein found', 'Donor went home', 'Donor felt unwell'] }]} />
);
