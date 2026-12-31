import { useEffect, useMemo, useState } from 'react';
import { Ambulance, BedDouble, Clock, FlaskConical, Gavel, HeartPulse, Hourglass, LogOut, Plus, Printer, ShieldAlert, Stethoscope, Timer, TriangleAlert, UserX, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Badge, Button, DataTable, DateRange, Empty, ListHeader, ModulePage, Num, PatientCell, Pick, Problem, Spinner, StatStrip, Tabs, Two } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { Deck } from '../../components/module/beds';
import { useLoad, useNotify, useNow, usePlace, useRound, useSave } from '../../components/module/hooks';
import { useHospital } from '../../components/module/hospital';
import { SampleData } from '../../components/module/SampleData';
import { printDocument } from '../../components/module/print';
import { ageSex, daysFromNow, doctorName, fmtShort, fmtWhen, isoDate, matches, mrnOf, personName, plural, span, toDate } from '../../components/module/format';
import { MODES, OUTCOME, STEP, fits, fromEr, isHere, legalWord, minutesOf, placeOf, sinceText, waiting, warning, warningTone } from './erData';
import { LEVELS, Level } from './levels';
import { registerPaper } from './papers';
import ArrivalDialog from './ArrivalDialog';
import EmergencyChart from './EmergencyChart';

export default function Emergency() { return <ModulePage><EmergencyHome /></ModulePage>; }

const LEVEL_OPTIONS = Object.entries(LEVELS).map(([value, { label }]) => ({ value, label: `Level ${value}, ${label.toLowerCase()}` }));
const dayBefore = day => { const d = toDate(day); d.setDate(d.getDate() - 1); return isoDate(d); };

