// Who the hospital is, as every printed paper names it, and the rules its pages work by.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, BedSingle, ChevronRight, ClipboardList, CalendarDays, ListChecks, Network, Plus, UserCog, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Activity, Button, Card, ListHeader, ModulePage, Paper, Problem, Spinner, Stack, Tabs } from '../../components/module/ui';
import Form from '../../components/module/Form';
import { useLoad, usePlace, useSave } from '../../components/module/hooks';
import { fmtDate, isoDate } from '../../components/module/format';
import { setHospital } from '../../components/module/hospital';
import { useCatalogue } from '../../components/module/labtests';
import { html } from '../../components/module/print';
import { isEmail, isPhone, onlyWhole } from '../../components/module/setup';
import { ABOUT_LIMITS, limitForm, sendLimits } from '../lab/limits';
import { LEVELS, Level } from '../emergency/levels';

export const GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
const TABS = [['hospital', 'Hospital'], ['emergency', 'Emergency'], ['theatre', 'Operation Theatre'], ['blood', 'Blood Bank'], ['laboratory', 'Laboratory'], ['changes', 'Changes']];

export default function Settings() { return <ModulePage><SettingsHome /></ModulePage>; }

function SettingsHome() {
  const { hasPermission } = useAuth(), place = usePlace('hospital'), list = useLoad('/settings'), { busy, save } = useSave();
  const s = list.data, edit = hasPermission('SETTINGS_EDIT');
  /** One part at a time: { paper }, { emergency }, { theatre } or { blood } */
  const send = async (part, message) => {
    const saved = await save('put', '/settings', part, message);
    if (saved) { list.setData(saved); setHospital(saved); }
    return saved;
  };
  const common = { s, edit, busy, send }, Part = { hospital: Hospital, emergency: Emergency, theatre: Theatre, blood: Blood, laboratory: Laboratory, changes: Changes }[place.tab] ?? Hospital;
  return (
    <>
      <ListHeader title="Settings" sub="Who the hospital is and the rules it works by" onRefresh={list.reload} loading={list.loading} tabs={<Tabs value={place.tab} onChange={place.setTab} tabs={TABS.map(([key, label]) => ({ key, label }))} />} />
      <div className="page-body">
        {list.error && <Problem text={list.error} onRetry={list.reload} />}
        {!s ? !list.error && <Spinner /> : <Part key={place.tab} {...common} />}
      </div>
    </>
  );
}

// ─── The hospital ────────────────────────────────────────────────────────────

const PAPER = ['name', 'tagline', 'address', 'phone', 'emergencyPhone', 'email', 'website', 'registrationNumber', 'gstNumber', 'pharmacyLicence', 'bloodLicence'];

/** The value as it is once the typing has paused */
function usePaused(value, wait = 350) {
  const [seen, setSeen] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setSeen(value), wait); return () => clearTimeout(timer); }, [value, wait]);
  return seen;
}

function Hospital({ s, edit, busy, send }) {
  const [typed, setTyped] = useState(s), shown = usePaused(typed);
  return (
    <div className="two even">
      <Card title="Name and address" sub="They stand on every printed paper.">
        <Form columns={2} initial={s} keep busy={busy} disabled={!edit} submitTone="primary" submitLabel="Save name and address" change={values => { setTyped(values); return null; }} onSubmit={body => send({ paper: body }, 'The name and the address are saved')}
          fields={[
            { name: 'name', label: 'Name of the hospital', required: true, maxLength: 100, span: 'all' },
            { name: 'tagline', label: 'Line below the name', maxLength: 150, span: 'all', placeholder: 'Multi-specialty hospital' },
            { name: 'address', label: 'Address', type: 'textarea', rows: 2, maxLength: 300 },
            { name: 'phone', label: 'Phone', maxLength: 60, check: isPhone }, { name: 'emergencyPhone', label: 'Phone of the emergency', maxLength: 60, check: isPhone },
            { name: 'email', label: 'Email', maxLength: 100, check: isEmail }, { name: 'website', label: 'Website', maxLength: 100 },
            { type: 'heading', label: 'Official numbers' },
            { name: 'registrationNumber', label: 'Registration number', maxLength: 60, hint: 'In the last line of every paper' }, { name: 'gstNumber', label: 'GSTIN', maxLength: 30, hint: 'In the last line of every paper' },
            { name: 'pharmacyLicence', label: 'Drug licence', maxLength: 60, hint: 'On the receipt for medicines' }, { name: 'bloodLicence', label: 'Licence of the blood bank', maxLength: 60, hint: 'On the label of every blood unit' },
          ]} />
      </Card>
      <Stack>
        <Card title="How it looks on paper">
          <div style={{ border: '1px solid var(--line)', borderRadius: 12, overflow: 'hidden' }}><Paper doc={sample(shown)} /></div>
        </Card>
        <Elsewhere />
      </Stack>
    </div>
  );
}
const sample = s => ({
  of: Object.fromEntries(PAPER.map(key => [key, s[key]?.trim?.() ?? s[key]])), title: 'Discharge summary', number: 'Example',
  facts: [['Patient', 'Asha Example'], ['Age and sex', '45 y, female'], ['Date', fmtDate(isoDate())]], body: html`<p style="margin-top:14px;color:#555">The text of the paper stands here.</p>`,
});

