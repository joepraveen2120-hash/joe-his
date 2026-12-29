import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Droplets, TrendingUp } from 'lucide-react';
import { C, S, grid } from '../../components/module/theme';
import { Badge, Button, Card, Empty, Kpis, MiniTable, Note, Stack } from '../../components/module/ui';
import Form from '../../components/module/Form';
import { ChartCard, Legend, SERIES, TimeLines } from '../../components/module/charts';
import { fmtDate, fmtShort, isoMinute, toDate } from '../../components/module/format';
import { SCORES, suggestPoints } from './icuData';

export const TIME_FIELD = { name: 'recordedAt', label: 'Time', type: 'datetime', max: () => isoMinute(new Date(Date.now() + 4 * 60000)), hint: 'Empty means now' };
export const by = r => `${r.recordedBy ?? ''} · ${fmtShort(r.recordedAt)}`;
const at = r => toDate(r.recordedAt).getTime();

/** Which side of the alarm limits a reading is on: 'low', 'high' or null. */
export function alarmSide(limits, key, value) {
  if (!limits || value === null || value === undefined) return null;
  const [low, high] = { heartRate: [limits.pulseLow, limits.pulseHigh], map: [limits.mapLow], spo2: [limits.spo2Low], respiratoryRate: [limits.breathsLow, limits.breathsHigh], temperature: [limits.temperatureLow, limits.temperatureHigh], bloodSugar: [limits.sugarLow, limits.sugarHigh], urineMl: [limits.urineLow] }[key] || [];
  return low !== undefined && value < low ? 'low' : high !== undefined && (key === 'temperature' ? value >= high : value > high) ? 'high' : null;
}
const lines = (limits, low, high) => [low !== undefined && { name: 'Low', value: limits[low], side: 'low' }, high && { name: 'High', value: limits[high], side: 'high', reached: high === 'temperatureHigh' }].filter(Boolean);

// ─── Flowsheet ───────────────────────────────────────────────────────────────

const VITALS = [
  { key: 'heartRate', label: 'Heart rate', unit: '/min', limits: ['pulseLow', 'pulseHigh'] },
  { key: 'pressure', label: 'Blood pressure', unit: 'mmHg', pair: ['systolic', 'diastolic'] },
  { key: 'map', label: 'Mean arterial pressure', unit: 'mmHg', limits: ['mapLow'] },
  { key: 'spo2', label: 'SpO₂', unit: '%', limits: ['spo2Low'] },
  { key: 'respiratoryRate', label: 'Respiratory rate', unit: '/min', limits: ['breathsLow', 'breathsHigh'] },
  { key: 'temperature', label: 'Temperature', unit: '°C', limits: ['temperatureLow', 'temperatureHigh'] },
];
const RANGES = [['12', 'Last 12 h'], ['24', 'Last 24 h'], ['72', 'Last 3 days'], ['', 'Whole stay']];

