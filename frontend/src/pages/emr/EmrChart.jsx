import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity as Pulse, Printer, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C, grid } from '../../components/module/theme';
import { Badge, Button, Card, Chip, Empty, Facts, MiniTable, Note, Pick, RecordShell, Stack, Two } from '../../components/module/ui';
import Form from '../../components/module/Form';
import Columns from '../../components/module/Columns';
import { ResultList } from '../../components/module/charts';
import { useLoad, useRecord } from '../../components/module/hooks';
import { DIAGNOSES, fillFromCode } from '../../components/module/codes';
import { daysBetween, doctorName, fmtDate, fmtShort, fmtSince, fmtTime, isoDate, signedInDoctor, span, unique } from '../../components/module/format';
import { activeAllergies, notesLeft } from '../../components/module/vitals';
import { byTest, measured, outOfRange } from '../../components/module/results';
import { ALLERGY_TYPE, EVENT, FROM, PRIORITY, REFERRAL, SEVERITY, activeProblems, currentMedicines, isOverdue, isWaiting, medicineText, printRecord, specialties } from './emrData';
import { Admissions, Emergencies, Medicines, Referrals, Surgeries, Transfusions, Visits } from './EmrCare';
import { Labs, Radiology, Summaries, VitalSigns } from './EmrResults';

export default function EmrChart({ id, place }) {
  const { user, hasPermission } = useAuth();
  const { data: d, loading, error, reload, busy, run } = useRecord(`/emr/patients/${id}`);
  const doctors = useLoad('/doctors/active');
  const tests = useMemo(() => (d ? byTest(d.labs, d.patient) : []), [d]);
  const p = d?.patient, stay = d?.currentAdmission, go = place.setSection, section = place.section || 'overview';
  const alive = p?.status !== 'DECEASED', waiting = (d?.referrals || []).filter(isWaiting);
  const me = signedInDoctor(doctors.data || [], user);
  const common = {
    d, p, stay, tests, go, base: `/emr/patients/${id}`, run, busy, reload, waiting, me, user, doctors: doctors.data || [], hasPermission,
    mayAdd: alive && hasPermission('EMR_CREATE'), mayChange: alive && hasPermission('EMR_EDIT'),
  };
  const count = list => list?.length || null;
  // What every specialty has to see first, on every section
  const allergies = d ? activeAllergies(d) : [], notes = d ? notesLeft(d) : [], problems = d ? activeProblems(d) : [];

  const sections = [
    { key: 'overview', label: 'Overview' },
    { key: 'timeline', label: 'Timeline', count: count(d?.timeline) },
    { key: 'problems', label: 'Problems', count: count(d && activeProblems(d)) },
    { key: 'allergies', label: 'Allergies', count: count(d && activeAllergies(d)) },
    { key: 'visits', label: 'OPD Visits', tab: 'Care', count: count(d?.appointments) },
    { key: 'emergency', label: 'Emergency', tab: 'Care', count: count(d?.emergencies) },
    { key: 'admissions', label: 'Admissions', tab: 'Care', count: count(d?.admissions) },
    { key: 'medicines', label: 'Medicines', count: count(d && currentMedicines(d)) },
    { key: 'surgeries', label: 'Surgeries', tab: 'Care', count: count(d?.surgeries) },
    { key: 'blood', label: 'Transfusions', tab: 'Care', count: count(d?.transfusions) },
    { key: 'referrals', label: 'Specialist Opinions', tab: 'Care', flag: waiting.length || null, count: count(d?.referrals) },
    { key: 'labs', label: 'Laboratory', tab: 'Results', count: count(tests) },
    { key: 'radiology', label: 'Radiology', tab: 'Results', count: count(d?.radiology) },
    { key: 'vitals', label: 'Vital Signs', tab: 'Results', count: count(d?.vitals) },
    { key: 'summaries', label: 'Discharge Summaries', count: count(d?.dischargeSummaries) },
  ];

  return (
    <RecordShell backLabel="All clinical records" onBack={place.close} patient={p} sections={sections} section={section} onSection={go} loading={loading && !d} error={error} onRetry={reload}
      chips={d && (
        <>
          {!alive ? <Badge>Deceased</Badge> : stay && <Badge tone="blue">In the hospital</Badge>}
          {allergies.map(a => <Chip key={a.id} tone="red" icon={ShieldAlert}>{a.allergen}{a.severity === 'SEVERE' ? ', severe' : ''}</Chip>)}
          {notes.map(n => <span key={n} title="Written down by a nurse, not on the allergy list yet"><Chip tone="orange" icon={ShieldAlert}>{n}</Chip></span>)}
          {!allergies.length && !notes.length && <Chip icon={ShieldCheck}>No allergy on record</Chip>}
          {problems.slice(0, 4).map(x => <Chip key={x.id}>{x.problem}</Chip>)}
          {problems.length > 4 && <Chip>{problems.length - 4} more</Chip>}
        </>
      )}
      facts={d ? [
        stay && ['Bed', stay.bed?.bedNumber], stay && ['Ward', stay.ward?.wardName], stay && ['Doctor', doctorName(stay.doctor)], stay && ['Department', stay.department?.name], stay && ['Admitted', fmtDate(stay.admissionDate)], !stay && ['Phone', p.phone],
      ].filter(Boolean) : []}
      actions={d && <Button icon={Printer} onClick={() => printRecord(d)}>Print summary</Button>}>
      {d && (
        <>
          {section === 'overview' && <Overview {...common} />}
          {section === 'timeline' && <Timeline d={d} />}
          {section === 'problems' && <Problems {...common} />}
          {section === 'allergies' && <Allergies {...common} />}
          {section === 'visits' && <Visits d={d} />}
          {section === 'emergency' && <Emergencies {...common} />}
          {section === 'admissions' && <Admissions {...common} />}
          {section === 'medicines' && <Medicines d={d} />}
          {section === 'surgeries' && <Surgeries d={d} />}
          {section === 'blood' && <Transfusions {...common} />}
          {section === 'referrals' && <Referrals {...common} />}
          {section === 'vitals' && <VitalSigns d={d} stay={stay} />}
          {section === 'labs' && <Labs tests={tests} labs={d.labs} patient={p} />}
          {section === 'radiology' && <Radiology d={d} hasPermission={hasPermission} />}
          {section === 'summaries' && <Summaries d={d} />}
        </>
      )}
    </RecordShell>
  );
}