const LINKS = [
  { to: '/users', perm: 'USERS_VIEW', icon: UserCog, label: 'Users', about: 'Who may see and change what' }, { to: '/master/departments', perm: 'MASTERS_VIEW', icon: Network, label: 'Departments', about: 'Specialties, heads and floors' },
  { to: '/master/wards', perm: 'MASTERS_VIEW', icon: BedSingle, label: 'Wards & Beds', about: 'Rooms, beds and their prices' }, { to: '/master/services', perm: 'MASTERS_VIEW', icon: ListChecks, label: 'Services', about: 'What the hospital charges' },
  { to: '/appointments?tab=hours', perm: 'APPOINTMENTS_VIEW', icon: CalendarDays, label: 'Clinic Hours', about: 'When each doctor sees patients' }, { to: '/lab/tests', perm: 'LAB_EDIT', icon: ClipboardList, label: 'Test Catalogue', about: 'Normal ranges and critical limits' },
];
function Elsewhere() {
  const { hasPermission } = useAuth(), links = LINKS.filter(l => hasPermission(l.perm));
  return links.length > 0 && (
    <Card title="More of the administration">
      <ul className="go-list">{links.map(({ to, icon: Icon, label, about }) => <li key={to}><Link to={to}><span className="face" aria-hidden="true"><Icon size={18} /></span><span><strong>{label}</strong><span className="second">{about}</span></span><ChevronRight size={17} /></Link></li>)}</ul>
    </Card>
  );
}

// ─── Emergency ───────────────────────────────────────────────────────────────

const minutes = (name, label, more) => ({ name, label, type: 'number', required: true, unit: 'min', min: 1, max: 1440, check: onlyWhole, ...more });
const LIMITS = [2, 3, 4, 5].map(n => `level${n}Minutes`);
const levelField = n => minutes(`level${n}Minutes`, `Level ${n}, ${LEVELS[n].label.toLowerCase()}`, {
  mark: <Level level={n} />, check: (value, v) => onlyWhole(value) ?? (n > 2 && Number(value) < Number(v[`level${n - 1}Minutes`]) ? `Not less than level ${n - 1}` : null),
});

function Emergency({ s, edit, busy, send }) {
  return (
    <div className="two even">
      <Card title="Time limits" sub="How long a patient may wait for a doctor. Later, the line turns red.">
        <Form columns={2} initial={s} keep busy={busy} disabled={!edit} submitTone="primary" submitLabel="Save time limits" onSubmit={body => send({ emergency: { ...body, places: s.emergencyPlaces } }, 'The time limits are saved')}
          fields={[
            { type: 'part', render: () => <div className="limit-first"><Level level={1} /><span>Level 1, at once: no waiting at all</span></div> }, ...[2, 3, 4, 5].map(levelField),
            { type: 'heading', label: 'After a bed was asked for' }, minutes('bedWaitMinutes', 'The patient is in it within', { min: 10, max: 7 * 1440, span: 'all', hint: 'Later, the home page of the admission desk names the patient' }),
          ]} />
      </Card>
      <Places s={s} edit={edit} busy={busy} send={send} />
    </div>
  );
}