/** /emergency is the board, ?tab= places, history or police, ?id= one visit, ?find= the number of a visit. */
function EmergencyHome() {
  const { hasPermission } = useAuth(), notify = useNotify(), now = useNow(), [round, again] = useRound();
  const place = usePlace('now', again), { go } = place, board = useLoad('/emergency', null, round), { emergencyPlaces } = useHospital();
  const [search, setSearch] = useState(''), [step, setStep] = useState(''), [level, setLevel] = useState(''), [outcome, setOutcome] = useState(''), [police, setPolice] = useState('');
  const [dates, setDates] = useState([daysFromNow(-6), isoDate()]), [months, setMonths] = useState([daysFromNow(-29), isoDate()]);
  const [arriving, setArriving] = useState(false), [bringing, setBringing] = useState(null);
  // Who comes and what is ready shows up by itself
  useEffect(() => { const timer = setInterval(again, 60000); return () => clearInterval(timer); }, [again]);

  // A number that was typed into the search at the top: the day stands in it
  const asked = place.param('find'), day = asked?.match(/^ER-(\d{4})(\d\d)(\d\d)-\d+$/i)?.slice(1).join('-'), found = useLoad(day ? '/emergency' : null, day && { from: dayBefore(day), to: day });
  useEffect(() => {
    if (!asked || (day && !found.data && !found.error)) return;
    const visit = found.data?.map(r => r.visit).find(v => v.visitNumber === asked.toUpperCase());
    if (!visit) notify(`There is no visit with the number ${asked}.`, 'error');
    go({ find: null, id: visit?.id }, true);
  }, [asked, day, found.data, found.error, go, notify]);

  const rows = useMemo(() => (board.data || []).map(r => ({ ...r, id: r.visit.id })), [board.data]);
  if (place.id) return <EmergencyChart key={place.id} id={place.id} place={place} />;

  const clinical = hasPermission('EMERGENCY_EDIT', 'EMR_VIEW'), may = hasPermission('EMERGENCY_CREATE');
  const untold = rows.filter(r => r.visit.medicoLegal && !r.visit.policeToldAt).length;
  const tab = place.tab, many = key => rows.filter(r => r.visit.step === key).length;
  const shown = rows.filter(r => fits(search, r.visit) && (!level || String(r.visit.level) === level) && (!step || (step === 'LATE' ? r.late : r.visit.step === step)));
  const tile = key => ({ active: step === key, onClick: () => setStep(step === key ? '' : key) });
  const common = { search, level, clinical, onOpen: (id, section) => place.open(id, section) };

  return (
    <>
      <ListHeader title="Emergency" sub="From the arrival to the ward, or home again" search={search} onSearch={setSearch} placeholder="Search patient, MRN, complaint, place…" onRefresh={again} loading={board.loading} tabs={
        <Tabs value={tab} onChange={place.setTab} tabs={[{ key: 'now', label: 'Now', count: rows.length }, { key: 'places', label: 'Places' }, { key: 'history', label: 'History' }, { key: 'police', label: 'Police Cases', count: untold, alert: true }]}>
          {tab !== 'places' && tab !== 'police' && <Pick label="Level" value={level} onChange={setLevel} options={LEVEL_OPTIONS} all="All levels" />}
          {tab === 'history' && <Pick label="How it ended" value={outcome} onChange={setOutcome} options={Object.entries(OUTCOME).map(([value, { label }]) => ({ value, label }))} all="Every end" />}
          {tab === 'history' && <DateRange from={dates[0]} to={dates[1]} onChange={(...d) => setDates(d)} />}
          {tab === 'police' && <DateRange from={months[0]} to={months[1]} onChange={(...d) => setMonths(d)} />}
        </Tabs>
      }>
        {may && <Button tone="primary" icon={Plus} onClick={() => setArriving(true)}>New arrival</Button>}
      </ListHeader>
      <div className="page-body gaps">
        {tab === 'now' && (
          <>
            <StatStrip chain ready={!!board.data} items={[
              { label: 'Wait for triage', value: many('TRIAGE'), icon: Ambulance, tone: 'orange', next: true, ...tile('TRIAGE') }, { label: 'Wait for a doctor', value: many('DOCTOR'), icon: Stethoscope, tone: 'orange', next: true, ...tile('DOCTOR') },
              { label: 'In treatment', value: many('TREATMENT'), icon: HeartPulse, next: true, ...tile('TREATMENT') }, { label: 'Wait for a bed', value: many('BED'), icon: BedDouble, ...tile('BED') },
              { label: 'Over the time limit', value: rows.filter(r => r.late).length, icon: Timer, tone: 'red', ...tile('LATE') },
            ]} />
            <Now list={board} rows={shown} now={now} clinical={clinical} mayTriage={hasPermission('EMERGENCY_EDIT')} onOpen={common.onOpen}
              empty={rows.length ? 'Nobody matches this search.' : <Empty action={<SampleData onDone={again} />}>Nobody is in the emergency department now.</Empty>} />
          </>
        )}
        {tab === 'places' && <Places list={board} rows={rows} names={emergencyPlaces} now={now} clinical={clinical} search={search} onOpen={common.onOpen} onBring={may ? setBringing : null} />}
        {tab === 'history' && <History {...common} round={round} dates={dates} outcome={outcome} now={now} />}
        {tab === 'police' && <Police {...common} round={round} dates={months} state={police} setState={setPolice} />}
      </div>
      {arriving && <ArrivalDialog places={emergencyPlaces.filter(name => !rows.some(r => r.visit.place === name))} onClose={() => setArriving(false)} onDone={id => { again(); place.open(id); }} />}
      {bringing && <Bring to={bringing} rows={rows} onClose={() => setBringing(null)} onDone={again} />}
    </>
  );
}

// ─── Now ─────────────────────────────────────────────────────────────────────

/** How long the patient is here and what it waits for: the bar is full when the time limit is reached. */
export function Wait({ row, now }) {
  const v = row.visit, w = waiting(row, now);
  return (
    <div className="wait" title={`Arrived ${fmtWhen(v.arrivedAt)}`}>
      <strong>{span(v.arrivedAt, now)}</strong>
      {w && <div aria-hidden="true" className="bar"><span style={{ width: `${Math.max(3, Math.round(w.share * 100))}%`, background: w.late ? C.bad : w.share > 0.75 ? C.warn : 'var(--c1)' }} /></div>}
      <span className={w?.late ? 'late' : undefined}>{STEP[v.step][0]}{w && `, ${w.text}`}</span>
    </div>
  );
}
const Score = ({ signs, patient }) => { const w = warning(signs, patient); return w && <Badge tone={warningTone(w)} title="Early warning score, NEWS2">Score {w.total}</Badge>; };

