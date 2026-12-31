// The daily check of the analysers: samples with a known value are measured, and the rules of Westgard say whether the analyser still measures right.
import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, Gauge, History, Layers, OctagonX, PackagePlus, Pencil, Plus, TestTubes, Wrench } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Activity, Badge, Button, Empty, Facts, ListHeader, MiniTable, Modal, ModulePage, Note, Pick, Problem, Spinner, StatStrip, Two } from '../../components/module/ui';
import { Queue, QueueLine, QueueList, QueuePanel } from '../../components/module/queue';
import { ControlChart, ControlKey } from '../../components/module/charts';
import Form, { FormDialog } from '../../components/module/Form';
import { Drafts, useLoad, useNotify, useNow, usePlace, useRound, useSave } from '../../components/module/hooks';
import { sameWord, useCatalogue } from '../../components/module/labtests';
import { daysBetween, fmtDate, fmtShort, fmtWhen, inText, isoDate, isoMinute, matches, plural, unique } from '../../components/module/format';

export default function QualityControl() { return <ModulePage><Controls /></ModulePage>; }

const DAYS = 30;
/** The state of a control as the server judges it, in the order of what needs somebody first. */
const STATES = {
  STOPPED: ['Rejected', 'red'], REPEAT: ['Repeat', 'orange'], DUE: ['To measure', 'blue'], WARNING: ['Warning', 'orange'], OK: ['In control', 'green'], UNUSED: ['Old lot', 'gray'],
};
const ORDER = Object.keys(STATES);
/** What a broken rule means. */
const RULES = {
  '1-2s': 'one value more than 2 SD away', '1-3s': 'one value more than 3 SD away', '2-2s': 'two values in a row more than 2 SD away on the same side', 'R-4s': 'two levels more than 2 SD away on opposite sides',
  '4-1s': 'four values in a row more than 1 SD away on the same side', '10x': 'ten values in a row on the same side of the target',
};
const OUTCOMES = { ACCEPTED: ['Accepted', 'green'], WARNING: ['Warning', 'orange'], REJECTED: ['Rejected', 'red'] };

const nameOf = c => `${c.analyte}, level ${c.level}`;
const digits = n => (String(n).split('.')[1] ?? '').length;
/** A value with as many decimals as the sheet of the control gives, or more when more were measured. */
const shown = (v, c) => Number(v).toFixed(Math.min(4, Math.max(digits(v), digits(c.target))));
const withUnit = (v, c) => [shown(v, c), c.unit].filter(Boolean).join(' ');
/** "+1.24 SD", "−0.40 SD" or "on target" */
const distance = z => (z === 0 ? 'on target' : `${z > 0 ? '+' : '−'}${Math.abs(z).toFixed(2)} SD`);
const left = c => (c.expiryDate ? -daysBetween(c.expiryDate) : null), expired = c => left(c) !== null && left(c) < 0;
const waits = x => (x.state === 'DUE' || x.state === 'REPEAT');

