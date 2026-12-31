import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity as Pulse, ArrowRight, BadgeCheck, ClipboardCheck, DoorOpen, Droplets, Eye, Flame, FolderHeart, ListChecks, Siren } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { NURSING_WRITE, WARD_WRITE } from '../../utils/permissions';
import { C } from '../../components/module/theme';
import { Activity, Badge, Button, Card, Empty, Facts, RecordShell, Spinner } from '../../components/module/ui';
import { DoseDialog, DoseLine, FluidsCard, PlanCard, SignsCard, TaskCard, criticalResults, dosesDue, isLate, isToday, nameOf } from '../../components/module/care';
import Columns from '../../components/module/Columns';
import { useLoad, useNow, useSave } from '../../components/module/hooks';
import { doctorName, fmtShort, fmtTime, fmtWhen, toDate, words } from '../../components/module/format';
import { fromWard, wardSigns } from '../../components/module/vitals';
import { asResult } from '../../components/module/results';
import { SCAN_DONE } from '../opd/consultData';
import { useStay, useStayHead } from '../ipd/StayChart';
import { Assessments, Medicines, Reception, ViewOnly, VitalSigns } from '../ipd/WardCare';
import { fluids, inHouse, newest } from '../ipd/stayData';
import { CarePlans, Escalations, Fluids, Handovers, Identity, Observations, Pain, Procedures, handoverFacts } from './CareRecords';

const HOUR = 3600000;
const LISTS = [['receptions', 'nursing', 'reception', 'receivedDateTime'], ['checks', 'nursing', 'verification', 'verifiedDateTime'], ['plans', 'nursing', 'care-plan', 'createdDateTime'], ['pain', 'nursing', 'pain', 'assessmentDateTime'], ['fluid', 'nursing', 'fluid-io', 'recordedDateTime'],
  ['procedures', 'nursing', 'procedures', 'procedureDateTime'], ['notes', 'nursing', 'obs-notes', 'noteDateTime'], ['findings', 'nursing', 'escalations', 'escalationDateTime'], ['handovers', 'nursing', 'handover', 'handoverDateTime'],
  ['assessments', 'ipd', 'nursing-assessment', 'assessedAt'], ['vitals', 'ipd', 'vitals', 'recordedAt'], ['mar', 'ipd', 'mar', 'scheduledTime'], ['rounds', 'ipd', 'rounds', 'roundAt']];

