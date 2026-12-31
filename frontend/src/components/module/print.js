// Printed documents: invoice, receipt, discharge summary, gate pass.
import { fmtDateTime, mrnOf } from './format';
import { addressLines, hospital, officialLine } from './hospital';

const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const part = value => {
  if (Array.isArray(value)) return value.map(part).join('');
  if (value === null || value === undefined || value === false) return '';
  return value.isHtml ? value.text : escape(value);
};
/** html`<p>${name}</p>`: everything filled in is escaped, except parts that were made with html as well. */
export const html = (strings, ...values) => ({ isHtml: true, text: strings.reduce((all, s, i) => all + part(values[i - 1]) + s) });

const WHOLE = ['Date', 'Time', 'Doctor', 'Asked for', 'Started', 'Stopped', 'In since', 'Out', 'By'];  // short things that stay on one line
/** head: names of the columns, those that begin with # hold numbers. Nothing is printed for a table without rows. */
export const table = (title, head, rows) => rows.length > 0 && html`${title && html`<h2>${title}</h2>`}<table><thead><tr>${head.map(h => (h[0] === '#' ? html`<th class="n">${h.slice(1)}</th>` : html`<th>${h}</th>`))}</tr></thead><tbody>${rows.map(row => html`<tr>${row.map((c, i) => (head[i][0] === '#' ? html`<td class="n">${c}</td>` : WHOLE.includes(head[i]) ? html`<td class="t">${c}</td>` : html`<td>${c}</td>`))}</tr>`)}</tbody></table>`;

const STYLE = `
  @page { size: A4; margin: 14mm }
  * { box-sizing: border-box }
  body { font-family: Arial, Helvetica, sans-serif; color: #1a1a1a; font-size: 12px; line-height: 1.5; margin: 0 }
  header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #1a1a1a; padding-bottom: 8px; margin-bottom: 14px }
  header { gap: 24px } header b { font-size: 18px; display: block } header small { display: block; color: #555; line-height: 1.45 }
  h1 { flex: none; max-width: 45%; font-size: 15px; margin: 0; text-align: right } h1 small { display: block; font-weight: 400; font-size: 11px; color: #555 }
  h2 { font-size: 13px; margin: 16px 0 4px; break-after: avoid }
  p { margin: 0; white-space: pre-line }
  .facts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px 18px; background: #f6f7f9; border-radius: 6px; padding: 10px 14px }
  .facts span { color: #555; font-size: 10px; display: block }
  table { width: 100%; border-collapse: collapse; margin-top: 8px } thead { display: table-header-group } tr { break-inside: avoid }
  th { text-align: left; vertical-align: bottom; font-size: 11px; line-height: 1.35; border-bottom: 1px solid #888; padding: 5px 6px; color: #444 }
  td { padding: 5px 6px; border-bottom: 1px solid #e4e4e4; vertical-align: top }
  .n { text-align: right } td.n, .t { white-space: nowrap } .group td { font-weight: 700; background: #f6f7f9 }
  .tight table { margin-top: 5px } .tight th { padding: 4px 6px } .tight td { padding: 2px 6px; line-height: 1.35 } .tight h2 { margin-top: 10px } .tight + .sign { margin-top: 40px }
  .totals { margin: 10px 0 0 auto; width: 300px } .totals td { border: none; padding: 3px 6px } .totals .big td { border-top: 1px solid #888; font-weight: 700; font-size: 13px }
  .sign { display: flex; justify-content: space-between; margin-top: 48px; break-inside: avoid; break-before: avoid } .sign div { border-top: 1px solid #1a1a1a; padding-top: 4px; min-width: 170px; text-align: center; font-size: 11px }
  footer { margin-top: 24px; color: #666; font-size: 10px; text-align: center }
  .halves { display: flex; gap: 24px; break-inside: avoid } .halves > div { flex: 1 1 0; min-width: 0 } .whole { break-inside: avoid } .reach { display: block; min-width: 1px; border-top: 8px solid #9db9ee; margin-top: 5px } td:has(> .reach) { width: 34% }
  .curves { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px 18px; margin-top: 10px } .curves div { break-inside: avoid } .curves svg { display: block; width: 100%; height: 62px; margin-top: 2px } .curves small { color: #555 }
  @media screen { body { padding: 30px 36px; background: #fff } }`;
const WIDE = '@page { size: A4 landscape; margin: 10mm } td, th { padding: 4px 5px } .facts { grid-template-columns: repeat(5, 1fr) }';

/**
 * The page of one document, with the name and the address of the hospital. facts: [label, value] pairs shown at the top. wide: printed across the paper, for a table with many columns.
 * of: other settings than those that are saved, for the picture on the settings page.
 */
export function paper({ title, number, facts = [], body, signatures = [], foot, wide, of = hospital() }) {
  const official = officialLine(of);
  return html`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${[title, number].filter(Boolean).join(' ')}</title><style>${{ isHtml: true, text: STYLE }}${wide && WIDE}</style></head><body>
    <header><div><b>${of.name}</b>${[of.tagline, ...addressLines(of)].filter(Boolean).map(x => html`<small>${x}</small>`)}</div><h1>${title}<small>${number}</small></h1></header>
    <div class="facts">${facts.filter(f => f && f[1] && f[1] !== '—').map(([label, value]) => html`<div><span>${label}</span>${label === 'MRN' ? mrnOf(value) : value}</div>`)}</div>
    ${body}
    ${signatures.length > 0 && html`<div class="sign">${signatures.map(s => html`<div>${s}</div>`)}</div>`}
    <footer>${foot || 'This is a computer generated document.'} Printed on ${fmtDateTime(new Date())}.${official && html`<br>${official}`}</footer>
  </body></html>`.text;
}

/** Opens the print window for one document. */
export const printDocument = doc => printPage(doc.title, paper(doc));

/** Opens the print window for a whole page that is ready to print. */
export function printPage(title, source) {
  const frame = document.createElement('iframe');
  frame.title = title;
  Object.assign(frame.style, { position: 'fixed', width: '0', height: '0', border: '0', right: '0', bottom: '0' });
  frame.srcdoc = source;
  frame.onload = () => {
    const done = () => setTimeout(() => frame.remove(), 500);
    frame.contentWindow.addEventListener('afterprint', done);
    frame.contentWindow.focus();
    frame.contentWindow.print();
  };
  document.body.appendChild(frame);
}
