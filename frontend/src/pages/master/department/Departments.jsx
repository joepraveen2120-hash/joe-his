// The departments of the hospital: who works in them and what they offer
import { UserX } from 'lucide-react';
import { ModulePage } from '../../../components/module/ui';
import { NameCell, SetupList } from '../../../components/module/setup';
import { useLoad, useRound } from '../../../components/module/hooks';

export default function Departments() {
  const [round, again] = useRound(), list = useLoad('/departments', null, round), doctors = useLoad('/doctors/active', null, round), services = useLoad('/services/active', null, round);
  const own = (all, d) => (all.data || []).filter(x => x.department?.id === d.id).length;
  return (
    <ModulePage>
      <SetupList title="Departments" sub="The parts of the hospital" one="Department" many="departments" url="/departments" code="code" name="name" list={list} again={again} find={d => [d.description]}
        views={{ empty: { label: 'Without a doctor', icon: UserX, fits: d => d.status === 'ACTIVE' && !own(doctors, d) } }}
        columns={[
          { label: 'Department', minWidth: 200, render: d => <NameCell row={d} name={d.name}>{d.code}</NameCell> }, { label: 'Description', render: d => d.description || '—' },
          { label: 'Doctors', align: 'right', render: d => own(doctors, d) }, { label: 'Services', align: 'right', render: d => own(services, d) },
        ]}
        form={{ codeHint: 'CARD', width: 640, fields: () => [{ name: 'description', label: 'Description', maxLength: 255, span: 'all' }] }} />
    </ModulePage>
  );
}
