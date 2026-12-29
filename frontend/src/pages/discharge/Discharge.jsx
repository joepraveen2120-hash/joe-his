import { useState } from 'react';
import { BedDouble, ClipboardPenLine, DoorOpen, LogOut, Plus, Timer, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C, S } from '../../components/module/theme';
import { Badge, Button, DataTable, DateRange, ListHeader, ModulePage, PatientCell, Pick, StatStrip, StepBar, Tabs, Two } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { useLoad, usePlace, useSave } from '../../components/module/hooks';
import { daysBetween, daysFromNow, doctorName, fmtDate, fmtDateTime, inDates, isoDate, matches, personName, plural, signedInDoctor, span, toDate, unique } from '../../components/module/format';
import { DEPARTMENT, TYPE, TYPE_OPTIONS, nextStep } from './dischargeData';
import DischargeChart from './DischargeChart';

export default function Discharge() {
  return <ModulePage><DischargeHome /></ModulePage>;
}

function DischargeHome() {
  const { hasPermission } = useAuth();
  const [round, setRound] = useState(0);
  const again = () => setRound(n => n + 1);
  const place = usePlace('progress', again);
  const list = useLoad('/discharges', null, round);
  const candidates = useLoad('/discharges/candidates', null, round);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [waiting, setWaiting] = useState('');
  const [type, setType] = useState('');
  const [[from, to], setDates] = useState([daysFromNow(-30), isoDate()]);
  const [ordering, setOrdering] = useState(null);  // { admission } while the dialog is open
  const { busy, save } = useSave();

  if (place.id) return <DischargeChart key={place.id} id={place.id} place={place} />;

  const rows = (list.data || []).map(r => ({ ...r, id: r.case.id, admission: r.case.admission, patient: r.case.admission.patient, next: nextStep(r), nextKey: r.steps.find(s => !s.done)?.key }));
  const inHouse = candidates.data || [];
  const running = rows.filter(r => r.case.status === 'IN_PROGRESS').sort((a, b) => a.id - b.id);
  const closed = rows.filter(r => r.case.status !== 'IN_PROGRESS'), left = closed.filter(r => r.case.status === 'COMPLETED');
  const beds = left.filter(r => r.case.releasedBed && !r.case.bedCleanedAt);
  const recent = left.filter(r => r.case.dischargeType === 'REGULAR' && inDates(r.case.exitedAt, daysFromNow(-30), isoDate()));
  const hours = recent.length ? recent.reduce((all, r) => all + (toDate(r.case.exitedAt) - toDate(r.case.orderedAt)), 0) / recent.length / 3600000 : null;
  const fits = (a, ...more) => matches(search, personName(a.patient), a.patient.mrn, a.admissionNumber, a.bed?.bedNumber, a.ward?.wardName, ...more) && (!department || a.department?.name === department);
  const mayOrder = hasPermission('DISCHARGE_CREATE'), mayClean = hasPermission('DISCHARGE_EDIT') || hasPermission('NURSING_EDIT');
  const tab = place.tab;
  const show = key => { place.setTab('progress'); setWaiting(waiting === key ? '' : key); };
  const count = keys => running.filter(r => keys.includes(r.nextKey)).length;
  const clean = async r => { if (await save('post', `/discharges/${r.id}/bed-cleaned`, {}, `Bed ${r.case.releasedBed.bedNumber} is ready for the next patient`)) again(); };

  const who = [
    { label: 'Patient', minWidth: 140, render: r => <PatientCell patient={r.patient} detail={r.patient.mrn} /> },
    { label: 'Department', render: r => <Two top={r.admission.department?.name} bottom={doctorName(r.admission.doctor)} /> },
  ];
  const typeBadge = r => <Badge tone={TYPE[r.case.dischargeType]?.tone}>{TYPE[r.case.dischargeType]?.label}</Badge>;
  const number = { label: 'Discharge', render: r => <><Two mono top={r.case.caseNumber} bottom={r.admission.admissionNumber} />{tab === 'progress' && r.case.dischargeType !== 'REGULAR' && <div style={{ marginTop: 4 }}>{typeBadge(r)}</div>}</> };

  return (
    <>
      <ListHeader title="Discharge" sub="From the discharge order to the clean bed" search={search} onSearch={setSearch} placeholder="Search patient, MRN, bed…" onRefresh={again} loading={list.loading}>
        {mayOrder && <Button tone="primary" icon={Plus} onClick={() => setOrdering({})}>Order Discharge</Button>}
      </ListHeader>
      <StatStrip items={[
        { label: 'Discharges in progress', value: running.length, icon: LogOut, tone: 'blue', onClick: () => { place.setTab('progress'); setWaiting(''); }, active: tab === 'progress' && !waiting },
        { label: 'Waiting for the summary', value: count(['SUMMARY', 'DETAILS']), icon: ClipboardPenLine, tone: 'orange', onClick: () => show('SUMMARY'), active: tab === 'progress' && waiting === 'SUMMARY' },
        { label: 'Waiting for departments', value: count(['CLEARANCE']), icon: Users, tone: 'purple', onClick: () => show('CLEARANCE'), active: tab === 'progress' && waiting === 'CLEARANCE' },
        { label: 'Ready to leave', value: count(['COUNSELLING', 'GATE_PASS', 'EXIT']), icon: DoorOpen, tone: 'green', onClick: () => show('LEAVE'), active: tab === 'progress' && waiting === 'LEAVE' },
        { label: 'Beds to clean', value: beds.length, icon: BedDouble, tone: 'orange', onClick: () => place.setTab('beds'), active: tab === 'beds' },
        { label: 'From order to exit, last 30 days', value: hours === null ? '—' : `${hours < 10 ? hours.toFixed(1) : Math.round(hours)} h`, icon: Timer, tone: 'gray', hint: 'Average of the regular discharges' },
      ]} />
      <Tabs value={tab} onChange={place.setTab} tabs={[
        { key: 'progress', label: 'In Progress', count: running.length }, { key: 'inhouse', label: 'In the Hospital', count: inHouse.length }, { key: 'beds', label: 'Beds to Clean', count: beds.length, alert: true }, { key: 'left', label: 'Discharged' },
      ]}>
        {tab === 'left' && <DateRange from={from} to={to} onChange={(a, b) => setDates([a, b])} />}
        {tab === 'left' && <Pick label="Type" value={type} onChange={setType} all="All types" options={[...TYPE_OPTIONS, { value: 'CANCELLED', label: 'Cancelled orders' }]} width={150} />}
        <Pick label="Department" value={department} onChange={setDepartment} all="All departments" options={unique([...rows.map(r => r.admission), ...inHouse].map(a => a.department?.name))} width={tab === 'left' ? 150 : 190} />
      </Tabs>
      <div style={S.scroll}>
        {tab === 'progress' && (
          <DataTable rows={list.data && running.filter(r => fits(r.admission, r.case.caseNumber) && (!waiting || (waiting === 'SUMMARY' ? ['SUMMARY', 'DETAILS'] : waiting === 'CLEARANCE' ? ['CLEARANCE'] : ['COUNSELLING', 'GATE_PASS', 'EXIT']).includes(r.nextKey)))} loading={list.loading} error={list.error} onRetry={list.reload} onOpen={r => place.open(r.id)} openLabel="Open Discharge"
            empty={running.length ? 'No discharge matches.' : 'No discharge is in progress. Order one from the list of patients in the hospital.'} columns={[
              number, ...who, { label: 'Bed', nowrap: true, render: r => <Two top={r.admission.bed?.bedNumber} bottom={r.admission.ward?.wardName} /> },
              { label: 'Progress', width: 150, render: r => <StepBar compact steps={r.steps} /> },
              { label: 'Next step', render: r => <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}><Badge tone={r.next.tone}>{r.next.label}</Badge>{r.nextKey === 'CLEARANCE' && r.pendingDepartments.length > 2 && <span style={{ fontSize: 11, color: C.sub }}>{r.pendingDepartments.map(d => DEPARTMENT[d].label).join(', ')}</span>}</div> },
              { label: 'Ordered', nowrap: true, render: r => <Two top={`${span(r.case.orderedAt)} ago`} bottom={r.case.orderedBy} /> },
            ]} />
        )}
        {tab === 'inhouse' && (
          <DataTable rows={candidates.data && inHouse.filter(a => fits(a))} loading={candidates.loading} error={candidates.error} onRetry={candidates.reload} onOpen={mayOrder ? a => setOrdering({ admission: a }) : undefined} openLabel="Order Discharge" empty="No patient matches." columns={[
            { label: 'Admission', render: a => <Two mono top={a.admissionNumber} bottom={fmtDate(a.admissionDate)} /> }, { label: 'Patient', render: a => <PatientCell patient={a.patient} detail={a.patient.mrn} /> },
            { label: 'Department', render: a => <Two top={a.department?.name} bottom={doctorName(a.doctor)} /> }, { label: 'Bed', nowrap: true, render: a => <Two top={a.bed?.bedNumber} bottom={a.ward?.wardName} /> },
            { label: 'In hospital for', nowrap: true, render: a => span(a.admissionDate) }, { label: 'Reason for admission', render: a => <span style={{ fontSize: 12 }}>{a.admissionReason}</span> }, { label: 'Payer', render: a => a.payer || '—' },
          ]} />
        )}
        {tab === 'beds' && (
          <DataTable rows={list.data && beds.filter(r => fits(r.admission, r.case.releasedBed.bedNumber))} loading={list.loading} error={list.error} onRetry={list.reload} onOpen={mayClean ? r => !busy && clean(r) : undefined} openLabel="Bed Is Clean" empty="No bed is waiting for cleaning." columns={[
            { label: 'Bed', render: r => <Two mono top={r.case.releasedBed.bedNumber} bottom={r.case.releasedBed.ward?.wardName ?? r.admission.ward?.wardName} /> }, { label: 'Free since', render: r => <Two top={`${span(r.case.exitedAt)} ago`} bottom={fmtDateTime(r.case.exitedAt)} /> }, { label: 'Last patient', render: r => <PatientCell patient={r.patient} detail={r.patient.mrn} /> }, { label: 'Department', render: r => r.admission.department?.name },
          ]} />
        )}
        {tab === 'left' && (
          <DataTable rows={list.data && closed.filter(r => fits(r.admission, r.case.caseNumber, r.case.gatePassNumber) && inDates(r.case.exitedAt ?? r.case.orderedAt, from, to) && (type ? (type === 'CANCELLED' ? r.case.status === type : r.case.dischargeType === type && r.case.status !== 'CANCELLED') : r.case.status !== 'CANCELLED'))} loading={list.loading} error={list.error} onRetry={list.reload} onOpen={r => place.open(r.id)} openLabel="Open Discharge" empty="Nobody was discharged in this period." columns={[
            number, ...who, { label: 'Type', render: r => (r.case.status === 'CANCELLED' ? <Badge>Cancelled</Badge> : typeBadge(r)) }, { label: 'Left', nowrap: true, render: r => (r.case.exitedAt ? <Two top={fmtDateTime(r.case.exitedAt)} bottom={`after ${plural(Math.max(1, daysBetween(r.admission.admissionDate, r.case.exitedAt)), 'day')}`} /> : 'Stayed') },
            { label: 'Diagnosis', minWidth: 150, render: r => <span style={{ fontSize: 12 }}>{r.case.status === 'CANCELLED' ? `Cancelled: ${r.case.cancelReason ?? ''}` : r.admission.finalDiagnosis || '—'}</span> }, { label: 'Gate pass', render: r => r.case.gatePassNumber ? <Two mono top={r.case.gatePassNumber} /> : '—' },
          ]} />
        )}
      </div>
      {ordering && <OrderDialog admission={ordering.admission} list={inHouse} busy={busy} onClose={() => setOrdering(null)} onSubmit={async body => { const made = await save('post', '/discharges', body, 'Discharge ordered. The departments have been informed.'); if (made) place.open(made.case.id, 'summary'); return made; }} />}
    </>
  );
}