// ─── Overview ────────────────────────────────────────────────────────────────

const latest = (vitals, key) => { for (let i = vitals.length - 1; i >= 0; i--) if (vitals[i][key] !== null && vitals[i][key] !== undefined) return vitals[i]; return null; };

function Overview({ d, stay, tests, go, waiting, hasPermission }) {
  const navigate = useNavigate();
  const icu = d.icuStays.find(s => s.status === 'ACTIVE');
  const medicines = currentMedicines(d), problems = activeProblems(d), who = specialties(d.timeline);
  const vitals = [
    ['Blood pressure', 'systolic', v => `${v.systolic}/${v.diastolic ?? '—'}`, 'mmHg'], ['Pulse', 'pulse', v => v.pulse, '/min'], ['Oxygen', 'spo2', v => `${v.spo2}%`, ''], ['Temperature', 'temperature', v => v.temperature, '°C'],
    ['Breaths', 'respiratoryRate', v => v.respiratoryRate, '/min'], ['Blood sugar', 'bloodSugar', v => v.bloodSugar, 'mg/dL'], ['Weight', 'weight', v => v.weight, 'kg'],
  ].map(([label, key, show, unit]) => ({ label, unit, v: latest(d.vitals, key), show })).filter(x => x.v);
  const outside = outOfRange(measured(d.labs, d.patient));
  // Results that are words, such as "Pus cells full field", have no place on a scale
  const inWords = tests.filter(t => t.latest?.flags.length && !t.latest.values.some(v => v.side));
  const more = (target, label = 'Show all') => <Button small onClick={() => go(target)}>{label}</Button>;

  return (
    <Columns
      left={[
        stay && (
          <Card key="stay" title="In the hospital now" action={<div style={{ display: 'flex', gap: 8 }}>{icu && hasPermission('ICU_VIEW') && <Button small onClick={() => navigate(`/icu?id=${icu.id}`)}>ICU chart</Button>}{more('admissions', 'Stay')}</div>}>
            <Facts columns={3} items={[['Admitted for', stay.admissionReason, true], ['Admission', stay.admissionNumber], ['Since', `${fmtDate(stay.admissionDate)} (${span(stay.admissionDate)})`], ['Ward and bed', stay.ward?.wardName && <>{stay.ward.wardName}{stay.bed && <>, <span style={{ whiteSpace: 'nowrap' }}>{stay.bed.bedNumber}</span></>}</>], ['Doctor', doctorName(stay.doctor)], ['Department', stay.department?.name], ['Payer', stay.payer]]} />
          </Card>
        ),
        <Card key="signs" title="Latest vital signs" action={vitals.length > 0 && more('vitals', 'Charts')}>
          {!vitals.length ? <Empty>No vital signs yet.</Empty> : (
            <div style={grid('repeat(auto-fill, minmax(124px, 1fr))', 12)}>
              {vitals.map(({ label, unit, v, show }) => <div key={label}><div style={{ fontSize: 13, color: C.mut }}>{label}</div><div style={{ fontSize: 19, fontWeight: 600, color: C.ink, whiteSpace: 'nowrap' }}>{show(v)} <span style={{ fontSize: 13, fontWeight: 400, color: C.mut }}>{unit}</span></div><div style={{ fontSize: 13, color: C.mut }}>{daysBetween(v.at) > 300 ? fmtDate(v.at) : fmtShort(v.at)}</div></div>)}
            </div>
          )}
        </Card>,
        <Card key="results" title="Results out of range" action={tests.length > 0 && more('labs')}>
          {!outside.length && !inWords.length && <Empty>{tests.length ? 'The latest results are all in their range.' : 'No laboratory results yet.'}</Empty>}
          {outside.length > 0 && <ResultList rows={outside} most={8} columns={2} />}
          {inWords.map((t, i) => <div key={t.name} className="pair" style={{ padding: '9px 0', borderTop: i || outside.length ? `1px solid ${C.line}` : 0 }}><span><strong>{t.name}</strong> <span className="aside">{fmtSince(t.latest.reportedAt)}</span><span className="second" style={{ color: C.ink }}>{t.latest.result} {t.latest.unit}</span></span><Flags flags={t.latest.flags} /></div>)}
        </Card>,
      ]}
      right={[
        waiting.length > 0 && (
          <Card key="waiting" title="Opinions waiting" action={more('referrals', 'Open')}>
            {waiting.map((r, i) => (
              <div key={r.id} style={{ padding: '10px 0', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 6px' }}><strong style={{ flex: 1 }}>{r.toDepartment?.name}</strong>{r.priority !== 'ROUTINE' && <Badge tone={PRIORITY[r.priority].tone}>{PRIORITY[r.priority].label}</Badge>}<Badge tone={REFERRAL[r.status].tone}>{REFERRAL[r.status].label}</Badge></div>
                <div style={{ marginTop: 3 }}>{r.reason}</div>
                <span className="second" style={{ color: isOverdue(r) ? C.red : undefined }}>asked {span(r.requestedAt)} ago{isOverdue(r) ? ', overdue' : ''}</span>
              </div>
            ))}
          </Card>
        ),
        <Card key="problems" title="Current problems" action={more('problems', 'Open')}>
          {problems.length === 0 ? <Empty>No problem on the list.</Empty> : problems.map((x, i) => <div key={x.id} style={{ padding: '7px 0', borderTop: i ? `1px solid ${C.line}` : 'none' }}><div style={{ fontSize: 14, fontWeight: 600, color: C.ink }}>{x.problem}</div><div style={{ fontSize: 13, color: C.mut }}>{[x.icd10Code, x.specialty, x.onsetDate && `since ${fmtDate(x.onsetDate)}`].filter(Boolean).join(' · ')}</div></div>)}
        </Card>,
      ]}
      extra={[
        <Card key="medicines" title={stay ? 'Medicines in the ward' : 'Medicines at home'} sub={!stay && medicines[0] ? `From ${FROM[medicines[0].source][1]} on ${fmtDate(medicines[0].date)}` : undefined} action={medicines.length > 0 && more('medicines')}>
          {medicines.length === 0 ? <Empty>No medicines on record.</Empty> : <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: C.ink, lineHeight: 1.75 }}>{medicines.flatMap(medicineText).slice(0, 10).map((x, i) => <li key={i}>{x}</li>)}</ul>}
        </Card>,
        <Card key="who" title="Departments involved">
          {who.length === 0 ? <Empty>No visit yet.</Empty> : who.map((s, i) => <div key={s.name} style={{ display: 'flex', gap: 10, padding: '7px 0', borderTop: i ? `1px solid ${C.line}` : 'none' }}><div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 14, fontWeight: 600, color: C.ink }}>{s.name}</div><div style={{ fontSize: 13, color: C.mut }}>{s.by}</div></div><div style={{ textAlign: 'right', fontSize: 13, color: C.mut }}>last on<div style={{ color: C.ink, fontSize: 13 }}>{fmtDate(s.last)}</div></div></div>)}
        </Card>,
        <Card key="last" title="Last entries" action={d.timeline.length > 0 && more('timeline')}>
          {d.timeline.length === 0 ? <Empty>Nothing yet.</Empty> : d.timeline.slice(0, 5).map((e, i) => <div key={i} style={{ padding: '7px 0', borderTop: i ? `1px solid ${C.line}` : 'none' }}><div style={{ fontSize: 14, color: C.ink, fontWeight: 600 }}>{e.title}</div>{e.details && <div style={{ fontSize: 13, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={e.details}>{e.details}</div>}<div style={{ fontSize: 13, color: C.mut }}>{[EVENT[e.type].label, e.by, fmtShort(e.at)].filter(Boolean).join(' · ')}</div></div>)}
        </Card>,
      ]} />
  );
}

