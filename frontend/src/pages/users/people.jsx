// What the staff directory and the user accounts have in common: search, tiles and filters
import { useMemo, useState } from 'react';
import { PowerOff, Stethoscope, UserRound, UserRoundCog, UsersRound } from 'lucide-react';
import { Badge, Pick, Two } from '../../components/module/ui';
import { usePlace } from '../../components/module/hooks';
import { doctorName, matches, personName, unique, words } from '../../components/module/format';
import { ROLES } from './rights';

export const isOn = u => u.status === 'ACTIVE';
export const called = u => (u.role === 'DOCTOR' ? doctorName(u) : personName(u));
export const Person = ({ user, children }) => <Two top={<><strong>{called(user)}</strong>{!isOn(user) && <> <Badge>Switched off</Badge></>}</>} bottom={children} />;

const OTHER = 'OTHER', isOther = u => u.role !== 'DOCTOR' && u.role !== 'NURSE';

/** people: from /users. Role, department and the tile stand in the address. */
export function usePeople(people) {
  const place = usePlace(), [search, setSearch] = useState(''), role = place.param('role') ?? '', department = place.param('department') ?? '', off = place.param('view') === 'off';
  const all = useMemo(() => [...(people || [])].sort((a, b) => personName(a).localeCompare(personName(b))), [people]), go = changes => place.go(changes, true);
  const rows = all.filter(u => (!off || !isOn(u)) && (!role || (role === OTHER ? isOther(u) : u.role === role)) && (!department || u.department?.name === department) && matches(search, called(u), u.username, u.email, u.phone, words(u.role), u.department?.name, u.specialization));
  const count = fits => (people ? all.filter(fits).length : '—'), kind = (label, icon, value, fits) => ({ label, icon, value: count(fits), onClick: () => go({ role: role === value ? null : value, view: null }), active: !off && role === value });
  return {
    all, rows, search, setSearch, place,
    tiles: [
      { label: 'All staff', icon: UsersRound, value: count(() => true), onClick: () => go({ role: null, view: null }), active: !off && !role },
      kind('Doctors', Stethoscope, 'DOCTOR', u => u.role === 'DOCTOR'), kind('Nurses', UserRound, 'NURSE', u => u.role === 'NURSE'), kind('Other staff', UserRoundCog, OTHER, isOther),
      { label: 'Switched off', icon: PowerOff, value: count(u => !isOn(u)), onClick: () => go({ view: off ? null : 'off', role: null }), active: off },
    ],
    filters: (
      <>
        <Pick label="Role" all="All roles" width={180} value={role === OTHER ? '' : role} onChange={value => go({ role: value })} options={ROLES.filter(r => all.some(u => u.role === r.value) || r.value === role).map(r => ({ value: r.value, label: `${r.label} (${all.filter(u => u.role === r.value).length})` }))} />
        <Pick label="Department" all="All departments" width={190} value={department} onChange={value => go({ department: value })} options={unique(all.map(u => u.department?.name))} />
      </>
    ),
  };
}
