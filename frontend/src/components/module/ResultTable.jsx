// Laboratory results as a table with one line for each measured value: its full name, the value with its unit, a word when it is not normal, and what is normal for this patient.
import { C } from './theme';
import { Badge, Empty } from './ui';
import { words } from './format';
import { labFlags, resultRows } from './results';
import { normalText } from './scale';

const Flag = ({ tone, children }) => <strong className="flag" style={{ color: tone === 'red' ? C.red : C.amber }}>{children}</strong>;

/** rows: results as results.js makes them. about(l): what stands first, the test or the date. act(l): a button at the end. normal={false} leaves out what is normal. slim: for a narrow card, the name of a panel stands above its values. */
export default function ResultTable({ rows, patient, head = 'Test', about, act, normal = true, slim, empty = 'No result yet.' }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className={`table plain values ${slim ? 'slim' : ''}`}>
        <thead><tr><th scope="col">{head}</th><th scope="col" colSpan={slim ? 1 : 2}>Result</th>{normal && <th scope="col">Normal</th>}{act && <th scope="col" />}</tr></thead>
        {rows.map(l => <Result key={l.id} {...{ l, patient, about, act, normal, slim }} />)}
      </table>
    </div>
  );
}

function Result({ l, patient, about, act, normal, slim }) {
  const waits = l.result === null || l.result === undefined, values = waits ? [] : resultRows(l, patient), above = slim && !!values[0]?.part, lines = above ? 1 : Math.max(1, values.length);
  // The laboratory can call a result critical although no single value is beyond its limit
  const whole = values.length > 0 && l.critical && !values.some(v => v.flag === 'Critical');
  const first = <td rowSpan={lines} colSpan={above ? 2 + normal : 1}>{about(l)}{whole && <Flag tone="red">Critical</Flag>}</td>, last = act && <td rowSpan={lines} style={{ textAlign: 'right' }}>{act(l)}</td>;
  if (!values.length) return (
    <tbody>
      <tr>
        {first}
        <td colSpan={slim ? 1 : 2}>{waits ? <Badge tone={l.status === 'REJECTED' ? 'red' : 'orange'}>{words(l.status)}</Badge> : <><strong>{l.result}</strong> {l.unit}{labFlags(l, patient).map(f => <Flag key={f.label} tone={f.tone}>{f.label}</Flag>)}</>}</td>
        {normal && <td>{(!waits && l.referenceRange) || '—'}</td>}
        {last}
      </tr>
    </tbody>
  );
  return (
    <tbody>
      {above && <tr>{first}{last}</tr>}
      {values.map((v, i) => (
        <tr key={v.part ?? ''}>
          {i === 0 && !above && first}
          {v.part && <td>{v.name}</td>}
          <td className="value" colSpan={v.part || slim ? 1 : 2}><strong style={{ color: v.tone === 'red' ? C.red : undefined }}>{v.written}</strong> {v.unit}{v.flag && <Flag tone={v.tone}>{v.flag}</Flag>}</td>
          {normal && <td className="value">{v.low === undefined && v.high === undefined ? '—' : normalText(v.low, v.high)}</td>}
          {above ? act && <td /> : i === 0 && last}
        </tr>
      ))}
    </tbody>
  );
}
