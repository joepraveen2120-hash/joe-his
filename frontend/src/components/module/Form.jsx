import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { C, S, grid } from './theme';
import { Button, Modal } from './ui';
import { useDrafts } from './hooks';
import { matches } from './format';

const call = (value, values) => (typeof value === 'function' ? value(values) : value);
const blank = value => value === null || value === undefined || value === '';

/** Server values as the inputs need them: text, or true/false for checkboxes. */
function toInputs(fields, source) {
  const given = call(source) || {};
  const values = {};
  fields.forEach(f => {
    if (!f.name) return;
    const value = given[f.name] ?? f.initial;
    if (f.type === 'checkbox') values[f.name] = !!value;
    else if (blank(value)) values[f.name] = '';
    else values[f.name] = f.type === 'datetime' ? String(value).slice(0, 16) : f.type === 'date' ? String(value).slice(0, 10) : String(value);
  });
  return values;
}

/** Input text as the server needs it: numbers as numbers, empty text as null. */
function toServer(fields, values) {
  const body = {};
  fields.forEach(f => {
    if (!f.name) return;
    const value = values[f.name];
    if (f.show && !f.show(values)) body[f.name] = f.type === 'checkbox' ? false : null;
    else if (f.type === 'checkbox') body[f.name] = value;
    else if (typeof value === 'string' && value.trim() === '') body[f.name] = null;
    else body[f.name] = f.type === 'number' || f.numeric ? Number(value) : value.trim();
  });
  return body;
}

function check(fields, values) {
  const errors = {};
  fields.forEach(f => {
    if (!f.name || (f.show && !f.show(values)) || call(f.disabled, values)) return;
    const value = values[f.name];
    if (call(f.required, values) && (f.type === 'checkbox' ? !value : !String(value).trim())) {
      errors[f.name] = f.type === 'checkbox' ? 'Please confirm this' : `${f.label} is required`;
      return;
    }
    if (blank(value) || f.type === 'checkbox') return;
    const min = call(f.min, values), max = call(f.max, values);
    if (f.type === 'number') {
      const n = Number(value);
      if (Number.isNaN(n)) errors[f.name] = 'Enter a number';
      else if (!blank(min) && n < Number(min)) errors[f.name] = `Must be ${min} or more`;
      else if (!blank(max) && n > Number(max)) errors[f.name] = `Must be ${max} or less`;
    } else if (f.type === 'date' || f.type === 'datetime') {
      if (min && value < min) errors[f.name] = 'This date is too early';
      else if (max && value > max) errors[f.name] = f.type === 'datetime' ? 'This time is in the future' : 'This date is too late';
    }
    const problem = f.check?.(value, values);
    if (problem) errors[f.name] = problem;
  });
  return errors;
}

/**
 * A form described by its fields:
 * { name, label, type: text|number|select|combo|textarea|date|datetime|checkbox|heading, required, options, suggestions, min, max, step, unit, placeholder, hint, span, rows, show(values), disabled, check(value) }.
 * onSubmit(body, values) resolves to something truthy when it is saved. change(values, name) may return other values to set as well.
 * With a draftKey the typed text survives a look at another section.
 */