/** What is open for a patient, as small labels. */
export const openWork = ({ visit: v, critical, stepsLate, treatmentsOpen, labs, labsReady, scans, scansReady, signsLate }) => [
  critical && ['Critical result', 'red', FlaskConical], stepsLate > 0 && ['Fast track late', 'red', Timer], signsLate && isHere(v) && ['Vital signs due', 'orange', Clock], v.medicoLegal && !v.policeToldAt && ['Police not told', 'orange', Gavel],
  treatmentsOpen > 0 && [`${plural(treatmentsOpen, 'order')} open`, 'blue'], labs > 0 && [labsReady === labs ? 'Tests ready' : `Tests ${labsReady}/${labs}`, labsReady === labs ? 'green' : 'gray'], scans > 0 && [scansReady === scans ? 'Scans ready' : `Scans ${scansReady}/${scans}`, scansReady === scans ? 'green' : 'gray'],
].filter(Boolean);
const Work = ({ row }) => { const list = openWork(row); return list.length ? <div className="tags">{list.map(([text, tone, Icon]) => <Badge key={text} tone={tone}>{Icon && <Icon size={13} />}{text}</Badge>)}</div> : <span style={{ color: C.mut }}>—</span>; };

function Now({ list, rows, now, clinical, mayTriage, onOpen, empty }) {
  const first = r => mayTriage && !r.visit.level;
  return (
    <DataTable loading={list.loading} error={list.error} onRetry={list.reload} rows={list.data && rows} empty={empty} onOpen={r => onOpen(r.id, first(r) ? 'triage' : undefined)} openLabel={r => (first(r) ? 'Triage' : 'Open')}
      tint={r => (r.late ? 'color-mix(in srgb, var(--redsoft) 40%, var(--card))' : undefined)} columns={[
        { label: 'Level', width: 60, render: r => <Level level={r.visit.level} /> },
        { label: 'Patient', render: r => <PatientCell patient={r.visit.patient} detail={<>{ageSex(r.visit.patient)}<br />{mrnOf(r.visit.patient)}</>} /> },
        { label: 'Complaint', minWidth: 190, render: ({ visit: v }) => <div className="brief-text" title={[v.diagnosis, v.complaint].filter(Boolean).join('\n')}><span>{v.diagnosis || v.complaint}</span><span>{v.diagnosis ? v.complaint : sinceText(v.since)}</span></div> },
        { label: 'Place and doctor', minWidth: 130, render: r => <Two top={placeOf(r.visit)} bottom={r.visit.doctor ? doctorName(r.visit.doctor) : 'No doctor yet'} /> },
        { label: 'Here for', minWidth: 160, render: r => <Wait row={r} now={now} /> },
        clinical && { label: 'Vital signs', minWidth: 164, render: r => <Signs row={r} now={now} /> },
        clinical && { label: 'Open', minWidth: 176, render: r => <Work row={r} /> },
      ].filter(Boolean)} />
  );
}

function Signs({ row, now }) {
  const o = row.signs && fromEr(row.signs);
  if (!o) return <span style={{ color: C.mut }}>None yet</span>;
  return (
    <div>
      <div>{[o.bloodPressure && `BP ${o.bloodPressure}`, o.pulse && `pulse ${o.pulse}`, o.spo2 && `oxygen ${o.spo2}%`].filter(Boolean).join(', ') || [o.temperature && `${o.temperature} °C`, o.bloodSugar && `sugar ${o.bloodSugar}`, o.weight && `${o.weight} kg`].filter(Boolean).join(', ')}</div>
      <div className="tags" style={{ marginTop: 3, alignItems: 'center' }}><Score signs={o} patient={row.visit.patient} /><span className="second" style={{ margin: 0 }}>{span(o.recordedAt, now)} ago</span></div>
    </div>
  );
}

