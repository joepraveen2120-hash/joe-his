// A list of work, and beside it the chosen piece with its next steps: laboratory and pharmacy.
// In smaller windows one of both is shown: the list first, then what was chosen from it.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { ArrowLeft, Check, X } from 'lucide-react';
import { Button, Problem, Spinner } from './ui';
import { ageSex, initials, personName } from './format';

/** open: the address names the chosen piece, so a small window shows it instead of the list. wide: the chosen piece needs more room than the list. */
export function Queue({ tiles, open, wide, list, panel }) {
  const split = useRef(null);
  useLayoutEffect(() => level(split.current));
  useEffect(() => {
    let next; const watcher = new ResizeObserver(() => { cancelAnimationFrame(next); next = requestAnimationFrame(() => level(split.current)); });
    for (const card of split.current.children) watcher.observe(card);
    return () => { watcher.disconnect(); cancelAnimationFrame(next); };
  }, []);
  return (
    <div className={`page-body queue${open ? ' one' : ''}${wide ? ' wide' : ''}`}>
      {tiles}
      <div ref={split} className="queue-split">{list}{panel}</div>
    </div>
  );
}

/** Two cards that end almost on one line do end on one. */
function level(split) {
  const cards = [...(split?.children ?? [])];
  cards.forEach(c => { c.style.minHeight = ''; });
  const [a, b] = cards.map(c => c.offsetHeight), apart = Math.abs(a - b);
  if (a && b && apart && apart <= 96) cards[a < b ? 0 : 1].style.minHeight = `${Math.max(a, b)}px`;
}

/** heads: the titles of the columns, [title, width in percent, explanation]. rows: the lines. empty: what stands there without any. side: a word at the right of the title, or tools: a filter there. */
export function QueueList({ title, side, tools, hint, label = title, heads, rows, empty, loading, error, onRetry, foot }) {
  return (
    <section className="card queue-list" aria-label={label}>
      <div className="card-head"><h2>{title}</h2>{tools ? <div className="side">{tools}</div> : <span className="second" title={hint}>{side}</span>}</div>
      {error && <Problem text={error} onRetry={onRetry} />}
      {loading ? !error && <Spinner /> : !rows.length ? empty : (
        <div className="queue-rows">
          <table className="table">
            <thead><tr>{heads.map(([text, width, more]) => <th key={text} scope="col" style={{ width: width && `${width}%` }}>{more ? <span title={more}>{text}</span> : text}</th>)}</tr></thead>
            <tbody>{rows}</tbody>
          </table>
          {foot && <p className="second" style={{ padding: 14, textAlign: 'center' }}>{foot}</p>}
        </div>
      )}
    </section>
  );
}

/** One line of the list. Its first cell is a button: a sign in a circle, a name and more about it. */
export const QueueLine = ({ face, name, more, on, onPick, children }) => (
  <tr className={on ? 'row on' : 'row'} onClick={onPick}>
    <td>
      <button type="button" className="queue-person" aria-pressed={on}>
        <span aria-hidden="true" className="face">{face}</span><span><strong>{name}</strong><span className="second">{more}</span></span>
      </button>
    </td>
    {children}
  </tr>
);
/** The line of a patient. */
export const QueueRow = ({ patient, bed, ...line }) => <QueueLine face={initials(patient)} name={personName(patient)} more={[ageSex(patient), bed].filter(Boolean).join(', ')} {...line} />;

/** The chosen piece. step: when it changes, the panel starts at its top again. acts: the buttons at the lower edge, [{ text, run, icon, next }]; the first next one is the filled button. */
export function QueuePanel({ label, title, tags, step, onBack, busy, acts = [], children }) {
  const body = useRef(null), first = acts.findIndex(a => a.next);
  useLayoutEffect(() => { body.current.scrollTop = 0; }, [step]);
  return (
    <aside className="card queue-panel" aria-label={label}>
      <div ref={body} className="queue-body">
        {onBack && <button type="button" className="link queue-back" onClick={onBack}><ArrowLeft size={16} /> Back to the list</button>}
        {title && <div className="queue-head"><h2>{title}</h2><span className="tags">{tags}</span></div>}
        {children}
      </div>
      {acts.length > 0 && <div className="queue-acts">{acts.map((a, i) => <Button key={a.text} icon={a.icon} busy={busy && i === first} disabled={busy || a.off} title={a.off || undefined} tone={i === first ? 'primary' : undefined} onClick={a.run}>{a.text}</Button>)}</div>}
    </aside>
  );
}

/** Whose it is. lines: more about the patient or the reason. children: small buttons. */
export const PatientBox = ({ patient, spot, lines = [], children }) => (
  <div className="queue-who">
    <span aria-hidden="true" className="face">{initials(patient)}</span>
    <span><strong>{personName(patient)}</strong><span className="second">{[ageSex(patient), spot?.bed, spot?.ward].filter(Boolean).join(', ')}</span>{lines.filter(Boolean).map(x => <span key={x} className="second">{x}</span>)}</span>
    {children}
  </div>
);

/** What happened so far, with times: [{ text, who, at, tone }]. */
export const Trail = ({ title, list, foot }) => (
  <section>
    <h3>{title}</h3>
    <ol className="queue-trail">
      {list.map(({ text, who, at, tone }) => <li key={text} className={tone}><span aria-hidden="true">{tone ? <X size={12} strokeWidth={3} /> : <Check size={12} strokeWidth={3} />}</span><span>{text}{who && <span className="by">{who}</span>}</span><time>{at}</time></li>)}
    </ol>
    {foot && <span className="second" style={{ marginTop: 6 }}>{foot}</span>}
  </section>
);
