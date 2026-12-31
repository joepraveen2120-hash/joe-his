// Which doctor sees outpatients when. Everybody who books reads it here; whoever may change the master data also changes it here.
import { useState } from 'react';
import { CalendarCheck2, CalendarX2, Copy, Plus, Stethoscope, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Button, DataTable, Modal, Note, StatStrip, Two } from '../../components/module/ui';
import { intoView, useLoad, useNotify, useSave } from '../../components/module/hooks';
import { doctorName, fmtDate, isoDate, matches, personName, plural } from '../../components/module/format';
import { WEEK, clock, minutesOf, weekday } from './visitData';

/** doctors: from useLoad('/doctors/active'). The tile and the open doctor stand in the address: &view=none, &doctor=12. */
export default function ClinicHours({ place, doctors, round, search, department }) {
  const { hasPermission } = useAuth(), edit = hasPermission('MASTERS_EDIT'), clinics = useLoad('/doctor-schedules', null, round);
  const today = weekday(isoDate()), all = (doctors.data && clinics.data ? doctors.data : []).map(d => ({ ...d, clinics: clinics.data.filter(c => c.doctorId === d.id) })).sort((a, b) => personName(a).localeCompare(personName(b)));
  const on = (d, day) => d.clinics.filter(c => c.dayOfWeek === day.key), ready = !!doctors.data && !!clinics.data;
  const views = {
    today: { label: 'In clinic today', icon: CalendarCheck2, fits: d => on(d, today).length > 0 },
    none: { label: 'Without clinic hours', icon: CalendarX2, tone: 'orange', fits: d => !d.clinics.length },
  };
  const view = views[place.param('view')] ? place.param('view') : '', show = key => () => place.go({ view: view === key ? null : key }, true);
  const rows = all.filter(d => (!view || views[view].fits(d)) && (!department || d.department?.name === department) && matches(search, doctorName(d), d.specialization, d.department?.name));
  const open = edit && all.find(d => String(d.id) === place.param('doctor')), close = () => place.go({ doctor: null }, true);
  return (
    <>
      <div className="page-body gaps">
        <StatStrip ready={ready} items={[
          { label: 'All doctors', value: all.length, icon: Stethoscope, onClick: show(null), active: !view }, ...Object.entries(views).map(([key, { fits, ...tile }]) => ({ ...tile, value: all.filter(fits).length, onClick: show(key), active: view === key })),
        ]} />
        <DataTable rows={ready ? rows : null} loading={doctors.loading || clinics.loading} error={doctors.error || clinics.error} onRetry={() => { doctors.reload(); clinics.reload(); }} empty="No doctor fits this search and these filters."
          onOpen={edit ? d => place.go({ doctor: d.id }) : undefined} openLabel={d => (d.clinics.length ? 'Change' : 'Set hours')}
          columns={[
            { label: 'Doctor', minWidth: 180, render: d => <Two top={<strong>{doctorName(d)}</strong>} bottom={d.department?.name || d.specialization} /> },
            ...WEEK.map(day => ({ label: day === today ? `${day.short}, today` : day.short, nowrap: true, render: d => <Times list={on(d, day)} /> })),
            { label: 'One visit', nowrap: true, render: d => <Visit list={d.clinics} /> },
          ]} />
      </div>
      {open && <HoursDialog key={open.id} doctor={open} onClose={close} onSaved={() => { clinics.reload(); close(); }} />}
    </>
  );
}

const Times = ({ list }) => (list.length ? list.map(c => <div key={c.startTime}>{clock(c.startTime)}–{clock(c.endTime)}</div>) : <span style={{ color: C.mut }}>—</span>);

function Visit({ list }) {
  const lengths = [...new Set(list.map(c => c.slotDurationMinutes))].sort((a, b) => a - b), most = Math.max(...list.map(c => c.maxPatients));
  return list.length ? <Two top={`${lengths.join(' or ')} min`} bottom={most > 1 && `up to ${most} at a time`} /> : '—';
}

// ─── The week of one doctor ──────────────────────────────────────────────────

const LENGTHS = [5, 10, 15, 20, 30, 40, 45, 60, 90, 120], PLACES = [1, 2, 3, 4, 5, 6, 8, 10];
const withOwn = (list, own) => [...new Set([...list, own])].sort((a, b) => a - b);
const lineOf = c => ({ from: clock(c.startTime), to: clock(c.endTime), length: c.slotDurationMinutes, places: c.maxPatients });

/** What is wrong with the clinics of one day: a text for each of them, or null. The server asks for the same. */
const faultsOf = list => list.map((c, i) => {
  if (!c.from || !c.to) return 'Enter when it starts and when it ends';
  if (c.to <= c.from) return 'It must end after it starts';
  if (minutesOf(c.to) - minutesOf(c.from) < c.length) return 'It is shorter than one visit';
  return list.some((o, k) => k < i && o.from && o.to && c.from < o.to && o.from < c.to) ? 'It overlaps the one above' : null;
});

