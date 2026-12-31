import { useState } from 'react';
import { Check, Minus, X } from 'lucide-react';
import { C, S, TONES, grid } from '../../components/module/theme';
import { Badge, Button, Card, Empty, Facts, MiniTable, Note, Stack } from '../../components/module/ui';
import Form, { FormDialog } from '../../components/module/Form';
import { useDrafts } from '../../components/module/hooks';
import { daysBetween, fmtDate, fmtShort, isoMinute, options, plural, words } from '../../components/module/format';
import { BUNDLE, DEVICES, DRUGS, DRUG_GROUPS, SUPPORT, fixed, withUnit } from './icuData';
import { allergyField } from '../../components/module/care';
import { clash } from '../../components/module/rx';
import { TIME_FIELD, by } from './IcuMonitoring';

const has = v => v !== null && v !== undefined && v !== '';

// ─── Ventilator ──────────────────────────────────────────────────────────────

const MODES = { INVASIVE: ['VC-AC', 'PC-AC', 'SIMV', 'PSV', 'CPAP'], NIV: ['BiPAP', 'CPAP'] };
const machine = v => ['INVASIVE', 'NIV'].includes(v.support);

export function Ventilator({ chart, add, busy, canAdd }) {
  const { ventilation, summary } = chart;
  const now = ventilation[0]?.event === 'STOP' ? null : ventilation[0];
  return (
    <Stack>
      <Stack columns={now?.support === 'INVASIVE' ? 'minmax(0,1.2fr) minmax(0,1fr)' : 1} style={{ alignItems: 'stretch' }}>
        <Card title="Breathing support now" sub={now && `Last change: ${by(now)}`} action={now ? <Badge tone={now.support === 'INVASIVE' ? 'purple' : 'blue'}>{SUPPORT[now.support]}</Badge> : <Badge tone="green">Breathing without support</Badge>}>
          {now ? (
            <>
              <Facts columns={4} items={[
                ['Mode', now.mode], ['FiO₂', withUnit(now.fio2, '%')], ['PEEP', withUnit(now.peep, 'cmH₂O')], ['Tidal volume', withUnit(now.tidalVolume, 'mL')],
                ['Set rate', withUnit(now.rateSet, '/min')], ['Pressure support', withUnit(now.pressureSupport, 'cmH₂O')], ['Plateau pressure', withUnit(now.plateauPressure, 'cmH₂O')], ['Airway / flow', now.airway],
                ['Breathing trial', has(now.weaningTrial) && now.weaningTrial !== 'NOT_DONE' ? words(now.weaningTrial) : null], ['On a ventilator', summary.ventilatorDays ? plural(summary.ventilatorDays, 'day') : null],
              ]} />
              {now.plateauPressure > 30 && <Note tone="red" style={{ margin: '12px 0 0' }}>Plateau pressure {now.plateauPressure} cmH₂O: keep it at 30 or below to protect the lungs.</Note>}
            </>
          ) : <Empty>No breathing support is recorded.</Empty>}
        </Card>
        {now?.support === 'INVASIVE' && <WeaningCheck chart={chart} now={now} />}
      </Stack>
      {canAdd && (
        <Card title="Record a change" sub="Start, change or stop breathing support. The ventilator days on the bill come from here.">
          <Form key={ventilation[0]?.id ?? 'new'} draftKey="ventilation" columns={4} least={205} busy={busy} submitLabel="Save"
            initial={now ? { ...now, event: 'CHANGE', recordedAt: '', remarks: '', weaningTrial: '' } : { event: 'START' }}
            change={(v, name) => (name === 'support' ? { mode: '' } : null)}
            onSubmit={body => add('ventilation', body, 'Breathing support saved')}
            fields={[
              { name: 'event', label: 'What happened', type: 'select', required: true, options: [{ value: 'START', label: 'Started' }, { value: 'CHANGE', label: 'Settings changed' }, { value: 'STOP', label: 'Stopped' }] },
              { name: 'support', label: 'Support', type: 'select', required: true, options: options(['INVASIVE', 'NIV', 'HFNC', 'OXYGEN', 'ROOM_AIR']) },
              { name: 'mode', label: 'Mode', type: 'select', show: machine, options: v => MODES[v.support] || [] },
              { name: 'fio2', label: 'FiO₂', type: 'number', min: 21, max: 100, step: 1, unit: '%', show: v => v.support !== 'ROOM_AIR' },
              { name: 'peep', label: 'PEEP', type: 'number', min: 0, max: 30, unit: 'cmH₂O', show: machine },
              { name: 'tidalVolume', label: 'Tidal volume', type: 'number', min: 1, max: 1200, step: 1, unit: 'mL', show: v => v.support === 'INVASIVE' },
              { name: 'rateSet', label: 'Set rate', type: 'number', min: 0, max: 80, step: 1, unit: '/min', show: v => v.support === 'INVASIVE' },
              { name: 'pressureSupport', label: 'Pressure support', type: 'number', min: 0, max: 40, unit: 'cmH₂O', show: machine },
              { name: 'plateauPressure', label: 'Plateau pressure', type: 'number', min: 0, max: 70, unit: 'cmH₂O', show: v => v.support === 'INVASIVE' },
              { name: 'weaningTrial', label: 'Breathing trial (SBT)', type: 'select', show: v => v.support === 'INVASIVE', options: options(['SBT_PASSED', 'SBT_FAILED', 'NOT_DONE']) },
              { name: 'airway', label: 'Airway or flow', placeholder: 'ETT 7.5 at 21 cm, 50 L/min…', show: v => v.support !== 'ROOM_AIR' }, TIME_FIELD,
              { name: 'remarks', label: 'Remarks', span: 'all' },
            ]} />
        </Card>
      )}
      <Card title="History">
        <MiniTable dense rows={ventilation} empty="No breathing support so far." columns={[
          { label: 'Time', nowrap: true, render: v => fmtShort(v.recordedAt) },
          { label: 'Event', render: v => ({ START: 'Started', CHANGE: 'Changed', STOP: 'Stopped' })[v.event] ?? v.event },
          { label: 'Support', nowrap: true, render: v => <>{SUPPORT[v.support]}{v.mode && <span style={{ color: C.mut }}> · {v.mode}</span>}</> },
          { label: 'FiO₂', align: 'right', nowrap: true, render: v => withUnit(v.fio2, '%') ?? '—' }, { label: 'PEEP', align: 'right', render: v => v.peep ?? '—' }, { label: 'VT', align: 'right', render: v => v.tidalVolume ?? '—' },
          { label: 'Rate', align: 'right', render: v => v.rateSet ?? '—' }, { label: 'PS', align: 'right', render: v => v.pressureSupport ?? '—' }, { label: 'Plateau', align: 'right', render: v => v.plateauPressure ?? '—' },
          { label: 'Breathing trial', render: v => (has(v.weaningTrial) && v.weaningTrial !== 'NOT_DONE' ? <Badge tone={v.weaningTrial === 'SBT_PASSED' ? 'green' : 'orange'}>{v.weaningTrial === 'SBT_PASSED' ? 'Passed' : 'Failed'}</Badge> : '—') },
          { label: 'Airway, remarks', render: v => [v.airway, v.remarks].filter(Boolean).join(' · ') || '—' },
          { label: 'By', nowrap: true, render: v => <span style={{ color: C.mut }}>{v.recordedBy}</span> },
        ]} />
      </Card>
    </Stack>
  );
}

