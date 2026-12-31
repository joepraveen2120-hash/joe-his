import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Layers, PhoneCall, Plus, Printer } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Badge, Button, DateRange, Empty, ListHeader, ModulePage, Pick, Problem, Spinner, StatStrip, Tabs, Two } from '../../components/module/ui';
import { Queue, QueueList, QueuePanel, QueueRow } from '../../components/module/queue';
import { nameOf } from '../../components/module/care';
import { Drafts, useLoad, useNotify, useNow, usePlace } from '../../components/module/hooks';
import { loadCatalogue, sampleName, testKinds, testOf, useCatalogue } from '../../components/module/labtests';
import { daysFromNow, doctorName, fmtWhen, isoDate, matches, personName, plural, signedInDoctor } from '../../components/module/format';
import { NewOrder, priorityTag } from './LabForms';
import LabPanel from './LabPanel';
import { PRIORITY, STEPS, byUrgency, isOpen, isProcedure, labelNumber, limitsText, mustCall, readings, resultLine, stateOf, stepOf, stoppedControl, waitOf } from './labData';
import { printLabels } from './labels';

export default function Lab() { return <ModulePage><LabHome /></ModulePage>; }

const kindOf = o => testOf(o.testName)?.kind ?? (isProcedure(o) ? 'Procedures' : o.testCategory || 'Other');
const newer = (a, b) => String(b.modifiedDate ?? '').localeCompare(String(a.modifiedDate ?? ''));

