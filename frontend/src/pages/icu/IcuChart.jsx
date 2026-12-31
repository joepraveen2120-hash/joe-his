import { useNavigate } from 'react-router-dom';
import { Activity as ActivityIcon, Biohazard, ClipboardList, Clock, FolderHeart, HeartPulse, NotebookPen } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { WARD_WRITE } from '../../utils/permissions';
import { C } from '../../components/module/theme';
import { Activity, Badge, Button, Card, Chip, Facts, Note, Problem, RecordShell, Spinner, Stack } from '../../components/module/ui';
import Form from '../../components/module/Form';
import { useLoad, useNow, useRecord } from '../../components/module/hooks';
import { age, daysBetween, doctorName, fmtDateTime, isoDate, plural, signedInDoctor, span, toDate, words } from '../../components/module/format';
import { AllergyChip, isLate, useAllergies } from '../../components/module/care';
import { activeProblems } from '../emr/emrData';
import { Medicines } from '../ipd/WardCare';
import { ProgressNotes } from '../ipd/StayNotes';
import { LabResults, ScanReports, StayOrders, useOrders } from '../ipd/StayOrders';
import StayPapers from '../ipd/StayPapers';
import PatientBlood from '../bloodbank/PatientBlood';
import { icuDayPaper, icuPaper, medicinesPaper } from '../ipd/papers';
import { newest } from '../ipd/stayData';
import { CODE_STATUS, ISOLATION, OUTCOME, PRIORITY_TONE, SUPPORT } from './icuData';
import { Flowsheet, FluidBalance, Scores, alarmSide } from './IcuMonitoring';
import Overview from './IcuOverview';
import { BloodGas, Devices, Infusions, Ventilator, shiftNow } from './IcuSupport';
import { Counselling, Rounds, SYSTEMS } from './IcuTeam';

