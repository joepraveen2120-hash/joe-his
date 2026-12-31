// The first page of a visit: how the patient is, what is due, and what was done so far.
import { Activity as Pulse, BedDouble, ClipboardCheck, DoorOpen, Gavel, NotebookPen, Stethoscope, Timer, UserSearch } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Activity, Badge, Button, Card, Facts, Note } from '../../components/module/ui';
import { PlanCard, ResultsCard, SignsCard, TaskCard, criticalResults, nameOf } from '../../components/module/care';
import Columns from '../../components/module/Columns';
import { useSave } from '../../components/module/hooks';
import { asResult, measured, outOfRange } from '../../components/module/results';
import { fmtAt, fmtDate, fmtDateTime, fmtShort, fmtTime, span, toDate } from '../../components/module/format';
import { MODES, OUTCOME, erSigns, fromEr, isHere, trackOf, waiting } from './erData';
import { KIND_ICON, TrackCard, stepState, what } from './Treat';
import { Decided } from './End';

const link = (text, go) => <button type="button" className="link" onClick={go}>{text}</button>;

/** How the patient came. The desk sees this too, without the illness. */
export const Arrival = ({ v }) => (
  <Card title="Arrival">
    <Facts items={[
      ['Arrived', fmtDateTime(v.arrivedAt)], ['How', MODES[v.arrivalMode]], ['Sent by', v.referredFrom, true], ['Complaint', v.complaint, true], ['Since', v.since], ['Who came along', v.broughtBy], ['Phone of this person', v.broughtByPhone],
      ['Phone of the patient', v.patient.phone], ['Contact', [v.patient.emergencyContactName, v.patient.emergencyContactPhone].filter(Boolean).join(', ')], ['Insurance', v.patient.insurancePayer?.payerName],
    ]} />
  </Card>
);