function HoursDialog({ doctor, onClose, onSaved }) {
  const notify = useNotify(), { busy, save } = useSave(), [week, setWeek] = useState(() => WEEK.map(day => doctor.clinics.filter(c => c.dayOfWeek === day.key).map(lineOf)));
  const [tried, setTried] = useState(false), [asked, setAsked] = useState(null);
  const change = (day, list) => { setAsked(null); setWeek(old => old.map((l, i) => (i === day ? list : l))); };
  const last = week.flat().at(-1);

  const send = async sure => {
    if (week.some(list => faultsOf(list).some(Boolean))) { setTried(true); notify('Look at the hours marked in red.', 'error'); return; }
    const hours = week.flatMap((list, i) => list.map(c => ({ dayOfWeek: WEEK[i].key, startTime: c.from, endTime: c.to, slotDurationMinutes: c.length, maxPatients: c.places })));
    const done = await save('put', `/doctor-schedules/doctor/${doctor.id}`, { hours, sure }, `The clinic hours of ${doctorName(doctor)} are saved`, data => { if (data?.question) setAsked(data); return !!data?.question; });
    if (done) onSaved();
  };

  return (
    <Modal title="Clinic hours" sub={[doctorName(doctor), doctor.department?.name].filter(Boolean).join(', ')} width={860} onClose={onClose} footer={asked
      ? <><Button onClick={() => setAsked(null)}>Go back</Button><Button tone="primary" busy={busy} onClick={() => send(true)}>Save all the same</Button></>
      : <><Button onClick={onClose}>Cancel</Button><Button tone="primary" busy={busy} onClick={() => send(false)}>Save hours</Button></>}>
      <div className="clinics">
        <div className="clinic clinic-head" aria-hidden="true"><span /><span>From</span><span>To</span><span>One visit</span><span>At the same time</span><span>Room for</span></div>
        {WEEK.map((day, i) => {
          const like = Math.max(-1, ...week.slice(0, i).map((list, k) => (list.length ? k : -1))), found = faultsOf(week[i]);
          return (
            <div key={day.key} role="group" aria-label={day.name} className="clinic-day">
              {week[i].map((c, n) => <Clinic key={n} day={day.name} first={!n} c={c} fault={(tried || (c.from && c.to)) && found[n]} onChange={more => change(i, week[i].map((o, k) => (k === n ? { ...o, ...more } : o)))}
                onRemove={() => change(i, week[i].filter((_, k) => k !== n))} onAdd={n === week[i].length - 1 ? () => change(i, [...week[i], { ...c, from: '', to: '' }]) : null} />)}
              {!week[i].length && (
                <div className="clinic none">
                  <strong>{day.name}</strong>
                  <span>
                    <Button small icon={Plus} aria-label={`Add hours on ${day.name}`} onClick={() => change(i, [{ length: last?.length ?? 15, places: last?.places ?? 1, from: '09:00', to: '13:00' }])}>Add hours</Button>
                    {like >= 0 && <Button small icon={Copy} onClick={() => change(i, week[like])}>Same as {WEEK[like].name}</Button>}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {asked && (
        <div role="alert" ref={intoView} style={{ marginTop: 18, scrollMarginBottom: 20 }}>
          <Note tone="orange">
            <strong style={{ display: 'block' }}>{asked.message}</strong>
            {asked.visits.length === 1 ? 'It stays booked. Call the patient or book another time.' : 'They stay booked. Call the patients or book other times.'}
            <ul className="clinic-visits">
              {asked.visits.map(v => <li key={v.id}><strong>{weekday(v.date).short} {fmtDate(v.date)}, {clock(v.time)}</strong><span>{v.patient || v.number}</span>{v.phone && <a className="link" href={`tel:${v.phone}`}>{v.phone}</a>}</li>)}
            </ul>
          </Note>
        </div>
      )}
    </Modal>
  );
}

function Clinic({ day, first, c, fault, onChange, onRemove, onAdd }) {
  const room = c.from && c.to && c.to > c.from ? Math.floor((minutesOf(c.to) - minutesOf(c.from)) / c.length) * c.places : 0;
  const time = (key, label) => <input type="time" className={fault ? 'field wrong' : 'field'} aria-label={`${day}, ${label}`} aria-invalid={!!fault || undefined} value={c[key]} onChange={e => onChange({ [key]: e.target.value })} />;
  const pick = (key, label, list, text) => <select className="field" aria-label={`${day}, ${label}`} value={c[key]} onChange={e => onChange({ [key]: Number(e.target.value) })}>{withOwn(list, c[key]).map(n => <option key={n} value={n}>{text(n)}</option>)}</select>;
  return (
    <div className="clinic">
      <strong>{first && day}</strong>
      {time('from', 'from')}{time('to', 'to')}{pick('length', 'one visit', LENGTHS, n => `${n} min`)}{pick('places', 'patients at the same time', PLACES, n => plural(n, 'patient'))}
      <span className="room">{room > 0 && plural(room, 'visit')}</span>
      <span className="ends">
        <button type="button" className="close" aria-label={`Remove these hours on ${day}`} title="Remove" onClick={onRemove}><X size={18} /></button>
        {onAdd && <button type="button" className="close" aria-label={`Add more hours on ${day}`} title="Add more hours on this day" onClick={onAdd}><Plus size={18} /></button>}
      </span>
      {fault && <span className="part-fault">{fault}</span>}
    </div>
  );
}
