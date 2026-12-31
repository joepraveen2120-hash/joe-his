// What the hospital charges for: bills take the price of a test, a procedure or an extra from here, by its name
import { IndianRupee } from 'lucide-react';
import { ModulePage, Two } from '../../../components/module/ui';
import { NameCell, SetupList } from '../../../components/module/setup';
import { useLoad, useRound } from '../../../components/module/hooks';
import { moneyExact, unique } from '../../../components/module/format';

const CATEGORIES = ['Consultation', 'Investigation', 'Procedure', 'Radiology', 'Surgery', 'Pharmacy', 'Room Charges', 'Other'];
const percent = { type: 'number', min: 0, max: 100, unit: '%' };
const withTax = s => s.sellingPrice * (1 + (s.taxPercent || 0) / 100);

export default function Services() {
  const [round, again] = useRound(), list = useLoad('/services', null, round), departments = useLoad('/departments/active'), all = list.data || [];
  const kinds = unique([...CATEGORIES, ...all.map(s => s.serviceCategory)]), places = unique(all.map(s => s.department?.name));
  return (
    <ModulePage>
      <SetupList title="Services" sub="What bills charge" one="Service" many="services" url="/services" code="serviceCode" name="serviceName" list={list} again={again} find={s => [s.serviceCategory, s.department?.name]}
        views={{ free: { label: 'Without a price', icon: IndianRupee, tone: 'orange', fits: s => s.status === 'ACTIVE' && !(s.sellingPrice > 0) } }}
        filters={[
          { key: 'category', label: 'Category', all: 'All categories', width: 170, options: unique(all.map(s => s.serviceCategory)), fits: (s, v) => s.serviceCategory === v },
          { key: 'department', label: 'Department', all: 'All departments', width: 190, options: places, fits: (s, v) => s.department?.name === v },
        ]}
        columns={[
          { label: 'Service', minWidth: 220, render: s => <NameCell row={s} name={s.serviceName}>{s.serviceCode}</NameCell> }, { label: 'Category', render: s => <Two top={s.serviceCategory} bottom={s.department?.name} /> },
          { label: 'Cost', align: 'right', nowrap: true, render: s => moneyExact(s.costPrice) }, { label: 'Price', align: 'right', nowrap: true, render: s => <Two top={<strong>{moneyExact(s.sellingPrice)}</strong>} bottom={s.taxPercent > 0 && s.sellingPrice > 0 && `${s.taxPercent} % tax: ${moneyExact(withTax(s))}`} /> },
        ]}
        form={{
          codeHint: 'CONS001', read: s => ({ ...s, departmentId: s.department?.id }), write: ({ departmentId, ...body }) => ({ ...body, department: departmentId ? { id: departmentId } : null }),
          nameHint: (name, old) => (old && name !== old.serviceName ? `Bills find the price by the name. What is ordered as “${old.serviceName}” then has no price.` : undefined),
          fields: () => [
            { name: 'serviceCategory', label: 'Category', type: 'select', options: kinds }, { name: 'departmentId', label: 'Department', type: 'select', numeric: true, placeholder: 'None', span: 2, options: (departments.data || []).map(d => ({ value: d.id, label: d.name })) },
            { name: 'costPrice', label: 'Cost', type: 'number', min: 0, unit: '₹' }, { name: 'sellingPrice', label: 'Price', type: 'number', min: 0, unit: '₹', hint: v => (v.sellingPrice && v.costPrice && Number(v.sellingPrice) < Number(v.costPrice) ? 'Less than the cost' : undefined) }, { name: 'taxPercent', label: 'Tax', ...percent },
          ],
        }} />
    </ModulePage>
  );
}
