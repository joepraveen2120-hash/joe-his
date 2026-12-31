import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Images, Printer } from 'lucide-react';
import { openDicomViewer } from '../../utils/api';
import { C, grid } from '../../components/module/theme';
import { Badge, Button, Card, Empty, Facts, Fold, MiniTable, Note, Pick, SearchBox, Stack, Two } from '../../components/module/ui';
import ResultTable from '../../components/module/ResultTable';
import { ChartCard, TimeLines } from '../../components/module/charts';
import { daysFromNow, doctorName, fmtDate, fmtDateTime, fmtShort, fmtTime, matches, plural, toDate, words } from '../../components/module/format';
import { CONDITIONS, TYPE, printSummary } from '../discharge/dischargeData';
import { SOURCE } from './emrData';

const ms = v => toDate(v).getTime();

// ─── Vital signs ─────────────────────────────────────────────────────────────

const VITALS = [
  { key: 'pulse', label: 'Pulse', unit: '/min' }, { key: 'pressure', label: 'Blood pressure', unit: 'mmHg', pair: true }, { key: 'spo2', label: 'Oxygen saturation', unit: '%' }, { key: 'temperature', label: 'Temperature', unit: '°C' },
  { key: 'respiratoryRate', label: 'Breaths', unit: '/min' }, { key: 'bloodSugar', label: 'Blood sugar', unit: 'mg/dL' }, { key: 'weight', label: 'Weight', unit: 'kg' },
];

export function VitalSigns({ d, stay }) {
  const [period, setPeriod] = useState(stay ? 'STAY' : 'ALL');
  const [cursor, setCursor] = useState(null);
  const from = { STAY: stay?.admissionDate, MONTH: daysFromNow(-30), YEAR: daysFromNow(-365) }[period];
  const rows = useMemo(() => d.vitals.filter(v => !from || v.at >= from), [d.vitals, from]);
  const range = rows.length > 1 ? [ms(rows[0].at), ms(rows[rows.length - 1].at)] : undefined;
  const has = v => rows.filter(r => (r[v.pair ? 'systolic' : v.key] ?? null) !== null);
  const charts = VITALS.map(v => ({ ...v, rows: has(v) })).filter(v => v.rows.length > 1), single = VITALS.map(v => ({ ...v, rows: has(v) })).filter(v => v.rows.length === 1);
  const text = (v, r) => (v.pair ? `${r.systolic}/${r.diastolic ?? '—'}` : r[v.key]);
  // The reading under the crosshair, or the latest one
  const at = v => (cursor === null ? v.rows[v.rows.length - 1] : v.rows.reduce((best, r) => (Math.abs(ms(r.at) - cursor) < Math.abs(ms(best.at) - cursor) ? r : best)));

  return (
    <ChartCard title="Vital signs" sub={rows.length ? `${plural(rows.length, 'reading')} from OPD, triage, emergency, the wards and the ICU` : undefined} table={{ rows: [...rows].reverse(), columns: [{ label: 'Time', nowrap: true, render: r => fmtDateTime(r.at) }, { label: 'Where', render: r => SOURCE[r.source] ?? r.source }, ...VITALS.map(v => ({ label: `${v.label} (${v.unit})`, align: 'right', render: r => ((r[v.pair ? 'systolic' : v.key] ?? null) === null ? '—' : text(v, r)) }))] }}
      action={<Pick label="Period" value={period} onChange={p => { setPeriod(p); setCursor(null); }} all={null} width={160} options={[stay && { value: 'STAY', label: 'This stay' }, { value: 'MONTH', label: 'Last 30 days' }, { value: 'YEAR', label: 'Last 12 months' }, { value: 'ALL', label: 'All readings' }].filter(Boolean)} />}>
      {rows.length === 0 && <Empty>No readings in this period.</Empty>}
      <div style={grid('repeat(auto-fit, minmax(330px, 1fr))', '20px 26px')}>
        {charts.map(v => {
          const r = at(v);
          return (
            <div key={v.key}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 2 }}><strong style={{ fontSize: 14, color: C.ink }}>{v.label}</strong><span style={{ fontSize: 19, fontWeight: 600, color: C.ink }}>{text(v, r)}</span><span style={{ fontSize: 13, color: C.mut }}>{v.unit} · {fmtShort(r.at)}</span></div>
              <TimeLines label={v.label} band={!!v.pair} range={range} cursor={cursor} onCursor={setCursor}
                series={v.pair ? [{ name: 'Systolic', points: v.rows.map(x => ({ x: ms(x.at), y: x.systolic })) }, { name: 'Diastolic', points: v.rows.map(x => ({ x: ms(x.at), y: x.diastolic })) }] : [{ name: v.label, points: v.rows.map(x => ({ x: ms(x.at), y: x[v.key] })) }]} />
            </div>
          );
        })}
      </div>
      {single.length > 0 && <div style={{ marginTop: charts.length ? 18 : 0 }}><Facts columns={4} items={single.map(v => [v.label, `${text(v, v.rows[0])} ${v.unit}, ${fmtShort(v.rows[0].at)}`])} /></div>}
    </ChartCard>
  );
}

