import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCheck, Layers, PackageMinus, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, Choice, DateRange, Empty, ListHeader, ModulePage, Spinner, StatStrip, Tabs, Two } from '../../components/module/ui';
import { Queue, QueueList, QueuePanel, QueueRow } from '../../components/module/queue';
import { nameOf } from '../../components/module/care';
import { Drafts, useLoad, useNotify, useNow, usePlace } from '../../components/module/hooks';
import { daysFromNow, doctorName, fmtSince, fmtWhen, isoDate, matches, moneyExact, personName, signedInDoctor, span } from '../../components/module/format';
import { PrescriptionForm } from './PharmacyForms';
import PharmacyPanel from './PharmacyPanel';
import MedicineList from './MedicineList';
import { STEPS, isLow, isOpen, priceOf, problemsOf, reasonOf, stateOf } from './pharmacyData';

export default function Pharmacy() { return <ModulePage><PharmacyHome /></ModulePage>; }

/** The list of medicines alone, for those who keep the lists but do not work in the pharmacy */
export function Medicines() { return <ModulePage><MedicineList title="Medicine Master" sub="Names, stock and prices" /></ModulePage>; }

const newer = (a, b) => String(b.modifiedDate ?? '').localeCompare(String(a.modifiedDate ?? ''));

function PharmacyHome() {
  const place = usePlace('open'), open = useLoad('/pharmacy/orders', { open: true }, 0);
  const tabs = tools => <Tabs tabs={[{ key: 'open', label: 'Queue', count: open.data?.length }, { key: 'history', label: 'History' }, { key: 'medicines', label: 'Medicine Master' }]} value={place.tab} onChange={tab => place.go({ tab, order: null, stock: null }, true)}>{tools}</Tabs>;
  return place.tab === 'medicines' ? <MedicineList title="Pharmacy" sub="Medicines, stock and prices" tabs={tabs} first={place.param('stock')} /> : <Prescriptions {...{ place, open, tabs }} />;
}