function OrderDialog({ admission, list, busy, onClose, onSubmit }) {
  const { user } = useAuth();
  const doctors = useLoad('/doctors/active');
  if (!doctors.data && !doctors.error) return null;  // so that the doctor is filled in from the start
  const me = signedInDoctor(doctors.data || [], user);
  const names = (doctors.data || []).map(doctorName);
  return (
    <FormDialog title="Order a discharge" sub={admission ? `${personName(admission.patient)} · ${admission.admissionNumber} · ${admission.ward?.wardName ?? ''} ${admission.bed?.bedNumber ?? ''}` : 'Every department is asked to clear the patient.'} width={600} columns={2} busy={busy} onClose={onClose} submitLabel="Order Discharge" submitTone="primary"
      initial={{ dischargeType: 'REGULAR', orderedBy: me ? doctorName(me) : admission ? doctorName(admission.doctor) : '' }} change={(v, name) => { const a = name === 'admissionId' && !me && list.find(x => String(x.id) === v.admissionId); return a ? { orderedBy: doctorName(a.doctor) } : null; }}
      onSubmit={body => onSubmit({ ...body, admissionId: admission?.id ?? body.admissionId })}
      fields={[
        !admission && { name: 'admissionId', label: 'Patient', type: 'combo', numeric: true, required: true, span: 'all', options: list.map(a => ({ value: a.id, label: `${personName(a.patient)} · ${a.admissionNumber}`, detail: `${a.ward?.wardName ?? ''} ${a.bed?.bedNumber ?? ''} · ${a.department?.name ?? ''} · ${doctorName(a.doctor)}` })) },
        { name: 'dischargeType', label: 'Type', type: 'select', required: true, options: TYPE_OPTIONS }, { name: 'orderedBy', label: 'Ordered by', required: true, maxLength: 100, suggestions: names },
        { name: 'plannedAt', label: 'Planned for', type: 'datetime', show: v => v.dischargeType === 'REGULAR' || v.dischargeType === 'TRANSFERRED' }, { name: 'reason', label: 'Reason or remarks', span: 'all', maxLength: 255, required: v => ['AGAINST_MEDICAL_ADVICE', 'TRANSFERRED', 'ABSCONDED'].includes(v.dischargeType) },
      ].filter(Boolean)} />
  );
}
