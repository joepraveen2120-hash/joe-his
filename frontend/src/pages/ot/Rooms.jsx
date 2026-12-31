// The rooms of the theatre: a week as a table, a day as a line of time for every room, and the same day beside the form of a plan.
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, Card, Choice, Problem, Spinner } from '../../components/module/ui';
import { useLoad, useNow } from '../../components/module/hooks';
import { fmtDate, fmtDay, fmtTime, isoDate, matches, plural, toDate, unique } from '../../components/module/format';
import { STAGE, aboutUse, dayAfter, freeAt, inTheWay, monday, ms, stageOf, usedTime, wantedTime } from './roomTimes';

const HOUR = 3600000;
const longDay = day => toDate(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
/** Rooms of old plans that are not on the list any more stand below the others. */
const roomsOf = plan => [...plan.rooms, ...unique(plan.uses.map(u => u.room)).filter(id => !plan.rooms.some(r => r.id === id)).map(id => ({ id }))];

/** Week or day, and the way to the one before and after. day: the open day, or null for the week that begins with from. */
export function RoomSteps({ from, day, onFrom, onDay }) {
  const today = isoDate(), here = day ? day === today : from === monday(today), move = n => (day ? onDay(dayAfter(day, n)) : onFrom(dayAfter(from, 7 * n)));
  return (
    <>
      {!here && <Button small onClick={() => (day ? onDay(today) : onFrom(monday(today)))}>{day ? 'Today' : 'This week'}</Button>}
      <Button small square icon={ChevronLeft} aria-label={day ? 'Day before' : 'Week before'} title={day ? 'Day before' : 'Week before'} onClick={() => move(-1)} />
      <span className="room-when">{day ? longDay(day) : `${fmtDay(from)} to ${fmtDate(dayAfter(from, 6))}`}</span>
      <Button small square icon={ChevronRight} aria-label={day ? 'Next day' : 'Next week'} title={day ? 'Next day' : 'Next week'} onClick={() => move(1)} />
      <Choice label="Period" options={[['week', 'Week'], ['day', 'Day']]} value={day ? 'day' : 'week'} onChange={to => { if (to === 'day') onDay(day ?? (from === monday(today) ? today : from)); else { onFrom(monday(day ?? from)); onDay(null); } }} />
    </>
  );
}

/** onOpen(admission) opens an operation, onDay(day) the line of one day. */
export default function Rooms({ from, day, search, round, onOpen, onDay }) {
  const plan = useLoad('/ot/rooms/plan', day ? { from: day } : { from, to: dayAfter(from, 6) }, round), now = useNow();
  if (plan.error) return <Problem text={plan.error} onRetry={plan.reload} />;
  if (!plan.data) return <Spinner />;
  const faint = u => !matches(search, u.patient, u.mrn, u.operation, u.surgeon, u.anesthetist, u.room);
  if (!day) return <Week {...{ from, now, faint, onOpen, onDay }} plan={plan.data} />;
  const taken = new Set(plan.data.uses.map(u => u.room)).size;
  return (
    <Card title={taken ? `${plural(plan.data.uses.length, 'operation')} in ${plural(taken, 'room')}` : 'No operation is planned on this day'} action={<Key cleaning={plan.data.cleaning} late={plan.data.uses.some(u => stageOf(u, now) === STAGE.LATE)} />}>
      <Lines {...{ day, now, faint, onOpen }} plan={plan.data} name={r => <div className="room-name"><strong>{r.id}</strong><span className="second">{r.name}</span></div>} />
    </Card>
  );
}

function Week({ from, plan, now, faint, onOpen, onDay }) {
  const days = Array.from({ length: 7 }, (_, i) => dayAfter(from, i)), today = isoDate();
  return (
    <div className="card rooms" role="region" aria-label="Rooms" tabIndex={0}>
      <table>
        <thead><tr><th scope="col">Room</th>{days.map(d => <th key={d} scope="col" className={d === today ? 'today' : undefined}><button type="button" title={`${longDay(d)}: show the hours`} onClick={() => onDay(d)}>{toDate(d).toLocaleDateString('en-GB', { weekday: 'short' })} {fmtDay(d)}</button></th>)}</tr></thead>
        <tbody>
          {roomsOf(plan).map(room => (
            <tr key={room.id}>
              <th scope="row"><strong>{room.id}</strong><span className="second">{room.name}</span></th>
              {days.map(d => (
                <td key={d} className={d === today ? 'today' : undefined}>
                  {plan.uses.filter(u => u.room === room.id && u.start.slice(0, 10) === d).map(u => (
                    <button key={u.id} type="button" className={`use ${stageOf(u, now)[0]}${faint(u) ? ' faint' : ''}`} title={aboutUse(u, now)} onClick={() => onOpen(u.admissionId)}>
                      <strong>{u.state === 'DONE' && <Check size={13} strokeWidth={2.6} aria-label="Done" />}{usedTime(u)}</strong><span>{u.patient}</span><span>{u.operation ?? u.surgeon}</span>
                    </button>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Key = ({ cleaning, late }) => (
  <div className="room-key">
    {Object.entries(STAGE).filter(([key]) => key !== 'LATE' || late).map(([key, [look, word]]) => <span key={key} className="key"><span className={`use ${look}`} />{word[0].toUpperCase() + word.slice(1)}</span>)}
    <span className="key"><span className="clean" />Cleaning, {cleaning} min</span>
  </div>
);

/** From and to; where there is little room, only the start. */
const Clock = ({ from, to }) => <>{fmtTime(new Date(from))}<span className="to">–{fmtTime(new Date(to))}</span></>;

/** Operations that overlap, because the first takes longer or from an old plan, stand below each other. */
function lanes(uses) {
  const ends = [];
  return uses.map(u => { const free = ends.findIndex(end => end <= ms(u.start)), lane = free < 0 ? ends.length : free; ends[lane] = ms(u.end); return [u, lane]; });
}

/** One day, every room a line. name(room) stands in front of it. wanted: { start, end }, the time that is being planned; mine: the room that is chosen for it. */
function Lines({ plan, day, now, wanted, mine, faint, onOpen, name, low }) {
  const begin = ms(`${day}T00:00`), hour = t => (t - begin) / HOUR, uses = plan.uses.filter(u => hour(ms(u.start)) < 24 && hour(ms(u.end)) > 0);
  const times = [...uses.flatMap(u => [ms(u.start), ms(u.end)]), ...(wanted ? [wanted.start, wanted.end] : [])].map(hour);
  const first = Math.max(0, Math.floor(Math.min(7, ...times))), last = Math.min(24, Math.ceil(Math.max(20, ...times)));
  const x = t => Math.max(0, Math.min(100, ((hour(t) - first) / (last - first)) * 100)), place = (from, to) => ({ left: `${x(from)}%`, width: `${x(to) - x(from)}%` });
  const hours = Array.from({ length: last - first + 1 }, (_, i) => begin + (first + i) * HOUR), every = last - first > 16 ? 3 : 2, isNow = hour(now) >= first && hour(now) <= last;
  return (
    <div className="room-day">
      <div className={low ? 'room-lines low' : 'room-lines'}>
        <div className="room-line room-axis" aria-hidden="true"><span /><div>
          {hours.filter((t, i) => i % every === 0 && !(isNow && Math.abs(t - now) < 1.3 * HOUR)).map(t => <span key={t} style={{ left: `${x(t)}%` }}>{hour(t) === 24 ? '24:00' : fmtTime(new Date(t))}</span>)}
          {isNow && <strong style={{ left: `${x(now)}%` }}>Now, {fmtTime(new Date(now))}</strong>}
        </div></div>
        {roomsOf(plan).map(room => {
          const list = lanes(uses.filter(u => u.room === room.id)), Tag = onOpen ? 'button' : 'span';
          return (
            <div key={room.id} className="room-line" style={{ '--lanes': Math.max(1, ...list.map(([, lane]) => lane + 1)) }}>
              {name(room)}
              <div>
                {hours.map(t => <i key={t} style={{ left: `${x(t)}%` }} />)}
                {wanted && <span className={mine === room.id ? 'want mine' : 'want'} style={place(wanted.start, wanted.end)}>{mine === room.id && <strong><Clock from={wanted.start} to={wanted.end} /></strong>}</span>}
                {list.map(([u, lane]) => <span key={`c${u.id}`} className="clean" title={`Cleaning until ${freeAt(u, day)}`} style={{ ...place(ms(u.end), ms(u.free)), '--lane': lane }} />)}
                {list.map(([u, lane]) => (
                  <Tag key={u.id} {...(onOpen ? { type: 'button', onClick: () => onOpen(u.admissionId), 'aria-label': aboutUse(u, now) } : {})} className={`use ${stageOf(u, now)[0]}${faint?.(u) ? ' faint' : ''}`} title={aboutUse(u, now)} style={{ ...place(ms(u.start), ms(u.end)), '--lane': lane }}>
                    <strong>{u.patient}</strong>{!low && <span>{u.state === 'RUNNING' ? usedTime(u) : <Clock from={ms(u.start)} to={ms(u.end)} />}</span>}
                  </Tag>
                ))}
                {isNow && <span className="now" style={{ left: `${x(now)}%` }} />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** In the form of a plan: the rooms on that day and the wanted time in them. A press on a free room chooses it. rooms: from useLoad; own operations of the stay are left out by the caller. */
export function RoomChoice({ rooms, values, onRoom }) {
  const day = values.scheduledDate, plan = rooms.data, now = useNow();
  if (!day) return null;
  if (rooms.error) return <Problem text={rooms.error} onRetry={rooms.reload} />;
  if (!plan) return <Spinner text="Looking at the rooms…" />;
  const wanted = wantedTime(values);
  return (
    <section aria-label="The rooms on this day" className="room-choice">
      <div className="card-head"><h4>Rooms on {longDay(day)}</h4><Key cleaning={plan.cleaning} /></div>
      <Lines {...{ plan, day, now, wanted }} mine={values.otRoom} low name={r => {
        const other = inTheWay(plan, r.id, wanted), on = values.otRoom === r.id, many = plan.uses.filter(u => u.room === r.id).length;
        return (
          <button type="button" className="room-name" disabled={!wanted || !!other} aria-pressed={on} title={r.name} onClick={() => onRoom(r.id)}>
            <strong>{r.id}</strong><span className="second">{r.name}</span><span>{!wanted ? (many ? plural(many, 'operation') : 'Free all day') : other ? `Taken to ${freeAt(other, day)}` : <><Check size={14} strokeWidth={2.4} />Free</>}</span>
          </button>
        );
      }} />
    </section>
  );
}
