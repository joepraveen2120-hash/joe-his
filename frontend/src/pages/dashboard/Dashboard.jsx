import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, BedDouble, CalendarDays, CalendarPlus, Check, Download, FlaskConical, Hourglass, IndianRupee, Pill, ScanLine, UserRoundPlus, UsersRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DayLines } from '../../components/module/charts';
import { saveTable } from '../../components/module/csv';
import { departmentIcon } from '../../components/module/departments';
import { fmtDay, fmtTime, initials, isoMinute, moneyShort, plural, toDate } from '../../components/module/format';
import { useLoad, useNow } from '../../components/module/hooks';
import { SERIES } from '../../components/module/scale';
import { Button, Choice, Empty, ModulePage, PageHead, Problem, Spinner, Todo } from '../../components/module/ui';
import { attentionLines, listed, wardName } from './attention';

/** The hospital at this moment. The server sends each user only what they may see, and a part without data is not shown. */
export default function Dashboard() {
  const { user, hasPermission: may } = useAuth();
  const now = useNow(), sees = may('DASHBOARD_VIEW');
  const { data, loading, error, reload } = useLoad(sees ? '/dashboard/stats' : null, undefined, Math.floor(now / 120000));
  const doctor = user?.role === 'DOCTOR';
  // The record of an inpatient this user may open
  const way = b => (b.stayId && may('ICU_VIEW') ? `/icu?id=${b.stayId}` : b.admissionId && may('IPD_VIEW') ? `/ipd?id=${b.admissionId}` : null);
  const today = `${new Date(now).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${fmtTime(now)}`;

  return (
    <ModulePage>
      <PageHead title="Dashboard" sub={today}>
        {may('APPOINTMENTS_CREATE') && <Link className={`btn ${may('PATIENTS_CREATE') ? '' : 'main'}`} to="/appointments?new=1"><CalendarPlus size={18} />Book appointment</Link>}
        {may('PATIENTS_CREATE') && <Link className="btn main" to="/patients?new=1"><UserRoundPlus size={18} />Register patient</Link>}
      </PageHead>
      <div className="page-body">
        {!sees && <Empty>Welcome. Choose a page in the menu on the left.</Empty>}
        {error && <Problem text={error} onRetry={reload} />}
        {!data && loading && <Spinner />}
        {data && (
          <div className="two">
            <Figures data={data} doctor={doctor} now={now} />
            {data.attention && <Attention list={attentionLines(data.attention, may)} />}
            <Course days={data.days} now={now} wide={!data.attention} />
            <Wards wards={data.wards ?? []} way={way} wide={!data.clinics} />
            {data.clinics && (
              <div className="pile">
                <Clinics list={data.clinics} now={now} doctor={doctor} may={may} />
                {data.myInpatients && <MyInpatients list={data.myInpatients} way={way} />}
              </div>
            )}
            <Departments list={data.departments ?? []} may={may} />
          </div>
        )}
      </div>
    </ModulePage>
  );
}

// ─── Key figures ─────────────────────────────────────────────────────────────

/** Parts of a whole as a thin bar: [how many, colour] pairs. */
const Split = ({ parts }) => <div className="split" aria-hidden="true">{parts.filter(([n]) => n > 0).map(([n, color], i) => <span key={i} style={{ '--n': n, background: color }} />)}</div>;

function Figure({ icon: Icon, name, value, of, chip, foot, children }) {
  return (
    <div className="cell figure">
      <div className="cell-name key"><Icon size={17} />{name}</div>
      <div className="figure-value"><strong>{value}</strong>{of && <span>{of}</span>}{chip}</div>
      {children ?? <div className="split" />}
      <div className="cell-name">{foot}</div>
    </div>
  );
}

/** "2 in progress, 2 waiting", and with nobody there "12 done, 4 to come" */
function state(v) {
  const parts = [[v.running, 'in progress'], [v.waiting, 'waiting'], [v.toCome, 'to come'], [v.done, 'done']].filter(([n]) => n > 0);
  return parts.length ? parts.slice(0, 2).map(([n, text]) => `${n} ${text}`).join(', ') : 'No appointments';
}
const Versus = ({ now, before }) => <div className="versus" aria-hidden="true">{[now, before].map((x, i) => <span key={i} style={{ width: `${(x / Math.max(now, before, 1)) * 100}%` }} />)}</div>;

