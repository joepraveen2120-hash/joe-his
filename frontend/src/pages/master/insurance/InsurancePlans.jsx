// The plans of the payers: what they cover, up to which limit, and what the patient pays
import { BedDouble, Stethoscope } from 'lucide-react';
import { ModulePage, Two } from '../../../components/module/ui';
import { NameCell, SetupList } from '../../../components/module/setup';
import { useLoad, useRound } from '../../../components/module/hooks';
import { money, words } from '../../../components/module/format';

const COVER = { INPATIENT: 'Inpatients', OUTPATIENT: 'Outpatients', BOTH: 'Both' }, covers = (p, what) => p.coverageType === what || p.coverageType === 'BOTH';
const share = v => (v === null || v === undefined ? '—' : `${v} %`), full = v => v !== '' && Number(v) >= 0 && Number(v) <= 100, limit = (name, label) => ({ name, label, type: 'number', min: 0, unit: '₹' }), percent = { type: 'number', min: 0, max: 100, unit: '%' };

export default function InsurancePlans() {
  const [round, again] = useRound(), list = useLoad('/insurance-plans', null, round), payers = useLoad('/payers'), known = payers.data || [];
  const amount = (label, key) => ({ label, align: 'right', nowrap: true, render: p => (p[key] > 0 ? money(p[key]) : '—') });
  return (
    <ModulePage>
      <SetupList title="Insurance Plans" sub="What the payers cover" one="Plan" many="plans" url="/insurance-plans" code="planCode" name="planName" list={list} again={again} placeholder="Search plan, code, payer…" find={p => [p.payer?.payerName]}
        views={{ out: { label: 'Cover outpatients', icon: Stethoscope, fits: p => covers(p, 'OUTPATIENT') }, in: { label: 'Cover inpatients', icon: BedDouble, fits: p => covers(p, 'INPATIENT') } }}
        filters={[{ key: 'payer', label: 'Payer', all: 'All payers', width: 230, options: known.map(p => ({ value: String(p.id), label: p.payerName })), fits: (p, v) => String(p.payer?.id) === v }]}
        columns={[
          { label: 'Plan', minWidth: 200, render: p => <NameCell row={p} name={p.planName}>{p.planCode}</NameCell> }, { label: 'Payer', minWidth: 170, render: p => p.payer?.payerName || '—' }, { label: 'Covers', nowrap: true, render: p => COVER[p.coverageType] ?? words(p.coverageType) },
          amount('A year', 'annualLimit'), amount('Outpatient', 'opdLimit'), amount('Inpatient', 'ipdLimit'),
          { label: 'Plan pays', align: 'right', nowrap: true, render: p => <Two top={share(p.coveragePercent)} bottom={p.copayPercent > 0 && `patient ${share(p.copayPercent)}`} /> },
        ]}
        form={{
          codeHint: 'INS001', width: 820, read: p => ({ ...p, payerId: p.payer?.id }), write: ({ payerId, ...body }) => ({ ...body, payer: { id: payerId } }),
          // The two shares make up the whole bill, so one gives the other
          change: (v, name) => (name === 'coveragePercent' && full(v.coveragePercent) ? { copayPercent: String(+(100 - v.coveragePercent).toFixed(2)) } : name === 'copayPercent' && full(v.copayPercent) ? { coveragePercent: String(+(100 - v.copayPercent).toFixed(2)) } : null),
          fields: old => [
            { name: 'payerId', label: 'Payer', type: 'combo', numeric: true, required: true, span: 2, options: known.filter(p => p.status === 'ACTIVE' || p.id === old?.payer?.id).sort((a, b) => (b.payerType === 'INSURANCE') - (a.payerType === 'INSURANCE') || a.payerName.localeCompare(b.payerName)).map(p => ({ value: p.id, label: p.payerName, detail: [words(p.payerType), p.payerCode].join(' · ') })) },
            { name: 'coverageType', label: 'Covers', type: 'select', options: Object.entries(COVER).map(([value, label]) => ({ value, label })) },
            limit('annualLimit', 'Limit for a year'), limit('opdLimit', 'Limit for outpatients'), limit('ipdLimit', 'Limit for inpatients'),
            { name: 'coveragePercent', label: 'The plan pays', ...percent }, { name: 'copayPercent', label: 'The patient pays', ...percent, hint: 'Goes into new claims as the co-pay' },
            { name: 'exclusions', label: 'Not covered', type: 'textarea', rows: 2, maxLength: 500 }, { name: 'notes', label: 'Notes', type: 'textarea', rows: 2, maxLength: 500 },
          ],
        }} />
    </ModulePage>
  );
}