export default function IcuChart({ id, place, beds, onBedsChanged }) {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate(), now = useNow();
  const { data: chart, loading, error, reload, busy, run } = useRecord(`/icu/stays/${id}`);
  const doctors = useLoad('/doctors/active');

  const stay = chart?.stay, admission = stay?.admission, patient = admission?.patient;
  const active = stay?.status === 'ACTIVE', before = stay?.status === 'REQUESTED' || stay?.status === 'DECLINED';
  const record = useLoad(admission && hasPermission('EMR_VIEW') ? `/emr/patients/${patient.id}` : null).data;
  const allergies = useAllergies(patient?.id);
  // The doses and the progress notes belong to the stay in the hospital: they go on in the ward
  const seesWard = hasPermission('IPD_VIEW', 'NURSING_VIEW'), ofStay = path => (admission && !before && seesWard ? `/ipd/${admission.id}/${path}` : null);
  const mar = useLoad(ofStay('mar')), written = useLoad(ofStay('notes')), orders = useOrders(admission, active), { labs, scans, sees } = orders;
  const doses = newest(mar.data, 'scheduledTime'), notes = newest(written.data, 'noteAt'), late = active ? doses.filter(m => isLate(m, now)).length : 0;

  const canAdd = active && hasPermission('ICU_CREATE'), canEdit = active && hasPermission('ICU_EDIT'), mayWard = active && seesWard && hasPermission(...WARD_WRITE);
  const today = isoDate();
  const doneToday = list => list?.some(r => r.recordedAt.slice(0, 10) === today);
  const bundleDone = chart?.bundles.some(b => b.shift === shiftNow() && Date.now() - toDate(b.recordedAt) < 14 * 3600000);
  const due = done => (active && !done ? 'Due' : null);

  const base = `/icu/stays/${id}`;
  const add = (section, body, message) => run('post', `${base}/entries/${section}`, body, message);
  const go = place.setSection;
  const section = before && !['request', 'activity'].includes(place.section) ? 'request' : place.section || 'overview';
  const staff = doctors.data || [];
  const me = signedInDoctor(staff, user)?.id ?? stay?.intensivist?.id;
  const note = user?.role === 'NURSE' && mayWard ? 'notes' : 'rounds';

  const adult = chart?.limits.group === 'ADULT';
  const sections = [
    { key: 'overview', label: 'Overview', hidden: before },
    { key: 'flowsheet', label: 'Vital Signs', tab: 'Monitoring', hidden: before, flag: chart?.summary.overdue ? 'Due' : null },
    { key: 'fluids', label: 'Fluid Balance', tab: 'Monitoring', hidden: before },
    { key: 'scores', label: 'Severity Scores', tab: 'Monitoring', hidden: before, flag: adult && due(doneToday(chart?.scores.filter(s => s.type === 'SOFA'))) },
    { key: 'mar', label: 'Medication (MAR)', hidden: before || !seesWard, flag: late ? `${late} late` : null },
    { key: 'labs', label: 'Laboratory', tab: 'Results', hidden: before || !sees.labs }, { key: 'scans', label: 'Radiology', tab: 'Results', hidden: before || !sees.scans },
    { key: 'ventilator', label: 'Breathing Support', tab: 'Organ Support', hidden: before }, { key: 'abg', label: 'Blood Gas (ABG)', tab: 'Organ Support', hidden: before },
    { key: 'infusions', label: 'Infusions', tab: 'Organ Support', hidden: before, count: chart?.infusions.filter(i => !i.stoppedAt).length }, { key: 'devices', label: 'Lines & Checklist', tab: 'Organ Support', hidden: before, flag: due(bundleDone) },
    { key: 'rounds', label: 'Doctor Rounds', tab: 'Team', hidden: before, flag: due(doneToday(chart?.rounds)) },
    { key: 'notes', label: 'Progress Notes', tab: 'Team', hidden: before || !seesWard, count: notes.length }, { key: 'family', label: 'Family Discussions', tab: 'Team', hidden: before, count: chart?.counselling.length },
    { key: 'orders', label: 'Tests and Scans', tab: 'Orders', hidden: before || (!sees.labs && !sees.scans), count: orders.open }, { key: 'blood', label: 'Blood', tab: 'Orders', hidden: before || !hasPermission('BLOODBANK_VIEW') },
    { key: 'papers', label: 'Papers', tab: 'Documents', hidden: before }, { key: 'request', label: 'ICU Request', tab: before ? undefined : 'Documents' },
    { key: 'transfer', label: active || !stay ? 'Transfer Out' : 'End of Stay', tab: 'Closing', hidden: before }, { key: 'activity', label: 'Activity', tab: before ? undefined : 'Closing' },
  ];
  const common = { chart, allergies, busy, add, canAdd, canEdit, goTo: go };
  const wait = { mar, notes: written }[section];

  return (
    <RecordShell backLabel="All ICU patients" onBack={place.close} patient={patient} sections={sections} section={section} onSection={go} loading={loading && !chart} error={error} onRetry={reload} unsaved={orders.list.length > 0}
      chips={stay && (
        <>
          {!active && <Badge tone={stay.status === 'REQUESTED' ? 'orange' : 'gray'}>{stay.status === 'REQUESTED' ? 'Waiting for a decision' : stay.status === 'DECLINED' ? 'Declined' : OUTCOME[stay.outcome]?.label}</Badge>}
          {stay.isolation && stay.isolation !== 'NONE' && <Chip tone={active ? 'alert' : undefined} icon={Biohazard}>{words(stay.isolation)} isolation</Chip>}
          <AllergyChip list={allergies} />
          {record && activeProblems(record).slice(0, 2).map(p => <Chip key={p.id} icon={ClipboardList}>{p.problem}</Chip>)}
          {stay.codeStatus && <Chip tone={stay.codeStatus === 'FULL_CODE' ? undefined : 'red'} icon={HeartPulse}>{words(stay.codeStatus)}</Chip>}
        </>
      )}
      facts={stay ? [
        ['Bed', stay.bed && `${stay.bed.bedNumber}${active ? `, day ${daysBetween(stay.admittedAt) + 1}` : ''}`], ['Reason', stay.diagnosis || stay.reason], ['Doctor', doctorName(stay.intensivist ?? admission.doctor)],
      ] : []}
      about={stay?.stayNumber}
      actions={stay && (
        <>
          {hasPermission('EMR_VIEW') && <Button icon={FolderHeart} onClick={() => navigate(`/emr?id=${patient.id}`)}>Clinical record</Button>}
          {(note === 'notes' || canAdd) && section !== note && <Button icon={NotebookPen} onClick={() => go(note)}>Write note</Button>}
          {canAdd && section !== 'flowsheet' && <Button tone="primary" icon={ActivityIcon} onClick={() => go('flowsheet')}>Record vital signs</Button>}
        </>
      )}>
      {chart && (
        <>
          {active && chart.flowsheet[0] && STRIP.includes(section) && <VitalsStrip chart={chart} />}
          {wait?.error && <Problem text={wait.error} onRetry={wait.reload} />}
          {wait && wait.data === null && !wait.error && <Spinner />}
          {section === 'overview' && <Overview {...common} mar={mar} labs={labs} mayGive={mayWard} />}
          {section === 'request' && <Request stay={stay} beds={beds} doctors={staff} busy={busy} me={me} canDecide={stay.status === 'REQUESTED' && hasPermission('ICU_EDIT')}
            onAccept={async body => { const saved = await run('post', `${base}/accept`, body, 'Patient admitted to the ICU'); if (saved) { onBedsChanged(); go('overview'); } return saved; }}
            onDecline={body => run('post', `${base}/decline`, body, 'Request declined')} />}
          {section === 'flowsheet' && <Flowsheet {...common} />}
          {section === 'scores' && <Scores {...common} />}
          {section === 'mar' && mar.data && <Medicines id={admission.id} patient={patient} allergies={allergies} list={doses} infusions={chart.infusions} may={mayWard} onChange={mar.reload} />}
          {section === 'infusions' && <Infusions {...common} change={(i, body, message) => run('put', `${base}/infusions/${i}`, body, message)} />}
          {section === 'labs' && <LabResults patient={patient} orders={orders} />}
          {section === 'scans' && <ScanReports orders={orders} />}
          {section === 'fluids' && <FluidBalance {...common} />}
          {section === 'ventilator' && <Ventilator {...common} />}
          {section === 'abg' && <BloodGas {...common} />}
          {section === 'devices' && <Devices {...common} remove={(d, body, message) => run('post', `${base}/devices/${d}/remove`, body, message)} />}
          {section === 'rounds' && <Rounds {...common} doctors={staff} doctorId={me} />}
          {section === 'notes' && written.data && <ProgressNotes id={admission.id} notes={notes} may={mayWard} onSaved={written.reload} record={forAi(chart)} />}
          {section === 'family' && <Counselling {...common} />}
          {section === 'orders' && <StayOrders stay={admission} reason={stay.diagnosis || stay.reason} orders={orders} doctors={staff} />}
          {section === 'blood' && <PatientBlood patient={patient} doctor={stay.intensivist ?? admission.doctor} reason={stay.diagnosis || stay.reason} active={active} urgent />}
          {section === 'transfer' && <TransferOut {...common} icuBeds={beds} openDischarge={hasPermission('DISCHARGE_VIEW') ? () => navigate('/discharge') : null}
            onEnd={async body => { const saved = await run('post', `${base}/end`, body, 'ICU stay closed'); if (saved) onBedsChanged(); return saved; }} />}
          {section === 'papers' && <StayPapers stay={admission} orders={orders} summary={seesWard} made={[
            { key: 'icu', name: 'ICU summary', about: 'Reason, rounds, support, results and plan', doc: () => icuPaper({ chart, allergies, labs: labs.data ?? [], scans: scans.data ?? [] }) },
            chart.flowsheet.length > 0 && { key: 'day', name: '24-hour chart of the ICU', about: 'Hour by hour, with fluids, infusions and blood gases', doc: () => icuDayPaper({ chart, allergies }) },
            (doses.length > 0 || chart.infusions.length > 0) && { key: 'medicines', name: 'Medicine chart', about: 'What was given and what is planned, by day', doc: () => medicinesPaper({ stay: { ...admission, bed: stay.bed ?? admission.bed }, allergies, list: doses, infusions: chart.infusions }) },
          ].filter(Boolean)} />}
          {section === 'activity' && <Card title="Activity"><Activity entries={chart.timeline} /></Card>}
        </>
      )}
    </RecordShell>
  );
}