export function Flowsheet({ chart, add, busy, canAdd }) {
  const { flowsheet, limits } = chart;
  const [hours, setHours] = useState('24');
  const [cursor, setCursor] = useState(null);
  const newest = flowsheet[0] ? at(flowsheet[0]) : 0;
  const shown = useMemo(() => flowsheet.filter(f => !hours || at(f) >= newest - hours * 3600000), [flowsheet, hours, newest]);
  const range = shown.length ? [at(shown[shown.length - 1]), at(shown[0])] : undefined;
  const hovered = cursor === null ? shown[0] : shown.find(f => at(f) === cursor) || shown[0];

  return (
    <Stack>
      {canAdd && (
        <Card title="Chart vital signs" sub="Chart every hour. After 2 hours without an entry the patient is marked as overdue.">
          <Form draftKey="flowsheet" columns={6} busy={busy} submitLabel="Save Vitals" onSubmit={body => add('flowsheet', body, 'Vitals saved')}
            extra={v => (v.systolic && v.diastolic ? <div style={{ marginTop: 10, fontSize: 12, color: C.sub }}>Mean arterial pressure: <strong style={{ color: alarmSide(limits, 'map', (Number(v.systolic) + 2 * v.diastolic) / 3) ? C.red : C.ink }}>{Math.round((Number(v.systolic) + 2 * v.diastolic) / 3)} mmHg</strong></div> : null)}
            fields={[
              { name: 'heartRate', label: 'Heart rate', type: 'number', min: 0, max: 300, step: 1, unit: '/min' },
              { name: 'systolic', label: 'Systolic BP', type: 'number', min: 0, max: 300, step: 1, unit: 'mmHg' },
              { name: 'diastolic', label: 'Diastolic BP', type: 'number', min: 0, max: 200, step: 1, unit: 'mmHg', check: (v, all) => (Number(v) > Number(all.systolic) && all.systolic ? 'Higher than systolic' : null) },
              { name: 'spo2', label: 'SpO₂', type: 'number', min: 0, max: 100, unit: '%' },
              { name: 'respiratoryRate', label: 'Resp. rate', type: 'number', min: 0, max: 120, step: 1, unit: '/min' },
              { name: 'temperature', label: 'Temperature', type: 'number', min: 25, max: 45, step: 0.1, unit: '°C' },
              { name: 'cvp', label: 'CVP', type: 'number', min: -5, max: 40, unit: 'mmHg' },
              { name: 'gcs', label: 'GCS', type: 'number', min: 3, max: 15, step: 1 },
              { name: 'rass', label: 'RASS', type: 'number', min: -5, max: 4, step: 1 },
              { name: 'painScore', label: 'Pain (0–10)', type: 'number', min: 0, max: 10, step: 1 },
              { name: 'bloodSugar', label: 'Glucose', type: 'number', min: 10, max: 900, unit: 'mg/dL' },
              { name: 'pupils', label: 'Pupils', suggestions: ['Equal, reacting', 'Equal, sluggish', 'Unequal', 'Fixed, dilated'] },
              { name: 'intakeMl', label: 'Intake', type: 'number', min: 0, max: 5000, step: 1, unit: 'mL' },
              { name: 'urineMl', label: 'Urine', type: 'number', min: 0, max: 5000, step: 1, unit: 'mL' },
              { name: 'otherOutputMl', label: 'Drains, other', type: 'number', min: 0, max: 5000, step: 1, unit: 'mL' },
              { ...TIME_FIELD, span: 2 },
              { name: 'remarks', label: 'Remarks', span: 'all' },
            ]} />
        </Card>
      )}
      {flowsheet.length === 0 ? <Card><Empty>No vitals charted yet.</Empty></Card> : (
        <>
          <div role="group" aria-label="Period" style={{ display: 'flex', gap: 6 }}>
            {RANGES.map(([value, label]) => <Button key={label} small tone={hours === value ? 'primary' : 'plain'} aria-pressed={hours === value} onClick={() => setHours(value)}>{label}</Button>)}
          </div>
          <Card title="Vital signs" sub={`${cursor === null ? 'Latest' : 'At'} ${fmtShort(hovered?.recordedAt)} · alarm limits for ${{ NEWBORN: 'a newborn', CHILD: 'a child', ADULT: 'an adult' }[limits.group]}`} action={<Legend items={[]} alarm="Outside the alarm limits" />}>
            <div style={grid('repeat(auto-fit, minmax(330px, 1fr))', '18px 26px')}>
              {VITALS.map(v => {
                const now = v.pair ? (hovered?.systolic ? `${hovered.systolic}/${hovered.diastolic ?? '—'}` : null) : hovered?.[v.key];
                const side = !v.pair && alarmSide(limits, v.key, hovered?.[v.key]);
                return (
                  <div key={v.key}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 2 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: C.label, flex: 1 }}>{v.label}</span>
                      <span style={{ fontSize: 16, fontWeight: 700, color: C.ink }}>{now ?? '—'}</span><span style={{ fontSize: 11, color: C.sub }}>{v.unit}</span>
                      {side && <span style={{ fontSize: 11, fontWeight: 700, color: C.red, display: 'inline-flex', alignItems: 'center' }}>{side === 'low' ? <ArrowDown size={12} /> : <ArrowUp size={12} />}{side === 'low' ? 'Low' : 'High'}</span>}
                    </div>
                    {v.pair && <Legend items={[{ name: 'Systolic', color: SERIES[0] }, { name: 'Diastolic', color: SERIES[1] }]} />}
                    <TimeLines label={v.label} height={v.pair ? 132 : 150} range={range} cursor={cursor} onCursor={setCursor} limits={v.limits ? lines(limits, ...v.limits) : []}
                      series={v.pair ? [{ name: 'Systolic', points: shown.map(f => ({ x: at(f), y: f.systolic })) }, { name: 'Diastolic', points: shown.map(f => ({ x: at(f), y: f.diastolic })) }] : [{ name: v.label, points: shown.map(f => ({ x: at(f), y: f[v.key] })) }]} />
                  </div>
                );
              })}
            </div>
          </Card>
          <Card title="All entries" sub={`${shown.length} entries, newest first`}>
            <div style={{ maxHeight: 420, overflow: 'auto' }}>
              <FlowTable rows={shown} limits={limits} />
            </div>
          </Card>
        </>
      )}
    </Stack>
  );
}

