import { useState } from 'react';
import { Activity as Pulse, FlaskConical, Gauge, MessagesSquare, ShieldCheck, Stethoscope } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Card, Empty, Facts, Kpis } from '../../components/module/ui';
import { DoseDialog, DoseLine, PlanCard, ResultsCard, SignsCard, TaskCard, criticalResults, dosesDue, isToday, nameOf } from '../../components/module/care';
import Columns from '../../components/module/Columns';
import { useNow, useSave } from '../../components/module/hooks';
import { fmtAt, fmtDateTime, fmtShort, fmtSince, fmtTime, fmtWhen, plural, signed, span, toDate, words } from '../../components/module/format';
import { asResult, measured, outOfRange } from '../../components/module/results';
import { OUTCOME, SUPPORT, charted, fixed, withUnit } from './icuData';
import { alarmSide } from './IcuMonitoring';
import { shiftNow } from './IcuSupport';

const HOUR = 3600000, GRACE = 15 * 60000;
const time = v => toDate(v).getTime();

const link = (text, go) => <button type="button" className="link" onClick={go}>{text}</button>;
/** The first page of an ICU stay: how the patient is, what is due, what was given and what is out of range. */
export default function Overview({ chart, allergies, goTo, canAdd, mar, labs, mayGive }) {
  const { user, hasPermission } = useAuth();
  const now = useNow();
  const { stay, abg, rounds, devices, limits, flowsheet, infusions } = chart, patient = stay.admission.patient;
  const active = stay.status === 'ACTIVE';
  const { busy, save } = useSave();
  const [dose, setDose] = useState(null);
  const inPlace = devices.filter(d => !d.removedAt), round = rounds[0], gas = abg[0], onGive = mayGive ? setDose : null;
  const confirm = async order => { if (await save('post', `/lab/orders/${order.id}/acknowledge-critical`, { acknowledgedBy: nameOf(user) }, 'The critical result is confirmed')) labs.reload(); };

  const next = flowsheet[0] ? time(flowsheet[0].recordedAt) + HOUR : null, late = next && now > next + GRACE;
  const values = [...measured((labs.data || []).map(asResult), patient), ...gases(chart), ...sugar(chart)];

  return (
    <div className="gaps">
      <Columns
        left={[
          <SignsCard key="signs" list={flowsheet} signs={signsFor(limits)} aside={active && next && <span style={{ fontSize: 14, color: now > next + HOUR ? C.red : late ? C.amber : C.mut }}>{late ? `Next was due ${fmtAt(next)}` : `Next ${fmtAt(next)}`}</span>} />,
          active && (mar.data || infusions.length > 0) && <DoseLine key="doses" list={mar.data || []} infusions={infusions} now={now} onGive={onGive} action={link('All doses', () => goTo(mar.data ? 'mar' : 'infusions'))} />,
        ]}
        right={[
          active ? (
            <TaskCard key="todo" loads={[mar, labs]} steps={dailySteps(chart, now).map(s => ({ ...s, run: () => goTo(s.key) }))} open={[
              ...criticalResults(labs.data, hasPermission('LAB_VIEW') && confirm, busy),
              { key: 'signs', tone: !next || chart.summary.overdue ? 'red' : late ? 'orange' : 'blue', icon: Pulse, what: 'Vital signs', when: !next ? 'Nothing recorded yet' : late ? `Late, were due ${fmtAt(next)}` : `Due ${fmtAt(next)}`, act: canAdd && 'Record', run: () => goTo('flowsheet') },
              ...dosesDue(mar.data, now, onGive),
            ]} />
          ) : <Card key="todo" title="End of stay"><Facts items={[['Outcome', OUTCOME[stay.outcome]?.label], ['Left at', fmtDateTime(stay.endedAt)], ['Closed by', stay.endedBy], ['Length of stay', span(stay.admittedAt, stay.endedAt)], ['Summary', stay.transferSummary, true], ['Instructions', stay.transferInstructions, true]]} /></Card>,
          (labs.data || values.length > 0) && <ResultsCard key="results" values={values} out={outOfRange(values)} onAll={labs.data ? () => goTo('labs') : null} />,
          <PlanCard key="plan" text={round && [round.plan, round.goals && `Goals: ${round.goals}`].filter(Boolean).join('\n')} doctor={round?.doctor} by={round?.recordedBy} at={round?.recordedAt} onAll={() => goTo('rounds')} />,
        ]}
        extra={[
          <Card key="lines" title="Lines and tubes" action={link('All lines', () => goTo('devices'))}>
            {inPlace.length === 0 ? <Empty>None in place.</Empty> : inPlace.map(d => <div key={d.id} className="pair"><span>{words(d.type)}{d.site && <> <span className="aside">{d.site}</span></>}</span><span style={{ color: C.mut }}>since {fmtShort(d.insertedAt)}</span></div>)}
          </Card>,
          gas && <Card key="gas" title="Last blood gas" sub={fmtWhen(gas.recordedAt)} action={link('All blood gases', () => goTo('abg'))}><Facts columns={4} least={82} items={[['pH', fixed(gas.ph, 2)], ['PaCO₂', withUnit(gas.pco2, 'mmHg')], ['PaO₂', withUnit(gas.po2, 'mmHg')], ['Lactate', withUnit(fixed(gas.lactate, 1), 'mmol/L')], ['Reading', gas.interpretation, true]]} /></Card>,
        ]} />
      <Figures chart={chart} now={now} />
      {dose && <DoseDialog dose={dose} patient={patient} allergies={allergies} onClose={() => setDose(null)} onSaved={mar.reload} />}
    </div>
  );
}

