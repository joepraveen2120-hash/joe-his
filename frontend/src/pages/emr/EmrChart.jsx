import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity as Pulse, BedDouble, ClipboardList, FileText, FlaskConical, History, ListChecks, MessageCircleQuestion, Pill, Printer, ScanLine, Scissors, ShieldAlert, Stethoscope } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C, grid } from '../../components/module/theme';
import { Badge, Button, Card, Chip, Empty, Facts, MiniTable, Note, Pick, RecordShell, Stack, Two } from '../../components/module/ui';
import Form from '../../components/module/Form';
import { useLoad, useRecord } from '../../components/module/hooks';
import { DIAGNOSES, fillFromCode } from '../../components/module/codes';
import { daysBetween, doctorName, fmtDate, fmtShort, fmtTime, isoDate, signedInDoctor, span, unique } from '../../components/module/format';
import { ALLERGY_TYPE, EVENT, PRIORITY, REFERRAL, SEVERITY, activeAllergies, activeProblems, byTest, currentMedicines, isOverdue, isWaiting, medicineText, notesLeft, printRecord, specialties } from './emrData';
import { Admissions, Medicines, Referrals, Surgeries, Visits } from './EmrCare';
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

  const sections = [
    { key: 'overview', label: 'Overview', icon: ClipboardList, group: 'Record' },
    { key: 'timeline', label: 'Timeline', icon: History, group: 'Record', count: count(d?.timeline) },
    { key: 'problems', label: 'Problems', icon: ListChecks, group: 'Record', count: count(d && activeProblems(d)) },
    { key: 'allergies', label: 'Allergies', icon: ShieldAlert, group: 'Record', count: count(d && activeAllergies(d)) },
    { key: 'visits', label: 'OPD Visits', icon: Stethoscope, group: 'Care', count: count(d?.appointments) },
    { key: 'admissions', label: 'Admissions', icon: BedDouble, group: 'Care', count: count(d?.admissions) },
    { key: 'medicines', label: 'Medicines', icon: Pill, group: 'Care', count: count(d && currentMedicines(d)) },
    { key: 'surgeries', label: 'Surgeries', icon: Scissors, group: 'Care', count: count(d?.surgeries) },
    { key: 'referrals', label: 'Specialist Opinions', icon: MessageCircleQuestion, group: 'Care', flag: waiting.length ? `${waiting.length} open` : null, count: count(d?.referrals) },
    { key: 'vitals', label: 'Vital Signs', icon: Pulse, group: 'Results', count: count(d?.vitals) },
    { key: 'labs', label: 'Laboratory', icon: FlaskConical, group: 'Results', count: count(tests) },
    { key: 'radiology', label: 'Radiology', icon: ScanLine, group: 'Results', count: count(d?.radiology) },
    { key: 'summaries', label: 'Discharge Summaries', icon: FileText, group: 'Results', count: count(d?.dischargeSummaries) },
  ];

  return (
    <RecordShell backLabel="Back to Clinical Records" onBack={place.close} patient={p} sections={sections} section={section} onSection={go} loading={loading && !d} error={error} onRetry={reload}
      right={d && (stay ? <><div style={{ color: C.ink, fontWeight: 600, fontSize: 13 }}>{doctorName(stay.doctor)}</div><div>{[stay.ward?.wardName, stay.bed?.bedNumber].filter(Boolean).join(', ')} · since {fmtDate(stay.admissionDate)}</div></> : p.phone && <div>{p.phone}</div>)}
      actions={d && <>{!alive ? <Badge>Deceased</Badge> : stay && <Badge tone="purple">In hospital</Badge>}<Button small icon={Printer} onClick={() => printRecord(d)}>Print Summary</Button></>}
      banner={d && <Alerts d={d} go={go} />}>
      {d && (
        <>
          {section === 'overview' && <Overview {...common} />}
          {section === 'timeline' && <Timeline d={d} />}
          {section === 'problems' && <Problems {...common} />}
          {section === 'allergies' && <Allergies {...common} />}
          {section === 'visits' && <Visits d={d} />}
          {section === 'admissions' && <Admissions {...common} />}
          {section === 'medicines' && <Medicines d={d} />}
          {section === 'surgeries' && <Surgeries d={d} />}
          {section === 'referrals' && <Referrals {...common} />}
          {section === 'vitals' && <VitalSigns d={d} stay={stay} />}
          {section === 'labs' && <Labs tests={tests} labs={d.labs} />}
          {section === 'radiology' && <Radiology d={d} hasPermission={hasPermission} />}
          {section === 'summaries' && <Summaries d={d} />}
        </>
      )}
    </RecordShell>
  );
}