export default function Form({ fields, initial, onSubmit, change, submitLabel = 'Save', submitTone = 'save', submitIcon, busy, disabled, onCancel, columns = 3, draftKey, keep, note, inDialog, extra }) {
  const drafts = useDrafts();
  const id = useId();
  const form = useRef(null);
  const base = useMemo(() => toInputs(fields, initial), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [values, setValues] = useState(() => (draftKey && drafts?.current[draftKey]) || base);
  const [errors, setErrors] = useState({});

  const remember = next => {
    if (!draftKey || !drafts) return;
    if (JSON.stringify(next) === JSON.stringify(base)) delete drafts.current[draftKey];
    else drafts.current[draftKey] = next;
  };
  const set = (name, value) => {
    const next = { ...values, [name]: value };
    const more = change?.(next, name);
    if (more) Object.assign(next, more);
    setValues(next);
    remember(next);
    if (errors[name]) setErrors({ ...errors, [name]: undefined });
  };

  /** Sets several fields at once, for example from a draft. */
  const fill = more => { const next = { ...values, ...more }; setValues(next); remember(next); setErrors({}); };

  const submit = async event => {
    event.preventDefault();
    if (busy || disabled) return;
    const found = check(fields, values);
    setErrors(found);
    const first = fields.find(f => found[f.name]);
    if (first) { form.current.querySelector(`[name="${first.name}"]`)?.focus(); return; }
    const saved = await onSubmit(toServer(fields, values), values);
    if (!saved) return;
    if (draftKey && drafts) delete drafts.current[draftKey];
    if (!keep) setValues(toInputs(fields, initial));
  };
  const cancel = () => {
    if (draftKey && drafts) delete drafts.current[draftKey];
    onCancel();
  };

  return (
    <form ref={form} onSubmit={submit} noValidate>
      {note}
      <div style={{ ...grid(columns, '12px 14px'), alignItems: 'start' }}>
        {fields.map((f, i) => {
          if (f.show && !f.show(values)) return null;
          if (f.type === 'heading') return <div key={`h${i}`} style={{ gridColumn: '1 / -1', color: C.navy, fontSize: 12, fontWeight: 700, paddingTop: i ? 6 : 0, borderTop: i ? `1px solid ${C.soft}` : 'none', marginTop: i ? 2 : 0 }}>{f.label}</div>;
          return <Field key={f.name} id={`${id}-${f.name}`} field={f} value={values[f.name] ?? ''} values={values} error={errors[f.name]} disabled={disabled || call(f.disabled, values)} onChange={v => set(f.name, v)} columns={columns} />;
        })}
      </div>
      {typeof extra === 'function' ? extra(values, fill) : extra}
      {!disabled && (
        <div style={{ display: 'flex', justifyContent: inDialog ? 'flex-end' : 'flex-start', gap: 10, marginTop: 16 }}>
          {inDialog && onCancel && <Button onClick={cancel}>Cancel</Button>}
          <Button type="submit" tone={submitTone} icon={submitIcon} busy={busy}>{call(submitLabel, values)}</Button>
          {!inDialog && onCancel && <Button onClick={cancel}>Cancel</Button>}
        </div>
      )}
    </form>
  );
}

function Field({ id, field: f, value, values, error, disabled, onChange, columns }) {
  const hint = call(f.hint, values);
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  const common = { id, name: f.name, disabled, 'aria-invalid': !!error || undefined, 'aria-describedby': describedBy };
  const box = { ...S.input, border: `1px solid ${error ? '#f87171' : C.line}`, ...(disabled ? { color: C.sub, cursor: 'not-allowed' } : {}) };
  const wide = f.span === 'all' || (f.type === 'textarea' && !f.span) ? '1 / -1' : f.span ? `span ${Math.min(f.span, typeof columns === 'number' ? columns : f.span)}` : undefined;
  const required = call(f.required, values);

  const messages = (
    <>
      {error && <div id={`${id}-error`} style={{ color: C.red, fontSize: 11, fontWeight: 600, marginTop: 4 }}>{error}</div>}
      {hint && <div id={`${id}-hint`} style={{ color: C.sub, fontSize: 11, marginTop: 4, lineHeight: 1.4 }}>{hint}</div>}
    </>
  );

  if (f.type === 'checkbox') return (
    <div style={{ gridColumn: wide, alignSelf: 'center' }}>
      <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, fontSize: 13, color: C.text, cursor: disabled ? 'not-allowed' : 'pointer', lineHeight: 1.45 }}>
        <input {...common} type="checkbox" checked={!!value} onChange={e => onChange(e.target.checked)} style={{ marginTop: 2, width: 15, height: 15, flexShrink: 0, accentColor: C.navy }} />{f.label}{required && <Star />}
      </label>
      {messages}
    </div>
  );

  let input;
  if (f.type === 'select') {
    const list = (call(f.options, values) || []).map(o => (typeof o === 'object' ? o : { value: o, label: o }));
    const known = value === '' || list.some(o => String(o.value) === String(value));
    input = (
      <select {...common} value={value} onChange={e => onChange(e.target.value)} style={{ ...S.select, border: box.border, ...(disabled ? { color: C.sub, cursor: 'not-allowed' } : {}) }}>
        <option value="">{f.placeholder || 'Select…'}</option>
        {!known && <option value={value}>{value}</option>}
        {list.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  } else if (f.type === 'combo') {
    input = <Combo common={common} box={box} value={value} options={call(f.options, values) || []} placeholder={f.placeholder} onChange={onChange} />;
  } else if (f.type === 'textarea') {
    input = <textarea {...common} rows={f.rows || 3} value={value} placeholder={f.placeholder} maxLength={f.maxLength} onChange={e => onChange(e.target.value)} style={{ ...box, resize: 'vertical', lineHeight: 1.6 }} />;
  } else {
    const list = call(f.suggestions, values);
    input = (
      <div style={{ position: 'relative' }}>
        <input {...common} type={f.type === 'datetime' ? 'datetime-local' : f.type || 'text'} value={value} placeholder={f.placeholder} maxLength={f.maxLength}
          min={call(f.min, values)} max={call(f.max, values)} step={f.type === 'number' ? f.step || 'any' : undefined} inputMode={f.type === 'number' ? 'decimal' : undefined}
          list={list?.length ? `${id}-list` : undefined} autoComplete="off" onWheel={f.type === 'number' ? e => e.currentTarget.blur() : undefined}
          onChange={e => onChange(e.target.value)} style={{ ...box, paddingRight: f.unit ? 12 + f.unit.length * 7 : box.padding ? 11 : undefined }} />
        {f.unit && <span aria-hidden="true" style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 11, color: C.sub, pointerEvents: 'none' }}>{f.unit}</span>}
        {list?.length > 0 && <datalist id={`${id}-list`}>{list.map(x => (typeof x === 'object' ? <option key={x.value} value={x.value}>{x.label}</option> : <option key={x} value={x} />))}</datalist>}
      </div>
    );
  }
  return (
    <div style={{ gridColumn: wide, minWidth: 0 }}>
      <label htmlFor={id} style={S.label}>{f.label}{required && <Star />}</label>
      {input}
      {messages}
    </div>
  );
}

