import { useEffect, useId, useRef, useState } from 'react';
import { ChartLine, Table2 } from 'lucide-react';
import { C } from './theme';
import { Card, Button, Empty, MiniTable } from './ui';
import { fmtDay, fmtShort, fmtSince, fmtTime, plural } from './format';
import { SERIES, niceTicks, normalText, resultScale, smooth } from './scale';

const HOUR = 3600000, DAY = 24 * HOUR;
const AXIS = { fontSize: 13, fill: C.mut };

function useSize() {
  const ref = useRef(null);
  const [size, setSize] = useState([0, 0]);
  useEffect(() => {
    const watcher = new ResizeObserver(([{ contentRect: r }]) => setSize([Math.floor(r.width), Math.floor(r.height)]));
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, []);
  return [ref, ...size];
}

function timeTicks(from, to, width, xs) {
  // A few readings on different days: each day stands under its own point
  if (xs.length > 1 && xs.length <= 6 && to - from < 300 * DAY && new Set(xs.map(fmtDay)).size === xs.length && xs.every((x, i) => !i || ((x - xs[i - 1]) / (to - from)) * width >= 64)) return { list: xs, label: fmtDay };
  const room = Math.max(2, Math.floor(width / 92));
  const hours = [0.25, 0.5, 1, 2, 3, 4, 6, 12].find(h => (to - from) / (h * HOUR) <= room);
  const days = [1, 2, 3, 5, 7, 10, 14, 21, 30, 45, 60, 90, 120, 180, 365].find(n => (to - from) / (n * DAY) <= room) || 730;
  const list = [];
  const d = new Date(from);
  d.setHours(0, 0, 0, 0);
  while (+d <= to) {
    if (+d >= from) list.push(+d);
    if (hours) d.setTime(+d + hours * HOUR); else d.setDate(d.getDate() + days);
  }
  if (list.length < 2) list.splice(0, 1, from, to);
  const midnight = t => new Date(t).getHours() === 0 && new Date(t).getMinutes() === 0;
  const month = t => new Date(t).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
  return { list, label: t => (hours && !midnight(t) ? fmtTime(t) : days >= 60 && !hours ? month(t) : fmtDay(t)) };
}

function Tip({ x, y, width, title, rows }) {
  const right = x > width - 200;
  return (
    <div className="tip" style={{ top: y, left: right ? undefined : x + 14, right: right ? width - x + 14 : undefined }}>
      <div style={{ color: C.mut }}>{title}</div>
      {rows.map(r => (
        <div key={r.name} className="tip-row">
          {r.color && <span className="dash" style={{ background: r.color }} />}
          <strong>{r.value}</strong><span style={{ color: C.mut }}>{r.name}</span>
        </div>
      ))}
    </div>
  );
}

// reached: the limit itself already counts as outside.
const outside = (limits, y) => limits.find(l => (l.side === 'low' ? y < l.value : l.reached ? y >= l.value : y > l.value));

/**
 * Lines over time. series: { name, points: [{ x: time in ms, y }] }, limits: { name, value, side: low|high, reached }.
 * The normal range is a green field; where a line leaves it, line and space between turn red, or amber with tone="warn".
 * band: the first line is the upper and the second the lower value of one reading, such as blood pressure; the limits belong to the upper one.
 * ending writes the last value next to the line. Pass the same cursor to several charts and they share one crosshair.
 * height="fill": as high as the box around it (.grown).
 */
export function TimeLines({ label, series, height: asked = 150, format = v => v, limits = [], range, cursor, onCursor, pad = 0.12, least = 0, band, tone = 'bad', ending }) {
  const [box, width, tall] = useSize(), height = asked === 'fill' ? tall : asked;
  const id = useId();
  const [own, setOwn] = useState(null);
  const [inside, setInside] = useState(false);
  const at = onCursor ? cursor : own;
  const move = onCursor || setOwn;

  const lines = series.map((s, i) => ({ ...s, color: s.color || SERIES[band ? 0 : i], points: s.points.filter(p => p.y !== null && p.y !== undefined && !Number.isNaN(p.y)).sort((a, b) => a.x - b.x) })).filter(s => s.points.length);
  const all = lines.flatMap(s => s.points);
  if (!all.length) return <div ref={box}><Empty>No readings yet.</Empty></div>;

  const xs = [...new Set(all.map(p => p.x))].sort((a, b) => a - b);
  let [from, to] = range || [xs[0], xs[xs.length - 1]];
  if (to - from < HOUR) { from -= HOUR; to += HOUR; }
  // A limit far from every reading would squeeze the line flat, so the scale only reaches for near ones and for those that were passed.
  let low = Math.min(...all.map(p => p.y)), high = Math.max(...all.map(p => p.y));
  const spread = Math.max(high - low, Math.abs(high) * 0.06, 1);
  const known = limits.filter(l => l.value !== null && l.value !== undefined);
  const ruled = known.length > 0 && (lines.length === 1 || band), wrong = tone === 'warn' ? C.warn : C.bad;
  const lowest = known.find(l => l.side === 'low')?.value, highest = known.find(l => l.side === 'high')?.value;
  const near = known.filter(l => (l.value > low - spread * 1.5 && l.value < high + spread * 1.5) || (ruled && lines[0].points.some(p => outside([l], p.y))));
  low = Math.min(low, ...near.map(l => l.value)); high = Math.max(high, ...near.map(l => l.value));
  if (low === high) { low -= spread; high += spread; }
  // A quarter of the normal range, or what the caller asks for, is always in view, so that a pulse of 84 and then 80 does not look like a fall
  const room = Math.max(high - low, spread) * pad + Math.max(0, Math.max(least, (highest - lowest || 0) / 4) - (high - low)) / 2;
  low -= room; high += room;
  if (low < 0 && all.every(p => p.y >= 0)) low = 0;

  const m = { top: 10, right: ending ? 48 : 12, bottom: 26, left: 42 };
  const w = Math.max(60, width - m.left - m.right), h = height - m.top - m.bottom, floor = m.top + h;
  const X = v => m.left + ((v - from) / (to - from)) * w;
  const Y = v => floor - ((v - low) / (high - low)) * h;
  const time = timeTicks(from, to, w, xs), ticks = niceTicks(low, high, height > 170 ? 5 : 3, all.every(p => Number.isInteger(p.y)) ? 1 : 0);
  const nearest = v => xs.reduce((best, x) => (Math.abs(x - v) < Math.abs(best - v) ? x : best), xs[0]);
  const snapped = at === null || at === undefined ? null : nearest(at);
  const here = snapped === null ? [] : lines.map(s => ({ s, p: s.points.find(p => p.x === snapped) })).filter(r => r.p);

  const point = e => { const r = e.currentTarget.getBoundingClientRect(); move(nearest(from + ((e.clientX - r.left - m.left) / w) * (to - from))); };
  const step = e => {
    const i = snapped === null ? xs.length : xs.indexOf(snapped);
    const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: xs.length - 1 }[e.key];
    if (next === undefined) { if (e.key === 'Escape') move(null); return; }
    e.preventDefault();
    move(xs[Math.max(0, Math.min(xs.length - 1, next))]);
  };
  const last = lines[0].points[lines[0].points.length - 1];

  // The normal range, cut to the part of the scale that is drawn
  const top = highest === undefined ? m.top : Math.max(m.top, Math.min(floor, Y(highest))), bottom = lowest === undefined ? floor : Math.max(m.top, Math.min(floor, Y(lowest)));
  // A line on the limit itself has the colour of its value, so the colour changes half a line further on
  const upper = highest === undefined ? 0 : top + (known.find(l => l.side === 'high').reached ? 1.5 : -1.5), lower = lowest === undefined ? height : bottom + 1.5;
  const off = (i, y) => (i === 0 || !band) && outside(limits, y);
  // The last values beside the line, moved apart when they would cover each other
  const ends = ending ? lines.map((s, i) => { const p = s.points[s.points.length - 1]; return { value: format(p.y), y: Y(p.y), color: off(i, p.y) ? (tone === 'warn' ? C.amber : C.red) : C.ink }; }) : [];
  if (ends.length === 2 && ends[1].y - ends[0].y < 20) { const mid = (ends[0].y + ends[1].y) / 2; ends[0].y = mid - 10; ends[1].y = mid + 10; }

  return (
    <div ref={box} style={{ position: 'relative' }} tabIndex={0} role="group" aria-label={`${label}: ${lines.map(s => `${lines.length > 1 ? `${s.name} ` : ''}latest ${format(s.points[s.points.length - 1].y)}`).join(', ')}, ${fmtShort(last.x)}. Use the arrow keys to read earlier values.`}
      onKeyDown={step} onFocus={() => setInside(true)} onBlur={() => { setInside(false); move(null); }}>
      {width > 0 && height > 0 && (
        <svg width={width} height={height} aria-hidden="true" style={{ display: 'block', touchAction: 'pan-y' }} onPointerMove={e => { setInside(true); point(e); }} onPointerLeave={() => { setInside(false); move(null); }}>
          <defs>
            <clipPath id={`${id}in`}><rect x="0" y={upper} width={width} height={Math.max(0, lower - upper)} /></clipPath>
            <clipPath id={`${id}out`}><rect x="0" y="0" width={width} height={Math.max(0, upper)} /><rect x="0" y={lower} width={width} height={height} /></clipPath>
            <clipPath id={`${id}over`}><rect x="0" y="0" width={width} height={top} /></clipPath>
            <clipPath id={`${id}under`}><rect x="0" y={bottom} width={width} height={height} /></clipPath>
            <clipPath id={`${id}below`}><rect x="0" y={top} width={width} height={height} /></clipPath>
            {lines.map((s, i) => <linearGradient key={s.name} id={`${id}fade${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: s.color, stopOpacity: 0.2 }} /><stop offset="1" style={{ stopColor: s.color, stopOpacity: 0 }} /></linearGradient>)}
          </defs>
          {ruled && bottom > top && <rect x={m.left} y={top} width={w} height={bottom - top} style={{ fill: 'var(--grnsoft)' }} />}
          {ticks.map(t => (
            <g key={t}><line x1={m.left} x2={m.left + w} y1={Y(t)} y2={Y(t)} style={{ stroke: C.line }} /><text x={m.left - 9} y={Y(t) + 4.5} textAnchor="end" style={AXIS}>{format(t, true)}</text></g>
          ))}
          {floor - Y(ticks[0]) > 8 && <line x1={m.left} x2={m.left + w} y1={floor} y2={floor} style={{ stroke: C.line }} />}
          {time.list.map(t => <text key={t} x={X(t)} y={height - 7} textAnchor={X(t) < m.left + 26 ? 'start' : X(t) > m.left + w - 26 ? 'end' : 'middle'} style={AXIS}>{time.label(t)}</text>)}
          {near.map(l => <line key={l.side} x1={m.left} x2={m.left + w} y1={Y(l.value)} y2={Y(l.value)} style={{ stroke: C.good }} strokeWidth="1.5" strokeDasharray="4 4" />)}
          {band && lines.length === 2 && <path d={`${smooth(lines[0].points.map(p => [X(p.x), Y(p.y)]))}L${smooth(lines[1].points.map(p => [X(p.x), Y(p.y)]).reverse()).slice(1)}Z`} clipPath={`url(#${id}below)`} style={{ fill: lines[0].color, fillOpacity: 0.1 }} />}
          {lines.map((s, i) => {
            const single = ruled && i === 0, final = s.points.length - 1;
            const way = s.points.map(p => [X(p.x), Y(p.y)]), path = smooth(way), end = way[final];
            const closed = y => `${path}L${end[0]} ${y}L${way[0][0]} ${y}Z`;
            const pen = { fill: 'none', strokeWidth: 2.25, strokeLinejoin: 'round', strokeLinecap: 'round' };
            return (
              <g key={s.name}>
                {!single && lines.length === 1 && <path d={closed(floor)} fill={`url(#${id}fade${i})`} />}
                {single && [lowest !== undefined && ['under', bottom], highest !== undefined && ['over', top]].filter(Boolean).map(([side, y]) => <path key={side} d={closed(y)} clipPath={`url(#${id}${side})`} style={{ fill: wrong, fillOpacity: 0.15 }} />)}
                <path d={path} style={{ ...pen, stroke: s.color }} clipPath={single ? `url(#${id}in)` : undefined} />
                {single && <path d={path} style={{ ...pen, stroke: wrong }} clipPath={`url(#${id}out)`} />}
                {ending && <circle cx={end[0]} cy={end[1]} r="11" style={{ fill: off(i, s.points[final].y) ? wrong : s.color, fillOpacity: 0.18 }} />}
                {s.points.map((p, k) => (s.points.length <= 12 || k === final) && <circle key={k} cx={way[k][0]} cy={way[k][1]} r={k === final ? 5.5 : 3.5} strokeWidth="2" style={{ fill: off(i, p.y) ? wrong : s.color, stroke: C.card }} />)}
              </g>
            );
          })}
          {near.filter(l => l.name).map(l => <text key={l.name} x={m.left + 6} y={Y(l.value) + (l.side === 'low' ? 15 : -6)} strokeWidth="3" paintOrder="stroke" style={{ ...AXIS, fill: 'var(--grn)', stroke: C.card, fontWeight: 500 }}>{l.name} {format(l.value)}</text>)}
          {snapped !== null && <line x1={X(snapped)} x2={X(snapped)} y1={m.top} y2={floor} style={{ stroke: C.axis }} />}
          {here.map(({ s, p }) => <circle key={s.name} cx={X(p.x)} cy={Y(p.y)} r="6" strokeWidth="2" style={{ fill: off(lines.indexOf(s), p.y) ? wrong : s.color, stroke: C.card }} />)}
          {ends.map((e, i) => <text key={i} x={m.left + w + 17} y={e.y + 5.5} style={{ fontSize: 16, fontWeight: 600, fill: e.color }}>{e.value}</text>)}
        </svg>
      )}
      {inside && snapped !== null && here.length > 0 && (
        <Tip x={X(snapped)} y={4} width={width} title={fmtShort(snapped)} rows={here.map(({ s, p }) => {
          const alarm = off(lines.indexOf(s), p.y);
          return { name: `${lines.length > 1 ? s.name : label}${alarm ? `, ${alarm.side === 'low' ? 'below' : 'above'} ${format(alarm.value)}` : p.note ? `, ${p.note}` : ''}`, value: format(p.y), color: alarm ? wrong : s.color };
        })} />
      )}
    </div>
  );
}

/**
 * How many each day, or each month: smooth lines on a fading ground that fill the height of their card. days: { label, title, values }, names: one for each value.
 * running: the last day is not over, so the way to it is dotted. every: only each so many days get a label, counted from the last; without it, as many as have room.
 */
export function DayLines({ label, days, names, running, every: each }) {
  const [box, width, height] = useSize();
  const id = useId();
  const [on, setOn] = useState(null);
  const most = Math.max(3, ...days.flatMap(d => d.values)), step = niceTicks(0, most, 4)[1], top = Math.ceil(most / step) * step, last = days.length - 1;
  const left = String(top).length * 8 + 28, right = 24, w = Math.max(60, width - left - right), floor = height - 28, h = Math.max(40, floor - 9), every = each ?? Math.ceil(days.length / Math.max(1, Math.floor(w / 64)));
  const X = i => left + (last ? i / last : 0.5) * w, Y = v => floor - (v / top) * h;
  const point = e => { const r = e.currentTarget.getBoundingClientRect(); setOn(Math.max(0, Math.min(last, Math.round(((e.clientX - r.left - left) / w) * last)))); };
  const key = e => {
    const next = { ArrowLeft: (on ?? last + 1) - 1, ArrowRight: (on ?? last) + 1, Home: 0, End: last }[e.key];
    if (next === undefined) { if (e.key === 'Escape') setOn(null); return; }
    e.preventDefault();
    setOn(Math.max(0, Math.min(last, next)));
  };
  const pen = { fill: 'none', strokeWidth: 2.25, strokeLinejoin: 'round', strokeLinecap: 'round' };
  return (
    <div ref={box} className="day-lines" tabIndex={0} role="group" aria-label={`${label}. ${days.map(d => `${d.title}: ${names.map((n, i) => `${d.values[i]} ${n.toLowerCase()}`).join(', ')}`).join('. ')}`} onKeyDown={key} onBlur={() => setOn(null)}>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true" style={{ touchAction: 'pan-y' }} onPointerMove={point} onPointerLeave={() => setOn(null)}>
          <defs>{names.map((n, i) => <linearGradient key={n} id={`${id}${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: SERIES[i], stopOpacity: 0.24 }} /><stop offset="1" style={{ stopColor: SERIES[i], stopOpacity: 0 }} /></linearGradient>)}</defs>
          <rect width={width} height={height} fill="transparent" />
          {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map(t => <g key={t}><line x1={left - 18} x2={width} y1={Y(t)} y2={Y(t)} style={{ stroke: C.line }} /><text x={left - 27} y={Y(t) + 4.5} textAnchor="end" style={AXIS}>{t}</text></g>)}
          {days.map((d, i) => (last - i) % every === 0 && <text key={i} x={X(i)} y={height - 5} textAnchor="middle" style={i === last ? { ...AXIS, fill: C.ink, fontWeight: 600 } : AXIS}>{d.label}</text>)}
          {names.slice(0, names.length > 2 ? 1 : 2).map((n, i) => <path key={n} d={`${smooth(days.map((d, k) => [X(k), Y(d.values[i])]))}L${X(last)} ${floor}L${X(0)} ${floor}Z`} fill={`url(#${id}${i})`} />)}
          {names.map((n, i) => {
            const way = smooth(days.map((d, k) => [X(k), Y(d.values[i])])), cut = running ? way.lastIndexOf('C') : way.length;
            return (
              <g key={n} style={{ stroke: SERIES[i] }}>
                <path d={way.slice(0, cut)} style={pen} />
                {running && <path d={`M${X(last - 1)} ${Y(days[last - 1].values[i])}${way.slice(cut)}`} strokeDasharray="1 6" style={pen} />}
              </g>
            );
          }).reverse()}
          {on !== null && <line x1={X(on)} x2={X(on)} y1={floor - h} y2={floor} style={{ stroke: C.axis }} />}
          {names.map((n, i) => [last, on].filter((k, at) => k !== null && (at === 0 || k !== last)).map(k => <circle key={`${n}${k}`} cx={X(k)} cy={Y(days[k].values[i])} r="6" strokeWidth="2" style={{ fill: SERIES[i], stroke: C.card }} />)).reverse()}
        </svg>
      )}
      {on !== null && width > 0 && <Tip x={X(on)} y={0} width={width} title={days[on].title} rows={names.map((name, i) => ({ name, value: days[on].values[i], color: SERIES[i] }))} />}
    </div>
  );
}

/** How a value of a control is marked: never by its colour alone. */
const MARKS = { ACCEPTED: ['Accepted', 'var(--c1)', 'M-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0z'], WARNING: ['Warning', C.warn, 'M0-6.5L6.2 4.5H-6.2z'], REJECTED: ['Rejected', C.bad, 'M0-7L7 0L0 7L-7 0z'] };
export const ControlKey = () => (
  <div className="control-key">
    {Object.values(MARKS).map(([text, color, path]) => <span key={text} className="key"><svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true"><path d={path} style={{ fill: color }} /></svg>{text}</span>)}
  </div>
);

const SDS = [3, 2, 1, 0, -1, -2, -3];
/**
 * The values of a control day by day (Levey-Jennings), counted in SD from its target. The green field is within 2 SD, the red lines are at 3 SD.
 * points: { x: time in ms, z, outcome, value, note }, a point with put (the analyser was put right after it) ends its line. scale(z): what stands at that height. range: [from, to].
 */
export function ControlChart({ label, points, scale, range: [from, to], height = 250 }) {
  const [box, width] = useSize();
  const [on, setOn] = useState(null);
  // A value far away, such as a typing error, lies at the edge: it must not press all others flat
  const far = Math.min(5.4, Math.max(3.4, ...points.map(p => Math.abs(p.z) + 0.3)));
  const m = { top: 8, right: 50, bottom: 26, left: 54 }, w = Math.max(60, width - m.left - m.right), h = height - m.top - m.bottom;
  const X = x => m.left + ((x - from) / (to - from)) * w, Y = z => m.top + ((far - Math.max(-far, Math.min(far, z))) / (2 * far)) * h;
  const time = timeTicks(from, to, w, points.map(p => p.x));
  const runs = points.reduce((list, p, i) => { if (!i || points[i - 1].put) list.push([]); list[list.length - 1].push(p); return list; }, []);
  const near = e => { const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left; if (points.length) setOn(points.reduce((best, p, i) => (Math.abs(X(p.x) - x) < Math.abs(X(points[best].x) - x) ? i : best), 0)); };
  const key = e => {
    const last = points.length - 1, next = { ArrowLeft: (on ?? last + 1) - 1, ArrowRight: (on ?? last) + 1, Home: 0, End: last }[e.key];
    if (next === undefined) { if (e.key === 'Escape') setOn(null); return; }
    e.preventDefault();
    setOn(Math.max(0, Math.min(last, next)));
  };
  const here = on === null ? null : points[on], many = kind => points.filter(p => p.outcome === kind).length;
  return (
    <div ref={box} className="control-chart" tabIndex={points.length ? 0 : undefined} role="group" onKeyDown={key} onBlur={() => setOn(null)}
      aria-label={`${label}: ${points.length ? `${plural(points.length, 'value')}, ${many('WARNING')} with a warning, ${many('REJECTED')} rejected. Use the arrow keys to read them.` : 'no values yet'}`}>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true" style={{ display: 'block', touchAction: 'pan-y' }} onPointerMove={near} onPointerLeave={() => setOn(null)}>
          <rect width={width} height={height} fill="transparent" />
          <rect x={m.left} y={Y(2)} width={w} height={Y(-2) - Y(2)} style={{ fill: 'var(--grnsoft)' }} />
          {SDS.map(z => (
            <g key={z}>
              <line x1={m.left} x2={m.left + w} y1={Y(z)} y2={Y(z)} strokeDasharray={Math.abs(z) === 3 ? '5 4' : undefined} strokeWidth={z ? 1 : 1.5} style={{ stroke: Math.abs(z) === 3 ? C.bad : z ? C.line : C.good }} />
              <text x={m.left - 9} y={Y(z) + 4.5} textAnchor="end" style={AXIS}>{z ? `${z > 0 ? '+' : '−'}${Math.abs(z)} SD` : 'Target'}</text>
              <text x={m.left + w + 9} y={Y(z) + 4.5} style={AXIS}>{scale(z)}</text>
            </g>
          ))}
          {time.list.map(t => <text key={t} x={X(t)} y={height - 6} textAnchor={X(t) < m.left + 26 ? 'start' : X(t) > m.left + w - 26 ? 'end' : 'middle'} style={AXIS}>{time.label(t)}</text>)}
          {runs.map((run, i) => <path key={i} d={run.map((p, k) => `${k ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.z).toFixed(1)}`).join('')} fill="none" strokeWidth="1.5" strokeLinejoin="round" style={{ stroke: 'var(--c1)', strokeOpacity: 0.55 }} />)}
          {here && <line x1={X(here.x)} x2={X(here.x)} y1={m.top} y2={m.top + h} style={{ stroke: C.axis }} />}
          {points.map((p, i) => <path key={i} d={MARKS[p.outcome][2]} transform={`translate(${X(p.x).toFixed(1)} ${Y(p.z).toFixed(1)})${i === on ? ' scale(1.35)' : ''}`} strokeWidth="1.5" style={{ fill: MARKS[p.outcome][1], stroke: C.card }} />)}
          {!points.length && <text x={m.left + w / 2} y={Y(0.5)} textAnchor="middle" style={{ ...AXIS, fontSize: 14 }}>No value in this time</text>}
        </svg>
      )}
      {here && width > 0 && <Tip x={X(here.x)} y={0} width={width} title={fmtShort(here.x)} rows={[{ value: here.value, name: here.note, color: MARKS[here.outcome][1] }, ...(here.outcome === 'ACCEPTED' ? [] : [{ value: MARKS[here.outcome][0], name: here.rule }])]} />}
    </div>
  );
}

/** The course of a value in a tile, without axes: a smooth line that ends in a dot. points: { x, y }; end is the colour of the dot. */
export function Spark({ points, end = SERIES[0], ground = C.card }) {
  const id = useId();
  const seen = points.filter(p => p.y !== null && p.y !== undefined).sort((a, b) => a.x - b.x);
  if (seen.length < 2) return <span className="spark" />;
  const from = seen[0].x, low = Math.min(...seen.map(p => p.y)), high = Math.max(...seen.map(p => p.y));
  const way = seen.map(p => [((p.x - from) / (seen[seen.length - 1].x - from || 1)) * 100, high === low ? 50 : 6 + ((high - p.y) / (high - low)) * 88]);
  return (
    <span className="spark" aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%">
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: SERIES[0], stopOpacity: 0.24 }} /><stop offset="1" style={{ stopColor: SERIES[0], stopOpacity: 0 }} /></linearGradient></defs>
        <path d={`${smooth(way)}L100 118L0 118Z`} fill={`url(#${id})`} />
        <path d={smooth(way)} fill="none" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ stroke: SERIES[0] }} />
      </svg>
      <span style={{ top: `calc(${way[way.length - 1][1]}% - 4.5px)`, background: end, borderColor: ground }} />
    </span>
  );
}

/** One result with its place on the normal range: the green field is normal, the ring is the value before. tone: red or orange. flag: a word for it, like High. first: what to say when there is none before. */
export function ResultRow({ name, when, value, written = value, unit, low, high, before, beforeWritten = before, tone, flag, first = 'First result' }) {
  const [from, to] = resultScale(low, high, [value, before].filter(v => typeof v === 'number'));
  const x = v => Math.max(2, Math.min(98, ((v - from) / (to - from)) * 100));
  const mark = { red: C.bad, orange: C.warn }[tone] ?? SERIES[0];
  return (
    <div className="result">
      <div className="result-top">
        <span><strong>{name}</strong>{when && <> <span className="aside">{when}</span></>}</span>
        <span style={{ whiteSpace: 'nowrap' }}><strong style={{ color: tone === 'red' ? C.red : undefined }}>{written}</strong>{unit && <> <span className="aside">{unit}</span></>}{flag && <strong className="flag" style={{ color: tone === 'red' ? C.red : C.amber }}>{flag}</strong>}</span>
      </div>
      <div className="result-track" aria-hidden="true">
        {(low ?? high) !== undefined && <span className="zone" style={{ left: `${low === undefined ? 0 : x(low)}%`, right: `${high === undefined ? 0 : 100 - x(high)}%` }} />}
        {typeof before === 'number' && before !== value && <span className="was" style={{ left: `${x(before)}%` }} />}
        <span className="is" style={{ left: `${x(value)}%`, background: mark }} />
      </div>
      <div className="result-foot"><span>Normal {normalText(low, high)}</span><span>{typeof before !== 'number' ? first : `Before ${beforeWritten}, ${before === value ? 'the same' : value > before ? 'rising' : 'falling'}`}</span></div>
    </div>
  );
}

/** rows: { name, at, value, unit, low, high, before, critical }, as emrData.js finds them. */
export function ResultList({ rows, most = rows.length, columns = 1 }) {
  return (
    <div className="results" style={{ '--n': columns }}>
      {rows.slice(0, most).map(r => <ResultRow key={r.name} name={r.name} when={fmtSince(r.at)} value={r.value} written={r.written} unit={r.unit} low={r.low} high={r.high} before={r.before} beforeWritten={r.beforeWritten} tone={r.critical ? 'red' : 'orange'} />)}
      {rows.length > most && <p>{plural(rows.length - most, 'more result')} out of range</p>}
    </div>
  );
}

export function Legend({ items, alarm }) {
  return (
    <div style={{ display: 'flex', gap: '4px 16px', flexWrap: 'wrap', fontSize: 14, color: C.mut }}>
      {items.map(({ name, color }) => <span key={name} className="key"><span className="dash" style={{ background: color }} />{name}</span>)}
      {alarm && <span className="key"><span className="dash" style={{ background: C.bad }} />{alarm}</span>}
    </div>
  );
}

/** A card with a chart and a button that shows the same numbers as a table. */
export function ChartCard({ title, sub, table, children, action, style, className }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card title={title} sub={sub} style={style} className={className} action={<div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{action}{table?.rows.length > 0 && <Button small icon={asTable ? ChartLine : Table2} aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>{asTable ? 'Chart' : 'Table'}</Button>}</div>}>
      {asTable ? <div style={{ maxHeight: 320, overflowY: 'auto' }}><MiniTable columns={table.columns} rows={table.rows} rowKey={(r, i) => i} /></div> : children}
    </Card>
  );
}

/** Upright bars, one per day; a negative day hangs below the line. data: { date, value, detail }, or for weeks, months and hours { key, label, title, value, detail }. whole: there are no halves, as with patients. */
export function DayColumns({ label, data, format, axis = format, height = 190, whole }) {
  const [box, width] = useSize();
  const [on, setOn] = useState(null);
  if (!data.some(d => d.value)) return <div ref={box}><Empty>Nothing in this period.</Empty></div>;

  const m = { top: 24, right: 4, bottom: 26, left: 56 };
  const w = Math.max(60, width - m.left - m.right), h = height - m.top - m.bottom;
  const high = Math.max(...data.map(d => d.value), 0), low = Math.min(...data.map(d => d.value), 0);
  const ticks = niceTicks(low, high, 4, whole ? 1 : 0);
  const Y = v => m.top + ((high - v) / (high - low)) * h;
  const slot = w / data.length, name = d => d.label ?? fmtDay(d.date), full = d => d.title ?? fmtDay(d.date);
  const bar = Math.max(3, Math.min(28, slot * 0.62));
  const every = Math.ceil(data.length / Math.max(1, Math.floor(w / 62)));
  const best = data.findIndex(d => d.value === high);

  return (
    <div ref={box} style={{ position: 'relative' }}>
      {width > 0 && (
        <svg width={width} height={height} role="group" aria-label={label} style={{ display: 'block' }}>
          {ticks.map(t => <g key={t} aria-hidden="true"><line x1={m.left} x2={m.left + w} y1={Y(t)} y2={Y(t)} style={{ stroke: t ? C.line : C.axis }} /><text x={m.left - 9} y={Y(t) + 4.5} textAnchor="end" style={AXIS}>{axis(t)}</text></g>)}
          {data.map((d, i) => {
            const x = m.left + slot * i + (slot - bar) / 2, tall = d.value ? Math.max(2, Math.abs(Y(d.value) - Y(0))) : 0, r = Math.min(5, tall, bar / 2), up = d.value > 0 ? -1 : 1;
            return (
              <g key={d.key ?? d.date} tabIndex={0} role="img" aria-label={`${full(d)}: ${format(d.value)}`} onPointerEnter={() => setOn(i)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} style={{ outline: 'none' }}>
                <rect x={m.left + slot * i} y={m.top} width={slot} height={h} rx="8" style={{ fill: on === i ? C.fill : 'transparent' }} />
                {tall > 0 && <path d={`M${x} ${Y(0)}v${up * (tall - r)}q0 ${up * r} ${r} ${up * r}h${bar - 2 * r}q${r} 0 ${r} ${-up * r}v${-up * (tall - r)}z`} style={{ fill: SERIES[0] }} opacity={on === null || on === i ? 1 : 0.5} />}
                {i === best && high > 0 && on === null && <text x={Math.min(m.left + w - 26, Math.max(m.left + 26, x + bar / 2))} y={Y(d.value) - 8} textAnchor="middle" style={{ fontSize: 14, fontWeight: 600, fill: C.ink }}>{axis(d.value)}</text>}
                {i % every === 0 && <text aria-hidden="true" x={m.left + slot * (i + 0.5)} y={height - 7} textAnchor="middle" style={AXIS}>{name(d)}</text>}
              </g>
            );
          })}
        </svg>
      )}
      {on !== null && <Tip x={m.left + slot * (on + 0.5)} y={2} width={width} title={full(data[on])} rows={[{ name: data[on].detail || '', value: format(data[on].value) }]} />}
    </div>
  );
}

/** Lying bars: the name, the bar and the value stand in three straight columns. rows: { name, value, detail }. least: the scale reaches at least so far, so that a single 1 does not fill it. */
export function Bars({ label, rows, format = v => v, nameWidth = 150, least = 0 }) {
  const [on, setOn] = useState(null);
  const id = useId();
  const high = Math.max(...rows.map(r => r.value), 0);
  if (!high) return <Empty>Nothing in this period.</Empty>;
  return (
    <ul aria-label={label} className="bars" style={{ gridTemplateColumns: `minmax(90px, ${nameWidth}px) minmax(40px, 1fr) auto` }}>
      {rows.map((r, i) => (
        <li key={`${id}-${r.name}-${i}`} tabIndex={0} aria-label={`${r.name}: ${format(r.value)}${r.detail ? `, ${r.detail}` : ''}`} onPointerEnter={() => setOn(i)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(i)} onBlur={() => setOn(null)}>
          <span title={r.name} className="bars-name">{r.name}</span>
          <span className="bars-track"><span style={{ width: `${(Math.max(0, r.value) / Math.max(high, least)) * 100}%`, opacity: on === null || on === i ? 1 : 0.5 }} /></span>
          <strong style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{format(r.value)}</strong>
          {on === i && r.detail && <span className="tip" style={{ left: '30%', top: '100%' }}><strong>{format(r.value)}</strong> <span style={{ color: C.mut }}>{r.detail}</span></span>}
        </li>
      ))}
    </ul>
  );
}
