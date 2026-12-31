import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, BedDouble, Clock, HeartPulse, Plus, ShieldAlert, Wind } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Badge, Button, DataTable, Empty, ListHeader, ModulePage, PatientCell, Pick, Problem, Spinner, StatStrip, Tabs, Two } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { Deck, bedWord } from '../../components/module/beds';
import { useLoad, usePlace, useSave } from '../../components/module/hooks';
import { ageSex, daysBetween, doctorName, fmtDateTime, fmtShort, matches, money, mrnOf, options, personName, plural, span, unique, words } from '../../components/module/format';
import { OUTCOME, PRIORITY_TONE, SUPPORT } from './icuData';
import IcuChart from './IcuChart';

export default function ICU() {
  return <ModulePage><IcuHome /></ModulePage>;
}

function IcuHome() {
  const { hasPermission } = useAuth();
  const stays = useLoad('/icu/stays');
  const beds = useLoad('/icu/beds');
  const reload = () => { stays.reload(); beds.reload(); };
  const place = usePlace('board', reload);
  const [search, setSearch] = useState('');
  const [ward, setWard] = useState('');
  const [department, setDepartment] = useState('');
  const [asking, setAsking] = useState(false);

  const rows = useMemo(() => (stays.data || []).map(r => ({ ...r, id: r.stay.id, admission: r.stay.admission, patient: r.stay.admission.patient })), [stays.data]);
  const active = rows.filter(r => r.stay.status === 'ACTIVE');
  const requests = rows.filter(r => r.stay.status === 'REQUESTED');
  const wards = unique((beds.data || []).map(b => b.ward.wardName));
  const usable = (beds.data || []).filter(b => b.status !== 'MAINTENANCE');

  if (place.id) return <IcuChart key={place.id} id={place.id} place={place} beds={beds.data || []} onBedsChanged={beds.reload} />;

  const wanted = r => matches(search, personName(r.patient), r.patient.mrn, r.stay.stayNumber, r.stay.diagnosis, r.admission.admissionNumber, r.stay.bed?.bedNumber)
    && (!department || r.admission.department?.name === department)
    && (!ward || (r.stay.bed?.ward.wardName ?? '') === ward);

  const mayAsk = hasPermission('ICU_CREATE') || hasPermission('IPD_CREATE') || hasPermission('NURSING_CREATE');
  const tabs = [
    { key: 'board', label: 'Bed Board' },
    { key: 'patients', label: 'Patients', count: active.length },
    { key: 'requests', label: 'Requests', count: requests.length, alert: true },
    { key: 'history', label: 'History' },
  ];

  return (
    <>
      <ListHeader title="ICU" sub="Critical care beds, monitoring and daily care" search={search} onSearch={setSearch} placeholder="Search patient, MRN, diagnosis…" onRefresh={reload} loading={stays.loading} tabs={
        <Tabs tabs={tabs} value={place.tab} onChange={place.setTab}>
          <Pick label="Unit" value={ward} onChange={setWard} options={wards} all="All units" />
          {place.tab !== 'board' && <Pick label="Department" value={department} onChange={setDepartment} options={unique(rows.map(r => r.admission.department?.name))} all="All departments" />}
        </Tabs>
      }>
        {mayAsk && <Button tone="primary" icon={Plus} onClick={() => setAsking(true)}>Request ICU bed</Button>}
      </ListHeader>
      <div className="page-body gaps">
        <StatStrip ready={!!stays.data} items={[
          { label: 'Patients in ICU', value: active.length, icon: HeartPulse },
          { label: beds.data ? `Free beds of ${usable.length}` : 'Free beds', ready: !!beds.data, value: usable.filter(b => b.status === 'AVAILABLE').length, icon: BedDouble },
          { label: 'On ventilator / NIV', value: active.filter(r => ['INVASIVE', 'NIV'].includes(r.ventilation?.support)).length, icon: Wind },
          { label: 'On vasopressors', value: active.filter(r => r.vasopressors > 0).length, icon: Activity },
          { label: 'With alarms now', value: active.filter(r => r.alerts?.length).length, icon: AlertTriangle, tone: 'red' },
          { label: 'Vitals overdue', value: active.filter(r => r.overdue).length, icon: Clock, tone: 'orange', hint: 'Nothing charted for 2 hours' },
        ]} />
        {place.tab === 'board' && <Board beds={beds} rows={active} error={stays.error} ward={ward} search={search} wanted={wanted} onOpen={r => place.open(r.id)} onAsk={mayAsk ? admission => setAsking(admission) : null} />}
        {place.tab === 'patients' && <Patients list={stays} rows={active.filter(wanted)} onOpen={r => place.open(r.id)} />}
        {place.tab === 'requests' && <Requests list={stays} rows={rows.filter(r => ['REQUESTED', 'DECLINED'].includes(r.stay.status) && wanted(r)).sort((a, b) => (b.stay.status === 'REQUESTED') - (a.stay.status === 'REQUESTED'))} onOpen={r => place.open(r.id, 'request')} />}
        {place.tab === 'history' && <History list={stays} rows={rows.filter(r => r.stay.status === 'COMPLETED' && wanted(r))} onOpen={r => place.open(r.id)} />}
      </div>
      {asking && <RequestDialog admission={asking === true ? null : asking} busyIds={[...active, ...requests].map(r => r.admission.id)} onClose={() => setAsking(false)} onDone={id => { reload(); place.open(id, 'request'); }} />}
    </>
  );
}

