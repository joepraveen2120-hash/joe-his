// The accounts of the staff: who may sign in, with which role and which rights
import { useState } from 'react';
import { KeyRound, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button, DataTable, ListHeader, ModulePage, StatStrip, Two } from '../../components/module/ui';
import { useLoad, usePlace, useRound } from '../../components/module/hooks';
import { words } from '../../components/module/format';
import { Person, usePeople } from './people';
import { areasInAll, difference, opens } from './rights';
import { NewUser, PasswordForm } from './UserForms';
import UserRecord from './UserRecord';

export default function Users() { return <ModulePage><Accounts /></ModulePage>; }

function Accounts() {
  const place = usePlace(), { hasPermission } = useAuth(), [round, again] = useRound(), list = useLoad('/users', null, round);
  if (place.id) return <UserRecord key={place.id} place={place} onSaved={again} />;
  if (place.param('new') && hasPermission('USERS_CREATE')) return <NewUser place={place} users={list.data || []} onSaved={again} />;
  return <AccountList list={list} again={again} place={place} may={{ add: hasPermission('USERS_CREATE'), edit: hasPermission('USERS_EDIT') }} />;
}

function AccountList({ list, again, place, may }) {
  const { all, rows, search, setSearch, tiles, filters } = usePeople(list.data), [asking, setAsking] = useState(null);
  return (
    <>
      <ListHeader title="Users" sub="Who may sign in and do what" search={search} onSearch={setSearch} placeholder="Search name, username…" onRefresh={again} loading={list.loading}>
        {filters}
        {may.add && <Button tone="primary" icon={Plus} onClick={() => place.go({ new: '1' })}>New user</Button>}
      </ListHeader>
      <div className="page-body gaps">
        <StatStrip items={tiles} />
        <DataTable rows={list.data && rows} loading={list.loading} error={list.error} onRetry={again} empty={all.length ? 'Nobody fits this search and these filters.' : 'No account yet.'} onOpen={u => place.open(u.id)} openLabel="Open"
          acts={may.edit ? u => <Button square small icon={KeyRound} title="New password" aria-label={`New password for ${u.username}`} onClick={() => setAsking(u)} /> : undefined}
          columns={[
            { label: 'Name', minWidth: 180, render: u => <Person user={u}>{u.username}</Person> }, { label: 'Role', render: u => <Two top={words(u.role)} bottom={u.department?.name} /> }, { label: 'Contact', render: u => <Two top={u.phone || u.email} bottom={u.phone && u.email} /> },
            { label: 'Rights', render: u => <RightsCell user={u} onOpen={() => place.open(u.id, 'rights')} /> },
          ]} />
      </div>
      {asking && <PasswordForm user={asking} onClose={() => setAsking(null)} />}
    </>
  );
}

function RightsCell({ user, onOpen }) {
  const rights = new Set(user.permissions), other = difference(rights, user.role);
  if (user.role === 'ADMIN') return <Two top="Everything" />;
  return <Two top={<button type="button" className="link key" aria-label={`Rights of ${user.username}`} onClick={onOpen}>{`${opens(rights)} of ${areasInAll} parts`}</button>} bottom={other ? `${other} than usual` : 'the usual rights'} />;
}
