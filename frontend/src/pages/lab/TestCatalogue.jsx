// What the laboratory can measure: the sample of a test, its normal and dangerous values, and how long it may take. Every page that shows a result reads this list.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, IndianRupee, Layers, Plus, PowerOff, Siren, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C, S } from '../../components/module/theme';
import { Activity, Badge, Button, DataTable, ListHeader, ModulePage, Note, Pick, Problem, Spinner, StatStrip, Two } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { useLoad, useNotify, usePlace, useSave } from '../../components/module/hooks';
import { SAMPLES, dangerWords, loadCatalogue, minutesText, rangeOf, rangeWords, sampleName, testKinds, useCatalogue } from '../../components/module/labtests';
import { fmtWhen, matches, money, plural } from '../../components/module/format';
import { ABOUT_LIMITS, limitForm, sendLimits, timeOptions } from './limits';

export default function TestCatalogue() { return <ModulePage><Catalogue /></ModulePage>; }

/** Bills find a price by the name of the test. */
const byName = text => String(text ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const dangerous = t => !!t.parts?.some(p => p.low !== undefined || p.high !== undefined);

function Catalogue() {
  const { hasPermission } = useAuth(), edit = hasPermission('LAB_EDIT'), place = usePlace(), { tests, limits, ready, error } = useCatalogue(), services = useLoad('/services/active');
  const [search, setSearch] = useState(''), [open, setOpen] = useState(null), [times, setTimes] = useState(false), [busy, setBusy] = useState(false);
  const prices = services.data && new Map(services.data.map(s => [byName(s.serviceName), s.sellingPrice])), priceOf = t => prices?.get(byName(t.name)), kinds = testKinds();
  const again = async () => { setBusy(true); await Promise.all([loadCatalogue(), services.reload()]); setBusy(false); };

  const views = {
    danger: { label: 'With critical limits', icon: Siren, fits: dangerous }, free: { label: 'Without a price', icon: IndianRupee, tone: 'orange', ready: !!prices, fits: t => t.active && !(priceOf(t) > 0) }, off: { label: 'Not used any more', icon: PowerOff, fits: t => !t.active },
  };
  const view = views[place.param('view')] ? place.param('view') : '', kind = place.param('kind') ?? '', show = key => () => place.go({ view: view === key ? null : key }, true);
  const rows = tests.filter(t => (!view || views[view].fits(t)) && (!kind || t.kind === kind) && matches(search, t.name, t.kind, sampleName(t.sample), t.expected, ...(t.parts ?? []).flatMap(p => [p.part, p.name])));

  return (
    <>
      <ListHeader title="Test Catalogue" sub={ready ? `${plural(tests.filter(t => t.active).length, 'test')} in ${plural(kinds.length, 'kind')}` : 'What the laboratory can measure'} search={search} onSearch={setSearch} placeholder="Search test or value…" onRefresh={again} loading={busy}>
        <Pick label="Kind of test" all="All kinds" value={kind} onChange={value => place.go({ kind: value }, true)} options={kinds} width={170} />
        <Button icon={Clock} disabled={!ready} onClick={() => setTimes(true)}>Time limits</Button>
        {edit && <Button tone="primary" icon={Plus} disabled={!ready} onClick={() => setOpen({})}>New test</Button>}
      </ListHeader>
      <div className="page-body gaps">
        {error && <Problem text={error} onRetry={again} />}
        <StatStrip ready={ready} items={[
          { label: 'All tests', value: tests.length, icon: Layers, onClick: show(null), active: !view }, ...Object.entries(views).map(([key, { fits, ...tile }]) => ({ ...tile, value: tests.filter(fits).length, onClick: show(key), active: view === key })),
        ]} />
        <DataTable rows={ready ? rows : null} loading={!error} empty={ready ? 'Nothing fits this search and these filters.' : 'The test catalogue could not be loaded.'} onOpen={setOpen} openLabel={edit ? 'Change' : 'Open'}
          columns={[
            { label: 'Test', minWidth: 220, render: t => <Two top={<><strong>{t.name}</strong>{!t.active && <> <Badge>Not used</Badge></>}</>} bottom={t.kind} /> },
            { label: 'Sample', nowrap: true, render: t => sampleName(t.sample) || '—' },
            { label: 'Normal', minWidth: 190, render: t => <Normal t={t} /> },
            { label: 'Critical', minWidth: 130, render: t => <Critical t={t} /> },
            { label: 'Time limit', nowrap: true, render: t => (t.limit ? minutesText(t.limit) : <span style={{ color: C.mut }}>By priority</span>) },
            { label: 'Price', align: 'right', nowrap: true, render: t => (!prices ? '—' : priceOf(t) > 0 ? <strong>{money(priceOf(t))}</strong> : t.active ? <Badge tone="orange">No price</Badge> : '—') },
          ]} />
      </div>
      {open && <TestDialog key={open.id ?? 'new'} test={open.id ? open : null} edit={edit} kinds={kinds} limits={limits} price={prices && open.id ? priceOf(open) ?? 0 : undefined} onClose={() => setOpen(null)} />}
      {times && <TimeLimits limits={limits} edit={edit} onClose={() => setTimes(false)} />}
    </>
  );
}

const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
/** One value: its range with the unit, on two lines when men and women differ. Several values: how many, and their short names. */
function Normal({ t }) {
  if (!t.parts) return t.expected;
  if (t.parts.length > 1) return <Two top={`${t.parts.length} values`} bottom={t.parts.map(p => p.part).join(', ')} />;
  const [p] = t.parts, [men, women] = rangeWords(p.normal).split(', women ');
  return women ? <Two top={`${capital(men)} ${p.unit}`} bottom={`Women ${women}`} /> : capital([men, p.unit].filter(Boolean).join(' ')) || '—';
}

function Critical({ t }) {
  const list = (t.parts ?? []).filter(p => dangerWords(p)).map(p => [t.parts.length > 1 && p.part, dangerWords(p)].filter(Boolean).join(' '));
  return list.length ? <span title={list.join('\n')}><Two top={capital(list[0])} bottom={list.length > 1 && `and ${plural(list.length - 1, 'more value')}`} /></span> : '—';
}

// ─── One test ────────────────────────────────────────────────────────────────

const EMPTY = { part: '', name: '', unit: '', normal: '', low: '', high: '' };
const rowOf = p => ({ part: p.part ?? '', name: p.name === p.part ? '' : p.name ?? '', unit: p.unit ?? '', normal: p.normal ?? '', low: String(p.low ?? ''), high: String(p.high ?? '') });
const isBlank = r => Object.values(r).every(v => !v.trim());

/** What is wrong in the values of a test: { "0.normal": text }. */
function faults(rows, name) {
  const found = {}, many = rows.length > 1, number = (i, key, v) => { if (v.trim() && !(Number(v) >= 0)) found[`${i}.${key}`] = 'Enter a number'; };
  rows.forEach((r, i) => {
    const short = r.part.trim();
    if (many && !short) found[`${i}.part`] = 'Needed';
    else if (many && !/^[A-Za-z][\w./()-]*(?: [A-Za-z][\w./()-]*)*$/.test(short)) found[`${i}.part`] = 'Letters first, no comma';
    else if (many && rows.some((x, k) => k < i && x.part.trim().toLowerCase() === short.toLowerCase())) found[`${i}.part`] = 'There twice';
    if (r.normal.trim() && !rangeOf(r.normal)) found[`${i}.normal`] = 'Write it like 3.5-5.0';
    number(i, 'low', r.low); number(i, 'high', r.high);
    if (r.low.trim() && r.high.trim() && Number(r.low) >= Number(r.high)) found[`${i}.high`] = `Must be above ${r.low}`;
    if (!many && !r.normal.trim() && !r.unit.trim() && !r.name.trim() && !name) found[`${i}.name`] = 'Needed';
  });
  return found;
}

function TestDialog({ test, edit, kinds, limits, price, onClose }) {
  const { hasPermission } = useAuth(), navigate = useNavigate(), notify = useNotify(), { busy, save } = useSave();
  const [tried, setTried] = useState(false), [history, setHistory] = useState(false);
  const first = test?.parts?.map(p => rowOf(test.parts.length === 1 && p.name === test.name ? { ...p, name: '' } : p)) ?? [EMPTY], rowsOf = v => v.parts ?? first;
  const send = async (body, values) => {
    const rows = body.way === 'NUMBERS' ? rowsOf(values).filter((r, i, all) => all.length === 1 || !isBlank(r)) : [];
    if (Object.keys(faults(rows, body.name)).length) { setTried(true); notify('Look at the values marked in red.', 'error'); return false; }
    const number = v => (v.trim() ? Number(v) : null);
    const saved = await save(test ? 'put' : 'post', test ? `/lab/tests/${test.id}` : '/lab/tests', {
      name: body.name, kind: body.kind, sampleType: body.sampleType, limitMinutes: body.limitMinutes, active: test ? values.state !== 'OFF' : true, expected: body.way === 'WORDS' ? body.expected : null,
      parts: rows.map(r => ({ part: rows.length > 1 ? r.part.trim() : null, name: r.name.trim() || null, unit: r.unit.trim() || null, normal: r.normal.trim() ? rangeOf(r.normal) : null, criticalLow: number(r.low), criticalHigh: number(r.high) })),
    }, test ? `${body.name} is changed` : `${body.name} is in the catalogue`);
    if (saved) await loadCatalogue();
    return saved;
  };
  return (
    <FormDialog title={test ? test.name : 'New test'} sub={test ? test.changedAt && test.changedBy !== 'system' ? `Changed ${fmtWhen(test.changedAt)}` : test.kind : 'It can be ordered as soon as it is saved.'} width={940} columns={4} busy={busy} disabled={!edit} onClose={onClose} onSubmit={send} submitTone="primary" submitLabel={test ? 'Save changes' : 'Add test'}
      initial={{ name: test?.name, kind: test?.kind, sampleType: test?.sample, limitMinutes: test?.limit, way: test && !test.parts ? 'WORDS' : 'NUMBERS', expected: test?.expected, state: test?.active === false ? 'OFF' : 'ON' }}
      fields={[
        { name: 'name', label: 'Name', required: true, maxLength: 100, span: 2, hint: v => test && v.name.trim() !== test.name && 'Bills find the price by the name: change it under Services as well.' }, { name: 'kind', label: 'Kind', required: true, maxLength: 100, span: test ? 1 : 2, suggestions: kinds },
        ...(test ? [{ name: 'state', label: 'State', type: 'select', required: true, options: [{ value: 'ON', label: 'In use' }, { value: 'OFF', label: 'Not used any more' }], hint: v => v.state === 'OFF' && 'Nobody can order it. Old results stay.' }] : []),
        { name: 'sampleType', label: 'Sample', type: 'select', required: true, span: 2, options: Object.keys(SAMPLES).map(value => ({ value, label: sampleName(value) })), hint: v => SAMPLES[v.sampleType]?.[1] },
        { name: 'limitMinutes', label: 'Time limit', type: 'select', numeric: true, span: 2, placeholder: 'By priority', options: timeOptions(test?.limit), hint: v => (v.limitMinutes ? 'For every priority' : `STAT ${minutesText(limits.STAT)}, urgent ${minutesText(limits.URGENT)}, routine ${minutesText(limits.ROUTINE)}`) },
        { name: 'way', label: 'The result is', type: 'choice', required: true, span: 2, options: [{ value: 'NUMBERS', label: 'One or more numbers' }, { value: 'WORDS', label: 'Words' }] },
        { name: 'expected', label: 'Expected result', required: true, maxLength: 200, span: 2, show: v => v.way === 'WORDS', placeholder: 'Negative', hint: 'What a healthy person has' },
      ]}
      extra={(values, fill) => (
        <>
          {values.way === 'NUMBERS' && <Parts rows={rowsOf(values)} name={values.name.trim()} edit={edit} tried={tried} onChange={parts => fill({ parts })} />}
          {price === 0 && test?.active && (
            <Note tone="orange" icon={IndianRupee} style={{ margin: '18px 0 0' }}>
              This test has no price yet, so bills wait for one. Add a service with exactly this name. {hasPermission('MASTERS_CREATE') && <button type="button" className="link" onClick={() => navigate('/master/services?new=1')}>Add the price</button>}
            </Note>
          )}
          {test && <div style={{ marginTop: 18 }}>{history ? <Changes id={test.id} /> : <button type="button" className="link" onClick={() => setHistory(true)}>Show earlier changes</button>}</div>}
        </>
      )} />
  );
}

/** The values of a test, one line for each. A single value needs no short name. */
function Parts({ rows, name, edit, tried, onChange }) {
  const [typing, setTyping] = useState(null), many = rows.length > 1, wrong = faults(rows, name);
  const change = (i, more) => onChange(rows.map((r, n) => (n === i ? { ...r, ...more } : r)));
  const cell = (i, key, label, placeholder, wide) => {
    const at = `${i}.${key}`, fault = typing !== at && (tried || rows[i][key].trim()) && wrong[at];
    return (
      <div data-label={label}>
        <input className={fault ? 'field wrong' : 'field'} disabled={!edit} aria-label={many ? `${label}, value ${i + 1}` : label} aria-invalid={!!fault || undefined} placeholder={placeholder} maxLength={wide ?? 30} inputMode={key === 'low' || key === 'high' ? 'decimal' : undefined} autoComplete="off"
          value={rows[i][key]} onChange={e => change(i, { [key]: e.target.value })} onFocus={() => setTyping(at)} onBlur={() => { setTyping(null); const range = key === 'normal' && rangeOf(rows[i].normal); if (range && range !== rows[i].normal) change(i, { normal: range }); }} />
        {fault && <span className="part-fault">{fault}</span>}
      </div>
    );
  };
  return (
    <div className={many ? 'parts' : 'parts one'}>
      <div style={{ ...S.label, marginBottom: 8 }}>{many ? 'Values' : 'Value'}</div>
      <div className="part-row part-head" aria-hidden="true">{many && <span>Short name</span>}<span>{many ? 'Full name' : 'Name'}</span><span>Unit</span><span>Normal</span><span>Critical below</span><span>Critical above</span></div>
      {rows.map((r, i) => (
        <div key={i} className="part-row">
          {many && cell(i, 'part', 'Short name', 'K')}{cell(i, 'name', many ? 'Full name' : 'Name', (many ? r.part : name) || 'Potassium', 60)}{cell(i, 'unit', 'Unit', 'mEq/L')}{cell(i, 'normal', 'Normal', '3.5-5.0', 60)}{cell(i, 'low', 'Critical below', '')}{cell(i, 'high', 'Critical above', '')}
          {edit && many && <button type="button" className="close" aria-label={`Remove value ${i + 1}`} title="Remove" onClick={() => onChange(rows.filter((_, n) => n !== i))}><X size={18} /></button>}
        </div>
      ))}
      <p className="second" style={{ margin: '8px 0 0' }}>Normal can be 3.5-5.0, below 200, above 40, or men 13-17, women 12-15.{many && ' In a result the short name stands before the number: K 4.1.'}</p>
      {edit && <Button small icon={Plus} style={{ marginTop: 12 }} onClick={() => onChange([...rows, EMPTY])}>Add a value</Button>}
    </div>
  );
}

function Changes({ id }) {
  const { data, error, reload } = useLoad(`/lab/tests/${id}/changes`);
  return error ? <Problem text={error} onRetry={reload} /> : !data ? <Spinner /> : data.length ? <><h4 style={{ margin: '0 0 12px' }}>Earlier changes</h4><Activity entries={data} /></> : <p className="second" style={{ margin: 0 }}>Nothing was changed since the test was added.</p>;
}

// ─── Time limits ─────────────────────────────────────────────────────────────

function TimeLimits({ limits, edit, onClose }) {
  const { busy, save } = useSave();
  return (
    <FormDialog title="Time limits" sub="From the order to the released result" width={560} columns={2} busy={busy} disabled={!edit} onClose={onClose} onSubmit={body => sendLimits(save, body)} submitTone="primary" submitLabel="Save time limits" {...limitForm(limits)}
      note={<p className="second" style={{ margin: '0 0 16px' }}>{ABOUT_LIMITS}</p>} />
  );
}