/** What the AI service needs for the draft of a note, under the names of the ward chart. */
const forAi = ({ stay, flowsheet, rounds }) => {
  const v = flowsheet[0], r = rounds[0];
  return {
    stay: { ...stay.admission, admissionReason: stay.diagnosis || stay.reason, ward: stay.bed?.ward ?? stay.admission.ward },
    vitals: v ? [{ ...v, pulseRate: v.heartRate, respirationRate: v.respiratoryRate, bloodPressure: v.systolic && `${v.systolic}/${v.diastolic ?? '—'}` }] : [],
    rounds: r ? [{ chiefComplaint: r.events, clinicalFindings: SYSTEMS.map(([key, label]) => r[key] && `${label}: ${r[key]}`).filter(Boolean).join('; '), assessment: r.goals && `Goals: ${r.goals}`, plan: r.plan }] : [],
  };
};

// Where somebody works at the bed and wants to see the signs at the same time
const STRIP = ['mar', 'infusions', 'fluids', 'ventilator', 'abg', 'devices', 'rounds', 'notes', 'scores'];
function VitalsStrip({ chart }) {
  const v = chart.flowsheet[0];
  const pills = [
    ['Heart rate', v.heartRate, '/min', 'heartRate'], ['BP', v.systolic && `${v.systolic}/${v.diastolic ?? '—'}`, 'mmHg'], ['MAP', v.map, '', 'map'], ['SpO₂', v.spo2, '%', 'spo2'], ['Resp. rate', v.respiratoryRate, '/min', 'respiratoryRate'],
    ['Temp', v.temperature, '°C', 'temperature'], ['GCS', v.gcs, '/15'], ['Glucose', v.bloodSugar, 'mg/dL', 'bloodSugar'], ['Urine', v.urineMl, 'mL', 'urineMl'],
  ].filter(([, value]) => value !== null && value !== undefined);
  return (
    <section aria-label="Latest vital signs" className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 22px', alignItems: 'baseline', padding: '11px 22px', marginBottom: 18 }}>
      {pills.map(([label, value, unit, key]) => {
        const alarm = key && alarmSide(chart.limits, key, v[key]);
        return (
          <span key={label} style={{ whiteSpace: 'nowrap', color: C.mut, fontSize: 14 }}>
            {label} <strong style={{ color: alarm ? C.red : C.ink, fontSize: 15 }}>{alarm ? (alarm === 'low' ? '▼ ' : '▲ ') : ''}{value}</strong> {unit}
          </span>
        );
      })}
      <span style={{ marginLeft: 'auto', fontSize: 14, color: chart.summary.overdue ? C.red : C.mut, whiteSpace: 'nowrap', fontWeight: chart.summary.overdue ? 600 : 400 }}>{span(v.recordedAt)} ago{chart.summary.overdue ? ', overdue' : ''}</span>
    </section>
  );
}