const Flags = ({ flags }) => <span style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>{flags.map(f => <Badge key={f.label} tone={f.tone}>{f.label}</Badge>)}</span>;

// ─── Timeline ────────────────────────────────────────────────────────────────

function Timeline({ d }) {
  const [type, setType] = useState('');
  const [department, setDepartment] = useState('');
  const [shown, setShown] = useState(80);
  const rows = d.timeline.filter(e => (!type || e.type === type) && (!department || e.department === department));
  const days = [];
  rows.slice(0, shown).forEach(e => { const day = e.at.slice(0, 10); if (days[days.length - 1]?.day !== day) days.push({ day, list: [] }); days[days.length - 1].list.push(e); });
  const ago = day => { const n = daysBetween(day); return n === 0 ? 'today' : n === 1 ? 'yesterday' : n < 60 ? `${n} days ago` : `${Math.round(n / 30.4)} months ago`; };

  return (
    <Card title="Everything in order" sub="All departments, newest first" action={<div style={{ display: 'flex', gap: 8 }}><Pick label="Kind" value={type} onChange={setType} all="All entries" options={Object.keys(EVENT).filter(k => d.timeline.some(e => e.type === k)).map(value => ({ value, label: EVENT[value].label }))} width={160} /><Pick label="Department" value={department} onChange={setDepartment} all="All departments" options={unique(d.timeline.map(e => e.department))} /></div>}>
      {days.length === 0 && <Empty>No entry matches.</Empty>}
      {days.map(({ day, list }) => (
        <div key={day} style={{ ...grid('104px minmax(0,1fr)', 16), padding: '12px 0', borderTop: `1px solid ${C.line}` }}>
          <div><div style={{ fontSize: 14, fontWeight: 600, color: C.ink }}>{fmtDate(day)}</div><div style={{ fontSize: 13, color: C.mut }}>{ago(day)}</div></div>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }}>
            {list.map((e, i) => (
              <li key={i} style={grid('62px 132px minmax(0,1fr)', 10)}>
                <span style={{ fontSize: 13, color: C.mut, whiteSpace: 'nowrap', paddingTop: 1 }}>{fmtTime(e.at)}</span><span><Badge tone={EVENT[e.type].tone}>{EVENT[e.type].label}</Badge></span>
                <div style={{ minWidth: 0 }}><div style={{ fontSize: 14, fontWeight: 600, color: C.ink }}>{e.title}</div>{e.details?.trim() && <div style={{ fontSize: 14, color: 'var(--mut)', lineHeight: 1.5, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{e.details}</div>}<div className="second">{[e.by, e.department].filter(Boolean).join(' · ')}</div></div>
              </li>
            ))}
          </ol>
        </div>
      ))}
      {rows.length > shown && <div style={{ textAlign: 'center', paddingTop: 12 }}><Button small onClick={() => setShown(n => n + 80)}>Show more ({rows.length - shown} left)</Button></div>}
    </Card>
  );
}

