import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ClipboardList, Clock, Droplets, FileHeart, FlaskConical, Gauge, HeartPulse, History, Inbox, LogOut, MessagesSquare, ShieldCheck, Stethoscope, Syringe, Wind } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Activity, Badge, Button, Card, Chip, Empty, Facts, Kpis, Note, RecordShell, Stack, WorkflowCard } from '../../components/module/ui';
import Form from '../../components/module/Form';
import { useLoad, useRecord } from '../../components/module/hooks';
import { age, doctorName, fmtDateTime, fmtShort, isoDate, plural, signedInDoctor, span, toDate, words } from '../../components/module/format';
import { CODE_STATUS, ISOLATION, OUTCOME, PRIORITY_TONE, SUPPORT } from './icuData';
import { Flowsheet, FluidBalance, Scores, alarmSide } from './IcuMonitoring';
import { BloodGas, Devices, Infusions, Ventilator, shiftNow } from './IcuSupport';
import { Counselling, Rounds } from './IcuTeam';

export default function IcuChart({ id, place, beds, onBedsChanged }) {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();
  const { data: chart, loading, error, reload, busy, run } = useRecord(`/icu/stays/${id}`);
  const doctors = useLoad('/doctors/active');

  const stay = chart?.stay, admission = stay?.admission;
  const active = stay?.status === 'ACTIVE', before = stay?.status === 'REQUESTED' || stay?.status === 'DECLINED';
  const canAdd = active && hasPermission('ICU_CREATE'), canEdit = active && hasPermission('ICU_EDIT');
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

  const adult = chart?.limits.group === 'ADULT';
  const sections = [
    { key: 'overview', label: 'Overview', icon: ClipboardList, group: 'Summary', hidden: before },
    { key: 'request', label: 'ICU Request', icon: Inbox, group: 'Summary' },
    { key: 'flowsheet', label: 'Vital Signs', icon: HeartPulse, group: 'Monitoring', hidden: before, flag: chart?.summary.overdue ? 'Due' : null },
    { key: 'fluids', label: 'Fluid Balance', icon: Droplets, group: 'Monitoring', hidden: before },
    { key: 'scores', label: 'Severity Scores', icon: Gauge, group: 'Monitoring', hidden: before, flag: adult && due(doneToday(chart?.scores.filter(s => s.type === 'SOFA'))) },
    { key: 'ventilator', label: 'Breathing Support', icon: Wind, group: 'Organ support', hidden: before },
    { key: 'abg', label: 'Blood Gas (ABG)', icon: FlaskConical, group: 'Organ support', hidden: before },
    { key: 'infusions', label: 'Infusions', icon: Syringe, group: 'Organ support', hidden: before },
    { key: 'devices', label: 'Lines & Checklist', icon: ShieldCheck, group: 'Organ support', hidden: before, flag: due(bundleDone) },
    { key: 'rounds', label: 'Doctor Rounds', icon: Stethoscope, group: 'Team', hidden: before, flag: due(doneToday(chart?.rounds)) },
    { key: 'family', label: 'Family Discussions', icon: MessagesSquare, group: 'Team', hidden: before },
    { key: 'transfer', label: active ? 'Transfer Out' : 'End of Stay', icon: LogOut, group: 'Closing', hidden: before },
    { key: 'activity', label: 'Activity', icon: History, group: 'Closing' },
  ];
  const common = { chart, busy, add, canAdd, canEdit, goTo: go };

  return (
    <RecordShell backLabel="Back to ICU" onBack={place.close} patient={admission?.patient} sections={sections} section={section} onSection={go} loading={loading && !chart} error={error} onRetry={reload}
      chips={stay && (
        <>
          <Chip mono tone="green">{stay.stayNumber}</Chip>
          {active && <Chip>Day {Math.floor(chart.summary.hours / 24) + 1} in ICU</Chip>}
          {stay.isolation && stay.isolation !== 'NONE' && <Chip tone="purple">{words(stay.isolation)} isolation</Chip>}
          {stay.codeStatus && stay.codeStatus !== 'FULL_CODE' && <Chip tone="red">{words(stay.codeStatus)}</Chip>}
        </>
      )}
      right={stay && (
        <>
          <div style={{ color: C.ink, fontWeight: 600, fontSize: 13 }}>{stay.intensivist ? doctorName(stay.intensivist) : doctorName(admission.doctor)}</div>
          <div>{admission.department?.name}{stay.bed ? ` · ${stay.bed.ward.wardName} ${stay.bed.bedNumber}` : ''}</div>
        </>
      )}
      actions={stay && (
        <>
          <Badge tone={active ? 'green' : stay.status === 'REQUESTED' ? 'orange' : 'gray'}>{active ? 'In ICU' : stay.status === 'REQUESTED' ? 'Waiting for a decision' : stay.status === 'DECLINED' ? 'Declined' : OUTCOME[stay.outcome]?.label}</Badge>
          {hasPermission('EMR_VIEW') && <Button small icon={FileHeart} onClick={() => navigate(`/emr?id=${admission.patient.id}`)}>Clinical Record</Button>}
        </>
      )}
      banner={active && chart.flowsheet[0] && <VitalsStrip chart={chart} />}>
      {chart && (
        <>
          {section === 'overview' && <Overview {...common} />}
          {section === 'request' && <Request stay={stay} beds={beds} doctors={staff} busy={busy} me={me} canDecide={stay.status === 'REQUESTED' && hasPermission('ICU_EDIT')}
            onAccept={async body => { const saved = await run('post', `${base}/accept`, body, 'Patient admitted to the ICU'); if (saved) { onBedsChanged(); go('overview'); } return saved; }}
            onDecline={body => run('post', `${base}/decline`, body, 'Request declined')} />}
          {section === 'flowsheet' && <Flowsheet {...common} />}
          {section === 'fluids' && <FluidBalance {...common} />}
          {section === 'scores' && <Scores {...common} />}
          {section === 'ventilator' && <Ventilator {...common} />}
          {section === 'abg' && <BloodGas {...common} />}
          {section === 'infusions' && <Infusions {...common} change={(i, body, message) => run('put', `${base}/infusions/${i}`, body, message)} />}
          {section === 'devices' && <Devices {...common} remove={(d, body, message) => run('post', `${base}/devices/${d}/remove`, body, message)} />}
          {section === 'rounds' && <Rounds {...common} doctors={staff} doctorId={me} />}
          {section === 'family' && <Counselling {...common} />}
          {section === 'transfer' && <TransferOut {...common} icuBeds={beds} openDischarge={hasPermission('DISCHARGE_VIEW') ? () => navigate('/discharge') : null}
            onEnd={async body => { const saved = await run('post', `${base}/end`, body, 'ICU stay closed'); if (saved) onBedsChanged(); return saved; }} />}
          {section === 'activity' && <Card title="Activity"><Activity entries={chart.timeline} /></Card>}
        </>
      )}
    </RecordShell>
  );
}