/** The usual conditions for a spontaneous breathing trial, read from the chart. */
function WeaningCheck({ chart, now }) {
  const rass = chart.flowsheet.find(f => has(f.rass))?.rass, gas = chart.abg[0];
  const pressors = chart.infusions.filter(i => !i.stoppedAt && i.category === 'VASOPRESSOR');
  const checks = [
    ['FiO₂ 40% or less', has(now.fio2) ? now.fio2 <= 40 : null, withUnit(now.fio2, '%')],
    ['PEEP 8 or less', has(now.peep) ? now.peep <= 8 : null, withUnit(now.peep, 'cmH₂O')],
    ['P/F ratio above 150', gas?.pfRatio ? gas.pfRatio > 150 : null, gas?.pfRatio],
    ['No vasopressor running', pressors.length === 0, pressors.map(i => i.drug).join(', ') || 'none'],
    ['Awake enough (RASS −2 or higher)', has(rass) ? rass >= -2 : null, has(rass) ? `RASS ${String(rass).replace('-', '−')}` : null],
  ];
  const ready = checks.every(([, ok]) => ok);
  return (
    <Card title="Ready to wean?" sub="A guide, the doctor decides" action={<Badge tone={ready ? 'green' : 'orange'}>{ready ? 'Consider a trial' : 'Not yet'}</Badge>}>
      {checks.map(([label, ok, value]) => (
        <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '5px 0', fontSize: 14 }}>
          {ok === null ? <Minus size={15} color={C.mut} /> : ok ? <Check size={15} color={C.green} /> : <X size={15} color={C.red} />}
          <span style={{ flex: 1, color: C.ink }}>{label}</span><span style={{ color: C.mut }}>{value ?? 'not recorded'}</span>
        </div>
      ))}
    </Card>
  );
}

