import { useState } from 'react';
import { Activity as Pulse, ClipboardCheck, Siren, Stethoscope } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Activity, Badge, Card, Empty, Facts } from '../../components/module/ui';
import { DoseDialog, DoseLine, FluidsCard, PlanCard, ResultsCard, SignsCard, TaskCard, criticalResults, dosesDue, isToday, nameOf } from '../../components/module/care';
import Columns from '../../components/module/Columns';
import { useNow, useSave } from '../../components/module/hooks';
import { doctorName, fmtDate, fmtDateTime, fmtShort, fmtTime, fmtWhen, plural, toDate, words } from '../../components/module/format';
import { bedDetail, daysIn } from '../../components/module/beds';
import { wardSigns } from '../../components/module/vitals';
import { asResult, measured, outOfRange } from '../../components/module/results';
import { assessmentFacts } from './WardCare';
import { OT_TONE, events, fluids } from './stayData';
import { STATE } from '../ot/steps';

const link = (text, go) => <button type="button" className="link" onClick={go}>{text}</button>;
/** The first page of a stay: how the patient is, what is due, what was given and what is out of range. */
export default function StaySummary({ stay, record, allergies, active, mayWard, mayDoctor, go, orders, mar, fluid, escalations, reload }) {
  const { user, hasPermission } = useAuth();
  const now = useNow(), { labs } = orders;
  const { busy, save } = useSave();
  const [dose, setDose] = useState(null);
  const { vitals, rounds, assessments, receptions, notes, requests } = record, p = stay.patient, round = rounds[0], care = assessments[0];
  const onGive = active && mayWard ? setDose : null;
  const confirm = async order => { if (await save('post', `/lab/orders/${order.id}/acknowledge-critical`, { acknowledgedBy: nameOf(user) }, 'The critical result is confirmed')) labs.reload(); };
  const values = labs.data && measured(labs.data.map(asResult), p), day = fluids(fluid.data, now - 24 * 3600000);
  const rows = [...orders.rows, ...requests.map(o => ({ key: `o${o.id}`, name: o.proposedProcedure || 'Operation', at: o.createdDate, open: ['PENDING', 'SCHEDULED'].includes(o.status), text: `Operation: ${(STATE[o.status]?.[0] ?? words(o.status)).toLowerCase()}`, tone: OT_TONE[o.status], run: () => go('ot') }))]
    .sort((a, b) => b.open - a.open || String(b.at).localeCompare(String(a.at)));
  const alarms = (escalations.data || []).filter(e => now - toDate(e.escalationDateTime) < 48 * 3600000);

  const steps = [
    { key: 'vitals', icon: Pulse, what: 'Vitals', due: vitals[0] ? `Last ones ${fmtWhen(vitals[0].recordedAt)}` : 'Nothing recorded yet', done: isToday(vitals[0]?.recordedAt) && fmtTime(vitals[0].recordedAt), act: mayWard ? 'Record' : 'Open' },
    { key: 'rounds', icon: Stethoscope, what: 'Doctor Rounds', due: round ? `Last one ${fmtWhen(round.roundAt)}` : 'No round yet', done: isToday(round?.roundAt) && fmtTime(round.roundAt), act: mayDoctor ? 'Write' : 'Open' },
    { key: 'assessment', icon: ClipboardCheck, what: 'Nursing Assessment', due: 'Not done yet', done: care && fmtShort(care.assessedAt) },
  ].map(s => ({ ...s, run: () => go(s.key) }));

  return (
    <div className="gaps">
      <Columns
        left={[
          <SignsCard key="signs" list={vitals} signs={wardSigns(p)} hours={72} />,
          active && <DoseLine key="doses" list={mar.data || []} now={now} onGive={onGive} action={link('All doses', () => go('mar'))} />,
        ]}
        right={[
          active ? (
            <TaskCard key="todo" loads={[mar, labs]} steps={steps} open={[
              ...alarms.map(e => ({ key: `e${e.id}`, tone: 'red', icon: Siren, what: e.criticalFinding || e.triggerType || 'Escalation', when: [e.triggerType, `reported ${fmtWhen(e.escalationDateTime)}`, e.doctorNotified && `${e.doctorNotified} was told`].filter(Boolean).join(', ') })),
              ...criticalResults(labs.data, hasPermission('LAB_VIEW') && confirm, busy), ...dosesDue(mar.data, now, onGive),
            ]} />
          ) : <Card key="todo" title="End of the stay" action={link('Summary', () => go('discharge'))}><Facts items={[['Left at', fmtDateTime(stay.dischargeDate)], ['How it ended', words(stay.dischargeType || 'Discharged')], ['Length of stay', daysIn(stay) ? plural(daysIn(stay), 'day') : 'Less than a day'], ['Final diagnosis', stay.finalDiagnosis, true]]} /></Card>,
          values && <ResultsCard key="results" values={values} out={outOfRange(values)} onAll={() => go('labs')} />,
          <PlanCard key="plan" text={round && [round.plan, round.medicationChanges && `Medicines: ${round.medicationChanges}`, round.newOrders && `New orders: ${round.newOrders}`, round.dischargePlan && `Discharge: ${round.dischargePlan}`].filter(Boolean).join('\n')} doctor={round?.doctor} at={round?.roundAt} onAll={() => go('rounds')} />,
        ]}
        extra={[
          rows.length > 0 && <Tests key="tests" rows={rows} onAll={() => go('orders')} />,
          <Card key="care" title="Care" sub={care && `From the nursing assessment, ${fmtWhen(care.assessedAt)}`} action={link('Assessment', () => go('assessment'))}>
            {care ? <Facts items={assessmentFacts(care)} /> : <Empty>No nursing assessment yet.</Empty>}
          </Card>,
          fluid.data?.length > 0 && <FluidsCard key="fluids" day={day} list={fluid.data} action={link('All entries', () => go('fluids'))} />,
          <Card key="events" title="Latest events" sub="Notes, vital signs and requests"><Activity entries={events({ stay, rounds, notes, vitals, assessments, receptions, requests })} /></Card>,
        ]} />
      <Card title="Stay">
        <Facts columns={4} items={[
          ['Admitted', fmtDateTime(stay.admissionDate)], ['Type', stay.admissionType], ['Doctor', [stay.doctor && doctorName(stay.doctor), stay.doctor?.specialization].filter(Boolean).join(', ')], ['Department', stay.department?.name], ['Reason', stay.admissionReason, true],
          ['Ward', [stay.ward?.wardName, stay.ward?.floor].filter(Boolean).join(', ')], ['Bed', stay.bed && [stay.bed.bedNumber, bedDetail(stay.bed)].filter(Boolean).join(', ')], ['Payer', stay.payer], ['Policy', p.insurancePolicyNumber && `${p.insurancePolicyNumber}${p.insuranceValidityDate ? `, valid until ${fmtDate(p.insuranceValidityDate)}` : ''}`],
          ['Phone', p.phone], ['Emergency contact', [p.emergencyContactName, p.emergencyContactRelationship && `(${p.emergencyContactRelationship.toLowerCase()})`, p.emergencyContactPhone].filter(Boolean).join(' ')], ['Entered by', stay.createdBy], ['Last change', stay.modifiedDate && `${fmtShort(stay.modifiedDate)}, ${stay.modifiedBy}`],
        ]} />
      </Card>
      {dose && <DoseDialog dose={dose} patient={p} allergies={allergies} onClose={() => setDose(null)} onSaved={reload.mar} />}
    </div>
  );
}

/** The tests, scans and operations of this stay, as useOrders lists them. What is still open comes first. */
function Tests({ rows, onAll }) {
  const open = rows.filter(r => r.open).length;
  return (
    <Card title="Tests and operations" sub={`${rows.length} during this stay${open ? `, ${open} open` : ''}`} action={link('All orders', onAll)}>
      {rows.slice(0, 7).map((r, i) => (
        <div key={r.key} className="pair" style={{ alignItems: 'center', borderTop: i ? `1px solid ${C.line}` : 0, padding: '7px 0' }}>
          <span style={{ minWidth: 0 }}>{r.run ? link(r.name, r.run) : <strong>{r.name}</strong>}<span className="second">{fmtShort(r.at)}</span></span>
          {!r.open && r.result ? <span style={{ maxWidth: '55%', whiteSpace: 'normal', textAlign: 'right', fontSize: 14, color: r.critical ? C.red : C.mut }}>{r.result.length > 64 ? `${r.result.slice(0, 64).trimEnd()}…` : r.result}</span> : <Badge tone={r.tone ?? 'orange'}>{r.text}</Badge>}
        </div>
      ))}
    </Card>
  );
}