/** What every specialty has to see first, on every section. */
function Alerts({ d, go }) {
  const allergies = activeAllergies(d), notes = notesLeft(d), problems = activeProblems(d);
  const part = (label, target, children) => <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0 }}><button type="button" onClick={() => go(target)} style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, color: C.label }}>{label}</button>{children}</div>;
  return (
    <div style={{ display: 'flex', gap: '6px 28px', flexWrap: 'wrap', background: C.white, borderBottom: `1px solid ${C.line}`, padding: '8px 24px', flexShrink: 0 }}>
      {part('Allergies', 'allergies', allergies.length || notes.length ? <>{allergies.map(a => <Badge key={a.id} tone="red" title={a.reaction}>{a.allergen}{a.severity === 'SEVERE' ? ', severe' : ''}</Badge>)}{notes.map(n => <Badge key={n} tone="orange" title="Written down by a nurse, not on the allergy list yet">{n}</Badge>)}</> : <span style={{ fontSize: 12, color: C.sub }}>None on record</span>)}
      {part('Problems', 'problems', problems.length ? <>{problems.slice(0, 5).map(x => <Badge key={x.id} title={[x.icd10Code, x.specialty].filter(Boolean).join(', ')}>{x.problem}</Badge>)}{problems.length > 5 && <span style={{ fontSize: 12, color: C.sub }}>and {problems.length - 5} more</span>}</> : <span style={{ fontSize: 12, color: C.sub }}>None on record</span>)}
    </div>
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
  const outside = tests.filter(t => t.latest?.flags.length).sort((a, b) => Number(b.latest.critical) - Number(a.latest.critical));
  const more = (target, label = 'Show All') => <Button small onClick={() => go(target)}>{label}</Button>;

  return (
    <Stack columns="minmax(0,1.35fr) minmax(0,1fr)">
      <Stack>
        {stay && (
          <Card title="In the hospital now" action={<div style={{ display: 'flex', gap: 8 }}>{icu && hasPermission('ICU_VIEW') && <Button small onClick={() => navigate(`/icu?id=${icu.id}`)}>ICU Chart</Button>}{more('admissions', 'Stay')}</div>}>
            <Facts columns={3} items={[['Admitted for', stay.admissionReason, true], ['Admission', stay.admissionNumber], ['Since', `${fmtDate(stay.admissionDate)} (${span(stay.admissionDate)})`], ['Ward and bed', [stay.ward?.wardName, stay.bed?.bedNumber].filter(Boolean).join(', ')], ['Doctor', doctorName(stay.doctor)], ['Department', stay.department?.name], ['Payer', stay.payer]]} />
          </Card>
        )}
        <Card title="Latest vital signs" action={vitals.length > 0 && more('vitals', 'Charts')}>
          {!vitals.length ? <Empty>No vital signs yet.</Empty> : (
            <div style={grid('repeat(auto-fit, minmax(104px, 1fr))', 12)}>
              {vitals.map(({ label, unit, v, show }) => <div key={label}><div style={{ fontSize: 11, color: C.sub }}>{label}</div><div style={{ fontSize: 18, fontWeight: 700, color: C.ink, whiteSpace: 'nowrap' }}>{show(v)} <span style={{ fontSize: 11, fontWeight: 400, color: C.sub }}>{unit}</span></div><div style={{ fontSize: 11, color: C.sub }}>{daysBetween(v.at) > 300 ? fmtDate(v.at) : fmtShort(v.at)}</div></div>)}
            </div>
          )}
        </Card>
        <Card title="Results outside the range" sub="Latest result of each test" action={tests.length > 0 && more('labs')}>
          <MiniTable rows={outside.slice(0, 8)} rowKey={t => t.name} empty={tests.length ? 'The latest results are all inside their range.' : 'No laboratory results yet.'} columns={[
            { label: 'Test', render: t => <Two top={t.name} bottom={fmtDate(t.latest.reportedAt)} /> }, { label: 'Result', render: t => <strong style={{ color: C.ink }}>{t.latest.result} <span style={{ fontWeight: 400, color: C.sub }}>{t.latest.unit}</span></strong> }, { label: '', render: t => <Flags flags={t.latest.flags} /> },
          ]} />
        </Card>
        <Card title={stay ? 'Medicines in the ward' : 'Medicines at home'} sub={!stay && medicines[0] ? `From ${medicines[0].source === 'OPD' ? 'the OPD visit' : 'the discharge'} on ${fmtDate(medicines[0].date)}` : undefined} action={medicines.length > 0 && more('medicines')}>
          {medicines.length === 0 ? <Empty>No medicines on record.</Empty> : <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: C.text, lineHeight: 1.75 }}>{medicines.flatMap(medicineText).slice(0, 10).map((x, i) => <li key={i}>{x}</li>)}</ul>}
        </Card>
      </Stack>
      <Stack>
        {waiting.length > 0 && (
          <Card title="Opinions waiting" action={more('referrals', 'Open')}>
            {waiting.map(r => <div key={r.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '6px 0' }}><div style={{ flex: 1, minWidth: 0, fontSize: 13 }}><strong style={{ color: C.ink }}>{r.toDepartment?.name}</strong><div style={{ color: C.text }}>{r.reason}</div><div style={{ fontSize: 11, color: isOverdue(r) ? C.red : C.sub }}>asked {span(r.requestedAt)} ago{isOverdue(r) ? ', overdue' : ''}</div></div>{r.priority !== 'ROUTINE' && <Badge tone={PRIORITY[r.priority].tone}>{PRIORITY[r.priority].label}</Badge>}<Badge tone={REFERRAL[r.status].tone}>{REFERRAL[r.status].label}</Badge></div>)}
          </Card>
        )}
        <Card title="Current problems" action={more('problems', 'Open')}>
          {problems.length === 0 ? <Empty>No problem on the list.</Empty> : problems.map((x, i) => <div key={x.id} style={{ padding: '7px 0', borderTop: i ? `1px solid ${C.soft}` : 'none' }}><div style={{ fontSize: 13, fontWeight: 600, color: C.ink }}>{x.problem}</div><div style={{ fontSize: 11, color: C.sub }}>{[x.icd10Code, x.specialty, x.onsetDate && `since ${fmtDate(x.onsetDate)}`].filter(Boolean).join(' · ')}</div></div>)}
        </Card>
        <Card title="Departments involved">
          {who.length === 0 ? <Empty>No visit yet.</Empty> : who.map((s, i) => <div key={s.name} style={{ display: 'flex', gap: 10, padding: '7px 0', borderTop: i ? `1px solid ${C.soft}` : 'none' }}><div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 13, fontWeight: 600, color: C.ink }}>{s.name}</div><div style={{ fontSize: 11, color: C.sub }}>{s.by}</div></div><div style={{ textAlign: 'right', fontSize: 11, color: C.sub }}>last on<div style={{ color: C.text, fontSize: 12 }}>{fmtDate(s.last)}</div></div></div>)}
        </Card>
        <Card title="Last entries" action={d.timeline.length > 0 && more('timeline')}>
          {d.timeline.length === 0 ? <Empty>Nothing yet.</Empty> : d.timeline.slice(0, 5).map((e, i) => <div key={i} style={{ padding: '7px 0', borderTop: i ? `1px solid ${C.soft}` : 'none' }}><div style={{ fontSize: 13, color: C.ink, fontWeight: 600 }}>{e.title}</div>{e.details && <div style={{ fontSize: 12, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={e.details}>{e.details}</div>}<div style={{ fontSize: 11, color: C.sub }}>{[EVENT[e.type].label, e.by, fmtShort(e.at)].filter(Boolean).join(' · ')}</div></div>)}
        </Card>
      </Stack>
    </Stack>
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
        <div key={day} style={{ ...grid('104px minmax(0,1fr)', 16), padding: '12px 0', borderTop: `1px solid ${C.soft}` }}>
          <div><div style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>{fmtDate(day)}</div><div style={{ fontSize: 11, color: C.sub }}>{ago(day)}</div></div>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }}>
            {list.map((e, i) => (
              <li key={i} style={grid('62px 132px minmax(0,1fr)', 10)}>
                <span style={{ fontSize: 12, color: C.sub, whiteSpace: 'nowrap', paddingTop: 1 }}>{fmtTime(e.at)}</span><span><Badge tone={EVENT[e.type].tone}>{EVENT[e.type].label}</Badge></span>
                <div style={{ minWidth: 0 }}><div style={{ fontSize: 13, fontWeight: 600, color: C.ink }}>{e.title}</div>{e.details?.trim() && <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.5, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{e.details}</div>}<div style={{ fontSize: 11, color: C.sub, marginTop: 1 }}>{[e.by, e.department].filter(Boolean).join(' · ')}</div></div>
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
    <Stack columns={mayAdd ? 'minmax(0,1.7fr) minmax(0,1fr)' : 1}>
      <Stack>
        <Card title="Current problems" sub="Long-term conditions every specialty should know about">
          <MiniTable rows={active} empty="No problem on the list." columns={[...columns, mayChange && { label: '', align: 'right', render: x => <Button small busy={busy} onClick={() => set(x, true)}>Resolved</Button> }].filter(Boolean)} />
        </Card>
        {over.length > 0 && <Card title="Resolved"><MiniTable rows={over} columns={[...columns, { label: 'Resolved on', nowrap: true, render: x => fmtDate(x.resolvedDate) }, mayChange && { label: '', align: 'right', render: x => <Button small busy={busy} onClick={() => set(x, false)}>Active Again</Button> }].filter(Boolean)} /></Card>}
      </Stack>
      {mayAdd && (
        <Card title="Add a problem">
          <Form draftKey="problem" columns={2} busy={busy} submitLabel="Add Problem" change={fillFromCode('icd10Code', 'problem')} onSubmit={body => run('post', `${base}/problems`, body, `${body.problem} is on the problem list`)} fields={[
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
    <Stack columns={mayAdd ? 'minmax(0,1.7fr) minmax(0,1fr)' : 1}>
      <Stack>
        <Card title="Known allergies" sub="Shown at the top of the record for every department">
          <MiniTable rows={active} empty="No allergy is on the list." columns={[...columns, mayChange && { label: '', align: 'right', render: a => <Button small busy={busy} onClick={() => set(a, false)}>Not Valid</Button> }].filter(Boolean)} />
        </Card>
        {notes.length > 0 && (
          <Card title="Written down by the nurses" sub="From triage and the nursing assessment, not on the list yet">
            {notes.map(n => <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '6px 0', fontSize: 13, color: C.text }}><span style={{ flex: 1 }}>{n}</span>{mayAdd && <Button small tone="soft" onClick={() => setFrom(n)}>Add to List</Button>}</div>)}
          </Card>
        )}
        {off.length > 0 && <Card title="No longer valid"><MiniTable rows={off} columns={[...columns, mayChange && { label: '', align: 'right', render: a => <Button small busy={busy} onClick={() => set(a, true)}>Valid Again</Button> }].filter(Boolean)} /></Card>}
      </Stack>
      {mayAdd && (
        <Card title="Add an allergy">
          <Form key={from} draftKey={from ? undefined : 'allergy'} columns={2} busy={busy} submitLabel="Add Allergy" initial={{ allergen: from, type: 'DRUG' }} onSubmit={async body => { const ok = await run('post', `${base}/allergies`, body, `${body.allergen} is on the allergy list`); if (ok) setFrom(''); return ok; }} fields={[
            { name: 'allergen', label: 'Allergic to', required: true, span: 'all', maxLength: 150, suggestions: ALLERGENS }, { name: 'type', label: 'Kind', type: 'select', required: true, options: Object.entries(ALLERGY_TYPE).map(([value, label]) => ({ value, label })) }, { name: 'severity', label: 'Severity', type: 'select', required: true, options: Object.entries(SEVERITY).map(([value, { label }]) => ({ value, label })) },
            { name: 'reaction', label: 'Reaction', required: true, span: 'all', maxLength: 255, suggestions: ['Skin rash', 'Itching and hives', 'Swelling of face or lips', 'Breathing difficulty', 'Anaphylaxis', 'Vomiting'] }, { name: 'notes', label: 'Notes', type: 'textarea', rows: 2, maxLength: 1000 },
          ]} note={from ? <Note>From the nurse's note: {from}</Note> : null} />
        </Card>
      )}
    </Stack>
  );
}