function VitalsStrip({ chart }) {
  const v = chart.flowsheet[0];
  const pills = [
    ['Heart rate', v.heartRate, '/min', 'heartRate'], ['BP', v.systolic && `${v.systolic}/${v.diastolic ?? '—'}`, 'mmHg'], ['MAP', v.map, '', 'map'], ['SpO₂', v.spo2, '%', 'spo2'], ['Resp. rate', v.respiratoryRate, '/min', 'respiratoryRate'],
    ['Temp', v.temperature, '°C', 'temperature'], ['GCS', v.gcs, '/15'], ['Glucose', v.bloodSugar, 'mg/dL', 'bloodSugar'], ['Urine', v.urineMl, 'mL', 'urineMl'],
  ].filter(([, value]) => value !== null && value !== undefined);
  return (
    <div style={{ background: C.field, borderBottom: `1px solid ${C.line}`, padding: '7px 24px', flexShrink: 0, overflowX: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
      {pills.map(([label, value, unit, key]) => {
        const alarm = key && alarmSide(chart.limits, key, v[key]);
        return (
          <div key={label} style={{ display: 'flex', alignItems: 'baseline', gap: 6, background: C.white, border: `1px solid ${alarm ? '#fca5a5' : C.line}`, borderRadius: 20, padding: '4px 12px', whiteSpace: 'nowrap', flexShrink: 0 }}>
            <span style={{ color: C.sub, fontSize: 11 }}>{label}</span>
            <strong style={{ color: alarm ? C.red : C.ink, fontSize: 13 }}>{alarm ? (alarm === 'low' ? '▼ ' : '▲ ') : ''}{value}</strong><span style={{ color: C.sub, fontSize: 10 }}>{unit}</span>
          </div>
        );
      })}
      <span style={{ marginLeft: 'auto', paddingLeft: 12, fontSize: 11, color: chart.summary.overdue ? C.red : C.sub, whiteSpace: 'nowrap', fontWeight: chart.summary.overdue ? 700 : 400 }}>{span(v.recordedAt)} ago{chart.summary.overdue ? ', overdue' : ''}</span>
    </div>
  );
}

function Overview({ chart, goTo }) {
  const { stay, summary, ventilation, infusions, devices, scores, rounds, abg, counselling, flowsheet, bundles } = chart;
  const active = stay.status === 'ACTIVE', today = isoDate();
  const now = ventilation[0]?.event === 'STOP' ? null : ventilation[0];
  const sofa = scores.filter(s => s.type === 'SOFA'), adult = chart.limits.group === 'ADULT';
  const running = infusions.filter(i => !i.stoppedAt), inPlace = devices.filter(d => !d.removedAt);
  const isToday = r => r?.recordedAt.slice(0, 10) === today;
  const lastTalk = counselling[0];

  return (
    <>
      {active && summary.alerts.length > 0 && <Note tone="red" icon={AlertTriangle}><strong>Outside the alarm limits:</strong> {summary.alerts.join(' · ')}</Note>}
      {active && summary.overdue && <Note tone="orange" icon={Clock}>No vital signs for more than 2 hours{flowsheet[0] ? `, the last ones are from ${fmtShort(flowsheet[0].recordedAt)}` : ''}. <Button tone="link" onClick={() => goTo('flowsheet')}>Chart them now</Button></Note>}
      <Kpis items={[
        { label: 'Time in ICU', value: summary.hours < 48 ? `${summary.hours} h` : plural(Math.floor(summary.hours / 24), 'day'), sub: `since ${fmtShort(stay.admittedAt)}` },
        { label: 'Breathing support', value: now ? SUPPORT[now.support] : 'None', sub: now ? [now.mode, now.fio2 && `FiO₂ ${now.fio2}%`, summary.ventilatorDays && `ventilator day ${summary.ventilatorDays}`].filter(Boolean).join(' · ') : 'breathing alone' },
        { label: 'SOFA score', value: sofa[0]?.total ?? '—', sub: sofa[1] ? `${sofa[1].total} before` : sofa[0] ? 'first score' : adult ? 'not scored yet' : 'for adults only', tone: sofa[1] && sofa[0].total - sofa[1].total >= 2 ? 'red' : undefined },
        { label: 'Fluid balance, 24 h', value: `${summary.balance24h > 0 ? '+' : summary.balance24h < 0 ? '−' : ''}${Math.abs(summary.balance24h).toLocaleString('en-IN')} mL`, sub: `urine ${summary.urine24h.toLocaleString('en-IN')} mL` },
        { label: 'Infusions / lines', value: `${running.length} / ${inPlace.length}`, sub: 'running / in place' },
      ]} />
      <Stack columns="minmax(0,1fr) minmax(0,1fr)">
        <Stack>
          <Card title="Diagnosis and reason for ICU">
            <Facts columns={1} items={[['Diagnosis', stay.diagnosis], ['Reason', stay.reason], ['Treating team', `${doctorName(stay.admission.doctor)}, ${stay.admission.department?.name ?? ''}`], ['Treatment limit', words(stay.codeStatus)]]} />
          </Card>
          <Card title="Plan from the last round" sub={rounds[0] && `${rounds[0].doctor ? doctorName(rounds[0].doctor) : rounds[0].recordedBy} · ${fmtShort(rounds[0].recordedAt)}`} action={<Button small tone="soft" onClick={() => goTo('rounds')}>Rounds</Button>}>
            {rounds[0] ? <Facts columns={1} items={[['Plan', rounds[0].plan], ['Goals', rounds[0].goals], ['Infection', rounds[0].infection]]} /> : <Empty>No round yet.</Empty>}
          </Card>
          <Card title="Running infusions" action={<Button small tone="soft" onClick={() => goTo('infusions')}>Infusions</Button>}>
            {running.length === 0 ? <Empty>None.</Empty> : running.map(i => <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '5px 0', fontSize: 13 }}><span style={{ color: C.text }}>{i.drug} <span style={{ color: C.sub }}>· {words(i.category)}</span></span><strong style={{ color: C.ink, whiteSpace: 'nowrap' }}>{i.rate} {i.rateUnit}</strong></div>)}
          </Card>
        </Stack>
        <Stack>
          {active ? (
            <WorkflowCard title="ICU care today" steps={[
              { label: 'Vital signs every hour', done: !summary.overdue && flowsheet.length > 0, detail: flowsheet[0] ? `Last entry ${span(flowsheet[0].recordedAt)} ago` : 'Nothing charted yet', go: () => goTo('flowsheet') },
              adult && { label: 'SOFA score', done: isToday(sofa[0]), detail: sofa[0] ? `Last: ${sofa[0].total} on ${fmtShort(sofa[0].recordedAt)}` : 'Once a day', go: () => goTo('scores') },
              { label: 'Doctor’s round', done: isToday(rounds[0]), detail: rounds[0] ? `Last: ${fmtShort(rounds[0].recordedAt)}` : 'Not yet', go: () => goTo('rounds') },
              { label: `Prevention checklist, ${shiftNow() === 'NIGHT' ? 'night' : 'day'} shift`, done: bundles.some(b => b.shift === shiftNow() && Date.now() - toDate(b.recordedAt) < 14 * 3600000), detail: bundles[0] ? `Last: ${bundles[0].compliance}% on ${fmtShort(bundles[0].recordedAt)}` : 'Lines, ventilator, pressure care', go: () => goTo('devices') },
              now && ['INVASIVE', 'NIV'].includes(now.support) && { label: 'Blood gas on breathing support', done: isToday(abg[0]), detail: abg[0] ? `Last: ${fmtShort(abg[0].recordedAt)}` : 'Not yet', go: () => goTo('abg') },
              { label: 'Family informed', done: !!lastTalk && Date.now() - toDate(lastTalk.recordedAt) < 48 * 3600000, detail: lastTalk ? `Last talk ${fmtShort(lastTalk.recordedAt)}` : 'No discussion yet', go: () => goTo('family') },
            ].filter(Boolean)} />
          ) : (
            <Card title="End of stay"><Facts items={[['Outcome', OUTCOME[stay.outcome]?.label], ['Left at', fmtDateTime(stay.endedAt)], ['Closed by', stay.endedBy], ['Length of stay', span(stay.admittedAt, stay.endedAt)], ['Summary', stay.transferSummary, true], ['Instructions', stay.transferInstructions, true]]} /></Card>
          )}
          <Card title="Lines and tubes" action={<Button small tone="soft" onClick={() => goTo('devices')}>Lines</Button>}>
            {inPlace.length === 0 ? <Empty>None in place.</Empty> : inPlace.map(d => <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '5px 0', fontSize: 13 }}><span style={{ color: C.text }}>{words(d.type)} <span style={{ color: C.sub }}>· {d.site ?? '—'}</span></span><span style={{ color: C.sub, whiteSpace: 'nowrap' }}>since {fmtShort(d.insertedAt)}</span></div>)}
          </Card>
          {abg[0] && <Card title="Last blood gas" sub={fmtShort(abg[0].recordedAt)} action={<Button small tone="soft" onClick={() => goTo('abg')}>Blood gas</Button>}><Facts columns={4} items={[['pH', abg[0].ph], ['PaCO₂', abg[0].pco2], ['PaO₂', abg[0].po2], ['Lactate', abg[0].lactate], ['Reading', abg[0].interpretation, true]]} /></Card>}
        </Stack>
      </Stack>
    </>
  );
}