// ─── Vital signs ─────────────────────────────────────────────────────────────

// normal: usual values of an adult at rest. Outside them a sign is amber, outside the alarm limits of the patient's age group it is red.
const SIGNS = [
  { key: 'heartRate', span: 40, label: 'Heart rate', unit: '/min', normal: [60, 100], limits: ['pulseLow', 'pulseHigh'] },
  { key: 'systolic', span: 60, label: 'Blood pressure', unit: 'mmHg', normal: [90, 140], second: 'diastolic', short: true, goal: 'Upper value' },
  { key: 'map', span: 30, label: 'Mean pressure', unit: 'mmHg', normal: [65], limits: ['mapLow'] },
  { key: 'spo2', span: 10, label: 'Oxygen', unit: '%', normal: [92], limits: ['spo2Low'] },
  { key: 'respiratoryRate', span: 16, label: 'Breaths', unit: '/min', normal: [12, 20], limits: ['breathsLow', 'breathsHigh'] },
  { key: 'temperature', span: 3, label: 'Temperature', unit: '°C', normal: [36, 37.5], limits: ['temperatureLow', 'temperatureHigh'] },
  { key: 'urineMl', span: 40, label: 'Urine', unit: 'mL/h', normal: [30], limits: ['urineLow'] },
  { key: 'gcs', span: 6, label: 'Coma score', unit: 'of 15', normal: [15], all: true, range: '15', quiet: true },
];
/** The signs with their zone: the usual values for adults, the alarm limits of the age group for children. */
const signsFor = limits => SIGNS.map(s => {
  const adult = limits.group === 'ADULT' || s.all;
  return { ...s, zone: adult ? s.normal : (s.limits ?? []).map(name => limits[name]), goal: s.goal ?? (adult ? undefined : 'Alarm limits'), reached: !adult && s.key === 'temperature', alarm: value => alarmSide(limits, s.key, value) };
});

const GASES = [{ key: 'ph', digits: 2, name: 'pH, blood gas', low: 7.35, high: 7.45 }, { key: 'lactate', digits: 1, name: 'Lactate', high: 2, unit: 'mmol/L' }];
const gases = ({ abg, limits }) => (limits.group === 'NEWBORN' ? [] : GASES.map(({ key, digits, ...g }) => {
  const [now, before] = abg.filter(a => a[key] !== null && a[key] !== undefined);
  return now && { ...g, value: now[key], written: fixed(now[key], digits), before: before?.[key], beforeWritten: before && fixed(before[key], digits), at: now.recordedAt, side: g.high !== undefined && now[key] > g.high ? 'high' : g.low !== undefined && now[key] < g.low ? 'low' : null };
}).filter(Boolean));