function Prescriptions({ place, open, tabs }) {
  const { user, hasPermission } = useAuth(), { go } = place;
  const notify = useNotify(), now = useNow(), today = isoDate();
  const [round, setRound] = useState(0);
  const [search, setSearch] = useState(''), [step, setStep] = useState(''), [state, setState] = useState('');
  const [dates, setDates] = useState([daysFromNow(-30), today]);
  const [saved, setSaved] = useState(null);     // the prescription as the last step left it, until the list is loaded again
  const [forms, setForms] = useState({});       // which form is open for which one, so that a look at another one loses nothing
  const drafts = useRef({});

  const { reload } = open, again = useCallback(() => { setRound(n => n + 1); reload(); }, [reload]);
  const past = place.tab === 'history', old = useLoad(past ? '/pharmacy/orders' : null, { from: dates[0], to: dates[1] }, round), list = past ? old : open;
  const places = useLoad('/admissions/places', null, round), medicines = useLoad('/medicines', null, round), done = useLoad('/pharmacy/orders', { from: today, to: today }, round);
  const doctors = useLoad(hasPermission('PHARMACY_CREATE') ? '/doctors/active' : null), spotOf = o => places.data?.[o.patient?.id];
  // New prescriptions come in by themselves
  useEffect(() => { const timer = setInterval(again, 60000); return () => clearInterval(timer); }, [again]);

  const all = useMemo(() => (list.data || []).filter(o => isOpen(o) !== past), [list.data, past]);
  const shown = useMemo(() => all.filter(o => (past ? !state || o.status === state : !step || o.status === step)
    && matches(search, personName(o.patient), o.patient?.mrn, o.orderNumber, o.doctor && doctorName(o.doctor), reasonOf(o), ...o.items.map(i => i.medicineName), places.data?.[o.patient?.id]?.bed, places.data?.[o.patient?.id]?.ward))
    .sort((a, b) => (past ? String(b.dispensedAt ?? b.modifiedDate).localeCompare(String(a.dispensedAt ?? a.modifiedDate)) : String(a.createdDate).localeCompare(String(b.createdDate)))), [all, past, state, step, search, places.data]);

  // The prescription in the address, otherwise the one that waits longest
  const wanted = Number(place.param('order')) || null, near = (list.data || []).find(o => o.id === wanted);
  const far = useLoad(wanted && list.data && !near && saved?.id !== wanted ? `/pharmacy/orders/${wanted}` : null, null, round);
  const chosen = wanted ? [saved, near, far.data].filter(o => o?.id === wanted).sort(newer)[0] : shown[0];
  const back = () => go({ order: null }, true);

  // The number on a printed prescription opens it
  const asked = place.param('find'), found = useLoad(asked ? `/pharmacy/orders/number/${encodeURIComponent(asked)}` : null);
  useEffect(() => {
    if (!asked) return;
    if (found.data) go({ find: null, order: found.data.id, tab: isOpen(found.data) ? null : 'history' }, true);
    else if (found.error) { notify(`There is no prescription with the number ${asked}.`, 'error'); go({ find: null }, true); }
  }, [asked, found.data, found.error, go, notify]);

  const adding = !!place.param('new') && hasPermission('PHARMACY_CREATE'), who = place.param('patient'), patient = useLoad(adding && who ? `/patients/${who}` : null);
  const count = key => all.filter(o => o.status === key).length, low = medicines.data?.filter(m => m.status === 'ACTIVE' && isLow(m)).length;

  return (
    <Drafts.Provider value={drafts}>
      <ListHeader title="Pharmacy" sub="From the prescription to the medicine" search={search} onSearch={setSearch} placeholder="Search patient, medicine…" onRefresh={again} loading={list.loading}
        tabs={tabs(past && <><DateRange from={dates[0]} to={dates[1]} onChange={(from, to) => setDates([from, to])} /><Choice label="State" value={state} onChange={setState} options={[['', 'All'], ['DISPENSED', 'Dispensed'], ['CANCELLED', 'Cancelled']]} /></>)}>
        {hasPermission('PHARMACY_CREATE') && <Button tone="primary" icon={Plus} onClick={() => go({ new: 1 })}>New prescription</Button>}
      </ListHeader>

      <Queue open={!!wanted}
        tiles={!past && (
          <StatStrip chain ready={!!open.data} items={[
            { label: 'All open', value: all.length, icon: Layers, onClick: () => setStep(''), active: !step },
            ...STEPS.map((s, i) => ({ label: s.label, value: count(s.key), icon: s.icon, next: i < STEPS.length - 1, onClick: () => setStep(step === s.key ? '' : s.key), active: step === s.key })),
            { label: 'Dispensed today', ready: true, value: done.data?.filter(o => o.status === 'DISPENSED').length ?? '—', icon: CheckCheck, onClick: () => { setDates([today, today]); setState('DISPENSED'); go({ tab: 'history', order: null }, true); } },
            { label: 'Medicines running low', ready: true, value: low ?? '—', icon: PackageMinus, tone: low ? 'orange' : undefined, onClick: () => go({ tab: 'medicines', order: null, stock: 'low' }, true) },
          ]} />
        )}
        list={(
          <QueueList title={past ? 'Dispensed and cancelled' : STEPS.find(s => s.key === step)?.label ?? 'All open prescriptions'} side={past ? 'Newest first' : 'Longest waiting first'} label={past ? 'History' : 'Open prescriptions'}
            loading={!list.data} error={list.error} onRetry={list.reload} foot={shown.length > 200 && `${shown.length - 200} more. Search or choose fewer days to see them.`}
            heads={past ? [['Patient', 31], ['Medicines', 33], ['Amount', 14], ['State']] : [['Patient', 32], ['Medicines', 35], ['Waiting', 14], ['Step']]}
            empty={<Empty>{all.length ? 'Nothing fits this search and these filters.' : past ? 'Nothing was dispensed for a prescription of these days.' : 'No prescription is open.'}{search && !past && ' Older ones are in the history.'}</Empty>}
            rows={shown.slice(0, 200).map(o => <Row key={o.id} {...{ o, past, now }} spot={spotOf(o)} on={o.id === chosen?.id} onPick={() => go({ order: o.id }, true)} />)} />
        )}
        panel={chosen ? (
          <PharmacyPanel key={chosen.id} o={chosen} spot={spotOf(chosen)} me={nameOf(user)} medicines={medicines.data || []} form={forms[chosen.id] ?? null} setForm={form => setForms(f => ({ ...f, [chosen.id]: form }))} onBack={wanted ? back : null} onStale={() => { setSaved(null); again(); }}
            onSaved={o => { setSaved(o); go({ order: o.id }, true); again(); }} />
        ) : wanted && (far.loading || !list.data) ? <QueuePanel label="Chosen prescription"><Spinner /></QueuePanel> : wanted && far.error ? <QueuePanel label="Chosen prescription" onBack={back}><Empty>This prescription does not exist any more.</Empty></QueuePanel> : null} />

      {adding && medicines.data && (!who || patient.data || patient.error) && (
        <PrescriptionForm patient={patient.data} doctors={doctors.data} me={signedInDoctor(doctors.data || [], user)?.id} medicines={medicines.data} onClose={() => go({ new: null, patient: null }, true)}
          onSaved={o => { setSaved(o); setStep(''); go({ new: null, patient: null, order: o.id, tab: null }, true); again(); }} />
      )}
    </Drafts.Provider>
  );
}

function Row({ o, past, now, spot, on, onPick }) {
  const [state, tone] = stateOf(o), short = !past && o.items.some(i => problemsOf(i).length);
  return (
    <QueueRow patient={o.patient} bed={spot?.bed} on={on} onPick={onPick}>
      <td><Two top={<span className="rx-names">{o.items.map(i => i.medicineName).join(', ') || '—'}</span>} bottom={[o.doctor && doctorName(o.doctor), reasonOf(o)].filter(Boolean).join(' · ')} /></td>
      {past ? <><td style={{ whiteSpace: 'nowrap' }}>{o.totalAmount ? moneyExact(priceOf(o)) : '—'}</td><td><Two top={<Badge tone={tone}>{state}</Badge>} bottom={fmtWhen(o.dispensedAt ?? o.modifiedDate)} /></td></>
        : <><td><Two top={span(o.createdDate, new Date(now))} bottom={`since ${fmtSince(o.createdDate)}`} /></td><td><Two top={<Badge tone={tone}>{state}</Badge>} bottom={short && <span style={{ color: 'var(--amb)' }}>Check the stock</span>} /></td></>}
    </QueueRow>
  );
}
