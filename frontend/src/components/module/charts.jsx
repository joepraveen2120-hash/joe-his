import { useEffect, useId, useRef, useState } from 'react';
import { ChartLine, Table2, TriangleAlert } from 'lucide-react';
import { Card, Button, Empty, MiniTable } from './ui';
import { fmtDay, fmtShort, fmtTime } from './format';

// The order of the series colours was checked for colour-blind readers: always take them from the start.
export const SERIES = ['#257de0', '#f47230', '#00b894'];
const INK = '#191919', INK_2 = '#666666', GRID = '#e7e7e7', BASELINE = '#c2c2c2', CRITICAL = '#dc3c3d';
const HOUR = 3600000, DAY = 24 * HOUR;

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const watcher = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, []);
  return [ref, width];
}

function niceTicks(min, max, count) {
  const rough = (max - min) / count || 1;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, ...(power >= 10 ? [2.5] : []), 5, 10].map(k => k * power).find(s => s >= rough * 0.999);
  const list = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step / 1e6; v += step) list.push(Number(v.toFixed(6)));
  // One line alone does not show the scale
  return list.length < 3 && count < 7 ? niceTicks(min, max, count + 1) : list;
}

function timeTicks(from, to, width) {
  const room = Math.max(2, Math.floor(width / 84));
  const hours = [0.25, 0.5, 1, 2, 3, 4, 6, 12].find(h => (to - from) / (h * HOUR) <= room);
  const days = [1, 2, 3, 5, 7, 10, 14, 21, 30, 45, 60, 90, 120, 180, 365].find(n => (to - from) / (n * DAY) <= room) || 730;
  const list = [];
  const d = new Date(from);
  d.setHours(0, 0, 0, 0);
  while (+d <= to) {
    if (+d >= from) list.push(+d);
    if (hours) d.setTime(+d + hours * HOUR); else d.setDate(d.getDate() + days);
  }
  const midnight = t => new Date(t).getHours() === 0 && new Date(t).getMinutes() === 0;
  const month = t => new Date(t).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
  return { list, label: t => (hours && !midnight(t) ? fmtTime(t) : days >= 60 && !hours ? month(t) : fmtDay(t)) };
}

function Tip({ x, y, width, title, rows }) {
  const right = x > width - 190;
  return (
    <div style={{ position: 'absolute', top: y, left: right ? undefined : x + 12, right: right ? width - x + 12 : undefined, zIndex: 5, pointerEvents: 'none', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '7px 10px', boxShadow: '0 6px 18px rgba(15,23,42,0.14)', fontSize: 12, color: INK_2, minWidth: 110, maxWidth: 260 }}>
      <div style={{ fontSize: 11, marginBottom: rows.length ? 4 : 0 }}>{title}</div>
      {rows.map(r => (
        <div key={r.name} style={{ display: 'flex', alignItems: 'center', gap: 7, lineHeight: 1.6 }}>
          {r.color && <span style={{ width: 12, height: 2, borderRadius: 1, background: r.color, flexShrink: 0 }} />}
          <strong style={{ color: INK, fontWeight: 700 }}>{r.value}</strong><span>{r.name}</span>
        </div>
      ))}
    </div>
  );
}

// reached: the limit itself already counts as outside.
const outside = (limits, y) => limits.find(l => (l.side === 'low' ? y < l.value : l.reached ? y >= l.value : y > l.value));

/**
 * Lines over time. series: { name, points: [{ x: time in ms, y }] }, limits: { name, value, side: low|high, reached }.
 * Pass the same cursor to several charts and they share one crosshair.
 */