function Controls() {
  const { hasPermission } = useAuth(), edit = hasPermission('LAB_EDIT'), place = usePlace(), notify = useNotify();
  const [round, again] = useRound(), { data, loading, error, reload } = useLoad('/lab/controls', { days: DAYS }, round);
  const [search, setSearch] = useState(''), [analyser, setAnalyser] = useState(''), [view, setView] = useState(''), [ask, setAsk] = useState(null), [forms, setForms] = useState({});
  const drafts = useRef({});

  const all = useMemo(() => [...(data || [])].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.control.analyser.localeCompare(b.control.analyser) || a.control.analyte.localeCompare(b.control.analyte) || a.control.level - b.control.level), [data]);
  const here = all.filter(x => !analyser || x.control.analyser === analyser), used = here.filter(x => x.state !== 'UNUSED'), count = fits => here.filter(fits).length;
  const views = {
    '': ['All controls', Layers, x => x.state !== 'UNUSED'], due: ['To measure', TestTubes, waits], stopped: ['Rejected', OctagonX, x => x.state === 'STOPPED', 'red'], warning: ['Warning', AlertTriangle, x => x.state === 'WARNING', 'orange'], ok: ['In control', CheckCircle2, x => x.state === 'OK'],
    ...(count(x => x.state === 'UNUSED') > 0 && { old: ['Old lots', History, x => x.state === 'UNUSED'] }),
  };
  const [title, , fits] = views[view] ?? views[''], rows = here.filter(x => fits(x) && matches(search, x.control.analyte, x.control.analyser, x.control.material, x.control.lotNumber, `level ${x.control.level}`));
  const chosen = place.id ? all.find(x => x.control.id === place.id) : rows[0], toMeasure = here.filter(x => waits(x) && !expired(x.control));
  const pick = id => place.go({ id }, true), saved = () => { again(); setAsk(null); };

  return (
    <Drafts.Provider value={drafts}>
      <ListHeader title="Quality Control" sub={data ? `${used.filter(x => !waits(x) && x.last && daysBetween(x.last.measuredAt) === 0).length} of ${plural(used.length, 'control')} measured today` : 'The daily check of the analysers'} search={search} onSearch={setSearch} placeholder="Search value, analyser, lot…" onRefresh={again} loading={loading}>
        {edit && <Button icon={Plus} onClick={() => setAsk({ kind: 'new' })}>New control</Button>}
        {edit && <Button tone="primary" icon={TestTubes} disabled={!toMeasure.length} title={toMeasure.length ? undefined : 'No control waits for a value'} onClick={() => setAsk({ kind: 'today', list: toMeasure.map(x => x.control) })}>{`Enter today's values`}</Button>}
      </ListHeader>

      <Queue open={!!place.id} wide
        tiles={<StatStrip ready={!!data} items={Object.entries(views).map(([key, [label, icon, fits, tone]]) => ({ label, icon, tone, value: count(fits), onClick: () => setView(view === key ? '' : key), active: view === key }))} />}
        list={(
          <QueueList title={title} label="Controls" tools={<Pick label="Analyser" all="All analysers" value={analyser} onChange={setAnalyser} options={unique(all.map(x => x.control.analyser))} width={186} />}
            loading={!data} error={error} onRetry={reload} heads={[['Control', 46], ['Last value', 27], ['State']]}
            empty={<Empty>{all.length ? 'Nothing fits this search and these filters.' : 'No control yet. Add the first one with its target and SD from the sheet of the maker.'}</Empty>}
            rows={rows.map(({ control: c, state, last }) => (
              <QueueLine key={c.id} face={`L${c.level}`} name={c.analyte} more={c.analyser} on={c.id === chosen?.control.id} onPick={() => pick(c.id)}>
                <td>{last ? <Two top={withUnit(last.value, c)} bottom={distance(last.z)} /> : '—'}</td>
                <td><Two top={<Badge tone={STATES[state][1]}>{STATES[state][0]}</Badge>} bottom={last ? fmtWhen(last.measuredAt).replace(' at ', ' ') : 'Never'} /></td>
              </QueueLine>
            ))} />
        )}
        panel={chosen ? (
          <Chosen key={chosen.control.id} x={chosen} edit={edit} form={forms[chosen.control.id] ?? null} setForm={form => setForms(f => ({ ...f, [chosen.control.id]: form }))} onAsk={setAsk} onSaved={again} onBack={place.id ? () => place.go({ id: null }, true) : null} />
        ) : place.id && !data ? <QueuePanel label="Chosen control"><Spinner /></QueuePanel> : place.id ? <QueuePanel label="Chosen control" onBack={() => place.go({ id: null }, true)}><Empty>This control does not exist any more.</Empty></QueuePanel> : null} />

      {ask?.kind === 'today' && <Today list={ask.list} onClose={() => setAsk(null)} onPart={again} onSaved={saved => {
        const of = outcome => saved.filter(x => x.outcome === outcome), [bad] = of('REJECTED'), warned = of('WARNING').length;
        again(); if (bad) { setView(''); pick(bad.id); }
        notify([`${plural(saved.length, 'value')} saved`, bad && `${of('REJECTED').length} rejected`, warned && `${warned} with a warning`, !bad && !warned && 'all accepted'].filter(Boolean).join(', '), bad ? 'error' : 'success');
      }} />}
      {ask?.kind === 'new' && <ControlDialog all={all} onClose={() => setAsk(null)} onSaved={c => { saved(); setView(''); pick(c.id); }} />}
      {ask?.kind === 'lot' && <ControlDialog all={all} from={ask.control} onClose={() => setAsk(null)} onSaved={c => { saved(); pick(c.id); }} />}
      {ask?.kind === 'change' && <ControlDialog all={all} item={ask.control} measured={ask.measured} onClose={() => setAsk(null)} onSaved={saved} />}
      {ask?.kind === 'changes' && <Changes control={ask.control} onClose={() => setAsk(null)} />}
    </Drafts.Provider>
  );
}

// ─── The chosen control ──────────────────────────────────────────────────────

