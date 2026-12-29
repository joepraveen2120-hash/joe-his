import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, ChevronRight, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { C, S, TONES, grid } from './theme';
import { Drafts, Notify } from './hooks';
import { ageSex, fmtDateTime, initials, personName } from './format';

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

  const tone = message?.type === 'error' ? TONES.red : TONES.green;
  return (
    <Notify.Provider value={notify}>
      <div style={S.page}>
        <style>{'@keyframes module-spin{to{transform:rotate(360deg)}} .module-row:hover td{background:#f8fafc} .module-stack>*{margin-bottom:0!important}'}</style>
        <div aria-live="polite" style={{ position: 'fixed', top: 66, left: '50%', transform: 'translateX(-50%)', zIndex: 3000, maxWidth: 'min(720px, 80vw)' }}>
          {message && (
            <div role={message.type === 'error' ? 'alert' : 'status'} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 14px', borderRadius: 10, fontSize: 13, fontWeight: 600, lineHeight: 1.45,
              background: tone.bg, color: tone.text, border: `1px solid ${tone.border}`, boxShadow: '0 8px 24px rgba(15,23,42,0.14)' }}>
              {message.type === 'error' ? <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} /> : <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />}
              <span>{message.text}</span>
              <button type="button" aria-label="Close message" onClick={() => setMessage(null)} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0, display: 'flex', marginTop: 1 }}><X size={15} /></button>
            </div>
          )}
        </div>
        {children}
      </div>
    </Notify.Provider>
  );
}

const BUTTON = {
  primary: { background: C.navy, border: `1px solid ${C.navy}`, color: C.white },
  save:    { background: C.teal, border: `1px solid ${C.teal}`, color: C.white },
  danger:  { background: C.white, border: '1px solid #fecaca', color: C.red },
  plain:   { background: C.white, border: `1px solid ${C.line}`, color: C.label },
  soft:    { background: C.soft, border: `1px solid ${C.line}`, color: C.label },
  link:    { background: 'none', border: '1px solid transparent', color: C.navy, padding: 0 },
};

export function Button({ tone = 'plain', small, icon: Icon, busy, disabled, type = 'button', children, style, ...rest }) {
  const off = disabled || busy;
  return (
    <button type={type} disabled={off} {...rest} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, whiteSpace: 'nowrap', borderRadius: 8, fontWeight: 600,
      fontFamily: 'inherit', fontSize: small ? 12 : 13, padding: small ? '5px 11px' : '8px 16px', cursor: off ? 'not-allowed' : 'pointer', opacity: off ? 0.55 : 1, ...BUTTON[tone], ...style }}>
      {busy ? <Loader2 size={14} style={{ animation: 'module-spin 0.8s linear infinite' }} /> : Icon && <Icon size={small ? 13 : 14} />}
      {children}
    </button>
  );
}

export function Badge({ tone = 'gray', children, title }) {
  const t = TONES[tone] || TONES.gray;
  return <span title={title} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 9px', borderRadius: 99, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap', background: t.bg, color: t.text, border: `1px solid ${t.border}` }}>{children}</span>;
}

export function Spinner({ text = 'Loading…' }) {
  return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 48, color: C.sub, fontSize: 13 }}><Loader2 size={18} style={{ animation: 'module-spin 0.8s linear infinite' }} />{text}</div>;
}
export function Empty({ children, action }) {
  return <div style={{ textAlign: 'center', color: C.sub, padding: '32px 16px', fontSize: 13, lineHeight: 1.6 }}>{children}{action && <div style={{ marginTop: 12 }}>{action}</div>}</div>;
}
export function Problem({ text, onRetry }) {
  return (
    <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderRadius: 10, background: TONES.red.bg, border: `1px solid ${TONES.red.border}`, color: C.red, fontSize: 13, marginBottom: 12 }}>
      <AlertTriangle size={16} style={{ flexShrink: 0 }} /><span style={{ flex: 1 }}>{text}</span>{onRetry && <Button small onClick={onRetry}>Try again</Button>}
    </div>
  );
}
/** A short explanation of what to do or why something is not possible now. */
export function Note({ tone = 'blue', icon: Icon = AlertTriangle, children, style }) {
  const t = TONES[tone];
  return <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 14px', borderRadius: 8, background: t.bg, border: `1px solid ${t.border}`, color: t.text, fontSize: 13, lineHeight: 1.5, marginBottom: 12, ...style }}><Icon size={15} style={{ flexShrink: 0, marginTop: 2 }} /><div style={{ minWidth: 0, flex: 1 }}>{children}</div></div>;
}