function FlowTable({ rows, limits }) {
  const cell = (key, format = v => v) => r => {
    const v = r[key], side = alarmSide(limits, key, v);
    if (v === null || v === undefined) return <span style={{ color: C.faint }}>—</span>;
    return side ? <strong style={{ color: C.red, whiteSpace: 'nowrap' }}>{side === 'low' ? '▼' : '▲'} {format(v)}</strong> : format(v);
  };
  const right = 'right';
  return <MiniTable rows={rows} columns={[
    { label: 'Time', nowrap: true, render: r => fmtShort(r.recordedAt) },
    { label: 'HR', align: right, render: cell('heartRate') },
    { label: 'BP', align: right, nowrap: true, render: r => (r.systolic ? `${r.systolic}/${r.diastolic ?? '—'}` : <span style={{ color: C.faint }}>—</span>) },
    { label: 'MAP', align: right, render: cell('map') },
    { label: 'SpO₂', align: right, render: cell('spo2') },
    { label: 'RR', align: right, render: cell('respiratoryRate') },
    { label: 'Temp', align: right, render: cell('temperature') },
    { label: 'CVP', align: right, render: cell('cvp') },
    { label: 'GCS', align: right, render: cell('gcs') },
    { label: 'RASS', align: right, render: cell('rass') },
    { label: 'Pain', align: right, render: cell('painScore') },
    { label: 'Glucose', align: right, render: cell('bloodSugar') },
    { label: 'In', align: right, render: cell('intakeMl') },
    { label: 'Urine', align: right, render: cell('urineMl') },
    { label: 'Other out', align: right, render: cell('otherOutputMl') },
    { label: 'Pupils', render: cell('pupils') },
    { label: 'By', nowrap: true, render: r => <span style={{ color: C.sub }}>{r.recordedBy}{r.remarks && <div style={{ whiteSpace: 'normal', minWidth: 160 }}>{r.remarks}</div>}</span> },
  ]} />;
}

// ─── Fluid balance ───────────────────────────────────────────────────────────