// ─── Laboratory ──────────────────────────────────────────────────────────────

export function Labs({ tests, labs, patient }) {
  const [name, setName] = useState(() => (tests.find(t => t.series.length && t.latest.flags.length) ?? tests.find(t => t.series.length) ?? tests.find(t => t.latest) ?? tests[0])?.name);
  const [search, setSearch] = useState('');
  const test = tests.find(t => t.name === name), waiting = labs.filter(l => l.result === null && l.status !== 'REJECTED');
  if (!tests.length) return <Card title="Laboratory"><Empty>No laboratory test yet.</Empty></Card>;
  return (
    <Stack columns="minmax(0,1.45fr) minmax(0,1fr)">
      <Stack>
        <Card title="Latest result of each test" action={tests.length > 8 && <SearchBox value={search} onChange={setSearch} placeholder="Search test…" width={190} />}>
          <ResultTable rows={tests.filter(t => t.latest && matches(search, t.name, t.category)).map(t => ({ ...t.latest, times: t.done.length }))} patient={patient} empty={search ? 'No test matches.' : 'No result has been released yet.'}
            about={l => <Two top={<strong>{l.testName}</strong>} bottom={fmtDate(l.reportedAt)} />}
            act={l => <Button small tone="soft" aria-pressed={l.testName === name} aria-label={`${l.times > 1 ? `All ${l.times} results` : 'Show the result'} of ${l.testName}`} onClick={() => setName(l.testName)}>{l.times > 1 ? `All ${l.times}` : 'Show'}</Button>} />
        </Card>
        {waiting.length > 0 && <Card title="Waiting for the result"><MiniTable rows={waiting} columns={[{ label: 'Test', render: l => <Two top={l.testName} bottom={l.orderNumber} /> }, { label: 'Ordered', nowrap: true, render: l => fmtShort(l.orderedAt) }, { label: 'Status', render: l => <Badge tone="orange">{words(l.status)}</Badge> }]} /></Card>}
      </Stack>
      {test && (
        <Stack>
          {test.series.length > 0 && (
            <Card title={`${test.name} over time`}>
              {test.series.map((s, i) => (
                <div key={s.part ?? ''} style={{ marginTop: i ? 16 : 0 }}>
                  {s.part && <><strong style={{ fontSize: 14, color: C.ink }}>{s.title.name}</strong> <span className="aside">{s.title.unit}</span></>}
                  <TimeLines label={s.title.name} height={s.part ? 120 : 170} limits={[s.low !== undefined && { name: 'Low', value: s.low, side: 'low' }, s.high !== undefined && { name: 'High', value: s.high, side: 'high' }].filter(Boolean)} series={[{ name: s.title.name, points: s.points.map(x => ({ x: ms(x.at), y: x.value })) }]} />
                </div>
              ))}
            </Card>
          )}
          <Card title={test.series.length ? 'All results' : test.name} sub={test.category ? words(test.category) : undefined}>
            <ResultTable rows={test.done} patient={patient} head="Date" normal={false} about={l => <Two top={<strong>{fmtDate(l.reportedAt)}</strong>} bottom={fmtTime(l.reportedAt)} />} />
          </Card>
        </Stack>
      )}
    </Stack>
  );
}

