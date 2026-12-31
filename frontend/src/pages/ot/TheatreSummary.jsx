import { useMemo } from 'react';
import { Check, CircleAlert } from 'lucide-react';
import { C } from '../../components/module/theme';
import { Badge, Card, Facts, Note } from '../../components/module/ui';
import { fmtDate, fmtShort, fmtTime, plural, span, toDate } from '../../components/module/format';
import { FIT, GROUPS, STEPS, oldBooking, something } from './steps';

const HOUR = 3600000;
const time = v => toDate(v).getTime();

/** Where the operation stands: what to be careful about, every step, the plan and the result. */
export default function TheatreSummary({ x, next, go, now, late }) {
  const r = x.last('request'), plan = x.last('schedule'), pre = x.last('preop'), sleep = x.last('anesthesia'), op = x.last('procedure'), note = x.last('opnote'), done = STEPS.filter(s => x.all(s.key).length).length;
  const card = (title, items, section, columns = 2) => <Card title={title} action={<button type="button" className="link" onClick={() => go(section)}>Open</button>}><Facts columns={columns} items={items} /></Card>;
  return (
    <div className="gaps">
      <Alerts x={x} late={late} />
      <section className="card card-pad">
        <div className="card-head"><h3>Steps</h3><span className="second">{done} of {STEPS.length} recorded</span></div>
        <div className="phases">
          {GROUPS.map(group => {
            const steps = STEPS.filter(s => s.group === group);
            return (
              <div key={group}>
                <h4>{group}<span>{steps.filter(s => x.all(s.key).length).length} of {steps.length}</span></h4>
                {steps.map(s => {
                  const list = x.all(s.key), on = s.key === next?.key;
                  return (
                    <button key={s.key} type="button" onClick={() => go(s.key)}>
                      <span className={`step tiny${list.length ? ' done' : on ? ' on' : ''}`}>{list.length > 0 && <Check size={10} strokeWidth={3.4} aria-label="Recorded:" />}</span>
                      <span><strong>{s.label}</strong><span>{list.length ? s.when(list[0]) ?? plural(list.length, 'entry', 'entries') : on ? 'Next' : s.optional ? 'If needed' : 'Open'}</span></span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </section>
      <Course {...{ x, now }} />
      <div className="two even">
        {card('Plan', [
          ['Operation', r.proposedProcedure, true], ['Date', plan.scheduledDate && [fmtDate(plan.scheduledDate), plan.scheduledTime].filter(Boolean).join(', ')], ['Room', plan.otRoom], ['Surgeon', plan.surgeonName ?? r.surgeonName], ['Anesthetist', plan.anesthesiologistName ?? r.anesthesiologistName],
          ['Scrub nurse', plan.scrubNurse], ['Circulating nurse', plan.circulatingNurse], ['Risk grade', pre.asaGrade && `ASA ${pre.asaGrade}`], ['For the anesthesia', pre.fitForAnesthesia && (FIT[pre.fitForAnesthesia]?.[0] ?? pre.fitForAnesthesia)], ['Blood', x.blood?.text, true], ['Special needs', r.specialRequirements, true],
        ], plan.id ? 'schedule' : 'request')}
        {(op.id || note.id) && card('Result', [
          ['Findings', note.findings ?? op.intraOpFindings, true], ['Course', note.operationNote ?? op.procedureDetails, true], ['Orders for the ward', note.postOpOrders, true], ['Blood loss', (op.bloodLossMl ?? note.bloodLossMl) && `${op.bloodLossMl ?? note.bloodLossMl} mL`], ['Specimen', op.specimenDetails ?? note.specimenDetails],
          ['Complications', note.complications ?? op.complications ?? sleep.complications],
        ], note.id ? 'opnote' : 'procedure')}
      </div>
    </div>
  );
}

function Alerts({ x, late }) {
  const pre = x.last('preop'), sleep = x.last('preanesthesia'), consent = x.last('consent'), booking = x.last('booking'), op = x.last('procedure'), started = !!op.id, last = x.all('recovery')[0];
  const troubles = [...new Set([something(x.last('anesthesia').complications), something(op.complications)].filter(Boolean))];
  const list = [
    late && ['orange', 'The planned time has passed.', 'Start the operation, or change its plan.'],
    !started && pre.fitForAnesthesia === 'NOT_FIT' && ['red', 'Not fit for the anesthesia.', pre.remarks ?? pre.fitnessRemarks], !started && pre.fitForAnesthesia === 'FIT_WITH_PRECAUTIONS' && ['orange', 'Fit with precautions.', pre.remarks ?? pre.fitnessRemarks],
    !started && booking.patientReadiness === 'NOT_READY' && ['orange', 'The patient is not ready.', booking.remarks], oldBooking(x) && ['orange', 'The plan has changed after the booking.', oldBooking(x)], !started && consent.id && !consent.patientSigned && !consent.guardianSigned && ['orange', 'The consent is not signed yet.'],
    !started && sleep.fastingStatus === 'NOT_FASTED' && ['orange', 'The patient is not fasted.'], !started && x.blood?.tone === 'orange' && ['orange', 'The blood is not ready yet:', `${x.blood.text}.`], ...troubles.map(text => ['orange', 'Complication:', text]), last?.bleeding === 'SEVERE' && ['red', 'Heavy bleeding in the recovery room', `at ${fmtShort(last.recordedAt)}.`],
  ].filter(Boolean);
  return list.map(([tone, what, more]) => <Note key={what + more} tone={tone} icon={CircleAlert} style={{ margin: 0 }}><strong>{what}</strong> {more}</Note>);
}

/** Anesthesia, operation and recovery on one line of time. */
function Course({ x, now }) {
  const sleep = x.last('anesthesia'), op = x.last('procedure'), room = x.all('recovery'), back = x.last('return').transferTime;
  const rows = useMemo(() => {
    const end = (from, to) => (to ? time(to) : Math.min(now, time(from) + 6 * HOUR));
    const row = (name, from, to, more) => from && { name, from: time(from), to: Math.max(end(from, to), time(from) + 60000), running: !to, ...more };
    const first = room.at(-1)?.recordedAt, last = room[0]?.recordedAt;
    return [
      row('Anesthesia', sleep.startTime, sleep.endTime), row('Operation', op.startTime, op.endTime, { marks: [['First cut', op.skinIncisionTime], ['Wound closed', op.closureTime]].filter(([, at]) => at).map(([name, at]) => ({ name, at: time(at) })) }),
      row('Recovery room', first, back > first ? back : last > first ? last : null),
    ].filter(Boolean);
  }, [sleep, op, room, back, now]);
  if (!rows.length) return null;

  const from = Math.min(...rows.map(r => r.from)), to = Math.max(...rows.map(r => r.to));
  const start = new Date(from); start.setMinutes(0, 0, 0);
  const hours = Math.max(1, Math.ceil((to - start.getTime()) / HOUR)), every = Math.ceil(hours / 9), length = Math.ceil(hours / every) * every, left = t => `${((t - start.getTime()) / (length * HOUR)) * 100}%`;
  if (hours > 48) return null;  // the records do not belong to one operation
  const ticks = Array.from({ length: length / every + 1 }, (_, i) => start.getTime() + i * every * HOUR), closed = rows.flatMap(r => r.marks ?? []);
  return (
    <section className="card card-pad">
      <div className="card-head"><h3>Course on {fmtDate(new Date(from))}</h3>{closed.length > 0 && <span className="second">{closed.map(m => `${m.name} ${fmtTime(new Date(m.at))}`).join('  ·  ')}</span>}</div>
      <div className="spans">
        {rows.map(r => (
          <div key={r.name}>
            <span>{r.name}</span>
            <div>
              {ticks.map(t => <i key={t} style={{ left: left(t) }} />)}
              <span className={r.running ? 'bar-time running' : 'bar-time'} style={{ left: left(r.from), width: `${((r.to - r.from) / (length * HOUR)) * 100}%` }}>{(r.marks ?? []).map(m => <b key={m.name} title={`${m.name} at ${fmtTime(new Date(m.at))}`} style={{ left: `${((m.at - r.from) / (r.to - r.from)) * 100}%` }} />)}</span>
            </div>
            <span>{r.running ? <Badge tone="blue">Since {fmtTime(new Date(r.from))}</Badge> : <><strong>{span(new Date(r.from), new Date(r.to))}</strong><span className="second">{fmtTime(new Date(r.from))} to {fmtTime(new Date(r.to))}</span></>}</span>
          </div>
        ))}
        <div className="span-axis" aria-hidden="true"><span /><div>{ticks.map(t => <span key={t} style={{ left: left(t), color: C.mut }}>{fmtTime(new Date(t))}</span>)}</div><span /></div>
      </div>
    </section>
  );
}