// ─── Blood gas ───────────────────────────────────────────────────────────────

const GAS_TONE = text => (/severe|mixed|high lactate|inadequate/i.test(text || '') ? 'red' : /normal acid-base balance$/i.test(text || '') ? 'green' : 'orange');

export function BloodGas({ chart, add, busy, canAdd }) {
  const latest = chart.abg[0];
  const fio2 = chart.ventilation[0]?.event !== 'STOP' ? chart.ventilation[0]?.fio2 : null;
  return (
    <Stack>
      {latest && (
        <Card title="Latest blood gas" sub={by(latest)}>
          <Facts columns={6} items={[['pH', fixed(latest.ph, 2)], ['PaCO₂', withUnit(latest.pco2, 'mmHg')], ['PaO₂', withUnit(latest.po2, 'mmHg')], ['HCO₃', withUnit(latest.hco3, 'mmol/L')], ['Base excess', withUnit(fixed(latest.baseExcess, 1), 'mmol/L')], ['Lactate', withUnit(fixed(latest.lactate, 1), 'mmol/L')],
            ['Sodium', withUnit(latest.sodium, 'mmol/L')], ['Potassium', withUnit(fixed(latest.potassium, 1), 'mmol/L')], ['Chloride', withUnit(latest.chloride, 'mmol/L')], ['Anion gap', withUnit(latest.anionGap, 'mmol/L')], ['FiO₂', withUnit(latest.fio2, '%')], ['P/F ratio', latest.pfRatio]]} />
          <Note tone={GAS_TONE(latest.interpretation)} style={{ margin: '14px 0 0' }}><strong>{latest.interpretation}</strong></Note>
        </Card>
      )}
      {canAdd && (
        <Card title="New arterial blood gas" sub="P/F ratio, anion gap and a first reading are worked out when you save.">
          <Form draftKey="abg" columns={6} busy={busy} submitLabel="Save blood gas" initial={{ fio2 }} onSubmit={body => add('abg', body, 'Blood gas saved')}
            fields={[
              { name: 'ph', label: 'pH', type: 'number', required: true, min: 6.5, max: 8, step: 0.01 }, { name: 'pco2', label: 'PaCO₂', type: 'number', required: true, min: 5, max: 200, unit: 'mmHg' }, { name: 'po2', label: 'PaO₂', type: 'number', min: 10, max: 700, unit: 'mmHg' },
              { name: 'hco3', label: 'HCO₃', type: 'number', required: true, min: 1, max: 70, unit: 'mmol/L' }, { name: 'baseExcess', label: 'Base excess', type: 'number', min: -40, max: 40, unit: 'mmol/L' }, { name: 'lactate', label: 'Lactate', type: 'number', min: 0, max: 30, unit: 'mmol/L' },
              { name: 'sodium', label: 'Sodium', type: 'number', min: 90, max: 200, unit: 'mmol/L' }, { name: 'potassium', label: 'Potassium', type: 'number', min: 1, max: 12, step: 0.1, unit: 'mmol/L' }, { name: 'chloride', label: 'Chloride', type: 'number', min: 50, max: 160, unit: 'mmol/L' },
              { name: 'fio2', label: 'FiO₂', type: 'number', min: 21, max: 100, step: 1, unit: '%' }, { ...TIME_FIELD, span: 2 }, { name: 'remarks', label: 'Remarks', span: 'all' },
            ]} />
        </Card>
      )}
      <Card title="All blood gases">
        <MiniTable rows={chart.abg} empty="No blood gas yet." columns={[
          { label: 'Time', nowrap: true, render: g => fmtShort(g.recordedAt) }, { label: 'pH', align: 'right', render: g => fixed(g.ph, 2) }, { label: 'PaCO₂', align: 'right', render: g => g.pco2 }, { label: 'PaO₂', align: 'right', render: g => g.po2 ?? '—' },
          { label: 'HCO₃', align: 'right', render: g => g.hco3 }, { label: 'BE', align: 'right', render: g => fixed(g.baseExcess, 1) ?? '—' }, { label: 'Lactate', align: 'right', render: g => fixed(g.lactate, 1) ?? '—' }, { label: 'Na / K', align: 'right', nowrap: true, render: g => `${g.sodium ?? '—'} / ${fixed(g.potassium, 1) ?? '—'}` },
          { label: 'P/F', align: 'right', render: g => g.pfRatio ?? '—' }, { label: 'Reading', render: g => g.interpretation }, { label: 'By', nowrap: true, render: g => <span style={{ color: C.mut }}>{g.recordedBy}</span> },
        ]} />
      </Card>
    </Stack>
  );
}

