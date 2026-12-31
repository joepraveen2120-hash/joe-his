// Who pays: insurers, employers, the state, trusts, or the patients themselves
import { Banknote, Building2, HandHeart, Landmark, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ModulePage, Two } from '../../../components/module/ui';
import { NameCell, SetupList, isEmail, isPhone } from '../../../components/module/setup';
import { useLoad, useRound } from '../../../components/module/hooks';
import { money, options, words } from '../../../components/module/format';

const KINDS = { INSURANCE: ['Insurers', ShieldCheck], CORPORATE: ['Employers', Building2], GOVERNMENT: ['Government', Landmark], NGO: ['NGOs', HandHeart], CASH: ['Self-paying', Banknote] };

export default function Payers() {
  const [round, again] = useRound(), list = useLoad('/payers', null, round), plans = useLoad('/insurance-plans', null, round), count = p => (plans.data || []).filter(x => x.payer?.id === p.id).length;
  return (
    <ModulePage>
      <SetupList title="Payers" sub="Who pays the bills" one="Payer" many="payers" url="/payers" code="payerCode" name="payerName" list={list} again={again} placeholder="Search name, code, contact…" find={p => [p.contactPerson, p.phone, p.contactPhone, p.email, words(p.payerType)]}
        views={Object.fromEntries(Object.entries(KINDS).map(([key, [label, icon]]) => [key.toLowerCase(), { label, icon, fits: p => p.payerType === key }]))}
        columns={[
          { label: 'Payer', minWidth: 200, render: p => <NameCell row={p} name={p.payerName}>{p.payerCode}</NameCell> }, { label: 'Kind', render: p => words(p.payerType) },
          { label: 'Contact', render: p => <Two top={p.contactPerson || p.phone} bottom={[p.contactPhone, p.contactPerson && p.phone, p.email].filter(Boolean).join(' · ')} /> },
          { label: 'Discount', align: 'right', nowrap: true, render: p => (p.discountPercent > 0 ? `${p.discountPercent} %` : '—') }, { label: 'Credit limit', align: 'right', nowrap: true, render: p => (p.creditLimit > 0 ? money(p.creditLimit) : '—') },
          { label: 'Plans', align: 'right', render: p => (count(p) ? <Link className="link key" to={`/master/insurance-plans?payer=${p.id}`} aria-label={`Plans of ${p.payerName}`}>{count(p)}</Link> : '—') },
        ]}
        form={{
          codeHint: 'PAY001', width: 820,
          fields: () => [
            { name: 'payerType', label: 'Kind', type: 'select', required: true, options: options(['CASH', 'INSURANCE', 'CORPORATE', 'GOVERNMENT', 'NGO']) }, { name: 'discountPercent', label: 'Discount', type: 'number', min: 0, max: 100, unit: '%' }, { name: 'creditLimit', label: 'Credit limit', type: 'number', min: 0, unit: '₹' },
            { type: 'heading', label: 'Contact' },
            { name: 'contactPerson', label: 'Contact person', maxLength: 100 }, { name: 'contactPhone', label: 'Direct phone', maxLength: 20, check: isPhone }, { name: 'phone', label: 'Office phone', maxLength: 20, check: isPhone },
            { name: 'email', label: 'Email', maxLength: 100, check: isEmail }, { name: 'address', label: 'Address', maxLength: 200, span: 2 }, { name: 'notes', label: 'Notes', type: 'textarea', rows: 2, maxLength: 500 },
          ],
        }} />
    </ModulePage>
  );
}
