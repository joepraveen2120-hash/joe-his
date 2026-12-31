import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { C, S, fit, grid } from './theme';
import { Button, Modal, Note } from './ui';
import { useDrafts } from './hooks';
import { ageSex, matches, personName } from './format';
import api from '../../utils/api';

const call = (value, values) => (typeof value === 'function' ? value(values) : value);
const blank = value => value === null || value === undefined || value === '';
/** The room an input needs to show what is in it. */
const ROOM = { number: 110, checkbox: 110, date: 155, datetime: 205 };
const roomFor = fields => Math.max(...fields.map(f => (f.name && !f.span && f.type !== 'textarea' && f.type !== 'choice' ? ROOM[f.type] ?? 140 : 0)));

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

/** What is missing or wrong: { name: text } */
export function check(fields, values) {
  const errors = {};
  fields.forEach(f => {
    if (!f.name || (f.show && !f.show(values)) || call(f.disabled, values)) return;
    const value = values[f.name];
    if (call(f.required, values) && (f.type === 'checkbox' ? !value : !String(value).trim())) {
      errors[f.name] = f.type === 'checkbox' ? 'Please confirm this' : `${call(f.label, values)} is required`;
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
 * { name, label, type: text|number|select|choice|combo|patient|textarea|date|datetime|time|checkbox|heading|note|part, required, options, suggestions, min, max, step, unit, placeholder, hint, span, rows, show(values), disabled, check(value) }.
 * A combo with free also takes a name that is not on its list. An option of a select can be disabled. A part has no value: render(values, onChange) shows something between the fields.
 * A choice with tiles shows every answer as a small card with its detail; tiles: 'rows' puts one below the other, a number says how many stand in one row. mark: a small sign before the label.
 * A patient field holds the id, or what use names (mrn); patient is the one it starts with, onPick(patient) tells the page.
 * onSubmit(body, values) resolves to something truthy when it is saved. change(values, name) may return other values to set as well.
 * With a draftKey the typed text survives a look at another section. note and extra stand above and below the fields; as functions they get (values, fill), and fill({…}) sets several fields.
 */
export default function Form({ fields, initial, onSubmit, change, submitLabel = 'Save', submitTone = 'save', submitIcon, busy, disabled, onCancel, columns = 3, least, draftKey, keep, note, inDialog, extra }) {
  const drafts = useDrafts();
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
    if (keep !== true) setValues({ ...toInputs(fields, initial), ...Object.fromEntries((keep || []).map(name => [name, values[name]])) });
  };
  const cancel = () => {
    if (draftKey && drafts) delete drafts.current[draftKey];
    onCancel();
  };

  return (
    <form ref={form} onSubmit={submit} noValidate>
      {typeof note === 'function' ? note(values, fill) : note}
      <Fields fields={fields} values={values} errors={errors} disabled={disabled} onChange={set} columns={columns} least={least} />
      {typeof extra === 'function' ? extra(values, fill) : extra}
      {!disabled && (
        <div style={{ display: 'flex', justifyContent: inDialog ? 'flex-end' : 'flex-start', gap: 10, marginTop: 20 }}>
          {inDialog && onCancel && <Button onClick={cancel}>Cancel</Button>}
          <Button type="submit" tone={submitTone} icon={submitIcon} busy={busy}>{call(submitLabel, values)}</Button>
          {!inDialog && onCancel && <Button onClick={cancel}>Cancel</Button>}
        </div>
      )}
    </form>
  );
}

/** The fields alone, for a page that keeps the values itself. onChange(name, value). columns is the most there can be: fewer appear where a field would get narrower than least. */
export function Fields({ fields, values, errors = {}, disabled, onChange, columns = 3, least = roomFor(fields) }) {
  const id = useId();
  return (
    <div className="fields" style={{ ...grid(fit(columns, least), '14px 16px'), alignItems: 'start' }}>
      {fields.map((f, i) => {
        if (f.show && !f.show(values)) return null;
        if (f.type === 'note') return <Note key={f.name ?? `n${i}`} tone={f.tone || 'orange'} style={{ gridColumn: '1 / -1', margin: 0 }}>{call(f.label, values)}</Note>;
        if (f.type === 'part') { const part = f.render(values, onChange); return part && <div key={`p${i}`} style={{ gridColumn: '1 / -1', minWidth: 0 }}>{part}</div>; }
        if (f.type === 'heading') return <div key={`h${i}`} style={{ gridColumn: '1 / -1', fontWeight: 600, paddingTop: i ? 14 : 0, borderTop: i ? `1px solid ${C.line}` : 'none', marginTop: i ? 4 : 0 }}>{f.label}</div>;
        return <Field key={f.name} id={`${id}-${f.name}`} field={f} value={values[f.name] ?? ''} values={values} error={errors[f.name]} disabled={disabled || call(f.disabled, values)} onChange={v => onChange(f.name, v)} columns={columns} />;
      })}
    </div>
  );
}

function Field({ id, field: f, value, values, error, disabled, onChange, columns }) {
  const hint = call(f.hint, values);
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  const common = { id, name: f.name, disabled, className: error ? 'field wrong' : 'field', 'aria-invalid': !!error || undefined, 'aria-describedby': describedBy };
  const wide = f.span === 'all' || (f.type === 'textarea' && !f.span) ? '1 / -1' : f.span ? `span ${Math.min(f.span, typeof columns === 'number' ? columns : f.span)}` : undefined;
  const required = call(f.required, values);

  const messages = (
    <>
      {error && <div id={`${id}-error`} style={{ color: C.red, fontSize: 14, fontWeight: 500, marginTop: 5 }}>{error}</div>}
      {hint && <div id={`${id}-hint`} style={{ color: C.mut, fontSize: 13, marginTop: 5, lineHeight: 1.4 }}>{hint}</div>}
    </>
  );

  if (f.type === 'checkbox') return (
    <div style={{ gridColumn: wide, alignSelf: 'center' }}>
      <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: disabled ? 'not-allowed' : 'pointer' }}>
        <input {...common} className={undefined} type="checkbox" checked={!!value} onChange={e => onChange(e.target.checked)} style={{ margin: '2px 0 0', width: 18, height: 18, flex: 'none' }} /><span style={{ minWidth: 0 }}>{f.label}{required && <Star />}</span>
      </label>
      {messages}
    </div>
  );

  // A few answers next to each other; pressing the chosen one again takes it back
  if (f.type === 'choice') return (
    <div role="group" aria-labelledby={`${id}-label`} style={{ gridColumn: wide ?? '1 / -1', minWidth: 0 }}>
      <div id={`${id}-label`} style={S.label}>{f.label}{required && <Star />}</div>
      <div className={!f.tiles ? 'scale' : `choice-tiles${f.tiles === 'rows' ? ' rows' : f.tiles > 1 ? ' in-row' : ''}`} style={f.tiles > 1 ? { '--tiles': f.tiles } : undefined}>
        {call(f.options, values).map(o => (typeof o === 'object' ? o : { value: o, label: o })).map(o => {
          const on = String(o.value) === String(value);
          if (f.tiles) return <button key={o.value} type="button" name={f.name} disabled={disabled} aria-pressed={on} className="choice-tile" onClick={() => onChange(on && !required ? '' : String(o.value))}><strong>{o.label}</strong>{o.detail && <span>{o.detail}</span>}</button>;
          return <Button key={o.value} name={f.name} small disabled={disabled} aria-pressed={on} onClick={() => onChange(on && !required ? '' : String(o.value))}>{o.label}</Button>;
        })}
      </div>
      {messages}
    </div>
  );

  let input;
  if (f.type === 'select') {
    const list = (call(f.options, values) || []).map(o => (typeof o === 'object' ? o : { value: o, label: o }));
    const known = value === '' || list.some(o => String(o.value) === String(value));
    input = (
      <select {...common} value={value} onChange={e => onChange(e.target.value)}>
        <option value="">{f.placeholder || 'Select…'}</option>
        {!known && <option value={value}>{value}</option>}
        {list.map(o => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
      </select>
    );
  } else if (f.type === 'combo') {
    input = <Combo common={common} value={value} options={call(f.options, values) || []} placeholder={f.placeholder} onChange={onChange} free={f.free && (text => `Use “${text}”`)} />;
  } else if (f.type === 'patient') {
    input = <PatientPicker common={common} patient={f.patient} placeholder={f.placeholder} onPick={p => { onChange(p ? String(p[f.use || 'id']) : ''); f.onPick?.(p); }} />;
  } else if (f.type === 'textarea') {
    input = <textarea {...common} className={`${common.className} grow`} style={{ '--rows': f.rows || 3 }} rows={f.rows || 3} value={value} placeholder={f.placeholder} maxLength={f.maxLength} onChange={e => onChange(e.target.value)} />;
  } else {
    const list = call(f.suggestions, values);
    input = (
      <div style={{ position: 'relative' }}>
        <input {...common} type={f.type === 'datetime' ? 'datetime-local' : f.type || 'text'} value={value} placeholder={f.placeholder} maxLength={f.maxLength}
          min={call(f.min, values)} max={call(f.max, values)} step={f.type === 'number' ? f.step || 'any' : undefined} inputMode={f.type === 'number' ? 'decimal' : undefined}
          list={list?.length ? `${id}-list` : undefined} autoComplete={f.autoComplete || 'off'} onWheel={f.type === 'number' ? e => e.currentTarget.blur() : undefined}
          onChange={e => onChange(e.target.value)} style={{ paddingRight: f.unit ? 18 + f.unit.length * 8 : undefined }} />
        {f.unit && <span aria-hidden="true" style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 14, color: C.mut, pointerEvents: 'none' }}>{f.unit}</span>}
        {list?.length > 0 && <datalist id={`${id}-list`}>{list.map(x => (typeof x === 'object' ? <option key={x.value} value={x.value}>{x.label}</option> : <option key={x} value={x} />))}</datalist>}
      </div>
    );
  }
  return (
    <div style={{ gridColumn: wide, minWidth: 0 }}>
      <label htmlFor={id} style={S.label}>{f.mark}{call(f.label, values)}{required && <Star />}</label>
      {input}
      {messages}
    </div>
  );
}

/** Finds a patient on the server by name, MRN or phone, then shows who was chosen. */
export function PatientPicker({ common = {}, patient, placeholder = 'Name, MRN or phone number', onPick }) {
  const [chosen, setChosen] = useState(patient ?? null);
  const [found, setFound] = useState(null);
  const timer = useRef(), asked = useRef('');
  useEffect(() => () => clearTimeout(timer.current), []);

  const pick = p => { setChosen(p); setFound(null); onPick(p); };
  const ask = text => {
    const q = asked.current = text.trim();
    clearTimeout(timer.current);
    setFound(null);
    if (q) timer.current = setTimeout(() => api.get('/patients/search', { params: { q } }).then(r => r.data, () => []).then(list => { if (asked.current === q) setFound(list); }), 250);
  };

  if (chosen) return (
    <div className="picked">
      <span style={{ flex: 1, minWidth: 0 }}><strong style={{ display: 'block' }}>{personName(chosen)}</strong><span className="second">{[chosen.mrn, ageSex(chosen)].filter(Boolean).join(' · ')}</span></span>
      {!common.disabled && <button type="button" className="close" aria-label="Choose another patient" title="Choose another patient" onClick={() => pick(null)}><X size={17} /></button>}
    </div>
  );
  return <Combo common={{ name: 'patient', className: 'field', 'aria-label': common.id ? undefined : 'Patient', ...common }} value="" placeholder={placeholder} onText={ask} waiting={!found} onChange={id => id && pick(found.find(p => String(p.id) === id))}
    options={(found || []).map(p => ({ value: p.id, label: personName(p), detail: [p.mrn, ageSex(p), p.phone].filter(Boolean).join(' · ') }))} />;
}

/** A long list to type into: patients, services. options: { value, label, detail }. With onText the options come from the server; waiting is true until they are there. */
export function Combo({ common, value, options, placeholder, onChange, onText, waiting, free }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(null);  // what is being typed; null shows the chosen entry
  const [active, setActive] = useState(0);
  const [spot, setSpot] = useState(null);
  const input = useRef(null);
  const listId = useId();
  const chosen = options.find(o => String(o.value) === String(value));
  const found = useMemo(() => (text && !onText ? options.filter(o => matches(text, o.label, o.detail)) : options), [options, text, onText]);
  // `free` also lets a name be chosen that is not on the list
  const own = free && text?.trim().length > 1 && !options.some(o => o.label.toLowerCase() === text.trim().toLowerCase()) ? [{ value: text.trim(), label: free(text.trim()) }] : [];
  const list = [...found.slice(0, 50), ...own];

  // The list lies on the page itself, so a dialog or a scrolling card cannot cut it off.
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
  // Leaving the field keeps a name that was typed without choosing it from the list.
  const leave = () => { const typed = text?.trim(), same = typed && options.find(o => o.label.toLowerCase() === typed.toLowerCase()); if (same || own.length) pick(same || own[0]); else { setText(null); setOpen(false); } };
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
      <input {...common} className={onText ? common.className : `${common.className} listed`} ref={input} type="text" role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={open && list[active] ? `${listId}-${active}` : undefined} autoComplete="off"
        value={text ?? chosen?.label ?? (free ? value : '')} placeholder={placeholder || 'Type to search…'} onFocus={e => { e.target.select(); setActive(0); }} onClick={() => setOpen(true)} onBlur={leave}
        onChange={e => { setText(e.target.value); setActive(0); setOpen(true); onText?.(e.target.value); if (value) onChange(''); }} onKeyDown={onKeyDown} />
      {open && spot && !(onText && !text?.trim()) && createPortal((
        <ul id={listId} role="listbox" onMouseDown={e => e.preventDefault()} className="menu" style={{ position: 'fixed', ...spot, top: spot.top ?? 'auto', overflowY: 'auto', zIndex: 2500, margin: 0, listStyle: 'none' }}>
          {list.map((o, i) => (
            <li key={o.value} id={`${listId}-${i}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => pick(o)} style={{ padding: '7px 10px', borderRadius: 9, cursor: 'pointer', lineHeight: 1.35, background: i === active ? C.fill : 'transparent' }}>
              <div>{o.label}</div>
              {o.detail && <span className="second">{o.detail}</span>}
            </li>
          ))}
          {list.length === 0 && <li style={{ padding: '8px 10px', color: C.mut }}>{!onText ? 'Nothing found.' : waiting ? 'Searching…' : 'Nobody found.'}</li>}
          {found.length > list.length && <li style={{ padding: '6px 10px', fontSize: 14, color: C.mut }}>{found.length - list.length} more: type to narrow the list</li>}
        </ul>
      ), document.body)}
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