// ─── Places ──────────────────────────────────────────────────────────────────

const Reading = ({ label, value, unit }) => <span style={{ minWidth: 0 }}><span className="second" style={{ margin: 0, fontSize: 13 }}>{label}</span><strong style={{ fontSize: 17, letterSpacing: '-.01em' }}>{value ?? '—'}</strong>{value !== null && value !== undefined && <span style={{ fontSize: 13, color: C.mut }}>{unit}</span>}</span>;

function PatientCard({ row, now, clinical, dim, onOpen }) {
  const v = row.visit, p = v.patient, o = row.signs && fromEr(row.signs), w = waiting(row, now), work = clinical ? openWork(row) : [];
  return (
    <button type="button" onClick={onOpen} className={row.late || row.critical ? 'card bed alarm' : 'card bed'} style={{ opacity: dim ? 0.35 : 1 }}>
      <span className="bed-top"><strong>{placeOf(v)}</strong><Level level={v.level} /></span>
      <strong style={{ fontSize: 16 }}>{personName(p)}</strong>
      <span className="second" style={{ margin: 0 }}>{ageSex(p)}, here for {span(v.arrivedAt, now)}</span>
      <span className="bed-why">{v.diagnosis || v.complaint}</span>
      {clinical && <span className="bed-signs"><Reading label="Pulse" value={o?.pulse} /><Reading label="BP" value={o?.systolic && `${o.systolic}/${o.diastolic ?? '—'}`} /><Reading label="SpO₂" value={o?.spo2} unit="%" /><Reading label="Temp." value={o?.temperature} unit="°" /></span>}
      <span className="tags" style={{ marginTop: clinical ? 0 : 12 }}>
        <Badge tone={w?.late ? 'red' : STEP[v.step][1]}>{STEP[v.step][0]}{w?.late && `, ${w.text}`}</Badge>
        {work.map(([text, tone, Icon]) => <Badge key={text} tone={tone}>{Icon && <Icon size={13} />}{text}</Badge>)}
      </span>
    </button>
  );
}

/** Who lies where. A free place is a button that brings somebody there. */
function Places({ list, rows, names, now, clinical, search, onOpen, onBring }) {
  if (list.error && !list.data) return <Problem text={list.error} onRetry={list.reload} />;
  if (!list.data) return <Spinner />;
  // A place that was taken off the list in the settings is still shown while somebody lies there
  const all = [...names, ...rows.map(r => r.visit.place).filter(name => name && !names.includes(name))], of = name => rows.find(r => r.visit.place === name), used = all.filter(of), free = all.filter(name => !of(name));
  const inHall = rows.filter(r => !r.visit.place), card = r => <PatientCard key={r.id} row={r} now={now} clinical={clinical} dim={!!search && !fits(search, r.visit)} onOpen={() => onOpen(r.id)} />;
  return (
    <>
      {list.error && <Problem text={list.error} onRetry={list.reload} />}
      <section>
        <div className="section-bar" style={{ marginBottom: 12 }}><h2 className="part-title">Places<span>{used.length} of {all.length} in use</span></h2>{onBring && free.length > 0 && <span className="second">Choose a free place to bring a patient there</span>}</div>
        {!all.length && <div className="card card-pad"><Empty>No places yet. Add the rooms and beds of the emergency department under Settings.</Empty></div>}
        <Deck cards={used.map(of).map(card)} free={free.map(name => ({ id: name, name, dim: !!search && !matches(search, name), onClick: onBring && (() => onBring(name)) }))} />
      </section>
      <section>
        <div className="section-bar" style={{ marginBottom: 12 }}><h2 className="part-title">Waiting room<span>{plural(inHall.length, 'patient')}</span></h2></div>
        {inHall.length ? <Deck cards={inHall.map(card)} /> : <div className="card card-pad"><Empty>Nobody is waiting here.</Empty></div>}
      </section>
    </>
  );
}