export function TimeLines({ label, series, height = 150, format = v => v, limits = [], range, cursor, onCursor, pad = 0.12 }) {
  const [box, width] = useWidth();
  const [own, setOwn] = useState(null);
  const [inside, setInside] = useState(false);
  const at = onCursor ? cursor : own;
  const move = onCursor || setOwn;

  const lines = series.map((s, i) => ({ ...s, color: s.color || SERIES[i], points: s.points.filter(p => p.y !== null && p.y !== undefined && !Number.isNaN(p.y)).sort((a, b) => a.x - b.x) })).filter(s => s.points.length);
  const all = lines.flatMap(s => s.points);
  if (!all.length) return <div ref={box}><Empty>No readings yet.</Empty></div>;

  const xs = [...new Set(all.map(p => p.x))].sort((a, b) => a - b);
  let [from, to] = range || [xs[0], xs[xs.length - 1]];
  if (to - from < HOUR) { from -= HOUR; to += HOUR; }
  // A limit far from every reading would squeeze the line flat, so only near ones stretch the scale.
  let low = Math.min(...all.map(p => p.y)), high = Math.max(...all.map(p => p.y));
  const spread = Math.max(high - low, Math.abs(high) * 0.06, 1);
  const near = limits.filter(l => l.value !== null && l.value !== undefined && l.value > low - spread * 1.5 && l.value < high + spread * 1.5);
  low = Math.min(low, ...near.map(l => l.value)); high = Math.max(high, ...near.map(l => l.value));
  const room = Math.max(high - low, spread) * pad;
  low -= room; high += room;

  const m = { top: 8, right: 14, bottom: 22, left: 40 };
  const w = Math.max(60, width - m.left - m.right), h = height - m.top - m.bottom;
  const X = v => m.left + ((v - from) / (to - from)) * w;
  const Y = v => m.top + h - ((v - low) / (high - low)) * h;
  const time = timeTicks(from, to, w);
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

  return (
    <div ref={box} style={{ position: 'relative' }} tabIndex={0} role="group" aria-label={`${label}: ${lines.map(s => `${lines.length > 1 ? `${s.name} ` : ''}latest ${format(s.points[s.points.length - 1].y)}`).join(', ')}, ${fmtShort(last.x)}. Use the arrow keys to read earlier values.`}
      onKeyDown={step} onFocus={() => setInside(true)} onBlur={() => { setInside(false); move(null); }}>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true" style={{ display: 'block', touchAction: 'pan-y' }} onPointerMove={e => { setInside(true); point(e); }} onPointerLeave={() => { setInside(false); move(null); }}>
          {niceTicks(low, high, height > 170 ? 5 : 3).map(t => (
            <g key={t}><line x1={m.left} x2={m.left + w} y1={Y(t)} y2={Y(t)} stroke={GRID} /><text x={m.left - 7} y={Y(t) + 4} textAnchor="end" fontSize="11" fill={INK_2} style={{ fontVariantNumeric: 'tabular-nums' }}>{format(t, true)}</text></g>
          ))}
          <line x1={m.left} x2={m.left + w} y1={m.top + h} y2={m.top + h} stroke={BASELINE} />
          {time.list.map(t => <text key={t} x={X(t)} y={height - 6} textAnchor={X(t) < m.left + 24 ? 'start' : X(t) > m.left + w - 24 ? 'end' : 'middle'} fontSize="11" fill={INK_2}>{time.label(t)}</text>)}
          {near.map(l => (
            <g key={l.name}>
              <line x1={m.left} x2={m.left + w} y1={Y(l.value)} y2={Y(l.value)} stroke={INK_2} strokeWidth="1.5" strokeDasharray="6 4" />
              <text x={m.left + w} y={Y(l.value) + (l.side === 'low' ? 13 : -5)} textAnchor="end" fontSize="11" fill={INK_2} stroke="#fff" strokeWidth="3" paintOrder="stroke">{l.name} {format(l.value)}</text>
            </g>
          ))}
          {lines.map(s => (
            <g key={s.name}>
              <polyline points={s.points.map(p => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ')} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {s.points.map((p, i) => {
                const alarm = outside(limits, p.y);
                return (alarm || s.points.length <= 12 || i === s.points.length - 1) && <circle key={i} cx={X(p.x)} cy={Y(p.y)} r="4" fill={alarm ? CRITICAL : s.color} stroke="#fff" strokeWidth="2" />;
              })}
            </g>
          ))}
          {snapped !== null && <line x1={X(snapped)} x2={X(snapped)} y1={m.top} y2={m.top + h} stroke="#8a8a8a" />}
          {here.map(({ s, p }) => <circle key={s.name} cx={X(p.x)} cy={Y(p.y)} r="5" fill={outside(limits, p.y) ? CRITICAL : s.color} stroke="#fff" strokeWidth="2" />)}
        </svg>
      )}
      {inside && snapped !== null && here.length > 0 && (
        <Tip x={X(snapped)} y={4} width={width} title={fmtShort(snapped)} rows={here.map(({ s, p }) => {
          const alarm = outside(limits, p.y);
          return { name: `${lines.length > 1 ? s.name : label}${alarm ? ` · ${alarm.side === 'low' ? 'below' : 'above'} ${format(alarm.value)}` : p.note ? ` · ${p.note}` : ''}`, value: format(p.y), color: s.color };
        })} />
      )}
    </div>
  );
}

export function Legend({ items, alarm }) {
  return (
    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12, color: INK_2 }}>
      {items.map(({ name, color }) => <span key={name} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 14, height: 2, borderRadius: 1, background: color }} />{name}</span>)}
      {alarm && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><TriangleAlert size={12} color={CRITICAL} /><span style={{ width: 8, height: 8, borderRadius: '50%', background: CRITICAL }} />{alarm}</span>}
    </div>
  );
}

/** A card with a chart and a button that shows the same numbers as a table. */
export function ChartCard({ title, sub, table, children, action, style }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card title={title} sub={sub} style={style} action={<div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{action}{table?.rows.length > 0 && <Button small tone="soft" icon={asTable ? ChartLine : Table2} aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>{asTable ? 'Chart' : 'Table'}</Button>}</div>}>
      {asTable ? <div style={{ maxHeight: 320, overflowY: 'auto' }}><MiniTable columns={table.columns} rows={table.rows} rowKey={(r, i) => i} /></div> : children}
    </Card>
  );
}

