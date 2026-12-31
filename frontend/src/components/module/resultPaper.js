// Laboratory results on a paper: every number with its unit and what is normal, then the results in words.
import { html, table } from './print';
import { byTest, labFlags, measured, outOfRange } from './results';
import { normalText } from './scale';
import { fmtShort, plural } from './format';

const MOST = 40;

/** The latest value of everything that was measured, what is not normal first. labs: results as results.js makes them. day: how the date is written. */
export function resultTables(labs, patient, day = fmtShort) {
  const values = measured(labs, patient), all = [...outOfRange(values), ...values.filter(v => !v.side)], inWords = byTest(labs, patient).map(t => t.latest).filter(l => l && !l.values.length);
  const flag = l => labFlags(l, patient).map(f => f.label).join(', ');
  return html`
    ${table('Latest results', ['Test', '#Result', 'Unit', 'Normal', '', 'Date'], all.slice(0, MOST).map(v => [
      v.name, html`<b>${v.written}</b>`, v.unit, v.low === undefined && v.high === undefined ? '' : normalText(v.low, v.high), v.critical ? html`<b>Critical</b>` : v.side && (v.side === 'high' ? 'High' : 'Low'), day(v.at),
    ]))}
    ${all.length > MOST && html`<p>${plural(all.length - MOST, 'more value')} in the record.</p>`}
    ${table('Results in words', ['Test', 'Result', 'Expected', '', 'Date'], inWords.map(l => [l.testName, html`<b>${l.result}</b> ${l.unit}`, l.referenceRange, flag(l), day(l.reportedAt ?? l.orderedAt)]))}`;
}