function Chosen({ x: { control: c, state, last, runs }, edit, form, setForm, onAsk, onSaved, onBack }) {
  const { busy, save } = useSave(), notify = useNotify(), now = useNow(), [every, setEvery] = useState(false), over = expired(c), days = left(c);
  const from = useMemo(() => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - DAYS + 1); return +d; }, [now]);
  const points = runs.map(r => ({ x: +new Date(r.measuredAt), z: r.z, outcome: r.outcome, value: withUnit(r.value, c), note: distance(r.z), rule: r.rule && RULES[r.rule], put: !!r.action }));
  const step = Math.max(digits(c.target), digits(c.sd)), newest = [...runs].reverse();

  const measure = async body => {
    const run = await save('post', `/lab/controls/${c.id}/runs`, body);
    if (!run) { onSaved(); return false; }
    notify(run.outcome === 'ACCEPTED' ? 'Value saved, the analyser measures right' : `${OUTCOMES[run.outcome][0]}: ${RULES[run.rule]}`, run.outcome === 'REJECTED' ? 'error' : 'success');
    setForm(null); onSaved();
    return run;
  };
  const act = async body => { const run = await save('put', `/lab/runs/${last.id}/action`, body, 'Saved. Now measure the control again.'); if (run) setForm(null); onSaved(); return run; };

  const enter = { text: state === 'REPEAT' ? 'Enter the new value' : 'Enter a value', icon: TestTubes, run: () => setForm('value'), next: true }, lot = { text: 'New lot', icon: PackagePlus, run: () => onAsk({ kind: 'lot', control: c }), next: over };
  const acts = !edit || state === 'UNUSED' || form ? [] : [state === 'STOPPED' ? { text: 'Write down what was done', icon: Wrench, run: () => setForm('action'), next: true } : !over && enter, lot].filter(Boolean);
  return (
    <QueuePanel label="Chosen control" title={nameOf(c)} step={`${form} ${last?.id}`} onBack={onBack} busy={busy} acts={acts} tags={<Badge tone={STATES[state][1]}>{STATES[state][0]}</Badge>}>
      <p className="second" style={{ margin: '-14px 0 0' }}>{c.analyser}, {inText(c.material)}</p>
      <div className="control-about">
        <Facts columns={4} least={110} items={[['Target', withUnit(c.target, c)], ['1 SD', withUnit(c.sd, c)], ['Lot', c.lotNumber], ['Expires', fmtDate(c.expiryDate)]]} />
        <span>
          {edit && state !== 'UNUSED' && <Button square small icon={Pencil} title="Change this control" aria-label="Change this control" onClick={() => onAsk({ kind: 'change', control: c, measured: !!last })} />}
          <Button square small icon={History} title="Earlier changes" aria-label="Earlier changes" onClick={() => onAsk({ kind: 'changes', control: c })} />
        </span>
      </div>

      {state === 'STOPPED' && <Note tone="red" icon={OctagonX} style={{ margin: 0 }}><strong>Rejected {fmtWhen(last.measuredAt)}: {RULES[last.rule]}.</strong> Hold back results of {inText(c.analyte)} until the analyser is right again.</Note>}
      {state === 'REPEAT' && <Note tone="orange" icon={Wrench} style={{ margin: 0 }}><strong>Measure the control again.</strong> Done {fmtWhen(last.actionAt)} by {last.actionBy}: {last.action}</Note>}
      {state === 'WARNING' && <Note tone="orange" style={{ margin: 0 }}><strong>Watch the next value.</strong> The last one is a warning: {RULES[last.rule]}.</Note>}
      {state !== 'UNUSED' && days !== null && days <= 30 && (
        <Note tone={over ? 'red' : 'orange'} icon={CalendarClock} style={{ margin: 0 }}>{over ? <><strong>This lot has expired.</strong> Open a new lot to go on.</> : <><strong>This lot expires {days === 0 ? 'today' : `in ${plural(days, 'day')}`}.</strong> Measure the new lot beside it before you change over.</>}</Note>
      )}

      {form === 'value' && <section><h3>{state === 'REPEAT' ? 'Enter the new value' : 'Enter a value'}</h3><ValueForm c={c} last={last} busy={busy} onSubmit={measure} onCancel={() => setForm(null)} /></section>}
      {form === 'action' && <section><h3>What was done</h3><ActionForm c={c} busy={busy} onSubmit={act} onCancel={() => setForm(null)} /></section>}

      <section>
        <div className="control-title"><h3>Last {DAYS} days</h3><ControlKey /></div>
        <ControlChart label={nameOf(c)} points={points} range={[from, Math.max(now, points.at(-1)?.x ?? 0)]} scale={z => Number((c.target + z * c.sd).toFixed(4)).toFixed(step)} />
      </section>
      <section>
        <h3>Values</h3>
        <MiniTable empty="No value in this time." rows={every ? newest : newest.slice(0, 7)}
          columns={[
            { label: 'Measured', render: r => <Two top={fmtShort(r.measuredAt)} bottom={r.measuredBy} /> },
            { label: 'Value', nowrap: true, render: r => <Two top={<strong>{withUnit(r.value, c)}</strong>} bottom={distance(r.z)} /> },
            { label: 'Judgement', render: r => <><Badge tone={OUTCOMES[r.outcome][1]}>{OUTCOMES[r.outcome][0]}</Badge>{(r.rule || r.comment) && <span className="second" style={{ marginTop: 3 }}>{[r.rule && RULES[r.rule], r.comment].filter(Boolean).join('. ')}</span>}{r.action && <span className="second" style={{ color: C.ink }}>Done: {r.action} ({r.actionBy})</span>}</> },
          ]} />
        {newest.length > 7 && <button type="button" className="link" style={{ marginTop: 10 }} onClick={() => setEvery(!every)}>{every ? 'Show fewer' : `Show all ${newest.length} values`}</button>}
      </section>
    </QueuePanel>
  );
}