let made = 0;
const row = name => ({ key: made++, name });
/** The rooms, bays and beds of the emergency department, in the order of its board. */
function Places({ s, edit, busy, send }) {
  const [rows, setRows] = useState(() => s.emergencyPlaces.map(row)), box = useRef(null);
  const names = rows.map(r => r.name.trim()), twice = names.map((n, i) => !!n && names.findIndex(x => x.toLowerCase() === n.toLowerCase()) !== i), wrong = names.map((n, i) => (!n ? 'Enter a name' : twice[i] ? 'This name is on the list already' : null));
  const change = (i, name) => setRows(rows.map((r, n) => (n === i ? { ...r, name } : r)));
  const move = (i, by) => { const list = [...rows]; [list[i], list[i + by]] = [list[i + by], list[i]]; setRows(list); };
  const add = () => { setRows([...rows, row('')]); setTimeout(() => box.current.querySelector('li:last-child input')?.focus()); };
  const dirty = JSON.stringify(names) !== JSON.stringify(s.emergencyPlaces);
  return (
    <Card title="Places" sub="Rooms, bays and beds. One place holds one patient.">
      <ul ref={box} className="place-list">
        {rows.map((r, i) => (
          <li key={r.key}>
            <input className={wrong[i] && names[i] ? 'field wrong' : 'field'} aria-label={`Place ${i + 1}`} value={r.name} maxLength={40} disabled={!edit} placeholder="Bay 7" onChange={e => change(i, e.target.value)} />
            {edit && (
              <>
                <button type="button" className="close" disabled={!i} aria-label={`Move ${r.name || 'this place'} up`} title="Up" onClick={() => move(i, -1)}><ArrowUp size={17} /></button>
                <button type="button" className="close" disabled={i === rows.length - 1} aria-label={`Move ${r.name || 'this place'} down`} title="Down" onClick={() => move(i, 1)}><ArrowDown size={17} /></button>
                <button type="button" className="close" disabled={rows.length === 1} aria-label={`Remove ${r.name || 'this place'}`} title="Remove" onClick={() => setRows(rows.filter((_, n) => n !== i))}><X size={17} /></button>
              </>
            )}
            {twice[i] && <span className="part-fault">{wrong[i]}</span>}
          </li>
        ))}
      </ul>
      {edit && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 18 }}>
          <Button tone="primary" busy={busy} disabled={!dirty || wrong.some(Boolean)} onClick={() => send({ emergency: { ...Object.fromEntries([...LIMITS, 'bedWaitMinutes'].map(key => [key, s[key]])), places: names } }, 'The places are saved')}>Save places</Button>
          <Button icon={Plus} onClick={add}>Add a place</Button>
        </div>
      )}
    </Card>
  );
}

// ─── Theatre, blood bank, laboratory ─────────────────────────────────────────

const Theatre = ({ s, edit, busy, send }) => (
  <Narrow title="Operation Theatre" sub="For the plan of the rooms">
    <Form columns={1} initial={s} keep busy={busy} disabled={!edit} submitTone="primary" submitLabel="Save" onSubmit={body => send({ theatre: body }, 'The times of the theatre are saved')}
      fields={[
        minutes('cleaningMinutes', 'Cleaning after each operation', { min: 0, max: 240, hint: 'So long a room stays closed before the next operation can start' }),
        minutes('lateOperationMinutes', 'An operation counts as not started after', { min: 5, hint: 'Counted from its planned time. It is marked in the plan until somebody starts it or chooses a new time.' }),
      ]} />
  </Narrow>
);

const Blood = ({ s, edit, busy, send }) => (
  <Narrow title="Blood Bank" sub="For the stock and for units that wait for a patient">
    <Form columns={4} least={100} initial={{ reserveHours: s.bloodReserveHours, ...Object.fromEntries(GROUPS.map((g, i) => [`g${i}`, s.bloodMinimum[g] ?? 0])) }} keep busy={busy} disabled={!edit} submitTone="primary" submitLabel="Save"
      onSubmit={body => send({ blood: { reserveHours: body.reserveHours, minimum: Object.fromEntries(GROUPS.map((g, i) => [g, body[`g${i}`]])) } }, 'The rules of the blood bank are saved')}
      fields={[
        { name: 'reserveHours', label: 'A cross-matched unit is kept for its patient for', type: 'number', unit: 'hours', required: true, min: 1, max: 336, span: 'all', check: onlyWhole, hint: 'Then it is free for others again, and a new sample of the patient is needed' },
        { type: 'heading', label: 'Red cells that are always there' },
        ...GROUPS.map((g, i) => ({ name: `g${i}`, label: g.replace('-', '−'), type: 'number', required: true, min: 0, max: 500, check: onlyWhole })),
      ]} />
  </Narrow>
);

function Laboratory() {
  const { hasPermission } = useAuth(), { limits, ready } = useCatalogue(), { busy, save } = useSave(), edit = hasPermission('LAB_EDIT');
  if (!ready) return <Spinner />;
  return (
    <Narrow title="Laboratory" sub="Time from the order to the released result">
      <Form columns={2} keep busy={busy} disabled={!edit} submitTone="primary" submitLabel="Save time limits" onSubmit={body => sendLimits(save, body)} {...limitForm(limits)} note={<p className="second" style={{ margin: '0 0 16px' }}>{ABOUT_LIMITS}</p>} />
    </Narrow>
  );
}
const Narrow = props => <div style={{ maxWidth: 720 }}><Card {...props} /></div>;

// ─── What was changed ────────────────────────────────────────────────────────

function Changes() {
  const { data, error, reload } = useLoad('/settings/changes');
  if (!data) return error ? <Problem text={error} onRetry={reload} /> : <Spinner />;
  return <Narrow title="Changes">{data.length ? <Activity entries={data} /> : <p className="second" style={{ margin: 0 }}>Nothing was changed yet. The usual values count.</p>}</Narrow>;
}