function LabHome() {
  const { user, hasPermission } = useAuth();
  const notify = useNotify(), now = useNow(), place = usePlace('open'), { go } = place, catalogue = useCatalogue(), limits = limitsText(catalogue.limits), kinds = testKinds();
  const [round, setRound] = useState(0), again = useCallback(() => setRound(n => n + 1), []);
  const [search, setSearch] = useState(''), [kind, setKind] = useState(''), [priority, setPriority] = useState(''), [step, setStep] = useState('');
  const [dates, setDates] = useState([daysFromNow(-30), isoDate()]);
  const [saved, setSaved] = useState(null);     // the order as the last step left it, until the list is loaded again
  const [forms, setForms] = useState({});       // which form is open for which order, so that a look at another one loses nothing
  const drafts = useRef({});

  const past = place.tab === 'history', open = useLoad('/lab/orders', { open: true }, round), old = useLoad(past ? '/lab/orders' : null, { from: dates[0], to: dates[1] }, round), list = past ? old : open;
  const today = useLoad('/lab/today', null, round), controls = useLoad('/lab/controls', { days: 1 }, round);
  const places = useLoad('/admissions/places', null, round), doctors = useLoad(hasPermission('LAB_CREATE', 'LAB_EDIT') ? '/doctors/active' : null), spotOf = o => places.data?.[o.patient?.id];
  // New orders and results of others come in by themselves
  useEffect(() => { const timer = setInterval(again, 60000); return () => clearInterval(timer); }, [again]);

  const all = useMemo(() => (list.data || []).filter(o => o.testCategory !== 'Radiology' && (past ? o.status === 'RELEASED' : isOpen(o))), [list.data, past]);
  const shown = useMemo(() => all.filter(o => (!kind || kindOf(o) === kind) && (!priority || o.priority === priority) && (past || !step || (step === 'call' ? mustCall(o) : stepOf(o) === step))
    && matches(search, personName(o.patient), o.patient?.mrn, o.testName, o.testCategory, o.orderNumber, labelNumber(o), o.doctor && doctorName(o.doctor), o.collectedBy, o.technician, places.data?.[o.patient?.id]?.bed, places.data?.[o.patient?.id]?.ward, stateOf(o)[0]))
    .sort(past ? (a, b) => String(b.releasedAt).localeCompare(String(a.releasedAt)) : byUrgency(now)), [all, past, kind, priority, step, search, places.data, now]);

  // The order in the address, otherwise the most urgent one
  const wanted = Number(place.param('order')) || null, near = (list.data || []).find(o => o.id === wanted);
  const far = useLoad(wanted && list.data && !near && saved?.id !== wanted ? `/lab/orders/${wanted}` : null, null, round);
  const chosen = wanted ? [saved, near, far.data].filter(o => o?.id === wanted).sort(newer)[0] : shown[0];
  const pick = id => go({ order: id }, true);

  // A scanned label opens its order
  const asked = place.param('find'), found = useLoad(asked ? `/lab/orders/number/${encodeURIComponent(asked)}` : null);
  useEffect(() => {
    if (!asked) return;
    if (found.data) go({ find: null, order: found.data.id, tab: isOpen(found.data) ? null : 'history' }, true);
    else if (found.error) { notify(`There is no order with the number ${asked}.`, 'error'); go({ find: null }, true); }
  }, [asked, found.data, found.error, go, notify]);

  const adding = !!place.param('new') && hasPermission('LAB_CREATE'), who = place.param('patient'), patient = useLoad(adding && who ? `/patients/${who}` : null);
  const count = key => all.filter(o => (key === 'call' ? mustCall(o) : stepOf(o) === key)).length, toLabel = shown.filter(o => stepOf(o) === 'collect' && !isProcedure(o));
  const tile = key => ({ onClick: () => setStep(step === key ? '' : key), active: step === key });
  const waiting = open.data?.filter(o => o.testCategory !== 'Radiology').length;
  const me = user?.role === 'DOCTOR' ? `Dr. ${nameOf(user)}` : nameOf(user);

  return (
    <Drafts.Provider value={drafts}>
      <ListHeader title="Laboratory" sub={waiting !== undefined && today.data ? `${plural(waiting, 'open order')}, ${plural(today.data.released, 'result')} released today` : 'Every sample from the order to the result'} search={search} onSearch={setSearch} placeholder="Search patient, test, label…" onRefresh={again} loading={list.loading}
        tabs={(
          <Tabs tabs={[{ key: 'open', label: 'Open Orders', count: waiting }, { key: 'history', label: 'History' }]} value={place.tab} onChange={tab => go({ tab, order: null }, true)}>
            {past && <DateRange from={dates[0]} to={dates[1]} onChange={(from, to) => setDates([from, to])} />}
            <Pick label="Kind of test" all="All kinds" value={kind} onChange={setKind} options={[...kinds, ...new Set(all.map(kindOf).filter(k => !kinds.includes(k)))]} width={160} />
            <Pick label="Priority" all="Any priority" value={priority} onChange={setPriority} options={Object.entries(PRIORITY).map(([value, [label]]) => ({ value, label }))} width={150} />
          </Tabs>
        )}>
        {!past && <Button icon={Printer} disabled={!toLabel.length} title={toLabel.length ? `Labels for ${plural(toLabel.length, 'sample')} to collect` : 'No sample has to be collected'} onClick={() => printLabels(toLabel, o => spotOf(o)?.bed)}>Print labels</Button>}
        {hasPermission('LAB_CREATE') && <Button tone="primary" icon={Plus} onClick={() => go({ new: 1 })}>New order</Button>}
      </ListHeader>

      <Queue open={!!wanted}
        tiles={!catalogue.ready ? <Problem text={`The normal ranges could not be loaded. ${catalogue.error}`} onRetry={loadCatalogue} /> : !past && (
          <StatStrip chain ready={!!open.data} items={[
            { label: 'All open', value: all.length, icon: Layers, onClick: () => setStep(''), active: !step },
            ...STEPS.map((s, i) => ({ label: s.label, value: count(s.key), icon: s.icon, next: i < STEPS.length - 1, ...tile(s.key) })), { label: 'Call the ward', value: count('call'), icon: PhoneCall, tone: 'red', ...tile('call') },
          ]} />
        )}
        list={(
          <QueueList title={past ? 'Released results' : step === 'call' ? 'Call the ward' : STEPS.find(s => s.key === step)?.label ?? 'All open orders'} side={past ? 'Newest first' : 'Most urgent first'} hint={past ? undefined : limits} label={past ? 'Released results' : 'Open orders'}
            loading={!list.data} error={list.error} onRetry={list.reload} foot={shown.length > 200 && `${shown.length - 200} more. Search or choose fewer days to see them.`}
            heads={past ? [['Patient', 27], ['Test', 25], ['Result', 27], ['Released']] : [['Patient', 34], ['Test', 29], ['Waiting, limit', 18, limits], ['Step']]}
            empty={<Empty>{all.length ? 'Nothing fits this search and these filters.' : past ? 'No result was released from an order of these days.' : 'No order is open.'}{search && !past && ' Released results are in the history.'}</Empty>}
            rows={shown.slice(0, 200).map(o => <Row key={o.id} {...{ o, past, now }} spot={spotOf(o)} on={o.id === chosen?.id} onPick={() => pick(o.id)} />)} />
        )}
        panel={chosen ? (
          <LabPanel key={chosen.id} o={chosen} spot={spotOf(chosen)} stopped={!past && stoppedControl(chosen, controls.data)} me={me} doctors={doctors.data} form={forms[chosen.id] ?? null} setForm={form => setForms(f => ({ ...f, [chosen.id]: form }))} onBack={wanted ? () => go({ order: null }, true) : null}
            onSaved={o => { setSaved(o); go({ order: o.id }, true); again(); }} onStale={() => { setSaved(null); again(); }} onGone={() => { go({ order: null }, true); again(); }} />
        ) : wanted && (far.loading || !list.data) ? <QueuePanel label="Chosen order"><Spinner /></QueuePanel> : wanted && far.error ? <QueuePanel label="Chosen order" onBack={() => go({ order: null }, true)}><Empty>This order does not exist any more.</Empty></QueuePanel> : null} />
      {adding && (!who || patient.data || patient.error) && (
        <NewOrder patient={patient.data} doctors={doctors.data} me={signedInDoctor(doctors.data || [], user)?.id} onClose={() => go({ new: null, patient: null }, true)} onSaved={o => { setSaved(o); setStep(''); go({ new: null, patient: null, order: o.id, tab: null }, true); again(); }} />
      )}
    </Drafts.Provider>
  );
}