// ─── Bed board ───────────────────────────────────────────────────────────────

function Board({ beds, rows, error, ward, search, wanted, onOpen, onAsk }) {
  // Somebody admitted straight into an ICU bed has no ICU record yet, but the bed is not free either.
  const inHouse = useLoad('/admissions/active');
  if (beds.error && !beds.data) return <Problem text={beds.error} onRetry={beds.reload} />;
  if (!beds.data) return <Spinner />;
  const units = unique(beds.data.map(b => b.ward.wardName)).filter(name => !ward || name === ward);
  if (!units.length) return <Empty>No ICU beds yet. Add a ward of type ICU or NICU with its beds under Wards &amp; Beds.</Empty>;
  const byBed = new Map(rows.map(r => [r.stay.bed?.id, r]));
  const admitted = new Map((inHouse.data || []).map(a => [a.bed?.id, a]));

  return (
    <>
      {error && <Problem text={error} />}
      {units.map(unit => {
        const list = beds.data.filter(b => b.ward.wardName === unit).sort((a, b) => a.bedNumber.localeCompare(b.bedNumber, undefined, { numeric: true }));
        const used = list.filter(b => byBed.has(b.id) || b.status === 'OCCUPIED'), empty = list.filter(b => !used.includes(b));
        return (
          <section key={unit}>
            <h2 className="part-title" style={{ margin: '4px 0 12px' }}>{unit}<span>{[`${used.length} of ${list.length} beds in use`, list[0].ward.floor].filter(Boolean).join(' · ')}</span></h2>
            <Deck cards={used.map(bed => {
              const row = byBed.get(bed.id);
              return row ? <PatientBed key={bed.id} bed={bed} row={row} dim={!!search && !wanted(row)} onOpen={() => onOpen(row)} /> : <OtherBed key={bed.id} bed={bed} admission={admitted.get(bed.id)} onAsk={onAsk} />;
            })} free={empty.map(b => {
              const free = b.status === 'AVAILABLE';
              return { id: b.id, name: b.bedNumber, word: b.status === 'MAINTENANCE' ? 'Being cleaned' : bedWord(b.status), off: !free, detail: free && b.chargePerDay > 0 && `${money(b.chargePerDay)} a day`, dim: !!search && !matches(search, b.bedNumber) };
            })} />
          </section>
        );
      })}
    </>
  );
}

const Reading = ({ label, value, unit, alarm }) => (
  <span style={{ minWidth: 0 }}>
    <span className="second" style={{ margin: 0, fontSize: 13 }}>{label}</span>
    <strong style={{ fontSize: 18, letterSpacing: '-.01em', color: alarm ? C.red : undefined }}>{value ?? '—'}</strong>
    {value !== null && value !== undefined && <span style={{ fontSize: 13, color: C.mut }}>{unit}</span>}
  </span>
);