// ─── Infusions ───────────────────────────────────────────────────────────────

const GROUP_TONE = { VASOPRESSOR: 'orange', SEDATIVE: 'purple', ANALGESIC: 'blue' };

export function Infusions({ chart, allergies, add, change, busy, canAdd, canEdit }) {
  const [dialog, setDialog] = useState(null);
  const running = chart.infusions.filter(i => !i.stoppedAt), stopped = chart.infusions.filter(i => i.stoppedAt);
  const rate = i => (has(i.rate) ? `${i.rate} ${i.rateUnit ?? ''}` : 'rate not recorded');
  return (
    <Stack>
      <Card title="Running now" sub={plural(running.length, 'infusion')}>
        {running.length === 0 && <Empty>No infusion is running.</Empty>}
        <div style={grid('repeat(auto-fill, minmax(300px, 1fr))')}>
          {running.map(i => (
            <div key={i.id} style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><strong style={{ fontSize: 15, color: C.ink, flex: 1 }}>{i.drug}</strong><Badge tone={GROUP_TONE[i.category]}>{words(i.category)}</Badge></div>
              <div style={{ fontSize: 19, fontWeight: 600, color: C.ink }}>{rate(i)}</div>
              <div style={S.sub}>{[i.concentration, i.target && `Target: ${i.target}`].filter(Boolean).join(' · ')}</div>
              <Log text={i.titrationLog} />
              {canEdit && <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 4 }}><Button small onClick={() => setDialog({ type: 'rate', i })}>Change rate</Button><Button small tone="danger" onClick={() => setDialog({ type: 'stop', i })}>Stop</Button></div>}
            </div>
          ))}
        </div>
      </Card>
      {canAdd && (
        <Card title="Start an infusion">
          <Form draftKey="infusion" columns={4} busy={busy} submitLabel="Start infusion" onSubmit={body => add('infusions', body, `${body.drug} started`)}
            change={(v, name) => { const d = name === 'drug' && DRUGS[v.drug]; return d ? { category: d[0], concentration: d[1], rateUnit: d[2], target: d[3] } : null; }}
            fields={[
              allergyField(allergies, 'start this infusion', v => clash(allergies, v.drug)),
              { name: 'drug', label: 'Drug', required: true, suggestions: Object.keys(DRUGS), hint: 'Choosing a known drug fills in the usual mix' },
              { name: 'category', label: 'Group', type: 'select', options: DRUG_GROUPS }, { name: 'concentration', label: 'Concentration' }, { name: 'target', label: 'Target' },
              { name: 'rate', label: 'Rate', type: 'number', required: true, min: 0 }, { name: 'rateUnit', label: 'Unit', required: true, suggestions: ['mcg/kg/min', 'mcg/min', 'mcg/hour', 'mg/hour', 'units/min', 'units/hour', 'mL/hour'] }, { ...TIME_FIELD, span: 2 },
            ]} />
        </Card>
      )}
      {stopped.length > 0 && (
        <Card title="Stopped">
          <MiniTable rows={stopped} columns={[
            { label: 'Drug', render: i => <strong>{i.drug}</strong> }, { label: 'Group', render: i => words(i.category) }, { label: 'Started', nowrap: true, render: i => fmtShort(i.recordedAt) }, { label: 'Stopped', nowrap: true, render: i => fmtShort(i.stoppedAt) },
            { label: 'Stopped by', render: i => i.stoppedBy }, { label: 'Rate changes', render: i => <Log text={i.titrationLog} /> },
          ]} />
        </Card>
      )}
      {dialog?.type === 'rate' && (
        <FormDialog title={`Change ${dialog.i.drug}`} sub={`Now ${rate(dialog.i)}`} width={380} columns={1} busy={busy} onClose={() => setDialog(null)} submitLabel="Save new rate"
          onSubmit={body => change(dialog.i.id, body, `${dialog.i.drug} changed`)} fields={[{ name: 'rate', label: 'New rate', type: 'number', min: 0, required: true, unit: dialog.i.rateUnit ?? '', check: v => (Number(v) === Number(dialog.i.rate) ? 'This is the current rate' : null) }]} />
      )}
      {dialog?.type === 'stop' && (
        <FormDialog title={`Stop ${dialog.i.drug}?`} sub={`Running at ${rate(dialog.i)}. It can be started again as a new infusion.`} width={400} columns={1} busy={busy} onClose={() => setDialog(null)} submitLabel="Stop infusion" submitTone="danger"
          onSubmit={() => change(dialog.i.id, { stop: true }, `${dialog.i.drug} stopped`)} fields={[]} />
      )}
    </Stack>
  );
}

