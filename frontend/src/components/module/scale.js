// The arithmetic behind the charts.

// The order of the series colours was checked for colour-blind readers: always take them from the start.
export const SERIES = ['var(--c1)', 'var(--c2)', 'var(--c3)'];

/** A smooth way through the points [x, y] that never swings past a reading: no peak and no dip that was not measured. */
export function smooth(points) {
  if (!points.length) return '';
  const h = points.slice(1).map((p, i) => p[0] - points[i][0] || 1e-6);
  const d = h.map((step, i) => (points[i + 1][1] - points[i][1]) / step);
  const m = points.map((p, i) => {
    if (i === 0) return d[0] ?? 0;
    if (i === points.length - 1) return d[i - 1];
    if (d[i - 1] * d[i] <= 0) return 0;
    const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1];
    return (a + b) / (a / d[i - 1] + b / d[i]);
  });
  const n = v => Number(v.toFixed(2));
  return points.map((p, i) => (i === 0 ? `M${n(p[0])} ${n(p[1])}`
    : `C${n(points[i - 1][0] + h[i - 1] / 3)} ${n(points[i - 1][1] + (m[i - 1] * h[i - 1]) / 3)} ${n(p[0] - h[i - 1] / 3)} ${n(p[1] - (m[i] * h[i - 1]) / 3)} ${n(p[0])} ${n(p[1])}`)).join('');
}

const STEPS = [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap(e => [1, 2, ...(e > 0 ? [2.5] : []), ...(e === 0 ? [4] : []), 5].map(k => Number((k * 10 ** e).toFixed(3))));
/** Round numbers between min and max, about count of them. least: the smallest step, 1 where only whole numbers make sense. */
export function niceTicks(min, max, count, least = 0) {
  const rough = (max - min) / count || 1;
  const lines = step => { const list = []; for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step / 1e6; v += step) list.push(Number(v.toFixed(6))); return list; };
  let i = Math.max(0, STEPS.findIndex(s => s !== 4 && s >= least && s >= rough * 0.999));
  // One or two lines do not show the scale
  while (i > 0 && STEPS[i - 1] >= least && lines(STEPS[i]).length < 3) i--;
  return lines(STEPS[i]);
}

/** The part of the scale to draw for a result: the normal range with as much room on both sides, and further where a value lies outside. */
export function resultScale(low, high, values) {
  const room = low !== undefined && high !== undefined ? high - low : high ?? low ?? 1;
  let from = low === undefined || high === undefined ? 0 : low - room, to = (high ?? low ?? 0) + room;
  if (from < 0 && (low ?? 0) >= 0) from = 0;
  for (const v of values) {
    if (v > to) to = v + (v - from) * 0.06;
    if (v < from) from = v - (to - v) * 0.06;
  }
  return [from, to];
}

/** "3.5–5.0", "below 2.0", "above 40": both ends with the same number of decimals. */
export function normalText(low, high) {
  const digits = Math.max(0, ...[low, high].filter(v => v !== undefined).map(v => (String(v).split('.')[1] ?? '').length));
  if (low === undefined) return high === undefined ? 'not given' : `below ${high.toFixed(digits)}`;
  return high === undefined ? `above ${low.toFixed(digits)}` : `${low.toFixed(digits)}–${high.toFixed(digits)}`;
}
