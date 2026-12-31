// One account: the person behind it, and what this person may do
import { useMemo, useState } from 'react';
import { KeyRound, Power } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button, Card, Chip, Modal, Note, RecordShell } from '../../components/module/ui';
import { initials, words } from '../../components/module/format';
import { useLoad, useSave } from '../../components/module/hooks';
import { called, isOn } from './people';
import { areasInAll, difference, opens, usualOf } from './rights';
import { DetailsForm, PasswordForm } from './UserForms';
import RightsGrid from './RightsGrid';

const same = (a, b) => a.size === b.size && [...a].every(x => b.has(x));

export default function UserRecord({ place, onSaved }) {
  const { user: me, hasPermission } = useAuth(), { data: user, loading, error, reload, setData } = useLoad(`/users/${place.id}`), { busy, save } = useSave();
  const saved = useMemo(() => new Set(user?.permissions), [user]), [typed, setTyped] = useState(null), [asking, setAsking] = useState(null);
  const rights = typed ?? saved, changed = !!typed && !same(typed, saved), may = hasPermission('USERS_EDIT'), own = user?.username === me.username, boss = user?.role === 'ADMIN', section = place.section === 'rights' ? 'rights' : 'details';
  const keep = data => { setData(data); onSaved(); return data; };

  const saveDetails = async (body, usual) => {
    const done = await save('put', `/users/${user.id}`, body, usual ? undefined : 'Details saved');
    if (!done) return null;
    if (!usual) return keep(done);
    const all = await save('put', `/users/${user.id}/permissions`, { permissions: [...usualOf(done.role)] }, `Details saved, with the usual rights of a ${words(done.role).toLowerCase()}`);
    setTyped(null);
    return keep(all || done);
  };
  const saveRights = async () => { const done = await save('put', `/users/${user.id}/permissions`, { permissions: [...rights] }, 'Rights saved. The menu of this person follows at the next sign-in.'); if (done) { keep(done); setTyped(null); } };
  const flip = async () => { const done = await save('put', `/users/${user.id}`, { ...user, status: isOn(user) ? 'INACTIVE' : 'ACTIVE' }, isOn(user) ? `${user.username} can no longer sign in` : `${user.username} can sign in again`); if (done) keep(done); setAsking(null); };

  return (
    <RecordShell backLabel="All users" onBack={place.close} name={user && called(user)} short={user && initials(user)} about={user?.username} loading={loading && !user} error={error} onRetry={reload} unsaved={changed}
      chips={user && <>{!isOn(user) && <Chip tone="gray">Switched off</Chip>}{own && <Chip tone="blue">Your account</Chip>}</>}
      facts={user ? [['Role', words(user.role)], ['Department', user.department?.name], ['Phone', user.phone], ['Email', user.email]] : []}
      actions={user && may && <><Button icon={KeyRound} onClick={() => setAsking('password')}>New password</Button>{!own && <Button icon={Power} busy={busy} onClick={() => (isOn(user) ? setAsking('off') : flip())}>{isOn(user) ? 'Switch off' : 'Switch on'}</Button>}</>}
      section={section} onSection={place.setSection} sections={[{ key: 'details', label: 'Details' }, { key: 'rights', label: 'Rights', flag: changed ? 'open' : undefined, count: user && !boss ? opens(rights) : 0 }]}>
      {user && section === 'details' && <Card title="Details"><DetailsForm user={user} own={own} disabled={!may} onSave={saveDetails} /></Card>}
      {user && section === 'rights' && (boss ? <Note>An administrator may open and change everything. Single rights only matter for the other roles.</Note> : (
        <>
          <Card title="Rights" sub={`${called(user)} can open ${opens(rights)} of ${areasInAll} parts of the app${difference(rights, user.role) ? `, with ${difference(rights, user.role)} than usual for a ${words(user.role).toLowerCase()}` : `, as usual for a ${words(user.role).toLowerCase()}`}`} className="rights-bar"
            action={may && <div className="key">{changed && <Button onClick={() => setTyped(null)}>Undo</Button>}<Button tone="primary" busy={busy} disabled={!changed} onClick={saveRights}>Save rights</Button></div>} />
          <RightsGrid role={user.role} rights={rights} onChange={setTyped} disabled={!may} locked={r => own && ['USERS_VIEW', 'USERS_EDIT'].includes(r)} />
        </>
      ))}
      {asking === 'password' && <PasswordForm user={user} onClose={() => setAsking(null)} />}
      {asking === 'off' && (
        <Modal title="Switch this account off?" sub={`${called(user)}, ${user.username}`} width={460} onClose={() => setAsking(null)} footer={<><Button onClick={() => setAsking(null)}>Leave it on</Button><Button tone="danger" busy={busy} onClick={flip}>Switch it off</Button></>}>
          <p style={{ margin: 0 }}>{called(user)} can no longer sign in, and pages that are open stop working at once. Everything this person entered stays. You can switch the account on again at any time.</p>
        </Modal>
      )}
    </RecordShell>
  );
}
