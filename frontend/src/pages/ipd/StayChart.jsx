import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity as Pulse, Biohazard, FolderHeart, NotebookPen, Stethoscope } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DOCTOR_WRITE, NURSING_WRITE, OT_REQUEST, WARD_WRITE } from '../../utils/permissions';
import { Badge, Button, Chip, RecordShell, Spinner } from '../../components/module/ui';
import { AllergyChip, isLate, isToday, useAllergies } from '../../components/module/care';
import { useLoad, useNow } from '../../components/module/hooks';
import { doctorName, words } from '../../components/module/format';
import { daysIn } from '../../components/module/beds';
import { fromWard, wardSigns } from '../../components/module/vitals';
import { Fluids } from '../nursing/CareRecords';
import { Assessments, Medicines, Reception, ViewOnly, VitalSigns } from './WardCare';
import { ProgressNotes, Rounds } from './StayNotes';
import { Discharge, Operations } from './StayEnd';
import { LabResults, ScanReports, StayOrders, useOrders } from './StayOrders';
import StayPapers from './StayPapers';
import StaySummary from './StaySummary';
import PatientBlood from '../bloodbank/PatientBlood';
import { medicinesPaper, signsPaper, stayPaper } from './papers';
import { careFlags, inHouse, newest } from './stayData';

/** The stay itself with what the header of its record needs: also for a stay that has ended and is not in the list any more. */
export function useStay(id, list) {
  const near = list.data?.find(a => a.id === id);
  const far = useLoad(list.data && !near ? `/admissions/${id}` : null);
  return { stay: near ?? (far.data?.id === id ? far.data : null), loading: list.loading || far.loading, error: far.error, reload: far.reload };
}

/** What to be careful about, how the stay ended, and the facts line: the same in the ward chart and in the nursing chart. */
export function useStayHead(stay, assessments) {
  const last = assessments[0], days = stay && daysIn(stay), allergies = useAllergies(stay?.patient.id, assessments.length);
  return {
    allergies,
    chips: stay && (
      <>
        {!inHouse(stay) && <Badge tone={stay.status === 'PENDING' ? 'orange' : 'gray'}>{stay.dischargeType === 'EXPIRED' ? 'Died' : words(stay.status)}</Badge>}
        {inHouse(stay) && careFlags(last).map(([text, tone]) => <Chip key={text} tone={tone} icon={tone === 'alert' ? Biohazard : undefined}>{text}</Chip>)}
        <AllergyChip list={allergies} />
      </>
    ),
    facts: stay ? [
      ['Bed', stay.bed ? `${stay.bed.bedNumber}${inHouse(stay) ? `, day ${days + 1}` : ''}` : 'No bed yet'], ['Ward', stay.ward?.wardName], ['Reason', stay.finalDiagnosis || stay.admissionReason], ['Doctor', stay.doctor && doctorName(stay.doctor)],
    ] : [],
  };
}