/** Upright bars, one per day; a negative day hangs below the line. data: { date, value, detail }. */
export function DayColumns({ label, data, format, axis = format, height = 190 }) {
  const [box, width] = useWidth();
  const [on, setOn] = useState(null);
  if (!data.some(d => d.value)) return <div ref={box}><Empty>Nothing in this period.</Empty></div>;

  const m = { top: 20, right: 6, bottom: 22, left: 52 };
  const w = Math.max(60, width - m.left - m.right), h = height - m.top - m.bottom;
  const high = Math.max(...data.map(d => d.value), 0), low = Math.min(...data.map(d => d.value), 0);
  const ticks = niceTicks(low, high, 4);
  const Y = v => m.top + ((high - v) / (high - low)) * h;
  const slot = w / data.length;
  const bar = Math.max(3, Math.min(24, slot - 2));
  const every = Math.ceil(data.length / Math.max(1, Math.floor(w / 56)));
  const best = data.findIndex(d => d.value === high);

  return (
    <div ref={box} style={{ position: 'relative' }}>
      {width > 0 && (
        <svg width={width} height={height} role="group" aria-label={label} style={{ display: 'block' }}>
          {ticks.map(t => <g key={t} aria-hidden="true"><line x1={m.left} x2={m.left + w} y1={Y(t)} y2={Y(t)} stroke={t ? GRID : BASELINE} /><text x={m.left - 7} y={Y(t) + 4} textAnchor="end" fontSize="11" fill={INK_2}>{axis(t)}</text></g>)}
          {data.map((d, i) => {
            const x = m.left + slot * i + (slot - bar) / 2, tall = d.value ? Math.max(2, Math.abs(Y(d.value) - Y(0))) : 0, r = Math.min(4, tall, bar / 2), up = d.value > 0 ? -1 : 1;
            return (
              <g key={d.date} tabIndex={0} role="img" aria-label={`${fmtDay(d.date)}: ${format(d.value)}`} onPointerEnter={() => setOn(i)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} style={{ outline: 'none' }}>
                <rect x={m.left + slot * i} y={m.top} width={slot} height={h} fill={on === i ? 'rgba(15,23,42,0.04)' : 'transparent'} />
                {tall > 0 && <path d={`M${x} ${Y(0)}v${up * (tall - r)}q0 ${up * r} ${r} ${up * r}h${bar - 2 * r}q${r} 0 ${r} ${-up * r}v${-up * (tall - r)}z`} fill={SERIES[0]} opacity={on === null || on === i ? 1 : 0.55} />}
                {i === best && high > 0 && on === null && <text x={Math.min(m.left + w - 24, Math.max(m.left + 24, x + bar / 2))} y={Y(d.value) - 6} textAnchor="middle" fontSize="11" fontWeight="600" fill={INK}>{axis(d.value)}</text>}
                {i % every === 0 && <text aria-hidden="true" x={m.left + slot * (i + 0.5)} y={height - 6} textAnchor="middle" fontSize="11" fill={INK_2}>{fmtDay(d.date)}</text>}
              </g>
            );
          })}
        </svg>
      )}
      {on !== null && <Tip x={m.left + slot * (on + 0.5)} y={2} width={width} title={fmtDay(data[on].date)} rows={[{ name: data[on].detail || '', value: format(data[on].value) }]} />}
    </div>
  );
}

/** Lying bars with the name on the left and the value at the end. rows: { name, value, detail }. */
export function Bars({ label, rows, format = v => v, nameWidth = 150 }) {
  const [on, setOn] = useState(null);
  const id = useId();
  const high = Math.max(...rows.map(r => r.value), 0);
  if (!high) return <Empty>Nothing in this period.</Empty>;
  return (
    <ul aria-label={label} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {rows.map((r, i) => (
        <li key={`${id}-${r.name}-${i}`} tabIndex={0} aria-label={`${r.name}: ${format(r.value)}${r.detail ? `, ${r.detail}` : ''}`} onPointerEnter={() => setOn(i)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(i)} onBlur={() => setOn(null)}
          style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, padding: '4px 0', borderRadius: 4, background: on === i ? 'rgba(15,23,42,0.04)' : 'transparent' }}>
          <span title={r.name} style={{ width: nameWidth, flexShrink: 0, fontSize: 12, color: INK_2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'right' }}>{r.name}</span>
          <span style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 7, borderLeft: `1px solid ${BASELINE}`, minWidth: 0 }}>
            <span style={{ height: 16, width: `calc((100% - 84px) * ${Math.max(0, r.value) / high})`, minWidth: r.value > 0 ? 2 : 0, background: SERIES[0], borderRadius: '0 4px 4px 0', opacity: on === null || on === i ? 1 : 0.6 }} />
            <span style={{ fontSize: 12, fontWeight: 600, color: INK, whiteSpace: 'nowrap' }}>{format(r.value)}</span>
          </span>
          {on === i && r.detail && <span style={{ position: 'absolute', zIndex: 5, left: nameWidth + 18, top: '100%', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '6px 10px', boxShadow: '0 6px 18px rgba(15,23,42,0.14)', fontSize: 12, color: INK_2, whiteSpace: 'nowrap', pointerEvents: 'none' }}><strong style={{ color: INK }}>{format(r.value)}</strong> · {r.detail}</span>}
        </li>
      ))}
    </ul>
  );
}
