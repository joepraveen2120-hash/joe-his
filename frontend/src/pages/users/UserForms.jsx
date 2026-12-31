// The forms of an account: a new one, its details, its password
import { useRef, useState } from 'react';
import { ChevronDown, ChevronRight, UserRoundPlus } from 'lucide-react';
import { Button, Card, Note, PageHead } from '../../components/module/ui';
import Form, { FormDialog } from '../../components/module/Form';
import { isEmail, isPhone } from '../../components/module/setup';
import { useLoad, useSave } from '../../components/module/hooks';
import { words } from '../../components/module/format';
import { called } from './people';
import { ROLES, areasInAll, opens, usualOf } from './rights';
import RightsGrid from './RightsGrid';

const isDoctor = v => v.role === 'DOCTOR';
const name = (key, label) => ({ name: key, label, required: true, maxLength: 50 });
const passwords = [
  { name: 'password', label: 'Password', type: 'password', autoComplete: 'new-password', required: true, maxLength: 72, check: v => (v.length < 6 ? 'At least 6 characters' : null) },
  { name: 'again', label: 'Password again', type: 'password', autoComplete: 'new-password', required: true, maxLength: 72, check: (v, all) => (v !== all.password ? 'The two passwords are not the same' : null) },
];
const useDepartments = () => (useLoad('/departments/active').data || []).map(d => ({ value: d.id, label: d.name }));
const contact = departments => [
  { name: 'phone', label: 'Phone', maxLength: 15, check: isPhone }, { name: 'email', label: 'Email', maxLength: 100, check: isEmail }, { name: 'departmentId', label: 'Department', type: 'select', numeric: true, placeholder: 'None', options: departments },
];
const doctor = [
  { type: 'heading', label: 'Doctor', show: isDoctor }, { name: 'specialization', label: 'Specialty', maxLength: 100, show: isDoctor, placeholder: 'Cardiology' }, { name: 'licenseNumber', label: 'Registration number', maxLength: 50, show: isDoctor },
  { name: 'consultationFee', label: 'Consultation fee', type: 'number', min: 0, unit: '₹', show: isDoctor, hint: 'Shown when an appointment is booked' },
];
const toServer = ({ departmentId, again, usual, ...body }) => { void again; void usual; return { ...body, department: departmentId ? { id: departmentId } : null }; };

/** users: all accounts, to see at once that a username is taken */
export function NewUser({ place, users, onSaved }) {
  const { busy, save } = useSave(), departments = useDepartments(), own = useRef(false), [rights, setRights] = useState(null), [open, setOpen] = useState(false), back = () => place.go({ new: null });
  const change = (v, field) => {
    if (field === 'role') setRights(null);
    if (field === 'username') { own.current = !!v.username; return { username: v.username.toLowerCase().replace(/\s/g, '') }; }
    if ((field === 'firstName' || field === 'lastName') && !own.current) return { username: [v.firstName, v.lastName].map(x => x.trim().toLowerCase().replace(/[^a-z0-9]/g, '')).filter(Boolean).join('.').slice(0, 50) };
    return null;
  };
  const submit = async body => {
    const saved = await save('post', '/users', { ...toServer(body), status: 'ACTIVE', permissions: [...(rights ?? usualOf(body.role))] }, `${body.username} can sign in now`);
    if (saved) { onSaved(); place.go({ new: null, id: saved.id }, true); }
    return saved;
  };
  return (
    <>
      <PageHead title="New user" sub="An account for somebody who works here" back={{ label: 'Users', go: back }} />
      <div className="page-body">
        <Card>
          <Form fields={[
            { type: 'heading', label: 'Person' }, name('firstName', 'First name'), name('lastName', 'Last name'), ...contact(departments),
            { type: 'heading', label: 'Sign-in' }, { ...name('username', 'Username'), check: v => (users.some(u => u.username === v) ? 'This username is taken' : null) }, ...passwords,
            { type: 'heading', label: 'Role' }, { name: 'role', label: 'What does this person do?', type: 'choice', tiles: true, required: true, options: ROLES }, ...doctor,
          ]} change={change} keep onSubmit={submit} busy={busy} submitTone="primary" submitIcon={UserRoundPlus} submitLabel="Create account" onCancel={back}
            extra={v => v.role && (
              <div style={{ borderTop: '1px solid var(--line)', marginTop: 18, paddingTop: 16 }}>
                {v.role === 'ADMIN' ? <Note tone="orange">An administrator may open and change everything, also the accounts of others.</Note> : (
                  <>
                    <div className="pair" style={{ alignItems: 'center' }}>
                      <span><strong style={{ color: 'var(--ink)' }}>Rights: </strong>{rights ? 'your own choice' : `the usual ones of a ${words(v.role).toLowerCase()}`}, {opens(rights ?? usualOf(v.role))} of {areasInAll} parts of the app</span>
                      <Button small icon={open ? ChevronDown : ChevronRight} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide the rights' : 'Look at the rights'}</Button>
                    </div>
                    {open && <div style={{ marginTop: 16 }}><RightsGrid role={v.role} rights={rights ?? usualOf(v.role)} onChange={setRights} /></div>}
                  </>
                )}
              </div>
            )} />
        </Card>
      </div>
    </>
  );
}

/** The details of an account. own: it is the one that is signed in, so its role stays. onRole(role): the usual rights of the new role are wanted. */
export function DetailsForm({ user, own, disabled, onSave }) {
  const departments = useDepartments(), other = v => v.role !== user.role;
  return (
    <Form key={user.modifiedDate} draftKey="details" keep disabled={disabled} initial={{ ...user, departmentId: user.department?.id, usual: true }}
      // Somebody who is no longer a doctor keeps what was entered, in case it was a mistake
      onSubmit={(body, values) => onSave({ ...toServer(body), ...(!isDoctor(body) && { specialization: user.specialization, licenseNumber: user.licenseNumber, consultationFee: user.consultationFee }), username: user.username, status: user.status }, other(values) && values.usual)} submitTone="primary" submitLabel="Save details"
      fields={[
        name('firstName', 'First name'), name('lastName', 'Last name'), { name: 'role', label: 'Role', type: 'select', required: true, disabled: own, options: ROLES, hint: own ? 'Another administrator can change your role' : undefined },
        { name: 'usual', label: 'Give the usual rights of the new role', type: 'checkbox', span: 'all', show: v => other(v) && v.role !== 'ADMIN' }, ...contact(departments), ...doctor,
      ]} />
  );
}

export function PasswordForm({ user, onClose }) {
  const { busy, save } = useSave();
  return (
    <FormDialog title="New password" sub={`${called(user)}, ${user.username}`} width={440} columns={1} busy={busy} onClose={onClose} submitTone="primary" submitLabel="Set the password" fields={passwords}
      onSubmit={({ password }) => save('put', `/users/${user.id}/reset-password`, { password }, `The password of ${user.username} is changed`)} />
  );
}