function Request({ stay, beds, doctors, busy, me, canDecide, onAccept, onDecline }) {
  const a = stay.admission;
  const own = beds.find(b => b.id === a.bed?.id);
  const free = [...(own ? [own] : []), ...beds.filter(b => b.status === 'AVAILABLE')];
  const newborn = /day/.test(age(a.patient.dateOfBirth));
  const units = b => (b.ward.wardType === 'NICU') === newborn;
  const sorted = [...free].sort((x, y) => units(y) - units(x));
  return (
    <Stack>
      <Card title="ICU Request" action={<Badge tone={PRIORITY_TONE[stay.priority]}>{words(stay.priority)}</Badge>}>
        <Facts columns={3} items={[
          ['Asked by', stay.requestedBy], ['From', stay.requestedFrom], ['Asked at', `${fmtDateTime(stay.requestedAt)}${stay.status === 'REQUESTED' ? ` (${span(stay.requestedAt)} ago)` : ''}`],
          ['Why ICU care is needed', stay.reason, true], ['Diagnosis', stay.diagnosis, true], ['Support needed', stay.supportNeeded], ['Admitted under', `${doctorName(a.doctor)}, ${a.department?.name ?? ''}`], ['Hospital number', a.admissionNumber],
          stay.decidedAt && ['Decision', `${stay.status === 'DECLINED' ? 'Declined' : 'Accepted'} by ${stay.decisionBy}, ${fmtDateTime(stay.decidedAt)}`, true], ['Reason for declining', stay.declineReason, true],
        ]} />
      </Card>
      {stay.status === 'REQUESTED' && !canDecide && <Note icon={Clock}>The ICU team decides on this request. You will see the decision here.</Note>}
      {canDecide && (
        <Stack side columns="minmax(0,1.6fr) minmax(0,1fr)" style={{ alignItems: 'stretch' }}>
          <Card title="Accept and give a bed" sub="Moves the patient now. The ICU rate counts from tonight.">
            {free.length === 0 && <Note tone="orange">No ICU bed is free. Move a patient out first, or decline with advice.</Note>}
            <Form draftKey="accept" columns={2} busy={busy} submitLabel="Accept patient" submitTone="primary" initial={{ bedId: own?.id, intensivistId: me && doctors.find(d => d.id === me)?.department?.name === 'Critical Care' ? me : '', isolation: 'NONE', codeStatus: stay.codeStatus }} onSubmit={onAccept}
              fields={[
                { name: 'bedId', label: 'ICU bed', type: 'select', numeric: true, required: true, options: sorted.map(b => ({ value: b.id, label: `${b.ward.wardName} · ${b.bedNumber}${b === own ? ' (already in this bed)' : ''}` })) },
                { name: 'intensivistId', label: 'Intensivist in charge', type: 'select', numeric: true, required: true, options: [...doctors].sort((x, y) => (y.department?.name === 'Critical Care') - (x.department?.name === 'Critical Care')).map(d => ({ value: d.id, label: `${doctorName(d)} · ${d.specialization ?? ''}` })) },
                { name: 'isolation', label: 'Isolation', type: 'select', options: ISOLATION }, { name: 'codeStatus', label: 'Treatment limit', type: 'select', options: CODE_STATUS },
              ]} />
          </Card>
          <Card title="Decline" sub="Tell the ward what to do instead.">
            <Form draftKey="decline" columns={1} busy={busy} submitLabel="Decline request" submitTone="danger" onSubmit={onDecline} fields={[{ name: 'declineReason', label: 'Reason and advice', type: 'textarea', required: true, rows: 5, maxLength: 255 }]} />
          </Card>
        </Stack>
      )}
    </Stack>
  );
}

