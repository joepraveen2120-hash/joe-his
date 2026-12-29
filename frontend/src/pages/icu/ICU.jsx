import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, BedDouble, Clock, HeartPulse, Plus, ShieldAlert, Wind } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C, S, TONES } from '../../components/module/theme';
import { Badge, Button, DataTable, Empty, ListHeader, ModulePage, Num, PatientCell, Pick, Problem, Spinner, StatStrip, Tabs, Two } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { useLoad, usePlace, useSave } from '../../components/module/hooks';
import { ageSex, doctorName, fmtDateTime, fmtShort, matches, options, personName, plural, span, toDate, unique, words } from '../../components/module/format';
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

  const wanted = r => matches(search, personName(r.patient), r.patient.mrn, r.stay.stayNumber, r.stay.diagnosis, r.admission.admissionNumber)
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
      <ListHeader title="ICU" sub="Critical care beds, monitoring and daily care" search={search} onSearch={setSearch} placeholder="Search patient, MRN, diagnosis…" onRefresh={reload} loading={stays.loading}>
        {mayAsk && <Button tone="primary" icon={Plus} onClick={() => setAsking(true)}>Request ICU Bed</Button>}
      </ListHeader>
      <StatStrip items={[
        { label: 'Patients in ICU', value: active.length, icon: HeartPulse, tone: 'blue' },
        { label: `Free beds of ${usable.length}`, value: usable.filter(b => b.status === 'AVAILABLE').length, icon: BedDouble, tone: 'green' },
        { label: 'On ventilator / NIV', value: active.filter(r => ['INVASIVE', 'NIV'].includes(r.ventilation?.support)).length, icon: Wind, tone: 'purple' },
        { label: 'On vasopressors', value: active.filter(r => r.vasopressors > 0).length, icon: Activity, tone: 'orange' },
        { label: 'With alarms now', value: active.filter(r => r.alerts?.length).length, icon: AlertTriangle, tone: 'red' },
        { label: 'Vitals overdue', value: active.filter(r => r.overdue).length, icon: Clock, tone: 'orange', hint: 'Nothing charted for 2 hours' },
      ]} />
      <Tabs tabs={tabs} value={place.tab} onChange={place.setTab}>
        <Pick label="Unit" value={ward} onChange={setWard} options={wards} all="All units" />
        {place.tab !== 'board' && <Pick label="Department" value={department} onChange={setDepartment} options={unique(rows.map(r => r.admission.department?.name))} all="All departments" />}
      </Tabs>
      <div style={S.scroll}>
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
        const occupied = list.filter(b => b.status === 'OCCUPIED').length;
        return (
          <section key={unit} style={{ marginBottom: 20 }}>
            <h3 style={{ ...S.cardTitle, marginBottom: 10 }}>{unit} <span style={{ color: C.sub, fontWeight: 500, fontSize: 12 }}>· {occupied} of {list.length} beds in use · {list[0].ward.floor}</span></h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(268px, 1fr))', gap: 12 }}>
              {list.map(bed => {
                const row = byBed.get(bed.id);
                if (row) return <PatientBed key={bed.id} bed={bed} row={row} dim={!!search && !wanted(row)} onOpen={() => onOpen(row)} />;
                return <PlainBed key={bed.id} bed={bed} admission={bed.status === 'OCCUPIED' ? admitted.get(bed.id) : null} onAsk={onAsk} />;
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}

const Reading = ({ label, value, unit, alarm }) => (
  <div style={{ minWidth: 0 }}>
    <div style={{ fontSize: 10, color: C.sub }}>{label}</div>
    <div style={{ fontSize: 15, fontWeight: 700, color: alarm ? C.red : C.ink, whiteSpace: 'nowrap' }}>{value ?? '—'}<span style={{ fontSize: 10, fontWeight: 500, color: C.sub }}>{value !== null && value !== undefined ? unit : ''}</span></div>
  </div>
);

function PatientBed({ bed, row, dim, onOpen }) {
  const { stay, vitals: v, alerts, overdue, ventilation, vasopressors, sofa, patient, admission } = row;
  const has = text => alerts?.some(a => a.startsWith(text));
  return (
    <button type="button" onClick={onOpen} style={{ ...S.card, padding: 0, textAlign: 'left', fontFamily: 'inherit', cursor: 'pointer', opacity: dim ? 0.35 : 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', borderColor: alerts?.length ? '#fca5a5' : C.line, borderTop: `3px solid ${alerts?.length ? C.red : overdue ? C.amber : C.navy}` }}>
      <div style={{ padding: '10px 14px 8px', width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <Num>{bed.bedNumber}</Num>
          <span style={{ flex: 1 }} />
          {stay.isolation && stay.isolation !== 'NONE' && <Badge tone="purple"><ShieldAlert size={11} />{words(stay.isolation)}</Badge>}
          {stay.codeStatus && stay.codeStatus !== 'FULL_CODE' && <Badge tone="gray">{stay.codeStatus === 'COMFORT_CARE' ? 'Comfort care' : stay.codeStatus}</Badge>}
          <span style={{ fontSize: 11, color: C.sub }}>Day {Math.floor((Date.now() - toDate(stay.admittedAt)) / 86400000) + 1}</span>
        </div>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.ink }}>{personName(patient)}</div>
        <div style={{ fontSize: 11, color: C.sub, marginTop: 1 }}>{ageSex(patient)} · {admission.department?.name}</div>
        <div style={{ fontSize: 12, color: '#475569', marginTop: 6, lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minHeight: 34 }}>{stay.diagnosis || stay.reason}</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, padding: '8px 14px', background: C.field, borderTop: `1px solid ${C.soft}`, borderBottom: `1px solid ${C.soft}`, width: '100%' }}>
        <Reading label="Heart rate" value={v?.heartRate} alarm={has('Heart')} />
        <Reading label="MAP" value={v?.map} alarm={has('MAP')} />
        <Reading label="SpO₂" value={v?.spo2} unit="%" alarm={has('SpO')} />
        <Reading label="Temp" value={v?.temperature} unit="°" alarm={has('Temp')} />
      </div>
      <div style={{ padding: '8px 14px 10px', display: 'flex', flexWrap: 'wrap', gap: 5, width: '100%' }}>
        {ventilation && <Badge tone={ventilation.support === 'INVASIVE' ? 'purple' : 'blue'}>{SUPPORT[ventilation.support]}{ventilation.mode ? ` ${ventilation.mode}` : ''}{ventilation.fio2 ? ` · ${ventilation.fio2}%` : ''}</Badge>}
        {vasopressors > 0 && <Badge tone="orange">{plural(vasopressors, 'vasopressor')}</Badge>}
        {sofa && <Badge>SOFA {sofa.total}</Badge>}
        {alerts?.map(a => <Badge key={a} tone="red"><AlertTriangle size={11} />{a}</Badge>)}
        {overdue && <Badge tone="orange"><Clock size={11} />Vitals overdue</Badge>}
      </div>
    </button>
  );
}

function PlainBed({ bed, admission, onAsk }) {
  const cleaning = bed.status === 'MAINTENANCE', taken = bed.status === 'OCCUPIED';
  const tone = taken ? TONES.orange : cleaning ? TONES.gray : TONES.green;
  return (
    <div style={{ borderRadius: 10, border: `1px dashed ${tone.border}`, background: taken || cleaning ? C.white : '#fbfffc', padding: 14, minHeight: 120, display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Num>{bed.bedNumber}</Num><Badge tone={taken ? 'orange' : cleaning ? 'gray' : 'green'}>{taken ? 'In use' : cleaning ? 'Being cleaned' : words(bed.status)}</Badge></div>
      {taken && admission && (
        <>
          <div style={{ fontSize: 13, fontWeight: 600, color: C.ink, marginTop: 4 }}>{personName(admission.patient)}</div>
          <div style={{ fontSize: 12, color: C.sub }}>In this bed without an ICU record</div>
          {onAsk && <Button small style={{ alignSelf: 'flex-start', marginTop: 'auto' }} onClick={() => onAsk(admission)}>Start ICU record</Button>}
        </>
      )}
      {!taken && !cleaning && <div style={{ fontSize: 12, color: C.sub, marginTop: 'auto' }}>₹{Number(bed.chargePerDay || 0).toLocaleString('en-IN')} per day</div>}
    </div>
  );
}

// ─── Lists ───────────────────────────────────────────────────────────────────

const patientColumns = [
  { label: 'ICU number', render: r => <Two mono top={r.stay.stayNumber} bottom={<span style={{ fontFamily: 'inherit' }}>{r.admission.admissionNumber}</span>} /> },
  { label: 'Patient', minWidth: 150, render: r => <PatientCell patient={r.patient} detail={<>{ageSex(r.patient)}<br />{r.patient.mrn}</>} /> },
];

function Patients({ list, rows, onOpen }) {
  return <DataTable loading={list.loading} error={list.error} onRetry={list.reload} rows={list.data && rows} onOpen={onOpen} empty="Nobody in the ICU matches this search." tint={r => (r.alerts?.length ? '#fffafa' : undefined)} columns={[
    ...patientColumns,
    { label: 'Bed', nowrap: true, render: r => <Two top={r.stay.bed?.bedNumber} bottom={r.stay.bed?.ward.wardName} /> },
    { label: 'Diagnosis', minWidth: 230, render: r => <Two top={r.stay.diagnosis} bottom={`${r.admission.department?.name ?? ''} · ${doctorName(r.stay.intensivist)}`} /> },
    { label: 'Support', render: r => <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>{r.ventilation && <Badge tone="purple">{SUPPORT[r.ventilation.support]}</Badge>}{r.vasopressors > 0 && <Badge tone="orange">{plural(r.vasopressors, 'vasopressor')}</Badge>}{!r.ventilation && !r.vasopressors && '—'}</div> },
    { label: 'SOFA', align: 'right', render: r => r.sofa?.total ?? '—' },
    { label: 'Last vitals and alarms', minWidth: 210, render: r => (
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
    { label: 'Diagnosis', minWidth: 230, render: r => <Two top={r.stay.diagnosis} bottom={r.admission.department?.name} /> },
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
    <FormDialog title="Request an ICU bed" sub="The ICU team sees the request at once and accepts or declines it." width={640} columns={2} onClose={onClose} busy={busy} submitLabel="Send Request" submitTone="primary"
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