const signed = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('en-IN')}`;

export function FluidBalance({ chart, goTo, canAdd }) {
  const { flowsheet, summary, limits } = chart;
  // An ICU day runs from 8 in the morning to 8 the next morning.
  const days = useMemo(() => {
    const list = new Map();
    [...flowsheet].reverse().forEach(f => {
      const d = new Date(at(f) - 8 * 3600000 - 1);
      const key = fmtDate(d);
      const day = list.get(key) || { id: key, intake: 0, urine: 0, other: 0 };
      day.intake += f.intakeMl || 0; day.urine += f.urineMl || 0; day.other += f.otherOutputMl || 0;
      list.set(key, day);
    });
    let total = 0;
    return [...list.values()].map(d => { total += d.intake - d.urine - d.other; return { ...d, balance: d.intake - d.urine - d.other, total }; }).reverse();
  }, [flowsheet]);
  const urine = flowsheet.filter(f => f.urineMl !== null && f.urineMl !== undefined);
  const hours = Math.min(24, Math.max(1, summary.hours));

  return (
    <Stack>
      <Kpis items={[
        { label: 'Intake, last 24 hours', value: `${summary.intake24h.toLocaleString('en-IN')} mL` },
        { label: 'Urine, last 24 hours', value: `${summary.urine24h.toLocaleString('en-IN')} mL`, sub: `about ${Math.round(summary.urine24h / hours)} mL per hour` },
        { label: 'All output, last 24 hours', value: `${summary.output24h.toLocaleString('en-IN')} mL` },
        { label: 'Balance, last 24 hours', value: `${signed(summary.balance24h)} mL`, tone: Math.abs(summary.balance24h) > 2000 ? 'orange' : undefined, sub: summary.balance24h > 2000 ? 'More than 2 litres positive' : undefined },
      ]} />
      <Card title="Balance by ICU day" sub="Each day runs from 08:00 to 08:00" action={canAdd && <Button small icon={Droplets} onClick={() => goTo('flowsheet')}>Chart fluids</Button>}>
        <MiniTable rows={days} empty="No fluids charted yet." columns={[
          { label: 'Day', render: d => d.id },
          { label: 'Intake (mL)', align: 'right', render: d => d.intake.toLocaleString('en-IN') },
          { label: 'Urine (mL)', align: 'right', render: d => d.urine.toLocaleString('en-IN') },
          { label: 'Drains, other (mL)', align: 'right', render: d => d.other.toLocaleString('en-IN') },
          { label: 'Balance (mL)', align: 'right', render: d => <strong>{signed(d.balance)}</strong> },
          { label: 'Since admission (mL)', align: 'right', render: d => signed(d.total) },
        ]} />
      </Card>
      {urine.length > 0 && (
        <ChartCard title="Urine at each entry" sub="mL since the entry before" table={{ rows: urine, columns: [{ label: 'Time', render: r => fmtShort(r.recordedAt) }, { label: 'Urine (mL)', align: 'right', render: r => r.urineMl }, { label: 'By', render: r => r.recordedBy }] }}>
          <TimeLines label="Urine (mL)" height={180} limits={[{ name: 'Low', value: limits.urineLow, side: 'low' }]} series={[{ name: 'Urine', points: urine.map(f => ({ x: at(f), y: f.urineMl })) }]} />
        </ChartCard>
      )}
    </Stack>
  );
}

// ─── Scores ──────────────────────────────────────────────────────────────────

export function Scores({ chart, add, busy, canAdd }) {
  const { scores, limits } = chart;
  const [type, setType] = useState('SOFA');
  const score = SCORES[type];
  const found = useMemo(() => suggestPoints(type, chart), [type, chart]);
  const history = scores.filter(s => s.type === type);

  return (
    <Stack>
      {limits.group !== 'ADULT' && <Note tone="orange">SOFA and APACHE II were made for adults. For {limits.group === 'NEWBORN' ? 'a newborn' : 'a child'} read them with care.</Note>}
      <div role="group" aria-label="Score" style={{ display: 'flex', gap: 6 }}>
        {Object.entries(SCORES).map(([key, s]) => <Button key={key} small tone={type === key ? 'primary' : 'plain'} aria-pressed={type === key} onClick={() => setType(key)}>{s.label}</Button>)}
      </div>
      <Stack columns={canAdd ? 'minmax(0,1.15fr) minmax(0,1fr)' : 1}>
        {canAdd && (
          <Card title={`New ${score.label} score`} sub={score.about}>
            <Form key={type} draftKey={`score-${type}`} columns={type === 'APACHE_II' ? 2 : 1} busy={busy} submitLabel={`Save ${score.label}`}
              initial={Object.fromEntries(Object.entries(found).map(([k, v]) => [k, v.points]))}
              onSubmit={({ recordedAt, ...inputs }) => add('scores', { type, inputs, recordedAt }, saved => `${score.label} ${saved.scores[0]?.total ?? ''} saved`)}
              note={Object.keys(found).length > 0 && <Note icon={TrendingUp}>Lines marked “from the chart” are filled in with the worst reading {type === 'APACHE_II' ? 'of the first 24 hours' : 'of the last 24 hours'}. Check them before you save.</Note>}
              extra={v => {
                const points = score.parts.map(p => v[p.key]).filter(x => x !== '' && x !== undefined).map(Number);
                return <div style={{ marginTop: 14, padding: '10px 14px', borderRadius: 8, background: C.field, border: `1px solid ${C.line}`, fontSize: 13, color: C.sub }}>Total <strong style={{ fontSize: 20, color: C.ink, margin: '0 4px' }}>{points.reduce((a, b) => a + b, 0)}</strong> of {score.max}{points.length < score.parts.length && ` · ${score.parts.length - points.length} line${score.parts.length - points.length === 1 ? '' : 's'} still open`}</div>;
              }}
              fields={[...score.parts.map(p => ({ name: p.key, label: p.label, type: 'select', required: true, numeric: true, options: p.options, hint: found[p.key] ? `From the chart: ${found[p.key].text}` : p.hint })), TIME_FIELD]} />
          </Card>
        )}
        <Stack>
          <ChartCard title={`${score.label} over time`} table={history.length > 1 ? { rows: history, columns: [{ label: 'Time', render: r => fmtShort(r.recordedAt) }, { label: 'Score', align: 'right', render: r => r.total }, { label: 'By', render: r => r.recordedBy }] } : null}>
            {history.length > 1 ? <TimeLines label={score.label} height={170} series={[{ name: score.label, points: history.map(s => ({ x: at(s), y: s.total })) }]} /> : <Empty>{history.length ? 'One score so far. The trend appears from the second one.' : `No ${score.label} score yet.`}</Empty>}
          </ChartCard>
          <Card title="Saved scores">
            {scores.length === 0 && <Empty>No scores yet.</Empty>}
            {scores.map((s, i) => (
              <div key={s.id} style={{ display: 'flex', gap: 12, padding: '9px 0', borderTop: i ? `1px solid ${C.soft}` : 'none' }}>
                <div style={{ width: 44, textAlign: 'center', fontSize: 20, fontWeight: 800, color: C.ink, lineHeight: 1.1 }}>{s.total}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Badge tone="blue">{SCORES[s.type]?.label ?? s.type}</Badge><span style={{ fontSize: 11, color: C.sub }}>{by(s)}</span></div>
                  <div style={{ fontSize: 13, color: C.text, marginTop: 4, lineHeight: 1.45 }}>{s.interpretation}</div>
                  <Parts score={s} />
                </div>
              </div>
            ))}
          </Card>
        </Stack>
      </Stack>
    </Stack>
  );
}

function Parts({ score }) {
  const inputs = JSON.parse(score.inputs || '{}');
  return <div style={{ ...S.sub, marginTop: 3, lineHeight: 1.5 }}>{(SCORES[score.type]?.parts || []).filter(p => inputs[p.key] !== undefined).map(p => `${p.label.replace(/ \(.*/, '')} ${inputs[p.key]}`).join(' · ')}</div>;
}