function Bring({ to, rows, onClose, onDone }) {
  const { busy, save } = useSave(), list = [...rows].sort((a, b) => !!a.visit.place - !!b.visit.place || (a.visit.level ?? 0) - (b.visit.level ?? 0));
  return (
    <FormDialog title={`Bring a patient to ${to}`} width={480} columns={1} busy={busy} onClose={onClose} submitTone="primary" submitLabel="Bring there"
      onSubmit={async ({ visitId }) => { const done = await save('post', `/emergency/${visitId}/place`, { place: to }, data => `${personName(data.visit.patient)} is in ${to} now`); if (done) onDone(); return done; }}
      fields={[{ name: 'visitId', label: 'Patient', type: 'select', numeric: true, required: true, placeholder: list.length ? 'Choose a patient…' : 'Nobody is here', options: list.map(r => ({ value: r.id, label: `${personName(r.visit.patient)}, now in: ${placeOf(r.visit).toLowerCase() === 'waiting room' ? 'waiting room' : placeOf(r.visit)}` })) }]} />
  );
}

// ─── History ─────────────────────────────────────────────────────────────────

const middle = list => { const s = [...list].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : Math.round((s[n / 2 - 1] + s[n / 2]) / 2)) : null; };
const long = minutes => (minutes === null ? '—' : span(new Date(0), new Date(minutes * 60000)));
const inMinutes = minutes => (minutes === null ? '—' : `${minutes} min`);  // short enough for a tile
const AT_ONCE = 5;  // level 1 has no limit in the settings; the reports count it the same way
const share = (part, all) => (all ? `${Math.round((part / all) * 100)}%` : '—');

function History({ search, level, outcome, round, dates, now, clinical, onOpen }) {
  const list = useLoad('/emergency', { from: dates[0], to: dates[1] }, round), all = (list.data || []).map(r => ({ ...r, id: r.visit.id }));
  const rows = all.filter(({ visit: v }) => fits(search, v) && (!level || String(v.level) === level) && (!outcome || v.outcome === outcome));
  const seen = rows.filter(r => r.visit.seenAt && r.limitMinutes !== null), toDoctor = r => minutesOf(r.visit.arrivedAt, r.visit.seenAt), inTime = r => toDoctor(r) <= (r.limitMinutes || AT_ONCE), ended = rows.filter(r => !isHere(r.visit)), had = key => rows.filter(r => r.visit.outcome === key).length;
  return (
    <>
      <StatStrip ready={!!list.data} items={[
        { label: 'Visits', value: rows.length, icon: Users }, { label: 'Seen in time', value: share(seen.filter(inTime).length, seen.length), icon: Stethoscope, hint: 'Seen by a doctor within the time limit of the level' },
        { label: 'Until the doctor came', value: inMinutes(middle(seen.map(toDoctor))), icon: Timer, hint: 'Half of the patients waited less than this' }, { label: 'Time here', value: inMinutes(middle(ended.map(r => minutesOf(r.visit.arrivedAt, r.visit.closedAt)))), icon: Hourglass, hint: 'Half of the patients stayed less than this' },
        { label: 'Admitted', value: share(had('ADMITTED'), rows.length), icon: BedDouble }, { label: 'Left before the doctor', value: had('LEFT'), icon: LogOut },
      ]} />
      <DataTable loading={list.loading} error={list.error} onRetry={list.reload} rows={list.data && rows} onOpen={r => onOpen(r.id)} openLabel="Open" empty="No visit in this period matches." columns={[
        { label: 'Visit', nowrap: true, render: r => <Two mono top={r.visit.visitNumber} bottom={fmtShort(r.visit.arrivedAt)} /> },
        { label: 'Patient', render: r => <PatientCell patient={r.visit.patient} detail={<>{ageSex(r.visit.patient)}<br />{mrnOf(r.visit.patient)}</>} /> },
        { label: 'Level', width: 60, render: r => <Level level={r.visit.level} /> },
        { label: clinical ? 'Complaint and diagnosis' : 'Complaint', minWidth: 200, render: r => <Two top={r.visit.diagnosis || r.visit.complaint} bottom={r.visit.diagnosis && r.visit.complaint} /> },
        { label: 'Doctor', minWidth: 130, render: r => (r.visit.doctor ? <Two top={doctorName(r.visit.doctor)} bottom={r.visit.seenAt && <span style={{ color: r.limitMinutes !== null && !inTime(r) ? C.red : undefined }}>after {long(toDoctor(r))}</span>} /> : '—') },
        { label: 'Time here', nowrap: true, render: r => span(r.visit.arrivedAt, r.visit.closedAt ?? now) },
        { label: 'How it ended', render: r => { const o = OUTCOME[r.visit.outcome]; return isHere(r.visit) ? <Badge tone={STEP[r.visit.step][1]}>{STEP[r.visit.step][0]}</Badge> : <Badge tone={o?.tone}>{o?.label ?? 'Ended'}</Badge>; } },
      ]} />
    </>
  );
}

