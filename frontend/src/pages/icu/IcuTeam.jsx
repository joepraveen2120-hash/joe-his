import { C, S } from '../../components/module/theme';
import { Badge, Card, Empty, Facts, Note, Stack } from '../../components/module/ui';
import Form from '../../components/module/Form';
import { doctorName, words } from '../../components/module/format';
import { CODE_STATUS } from './icuData';
import { TIME_FIELD, by } from './IcuMonitoring';

export const SYSTEMS = [
  ['neuro', 'Brain and sedation'], ['cardiovascular', 'Heart and circulation'], ['respiratory', 'Lungs'], ['renal', 'Kidneys and fluids'],
  ['gastrointestinal', 'Gut and feeding'], ['haematology', 'Blood'], ['infection', 'Infection and antibiotics'],
];

export function Rounds({ chart, add, busy, canAdd, doctors, doctorId }) {
  return (
    <Stack>
      {canAdd && (
        <Card title="Today’s round" sub="Go through each system. Only the plan is required.">
          <Form draftKey="round" columns={2} busy={busy} submitLabel="Save round" initial={{ doctorId }} onSubmit={body => add('rounds', body, 'Round saved')}
            fields={[
              { name: 'doctorId', label: 'Doctor', type: 'select', numeric: true, options: doctors.map(d => ({ value: d.id, label: `${doctorName(d)} · ${d.specialization ?? ''}` })) }, TIME_FIELD,
              { name: 'events', label: 'Last 24 hours', type: 'textarea', rows: 2 },
              ...SYSTEMS.map(([name, label]) => ({ name, label, type: 'textarea', rows: 2, span: 1 })),
              { name: 'goals', label: 'Goals for today', type: 'textarea', rows: 2, span: 1, placeholder: 'MAP above 65, negative balance of 500 mL…' },
              { name: 'plan', label: 'Plan', type: 'textarea', required: true },
            ]} />
        </Card>
      )}
      {chart.rounds.length === 0 && <Card><Empty>No round recorded yet.</Empty></Card>}
      {chart.rounds.map(r => (
        <Card key={r.id} title={r.doctor ? doctorName(r.doctor) : r.recordedBy} sub={by(r)}>
          {r.events && <p style={{ margin: '0 0 12px', fontSize: 14, color: C.ink, lineHeight: 1.55 }}>{r.events}</p>}
          <Facts columns={3} items={SYSTEMS.map(([name, label]) => [label, r[name]])} />
          <div style={{ marginTop: 12, padding: '10px 14px', borderRadius: 10, background: C.quiet, border: `1px solid ${C.line}` }}>
            <div style={S.sub}>Plan</div>
            <div style={{ fontSize: 14, fontWeight: 600, color: C.ink, lineHeight: 1.55, whiteSpace: 'pre-line' }}>{r.plan}</div>
            {r.goals && <><div style={{ ...S.sub, marginTop: 8 }}>Goals</div><div style={{ fontSize: 14, color: C.ink }}>{r.goals}</div></>}
          </div>
        </Card>
      ))}
    </Stack>
  );
}

export function Counselling({ chart, add, busy, canAdd }) {
  return (
    <Stack side columns={canAdd ? 'minmax(0,1fr) minmax(0,1fr)' : 1}>
      {canAdd && (
        <Card title="Talk with the family" sub="Write down what was explained and what the family decided.">
          <Form draftKey="counselling" columns={2} busy={busy} submitLabel="Save discussion" onSubmit={body => add('counselling', body, 'Discussion saved')}
            fields={[
              { name: 'familyMember', label: 'Family member', required: true }, { name: 'relation', label: 'Relation', suggestions: ['Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Sibling', 'Other'] },
              { name: 'condition', label: 'Condition explained as', type: 'select', options: ['Stable', 'Serious', 'Critical', 'Improving'] }, TIME_FIELD,
              { name: 'discussion', label: 'What was discussed', type: 'textarea', required: true, rows: 4 },
              { name: 'decision', label: 'Family’s decision', type: 'textarea', rows: 2 },
              { name: 'codeStatus', label: 'Agreed treatment limit', type: 'select', options: CODE_STATUS, placeholder: 'No change', hint: 'Changes the status shown on the bed board' },
              { name: 'consentTaken', label: 'Written consent taken', type: 'checkbox' },
            ]} />
        </Card>
      )}
      <Stack>
        {chart.counselling.length === 0 && <Card><Empty>No discussion with the family recorded yet.</Empty></Card>}
        {chart.counselling.map(c => (
          <Card key={c.id} title={`${c.familyMember}${c.relation ? ` (${c.relation})` : ''}`} sub={by(c)} action={c.condition && <Badge tone={c.condition === 'Critical' ? 'red' : c.condition === 'Serious' ? 'orange' : 'green'}>{c.condition}</Badge>}>
            <p style={{ margin: 0, fontSize: 14, color: C.ink, lineHeight: 1.6, whiteSpace: 'pre-line' }}>{c.discussion}</p>
            {c.decision && <Note tone="gray" icon={() => null} style={{ margin: '10px 0 0' }}><strong>Decision:</strong> {c.decision}</Note>}
            <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>{c.codeStatus && <Badge>{words(c.codeStatus)}</Badge>}{c.consentTaken && <Badge tone="green">Written consent taken</Badge>}</div>
          </Card>
        ))}
      </Stack>
    </Stack>
  );
}