/** What the rules will say about a value while it is typed, as far as one value alone tells it. */
function Judged({ value, c }) {
  if (value === '' || value === undefined || Number.isNaN(Number(value))) return `Target ${withUnit(c.target, c)}`;
  const z = Number(((Number(value) - c.target) / c.sd).toFixed(2)), far = Math.abs(z);
  return <><strong style={{ color: far > 3 ? C.red : far > 2 ? C.amber : undefined }}>{distance(z)}</strong>{far > 3 ? ', this will be rejected' : far > 2 ? ', a warning' : ''}</>;
}

function ValueForm({ c, last, busy, onSubmit, onCancel }) {
  return (
    <Form columns={2} draftKey={`control-${c.id}`} busy={busy} submitTone="primary" submitLabel="Save value" onCancel={onCancel} onSubmit={onSubmit}
      fields={[
        { name: 'value', label: 'Value', type: 'number', required: true, unit: c.unit, hint: v => <Judged value={v.value} c={c} /> }, { name: 'measuredAt', label: 'When', type: 'datetime', min: last && String(last.measuredAt).slice(0, 16), max: isoMinute(), hint: 'Empty means now' },
        { name: 'comment', label: 'Comment', span: 'all', maxLength: 300, placeholder: 'For example: new reagent since today' },
      ]} />
  );
}

const DONE = ['Calibrated', 'New reagent', 'Fresh control opened', 'Analyser cleaned', 'Air bubble removed'];
function ActionForm({ c, busy, onSubmit, onCancel }) {
  return (
    <Form columns={1} draftKey={`action-${c.id}`} busy={busy} submitTone="primary" submitLabel="Save what was done" onCancel={onCancel} onSubmit={onSubmit}
      note={(values, fill) => <div className="lab-often" style={{ margin: '0 0 12px' }}>{DONE.map(text => <Button key={text} small onClick={() => fill({ action: [values.action?.trim(), text].filter(Boolean).join(', ') })}>+ {text}</Button>)}</div>}
      fields={[{ name: 'action', label: 'Cause and remedy', type: 'textarea', rows: 3, required: true, placeholder: 'What was wrong, and what was done about it' }]} />
  );
}

// ─── All values of today at once ─────────────────────────────────────────────

function Today({ list, onClose, onSaved, onPart }) {
  const { busy, save } = useSave(), notify = useNotify(), done = useRef([]);  // what is saved already: { id of the control, outcome }
  const [open, setOpen] = useState(list), machines = unique(open.map(c => c.analyser)), id = c => `c${c.id}`;
  const send = async body => {
    const given = open.filter(c => body[id(c)] !== null && body[id(c)] !== undefined);
    if (!given.length) { notify('Enter at least one value.', 'error'); return false; }
    for (const c of given) {
      const run = await save('post', `/lab/controls/${c.id}/runs`, { value: body[id(c)] });
      // What is saved leaves the form, so that a second try does not save it twice
      if (!run) { setOpen(open.filter(x => !done.current.some(d => d.id === x.id))); if (done.current.length) onPart(); return false; }
      done.current.push({ id: c.id, outcome: run.outcome });
    }
    onSaved(done.current);
    return true;
  };
  return (
    <FormDialog title="Enter today's values" sub="Leave empty what you have not measured yet." width={820} columns={3} least={180} busy={busy} onClose={onClose} onSubmit={send} submitTone="primary" submitLabel={v => { const n = open.filter(c => v[id(c)]).length; return n ? `Save ${plural(n, 'value')}` : 'Save values'; }}
      fields={machines.flatMap(name => [
        { type: 'heading', label: name },
        ...open.filter(c => c.analyser === name).map(c => ({ name: id(c), label: nameOf(c), type: 'number', unit: c.unit, hint: v => <Judged value={v[id(c)]} c={c} /> })),
      ])} />
  );
}

