// Printed documents: invoice, receipt, discharge summary, gate pass.

const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const part = value => {
  if (Array.isArray(value)) return value.map(part).join('');
  if (value === null || value === undefined || value === false) return '';
  return value.isHtml ? value.text : escape(value);
};
/** html`<p>${name}</p>`: everything filled in is escaped, except parts that were made with html as well. */
export const html = (strings, ...values) => ({ isHtml: true, text: strings.reduce((all, s, i) => all + part(values[i - 1]) + s) });

const STYLE = `
  @page { size: A4; margin: 14mm }
  * { box-sizing: border-box }
  body { font-family: Arial, Helvetica, sans-serif; color: #1a1a1a; font-size: 12px; line-height: 1.5; margin: 0 }
  header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #1a1a1a; padding-bottom: 8px; margin-bottom: 14px }
  header b { font-size: 18px; display: block } header small { color: #555 }
  h1 { font-size: 15px; margin: 0; text-align: right } h1 small { display: block; font-weight: 400; font-size: 11px; color: #555 }
  h2 { font-size: 11px; text-transform: uppercase; letter-spacing: .5px; color: #444; margin: 14px 0 4px; break-after: avoid }
  p { margin: 0; white-space: pre-line }
  .facts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px 18px; background: #f6f7f9; border-radius: 6px; padding: 10px 14px }
  .facts span { color: #555; font-size: 10px; display: block }
  table { width: 100%; border-collapse: collapse; margin-top: 8px } thead { display: table-header-group } tr { break-inside: avoid }
  th { text-align: left; font-size: 10px; text-transform: uppercase; border-bottom: 1px solid #888; padding: 5px 6px; color: #444 }
  td { padding: 5px 6px; border-bottom: 1px solid #e4e4e4; vertical-align: top }
  .n { text-align: right; white-space: nowrap } .group td { font-weight: 700; background: #f6f7f9 }
  .totals { margin: 10px 0 0 auto; width: 300px } .totals td { border: none; padding: 3px 6px } .totals .big td { border-top: 1px solid #888; font-weight: 700; font-size: 13px }
  .sign { display: flex; justify-content: space-between; margin-top: 48px; break-inside: avoid } .sign div { border-top: 1px solid #1a1a1a; padding-top: 4px; min-width: 170px; text-align: center; font-size: 11px }
  footer { margin-top: 24px; color: #666; font-size: 10px; text-align: center }`;

/** Opens the print window for one document. facts: [label, value] pairs shown at the top. */
export function printDocument({ title, number, facts = [], body, signatures = [], foot }) {
  const page = html`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${[title, number].filter(Boolean).join(' ')}</title><style>${{ isHtml: true, text: STYLE }}</style></head><body>
    <header><div><b>Joe HIS</b><small>Multi-Specialty Hospital</small></div><h1>${title}<small>${number}</small></h1></header>
    <div class="facts">${facts.filter(f => f && f[1] && f[1] !== '—').map(([label, value]) => html`<div><span>${label}</span>${value}</div>`)}</div>
    ${body}
    ${signatures.length > 0 && html`<div class="sign">${signatures.map(s => html`<div>${s}</div>`)}</div>`}
    <footer>${foot || 'This is a computer generated document.'} Printed on ${new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.</footer>
  </body></html>`;

  const frame = document.createElement('iframe');
  frame.title = title;
  Object.assign(frame.style, { position: 'fixed', width: '0', height: '0', border: '0', right: '0', bottom: '0' });
  frame.srcdoc = page.text;
  frame.onload = () => {
    const done = () => setTimeout(() => frame.remove(), 500);
    frame.contentWindow.addEventListener('afterprint', done);
    frame.contentWindow.focus();
    frame.contentWindow.print();
  };
  document.body.appendChild(frame);
}
