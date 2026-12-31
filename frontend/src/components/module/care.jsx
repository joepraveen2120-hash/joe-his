// Cards about a patient in a bed, shared by the ICU, the wards and nursing.
import { useState } from 'react';
import { Check, ChevronRight, Clock, FlaskConical, Pill, ShieldAlert, ShieldCheck, Stethoscope, Syringe, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C, TONES, grid } from './theme';
import { Button, Card, Chip, Empty, Facts, Problem, Todo } from './ui';
import { FormDialog } from './Form';
import { Legend, ResultList, Spark, TimeLines } from './charts';
import { useLoad, useSave } from './hooks';
import { doctorName, fmtAt, fmtDay, fmtShort, fmtSince, fmtTime, fmtWhen, initials, isoDate, isoMinute, personName, plural, signed, toDate, unique } from './format';
import { allergiesOf, allergyOf } from './vitals';
import { clash } from './rx';
import { criticalValue } from './results';

const HOUR = 3600000;
const time = v => toDate(v).getTime();
const known = v => v !== null && v !== undefined;
const upper = text => text[0].toUpperCase() + text.slice(1);

export const GIVEN = { ADMINISTERED: 'Given', HELD: 'Held back', REFUSED: 'Refused by the patient', MISSED: 'Missed' };
export const nameOf = user => [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username;
export const isToday = v => !!v && isoDate(toDate(v)) === isoDate();

/** What the patient is allergic to, for everybody who treats or gives something: null while loading, false when it cannot be read. also: a note of this page that may name one more. */
export function useAllergies(patientId, version, also) {
  const { data, error } = useLoad(patientId ? `/patients/${patientId}/allergies` : null, null, version);
  return !data ? (error ? false : null) : allergiesOf({ ...data, allergyNotes: unique([...data.allergyNotes, allergyOf(also)]) });
}
/** The line of a form that warns of a medicine, also when nobody knows whether the patient is allergic. find(values): the allergy that speaks against it; what: "give this medicine". */
export const allergyField = (list, what, find) => ({
  type: 'note', tone: list === false ? 'orange' : 'red', show: v => list === false || !!find(v),
  label: v => (list === false ? `The allergies could not be loaded. Ask the patient before you ${what}.` : `Allergy on record: ${find(v)}. Ask the doctor before you ${what}.`),
});
export const AllergyChip = ({ list }) => (list === false ? <Chip tone="orange" icon={ShieldAlert}>Allergies could not be loaded</Chip>
  : list && (list.length ? <Chip tone="red" icon={ShieldAlert}>Allergy: {list.join(', ')}</Chip> : <Chip icon={ShieldCheck}>No allergy on record</Chip>));

// ─── Vital signs ─────────────────────────────────────────────────────────────
// signs: { key, label, unit, zone: [low, high], alarm(value) → low|high|null, second, short, goal, range, reached, quiet }.
// Outside its zone a value is amber, with an alarm it is red. second is the key of the lower value of a pressure; short leaves the unit out of the tile;
// goal and range are the words for the zone; reached: the upper limit itself is too high already; quiet: never opened by itself; span: how much of the scale the curve shows at least.

const FLAG = { bad: { chip: 'red', mark: C.bad }, warn: { chip: 'amb', mark: C.warn } };

function flagOf({ zone: [low, high] = [], alarm }, value) {
  if (!known(value)) return null;
  const side = alarm?.(value);
  if (side) return { side, tone: 'bad' };
  return low !== undefined && value < low ? { side: 'low', tone: 'warn' } : high !== undefined && value > high ? { side: 'high', tone: 'warn' } : null;
}
function goalOf({ zone: [low, high] = [], goal, range }) {
  if (low === undefined && high === undefined) return null;
  return `${goal ?? (high === undefined ? 'Goal' : 'Normal')}: ${range ?? (low === undefined ? `up to ${high}` : high === undefined ? `${low} or more` : `${low} to ${high}`)}`;
}
const limitsOf = ({ zone: [low, high] = [], reached }) => [{ side: 'low', value: low }, { side: 'high', value: high, reached }];
const linesOf = (s, list) => {
  const course = key => list.map(f => ({ x: time(f.recordedAt), y: f[key] }));
  return s.second ? [{ name: 'Upper value', points: course(s.key) }, { name: 'Lower value', points: course(s.second) }] : [{ name: s.label, points: course(s.key) }];
};
const toneOf = (s, list, last) => flagOf(s, last?.[s.key])?.tone ?? (list.some(f => flagOf(s, f[s.key])?.tone === 'bad') ? 'bad' : 'warn');
const textOf = (s, r) => (known(r?.[s.key]) ? `${r[s.key]}${s.second ? `/${r[s.second] ?? '—'}` : ''}` : '—');

/** The time that ends with the last reading: "last 24 hours", or "24 hours until 29 Dec" when nothing was recorded for long. */
function periodOf(hours, end) {
  const length = hours > 24 ? `${hours / 24} days` : `${hours} hours`;
  return Date.now() - end > (hours / 2) * HOUR ? `${length} until ${fmtDay(end)}` : `last ${length}`;
}

/** The latest reading as tiles; the chosen tile shows its course below. list: readings from new to old. */
export function SignsCard({ list, signs, hours = 24, aside }) {
  const [picked, setPicked] = useState(null);
  if (!list.length) return <Card title="Vital signs"><Empty>No vital signs yet.</Empty></Card>;
  const newest = list[0], end = time(newest.recordedAt), recent = list.filter(f => time(f.recordedAt) >= end - hours * HOUR);
  // Not every sign is taken every time: show the last one there is, and say when it is older
  const tiles = signs.map(s => { const last = recent.find(f => known(f[s.key])); return { ...s, last, flag: flagOf(s, last?.[s.key]) }; });
  const chosen = tiles.find(s => s.key === picked) ?? ['bad', 'warn'].map(tone => tiles.find(s => s.flag?.tone === tone && !s.quiet)).find(Boolean) ?? tiles.find(s => s.last) ?? tiles[0];
  const goal = goalOf(chosen);

  return (
    <section className="card card-pad grows">
      <div className="card-head"><h3>Vital signs {isToday(newest.recordedAt) ? `at ${fmtTime(newest.recordedAt)}` : `on ${fmtShort(newest.recordedAt)}`}</h3>{aside}</div>
      <div className="vitals" style={{ '--n': signs.length % 4 && !(signs.length % 3) ? 3 : 4 }}>
        {tiles.map(s => {
          const on = s.key === chosen.key;
          return (
            <button key={s.key} type="button" className="vital" aria-pressed={on} onClick={() => setPicked(s.key)} disabled={!s.last}>
              <span className="vital-name">{s.brief ? <><span className="wide">{s.label}</span><span className="brief">{s.brief}</span></> : s.label}</span>
              <span className="vital-value"><strong>{textOf(s, s.last)}</strong>{!s.short && s.last && <span>{s.unit}</span>}</span>
              <span className="vital-foot">
                {s.last ? <Spark points={recent.map(f => ({ x: time(f.recordedAt), y: f[s.key] }))} end={s.flag ? FLAG[s.flag.tone].mark : undefined} ground={on ? C.soft : C.card} /> : <span className="second">Not recorded</span>}
                {s.last && s.last !== newest && <span className="second">{isToday(s.last.recordedAt) ? fmtTime(s.last.recordedAt) : fmtWhen(s.last.recordedAt).split(/,| at /)[0]}</span>}
                {s.flag && <span className={`chip ${FLAG[s.flag.tone].chip}`}>{s.flag.side === 'low' ? 'Low' : 'High'}</span>}
              </span>
            </button>
          );
        })}
      </div>
      <div className="vital-title">
        <h4>{chosen.label}, {periodOf(hours, end)} <span>{chosen.unit}</span></h4>
        {goal && <span className="key" style={{ color: C.green, fontWeight: 600 }}><span className="zone-key" />{goal}</span>}
      </div>
      <div className="grown"><TimeLines key={chosen.key} label={chosen.label} height="fill" least={chosen.span} ending band={!!chosen.second} tone={toneOf(chosen, recent, chosen.last)} limits={limitsOf(chosen)} series={linesOf(chosen, recent)} /></div>
    </section>
  );
}

/** Every sign of a period in its own chart, with one crosshair for all of them. about: what the green fields mean. */
export function SignCharts({ list, signs, about }) {
  const [cursor, setCursor] = useState(null);
  if (!list.length) return null;
  const range = [time(list[list.length - 1].recordedAt), time(list[0].recordedAt)], at = cursor === null ? null : list.find(f => time(f.recordedAt) === cursor);
  return (
    <Card title="Course" sub={[at ? `At ${fmtShort(at.recordedAt)}` : 'Latest values', about].filter(Boolean).join(' · ')} action={<Legend items={[{ name: 'Reading', color: 'var(--c1)' }]} alarm="Out of range" />}>
      <div style={grid('repeat(auto-fit, minmax(330px, 1fr))', '20px 28px')}>
        {signs.filter(s => list.some(f => known(f[s.key]))).map(s => {
          const now = at ?? list.find(f => known(f[s.key])), flag = flagOf(s, now[s.key]);
          return (
            <div key={s.key}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, marginBottom: 2 }}>
                <span style={{ flex: 1, fontWeight: 600 }}>{s.label}</span>
                <strong style={{ fontSize: 17 }}>{textOf(s, now)}</strong><span style={{ color: C.mut, fontSize: 14 }}>{s.unit}</span>
                {flag && <span className={`chip ${FLAG[flag.tone].chip}`} style={{ alignSelf: 'center' }}>{flag.side === 'low' ? 'Low' : 'High'}</span>}
              </div>
              <TimeLines label={s.label} least={s.span} band={!!s.second} range={range} cursor={cursor} onCursor={setCursor} tone={toneOf(s, list)} limits={limitsOf(s)} series={linesOf(s, list)} />
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// ─── Fluids ──────────────────────────────────────────────────────────────────

const mL = (some, value) => (some ? `${value} mL` : '—');
/** The last 24 hours. day: from fluids() of pages/ipd/stayData.js, list: all entries from new to old. */
export const FluidsCard = ({ day, list, action }) => (
  <Card title="Fluids, last 24 hours" action={action}>
    {day.ins || day.outs ? <Facts keepEmpty columns={3} least={64} items={[['In', mL(day.ins, day.intake.toLocaleString('en-IN'))], ['Out', mL(day.outs, day.output.toLocaleString('en-IN'))], ['Balance', mL(true, signed(day.balance))]]} />
      : <Empty>Nothing was recorded. The last entry is from {fmtShort(list[0].recordedDateTime)}.</Empty>}
  </Card>
);

// ─── What to do ──────────────────────────────────────────────────────────────

const LATE = 30 * 60000, ORDER = ['red', 'orange', 'blue'];
export const isLate = (m, now) => m.status === 'DUE' && now - time(m.scheduledTime) > LATE;
const byNeedle = m => /^(iv|im|sc|s\/c|i\/v)\b/i.test(m.route ?? '');

/** Doses that are late or due in the next four hours, as lines of the to-do card. */
export const dosesDue = (list, now, onGive) => (list ?? []).filter(m => m.status === 'DUE' && time(m.scheduledTime) < now + 4 * HOUR).sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime) || (a.medicationName ?? '').localeCompare(b.medicationName ?? '')).map(m => {
  const late = isLate(m, now);
  return { key: `m${m.id}`, tone: late ? 'orange' : 'blue', icon: byNeedle(m) ? Syringe : Pill, what: m.medicationName, when: upper(`${m.dose ? `${m.dose}, ` : ''}${late ? 'late, was due' : 'due'} ${fmtAt(m.scheduledTime)}`), act: onGive && 'Give', run: () => onGive(m) };
});
/** Critical laboratory results that nobody has confirmed. */
export const criticalResults = (orders, onConfirm, busy) => (orders ?? []).filter(o => o.isCritical && !o.criticalAcknowledgedAt && !['REJECTED', 'CANCELLED'].includes(o.status)).map(o => {
  const worst = criticalValue(o, o.patient);
  return {
    key: `l${o.id}`, tone: 'red', icon: FlaskConical, what: (worst ? [worst.name, worst.value, worst.unit] : [o.testName.replace(/^Serum /, ''), o.result, o.unit]).filter(Boolean).join(' '), when: 'Critical, not confirmed', act: onConfirm && 'Confirm', run: () => onConfirm(o), busy,
  };
});

/** open: { key, tone: red|orange|blue, icon, what, when, act, run, busy }, the urgent ones first. steps: { key, icon, what, due, done, run }, done is a short text once it is done. loads: lists that may have failed. */
export function TaskCard({ open, steps = [], loads = [], empty = 'Nothing is open.' }) {
  const [all, setAll] = useState(false);
  const list = [...open, ...steps.filter(s => !s.done).map(s => ({ tone: 'blue', act: 'Open', ...s, when: s.due }))].sort((a, b) => ORDER.indexOf(a.tone) - ORDER.indexOf(b.tone));
  const done = steps.filter(s => s.done);
  return (
    <section className="card" style={{ padding: '20px 10px 12px' }}>
      <div className="card-head" style={{ padding: '0 12px 8px' }}><h3>To do</h3><span style={{ fontSize: 14, color: C.mut }}>{list.length} open</span></div>
      {loads.filter(x => x.error).map((x, i) => <div key={i} style={{ padding: '0 12px' }}><Problem text={x.error} onRetry={x.reload} /></div>)}
      {!list.length && <Empty>{empty}</Empty>}
      {(all ? list : list.slice(0, 6)).map(({ key, tone, icon: Icon, what, when, act, run, busy }) => (
        <Todo key={key} tone={tone} icon={Icon} what={what} why={<span style={{ color: tone === 'blue' ? undefined : TONES[tone].text }}>{when}</span>}>
          {act && <Button tone={tone === 'blue' ? 'plain' : 'primary'} busy={busy} onClick={run} aria-label={`${act}: ${what}`}>{act}</Button>}
        </Todo>
      ))}
      {list.length > 6 && <button type="button" className="link" style={{ margin: '6px 12px 4px' }} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
      {done.length > 0 && (
        <ul className="done-list">
          {done.map(s => <li key={s.key}><button type="button" onClick={s.run}><Check size={16} strokeWidth={2.4} /><span>{s.what}</span><span>{s.done}</span><ChevronRight size={15} /></button></li>)}
        </ul>
      )}
    </section>
  );
}

// ─── Plan and results ────────────────────────────────────────────────────────

/** The plan of the last round with the doctor who wrote it. */
export function PlanCard({ title = 'Plan from the last round', text, doctor, by, at, onAll, link = 'All notes', empty = 'No round yet.' }) {
  return (
    <Card title={title} action={onAll && <button type="button" className="link" onClick={onAll}>{link}</button>}>
      {at ? (
        <>
          <p style={{ margin: '0 0 14px', whiteSpace: 'pre-line' }}>{text || 'No plan was written.'}</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <span className="face" aria-hidden="true">{doctor ? initials(doctor) : <Stethoscope size={17} />}</span>
            <span style={{ lineHeight: 1.35 }}><strong style={{ display: 'block' }}>{doctor ? doctorName(doctor) : by || 'Doctor not named'}</strong><span className="second">{[doctor?.department?.name, fmtWhen(at)].filter(Boolean).join(', ')}</span></span>
          </div>
        </>
      ) : <Empty>{empty}</Empty>}
    </Card>
  );
}

/** values: every measured value, out: those outside their range, the worst first, as emrData.js finds them. */
export function ResultsCard({ values, out, onAll }) {
  return (
    <Card title="Results out of range" action={onAll && <button type="button" className="link" onClick={onAll}>All results</button>}>
      {out.length === 0 ? <Empty>{values.length ? 'All results are in the normal range.' : 'No results yet.'}</Empty> : <ResultList rows={out} most={5} />}
    </Card>
  );
}

// ─── Medicines ───────────────────────────────────────────────────────────────

const HOURS = 22;
const MARK = { ADMINISTERED: ['given', Check], COMPLETED: ['given', Check], HELD: ['held', X], REFUSED: ['held', X], MISSED: ['held', X] };

/** Doses and infusions on a line of time around now: about seven hours back and fifteen ahead. What is late since before that stands below the name. */
export function DoseLine({ title = 'Medicines today', list, infusions = [], now, onGive, action }) {
  const start = new Date(now - 6.5 * HOUR);
  start.setHours(start.getHours() - (start.getHours() % 2), 0, 0, 0);
  const from = start.getTime(), to = from + HOURS * HOUR;
  const x = t => `${Math.max(0, Math.min(100, ((t - from) / (to - from)) * 100)).toFixed(2)}%`;
  const drips = infusions.filter(i => !i.stoppedAt || time(i.stoppedAt) > from);

  const rows = new Map();
  list.filter(m => isLate(m, now) || (time(m.scheduledTime) >= from && time(m.scheduledTime) <= to)).sort((a, b) => time(a.scheduledTime) - time(b.scheduledTime)).forEach(m => {
    const key = [m.medicationName, m.dose, m.route].join('|');
    if (!rows.has(key)) rows.set(key, { key, name: m.medicationName || 'No name', how: [m.dose, m.route].filter(Boolean).join(', '), doses: [] });
    rows.get(key).doses.push(m);
  });
  const first = r => (r.doses.some(m => isLate(m, now)) ? 0 : Math.min(...r.doses.filter(m => m.status === 'DUE').map(m => time(m.scheduledTime)), Infinity));
  const sorted = [...rows.values()].sort((a, b) => first(a) - first(b) || a.name.localeCompare(b.name));
  const kinds = new Set(list.filter(m => time(m.scheduledTime) >= from && time(m.scheduledTime) <= to).map(m => MARK[m.status]?.[0]));
  const ticks = Array.from({ length: Math.floor(HOURS / 4) + 1 }, (_, i) => from + (i * 4 + 2) * HOUR).filter(t => t < to && Math.abs(t - now) > 3.4 * HOUR);

  return (
    <section className="card card-pad">
      <div className="card-head">
        <h3>{title}</h3>
        <div className="doses-key">
          <span className="key"><Check size={16} strokeWidth={2.4} style={{ color: C.green }} />Given</span>
          <span className="key"><Clock size={16} strokeWidth={2.2} style={{ color: C.amber }} />Late</span>
          <span className="key"><span />Planned</span>
          {kinds.has('held') && <span className="key"><X size={16} strokeWidth={2.4} style={{ color: C.red }} />Not given</span>}
          {action}
        </div>
      </div>
      {!sorted.length && !drips.length ? <Empty>No medicine is planned for the next hours.</Empty> : (
        <div className="doses-box">
          <div>
            <div className="doses doses-head"><span /><div>{ticks.map(t => <span key={t} style={{ left: x(t) }}>{fmtTime(t)}</span>)}<strong style={{ left: x(now) }}>Now, {fmtTime(now)}</strong></div></div>
            {drips.map(i => {
              const stop = i.stoppedAt ? time(i.stoppedAt) : now, begin = Math.max(from, time(i.recordedAt));
              return (
                <div key={`i${i.id}`} className="doses">
                  <div><strong>{i.drug}</strong><span className="second">{i.stoppedAt ? `Stopped ${fmtWhen(i.stoppedAt)}` : [i.rate, i.rateUnit].filter(Boolean).join(' ') || 'Rate not recorded'}</span></div>
                  <div><span className="now" style={{ left: x(now) }} />
                    <span className="flow" title={`Running since ${fmtShort(i.recordedAt)}`} style={{ left: x(begin), width: `calc(${x(stop)} - ${x(begin)})`, borderRadius: i.stoppedAt ? 6 : '6px 0 0 6px' }} />
                    {!i.stoppedAt && <span className="flow later" title="Continues" style={{ left: x(now), right: 0 }} />}
                  </div>
                </div>
              );
            })}
            {sorted.map(r => {
              const before = r.doses.filter(m => time(m.scheduledTime) < from), shown = r.doses.filter(m => time(m.scheduledTime) >= from);
              const Old = onGive ? 'button' : 'span', old = before.length > 0 && `${before.length} late since ${fmtSince(before[0].scheduledTime)}`;
              const times = shown.map(m => time(m.scheduledTime)), within = hours => times.some((t, i) => i && t - times[i - 1] < hours * HOUR), size = within(2.6) ? ' tight' : within(4.6) ? ' near' : '';
              return (
                <div key={r.key} className="doses">
                  <div>
                    <strong>{r.name}</strong><span className="second">{r.how}</span>
                    {old && (
                      <Old {...(onGive ? { type: 'button', onClick: () => onGive(before[0]), 'aria-label': `${r.name}: ${old}` } : {})} className="dose-old" title={`${plural(before.length, 'dose')} late, ${before.length > 1 ? 'the first was ' : ''}due ${fmtShort(before[0].scheduledTime)}`}><Clock size={13} strokeWidth={2.6} />{old}</Old>
                    )}
                  </div>
                  <div><span className="now" style={{ left: x(now) }} />
                    {shown.map(m => {
                      const late = isLate(m, now), [kind, Icon] = MARK[m.status] ?? (late ? ['late', Clock] : ['', null]), clock = fmtTime(m.scheduledTime);
                      const words = m.status === 'DUE' ? (late ? 'late' : 'planned') : [kind === 'given' ? `given ${m.administeredTime ? fmtTime(m.administeredTime) : ''}`.trim() : GIVEN[m.status]?.toLowerCase(), m.administeredBy && `by ${m.administeredBy}`, m.reasonIfMissed].filter(Boolean).join(', ');
                      const Tag = m.status === 'DUE' && onGive ? 'button' : 'span';
                      return <Tag key={m.id} {...(Tag === 'button' ? { type: 'button', onClick: () => onGive(m), 'aria-label': `Give ${r.name}, ${clock}` } : {})} className={`dose ${kind}${size}`} title={`${clock}, ${words}`} style={{ left: x(time(m.scheduledTime)) }}>{Icon && <Icon size={13} strokeWidth={2.6} />}<span>{clock}</span></Tag>;
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

/** Records what happened to a planned dose: given, held back, refused or missed. */
export function DoseDialog({ dose, patient, allergies, onClose, onSaved }) {
  const { user } = useAuth();
  const { busy, save } = useSave();
  const send = async body => {
    const saved = await save('put', `/ipd/mar/${dose.id}`, { ...body, administeredBy: body.status === 'ADMINISTERED' ? nameOf(user) : null }, `${dose.medicationName}: ${GIVEN[body.status].toLowerCase()}`);
    if (saved) onSaved(saved);
    return saved;
  };
  return (
    <FormDialog title={`${dose.medicationName}${dose.dose ? `, ${dose.dose}` : ''}`} sub={`${personName(patient)}. ${[dose.route && `Route: ${dose.route}`, `due ${fmtWhen(dose.scheduledTime)}`].filter(Boolean).join(', ')}.`} width={480} columns={1} busy={busy}
      submitLabel="Save" submitTone="primary" onClose={onClose} onSubmit={send} initial={{ status: 'ADMINISTERED', administeredTime: isoMinute() }}
      fields={[
        allergyField(allergies, 'give this medicine', () => clash(allergies, dose.medicationName)),
        { name: 'status', label: 'What happened', type: 'select', required: true, options: Object.entries(GIVEN).map(([value, label]) => ({ value, label })) },
        { name: 'administeredTime', label: 'Given at', type: 'datetime', required: true, max: () => isoMinute(new Date(Date.now() + 4 * 60000)), show: v => v.status === 'ADMINISTERED' },
        { name: 'reasonIfMissed', label: 'Reason', required: true, show: v => v.status !== 'ADMINISTERED', placeholder: 'Low blood pressure, nil by mouth, vomiting…' },
        { name: 'remarks', label: 'Remarks' },
      ]} />
  );
}