function PatientBed({ bed, row, dim, onOpen }) {
  const { stay, vitals: v, alerts, overdue, ventilation, vasopressors, sofa, patient, admission } = row;
  const has = text => alerts?.some(a => a.startsWith(text));
  return (
    <button type="button" onClick={onOpen} className={alerts?.length ? 'card bed alarm' : 'card bed'} style={{ opacity: dim ? 0.35 : 1 }}>
      <span className="bed-top"><strong>{bed.bedNumber}</strong><span style={{ color: C.mut }}>Day {daysBetween(stay.admittedAt) + 1}</span></span>
      <strong style={{ fontSize: 16 }}>{personName(patient)}</strong>
      <span className="second" style={{ margin: 0 }}>{ageSex(patient)}, {admission.department?.name}</span>
      <span className="bed-why">{stay.diagnosis || stay.reason}</span>
      <span className="bed-signs">
        <Reading label="Pulse" value={v?.heartRate} alarm={has('Heart')} />
        <Reading label="MAP" value={v?.map} alarm={has('MAP')} />
        <Reading label="SpO₂" value={v?.spo2} unit="%" alarm={has('SpO')} />
        <Reading label="Temp." value={v?.temperature} unit="°" alarm={has('Temp')} />
      </span>
      <span style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {alerts?.map(a => <Badge key={a} tone="red"><AlertTriangle size={13} />{a}</Badge>)}
        {overdue && <Badge tone="orange"><Clock size={13} />Vitals overdue</Badge>}
        {ventilation && <Badge tone="blue">{SUPPORT[ventilation.support]}{ventilation.mode ? ` ${ventilation.mode}` : ''}{ventilation.fio2 ? ` · ${ventilation.fio2}%` : ''}</Badge>}
        {vasopressors > 0 && <Badge tone="blue">{plural(vasopressors, 'vasopressor')}</Badge>}
        {stay.isolation && stay.isolation !== 'NONE' && <Badge tone="orange"><ShieldAlert size={13} />{words(stay.isolation)} isolation</Badge>}
        {stay.codeStatus && stay.codeStatus !== 'FULL_CODE' && <Badge>{stay.codeStatus === 'COMFORT_CARE' ? 'Comfort care' : stay.codeStatus}</Badge>}
        {sofa && <Badge>SOFA {sofa.total}</Badge>}
      </span>
    </button>
  );
}

/** Somebody lies in this bed, but the ICU has not opened a record. */
function OtherBed({ bed, admission, onAsk }) {
  return (
    <div className="card bed">
      <span className="bed-top"><strong>{bed.bedNumber}</strong><Badge tone="orange">No ICU record</Badge></span>
      {admission ? <strong style={{ fontSize: 16 }}>{personName(admission.patient)}</strong> : <span>In use</span>}
      {admission && <span className="second" style={{ margin: 0 }}>{ageSex(admission.patient)}, {admission.department?.name}</span>}
      {admission && onAsk && <Button small style={{ alignSelf: 'flex-start', marginTop: 12 }} onClick={() => onAsk(admission)}>Start ICU record</Button>}
    </div>
  );
}

// ─── Lists ───────────────────────────────────────────────────────────────────

const patientColumns = [
  { label: 'ICU number', render: r => <Two mono top={r.stay.stayNumber} bottom={<span style={{ fontFamily: 'inherit' }}>{r.admission.admissionNumber}</span>} /> },
  { label: 'Patient', render: r => <PatientCell patient={r.patient} detail={<>{ageSex(r.patient)}<br />{mrnOf(r.patient)}</>} /> },
];

function Patients({ list, rows, onOpen }) {
  return <DataTable loading={list.loading} error={list.error} onRetry={list.reload} rows={list.data && rows} onOpen={onOpen} empty="Nobody in the ICU matches this search." tint={r => (r.alerts?.length ? 'color-mix(in srgb, var(--redsoft) 40%, var(--card))' : undefined)} columns={[
    ...patientColumns,
    { label: 'Bed', nowrap: true, render: r => <Two top={r.stay.bed?.bedNumber} bottom={r.stay.bed?.ward.wardName} /> },
    { label: 'Diagnosis', minWidth: 145, render: r => <Two top={r.stay.diagnosis} bottom={`${r.admission.department?.name ?? ''} · ${doctorName(r.stay.intensivist)}`} /> },
    { label: 'Support', render: r => <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>{r.ventilation && <Badge tone="purple">{SUPPORT[r.ventilation.support]}</Badge>}{r.vasopressors > 0 && <Badge tone="orange">{plural(r.vasopressors, 'vasopressor')}</Badge>}{!r.ventilation && !r.vasopressors && '—'}</div> },
    { label: 'SOFA', align: 'right', render: r => r.sofa?.total ?? '—' },
    { label: 'Last vitals and alarms', minWidth: 170, render: r => (
      <>
        {r.vitals ? <Two top={`HR ${r.vitals.heartRate ?? '—'} · MAP ${r.vitals.map ?? '—'} · SpO₂ ${r.vitals.spo2 ?? '—'}%`} bottom={`${span(r.vitals.recordedAt)} ago`} /> : '—'}
        {(r.alerts?.length > 0 || r.overdue) && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>{r.alerts?.map(a => <Badge key={a} tone="red">{a}</Badge>)}{r.overdue && <Badge tone="orange">Vitals overdue</Badge>}</div>}
      </>
    ) },
  ]} />;
}

