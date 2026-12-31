import { useEffect, useState } from 'react';
import { CheckCheck, ClipboardCheck, Droplet, FlaskConical, PackageCheck, Plus, TestTube, Timer } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Badge, Button, DataTable, DateRange, Empty, ListHeader, ModulePage, PatientCell, Pick, StatStrip, Tabs, Two } from '../../components/module/ui';
import { useLoad, useNotify, useNow, usePlace, useRound } from '../../components/module/hooks';
import { SampleData } from '../../components/module/SampleData';
import { ageSex, daysFromNow, doctorName, fmtShort, fmtWhen, isoDate, mrnOf, span, toDate } from '../../components/module/format';
import AskDialog from './AskDialog';
import Donations from './Donations';
import Donors, { DonorChart, DonorDialog, GroupPick } from './Donors';
import Register from './Register';
import RequestChart from './RequestChart';
import Stock, { ReceiveDialog, UnitDialog } from './Stock';
import { Group } from './Transfusion';
import { COMPONENT, STEP, URGENCY, amount, fits, hasCells, pairs, placeOf } from './bloodData';

export default function BloodBank() { return <ModulePage><BloodHome /></ModulePage>; }

const SEARCH = { requests: 'Search patient, MRN, number…', history: 'Search patient, MRN, number…', stock: 'Search unit, place, patient…', donations: 'Search donor, number, unit…', donors: 'Search name, number, phone…', register: 'Search patient, MRN, unit…' };
const upper = text => text[0].toUpperCase() + text.slice(1);

/** What a number leads to: BR- a request, BD- a donor, DN- a donation or one of its units. */
function useFind(place, bank) {
  const notify = useNotify(), { go } = place, asked = place.param('find')?.toUpperCase(), [, kind, y, m, d] = asked?.match(/^(BR|BD|DN)-(\d{4})(\d\d)(\d\d)-\d+(?:-\d+)?$/) ?? [], day = y && `${y}-${m}-${d}`;
  const url = !day || (kind !== 'BR' && !bank) ? null : { BR: '/blood-bank/requests', BD: '/blood-bank/donors', DN: '/blood-bank/donations' }[kind], found = useLoad(url, kind === 'BD' ? null : { from: day, to: day });
  useEffect(() => {
    if (!asked || (url && !found.data && !found.error)) return;
    const list = found.data || [], change = { find: null };
    if (kind === 'BR') change.id = list.find(x => x.request.requestNumber === asked)?.request.id;
    if (kind === 'BD') change.donor = list.find(x => x.donor.donorNumber === asked)?.donor.id;
    if (kind === 'DN') { change.unit = list.flatMap(x => x.units).find(u => u.unitNumber === asked)?.id; change.donor = !change.unit ? list.find(x => x.donation.donationNumber === asked)?.donation.donor.id : null; }
    if (!change.id && !change.donor && !change.unit) notify(`Nothing in the blood bank has the number ${asked}.`, 'error');
    go(change, true);
  }, [asked, url, kind, found.data, found.error, go, notify]);
}