/** A long list to type into: patients, services. options: { value, label, detail }. */
function Combo({ common, box, value, options, placeholder, onChange }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(null);  // what is being typed; null shows the chosen entry
  const [active, setActive] = useState(0);
  const [spot, setSpot] = useState(null);
  const input = useRef(null);
  const listId = useId();
  const chosen = options.find(o => String(o.value) === String(value));
  const found = useMemo(() => (text ? options.filter(o => matches(text, o.label, o.detail)) : options), [options, text]);
  const list = found.slice(0, 50);

  // Placed on the page itself, so a dialog or a scrolling card cannot cut it off.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const r = input.current.getBoundingClientRect(), below = window.innerHeight - r.bottom;
      setSpot({ left: r.left, width: r.width, ...(below > 260 || below > r.top ? { top: r.bottom + 4, maxHeight: Math.min(280, below - 12) } : { bottom: window.innerHeight - r.top + 4, maxHeight: Math.min(280, r.top - 12) }) });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [open]);

  const pick = o => { onChange(String(o.value)); setText(null); setOpen(false); };
  const onKeyDown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return setOpen(true);
      const next = Math.max(0, Math.min(list.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1)));
      setActive(next);
      document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && open && list[active]) { e.preventDefault(); pick(list[active]); }
    else if (e.key === 'Escape' && open) { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); setOpen(false); setText(null); }
    return undefined;
  };

  return (
    <>
      <input {...common} ref={input} type="text" role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={open && list[active] ? `${listId}-${active}` : undefined} autoComplete="off"
        value={text ?? chosen?.label ?? ''} placeholder={placeholder || 'Type to search…'} style={box} onFocus={e => { e.target.select(); setOpen(true); setActive(0); }} onClick={() => setOpen(true)} onBlur={() => { setOpen(false); setText(null); }}
        onChange={e => { setText(e.target.value); setActive(0); setOpen(true); if (value) onChange(''); }} onKeyDown={onKeyDown} />
      {open && spot && (
        <ul id={listId} role="listbox" onMouseDown={e => e.preventDefault()} style={{ position: 'fixed', ...spot, overflowY: 'auto', zIndex: 2500, margin: 0, padding: 4, listStyle: 'none', background: C.white, border: `1px solid ${C.line}`, borderRadius: 8, boxShadow: '0 10px 30px rgba(15,23,42,0.16)' }}>
          {list.map((o, i) => (
            <li key={o.value} id={`${listId}-${i}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => pick(o)} style={{ padding: '6px 10px', borderRadius: 6, cursor: 'pointer', background: i === active ? '#eff6ff' : 'transparent' }}>
              <div style={{ fontSize: 13, color: C.ink }}>{o.label}</div>
              {o.detail && <div style={{ fontSize: 11, color: C.sub }}>{o.detail}</div>}
            </li>
          ))}
          {found.length === 0 && <li style={{ padding: '8px 10px', fontSize: 13, color: C.sub }}>Nothing found.</li>}
          {found.length > list.length && <li style={{ padding: '6px 10px', fontSize: 11, color: C.sub }}>{found.length - list.length} more: type to narrow the list</li>}
        </ul>
      )}
    </>
  );
}

const Star = () => <span aria-hidden="true" style={{ color: C.red, marginLeft: 3 }}>*</span>;

/** A form in a dialog. It closes once the server has accepted it. */
export function FormDialog({ title, sub, width, onClose, onSubmit, ...form }) {
  return (
    <Modal title={title} sub={sub} width={width} onClose={onClose}>
      <Form {...form} inDialog keep onCancel={onClose} onSubmit={async (body, values) => { const saved = await onSubmit(body, values); if (saved) onClose(); return saved; }} />
    </Modal>
  );
}