// ─── Lists ───────────────────────────────────────────────────────────────────

export function ListHeader({ title, sub, search, onSearch, placeholder = 'Search patient, MRN…', children, onRefresh, loading }) {
  return (
    <div style={S.header}>
      <div style={{ flex: 1, minWidth: 150 }}>
        <h2 style={S.title}>{title}</h2>
        <p style={S.sub}>{sub}</p>
      </div>
      {onSearch && <SearchBox value={search} onChange={onSearch} placeholder={placeholder} />}
      {children}
      {onRefresh && <Button tone="soft" icon={RefreshCw} busy={loading} onClick={onRefresh}>Refresh</Button>}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder, width = 300 }) {
  return (
    <div style={{ position: 'relative', width, flexShrink: 1, minWidth: 140 }}>
      <Search size={13} color={C.faint} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
      <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} style={{ ...S.input, paddingLeft: 32 }} />
    </div>
  );
}

/** A row of tabs with counts; children (filters) sit on the right. */
export function Tabs({ tabs, value, onChange, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 20px 0', flexShrink: 0, flexWrap: 'wrap' }}>
      <div role="tablist" style={{ display: 'flex', gap: 2, background: C.line, borderRadius: 9, padding: 3 }}>
        {tabs.filter(t => !t.hidden).map(t => {
          const on = t.key === value;
          return (
            <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => onChange(t.key)}
              style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 14px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', whiteSpace: 'nowrap',
                background: on ? C.white : 'transparent', color: on ? C.navy : C.sub, boxShadow: on ? '0 1px 3px rgba(0,0,0,0.1)' : 'none' }}>
              {t.label}
              {t.count > 0 && <span style={{ fontSize: 11, fontWeight: 700, padding: '0 6px', borderRadius: 99, lineHeight: '17px', background: t.alert ? '#fee2e2' : on ? '#dbeafe' : '#f1f5f9', color: t.alert ? C.red : on ? C.navy : C.sub }}>{t.count}</span>}
            </button>
          );
        })}
      </div>
      <div style={{ flex: 1 }} />
      {children}
    </div>
  );
}

export function Pick({ label, value, onChange, options, all = 'All', width = 190 }) {
  return (
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)} style={{ ...S.select, width, backgroundColor: C.white }}>
      {all && <option value="">{all}</option>}
      {options.map(o => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
    </select>
  );
}

export function DateRange({ from, to, onChange }) {
  const box = { ...S.input, width: 140, background: C.white };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: C.sub, fontSize: 12 }}>
      <input type="date" aria-label="From date" value={from} max={to || undefined} onChange={e => e.target.value && onChange(e.target.value, to)} style={box} />to
      <input type="date" aria-label="To date" value={to} min={from || undefined} onChange={e => e.target.value && onChange(from, e.target.value)} style={box} />
    </div>
  );
}

/** Number cards above a list. A card with onClick works as a filter. */
export function StatStrip({ items }) {
  return (
    <div style={{ ...grid(items.length), padding: '12px 20px', flexShrink: 0 }}>
      {items.map(({ label, value, icon: Icon, tone = 'blue', onClick, active, hint }) => {
        const t = TONES[tone];
        const Tag = onClick ? 'button' : 'div';
        return (
          <Tag key={label} title={hint} {...(onClick ? { type: 'button', onClick, 'aria-pressed': !!active } : {})}
            style={{ display: 'flex', alignItems: 'center', gap: 12, background: C.white, borderRadius: 10, padding: '12px 16px', textAlign: 'left', fontFamily: 'inherit', minWidth: 0,
              border: `1px solid ${active ? t.text : C.line}`, boxShadow: active ? `0 0 0 1px ${t.text}` : '0 1px 3px rgba(0,0,0,0.04)', cursor: onClick ? 'pointer' : 'default' }}>
            {Icon && <span style={{ width: 40, height: 40, borderRadius: 8, background: t.bg, color: t.text, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon size={19} /></span>}
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'block', color: C.ink, fontSize: 21, fontWeight: 700, lineHeight: 1.15, whiteSpace: 'nowrap' }}>{value}</span>
              <span style={{ display: 'block', color: C.sub, fontSize: 11, marginTop: 2, lineHeight: 1.3 }}>{label}</span>
            </span>
          </Tag>
        );
      })}
    </div>
  );
}