// ─── Add or change a control ─────────────────────────────────────────────────

/** item: the control to change. from: the control whose new lot this is; it takes the place of the old one. */
function ControlDialog({ all, item, from, measured, onClose, onSaved }) {
  const { busy, save } = useSave(), { tests } = useCatalogue(), known = item ?? from;
  const values = [...new Map(tests.flatMap(t => t.parts ?? []).map(p => [sameWord(p.name), { value: p.name.replace(/, .*$/, ''), unit: p.unit }])).values()], used = key => unique(all.map(x => x.control[key]));
  const send = async body => {
    const c = await save(item ? 'put' : 'post', item ? `/lab/controls/${item.id}` : '/lab/controls', {
      ...(known && { analyte: known.analyte, unit: known.unit, analyser: known.analyser, level: known.level, lotNumber: known.lotNumber }), ...body, active: item ? body.state !== 'OFF' : true, replaces: from?.id ?? null,
    }, item ? 'The control is changed' : from ? `Lot ${body.lotNumber} is in use now` : 'The control is added');
    if (c) onSaved(c);
    return c;
  };
  const what = [
    { name: 'analyte', label: 'What it checks', required: true, maxLength: 60, suggestions: unique(values.map(v => v.value)), placeholder: 'Potassium' }, { name: 'unit', label: 'Unit', maxLength: 30, placeholder: 'mEq/L' }, { name: 'level', label: 'Level', type: 'choice', numeric: true, required: true, options: [1, 2, 3], span: 1 },
  ];
  const machine = { name: 'analyser', label: 'Analyser', required: true, maxLength: 100, suggestions: used('analyser') }, lot = { name: 'lotNumber', label: 'Lot number', required: true, maxLength: 50 };
  return (
    <FormDialog title={from ? `New lot of ${inText(from.analyte)}, level ${from.level}` : item ? nameOf(item) : 'New control'} sub={from ? `It takes the place of lot ${from.lotNumber}, whose values stay.` : item ? `Lot ${item.lotNumber}` : 'Target and SD stand on the sheet of the maker.'} width={680} columns={3} busy={busy} onClose={onClose} onSubmit={send}
      submitTone="primary" submitLabel={from ? 'Use the new lot' : item ? 'Save changes' : 'Add control'}
      initial={item ? { ...item, state: 'ON' } : from ? { material: from.material } : { level: 1 }}
      change={(v, name) => { if (name !== 'analyte' || v.unit) return null; const unit = values.find(x => x.value.toLowerCase() === v.analyte.trim().toLowerCase())?.unit; return unit ? { unit } : null; }}
      fields={[
        ...(known && (from || measured) ? [] : what), ...(from ? [] : [machine]), { name: 'material', label: 'Name of the control', required: true, maxLength: 100, suggestions: used('material'), span: from ? 2 : 1 }, ...(item && measured ? [] : [lot]),
        { name: 'expiryDate', label: 'Expires', type: 'date', required: !item, min: item ? undefined : isoDate() }, { name: 'target', label: 'Target', type: 'number', required: true, unit: known?.unit }, { name: 'sd', label: 'SD', type: 'number', required: true, unit: known?.unit, check: v => (Number(v) > 0 ? null : 'Must be above 0') },
        ...(item ? [{ name: 'state', label: 'State', type: 'select', required: true, options: [{ value: 'ON', label: 'In use' }, { value: 'OFF', label: 'Not used any more' }], hint: v => v.state === 'OFF' && 'Nobody has to measure it' }] : []),
      ]}
      note={item && measured ? <Note icon={Gauge} style={{ marginBottom: 16 }}>A new target or SD counts for the values from now on. Earlier values keep their judgement.</Note> : undefined} />
  );
}

function Changes({ control, onClose }) {
  const { data, error, reload } = useLoad(`/lab/controls/${control.id}/changes`);
  return (
    <Modal title="Earlier changes" sub={`${nameOf(control)}, lot ${control.lotNumber}`} width={560} onClose={onClose}>
      {error ? <Problem text={error} onRetry={reload} /> : data ? <Activity entries={data} /> : <Spinner />}
    </Modal>
  );
}
