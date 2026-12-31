import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, ChevronRight, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { C, CHIP, S, TONES, fit, grid } from './theme';
import { Drafts, Notify } from './hooks';
import { ageSex, ageSexLong, fmtDateTime, initials, mrnOf, personName } from './format';
import { paper } from './print';

// ─── Page ────────────────────────────────────────────────────────────────────

/** Page root. Everything inside can show a message with useNotify(). */
export function ModulePage({ children }) {
  const [message, setMessage] = useState(null);
  const timer = useRef();
  const notify = useCallback((text, type = 'success') => {
    clearTimeout(timer.current);
    setMessage({ text, type });
    timer.current = setTimeout(() => setMessage(null), type === 'error' ? 9000 : 4000);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <Notify.Provider value={notify}>
      <div className="page">
        <Toast message={message} onClose={() => setMessage(null)} />
        {children}
      </div>
    </Notify.Provider>
  );
}

/** A message over the page. message: { text, type: success|error } or nothing. */
export function Toast({ message, onClose }) {
  const bad = message?.type === 'error';
  const Icon = bad ? AlertTriangle : CheckCircle2;
  return (
    <div aria-live="polite" className="toast">
      {message && (
        <div role={bad ? 'alert' : 'status'} className="toast-card">
          <Icon size={18} style={{ marginTop: 2, color: bad ? C.bad : C.good }} />
          <span>{message.text}</span>
          {onClose && <button type="button" className="close" aria-label="Close message" onClick={onClose}><X size={16} /></button>}
        </div>
      )}
    </div>
  );
}

/** The white header of a page: name on the left, search and buttons on the right, tabs below. back: { label, go } is the way to the list this page belongs to. */
export function PageHead({ title, sub, back, tabs, children }) {
  return (
    <header className="page-head">
      {back && <div className="record-back"><button type="button" className="link" onClick={back.go}><ArrowLeft size={16} strokeWidth={2} />{back.label}</button></div>}
      <div className={tabs ? 'page-title tabbed' : 'page-title'}>
        <div className="page-name"><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
        {children && <div className="page-acts">{children}</div>}
      </div>
      {tabs}
    </header>
  );
}

const BUTTON = { primary: 'btn main', save: 'btn main', danger: 'btn danger', plain: 'btn', soft: 'btn' };

export function Button({ tone = 'plain', small, square, icon: Icon, busy, disabled, type = 'button', className = '', children, ...rest }) {
  const kind = tone === 'link' ? 'link key' : `${BUTTON[tone]}${small ? ' small' : ''}${square ? ' square' : ''}`;
  const size = small || tone === 'link' ? 16 : 18;
  return (
    <button type={type} disabled={disabled || busy} {...rest} className={`${kind} ${className}`}>
      {busy ? <Loader2 size={size} className="spin" /> : Icon && <Icon size={size} />}
      {children}
    </button>
  );
}

export function Badge({ tone = 'gray', children, title }) {
  return <span title={title} className={`chip ${CHIP[tone] ?? ''}`}>{children}</span>;
}

export function Spinner({ text = 'Loading…' }) {
  return <div className="quiet-line"><Loader2 size={20} className="spin" />{text}</div>;
}
export function Empty({ children, action }) {
  return <div style={{ textAlign: 'center', color: C.mut, padding: '32px 16px', lineHeight: 1.6 }}>{children}{action && <div style={{ marginTop: 12 }}>{action}</div>}</div>;
}
export function Problem({ text, onRetry }) {
  return (
    <div role="alert" className="note red">
      <AlertTriangle size={18} /><div style={{ flex: 1 }}>{text}</div>{onRetry && <Button small onClick={onRetry}>Try again</Button>}
    </div>
  );
}
/** A short explanation of what to do or why something is not possible now. */
export function Note({ tone = 'blue', icon: Icon = AlertTriangle, children, style }) {
  return <div className={`note ${CHIP[tone] ?? ''}`} style={style}><Icon size={18} /><div style={{ minWidth: 0, flex: 1 }}>{children}</div></div>;
}

// ─── Lists ───────────────────────────────────────────────────────────────────

export function ListHeader({ title, sub, search, onSearch, placeholder = 'Search patient, MRN…', children, onRefresh, loading, tabs }) {
  return (
    <PageHead title={title} sub={sub} tabs={tabs}>
      {onSearch && <SearchBox value={search} onChange={onSearch} placeholder={placeholder} />}
      {onRefresh && <Button square icon={RefreshCw} busy={loading} onClick={onRefresh} aria-label="Refresh" title="Refresh" />}
      {children}
    </PageHead>
  );
}

export function SearchBox({ value, onChange, placeholder, width = 300 }) {
  return (
    <div className="find" style={{ width }}>
      <Search size={17} />
      <input type="search" className="field" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}

const STEP = { ArrowRight: 1, ArrowLeft: -1 };
/** Buttons of which one is chosen. The Tab key only stops at the chosen one, the arrow keys go to the others. items: { key, label, mark } */
function TabList({ label, look = 'tab', items, value, onChange }) {
  const row = useRef(null);
  // When not all of them fit, the chosen one stands in the middle: its neighbours can be seen and clicked
  useEffect(() => { const on = row.current.querySelector('[aria-selected=true]'); if (on) row.current.scrollLeft = on.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2; }, [value, items.length]);
  const move = e => { const all = [...row.current.children]; if (STEP[e.key]) all.at((all.indexOf(e.target) + STEP[e.key]) % all.length).focus(); };
  const known = items.some(x => x.key === value);
  return (
    <div ref={row} role="tablist" aria-label={label} className={`${look}s`} onKeyDown={move}>
      {items.map(({ key, label: text, mark }, i) => {
        const on = key === value;
        return <button key={key} type="button" role="tab" aria-selected={on} tabIndex={on || (!known && !i) ? 0 : -1} className={on ? `${look} on` : look} onClick={() => onChange(key)}>{text}{mark}</button>;
      })}
    </div>
  );
}

const counted = items => items.map(t => ({ ...t, mark: t.count > 0 && <span className={t.alert ? 'count alarm' : 'count'}>{t.count}</span> }));

/** The parts of a tab, as buttons at the top of the page. items: { key, label, count, alert } */
export const Parts = ({ label, items, value, onChange }) => <TabList look="pill" {...{ label, value, onChange }} items={counted(items)} />;

/** A row of tabs with counts for the page header; children (filters) sit on the right. */
export function Tabs({ tabs, value, onChange, children }) {
  const visible = tabs.filter(t => !t.hidden);
  // An old link, or a tab this person does not have: the first tab instead of an empty page
  const lost = visible.length > 0 && !visible.some(t => t.key === value);
  useEffect(() => { if (lost) onChange(visible[0].key); });
  return (
    <div className="tab-row">
      <TabList items={counted(visible)} value={value} onChange={onChange} />
      {children && <div className="tab-tools">{children}</div>}
    </div>
  );
}

export function Pick({ label, value, onChange, options, all = 'All', width = 190 }) {
  return (
    <select aria-label={label} className="field" value={value} onChange={e => onChange(e.target.value)} style={{ width }}>
      {all && <option value="">{all}</option>}
      {options.map(o => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
    </select>
  );
}

/** A few views next to each other, one of them chosen. options: [value, label] pairs. */
export function Choice({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {options.map(([key, text]) => <Button key={key} small aria-pressed={key === value} onClick={() => onChange(key)}>{text}</Button>)}
    </div>
  );
}

/** Two dates. When the first one is set behind the last one, or the last one before the first, the other end moves along. */
export function DateRange({ from, to, onChange }) {
  return (
    <div className="key" style={{ color: C.mut, fontSize: 14 }}>
      <input type="date" className="field" aria-label="From date" value={from} max={to || undefined} onChange={({ target: { value } }) => value && onChange(value, to && value > to ? value : to)} style={{ width: 150 }} />to
      <input type="date" className="field" aria-label="To date" value={to} min={from || undefined} onChange={({ target: { value } }) => value && onChange(from && value < from ? value : from, value)} style={{ width: 150 }} />
    </div>
  );
}

/** Number tiles above a list. chain: they are steps, and those with next have an arrow to the one after them. A tile with onClick works as a filter. Only something that needs action gets a colour: tone red or orange. Until the page (ready) or a single tile (its own ready) has its data, there is a dash instead of a 0. */
export function StatStrip({ items, style, chain, ready = true }) {
  const shown = items.filter(Boolean), half = Math.ceil(shown.length / 2);
  return (
    <div className={chain ? 'tiles chain' : 'tiles'} style={{ '--n': shown.length, '--few': shown.length > 6 ? half : shown.length, '--half': half, ...style }}>
      {shown.map(({ label, value, icon: Icon, tone, onClick, active, hint, next, ready: own = ready }) => {
        const Tag = onClick ? 'button' : 'div';
        const loud = own && (tone === 'red' || tone === 'orange') && value !== 0 && value !== '0' ? TONES[tone].text : undefined;
        return (
          <Tag key={label} title={hint} className={next ? 'tile next' : 'tile'} {...(onClick ? { type: 'button', onClick, 'aria-pressed': !!active } : {})}>
            <span className="tile-top"><strong style={{ color: tone === 'red' ? loud : undefined }}>{own ? value : '—'}</strong>{Icon && <Icon size={20} style={{ color: loud }} />}</span>
            <span>{label}</span>
          </Tag>
        );
      })}
    </div>
  );
}

const PAGE = 50;
/**
 * columns: { label, render(row), align, width, minWidth, nowrap }. With onOpen the last column is a button that stays in view when the table is wider than the screen; acts(row) puts more buttons before it.
 * The table fills what is left of the page and scrolls inside its card, but always shows a few rows.
 */
export function DataTable({ columns, rows, rowKey = r => r.id, onOpen, openLabel = 'Open chart', acts, empty = 'Nothing found.', loading, error, onRetry, tint, minWidth }) {
  const [shown, setShown] = useState(PAGE);
  const last = onOpen || acts;
  if (error && !rows) return <Problem text={error} onRetry={onRetry} />;
  if (!rows) return <div className="table-card">{loading ? <Spinner /> : <Empty>{empty}</Empty>}</div>;
  return (
    <>
      {error && <Problem text={error} onRetry={onRetry} />}
      <div className="table-card" style={{ minHeight: 45 + 41 * Math.min(6, rows.length) }}>
        <table className="table" style={{ minWidth }}>
          <thead><tr>
            {columns.map(c => <th key={c.label} scope="col" style={{ textAlign: c.align, width: c.width }}>{c.label}</th>)}
            {last && <th scope="col" className="stick" style={{ width: 1 }}><span className="unseen">Actions</span></th>}
          </tr></thead>
          <tbody>
            {rows.slice(0, shown).map(row => (
              <tr key={rowKey(row)} className="row module-row" style={{ background: tint?.(row) || C.card }}>
                {columns.map(c => <td key={c.label} style={{ textAlign: c.align, whiteSpace: c.nowrap ? 'nowrap' : undefined, minWidth: c.minWidth && `calc(${c.minWidth}px * var(--squeeze, 1))` }}>{c.render(row)}</td>)}
                {last && <td className="stick"><div className="row-acts">{acts?.(row)}{onOpen && <Button small onClick={() => onOpen(row)}>{typeof openLabel === 'function' ? openLabel(row) : openLabel}</Button>}</div></td>}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <Empty>{empty}</Empty>}
        {rows.length > shown && <div style={{ textAlign: 'center', padding: 14 }}><Button small onClick={() => setShown(n => n + PAGE)}>Show more ({rows.length - shown} left)</Button></div>}
      </div>
    </>
  );
}

/** Small table inside a card. dense: less room between the columns, for a table with very many of them. */
export function MiniTable({ columns, rows, rowKey = (r, i) => r.id ?? i, empty = 'Nothing recorded yet.', foot, rowStyle, dense }) {
  if (!rows?.length) return <Empty>{empty}</Empty>;
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className={dense ? 'table plain dense' : 'table plain'}>
        <thead><tr>{columns.map((c, i) => <th key={i} scope="col" style={{ textAlign: c.align, width: c.width }}>{c.label}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => <tr key={rowKey(row, i)} style={rowStyle?.(row)}>{columns.map((c, j) => <td key={j} style={{ textAlign: c.align, whiteSpace: c.nowrap ? 'nowrap' : undefined }}>{c.render(row)}</td>)}</tr>)}</tbody>
        {foot && <tfoot>{foot}</tfoot>}
      </table>
    </div>
  );
}

export function PatientCell({ patient, name, detail }) {
  return (
    <div style={{ minWidth: 112 }}>
      <strong style={{ display: 'block' }}>{name ?? personName(patient)}</strong>
      <span className="second">{detail ?? ageSex(patient)}</span>
    </div>
  );
}
export const Two = ({ top, bottom, mono }) => (
  <div style={{ minWidth: 0 }}><div style={{ whiteSpace: mono ? 'nowrap' : undefined }}>{top || '—'}</div>{bottom && <span className="second">{bottom}</span>}</div>
);
/** A number that belongs to a record: MRN, bill, sample. It never breaks over two lines. */
export const Num = ({ children }) => <span style={{ whiteSpace: 'nowrap' }}>{children}</span>;

// ─── One record ──────────────────────────────────────────────────────────────

export const Chip = ({ tone, icon: Icon, children }) => <span className={`chip ${tone ? CHIP[tone] : 'plain'}`}>{Icon && <Icon size={15} />}{children}</span>;

/** After the name of a section: a check mark when it is done, a word or a number in amber when something is open, a plain number for how many there are. */
const Mark = ({ flag, count }) => (flag === true ? <Check size={17} strokeWidth={2.4} className="tab-done" aria-label="done" /> : flag ? <span className="count open">{flag}</span> : count ? <span className="count">{count}</span> : null);

/** The tabs of a record. Sections with the same tab share one; it says what is open in any of them, and it is done when all are done. */
function tabsOf(sections) {
  const names = [...new Set(sections.map(s => s.tab ?? s.label))];
  return names.map(label => {
    const list = sections.filter(s => (s.tab ?? s.label) === label);
    const flag = list.find(s => s.flag && s.flag !== true)?.flag ?? (list.some(s => s.flag) && list.every(s => s.flag || s.optional));
    return { key: list[0].key, label, list, mark: <Mark flag={flag} count={list.length === 1 && list[0].count} /> };
  });
}

/**
 * The chart of one record: the patient in the white header with the tabs at its lower edge, the chosen section below over the whole width.
 * sections: { key, label, tab, flag, count, optional, hidden }. Sections with the same tab stand together: the tab shows them as a row of buttons above the work.
 * flag marks what is done (true) or open (a number or word), count is only a number.
 * facts: [label, value] pairs under the name. Once the header is scrolled away, a narrow bar keeps the patient and the tabs in view.
 * unsaved: the page itself holds something that is not saved, so leaving asks first.
 */
export function RecordShell({ backLabel, onBack, patient, name, short, about, chips, facts = [], actions, banner, sections, section, onSection, unsaved, loading, error, onRetry, children }) {
  const drafts = useRef({});
  const box = useRef(null);
  const head = useRef(null);
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);
  const edge = () => head.current.offsetHeight - BAR;
  // A new section starts at its top; the header only moves when it is out of view already
  useEffect(() => { if (box.current.scrollTop > edge()) box.current.scrollTo(0, edge()); }, [section]);

  const title = name ?? (patient && personName(patient));
  // Only when the record is there it is known which sections it has and what they are called
  const visible = title && !loading ? (sections || []).filter(x => !x.hidden) : [];
  // An old link, or a section this record does not have: the first section instead of an empty page
  const lost = visible.length > 0 && !visible.some(x => x.key === section);
  useEffect(() => { if (lost) onSection(visible[0].key); });
  const tabs = tabsOf(visible), tab = tabs.find(t => t.list.some(x => x.key === section));
  const leave = () => (unsaved || Object.keys(drafts.current).length ? setLeaving(true) : onBack());
  const face = short ?? (patient && initials(patient));
  const lines = [patient && ['Age', ageSexLong(patient)], ...facts, patient?.bloodGroup && ['Blood group', patient.bloodGroup], patient && ['MRN', mrnOf(patient)]].filter(Boolean).filter(([, value]) => value);

  return (
    <Drafts.Provider value={drafts}>
      <div ref={box} className={gone ? 'record gone' : 'record'} onScroll={() => setGone(box.current.scrollTop > edge())}>
        <header ref={head} className="page-head record-head">
          <div className="record-back"><button type="button" className="link" onClick={leave}><ArrowLeft size={16} strokeWidth={2} />{backLabel}</button>{about}</div>
          {title && (
            <>
              <div className="ident">
                <span className="ident-face" aria-hidden="true">{face}</span>
                <h1>{title}</h1>
                <div className="ident-acts">{actions}</div>
                <div className="ident-tags">{chips}</div>
              </div>
              <dl className="facts">{lines.map(([label, value]) => <div key={label} className={`fact${String(value).length > 26 ? ' long' : ''}`}><dt>{label}</dt><dd title={String(value).length > 26 ? value : undefined}>{value}</dd></div>)}</dl>
            </>
          )}
          {!title && <div className="ident-acts" style={{ paddingBottom: 16 }}>{actions}</div>}
          {banner && <div className="record-banner">{banner}</div>}
        </header>
        <div className="record-slim">
          {gone && title && (
            <div>
              <button type="button" className="close" aria-label={backLabel} title={backLabel} onClick={leave} style={{ margin: '0 0 0 -8px' }}><ArrowLeft size={18} /></button>
              <span className="face" aria-hidden="true">{face}</span>
              <strong>{title}</strong>
              <span style={{ color: C.mut, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{lines.map(([, value]) => value).join('  ·  ')}</span>
            </div>
          )}
        </div>
        {tab && <div className="record-tabs"><TabList label="Sections" items={tabs} value={tab.key} onChange={onSection} /></div>}
        <div className="record-body">
          {tab?.list.length > 1 && <TabList label={tab.label} look="pill" items={tab.list.map(x => ({ key: x.key, label: x.label, mark: <Mark flag={x.flag} count={x.count} /> }))} value={section} onChange={onSection} />}
          {error && <Problem text={error} onRetry={onRetry} />}
          {loading ? <Spinner /> : children}
        </div>
      </div>
      {leaving && (
        <Modal title="Leave without saving?" width={460} onClose={() => setLeaving(false)}
          footer={<><Button onClick={() => setLeaving(false)}>Stay here</Button><Button tone="danger" onClick={onBack}>Leave without saving</Button></>}>
          <p style={{ margin: 0 }}>You have typed something in this record that is not saved yet. If you leave now, it is lost.</p>
        </Modal>
      )}
    </Drafts.Provider>
  );
}
const BAR = 54;  // height of the narrow bar, as in index.css

export function Card({ title, sub, icon: Icon, action, children, style, className = '' }) {
  return (
    <section className={`card card-pad ${className}`} style={style}>
      {(title || action) && (
        <div className="card-head" style={{ marginBottom: children ? 14 : 0 }}>
          <div style={{ minWidth: 0 }}>
            <h3 className={Icon ? 'key' : undefined}>{Icon && <Icon size={19} style={{ color: C.brand }} />}{title}</h3>
            {sub && <p style={{ ...S.sub, marginTop: 2 }}>{sub}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
/** A card that opens on a click: for lists of visits, stays and reports with a lot of text. */
export function Fold({ title, sub, badges, first, children }) {
  const [open, setOpen] = useState(!!first);
  return (
    <section className="card">
      <button type="button" aria-expanded={open} className="fold" onClick={() => setOpen(!open)}>
        <ChevronRight size={18} style={{ color: C.mut, transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .15s' }} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <strong style={{ display: 'block' }}>{title}</strong>
          {sub && <span className="second">{sub}</span>}
        </span>
        {badges}
      </button>
      {open && <div style={{ borderTop: `1px solid ${C.line}`, padding: '16px 22px 20px' }}>{children}</div>}
    </section>
  );
}
/** Cards under each other, or next to each other when columns is given. */
export function Stack({ columns = 1, gap = 18, side, children, style }) {
  const box = useRef(null);
  // Two columns beside each other end on one line when there is little between them. A large rest stays free.
  const level = useCallback(() => {
    const el = box.current;
    if (!el || !side) return;
    el.classList.remove('level');
    const [a, b, more] = el.children;
    el.classList.toggle('level', !!b && !more && a.offsetTop === b.offsetTop && Math.abs(a.offsetHeight - b.offsetHeight) <= 96);
  }, [side]);
  useLayoutEffect(level);
  useEffect(() => { window.addEventListener('resize', level); return () => window.removeEventListener('resize', level); }, [level]);
  return <div ref={box} className={side ? 'module-stack side' : 'module-stack'} style={{ ...grid(columns, gap), alignItems: columns === 2 ? 'stretch' : 'start', ...style }}>{children}</div>;
}

/** The key figures of a page in one card. items: { label, value, sub, tone } */
export function Kpis({ items }) {
  return (
    <section className="card cells" style={{ '--n': items.length, marginBottom: 18 }}>
      {items.map(({ label, value, sub, tone }) => (
        <div key={label} className="cell">
          <div className="cell-name">{label}</div>
          <div className="cell-value" style={{ color: tone ? TONES[tone].text : undefined }}>{value}</div>
          {sub && <div className="cell-name">{sub}</div>}
        </div>
      ))}
    </section>
  );
}

/** One line of a to-do list: what, and why now. tone: red, orange or blue. children: the button that leads there. */
export function Todo({ tone, icon: Icon, what, why, children }) {
  return (
    <div className="todo">
      <span className={`sign ${{ red: 'red', orange: 'amb' }[tone] ?? ''}`}><Icon size={20} /></span>
      <span style={{ flex: 1, minWidth: 0 }}><strong>{what}</strong><span style={{ color: C.mut }}>{why}</span></span>
      {children}
    </div>
  );
}

/** How much of a limit is used: amber from 80%, red when nothing is left. */
export function Meter({ value, max, text = 'used', width = 120 }) {
  const share = Number(max) > 0 ? Number(value || 0) / Number(max) : 0;
  return (
    <div style={{ width, maxWidth: '100%' }}>
      <div aria-hidden="true" className="bar"><span style={{ width: `${Math.min(100, share * 100)}%`, background: share >= 1 ? C.bad : share >= 0.8 ? C.warn : 'var(--c1)' }} /></div>
      <div style={{ fontSize: 13, color: share >= 1 ? C.red : C.mut, fontWeight: share >= 1 ? 600 : 400, marginTop: 4 }}>{Math.round(share * 100)}% {text}</div>
    </div>
  );
}

/** items: [label, value] pairs; empty ones are left out. columns is the most there can be: fewer appear where one would get narrower than least. */
export function Facts({ items, columns = 2, least = 105, keepEmpty }) {
  const shown = items.filter(Boolean).filter(([, value]) => keepEmpty || !(value === null || value === undefined || value === false || value === '' || value === '—'));
  if (!shown.length) return <Empty>Nothing recorded yet.</Empty>;
  return (
    <dl style={{ ...grid(fit(columns, least, 20), '12px 20px'), margin: 0 }}>
      {shown.map(([label, value, wide]) => (
        <div key={label} style={{ gridColumn: wide ? '1 / -1' : undefined, minWidth: 0 }}>
          <dt style={{ color: C.mut, fontSize: 14 }}>{label}</dt>
          <dd style={{ margin: 0, fontWeight: 500, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Steps of the record with Done or Pending and a button to the section where the step is done. */
export function WorkflowCard({ title = 'Workflow status', steps }) {
  const next = steps.findIndex(s => !s.done && !s.optional);
  return (
    <Card title={title}>
      {steps.map((step, i) => (
        <div key={step.label} style={{ display: 'flex', alignItems: 'center', gap: 13, padding: '9px 0', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
          <span className={step.done ? 'step done' : i === next ? 'step on' : 'step'}>{step.done ? <Check size={15} strokeWidth={2.6} /> : i + 1}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong style={{ display: 'block', lineHeight: 1.35 }}>{step.label}</strong>
            {step.detail && <span className="second">{step.detail}</span>}
          </div>
          {step.done ? <span className="step-word"><Badge tone="green">Done</Badge></span> : step.problem ? <Badge tone="red">Blocked</Badge> : i === next ? <Badge tone="blue">Next</Badge> : <span className="step-word"><Badge>{step.optional ? 'Optional' : 'Pending'}</Badge></span>}
          {step.go && <Button small onClick={step.go} aria-label={`Go to ${step.label}`}>Go <ChevronRight size={15} /></Button>}
        </div>
      ))}
    </Card>
  );
}

/** Horizontal progress of a process: steps { key, label, done }. */
export function StepBar({ steps, compact }) {
  const current = steps.findIndex(s => !s.done);
  return (
    <ol style={{ display: 'flex', listStyle: 'none', margin: 0, padding: 0, width: '100%' }}>
      {steps.map((s, i) => {
        const on = i === current;
        return (
          <li key={s.key} title={`${s.label}: ${s.done ? 'done' : on ? 'next' : 'pending'}`} style={{ flex: 1, minWidth: compact ? 16 : 60 }}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <span className={`step${s.done ? ' done' : on ? ' on' : ''}${compact ? ' tiny' : ''}`}>{s.done ? <Check size={compact ? 10 : 15} strokeWidth={compact ? 3.4 : 2.6} /> : !compact && i + 1}</span>
              {i < steps.length - 1 && <span style={{ flex: 1, height: 2, background: s.done ? 'var(--zone)' : C.line }} />}
            </div>
            {!compact && <div style={{ fontSize: 14, marginTop: 5, color: s.done || on ? C.ink : C.mut, fontWeight: on ? 600 : 400, paddingRight: 8, lineHeight: 1.35 }}>{s.label}</div>}
          </li>
        );
      })}
    </ol>
  );
}

export function Activity({ entries }) {
  if (!entries?.length) return <Empty>No activity yet.</Empty>;
  return (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {entries.map((e, i) => (
        <li key={e.id ?? i} style={{ display: 'flex', gap: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 12, flex: 'none' }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: i === 0 ? 'var(--c1)' : C.axis, marginTop: 6, flex: 'none' }} />
            {i < entries.length - 1 && <span style={{ width: 2, flex: 1, background: C.line, marginTop: 4 }} />}
          </div>
          <div style={{ paddingBottom: 16, minWidth: 0 }}>
            <strong style={{ display: 'block' }}>{e.action}</strong>
            {e.details && <div style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{e.details}</div>}
            <span className="second">{[e.performedBy, fmtDateTime(e.performedAt)].filter(Boolean).join(' · ')}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** A document as it will be printed: always black on white. */
export function Paper({ doc }) {
  const [height, setHeight] = useState(600);
  return <iframe title={doc.title} srcDoc={paper(doc)} onLoad={e => setHeight(e.target.contentDocument.documentElement.scrollHeight)} style={{ display: 'block', width: '100%', height, border: 0, borderRadius: 12, background: '#fff' }} />;
}

// ─── Dialog ──────────────────────────────────────────────────────────────────

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]';

export function Modal({ title, sub, width = 600, onClose, footer, children }) {
  const box = useRef(null);
  const titleId = useId();
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    const before = document.activeElement;
    (box.current.querySelector('input, select, textarea') || box.current).focus();
    const onKey = e => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); }
      if (e.key !== 'Tab') return;
      const all = [...box.current.querySelectorAll(FOCUSABLE)];
      const first = all[0], last = all[all.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); before?.focus?.(); };
  }, []);

  return (
    <div className="veil">
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="dialog" style={{ width }}>
        <div className="dialog-head">
          <div style={{ flex: 1 }}>
            <h3 id={titleId}>{title}</h3>
            {sub && <p>{sub}</p>}
          </div>
          <button type="button" className="close" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </div>
        <div className="dialog-body">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </div>
  );
}