function Log({ text }) {
  // Older lines carry the time with am and pm
  const list = (text || '').replace(/\b(\d\d):(\d\d) ([ap])m\b/gi, (_, h, m, half) => `${String((h % 12) + (/p/i.test(half) ? 12 : 0)).padStart(2, '0')}:${m}`).split('\n').filter(Boolean);
  if (!list.length) return null;
  return (
    <details style={{ fontSize: 13, color: C.mut }}>
      <summary style={{ cursor: 'pointer' }}>{list[list.length - 1]}</summary>
      <div style={{ whiteSpace: 'pre-line', lineHeight: 1.7, paddingTop: 4 }}>{list.slice(0, -1).reverse().join('\n') || 'No earlier changes'}</div>
    </details>
  );
}

// ─── Lines, tubes and prevention checklist ───────────────────────────────────

const CHANGE_AFTER = { CENTRAL_LINE: 7, ARTERIAL_LINE: 5, URINARY_CATHETER: 7, DIALYSIS_CATHETER: 14, NG_TUBE: 14 };
export const shiftNow = () => { const h = new Date().getHours(); return h >= 8 && h < 20 ? 'MORNING' : 'NIGHT'; };

export function Devices({ chart, add, remove, busy, canAdd, canEdit }) {
  const [leaving, setLeaving] = useState(null);
  const inPlace = chart.devices.filter(d => !d.removedAt), removed = chart.devices.filter(d => d.removedAt);
  const days = d => daysBetween(d.insertedAt) + 1;
  return (
    <Stack>
      <Card title="Lines and tubes in place" sub="Every extra day raises the risk of infection, so check each day what can come out.">
        <MiniTable rows={inPlace} empty="No line or tube in place." columns={[
          { label: 'Device', render: d => <strong>{words(d.type)}</strong> }, { label: 'Site', render: d => [d.site, d.size].filter(Boolean).join(' · ') || '—' }, { label: 'Inserted', nowrap: true, render: d => fmtShort(d.insertedAt) }, { label: 'By', render: d => d.insertedBy ?? '—' },
          { label: 'Day', render: d => <Badge tone={CHANGE_AFTER[d.type] && days(d) > CHANGE_AFTER[d.type] ? 'orange' : 'gray'}>Day {days(d)}{CHANGE_AFTER[d.type] && days(d) > CHANGE_AFTER[d.type] ? ': still needed?' : ''}</Badge> },
          { label: '', align: 'right', render: d => canEdit && <Button small tone="danger" onClick={() => setLeaving(d)}>Remove</Button> },
        ]} />
      </Card>
      {canAdd && (
        <Card title="Insert a line or tube">
          <Form draftKey="device" columns={5} busy={busy} submitLabel="Save device" onSubmit={body => add('devices', body, `${words(body.type)} recorded`)}
            fields={[
              { name: 'type', label: 'Device', type: 'select', required: true, options: DEVICES }, { name: 'site', label: 'Site', placeholder: 'Right internal jugular…' }, { name: 'size', label: 'Size', placeholder: '7 Fr, 7.5 mm…' },
              { name: 'insertedAt', label: 'Inserted at', type: 'datetime', max: () => isoMinute(), hint: 'Empty means now' }, { name: 'insertedBy', label: 'Inserted by' },
            ]} />
        </Card>
      )}
      <Bundle chart={chart} add={add} busy={busy} canAdd={canAdd} />
      {removed.length > 0 && (
        <Card title="Removed">
          <MiniTable rows={removed} columns={[
            { label: 'Device', render: d => words(d.type) }, { label: 'Site', render: d => d.site ?? '—' }, { label: 'Inserted', nowrap: true, render: d => fmtShort(d.insertedAt) }, { label: 'Removed', nowrap: true, render: d => fmtShort(d.removedAt) },
            { label: 'Days', align: 'right', render: d => daysBetween(d.insertedAt, d.removedAt) + 1 }, { label: 'Reason', render: d => d.removalReason }, { label: 'By', render: d => d.removedBy },
          ]} />
        </Card>
      )}
      {leaving && (
        <FormDialog title={`Remove ${words(leaving.type).toLowerCase()}`} sub={[leaving.site, `in place since ${fmtDate(leaving.insertedAt)}`].filter(Boolean).join(', ')} width={420} columns={1} busy={busy} onClose={() => setLeaving(null)} submitLabel="Record removal"
          onSubmit={body => remove(leaving.id, body, `${words(leaving.type)} removed`)} fields={[{ name: 'removalReason', label: 'Reason', required: true, suggestions: ['No longer needed', 'Changed on schedule', 'Suspected infection', 'Blocked or dislodged', 'Extubated'] }]} />
      )}
    </Stack>
  );
}