function Request({ stay, beds, doctors, busy, me, canDecide, onAccept, onDecline }) {
  const a = stay.admission;
  const own = beds.find(b => b.id === a.bed?.id);
  const free = [...(own ? [own] : []), ...beds.filter(b => b.status === 'AVAILABLE')];
  const newborn = /d$/.test(age(a.patient.dateOfBirth) || '');
  const units = b => (b.ward.wardType === 'NICU') === newborn;
  const sorted = [...free].sort((x, y) => units(y) - units(x));
  return (
    <Stack>
      <Card title="ICU request" action={<Badge tone={PRIORITY_TONE[stay.priority]}>{words(stay.priority)}</Badge>}>
        <Facts columns={3} items={[
          ['Asked by', stay.requestedBy], ['From', stay.requestedFrom], ['Asked at', `${fmtDateTime(stay.requestedAt)}${stay.status === 'REQUESTED' ? ` (${span(stay.requestedAt)} ago)` : ''}`],
          ['Why ICU care is needed', stay.reason, true], ['Diagnosis', stay.diagnosis, true], ['Support needed', stay.supportNeeded], ['Admitted under', `${doctorName(a.doctor)}, ${a.department?.name ?? ''}`], ['Hospital number', a.admissionNumber],
          stay.decidedAt && ['Decision', `${stay.status === 'DECLINED' ? 'Declined' : 'Accepted'} by ${stay.decisionBy}, ${fmtDateTime(stay.decidedAt)}`, true], ['Reason for declining', stay.declineReason, true],
        ]} />
      </Card>
      {stay.status === 'REQUESTED' && !canDecide && <Note icon={Clock}>The ICU team decides on this request. You will see the decision here.</Note>}
      {canDecide && (
        <Stack columns="minmax(0,1.6fr) minmax(0,1fr)">
          <Card title="Accept and give a bed" sub="The patient moves to the ICU bed and the bill changes to the ICU rate from tonight.">
            {free.length === 0 && <Note tone="orange">No ICU bed is free. Move a patient out first, or decline with advice.</Note>}
            <Form draftKey="accept" columns={2} busy={busy} submitLabel="Accept Patient" submitTone="primary" initial={{ bedId: own?.id, intensivistId: me && doctors.find(d => d.id === me)?.department?.name === 'Critical Care' ? me : '', isolation: 'NONE', codeStatus: stay.codeStatus }} onSubmit={onAccept}
              fields={[
                { name: 'bedId', label: 'ICU bed', type: 'select', numeric: true, required: true, options: sorted.map(b => ({ value: b.id, label: `${b.ward.wardName} · ${b.bedNumber}${b === own ? ' (already in this bed)' : ''}` })) },
                { name: 'intensivistId', label: 'Intensivist in charge', type: 'select', numeric: true, required: true, options: [...doctors].sort((x, y) => (y.department?.name === 'Critical Care') - (x.department?.name === 'Critical Care')).map(d => ({ value: d.id, label: `${doctorName(d)} · ${d.specialization ?? ''}` })) },
                { name: 'isolation', label: 'Isolation', type: 'select', options: ISOLATION }, { name: 'codeStatus', label: 'Treatment limit', type: 'select', options: CODE_STATUS },
              ]} />
          </Card>
          <Card title="Decline" sub="Tell the ward what to do instead.">
            <Form draftKey="decline" columns={1} busy={busy} submitLabel="Decline Request" submitTone="danger" onSubmit={onDecline} fields={[{ name: 'declineReason', label: 'Reason and advice', type: 'textarea', required: true, rows: 5, maxLength: 255 }]} />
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
      <Card title="End of stay" action={openDischarge && stay.outcome !== 'STEP_DOWN' && <Button small onClick={openDischarge}>Open Discharge</Button>}>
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
        <Form draftKey="end" columns={2} busy={busy} submitLabel={v => (v.outcome === 'STEP_DOWN' ? 'Move to Ward' : 'Close ICU Stay')} submitTone="primary" initial={{ outcome: 'STEP_DOWN' }} onSubmit={onEnd}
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