/** /blood-bank is the list of open requests, ?tab= the other lists, ?id= one request, ?donor= one donor, ?unit= one unit, ?find= a number. */
function BloodHome() {
  const { hasPermission } = useAuth(), now = useNow(), [round, again] = useRound(), bank = hasPermission('BLOODBANK_EDIT'), may = hasPermission('BLOODBANK_CREATE');
  const place = usePlace('requests', again), { go } = place, list = useLoad('/blood-bank/requests', null, round);
  const [search, setSearch] = useState(''), [step, setStep] = useState(''), [kind, setKind] = useState(''), [group, setGroup] = useState(''), [dates, setDates] = useState([daysFromNow(-29), isoDate()]), [adding, setAdding] = useState(null);
  useFind(place, bank);
  useEffect(() => { const timer = setInterval(again, 60000); return () => clearInterval(timer); }, [again]);

  const donor = Number(place.param('donor')) || null, unit = Number(place.param('unit')) || null, tab = SEARCH[place.tab] ? place.tab : 'requests', shared = { round, again, search, now };
  const openRequest = (id, section) => go({ id, section, unit: null, donor: null }), openDonor = id => go({ donor: id, unit: null, section: null }), openUnit = id => go({ unit: id });
  const dialogs = (
    <>
      {unit && bank && <UnitDialog key={unit} id={unit} onClose={() => go({ unit: null }, true)} onChange={again} onDonor={openDonor} onRequest={openRequest} />}
      {adding === 'request' && <AskDialog onClose={() => setAdding(null)} onDone={d => { again(); openRequest(d.request.id); }} />}
      {adding === 'unit' && <ReceiveDialog onClose={() => setAdding(null)} onDone={again} />}
      {adding === 'donor' && <DonorDialog onClose={() => setAdding(null)} onDone={d => { again(); openDonor(d.donor.id); }} onKnown={openDonor} />}
    </>
  );
  if (place.id) return <><RequestChart key={place.id} id={place.id} place={place} />{dialogs}</>;
  if (donor && bank) return <><DonorChart key={donor} id={donor} place={place} onBack={() => { go({ donor: null, section: null }); again(); }} onUnit={openUnit} />{dialogs}</>;

  const all = list.data || [], dated = ['history', 'donations', 'register'].includes(tab);
  return (
    <>
      <ListHeader title="Blood Bank" sub="From the donor to the patient" search={search} onSearch={setSearch} placeholder={SEARCH[tab]} onRefresh={again} loading={list.loading} tabs={
        <Tabs value={tab} onChange={place.setTab} tabs={[{ key: 'requests', label: 'Requests', count: all.length }, { key: 'stock', label: 'Stock' }, { key: 'donations', label: 'Donations', hidden: !bank }, { key: 'donors', label: 'Donors', hidden: !bank }, { key: 'history', label: 'History' }, { key: 'register', label: 'Register', hidden: !bank }]}>
          {['requests', 'history'].includes(tab) && <Pick label="Component" value={kind} onChange={setKind} options={pairs(COMPONENT)} all="Every component" />}
          {tab === 'donors' && <GroupPick value={group} onChange={setGroup} />}
          {dated && <DateRange from={dates[0]} to={dates[1]} onChange={(...d) => setDates(d)} />}
        </Tabs>
      }>
        {may && ['requests', 'history'].includes(tab) && <Button tone="primary" icon={Plus} onClick={() => setAdding('request')}>New request</Button>}
        {bank && tab === 'stock' && <Button tone="primary" icon={Plus} onClick={() => setAdding('unit')}>Unit from outside</Button>}
        {['donors', 'donations'].includes(tab) && <Button tone="primary" icon={Plus} onClick={() => setAdding('donor')}>New donor</Button>}
      </ListHeader>
      <div className="page-body gaps">
        {tab === 'requests' && <Requests {...{ list, search, kind, step, setStep, bank, now, again }} onOpen={openRequest} />}
        {tab === 'history' && <History {...{ round, dates, search, kind }} onOpen={openRequest} />}
        {tab === 'stock' && <Stock {...shared} bank={bank} onUnit={openUnit} onRequest={openRequest} />}
        {tab === 'donations' && bank && <Donations {...shared} dates={dates} onDonor={openDonor} />}
        {tab === 'donors' && bank && <Donors {...shared} group={group} onOpen={openDonor} />}
        {tab === 'register' && bank && <Register {...shared} dates={dates} onUnit={openUnit} onRequest={openRequest} />}
      </div>
      {dialogs}
    </>
  );
}

// ─── Requests ────────────────────────────────────────────────────────────────

const WARD = ['ISSUED', 'RUNNING'];
/** What the blood bank does next, and the section of the record where it is done */
const WORK = { SAMPLE: ['Receive sample', 'sample'], GROUP: ['Enter group', 'sample'], MATCH: ['Cross-match', 'units'], READY: ['Hand out', 'units'] };

const person = { label: 'Patient', minWidth: 165, render: ({ request: r }) => <PatientCell patient={r.patient} detail={<>{ageSex(r.patient)}<br />{mrnOf(r.patient)}</>} /> };
const what = { label: 'What', minWidth: 170, render: ({ request: r }) => <Two top={<><strong>{upper(amount(r))}</strong>{r.urgency !== 'ROUTINE' && <> <Badge tone={URGENCY[r.urgency][1]}>{URGENCY[r.urgency][0]}</Badge></>}</>} bottom={r.indication} /> };
const groupColumn = { label: 'Group', width: 70, render: ({ request: r }) => <Group group={r.bloodGroup} /> };