// ─── Problems and allergies ──────────────────────────────────────────────────

function Problems({ d, base, run, busy, mayAdd, mayChange }) {
  const departments = useLoad(mayAdd ? '/departments' : null);
  const active = activeProblems(d), over = d.problems.filter(x => x.status !== 'ACTIVE');
  const set = (x, resolved) => run('put', `${base}/problems/${x.id}`, { resolved }, resolved ? `${x.problem} is marked as resolved` : `${x.problem} is active again`);
  const columns = [
    { label: 'Problem', render: x => <Two top={<strong style={{ color: C.ink }}>{x.problem}</strong>} bottom={x.notes} /> }, { label: 'ICD-10', render: x => (x.icd10Code ? <Chip mono>{x.icd10Code}</Chip> : '—') }, { label: 'Specialty', render: x => <Two top={x.specialty} bottom={x.recordedBy && `by ${x.recordedBy}`} /> }, { label: 'Since', nowrap: true, render: x => fmtDate(x.onsetDate) },
  ];
  return (
    <Stack side columns={mayAdd ? 'minmax(0,1.7fr) minmax(0,1fr)' : 1}>
      <Stack>
        <Card title="Current problems" sub="Long-term conditions every specialty should know about">
          <MiniTable rows={active} empty="No problem on the list." columns={[...columns, mayChange && { label: '', align: 'right', render: x => <Button small busy={busy} onClick={() => set(x, true)}>Resolved</Button> }].filter(Boolean)} />
        </Card>
        {over.length > 0 && <Card title="Resolved"><MiniTable rows={over} columns={[...columns, { label: 'Resolved on', nowrap: true, render: x => fmtDate(x.resolvedDate) }, mayChange && { label: '', align: 'right', render: x => <Button small busy={busy} onClick={() => set(x, false)}>Active again</Button> }].filter(Boolean)} /></Card>}
      </Stack>
      {mayAdd && (
        <Card title="Add a problem">
          <Form draftKey="problem" columns="repeat(auto-fit, minmax(155px, 1fr))" busy={busy} submitLabel="Add problem" change={fillFromCode('icd10Code', 'problem')} onSubmit={body => run('post', `${base}/problems`, body, `${body.problem} is on the problem list`)} fields={[
            { name: 'icd10Code', label: 'ICD-10 code', suggestions: DIAGNOSES, maxLength: 20, hint: 'Type a code or a word' }, { name: 'onsetDate', label: 'Since', type: 'date', max: isoDate() }, { name: 'problem', label: 'Problem', required: true, span: 'all', maxLength: 200 },
            { name: 'specialty', label: 'Specialty in charge', type: 'select', span: 'all', options: (departments.data || []).map(x => x.name) }, { name: 'notes', label: 'Notes', type: 'textarea', rows: 2, maxLength: 1000 },
          ]} />
        </Card>
      )}
    </Stack>
  );
}

