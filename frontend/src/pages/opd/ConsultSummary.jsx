import { ArrowRight } from 'lucide-react';
import { C } from '../../components/module/theme';
import { Badge, Button, Card, Empty, Facts, MiniTable, Note, Two, WorkflowCard } from '../../components/module/ui';
import { ResultRow } from '../../components/module/charts';
import ResultTable from '../../components/module/ResultTable';
import Columns from '../../components/module/Columns';
import { doctorName, fmtDate, fmtShort, fmtWhen, words } from '../../components/module/format';
import { bmiWord, painWord, signRows } from '../../components/module/vitals';
import { asResult, criticalValue } from '../../components/module/results';
import { SCAN_DONE, rowText, rowsOf } from './consultData';

/** What the doctor wants to know before the patient sits down. */
export default function ConsultSummary({ id, visit, p, notes, rows, signs, earlier, labs, scans, steps, go, mayEdit }) {
  const urgent = labs.filter(l => l.isCritical && l.result), last = earlier.find(c => rowsOf(c).length), written = rows.filter(r => r.drugName);
  const known = earlier.filter(c => c.diagnosisDescription || c.icd10Code);

  return (
    <div className="gaps">
      {(urgent.length > 0 || signs?.painScore >= 7) && (
        <Note tone="red" style={{ margin: 0 }}>
          {urgent.map(l => { const worst = criticalValue(l, p); return <div key={l.id}><strong>Critical result:</strong> {[...(worst ? [worst.name, worst.value, worst.unit] : [l.testName, l.result, l.unit])].filter(Boolean).join(' ')}, {fmtWhen(l.releasedAt ?? l.resultEnteredAt)}</div>; })}
          {signs?.painScore >= 7 && <div><strong>Strong pain:</strong> {signs.painScore} of 10</div>}
        </Note>
      )}
      <Columns
        left={[
          <Card key="visit" title="This visit" action={mayEdit && <Button small icon={ArrowRight} onClick={() => go('history')}>Write the notes</Button>}>
            <Facts items={[
              ['Complaint', notes.subjective || signs?.chiefComplaint || visit.reasonForVisit || '—', true], ['Diagnosis', [notes.icd10Code, notes.diagnosisDescription].filter(Boolean).join(' '), true], ['Clinical impression', notes.plan, true],
              ['Treatment', notes.treatmentPlan, true], ['Medicines', written.map(rowText).join('\n'), true], ['Advice', notes.advice, true], ['Follow-up', notes.followUpDate && fmtDate(notes.followUpDate)],
            ]} />
          </Card>,
          <VitalCard key="signs" signs={signs} id={id} columns={2} />,
        ]}
        right={[
          mayEdit && <WorkflowCard key="steps" title="Steps of this visit" steps={steps.map(s => ({ ...s, go: () => go(s.key) }))} />,
          signs && <FromNurse key="nurse" signs={signs} id={id} />,
        ]}
        extra={[
          <Card key="labs" title="Laboratory" sub={labs.length ? undefined : 'No test on record'} action={mayEdit && <Button small onClick={() => go('orders')}>Order</Button>}>{labs.length > 0 && <LabTable labs={labs} p={p} most={8} />}</Card>,
          <Card key="scans" title="Radiology" sub={scans.length ? undefined : 'No examination on record'} action={mayEdit && <Button small onClick={() => go('orders')}>Order</Button>}>{scans.length > 0 && <ScanTable scans={scans} most={6} />}</Card>,
          <Card key="taken" title="Medicines before this visit"><Facts columns={1} items={[['Takes at home', signs?.currentMedications || (last ? null : 'Nothing written down')], last && [`Prescribed on ${fmtDate(last.consultedAt)}`, rowsOf(last).map(rowText).join('\n')]]} /></Card>,
          <Card key="known" title="Known diagnoses" sub={known.length ? undefined : 'No diagnosis on record'}>
            {known.length > 0 && known.slice(0, 6).map((c, i) => <div key={c.id} className="pair" style={{ borderTop: i ? `1px solid ${C.line}` : 0, padding: '7px 0' }}><span><strong>{c.diagnosisDescription || '—'}</strong><span className="second">{fmtDate(c.consultedAt)}</span></span>{c.icd10Code && <Badge>{c.icd10Code}</Badge>}</div>)}
          </Card>,
          <Earlier key="earlier" visits={earlier} />,
          <Card key="contact" title="Contact and insurance"><Facts items={[
            ['Phone', p.phone], ['Born', fmtDate(p.dateOfBirth)], ['Address', [p.addressLine1, p.addressLine2, p.city].filter(Boolean).join(', '), true], ['Email', p.email, true],
            ['Emergency contact', [p.emergencyContactName, p.emergencyContactRelationship && `(${p.emergencyContactRelationship.toLowerCase()})`, p.emergencyContactPhone].filter(Boolean).join(' '), true],
            ['Insurance', p.insurancePayer ? [p.insurancePayer.payerName, p.insurancePolicyNumber, p.insuranceValidityDate && `valid until ${fmtDate(p.insuranceValidityDate)}`].filter(Boolean).join(', ') : 'Pays cash', true],
          ]} /></Card>,
        ]} />
    </div>
  );
}