function Figures({ data, doctor, now }) {
  const { visits: v, bedRequests: asked, counts } = data;
  const beds = (data.wards ?? []).flatMap(w => w.beds ?? Array.from({ length: w.total }, (_, i) => ({ state: i < w.occupied ? 'USED' : 'FREE' })));
  const free = beds.filter(b => b.state === 'FREE').length, closed = beds.filter(b => b.state === 'CLOSED').length, used = beds.length - free - closed;
  const month = new Date(now).toLocaleDateString('en-GB', { month: 'long' }), day = new Date(now).getDate();
  const last = new Date(now); last.setDate(0);
  const earned = Number(data.revenue ?? 0), before = Number(data.revenueByThisDay ?? data.revenueLastMonth ?? 0), change = before > 0 ? Math.round((earned / before - 1) * 100) : null;

  const work = data.revenue !== undefined
    ? (
      <Figure icon={IndianRupee} name={`Income in ${month}`} value={moneyShort(earned)} chip={!!change && <span className={`chip ${change > 0 ? 'grn' : ''}`}>{change > 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}{Math.abs(change)}%</span>}
        foot={before ? `${moneyShort(before)} by ${Math.min(day, last.getDate())} ${last.toLocaleDateString('en-GB', { month: 'long' })}` : `Nothing in ${last.toLocaleDateString('en-GB', { month: 'long' })}`}>
        <Versus now={earned} before={before} />
      </Figure>
    ) : counts?.lab !== undefined
      ? <Figure icon={FlaskConical} name="Open laboratory orders" value={counts.lab} foot={data.labCritical ? `${plural(data.labCritical, 'critical result')} to confirm` : 'No critical result open'}><Split parts={[[data.labCritical, 'var(--bad)'], [counts.lab - data.labCritical, 'var(--c1)']]} /></Figure>
      : counts?.radiology !== undefined ? <Figure icon={ScanLine} name="Open imaging orders" value={counts.radiology} foot="Not handed over yet" />
        : counts?.pharmacy !== undefined ? <Figure icon={Pill} name="Prescriptions to dispense" value={counts.pharmacy} foot="From the wards and the clinics" />
          : <Figure icon={Hourglass} name="Average wait today" value={data.averageWait === null ? '—' : `${data.averageWait} min`} foot="From arrival to the doctor" />;

  return (
    <section className="card cells full" style={{ '--n': 4 }} aria-label="Key figures">
      <Figure icon={BedDouble} name="Beds in use" value={used} of={`of ${beds.length}`} foot={`${free} free${closed ? `, ${closed} not ready` : ''}`}><Split parts={[[used, 'var(--c1)'], [free, 'var(--line)'], [closed, 'var(--warn)']]} /></Figure>
      {v && (
        <Figure icon={CalendarDays} name={doctor ? 'My patients today' : 'Clinic visits today'} value={v.all} foot={state(v)}>
          <Split parts={[[v.done, 'var(--c1)'], [v.running, 'var(--good)'], [v.waiting, 'var(--warn)'], [v.all - v.done - v.running - v.waiting, 'var(--line)']]} />
        </Figure>
      )}
      {asked
        ? (
          <Figure icon={Hourglass} name="Waiting for a bed" value={asked.length} foot={asked.length ? listed([...new Set(asked.map(a => a.department ?? 'No department'))]) : 'Nobody at the moment'}>
            <div className="split" aria-hidden="true">{asked.slice(0, 5).map(a => { const [first, ...rest] = a.patient.split(' '); return <span key={a.id} className="mini-face">{initials({ firstName: first, lastName: rest.at(-1) })}</span>; })}{asked.length > 5 && <span className="mini-face">+{asked.length - 5}</span>}</div>
          </Figure>
        )
        : <Figure icon={UsersRound} name="New patients today" value={data.patientsToday} foot={`${data.patientsYesterday} yesterday, ${data.totalPatients} in all`}><Versus now={data.patientsToday} before={data.patientsYesterday} /></Figure>}
      {work}
    </section>
  );
}

// ─── Needs attention ─────────────────────────────────────────────────────────

const FIRST = 5;