const ALLERGENS = ['Penicillin', 'Amoxicillin', 'Cephalosporins', 'Sulfonamides', 'Aspirin', 'Ibuprofen', 'Diclofenac', 'Ciprofloxacin', 'Iodinated contrast', 'Latex', 'Peanuts', 'Shellfish', 'Eggs', 'Milk', 'Dust', 'Pollen'];

function Allergies({ d, base, run, busy, mayAdd, mayChange }) {
  const [from, setFrom] = useState('');
  const active = activeAllergies(d), off = d.allergies.filter(a => a.status !== 'ACTIVE'), notes = notesLeft(d);
  const set = (a, on) => run('put', `${base}/allergies/${a.id}`, { active: on }, on ? `${a.allergen} is on the allergy list again` : `${a.allergen} is no longer on the allergy list`);
  const columns = [
    { label: 'Allergy', render: a => <Two top={<strong style={{ color: a.status === 'ACTIVE' ? C.red : C.ink }}>{a.allergen}</strong>} bottom={ALLERGY_TYPE[a.type]} /> }, { label: 'Reaction', render: a => <Two top={a.reaction} bottom={a.notes} /> }, { label: 'Severity', render: a => (a.severity ? <Badge tone={SEVERITY[a.severity]?.tone}>{SEVERITY[a.severity]?.label ?? a.severity}</Badge> : '—') }, { label: 'Recorded by', render: a => <Two top={a.recordedBy} bottom={a.createdDate && fmtDate(a.createdDate)} /> },
  ];
  return (
    <Stack side columns={mayAdd ? 'minmax(0,1.7fr) minmax(0,1fr)' : 1}>
      <Stack>
        <Card title="Known allergies" sub="Shown at the top of the record for every department">
          <MiniTable rows={active} empty="No allergy is on the list." columns={[...columns, mayChange && { label: '', align: 'right', render: a => <Button small busy={busy} onClick={() => set(a, false)}>Not valid</Button> }].filter(Boolean)} />
        </Card>
        {notes.length > 0 && (
          <Card title="Written down by the nurses" sub="From triage and the nursing assessment, not on the list yet">
            {notes.map(n => <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '6px 0', fontSize: 14, color: C.ink }}><span style={{ flex: 1 }}>{n}</span>{mayAdd && <Button small tone="soft" onClick={() => setFrom(n)}>Add to list</Button>}</div>)}
          </Card>
        )}
        {off.length > 0 && <Card title="No longer valid"><MiniTable rows={off} columns={[...columns, mayChange && { label: '', align: 'right', render: a => <Button small busy={busy} onClick={() => set(a, true)}>Valid again</Button> }].filter(Boolean)} /></Card>}
      </Stack>
      {mayAdd && (
        <Card title="Add an allergy">
          <Form key={from} draftKey={from ? undefined : 'allergy'} columns={2} busy={busy} submitLabel="Add allergy" initial={{ allergen: from, type: 'DRUG' }} onSubmit={async body => { const ok = await run('post', `${base}/allergies`, body, `${body.allergen} is on the allergy list`); if (ok) setFrom(''); return ok; }} fields={[
            { name: 'allergen', label: 'Allergic to', required: true, span: 'all', maxLength: 150, suggestions: ALLERGENS }, { name: 'type', label: 'Kind', type: 'select', required: true, options: Object.entries(ALLERGY_TYPE).map(([value, label]) => ({ value, label })) }, { name: 'severity', label: 'Severity', type: 'select', required: true, options: Object.entries(SEVERITY).map(([value, { label }]) => ({ value, label })) },
            { name: 'reaction', label: 'Reaction', required: true, span: 'all', maxLength: 255, suggestions: ['Skin rash', 'Itching and hives', 'Swelling of face or lips', 'Breathing difficulty', 'Anaphylaxis', 'Vomiting'] }, { name: 'notes', label: 'Notes', type: 'textarea', rows: 2, maxLength: 1000 },
          ]} note={from ? <Note>From the nurse's note: {from}</Note> : null} />
        </Card>
      )}
    </Stack>
  );
}