function Row({ o, past, now, spot, on, onPick }) {
  const priority = priorityTag(o), [state, tone] = stateOf(o), call = mustCall(o);
  return (
    <QueueRow patient={o.patient} bed={spot?.bed} on={on} onPick={onPick}>
      <td><Two top={o.testName} bottom={<>{priority && <strong style={{ marginRight: 7, color: C[priority[1] === 'red' ? 'red' : 'amber'] }}>{priority[0]}</strong>}{isProcedure(o) ? 'Procedure' : sampleName(o.sampleType || testOf(o.testName)?.sample) || o.testCategory}</>} /></td>
      {past ? (
        <><td><Two top={<span className="queue-line">{resultLine(o) || '—'}</span>} bottom={[...new Set(readings(o).filter(r => r.flag).map(r => r.flag))].join(', ')} /></td><td style={{ whiteSpace: 'nowrap' }}>{fmtWhen(o.releasedAt)}</td></>
      ) : (
        <><td><Wait {...waitOf(o, now)} /></td><td><Two top={<Badge tone={call ? 'red' : tone ?? 'gray'}>{call ? 'Call the ward' : state}</Badge>} bottom={call && state} /></td></>
      )}
    </QueueRow>
  );
}

function Wait({ text, limit, share, late }) {
  return (
    <div className="queue-time">
      <span><strong className={late ? 'late' : undefined}>{text}</strong><span>{limit}</span></span>
      <span aria-hidden="true"><i style={{ width: `${Math.min(100, Math.max(3, share * 100))}%`, background: `var(--${late ? 'bad' : share > 0.6 ? 'warn' : 'brand'})` }} /></span>
    </div>
  );
}