/** The blood sugar at the bed stands with the results: it is measured a few times a day, not every hour. */
function sugar({ flowsheet, limits }) {
  const [now, before] = flowsheet.filter(f => f.bloodSugar !== null && f.bloodSugar !== undefined), [low, high] = limits.group === 'ADULT' ? [70, 180] : [limits.sugarLow, limits.sugarHigh];
  if (!now) return [];
  return [{ name: 'Blood sugar at the bed', low, high, unit: 'mg/dL', value: now.bloodSugar, before: before?.bloodSugar, at: now.recordedAt, side: now.bloodSugar > high ? 'high' : now.bloodSugar < low ? 'low' : null, critical: !!alarmSide(limits, 'bloodSugar', now.bloodSugar) }];
}

/** What belongs to every day in the ICU. */
function dailySteps({ scores, rounds, bundles, ventilation, abg, counselling, limits }, now) {
  const vent = ventilation[0]?.event === 'STOP' ? null : ventilation[0], sofa = scores.find(s => s.type === 'SOFA'), bundle = bundles.find(b => b.shift === shiftNow() && now - time(b.recordedAt) < 14 * HOUR), talk = counselling[0];
  const today = r => isToday(r?.recordedAt);
  return [
    limits.group === 'ADULT' && { key: 'scores', icon: Gauge, what: 'SOFA score', due: 'Once a day', done: today(sofa) && `${sofa.total}, ${fmtTime(sofa.recordedAt)}` },
    { key: 'rounds', icon: Stethoscope, what: 'Doctor’s round', due: 'Not done today', done: today(rounds[0]) && fmtTime(rounds[0].recordedAt) },
    { key: 'devices', icon: ShieldCheck, what: 'Prevention checklist', due: `For the ${shiftNow() === 'NIGHT' ? 'night' : 'day'} shift`, done: bundle && `${bundle.compliance}%, ${fmtTime(bundle.recordedAt)}` },
    vent && ['INVASIVE', 'NIV'].includes(vent.support) && { key: 'abg', icon: FlaskConical, what: 'Blood gas', due: 'Once a day on breathing support', done: today(abg[0]) && fmtTime(abg[0].recordedAt) },
    { key: 'family', icon: MessagesSquare, what: 'Talk with the family', due: talk ? `Last talk ${fmtWhen(talk.recordedAt)}` : 'No talk yet', done: talk && now - time(talk.recordedAt) < 48 * HOUR && fmtSince(talk.recordedAt) },
  ].filter(Boolean);
}

function Figures({ chart, now }) {
  const { summary, stay, ventilation, scores, infusions, devices, limits, flowsheet } = chart, day = charted(flowsheet, now);
  const vent = ventilation[0]?.event === 'STOP' ? null : ventilation[0], sofa = scores.filter(s => s.type === 'SOFA');
  return (
    <Kpis items={[
      { label: 'Time in the ICU', value: summary.hours < 48 ? `${summary.hours} h` : plural(Math.floor(summary.hours / 24), 'day'), sub: `since ${fmtShort(stay.admittedAt)}` },
      { label: 'Breathing support', value: vent ? SUPPORT[vent.support] : 'None', sub: vent ? [vent.mode, vent.fio2 && `FiO₂ ${vent.fio2}%`, summary.ventilatorDays && `ventilator day ${summary.ventilatorDays}`].filter(Boolean).join(', ') : 'breathing alone' },
      { label: 'SOFA score', value: sofa[0]?.total ?? '—', sub: sofa[1] ? `${sofa[1].total} before` : sofa[0] ? 'first score' : limits.group === 'ADULT' ? 'not scored yet' : 'for adults only', tone: sofa[1] && sofa[0].total - sofa[1].total >= 2 ? 'red' : undefined },
      { label: 'Fluid balance, 24 h', value: day.any ? `${signed(summary.balance24h)} mL` : '—', sub: day.urine ? `urine ${summary.urine24h.toLocaleString('en-IN')} mL` : day.any ? 'no urine charted' : 'nothing charted' },
      { label: 'Infusions and lines', value: `${infusions.filter(i => !i.stoppedAt).length} and ${devices.filter(d => !d.removedAt).length}`, sub: 'running and in place' },
    ]} />
  );
}