/** All lists of a stay, newest first: { vitals: { data, list, reload … } }. LISTS never changes, so the hooks always run in the same order. */
function useLists(id, ready) {
  const loads = {};
  for (const [key, area, path] of LISTS) loads[key] = useLoad(ready ? `/${area}/${id}/${path}` : null); // eslint-disable-line react-hooks/rules-of-hooks
  const data = LISTS.map(([key]) => loads[key].data);
  return useMemo(() => Object.fromEntries(LISTS.map(([key, , , time], i) => [key, { ...loads[key], list: newest(data[i], time) }])), [...data, ...LISTS.map(([key]) => loads[key].error)]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** The work of the nurses for one stay. */
export default function NursingChart({ id, list, place }) {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate(), now = useNow();
  const { stay, loading, error, reload } = useStay(id, list), p = stay?.patient;
  const all = useLists(id, !!stay), get = key => all[key].list;
  const labs = useLoad(stay && hasPermission('LAB_VIEW', 'OPD_VIEW', 'EMR_VIEW') ? `/lab/orders/patient/${p.id}` : null), scans = useLoad(stay && hasPermission('RADIOLOGY_VIEW', 'OPD_VIEW', 'EMR_VIEW') ? `/radiology/orders/patient/${p.id}` : null);
  const head = useStayHead(stay, get('assessments')), vitals = useMemo(() => all.vitals.list.map(fromWard), [all.vitals.list]);
  const { busy, save } = useSave();
  const [dose, setDose] = useState(null), [report, setReport] = useState(false);

  const active = inHouse(stay), mayWard = active && hasPermission(...WARD_WRITE), mayNurse = active && hasPermission(...NURSING_WRITE), go = place.setSection;
  const today = (key, time) => { const last = get(key)[0]; return isToday(last?.[time]) && fmtTime(last[time]); }, ago = (key, time, none) => { const last = get(key)[0]; return last ? `Last one ${fmtWhen(last[time])}` : none; };
  const care = get('assessments')[0], plan = get('plans').find(x => x.status === 'ACTIVE'), lastPain = [get('pain')[0]?.assessmentDateTime, vitals.find(v => v.painScore !== null && v.painScore !== undefined)?.recordedAt].filter(Boolean).sort().at(-1);
  const steps = !stay ? [] : [
    { key: 'vitals', icon: Pulse, what: 'Vitals Monitoring', due: vitals[0] ? `Last ones ${fmtWhen(vitals[0].recordedAt)}` : 'Nothing recorded yet', done: today('vitals', 'recordedAt'), act: mayWard ? 'Record' : 'Open' },
    { key: 'pain', icon: Flame, what: 'Pain Assessment', due: lastPain ? `Last asked ${fmtWhen(lastPain)}` : 'Not asked yet', done: isToday(lastPain) && fmtTime(lastPain) },
    { key: 'observations', icon: Eye, what: 'Observation Notes', due: ago('notes', 'noteDateTime', 'No observation yet'), done: today('notes', 'noteDateTime') },
    { key: 'fluids', icon: Droplets, what: 'Fluid Intake / Output', due: ago('fluid', 'recordedDateTime', 'Nothing recorded yet'), done: today('fluid', 'recordedDateTime'), when: get('fluid').length > 0 },
    { key: 'reception', icon: DoorOpen, what: 'Patient Reception', due: 'Not written down', done: get('receptions')[0] && fmtShort(get('receptions')[0].receivedDateTime) }, { key: 'identity', icon: BadgeCheck, what: 'Identity Verification', due: 'Not done yet', done: get('checks')[0] && fmtShort(get('checks')[0].verifiedDateTime) },
    { key: 'assessment', icon: ClipboardCheck, what: 'Initial Assessment', due: 'Not done yet', done: care && fmtShort(care.assessedAt) }, { key: 'plan', icon: ListChecks, what: 'Nursing Care Plan', due: 'None is active', done: plan && fmtShort(plan.createdDateTime) },
  ].filter(s => s.when !== false).map(s => ({ ...s, run: () => go(s.key) }));
  const isDue = key => active && steps.some(s => s.key === key && !s.done) ? 'Due' : null, late = active ? get('mar').filter(m => isLate(m, now)).length : 0, recent = get('findings').filter(e => active && now - toDate(e.escalationDateTime) < 48 * HOUR);

  const sections = [
    { key: 'summary', label: 'Patient Overview' },
    { key: 'reception', label: 'Patient Reception', tab: 'Admission', flag: get('receptions').length ? true : isDue('reception') }, { key: 'identity', label: 'Identity Verification', tab: 'Admission', flag: get('checks').length ? true : isDue('identity') },
    { key: 'assessment', label: 'Initial Assessment', tab: 'Assessment', flag: care ? true : isDue('assessment') }, { key: 'plan', label: 'Nursing Care Plan', tab: 'Assessment', flag: plan ? true : isDue('plan') },
    { key: 'vitals', label: 'Vitals Monitoring', tab: 'Monitoring', flag: isDue('vitals') }, { key: 'pain', label: 'Pain Assessment', tab: 'Monitoring', flag: isDue('pain') }, { key: 'fluids', label: 'Fluid Intake / Output', tab: 'Monitoring', flag: isDue('fluids') },
    { key: 'mar', label: 'Medication (MAR)', flag: late ? `${late} late` : null },
    { key: 'procedures', label: 'Nursing Procedures', tab: 'Clinical', count: get('procedures').length }, { key: 'observations', label: 'Observation Notes', tab: 'Clinical', flag: isDue('observations') }, { key: 'findings', label: 'Escalation / Critical', tab: 'Clinical', count: get('findings').length },
    { key: 'handover', label: 'Shift Handover' },
  ];
  const section = sections.some(s => s.key === place.section) ? place.section : 'summary';
  const own = { summary: 'vitals', reception: 'receptions', identity: 'checks', plan: 'plans', fluids: 'fluid', observations: 'notes', assessment: 'assessments', handover: 'handovers' }[section] ?? section, wait = all[own];
  const common = { id, stay, patient: p, allergies: head.allergies, active }, care1 = key => ({ id, list: get(key), may: mayNurse, onSaved: all[key].reload });

  // What the next nurse has to know, taken from this record
  const open = {
    pendingTasks: steps.filter(s => !s.done).map(s => `${s.what}: ${s.due.charAt(0).toLowerCase()}${s.due.slice(1)}`).join('\n'),
    pendingMedications: [...get('mar')].reverse().filter(m => m.status === 'DUE' && toDate(m.scheduledTime) - now < 12 * HOUR).map(m => `${[m.medicationName, m.dose].filter(Boolean).join(', ')}: ${fmtShort(m.scheduledTime)}${isLate(m, now) ? ' (late)' : ''}`).join('\n'),
    pendingInvestigations: [...(labs.data || []).map(asResult).filter(l => (l.result === null || l.result === undefined) && !['REJECTED', 'CANCELLED'].includes(l.status)).map(l => l.testName), ...(scans.data || []).filter(s => !SCAN_DONE.includes(s.status) && s.status !== 'CANCELLED').map(s => s.procedure)].join('\n'),
  };

  return (
    <RecordShell backLabel="All nursing patients" onBack={place.close} patient={p} section={section} onSection={go} loading={!stay ? loading : all.vitals.data === null && !all.vitals.error} error={!stay ? error : wait?.error} onRetry={!stay ? reload : wait?.reload}
      about={stay?.admissionNumber} chips={head.chips} facts={head.facts} sections={sections}
      actions={stay && (
        <>
          {hasPermission('EMR_VIEW') && <Button icon={FolderHeart} onClick={() => navigate(`/emr?id=${p.id}`)}>Clinical record</Button>}
          {mayNurse && section !== 'findings' && <Button tone="danger" icon={Siren} onClick={() => { setReport(true); go('findings'); }}>Report critical finding</Button>}
          {mayWard && section !== 'vitals' && <Button tone="primary" icon={Pulse} onClick={() => go('vitals')}>Record vital signs</Button>}
        </>
      )}>
      {stay && (wait && wait.data === null ? <Spinner /> : (
        <>
          {active && !mayNurse && section !== 'summary' && <div style={{ marginBottom: 18 }}><ViewOnly /></div>}
          {section === 'summary' && (
            <Summary {...{ stay, vitals, steps, go, active, now, plan }} rounds={get('rounds')} doses={get('mar')} fluid={get('fluid')} handover={get('handovers')[0]} notes={get('notes')} procedures={get('procedures')} pain={get('pain')} loads={[all.mar, labs]}
              onGive={mayWard ? setDose : null} open={[
                ...recent.map(e => ({ key: `e${e.id}`, tone: 'red', icon: Siren, what: e.criticalFinding || e.triggerType, when: [`Reported ${fmtWhen(e.escalationDateTime)}`, e.doctorNotified && `${e.doctorNotified} was told`].filter(Boolean).join(', '), act: 'Open', run: () => go('findings') })),
                ...criticalResults(labs.data, hasPermission('LAB_VIEW') && active && (async o => { if (await save('post', `/lab/orders/${o.id}/acknowledge-critical`, { acknowledgedBy: nameOf(user) }, 'The critical result is confirmed')) labs.reload(); }), busy), ...(active ? dosesDue(get('mar'), now, mayWard ? setDose : null) : []),
              ]} />
          )}
          {section === 'reception' && <Reception {...common} list={get('receptions')} may={mayWard} onSaved={all.receptions.reload} />}
          {section === 'identity' && <Identity {...common} {...care1('checks')} />}
          {section === 'vitals' && <VitalSigns {...common} list={vitals} may={mayWard} onSaved={all.vitals.reload} />}
          {section === 'mar' && <Medicines {...common} list={get('mar')} may={mayWard} onChange={all.mar.reload} />}
          {section === 'pain' && <Pain {...care1('pain')} vitals={vitals} />}
          {section === 'fluids' && <Fluids {...care1('fluid')} now={now} />}
          {section === 'observations' && <Observations {...care1('notes')} />}
          {section === 'assessment' && <Assessments {...common} name="Initial Assessment" list={get('assessments')} may={mayWard} onSaved={all.assessments.reload} />}
          {section === 'plan' && <CarePlans {...care1('plans')} />}
          {section === 'procedures' && <Procedures {...care1('procedures')} />}
          {section === 'findings' && <Escalations {...care1('findings')} doctor={stay.doctor && doctorName(stay.doctor)} start={report} onClose={() => setReport(false)} />}
          {section === 'handover' && <Handovers {...care1('handovers')} open={open} />}
          {dose && <DoseDialog dose={dose} patient={p} allergies={head.allergies} onClose={() => setDose(null)} onSaved={all.mar.reload} />}
        </>
      ))}
    </RecordShell>
  );
}

const link = (text, go) => <button type="button" className="link" onClick={go}>{text}</button>;

function Summary({ stay, vitals, steps, open, loads, go, active, now, plan, rounds, doses, fluid, handover, notes, procedures, pain, onGive }) {
  const round = rounds[0], day = fluids(fluid, now - 24 * HOUR), one = (at, action, details, performedBy) => ({ id: `${action}${at}`, performedAt: at, action, details, performedBy });
  const latest = [
    ...notes.map(n => one(n.noteDateTime, 'Observation', [n.observation, n.interventionDone].filter(Boolean).join(' '), n.enteredBy)), ...procedures.map(x => one(x.procedureDateTime, x.procedureName, x.observations, x.performedBy)),
    ...pain.map(x => one(x.assessmentDateTime, `Pain ${x.painScore ?? '—'} of 10`, [x.painLocation, x.reliefMeasuresGiven].filter(Boolean).join(': '), x.recordedBy)),
  ].filter(e => e.performedAt).sort((a, b) => b.performedAt.localeCompare(a.performedAt)).slice(0, 6);
  return (
    <Columns
      left={[
        <SignsCard key="signs" list={vitals} signs={wardSigns(stay.patient)} hours={72} />,
        active && <DoseLine key="doses" list={doses} now={now} onGive={onGive} action={link('All doses', () => go('mar'))} />,
      ]}
      right={[
        <TaskCard key="todo" open={open} steps={active ? steps : []} loads={loads} />,
        <PlanCard key="plan" title="Plan of the doctor" text={round && [round.plan, round.medicationChanges && `Medicines: ${round.medicationChanges}`, round.newOrders && `New orders: ${round.newOrders}`].filter(Boolean).join('\n')} doctor={round?.doctor} at={round?.roundAt} />,
        <Card key="handover" title="Last handover" sub={handover && `${words(handover.shiftTime)} shift, ${fmtWhen(handover.handoverDateTime ?? handover.shiftDate)}`} action={link('All handovers', () => go('handover'))}>
          {!handover ? <Empty>No handover yet.</Empty> : (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 14, fontWeight: 500 }}>{handover.outgoingNurse || 'Not named'}<ArrowRight size={16} aria-label="to" style={{ color: C.mut }} />{handover.incomingNurse || 'Not named'}{handover.patientCondition && <Badge>{words(handover.patientCondition)}</Badge>}</div>
              {handoverFacts(handover).some(([, value]) => value) && <Facts columns={1} items={handoverFacts(handover)} />}
            </>
          )}
        </Card>,
      ]}
      extra={[
        <Card key="care" title="Care plan" action={link(plan ? 'Open' : 'All plans', () => go('plan'))}>
          {plan ? <Facts columns={1} items={[['Nursing diagnosis', plan.nursingDiagnosis], ['Goals', plan.goals], ['What to do', plan.interventions], ['Precautions', plan.precautions], ['How often to check', plan.monitoringFrequency]]} /> : <Empty>No care plan is active.</Empty>}
        </Card>,
        fluid.length > 0 && <FluidsCard key="fluids" day={day} list={fluid} action={link('All entries', () => go('fluids'))} />,
        <Card key="latest" title="Latest entries"><Activity entries={latest} /></Card>,
      ]} />
  );
}