// ─── Radiology ───────────────────────────────────────────────────────────────

export function Radiology({ d, hasPermission }) {
  const navigate = useNavigate();
  if (!d.radiology.length) return <Card title="Radiology"><Empty>No examination yet.</Empty></Card>;
  const ready = r => ['APPROVED', 'DELIVERED'].includes(r.status);
  return (
    <Stack gap={10}>
      {d.radiology.map((r, i) => (
        <Fold key={r.id} first={i === 0} title={r.procedure} sub={[r.modality, fmtDateTime(r.approvedAt ?? r.scheduledAt ?? r.createdDate), r.orderNumber].filter(Boolean).join(' · ')} badges={<Badge tone={ready(r) ? 'green' : 'orange'}>{ready(r) ? 'Reported' : words(r.status)}</Badge>}>
          {ready(r) ? <Facts items={[['Impression', r.impression, true], ['Findings', r.findings, true], ['Recommendation', r.recommendation, true], ['Asked because of', r.clinicalHistory, true], ['Radiologist', doctorName(r.radiologist)], ['Requested by', doctorName(r.referringDoctor)]]} /> : <Note style={{ marginBottom: 0 }}>The report is not approved yet.</Note>}
          {hasPermission('RADIOLOGY_VIEW') && (
            <div style={{ marginTop: 14 }}>
              {r.studyInstanceUid
                ? <Button small tone="primary" icon={Images} onClick={() => openDicomViewer(r.studyInstanceUid)}>View {plural(r.imageCount || 1, 'image')}</Button>
                : <Button small onClick={() => navigate(`/radiology?id=${r.id}`)}>Open in radiology</Button>}
            </div>
          )}
        </Fold>
      ))}
    </Stack>
  );
}

// ─── Discharge summaries ─────────────────────────────────────────────────────

export function Summaries({ d }) {
  if (!d.dischargeSummaries.length) return <Card title="Discharge Summaries"><Empty>{d.currentAdmission ? 'The summary appears here once the patient has left.' : 'No discharge summary on record.'}</Empty></Card>;
  return (
    <Stack gap={10}>
      {[...d.dischargeSummaries].sort((a, b) => String(b.dischargedAt).localeCompare(String(a.dischargedAt))).map((s, i) => (
        <Fold key={s.id} first={i === 0} title={s.finalDiagnosis || 'Discharge summary'} sub={[s.admission?.admissionNumber, s.admission?.department?.name, `${fmtDate(s.admission?.admissionDate)} to ${fmtDate(s.dischargedAt)}`].filter(Boolean).join(' · ')} badges={<>{s.icd10Code && <Badge>{s.icd10Code}</Badge>}{s.dischargeType && s.dischargeType !== 'REGULAR' && <Badge tone={TYPE[s.dischargeType]?.tone}>{TYPE[s.dischargeType]?.label ?? words(s.dischargeType)}</Badge>}</>}>
          <Facts items={[['Complaints at admission', s.chiefPresentingComplaints, true], ['Course in the hospital', s.hospitalCourse, true], ['Important findings', s.significantFindings, true], ['Procedures', s.proceduresPerformed, true], ['Condition', CONDITIONS.find(o => o.value === s.conditionAtDischarge)?.label], ['Doctor', doctorName(s.admission?.doctor)],
            ['Medicines to take at home', s.medicationsOnDischarge, true], ['Diet', s.dietaryAdvice], ['Activity', s.activityRestrictions], ['Follow-up', [s.followUpInstructions, s.followUpDate && `On ${fmtDate(s.followUpDate)}`].filter(Boolean).join('\n'), true], ['When to come back at once', s.returnToHospitalWarnings, true], ['Other notes', s.additionalNotes, true]]} />
          <div style={{ marginTop: 14 }}><Button small icon={Printer} onClick={() => printSummary({ admission: s.admission, dischargeType: s.dischargeType, exitedAt: s.dischargedAt, summaryApprovedAt: s.dischargedAt }, s)}>Print summary</Button></div>
        </Fold>
      ))}
    </Stack>
  );
}