function TransferOut({ chart, busy, canEdit, icuBeds, onEnd, openDischarge }) {
  const { stay, infusions, devices, ventilation } = chart;
  const all = useLoad(canEdit ? '/beds' : null);
  if (stay.status !== 'ACTIVE') return (
    <Stack>
      <Card title="End of Stay" action={openDischarge && stay.outcome !== 'STEP_DOWN' && <Button small onClick={openDischarge}>Open discharge</Button>}>
        <Facts columns={3} items={[['Outcome', OUTCOME[stay.outcome]?.label], ['Left the ICU', fmtDateTime(stay.endedAt)], ['Closed by', stay.endedBy], ['Length of stay', span(stay.admittedAt, stay.endedAt)], ['Summary', stay.transferSummary, true], ['Instructions for the next team', stay.transferInstructions, true]]} />
      </Card>
    </Stack>
  );
  const icu = new Set(icuBeds.map(b => b.id));
  const free = (all.data || []).filter(b => b.status === 'AVAILABLE' && !icu.has(b.id));
  const running = infusions.filter(i => !i.stoppedAt), tubes = devices.filter(d => !d.removedAt);
  const vent = ventilation[0]?.event !== 'STOP' && ['INVASIVE', 'NIV'].includes(ventilation[0]?.support);
  const open = [vent && `breathing support (${SUPPORT[ventilation[0].support]})`, running.length && `${plural(running.length, 'infusion')} (${running.map(i => i.drug).join(', ')})`, tubes.length && `${plural(tubes.length, 'line or tube', 'lines and tubes')} in place (${tubes.map(d => words(d.type).toLowerCase()).join(', ')})`].filter(Boolean);
  if (!canEdit) return <Note icon={Clock}>Only the ICU team can close the stay.</Note>;
  return (
    <Stack>
      {open.length > 0 && <Note tone="orange">Still running: {open.join('; ')}. Stop what is not needed, and hand over the rest in the instructions.</Note>}
      <Card title="Close the ICU stay" sub="A move to a ward gives the patient the new bed at once. For every other outcome a discharge is started automatically.">
        <Form draftKey="end" columns={2} busy={busy} submitLabel={v => (v.outcome === 'STEP_DOWN' ? 'Move to ward' : 'Close ICU stay')} submitTone="primary" initial={{ outcome: 'STEP_DOWN' }} onSubmit={onEnd}
          fields={[
            { name: 'outcome', label: 'Outcome', type: 'select', required: true, options: [{ value: 'STEP_DOWN', label: 'Better: move to a ward' }, { value: 'TRANSFERRED_OUT', label: 'Transfer to another hospital' }, { value: 'DIED', label: 'Patient died' }, { value: 'LAMA', label: 'Leaves against medical advice' }] },
            { name: 'bedId', label: 'Ward bed', type: 'select', numeric: true, required: true, show: v => v.outcome === 'STEP_DOWN', placeholder: all.loading ? 'Loading beds…' : 'Choose a free bed…', options: free.map(b => ({ value: b.id, label: `${b.ward.wardName} · ${b.bedNumber}` })) },
            { name: 'transferSummary', label: 'ICU summary', type: 'textarea', required: true, rows: 5, placeholder: 'Course in the ICU, procedures, condition now' },
            { name: 'transferInstructions', label: 'Instructions for the next team', type: 'textarea', rows: 4, placeholder: 'Monitoring, medicines, lines to remove, when to call the ICU', show: v => v.outcome !== 'DIED' },
          ]} />
      </Card>
    </Stack>
  );
}
