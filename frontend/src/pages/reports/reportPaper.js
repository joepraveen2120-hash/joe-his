// A report on paper: the figures as a table, the charts as drawings without colour variables.
import { html, printDocument, table } from '../../components/module/print';
import { niceTicks, smooth } from '../../components/module/scale';
import { arranged, isTime, scaleText, timeNames, written } from './reportData';

const COLORS = ['#1d5fe0', '#0e9f8e', '#c2571a'], DASHES = ['', '7 4', '2 4'];  // the dashes tell them apart on a black and white printer
const W = 700, H = 170, LEFT = 52, TOP = 16, FLOOR = H - 22;

/** Columns or lines along the time. */
function drawing({ form, columns, rows }, names) {
  const series = columns.slice(1), type = series[0].type, axis = scaleText(type), most = Math.max(1, ...rows.flatMap(r => r.slice(1).map(Number)));
  const ticks = niceTicks(0, most, 4, type === 'MONEY' ? 0 : 1), top = Math.max(most, ticks[ticks.length - 1]);
  const slot = (W - LEFT) / rows.length, X = i => LEFT + slot * (i + 0.5), Y = v => FLOOR - (v / top) * (FLOOR - TOP), every = Math.ceil(rows.length / 14);
  const text = (x, y, words, anchor = 'middle') => html`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="9.5" fill="#444">${words}</text>`;
  return html`<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;margin-top:6px" font-family="Arial, Helvetica, sans-serif">
    ${ticks.map(t => html`<line x1="${LEFT}" x2="${W}" y1="${Y(t)}" y2="${Y(t)}" stroke="${t ? '#dcdfe5' : '#666'}" stroke-width=".8"/>${text(LEFT - 7, Y(t) + 3, axis(t), 'end')}`)}
    ${names.map((n, i) => (names.length - 1 - i) % every === 0 && (X(i) + String(n.label).length * 2.7 > W ? text(W, H - 7, n.label, 'end') : text(X(i), H - 7, n.label)))}
    ${form === 'COLUMNS'
    ? rows.map((r, i) => Number(r[1]) > 0 && html`<rect x="${X(i) - Math.min(26, slot * 0.62) / 2}" y="${Y(r[1])}" width="${Math.min(26, slot * 0.62)}" height="${FLOOR - Y(r[1])}" rx="2" fill="${COLORS[0]}"/>${rows.length <= 24 && text(X(i), Y(r[1]) - 4, axis(r[1]))}`)
    : series.map((s, k) => html`<path d="${smooth(rows.map((r, i) => [X(i), Y(r[k + 1])]))}" fill="none" stroke="${COLORS[k]}" stroke-width="1.8" stroke-dasharray="${DASHES[k]}"/>`)}
  </svg>`;
}

const sum = (rows, k) => rows.reduce((n, r) => n + Number(r[k] ?? 0), 0);
const key = ({ columns, rows }) => html`<p style="color:#444">${columns.slice(1).map((c, k) => html`<svg width="26" height="8" style="vertical-align:middle;margin:0 5px 0 ${k ? 16 : 0}px"><line x1="0" x2="26" y1="4" y2="4" stroke="${COLORS[k]}" stroke-width="2.4" stroke-dasharray="${DASHES[k]}"/></svg>${c.title}: ${written(sum(rows, k + 1), c.type)}`)}</p>`;
const heads = columns => columns.map((c, i) => (i && c.type !== 'TEXT' ? `#${c.title}` : c.title));

function part(b, to) {
  const time = isTime(b.columns[0].type), title = html`<h2>${b.title}</h2>${b.note && html`<p style="color:#555;font-size:11px">${b.note}</p>`}`;
  const names = time ? timeNames(b.rows, b.columns[0].type, to) : b.rows.map(r => ({ label: r[0], title: r[0] }));
  if (!b.rows.length || ((b.form === 'COLUMNS' || b.form === 'LINES') && !b.rows.some(r => r.slice(1).some(v => Number(v))))) return html`${title}<p>Nothing in this period.</p>`;
  if (b.form === 'COLUMNS' || b.form === 'LINES') return html`${title}${b.form === 'LINES' && key(b)}${drawing(b, names)}`;
  const cells = r => r.map((v, i) => written(v, b.columns[i].type));
  if (b.form === 'TABLE') return html`${title}${table('', heads(b.columns), b.rows.map(cells))}`;
  const most = Math.max(...b.rows.map(r => Number(r[1])), b.columns[1].type === 'NUMBER' ? 4 : 1);
  return html`${title}${table('', [b.columns[0].title, '', ...heads(b.columns).slice(1)], b.rows.map(r => { const [name, ...rest] = cells(r); return [name, html`<span class="reach" style="width:${(Number(r[1]) / most) * 100}%"></span>`, ...rest]; }))}`;
}

/** Everything of one report. facts: [label, value] pairs at the top. */
export function printReport({ title, period, before, facts, report, to }) {
  const list = arranged(report.blocks), rows = [];
  for (const b of list) {
    const last = rows[rows.length - 1];
    if (!b.full && last && last.length === 1 && !last[0].full) last.push(b); else rows.push([b]);
  }
  printDocument({
    title, number: period, facts,
    body: html`${table('', ['Figure', '#This period', `#${before[0].toUpperCase()}${before.slice(1)}`, 'How it is counted'], report.figures.map(f => [f.label, written(f.value, f.type), written(f.before, f.type), f.hint]))}
      ${rows.map(row => (row.length > 1 ? html`<div class="halves">${row.map(b => html`<div>${part(b, to)}</div>`)}</div>` : html`<div class="${row[0].form === 'TABLE' ? '' : 'whole'}">${part(row[0], to)}</div>`))}`,
    foot: 'Counted from the records of the hospital. No patient is named in this report.',
  });
}