const PAGE = 50;
// The button to open a row stays in view when the table is wider than the screen.
const STICKY = { position: 'sticky', right: 0, background: 'inherit', boxShadow: '-6px 0 6px -6px rgba(15,23,42,0.12)' };
/** columns: { label, render(row), align, width, minWidth, nowrap }. With onOpen the last column is a button. */
export function DataTable({ columns, rows, rowKey = r => r.id, onOpen, openLabel = 'Open Chart', empty = 'Nothing found.', loading, error, onRetry, tint, minWidth }) {
  const [shown, setShown] = useState(PAGE);
  if (error && !rows) return <Problem text={error} onRetry={onRetry} />;
  if (!rows) return <div style={S.tableWrap}>{loading ? <Spinner /> : <Empty>{empty}</Empty>}</div>;
  return (
    <>
      {error && <Problem text={error} onRetry={onRetry} />}
      <div style={S.tableWrap}>
        <table style={{ ...S.table, minWidth }}>
          <thead><tr>
            {columns.map(c => <th key={c.label} scope="col" style={{ ...S.th, textAlign: c.align || 'left', width: c.width }}>{c.label}</th>)}
            {onOpen && <th scope="col" style={{ ...S.th, ...STICKY, background: C.field, width: 1 }}><span style={HIDDEN}>Open</span></th>}
          </tr></thead>
          <tbody>
            {rows.slice(0, shown).map(row => (
              <tr key={rowKey(row)} className="module-row" style={{ background: tint?.(row) || C.white }}>
                {columns.map(c => <td key={c.label} style={{ ...S.td, textAlign: c.align || 'left', whiteSpace: c.nowrap ? 'nowrap' : undefined, minWidth: c.minWidth }}>{c.render(row)}</td>)}
                {onOpen && <td style={{ ...S.td, ...STICKY, textAlign: 'right' }}><Button small tone="soft" onClick={() => onOpen(row)}>{typeof openLabel === 'function' ? openLabel(row) : openLabel}</Button></td>}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <Empty>{empty}</Empty>}
        {rows.length > shown && <div style={{ textAlign: 'center', padding: 12 }}><Button small onClick={() => setShown(n => n + PAGE)}>Show more ({rows.length - shown} left)</Button></div>}
      </div>
    </>
  );
}
const HIDDEN = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' };

/** Small table inside a card. */
export function MiniTable({ columns, rows, rowKey = (r, i) => r.id ?? i, empty = 'Nothing recorded yet.', foot, rowStyle }) {
  if (!rows?.length) return <Empty>{empty}</Empty>;
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={S.table}>
        <thead><tr>{columns.map((c, i) => <th key={i} scope="col" style={{ ...S.th, padding: '8px 10px', textTransform: 'none', letterSpacing: 0, textAlign: c.align || 'left', width: c.width }}>{c.label}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => <tr key={rowKey(row, i)} style={rowStyle?.(row)}>{columns.map((c, j) => <td key={j} style={{ ...S.td, padding: '8px 10px', textAlign: c.align || 'left', whiteSpace: c.nowrap ? 'nowrap' : undefined }}>{c.render(row)}</td>)}</tr>)}</tbody>
        {foot && <tfoot>{foot}</tfoot>}
      </table>
    </div>
  );
}

export function PatientCell({ patient, name, detail }) {
  return (
    <div style={{ minWidth: 120 }}>
      <div style={{ fontWeight: 600, color: C.ink }}>{name ?? personName(patient)}</div>
      <div style={{ fontSize: 11, color: C.sub, marginTop: 1 }}>{detail ?? ageSex(patient)}</div>
    </div>
  );
}
export const Two = ({ top, bottom, mono }) => (
  <div style={{ minWidth: 0 }}><div style={mono ? S.number : { color: C.text }}>{top || '—'}</div>{bottom && <div style={{ fontSize: 11, color: C.sub, marginTop: 1 }}>{bottom}</div>}</div>
);
export const Num = ({ children }) => <span style={S.number}>{children}</span>;

// ─── One record ──────────────────────────────────────────────────────────────

export const Chip = ({ tone, mono, children }) => {
  const t = tone ? TONES[tone] : { bg: C.soft, text: C.label, border: C.soft };
  return <span style={{ background: t.bg, color: t.text, border: `1px solid ${t.border}`, borderRadius: 6, padding: '2px 8px', fontSize: 11, whiteSpace: 'nowrap', fontWeight: tone ? 700 : 500, fontFamily: mono ? S.number.fontFamily : undefined }}>{children}</span>;
};

/**
 * The chart of one record: banner with the patient, list of sections on the left, the chosen section on the right.
 * sections: { key, label, icon, group, flag, count, hidden }. flag marks what is done (true) or open (a number or word), count is only a number.
 */
export function RecordShell({ backLabel, onBack, patient, chips, right, actions, banner, sections, section, onSection, loading, error, onRetry, children }) {
  const drafts = useRef({});
  const content = useRef(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { content.current?.scrollTo(0, 0); }, [section]);

  const visible = sections.filter(x => !x.hidden);
  const groups = [...new Set(visible.map(x => x.group))];
  const leave = () => (Object.keys(drafts.current).length ? setLeaving(true) : onBack());

  return (
    <Drafts.Provider value={drafts}>
      <div style={{ background: C.white, borderBottom: `1px solid ${C.line}`, padding: '11px 24px', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 16 }}>
        <button type="button" onClick={leave} style={{ background: 'none', border: 'none', color: C.navy, cursor: 'pointer', fontSize: 13, padding: 0, display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', fontFamily: 'inherit' }}><ArrowLeft size={14} /> {backLabel}</button>
        <div style={{ width: 1, height: 36, background: C.line, flexShrink: 0 }} />
        {patient && (
          <>
            <div aria-hidden="true" style={{ width: 44, height: 44, borderRadius: '50%', background: '#dbeafe', color: C.navy, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 700, flexShrink: 0 }}>{initials(patient)}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: C.ink, fontSize: 17, fontWeight: 700, lineHeight: 1.2, marginBottom: 5 }}>{personName(patient)}</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <Chip mono tone="blue">{patient.mrn}</Chip>
                <Chip>{ageSex(patient)}</Chip>
                {patient.bloodGroup && <Chip>{patient.bloodGroup}</Chip>}
                {chips}
              </div>
            </div>
          </>
        )}
        {!patient && <div style={{ flex: 1 }} />}
        {right && <div style={{ textAlign: 'right', fontSize: 12, color: C.sub, lineHeight: 1.6, flexShrink: 0 }}>{right}</div>}
        {actions}
      </div>
      {banner}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <nav aria-label="Sections" style={{ width: 210, background: C.white, borderRight: `1px solid ${C.line}`, overflowY: 'auto', flexShrink: 0, padding: '8px 0 16px' }}>
          {groups.map(group => (
            <div key={group}>
              <div style={{ color: C.sub, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, padding: '10px 16px 4px' }}>{group}</div>
              {visible.filter(x => x.group === group).map(({ key, label, icon: Icon, flag, count }) => {
                const on = key === section;
                return (
                  <button key={key} type="button" aria-current={on ? 'page' : undefined} onClick={() => onSection(key)}
                    style={{ display: 'flex', alignItems: 'center', gap: 9, width: '100%', border: 'none', borderLeft: `3px solid ${on ? C.navy : 'transparent'}`, padding: '8px 14px 8px 13px', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit',
                      background: on ? '#eff6ff' : 'transparent', color: on ? C.navy : '#475569', fontSize: 13, fontWeight: on ? 700 : 400 }}>
                    {Icon && <Icon size={14} style={{ flexShrink: 0, opacity: on ? 1 : 0.7 }} />}
                    <span style={{ flex: 1 }}>{label}</span>
                    {flag === true ? <Check size={14} color={C.green} aria-label="done" /> : flag ? <span style={{ fontSize: 11, fontWeight: 700, padding: '0 6px', lineHeight: '17px', borderRadius: 99, background: '#fef3c7', color: '#92400e' }}>{flag}</span> : count ? <span style={{ fontSize: 11, color: C.sub }}>{count}</span> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        <div ref={content} style={{ flex: 1, overflowY: 'auto', padding: '20px 20px 88px', minWidth: 0 }}>
          {error && <Problem text={error} onRetry={onRetry} />}
          {loading ? <Spinner /> : children}
        </div>
      </div>
      {leaving && (
        <Modal title="Leave without saving?" width={420} onClose={() => setLeaving(false)}
          footer={<><Button onClick={() => setLeaving(false)}>Stay here</Button><Button tone="danger" onClick={onBack}>Leave without saving</Button></>}>
          <p style={{ margin: 0, color: C.label, fontSize: 13, lineHeight: 1.6 }}>You have typed something in this record that is not saved yet. If you leave now, it is lost.</p>
        </Modal>
      )}
    </Drafts.Provider>
  );
}

export function Card({ title, sub, icon: Icon, action, children, style }) {
  return (
    <section style={{ ...S.card, ...style }}>
      {(title || action) && (
        <div style={S.cardHead}>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ ...S.cardTitle, display: 'flex', alignItems: 'center', gap: 8 }}>{Icon && <Icon size={15} color={C.navy} />}{title}</h3>
            {sub && <p style={{ ...S.sub, marginTop: 3 }}>{sub}</p>}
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
    <section style={{ ...S.card, padding: 0 }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', background: 'none', border: 'none', padding: '12px 14px', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit' }}>
        <ChevronRight size={15} color={C.sub} style={{ flexShrink: 0, transform: open ? 'rotate(90deg)' : 'none' }} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: C.ink }}>{title}</span>
          {sub && <span style={{ display: 'block', fontSize: 12, color: C.sub, marginTop: 2 }}>{sub}</span>}
        </span>
        {badges}
      </button>
      {open && <div style={{ borderTop: `1px solid ${C.soft}`, padding: 14 }}>{children}</div>}
    </section>
  );
}
/** Cards under each other, or next to each other when columns is given. */
export const Stack = ({ columns = 1, gap = 14, children, style }) => <div className="module-stack" style={{ ...grid(columns, gap), alignItems: 'start', ...style }}>{children}</div>;

export function Kpis({ items }) {
  return (
    <div style={{ ...grid(items.length), marginBottom: 14 }}>
      {items.map(({ label, value, sub, tone }) => (
        <div key={label} style={{ ...S.card, padding: '12px 14px' }}>
          <div style={{ color: C.sub, fontSize: 11, fontWeight: 600 }}>{label}</div>
          <div style={{ color: tone ? TONES[tone].text : C.ink, fontSize: 22, fontWeight: 800, lineHeight: 1.25, marginTop: 2, whiteSpace: 'nowrap' }}>{value}</div>
          {sub && <div style={{ color: C.sub, fontSize: 11, marginTop: 1 }}>{sub}</div>}
        </div>
      ))}
    </div>
  );
}

/** How much of a limit is used: amber from 80%, red when nothing is left. */
export function Meter({ value, max, text = 'used', width = 120 }) {
  const share = Number(max) > 0 ? Number(value || 0) / Number(max) : 0;
  return (
    <div style={{ width, maxWidth: '100%' }}>
      <div aria-hidden="true" style={{ height: 6, borderRadius: 3, background: C.line, overflow: 'hidden' }}><div style={{ width: `${Math.min(100, share * 100)}%`, height: '100%', borderRadius: 3, background: share >= 1 ? C.red : share >= 0.8 ? '#d97706' : C.teal }} /></div>
      <div style={{ fontSize: 11, color: share >= 1 ? C.red : C.sub, fontWeight: share >= 1 ? 700 : 400, marginTop: 3 }}>{Math.round(share * 100)}% {text}</div>
    </div>
  );
}

/** items: [label, value] pairs; empty ones are left out. */
export function Facts({ items, columns = 2, keepEmpty }) {
  const shown = items.filter(Boolean).filter(([, value]) => keepEmpty || !(value === null || value === undefined || value === false || value === '' || value === '—'));
  if (!shown.length) return <Empty>Nothing recorded yet.</Empty>;
  return (
    <dl style={{ ...grid(columns, '10px 20px'), margin: 0 }}>
      {shown.map(([label, value, wide]) => (
        <div key={label} style={{ gridColumn: wide ? '1 / -1' : undefined, minWidth: 0 }}>
          <dt style={{ color: C.sub, fontSize: 11, marginBottom: 2 }}>{label}</dt>
          <dd style={{ margin: 0, color: C.ink, fontSize: 13, fontWeight: 500, lineHeight: 1.5, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{value ?? '—'}</dd>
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
        <div key={step.label} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderTop: i ? `1px solid ${C.soft}` : 'none' }}>
          <span style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700,
            background: step.done ? '#dcfce7' : i === next ? '#dbeafe' : C.soft, color: step.done ? C.green : i === next ? C.navy : C.sub }}>{step.done ? <Check size={13} /> : i + 1}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: C.ink }}>{step.label}</div>
            {step.detail && <div style={{ fontSize: 11, color: C.sub, marginTop: 1 }}>{step.detail}</div>}
          </div>
          <Badge tone={step.done ? 'green' : step.problem ? 'red' : i === next ? 'blue' : 'gray'}>{step.done ? 'Done' : step.problem ? 'Blocked' : i === next ? 'Next' : step.optional ? 'Optional' : 'Pending'}</Badge>
          {step.go && <Button small tone="soft" onClick={step.go} aria-label={`Go to ${step.label}`}>Go <ChevronRight size={12} /></Button>}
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
        const color = s.done ? C.green : on ? C.navy : '#cbd5e1';
        return (
          <li key={s.key} title={`${s.label}: ${s.done ? 'done' : on ? 'next' : 'pending'}`} style={{ flex: 1, minWidth: compact ? 16 : 60 }}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <span style={{ width: compact ? 14 : 22, height: compact ? 14 : 22, borderRadius: '50%', background: s.done || on ? color : C.white, border: `2px solid ${color}`, color: C.white, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{s.done ? <Check size={compact ? 9 : 12} strokeWidth={3.5} /> : !compact && <span style={{ color: on ? C.white : C.sub }}>{i + 1}</span>}</span>
              {i < steps.length - 1 && <span style={{ flex: 1, height: 2, background: s.done ? C.green : C.line }} />}
            </div>
            {!compact && <div style={{ fontSize: 11, marginTop: 5, color: s.done || on ? C.ink : C.sub, fontWeight: on ? 700 : 500, paddingRight: 8 }}>{s.label}</div>}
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
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 12, flexShrink: 0 }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: i === 0 ? C.navy : '#cbd5e1', marginTop: 4, flexShrink: 0 }} />
            {i < entries.length - 1 && <span style={{ width: 2, flex: 1, background: C.line, marginTop: 2 }} />}
          </div>
          <div style={{ paddingBottom: 16, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: C.ink }}>{e.action}</div>
            {e.details && <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.5, marginTop: 1, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{e.details}</div>}
            <div style={{ fontSize: 11, color: C.sub, marginTop: 2 }}>{[e.performedBy, fmtDateTime(e.performedAt)].filter(Boolean).join(' · ')}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

// ─── Dialog ──────────────────────────────────────────────────────────────────

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]';

export function Modal({ title, sub, width = 560, onClose, footer, children }) {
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
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} style={{ background: C.white, borderRadius: 12, width, maxWidth: '100%', maxHeight: '100%', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.25)', outline: 'none' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '16px 20px 12px', borderBottom: `1px solid ${C.soft}` }}>
          <div style={{ flex: 1 }}>
            <h3 id={titleId} style={{ margin: 0, fontSize: 15, fontWeight: 700, color: C.ink }}>{title}</h3>
            {sub && <p style={{ ...S.sub, marginTop: 3, lineHeight: 1.5 }}>{sub}</p>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.sub, padding: 2, display: 'flex' }}><X size={17} /></button>
        </div>
        <div style={{ padding: 20, overflowY: 'auto' }}>{children}</div>
        {footer && <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, padding: '12px 20px', borderTop: `1px solid ${C.soft}` }}>{footer}</div>}
      </div>
    </div>
  );
}