export default function Overview({ er, now, edit, isDoctor, mayPlace, go, open, orders, onDone, onTake, onIdentify }) {
  const { user, hasPermission } = useAuth(), { busy, save } = useSave(), v = er.visit, p = v.patient, { labs } = orders;
  const signs = er.observations.map(fromEr), last = signs[0], track = trackOf(er, now), wait = waiting(er, now), here = isHere(v), arrived = String(v.arrivedAt);
  const confirm = async order => { if (await save('post', `/lab/orders/${order.id}/acknowledge-critical`, { acknowledgedBy: nameOf(user) }, 'The critical result is confirmed')) labs.reload(); };
  const own = (labs.data || []).filter(o => String(o.createdDate) >= arrived.slice(0, 10)), values = labs.data && measured(own.map(asResult), p);
  const due = er.signsEvery ? toDate(last?.recordedAt ?? v.arrivedAt).getTime() + er.signsEvery * 60000 : null, given = er.treatments.filter(t => t.status === 'DONE').sort((a, b) => b.doneAt.localeCompare(a.doneAt));

  const open1 = track ? [...track.late, ...track.open.filter(s => !s.late).slice(0, 1)] : [];
  const tasks = [
    ...criticalResults(own, hasPermission('LAB_VIEW') && confirm, busy),
    ...open1.map(s => ({ key: `s${s.key}`, tone: s.late ? 'red' : 'blue', icon: Timer, what: s.name, when: `${track.name}: ${stepState(s)[0]}`, act: edit && 'Open', run: () => go('track') })),
    v.status === 'BED' && { key: 'bed', tone: wait?.late ? 'red' : 'blue', icon: BedDouble, what: 'Bed', when: `Asked for ${span(v.decidedAt, now)} ago${wait?.late ? `, ${wait.text}` : ''}`, act: 'Open', run: () => go('end') },
    v.level && { key: 'signs', tone: er.signsLate ? 'orange' : 'blue', icon: Pulse, what: 'Vital signs', when: !last ? 'Nothing recorded yet' : er.signsLate ? `Late, were due ${fmtAt(due)}` : `Due ${fmtAt(due)}`, act: edit && 'Record', run: () => go('signs') },
    ...er.treatments.filter(t => t.status === 'ORDERED').reverse().map(t => ({ key: `t${t.id}`, tone: 'blue', icon: KIND_ICON[t.kind], what: what(t), when: `Ordered ${span(t.recordedAt, now)} ago`, act: edit && (t.kind === 'PROCEDURE' ? 'Done' : 'Give'), run: () => onDone(t) })),
    v.medicoLegal && !v.policeToldAt && { key: 'legal', tone: 'orange', icon: Gavel, what: 'Tell the police', when: 'Police case, not told yet', act: 'Open', run: () => go('legal') },
    v.unknownPerson && { key: 'name', tone: 'orange', icon: UserSearch, what: 'Find out the name', when: 'Registered without a name', act: mayPlace && 'Enter', run: onIdentify },
  ].filter(Boolean);
  const late = wait?.late ? 'red' : 'blue';
  const steps = [
    { key: 'triage', icon: ClipboardCheck, what: 'Triage', tone: v.level ? undefined : wait?.late ? 'red' : 'orange', due: wait && !v.level ? (wait.late ? wait.text : `Due ${wait.text}`) : '', done: v.triagedAt && fmtTime(v.triagedAt), act: edit ? 'Start' : 'Open', run: () => go('triage') },
    v.level && { key: 'doctor', icon: Stethoscope, what: 'Seen by a doctor', tone: late, due: wait ? (wait.late ? wait.text : `Due ${wait.text}`) : 'Not yet', done: v.seenAt && `after ${span(v.arrivedAt, v.seenAt)}`, act: edit && (user?.role === 'DOCTOR' ? 'Take over' : 'Choose'), run: v.seenAt ? () => go('assessment') : onTake },
    v.level && { key: 'assessment', icon: NotebookPen, what: 'Assessment', due: 'Not written yet', done: v.assessedAt && fmtTime(v.assessedAt), act: edit && isDoctor ? 'Write' : 'Open', run: () => go('assessment') },
    v.assessedAt && !v.outcome && { key: 'end', icon: DoorOpen, what: 'What happens next', due: 'Not decided yet', act: edit && isDoctor ? 'Decide' : 'Open', run: () => go('end') },
  ].filter(Boolean).map(s => ({ ...s, tone: s.tone ?? 'blue' }));

  return (
    <div className="gaps">
      {er.booked.length > 0 && here && <Note tone="gray">This patient has an appointment today with Dr. {er.booked.join(', Dr. ')}.</Note>}
      <Columns
        left={[
          <SignsCard key="signs" list={signs} signs={erSigns(p)} hours={24} />,
          track && <TrackCard key="track" track={track} onOpen={() => go('track')} />,
        ]}
        right={[
          here ? <TaskCard key="todo" loads={[labs]} open={tasks} steps={steps} /> : <Decided key="end" er={er} short />,
          <PlanCard key="plan" title="Diagnosis and plan" link="Assessment" text={[v.diagnosis, v.plan].filter(Boolean).join('\n\n')} doctor={v.doctor} by={v.assessedBy} at={v.assessedAt} onAll={() => go('assessment')} empty="No assessment yet." />,
          values?.length > 0 && <ResultsCard key="results" values={values} out={outOfRange(values)} onAll={() => go('labs')} />,
        ]}
        extra={[
          given.length > 0 && (
            <Card key="given" title="Given and done" action={link('All', () => go('treatment'))}>
              {given.slice(0, 6).map(t => <div key={t.id} className="pair"><span><strong style={{ fontWeight: 500 }}>{what(t)}</strong>{t.result && <span className="second">{t.result}</span>}</span><span className="second">{fmtTime(t.doneAt)}</span></div>)}
            </Card>
          ),
          <Arrival key="arrival" v={v} />,
          er.notes.length > 0 && <Card key="notes" title="Last note" sub={`${er.notes[0].recordedBy}, ${fmtShort(er.notes[0].recordedAt)}`} action={link(er.notes.length > 1 ? `All ${er.notes.length} notes` : 'Notes', () => go('notes'))}><p style={{ margin: 0, whiteSpace: 'pre-line' }}>{er.notes[0].text}</p></Card>,
          er.earlier.length > 0 && <Earlier key="earlier" list={er.earlier} open={open} />,
          <Card key="events" title="Latest events" action={er.timeline.length > 6 && link('All', () => go('activity'))}><Activity entries={er.timeline.slice(0, 6)} /></Card>,
        ]} />
    </div>
  );
}

export const Earlier = ({ list, open }) => (
  <Card title="Earlier visits here">
    {list.map(x => (
      <div key={x.id} className="pair" style={{ alignItems: 'center' }}>
        <span style={{ minWidth: 0 }}><strong style={{ fontWeight: 500 }}>{x.diagnosis || x.complaint}</strong><span className="second">{fmtDate(x.arrivedAt)}</span></span>
        <span className="row-acts"><Badge tone={OUTCOME[x.outcome]?.tone}>{OUTCOME[x.outcome]?.label ?? 'Open'}</Badge><Button small onClick={() => open(x.id)} aria-label={`Open the visit of ${fmtDate(x.arrivedAt)}`}>Open</Button></span>
      </div>
    ))}
  </Card>
);