const ANSWERS = [[true, 'Yes', TONES.green], [false, 'No', TONES.red], [null, 'N/A', { ...TONES.gray, text: C.ink }]];

function Bundle({ chart, add, busy, canAdd }) {
  const drafts = useDrafts();
  const [items, setItems] = useState(() => drafts?.current.bundle || {});
  const [shift, setShift] = useState(shiftNow);
  const [remarks, setRemarks] = useState('');
  const ventilated = chart.ventilation[0]?.support === 'INVASIVE' && chart.ventilation[0]?.event !== 'STOP';
  const inPlace = types => chart.devices.some(d => !d.removedAt && types.includes(d.type));
  const applies = key => (['headUp30', 'oralCare', 'sedationBreak', 'cuffPressure'].includes(key) ? ventilated : key.startsWith('centralLine') ? inPlace(['CENTRAL_LINE', 'DIALYSIS_CATHETER']) : key.startsWith('catheter') ? inPlace(['URINARY_CATHETER']) : true);

  const update = next => { setItems(next); if (drafts) { if (Object.keys(next).length) drafts.current.bundle = next; else delete drafts.current.bundle; } };
  // An item that cannot apply (no ventilator, no catheter) starts as "not applicable".
  const value = key => (key in items ? items[key] : applies(key) ? undefined : null);
  const open = BUNDLE.filter(([key]) => value(key) === undefined).length;

  const save = async () => {
    const saved = await add('bundles', { shift, items: Object.fromEntries(BUNDLE.map(([key]) => [key, value(key)])), remarks: remarks.trim() || null }, 'Checklist saved');
    if (saved) { update({}); setRemarks(''); }
  };

  return (
    <Stack side columns={canAdd ? 'minmax(0,1.3fr) minmax(0,1fr)' : 1}>
      {canAdd && (
        <Card title="Prevention checklist" sub="Ventilator, line and catheter care" action={
          <select aria-label="Shift" value={shift} onChange={e => setShift(e.target.value)} style={{ ...S.input, width: 170 }}><option value="MORNING">Day shift</option><option value="NIGHT">Night shift</option></select>}>
          {BUNDLE.map(([key, label], i) => (
            <div key={key} role="radiogroup" aria-label={label} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
              <span style={{ flex: 1, fontSize: 14, color: value(key) === null ? C.mut : C.ink }}>{label}</span>
              {ANSWERS.map(([answer, text, tone]) => {
                const on = value(key) === answer;
                return <button key={text} type="button" role="radio" aria-checked={on} onClick={() => update({ ...items, [key]: answer })} style={{ minWidth: 44, padding: '4px 8px', borderRadius: 8, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', border: `1px solid ${on ? tone.text : C.line}`, background: on ? tone.bg : C.card, color: on ? tone.text : C.mut }}>{text}</button>;
              })}
            </div>
          ))}
          <label style={{ ...S.label, marginTop: 12 }} htmlFor="bundle-remarks">Remarks</label>
          <input id="bundle-remarks" value={remarks} onChange={e => setRemarks(e.target.value)} style={S.input} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 14 }}><Button tone="save" busy={busy} disabled={open > 0} onClick={save}>Save checklist</Button><span style={S.sub}>{open > 0 ? `${plural(open, 'item')} still open` : 'All items answered'}</span></div>
        </Card>
      )}
      <Card title="Earlier checklists" sub="Newest first">
        {chart.bundles.length === 0 && <Empty>No checklist yet.</Empty>}
        {chart.bundles.map((b, i) => {
          const saved = JSON.parse(b.items || '{}');
          const missed = BUNDLE.filter(([key]) => saved[key] === false).map(([, label]) => label);
          return (
            <div key={b.id} style={{ padding: '8px 0', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: C.ink }}>{b.shift === 'NIGHT' ? 'Night shift' : 'Day shift'}</span><Badge tone={b.compliance >= 100 ? 'green' : b.compliance >= 80 ? 'orange' : 'red'}>{b.compliance}% done</Badge></div>
              <div style={S.sub}>{by(b)}</div>
              {missed.length > 0 && <div style={{ fontSize: 13, color: C.red, marginTop: 3 }}>Missed: {missed.join('; ')}</div>}
              {b.remarks && <div style={{ fontSize: 13, color: C.ink, marginTop: 3 }}>{b.remarks}</div>}
            </div>
          );
        })}
      </Card>
    </Stack>
  );
}
