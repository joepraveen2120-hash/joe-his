// The rooms of the theatre as /ot/rooms/plan tells them: { cleaning, rooms: [{ id, name }], uses: [{ id, admissionId, room, start, end, free, state, patient, operation, surgeon… }] }.
// A use is one operation in its room; the next one can start at free, when the room is clean again.
import { fmtShort, fmtSince, fmtTime, isoDate, toDate } from '../../components/module/format';
import { hospital } from '../../components/module/hospital';

const MINUTE = 60000;
export const ms = v => toDate(v).getTime();
export const dayAfter = (day, n) => { const d = toDate(day); d.setDate(d.getDate() + n); return isoDate(d); };
/** Monday of the week in which a day lies */
export const monday = day => dayAfter(day, -((toDate(day).getDay() + 6) % 7));

/** Class and word for what happens with an operation. Planned times are those of the plan, all others are real. LATE: planned, but nobody has started it. */
export const STAGE = { PLANNED: ['planned', 'planned'], LATE: ['late', 'not started'], RUNNING: ['running', 'in progress'], DONE: ['done', 'done'] };
export const usedTime = u => (u.state === 'RUNNING' ? `Since ${fmtSince(u.start)}` : `${fmtTime(u.start)}–${fmtTime(u.end)}`);
/** True some time after the planned start, usually an hour: an operation that has not started by then waits for a decision. */
export const isPast = (start, now) => now - ms(start) > hospital().lateOperationMinutes * MINUTE;
export const planStart = plan => `${plan.scheduledDate}T${plan.scheduledTime || '23:00'}`;
export const stageOf = (u, now) => STAGE[u.state === 'PLANNED' && isPast(u.start, now) ? 'LATE' : u.state];
/** Everything about it in one line, for the pointer and for a screen reader */
export const aboutUse = (u, now) => [u.patient, u.operation, u.room, usedTime(u), stageOf(u, now)[1], u.surgeon].filter(Boolean).join(', ');

/** The time that a plan asks for, from the values of its form; null while something is missing. */
export function wantedTime(v) {
  const start = v.scheduledDate && v.scheduledTime ? ms(`${v.scheduledDate}T${v.scheduledTime}`) : NaN, length = Number(v.estimatedDurationMinutes);
  return start && length > 0 ? { start, end: start + length * MINUTE } : null;
}
/** The operation that has this room for a part of the wanted time. The server decides in the same way: TheatreRooms.java. */
export const inTheWay = (plan, room, wanted) => wanted && plan?.uses.find(u => u.room === room && ms(u.start) < wanted.end + plan.cleaning * MINUTE && wanted.start < ms(u.free));
/** "10:50", with the day when it is not the day of the plan */
export const freeAt = (use, day) => (use.free.slice(0, 10) === day ? fmtTime(use.free) : fmtShort(use.free));