/** The latest vital signs with their normal range, and when they were taken if that was not today. */
export function VitalCard({ signs, id, columns = 1, only }) {
  const rows = signRows(signs, undefined, signs?.patient).filter(r => !only || r.tone);
  const more = signs && [signs.painScore !== null && `Pain ${signs.painScore} of 10, ${painWord(signs.painScore)?.toLowerCase()}`, signs.height && `Height ${signs.height} cm`, signs.weight && `Weight ${signs.weight} kg`, bmiWord(signs.bmi)].filter(Boolean).join(' · ');
  return (
    <Card title={only ? 'Vital signs out of range' : 'Vital signs'} sub={signs && `Taken ${fmtWhen(signs.recordedAt)}${signs.appointment?.id === id ? '' : ', at an earlier visit'}`}>
      {!signs ? <Empty>No vital signs yet.</Empty> : !rows.length ? <Empty>{only ? 'All of them are in the normal range.' : 'No values were written down.'}</Empty> : <div className="results" style={{ '--n': columns }}>{rows.map(r => <ResultRow key={r.name} {...r} first="" />)}</div>}
      {more && !only && <p style={{ margin: '12px 0 0', paddingTop: 12, borderTop: `1px solid ${C.line}`, color: C.mut, fontSize: 14 }}>{more}</p>}
    </Card>
  );
}

/** What was asked at triage. */
export function FromNurse({ signs, id }) {
  if (!signs) return null;
  return (
    <Card title="From triage" sub={signs.appointment?.id === id ? undefined : `From the visit on ${fmtDate(signs.recordedAt)}`}>
      <Facts items={[['Complaint', signs.chiefComplaint, true], ['Other symptoms', signs.associatedSymptoms, true], ['Since when', signs.symptomDuration], ['How it began', signs.symptomOnset], ['Allergies', signs.allergies || 'None written down', true], ['Medicines taken now', signs.currentMedications, true], ['Smoking', signs.smokingStatus], ['Alcohol', signs.alcoholUse]]} />
    </Card>
  );
}

export function Earlier({ visits }) {
  return (
    <Card title="Earlier visits" sub={visits.length ? undefined : 'This is the first one'}>
      {visits.length > 0 && visits.slice(0, 8).map((c, i) => (
        <div key={c.id} style={{ borderTop: i ? `1px solid ${C.line}` : 0, padding: '9px 0' }}>
          <div className="pair" style={{ padding: 0 }}><strong>{c.diagnosisDescription || 'Consultation'}</strong><span className="second" style={{ margin: 0 }}>{fmtDate(c.consultedAt)}</span></div>
          <span className="second">{[doctorName(c.doctor), c.icd10Code, c.status === 'DRAFT' && 'draft'].filter(Boolean).join(' · ')}</span>
          {c.subjective && <div style={{ marginTop: 3, fontSize: 14 }}>{c.subjective.length > 140 ? `${c.subjective.slice(0, 140)}…` : c.subjective}</div>}
        </div>
      ))}
    </Card>
  );
}

/** Tests of the patient, newest first: the result once it is released, the status until then. */
export function LabTable({ labs, p, most }) {
  const all = labs.map(asResult).sort((a, b) => b.id - a.id);
  return <ResultTable slim rows={all.slice(0, most)} patient={p} about={l => <Two top={<strong>{l.testName}</strong>} bottom={fmtShort(l.reportedAt ?? l.orderedAt)} />} />;
}

export function ScanTable({ scans, most }) {
  return (
    <MiniTable rows={[...scans].sort((a, b) => b.id - a.id).slice(0, most)} columns={[
      { label: 'Examination', render: s => <Two top={<strong>{s.procedure}</strong>} bottom={[s.modality, fmtShort(s.approvedAt ?? s.scheduledAt ?? s.createdDate)].filter(Boolean).join(' · ')} /> },
      { label: 'Report', render: s => (SCAN_DONE.includes(s.status) ? s.impression || s.findings || 'Reported' : <Badge tone="orange">{words(s.status)}</Badge>) },
    ]} />
  );
}