function Requests({ list, search, kind, step, setStep, bank, now, again, onOpen }) {
  const all = (list.data || []).map(r => ({ ...r, id: r.request.id })), many = key => all.filter(r => r.step === key).length, tile = key => ({ active: step === key, onClick: () => setStep(step === key ? '' : key) });
  const rows = all.filter(r => fits(search, r.request) && (!kind || r.request.component === kind) && (!step || (step === 'LATE' ? r.late : step === 'WARD' ? WARD.includes(r.step) : r.step === step)));
  const needed = r => { const at = toDate(r.request.neededAt).getTime(); return at > now ? `in ${span(now, at)}` : `${span(at, now)} ago`; };
  return (
    <>
      <StatStrip chain ready={!!list.data} items={[
        { label: 'Wait for the sample', value: many('SAMPLE'), icon: TestTube, next: true, ...tile('SAMPLE') }, { label: 'Group to be tested', value: many('GROUP'), icon: FlaskConical, tone: 'orange', next: true, ...tile('GROUP') }, { label: 'Cross-match', value: many('MATCH'), icon: ClipboardCheck, tone: 'orange', next: true, ...tile('MATCH') },
        { label: 'Ready to hand out', value: many('READY'), icon: PackageCheck, next: true, ...tile('READY') }, { label: 'In the ward', value: all.filter(r => WARD.includes(r.step)).length, icon: Droplet, ...tile('WARD') }, { label: 'Late', value: all.filter(r => r.late).length, icon: Timer, tone: 'red', ...tile('LATE') },
      ]} />
      <DataTable loading={list.loading} error={list.error} onRetry={list.reload} rows={list.data && rows} onOpen={r => onOpen(r.id, bank ? WORK[r.step]?.[1] : undefined)} openLabel={r => (bank && WORK[r.step] ? (r.step === 'MATCH' && !hasCells(r.request.component) ? 'Choose units' : WORK[r.step][0]) : 'Open')} tint={r => (r.late ? 'color-mix(in srgb, var(--redsoft) 40%, var(--card))' : undefined)}
        empty={all.length ? 'No request matches.' : <Empty action={<SampleData onDone={again} />}>No open request for blood.</Empty>} columns={[
          { label: 'Request', nowrap: true, render: ({ request: r }) => <Two mono top={r.requestNumber} bottom={`asked ${fmtShort(r.requestedAt)}`} /> }, person, what, groupColumn,
          { label: 'Where', minWidth: 120, render: ({ request: r }) => <Two top={placeOf(r)} bottom={r.doctor && doctorName(r.doctor)} /> },
          { label: 'Needed', nowrap: true, render: r => <Two top={<span style={{ color: r.late ? C.red : undefined, fontWeight: r.late ? 600 : undefined }}>{fmtWhen(r.request.neededAt)}</span>} bottom={needed(r)} /> },
          { label: 'State', minWidth: 146, render: r => <Two top={<Badge tone={STEP[r.step][1]}>{STEP[r.step][0]}</Badge>} bottom={[r.ready > 0 && `${r.ready} ready`, r.inWard > 0 && `${r.inWard} in the ward`, r.given > 0 && `${r.given} given`, r.matchLater && 'cross-match still open', r.reaction && 'reaction'].filter(Boolean).join(', ')} /> },
        ]} />
    </>
  );
}

function History({ round, dates, search, kind, onOpen }) {
  const list = useLoad('/blood-bank/requests', { from: dates[0], to: dates[1] }, round), [show, setShow] = useState(''), all = (list.data || []).map(r => ({ ...r, id: r.request.id }));
  const rows = all.filter(r => fits(search, r.request) && (!kind || r.request.component === kind) && (!show || (show === 'REACTION' ? r.reaction : show === 'OPEN' ? r.request.status === 'OPEN' : r.step === show))), tile = key => ({ active: show === key, onClick: () => setShow(show === key ? '' : key) });
  return (
    <>
      <StatStrip ready={!!list.data} items={[
        { label: 'Requests', value: all.length, icon: ClipboardCheck, active: !show, onClick: () => setShow('') }, { label: 'Units given', value: all.reduce((sum, r) => sum + r.given, 0), icon: Droplet }, { label: 'Finished', value: all.filter(r => r.step === 'DONE').length, icon: CheckCheck, ...tile('DONE') },
        { label: 'Still open', value: all.filter(r => r.request.status === 'OPEN').length, icon: Timer, ...tile('OPEN') }, { label: 'With a reaction', value: all.filter(r => r.reaction).length, icon: FlaskConical, tone: 'red', ...tile('REACTION') },
      ]} />
      <DataTable loading={list.loading} error={list.error} onRetry={list.reload} rows={list.data && rows} onOpen={r => onOpen(r.id)} openLabel="Open" empty="No request in this time matches." columns={[
        { label: 'Request', nowrap: true, render: ({ request: r }) => <Two mono top={r.requestNumber} bottom={fmtShort(r.requestedAt)} /> }, person, what, groupColumn,
        { label: 'Doctor', minWidth: 130, render: ({ request: r }) => <Two top={r.doctor && doctorName(r.doctor)} bottom={r.doctor?.department?.name} /> }, { label: 'Given', nowrap: true, align: 'right', render: r => `${r.given} of ${r.request.units}` },
        { label: 'State', minWidth: 150, render: r => <Two top={<Badge tone={r.reaction ? 'red' : STEP[r.step][1]}>{r.reaction ? 'Reaction' : STEP[r.step][0]}</Badge>} bottom={r.request.closeReason} /> },
      ]} />
    </>
  );
}