function Attention({ list }) {
  const [all, setAll] = useState(false);
  return (
    <section className="card" style={{ '--act': '126px', padding: '20px 10px 10px' }}>
      <div className="card-head" style={{ padding: '0 12px 8px' }}>
        <h2>Needs attention</h2>
        {list.length > FIRST && <button type="button" className="link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
      </div>
      {!list.length && <Empty><span className="key" style={{ color: 'var(--grn)', fontWeight: 600 }}><Check size={18} />Nothing is open or late.</span></Empty>}
      {(all ? list : list.slice(0, FIRST)).map(({ key, tone, word, icon, what, where, hint, act, to }) => (
        <Todo key={key} tone={tone} icon={icon} what={what} why={<span title={hint}>{word && <b className={`word ${tone}`}>{word}</b>} {where}</span>}>
          {to && <Link className={tone === 'red' ? 'btn main' : 'btn'} to={to} aria-label={`${act}: ${what}`}>{act}</Link>}
        </Todo>
      ))}
    </section>
  );
}

// ─── Visits and admissions ───────────────────────────────────────────────────

function Course({ days, now, wide }) {
  const [period, setPeriod] = useState(days ? 'days' : 'months');
  const months = useLoad(period === 'months' ? '/dashboard/monthly-trend' : null);
  const today = `Today, until ${fmtTime(now)}`;
  const view = period === 'days'
    ? {
      names: ['Clinic visits', 'Admissions'], every: 3,
      days: days.map((d, i) => { const end = i === days.length - 1; return { key: d.date, label: end ? 'Today' : toDate(d.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), title: end ? today : toDate(d.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' }), values: [d.visits, d.admissions] }; }),
    }
    : { names: ['Clinic visits', 'Admissions', 'Emergencies'], every: 1, days: (months.data ?? []).map((m, i, l) => ({ key: m.month, label: m.month, title: i === l.length - 1 ? `${m.month}, until ${fmtDay(isoMinute(new Date(now)))}` : m.month, values: [m.opd, m.ipd, m.emer] })) };

  return (
    <section className={`card card-pad course ${wide ? 'full' : ''}`}>
      <div className="card-head"><h2>Visits and admissions</h2>{days && <Choice label="Period" options={[['days', '14 days'], ['months', '6 months']]} value={period} onChange={setPeriod} />}</div>
      {months.error && period === 'months' && <Problem text={months.error} onRetry={months.reload} />}
      {!view.days.length ? !months.error && <Spinner /> : (
        <>
          <div className="sums">
            {view.names.map((name, i) => <div key={name}><span className="cell-name key"><span className="round" style={{ background: SERIES[i] }} />{name}</span><strong>{view.days.reduce((n, d) => n + d.values[i], 0)}</strong></div>)}
            <Button square small icon={Download} aria-label="Save as a CSV file" title="Save as a CSV file" onClick={() => saveTable('patient-volume', [period === 'days' ? 'Date' : 'Month', ...view.names], view.days.map(d => [d.key, ...d.values]))} />
          </div>
          <DayLines label="Clinic visits and admissions" names={view.names} days={view.days} every={view.every} running />
        </>
      )}
    </section>
  );
}

// ─── Beds ────────────────────────────────────────────────────────────────────

const STATES = [['USED', 'In use'], ['CRITICAL', 'Critical'], ['FREE', 'Free'], ['CLOSED', 'Not ready']];

function Wards({ wards, way, wide }) {
  const detailed = wards.some(w => w.beds);
  return (
    <section className={`card card-pad ${wide ? 'full' : ''}`}>
      <div className="card-head">
        <h2>Beds by ward</h2>
        {detailed && <div className="berth-key">{STATES.filter(([s]) => s !== 'CRITICAL' || wards.some(w => w.beds?.some(b => b.state === s))).map(([state, name]) => <span key={state} className="key"><span className={`berth ${state.toLowerCase()}`} />{name}</span>)}</div>}
      </div>
      {!wards.length && <Empty>No beds yet. Add them under Wards &amp; Beds.</Empty>}
      <div className={wide ? 'wards wide' : 'wards'}>
        {wards.map(w => {
          const free = w.beds ? w.beds.filter(b => b.state === 'FREE').length : w.total - w.occupied;
          return (
            <div key={w.ward} className="ward">
              <div><span><strong>{wardName(w.ward)}</strong>{w.floor && <span className="floor">{w.floor.replace(/ Floor$/i, m => m.toLowerCase()).replace(/^Ground floor$/, 'Ground')}</span>}</span><span>{free} free</span></div>
              <div className={w.total > 12 ? 'berths many' : 'berths'}>
                {(w.beds ?? Array.from({ length: w.total }, (_, i) => ({ number: String(i + 1), state: i < w.occupied ? 'USED' : 'FREE' }))).map(b => {
                  const tip = `${b.number}: ${b.patient ?? { USED: 'in use', CRITICAL: 'in use', FREE: 'free', CLOSED: b.status === 'RESERVED' ? 'reserved' : 'not ready, in cleaning or repair' }[b.state]}${b.state === 'CRITICAL' ? ', critical' : ''}`;
                  return way(b) ? <Link key={b.number} to={way(b)} className={`berth ${b.state.toLowerCase()}`} title={tip} aria-label={tip} /> : <span key={b.number} role="img" className={`berth ${b.state.toLowerCase()}`} title={tip} aria-label={tip} />;
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ─── Clinics ─────────────────────────────────────────────────────────────────

const VISIT = { BOOKED: ['Booked', ''], CHECKED_IN: ['Waiting', 'amb'], IN_PROGRESS: ['In progress', 'brand'], COMPLETED: ['Done', 'grn'], NO_SHOW: ['Did not come', ''] };
const ROWS = 7;

/** The part of the list around now: what is still open, with the last finished visits before it when there is room. */
function around(list) {
  const open = list.findIndex(a => !['COMPLETED', 'NO_SHOW'].includes(a.status));
  const from = open < 0 ? list.length - ROWS : Math.min(open, list.length - ROWS);
  return list.slice(Math.max(0, from), Math.max(0, from) + ROWS);
}

function Clinics({ list, now, doctor, may }) {
  const clock = fmtTime(now), shown = around(list);
  const next = shown.findIndex(a => a.time.slice(0, 5) > clock);
  const line = <li key="now" className="clinic-now"><span>{clock}</span></li>;
  return (
    <section className="card card-pad">
      <div className="card-head"><h2>{doctor ? 'My clinic today' : 'Clinics today'}</h2>{doctor && may('OPD_VIEW') ? <Link className="link" to="/opd">Open clinic</Link> : may('APPOINTMENTS_VIEW') && <Link className="link" to="/appointments">All appointments</Link>}</div>
      {!list.length && <Empty>No appointments today.</Empty>}
      <ul className="clinics">
        {shown.flatMap((a, i) => [
          i === next && line,
          <li key={a.id}>
            <strong>{a.time.slice(0, 5)}</strong>
            <span><strong>{a.patient}</strong><span className="second" title={[a.department, a.doctor].filter(Boolean).join(', ')}>{doctor ? a.reason || a.department : [a.department, a.doctor].filter(Boolean).join(', ')}</span></span>
            <span className={`chip ${VISIT[a.status]?.[1] ?? ''}`}>{VISIT[a.status]?.[0] ?? a.status}</span>
          </li>,
        ])}
        {next < 0 && shown.length > 0 && line}
      </ul>
      {list.length > shown.length && <p className="more">{shown.length} of {plural(list.length, 'visit')}</p>}
    </section>
  );
}

function MyInpatients({ list, way }) {
  return (
    <section className="card card-pad">
      <div className="card-head"><h2>My inpatients</h2>{list.length > 0 && <span className="cell-name">{plural(list.length, 'patient')}</span>}</div>
      {!list.length && <Empty>None of your patients is in the hospital.</Empty>}
      <ul className="my-patients">
        {list.slice(0, 8).map(a => {
          const Tag = way(a) ? Link : 'div';
          return <li key={a.admissionId}><Tag {...(way(a) ? { to: way(a) } : {})}><span><strong>{a.patient}</strong><span className="second">{a.reason || `Since ${fmtDay(a.since)}`}</span></span><span className="chip">{a.bed ?? 'No bed'}</span></Tag></li>;
        })}
      </ul>
    </section>
  );
}

// ─── Departments ─────────────────────────────────────────────────────────────

function Departments({ list, may }) {
  const full = list.filter(d => d.admitted > 0).sort((a, b) => b.admitted - a.admitted || a.name.localeCompare(b.name));
  if (!full.length) return null;
  const open = may('IPD_VIEW');
  return (
    <section className="card card-pad full">
      <div className="card-head" style={{ marginBottom: 14 }}><h2>Inpatients by department</h2>{may('MASTERS_VIEW') ? <Link className="link" to="/master/departments">All departments</Link> : open && <Link className="link" to="/ipd">All inpatients</Link>}</div>
      <div className="departments">
        {full.map(({ name, admitted }) => {
          const Icon = departmentIcon(name), Tag = open ? Link : 'div';
          return <Tag key={name} className="department" {...(open ? { to: `/ipd?department=${encodeURIComponent(name)}` } : {})}><span><Icon size={22} strokeWidth={1.7} /><strong>{admitted}</strong></span><span>{name}</span></Tag>;
        })}
      </div>
    </section>
  );
}