// ─── Police cases ────────────────────────────────────────────────────────────

function Police({ search, round, dates, state, setState, clinical, onOpen }) {
  const list = useLoad('/emergency', { from: dates[0], to: dates[1] }, round), all = (list.data || []).filter(r => r.visit.medicoLegal).map(r => ({ ...r, id: r.visit.id }));
  const told = r => !!r.visit.policeToldAt, open = all.filter(r => !told(r)), late = open.filter(r => minutesOf(r.visit.arrivedAt, new Date()) > 24 * 60);
  const rows = all.filter(r => matches(search, legalWord(r.visit.legalKind)) || fits(search, r.visit)).filter(r => !state || (state === 'open' ? !told(r) : state === 'unknown' ? r.visit.unknownPerson : told(r)));
  const tile = key => ({ active: state === key, onClick: () => setState(state === key ? '' : key) });
  return (
    <>
      <StatStrip ready={!!list.data} items={[
        { label: 'Cases in the register', value: all.length, icon: Gavel, active: !state, onClick: () => setState('') }, { label: 'Police not told yet', value: open.length, icon: TriangleAlert, tone: late.length ? 'red' : 'orange', hint: late.length ? `${late.length} of them came more than a day ago` : undefined, ...tile('open') },
        { label: 'Police told', value: all.filter(told).length, icon: ShieldAlert, ...tile('told') }, { label: 'Name not known', value: all.filter(r => r.visit.unknownPerson).length, icon: UserX, ...tile('unknown') },
      ]} />
      <DataTable loading={list.loading} error={list.error} onRetry={list.reload} rows={list.data && rows} onOpen={r => onOpen(r.id, 'legal')} openLabel="Open" empty="No police case in this period." columns={[
        { label: 'Visit', nowrap: true, render: r => <Two mono top={r.visit.visitNumber} bottom={fmtShort(r.visit.arrivedAt)} /> },
        { label: 'Patient', render: r => <PatientCell patient={r.visit.patient} detail={<>{ageSex(r.visit.patient)}<br />{mrnOf(r.visit.patient)}</>} /> },
        { label: 'What happened', minWidth: 220, render: r => <Two top={<strong>{legalWord(r.visit.legalKind)}</strong>} bottom={clinical && r.visit.legalStory ? short(r.visit.legalStory) : r.visit.complaint} /> },
        { label: 'Brought by', minWidth: 120, render: r => <Two top={MODES[r.visit.arrivalMode]} bottom={r.visit.broughtBy} /> },
        { label: 'Police', minWidth: 150, render: r => (r.visit.policeStation ? <Two top={r.visit.policeStation} bottom={r.visit.policeReference} /> : '—') },
        { label: 'Told', minWidth: 112, render: r => (told(r) ? <Two top={<Num>{fmtShort(r.visit.policeToldAt)}</Num>} bottom={r.visit.policeToldBy} /> : <Badge tone={late.includes(r) ? 'red' : 'orange'}>Not told yet</Badge>) },
      ]} />
      {rows.length > 0 && <div><Button icon={Printer} onClick={() => printDocument(registerPaper(rows.map(r => r.visit), dates))}>Print this register</Button></div>}
    </>
  );
}
const short = (text, most = 110) => (text.length > most ? `${text.slice(0, most).trimEnd()}…` : text);
