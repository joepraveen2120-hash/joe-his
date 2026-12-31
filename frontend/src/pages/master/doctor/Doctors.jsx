// Who works here and how to reach them. The accounts themselves are changed under Users.
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { Button, DataTable, ListHeader, ModulePage, StatStrip, Two } from '../../../components/module/ui';
import { useLoad, useRound } from '../../../components/module/hooks';
import { money, personName, words } from '../../../components/module/format';
import { Person, isOn, usePeople } from '../../users/people';

export default function StaffDirectory() {
  const { hasPermission } = useAuth(), navigate = useNavigate(), [round, again] = useRound(), list = useLoad('/users', null, round), { all, rows, search, setSearch, tiles, filters } = usePeople(list.data);
  return (
    <ModulePage>
      <ListHeader title="Staff Directory" sub="Who works here" search={search} onSearch={setSearch} placeholder="Search name, phone, department…" onRefresh={again} loading={list.loading}>
        {filters}
        {hasPermission('USERS_CREATE') && <Button tone="primary" icon={Plus} onClick={() => navigate('/users?new=1')}>New user</Button>}
      </ListHeader>
      <div className="page-body gaps">
        <StatStrip items={tiles} />
        <DataTable rows={list.data && rows} loading={list.loading} error={list.error} onRetry={again} empty={all.length ? 'Nobody fits this search and these filters.' : 'Nobody has an account yet.'}
          acts={hasPermission('APPOINTMENTS_VIEW') ? u => u.role === 'DOCTOR' && isOn(u) && <Button small onClick={() => navigate(`/appointments?tab=hours&find=${encodeURIComponent(personName(u))}`)}>Clinic hours</Button> : undefined}
          onOpen={hasPermission('USERS_VIEW') ? u => navigate(`/users?id=${u.id}`) : undefined} openLabel="Account"
          columns={[
            { label: 'Name', minWidth: 190, render: u => <Person user={u}>{words(u.role)}</Person> },
            { label: 'Department', render: u => <Two top={u.department?.name} bottom={u.specialization !== u.department?.name && u.specialization} /> },
            { label: 'Phone', nowrap: true, render: u => (u.phone ? <a className="link key" href={`tel:${u.phone}`}>{u.phone}</a> : '—') }, { label: 'Email', render: u => (u.email ? <a className="link key" href={`mailto:${u.email}`}>{u.email}</a> : '—') },
            { label: 'Consultation', align: 'right', nowrap: true, render: u => (u.role === 'DOCTOR' ? money(u.consultationFee) : '—') },
          ]} />
      </div>
    </ModulePage>
  );
}