function Requests({ list, rows, onOpen }) {
  return <DataTable loading={list.loading} error={list.error} onRetry={list.reload} rows={list.data && rows} onOpen={onOpen} openLabel={r => (r.stay.status === 'REQUESTED' ? 'Review' : 'Open')} empty="No ICU requests." columns={[
    ...patientColumns,
    { label: 'Priority', render: r => <Badge tone={PRIORITY_TONE[r.stay.priority]}>{words(r.stay.priority)}</Badge> },
    { label: 'Why ICU', minWidth: 260, render: r => <Two top={r.stay.reason} bottom={r.stay.supportNeeded && `Needs: ${r.stay.supportNeeded}`} /> },
    { label: 'From', render: r => <Two top={r.stay.requestedFrom} bottom={r.stay.requestedBy} /> },
    { label: 'Asked', nowrap: true, render: r => <Two top={r.stay.status === 'REQUESTED' ? `${span(r.stay.requestedAt)} ago` : fmtDateTime(r.stay.requestedAt)} bottom={r.stay.status === 'REQUESTED' ? fmtDateTime(r.stay.requestedAt) : null} /> },
    { label: 'Status', render: r => <Badge tone={r.stay.status === 'REQUESTED' ? 'orange' : 'gray'}>{r.stay.status === 'REQUESTED' ? 'Waiting' : 'Declined'}</Badge> },
  ]} />;
}

function History({ list, rows, onOpen }) {
  return <DataTable loading={list.loading} error={list.error} onRetry={list.reload} rows={list.data && rows} onOpen={onOpen} empty="No finished ICU stays yet." columns={[
    ...patientColumns,
    { label: 'Diagnosis', minWidth: 145, render: r => <Two top={r.stay.diagnosis} bottom={r.admission.department?.name} /> },
    { label: 'In the ICU', nowrap: true, render: r => <Two top={span(r.stay.admittedAt, r.stay.endedAt)} bottom={`${fmtShort(r.stay.admittedAt)} to ${fmtShort(r.stay.endedAt)}`} /> },
    { label: 'Outcome', render: r => <Badge tone={OUTCOME[r.stay.outcome]?.tone}>{OUTCOME[r.stay.outcome]?.label ?? words(r.stay.outcome)}</Badge> },
  ]} />;
}

// ─── New request ─────────────────────────────────────────────────────────────

function RequestDialog({ admission, busyIds, onClose, onDone }) {
  const inHouse = useLoad('/admissions/active');
  const { busy, save } = useSave();
  const list = (inHouse.data || []).filter(a => !busyIds.includes(a.id)).sort((a, b) => personName(a.patient).localeCompare(personName(b.patient)));
  return (
    <FormDialog title="Request an ICU bed" sub="The ICU team sees the request at once and accepts or declines it." width={640} columns={2} onClose={onClose} busy={busy} submitLabel="Send request" submitTone="primary"
      initial={{ admissionId: admission?.id ?? '', priority: 'URGENT', diagnosis: admission?.admissionReason ?? '' }}
      note={inHouse.error && <Problem text={inHouse.error} onRetry={inHouse.reload} />}
      change={(v, name) => (name === 'admissionId' && !v.diagnosis ? { diagnosis: list.find(a => String(a.id) === v.admissionId)?.admissionReason ?? '' } : null)}
      onSubmit={async body => { const made = await save('post', '/icu/stays', body, 'Request sent to the ICU team'); if (made) onDone(made.stay.id); return made; }}
      fields={[
        { name: 'admissionId', label: 'Patient', type: 'select', required: true, numeric: true, span: 'all', disabled: !!admission, placeholder: inHouse.loading ? 'Loading patients…' : 'Choose an admitted patient…',
          options: (admission ? [admission] : list).map(a => ({ value: a.id, label: `${personName(a.patient)} · ${a.patient.mrn} · ${a.ward?.wardName ?? 'No ward'} ${a.bed?.bedNumber ?? ''}` })) },
        { name: 'priority', label: 'Priority', type: 'select', required: true, options: options(['EMERGENCY', 'URGENT', 'ELECTIVE']) },
        { name: 'supportNeeded', label: 'Support needed', suggestions: ['Ventilator', 'Non-invasive ventilation (BiPAP)', 'High-flow oxygen', 'Vasopressors', 'Dialysis', 'Close monitoring after surgery'], placeholder: 'Ventilator, vasopressors…' },
        { name: 'reason', label: 'Why ICU care is needed', type: 'textarea', required: true, placeholder: 'What changed, latest vitals, what was tried' },
        { name: 'diagnosis', label: 'Diagnosis', type: 'textarea', rows: 2 },
      ]} />
  );
}