/** One stay in the ward: overview, signs, medicines, results, rounds, orders, documents and the discharge. */
export default function StayChart({ id, list, place, onChange }) {
  const { hasPermission } = useAuth();
  const navigate = useNavigate(), now = useNow();
  const { stay, loading, error, reload } = useStay(id, list), p = stay?.patient;
  const get = path => (stay ? path : null);
  const signs = useLoad(get(`/ipd/${id}/vitals`)), nursing = useLoad(get(`/ipd/${id}/nursing-assessment`)), visits = useLoad(get(`/ipd/${id}/rounds`)), written = useLoad(get(`/ipd/${id}/notes`)), mar = useLoad(get(`/ipd/${id}/mar`));
  const arrival = useLoad(get(`/nursing/${id}/reception`)), theatre = useLoad(get(`/ot/${id}/request`)), fluid = useLoad(get(`/nursing/${id}/fluid-io`)), escalations = useLoad(get(`/nursing/${id}/escalations`));
  const doctors = useLoad(hasPermission(...DOCTOR_WRITE) ? '/doctors/active' : null);

  const vitals = useMemo(() => newest(signs.data, 'recordedAt').map(fromWard), [signs.data]), assessments = useMemo(() => newest(nursing.data, 'assessedAt'), [nursing.data]);
  const record = { stay, vitals, assessments, rounds: newest(visits.data, 'roundAt'), notes: newest(written.data, 'noteAt'), receptions: newest(arrival.data, 'receivedDateTime'), requests: newest(theatre.data, 'createdDate'), mar: newest(mar.data, 'scheduledTime'), fluids: newest(fluid.data, 'recordedDateTime') };
  const head = useStayHead(stay, assessments);

  const active = inHouse(stay), mayWard = active && hasPermission(...WARD_WRITE), mayDoctor = active && hasPermission(...DOCTOR_WRITE);
  const orders = useOrders(stay, active), { labs, scans, sees } = orders;
  const go = place.setSection, late = record.mar.filter(m => isLate(m, now)).length, due = done => (active && !done ? 'Due' : null);
  const sections = [
    { key: 'summary', label: 'Patient Summary' },
    { key: 'vitals', label: 'Vitals', tab: 'Monitoring', flag: signs.data && due(isToday(vitals[0]?.recordedAt)) }, { key: 'fluids', label: 'Fluid Intake / Output', tab: 'Monitoring' }, { key: 'assessment', label: 'Nursing Assessment', tab: 'Monitoring', flag: nursing.data && !assessments.length && due() },
    { key: 'mar', label: 'Medication (MAR)', flag: active && late ? `${late} late` : null },
    { key: 'rounds', label: 'Doctor Rounds', tab: 'Clinical', flag: visits.data && due(isToday(record.rounds[0]?.roundAt)) }, { key: 'notes', label: 'Progress Notes', tab: 'Clinical', count: record.notes.length },
    { key: 'labs', label: 'Laboratory', tab: 'Results', hidden: !sees.labs }, { key: 'scans', label: 'Radiology', tab: 'Results', hidden: !sees.scans },
    { key: 'orders', label: 'Tests and Scans', tab: 'Orders', hidden: !sees.labs && !sees.scans, count: orders.open }, { key: 'blood', label: 'Blood', tab: 'Orders', hidden: !hasPermission('BLOODBANK_VIEW') }, { key: 'ot', label: 'OT Requests', tab: 'Orders', count: record.requests.length },
    { key: 'reception', label: 'Patient Reception' }, { key: 'papers', label: 'Documents' }, { key: 'discharge', label: 'Discharge Planning' },
  ];
  const section = sections.some(s => s.key === place.section && !s.hidden) ? place.section : 'summary';
  const got = data => data.data !== null, wait = { vitals: signs, mar, assessment: nursing, reception: arrival, rounds: visits, notes: written, ot: theatre, fluids: fluid }[section];
  const failed = [signs, nursing, visits, written, mar, wait].find(x => x?.error);
  const common = { id, stay, patient: p, allergies: head.allergies, active };
  const writing = !['labs', 'scans', 'blood', 'papers', 'summary'].includes(section);

  const made = stay ? [
    { key: 'stay', name: 'Summary of the stay', about: 'Reason, rounds, results, medicines and plan', doc: () => stayPaper({ stay, allergies: head.allergies, record, signs: wardSigns(p), labs: labs.data ?? [], scans: scans.data ?? [] }) },
    vitals.length > 0 && { key: 'signs', name: 'Chart of vital signs', about: 'Curves and readings of the last three days', doc: () => signsPaper({ stay, allergies: head.allergies, list: vitals, signs: wardSigns(p) }) },
    record.mar.length > 0 && { key: 'medicines', name: 'Medicine chart', about: 'What was given and what is planned, by day', doc: () => medicinesPaper({ stay, allergies: head.allergies, list: record.mar }) },
  ].filter(Boolean) : [];

  return (
    <RecordShell backLabel="All ward patients" onBack={place.close} patient={p} section={section} onSection={go} loading={!stay ? loading : signs.loading && !signs.data} error={!stay ? error : failed?.error} onRetry={!stay ? reload : failed?.reload}
      about={stay?.admissionNumber} chips={head.chips} facts={head.facts} sections={sections} unsaved={orders.list.length > 0}
      actions={stay && (
        <>
          {hasPermission('EMR_VIEW') && <Button icon={FolderHeart} onClick={() => navigate(`/emr?id=${p.id}`)}>Clinical record</Button>}
          {mayDoctor ? section !== 'rounds' && <Button icon={Stethoscope} onClick={() => go('rounds')}>Write round</Button> : mayWard && section !== 'notes' && <Button icon={NotebookPen} onClick={() => go('notes')}>Write note</Button>}
          {mayWard && section !== 'vitals' && <Button tone="primary" icon={Pulse} onClick={() => go('vitals')}>Record vital signs</Button>}
        </>
      )}>
      {stay && (
        <>
          {active && !mayWard && writing && <div style={{ marginBottom: 18 }}><ViewOnly /></div>}
          {section === 'summary' && <StaySummary {...common} record={record} mayWard={mayWard} mayDoctor={mayDoctor} go={go} orders={orders} mar={mar} fluid={fluid} escalations={escalations} reload={{ mar: mar.reload }} />}
          {wait && !got(wait) && <Spinner />}
          {section === 'vitals' && got(signs) && <VitalSigns {...common} list={vitals} may={mayWard} onSaved={signs.reload} />}
          {section === 'mar' && got(mar) && <Medicines {...common} list={record.mar} may={mayWard} onChange={mar.reload} />}
          {section === 'labs' && <LabResults patient={p} orders={orders} />}
          {section === 'scans' && <ScanReports orders={orders} />}
          {section === 'fluids' && got(fluid) && <Fluids {...common} list={record.fluids} now={now} may={active && hasPermission(...NURSING_WRITE)} onSaved={fluid.reload} />}
          {section === 'rounds' && got(visits) && <Rounds {...common} rounds={record.rounds} doctors={doctors.data || []} may={mayDoctor} onSaved={visits.reload} record={record} />}
          {section === 'notes' && got(written) && <ProgressNotes {...common} notes={record.notes} may={mayWard} onSaved={written.reload} record={record} />}
          {section === 'orders' && <StayOrders stay={stay} reason={stay.finalDiagnosis || stay.admissionReason} orders={orders} doctors={doctors.data} />}
          {section === 'blood' && <PatientBlood patient={p} doctor={stay.doctor} reason={stay.finalDiagnosis || stay.admissionReason} active={active} />}
          {section === 'ot' && got(theatre) && <Operations {...common} requests={record.requests} may={active && hasPermission(...OT_REQUEST)} onSaved={theatre.reload} />}
          {section === 'assessment' && got(nursing) && <Assessments {...common} list={assessments} may={mayWard} onSaved={nursing.reload} />}
          {section === 'reception' && got(arrival) && <Reception {...common} list={record.receptions} may={mayWard} onSaved={arrival.reload} />}
          {section === 'papers' && <StayPapers stay={stay} made={made} orders={orders} summary />}
          {section === 'discharge' && <Discharge {...common} may={mayDoctor} record={record} onDone={() => { onChange(); place.close(); }} />}
        </>
      )}
    </RecordShell>
  );
}
