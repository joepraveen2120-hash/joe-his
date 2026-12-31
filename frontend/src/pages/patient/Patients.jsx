import { useState } from 'react';
import { Pencil, Plus, Search, ShieldCheck, UserPlus, UserRoundCheck, UserRoundSearch, UsersRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Badge, Button, DataTable, Empty, ListHeader, ModulePage, Num, PageHead, PatientCell, StatStrip, Two } from '../../components/module/ui';
import { useLoad, usePlace } from '../../components/module/hooks';
import { fmtDate, isoDate, matches, mrnOf, personName, plural, words } from '../../components/module/format';
import PatientForm from './PatientForm';
import PatientRecord from './PatientRecord';

export default function Patients() {
  return <ModulePage><PatientsHome /></ModulePage>;
}

const expired = p => p.insuranceValidityDate && p.insuranceValidityDate < isoDate();
const COLUMNS = [
  { label: 'Patient', minWidth: 170, render: p => <PatientCell patient={p} /> },
  { label: 'MRN', render: p => <Num>{mrnOf(p)}</Num> },
  { label: 'Born', nowrap: true, render: p => fmtDate(p.dateOfBirth) },
  { label: 'Phone', nowrap: true, render: p => p.phone },
  { label: 'Blood', render: p => p.bloodGroup || '—' },
  { label: 'Insurance', minWidth: 170, render: p => (p.insurancePayer
    ? <Two top={p.insurancePayer.payerName} bottom={<>{p.insurancePolicyNumber}{expired(p) && <strong style={{ color: C.red }}>{p.insurancePolicyNumber && ' · '}expired</strong>}</>} />
    : <span style={{ color: C.mut }}>Pays cash</span>) },
  { label: 'Registered', nowrap: true, render: p => fmtDate(p.createdDate) },
  { label: 'Status', render: p => (p.status === 'ACTIVE' ? <span style={{ color: C.mut }}>Active</span> : <Badge>{words(p.status)}</Badge>) },
];

/** /patients is the list, ?id= one patient, ?new=1 the registration, ?find=1 the search before it. */
function PatientsHome() {
  const { hasPermission } = useAuth();
  const [round, setRound] = useState(0);
  const again = () => setRound(n => n + 1);
  const place = usePlace(null, again);
  const [search, setSearch] = useState('');
  const [only, setOnly] = useState('');
  const mayAdd = hasPermission('PATIENTS_CREATE'), mayEdit = hasPermission('PATIENTS_EDIT');
  const adding = mayAdd && place.param('new'), finding = place.param('find');
  const list = useLoad(place.id || adding || finding ? null : '/patients', null, round);

  if (adding) return <PatientForm place={place} />;
  if (place.id) return place.param('edit') && mayEdit ? <PatientForm key={place.id} id={place.id} place={place} /> : <PatientRecord key={place.id} id={place.id} place={place} mayEdit={mayEdit} />;

  const table = {
    columns: COLUMNS, onOpen: p => place.open(p.id), openLabel: 'Open',
    acts: mayEdit ? p => <Button small square icon={Pencil} aria-label={`Edit ${personName(p)}`} title="Edit" onClick={() => place.go({ id: p.id, edit: 1 })} /> : null,
  };
  if (finding) return <FindPatient place={place} table={table} mayAdd={mayAdd} />;

  const rows = (list.data || []).slice().sort((a, b) => b.id - a.id);
  const kinds = { TODAY: p => p.createdDate?.startsWith(isoDate()), INSURED: p => p.insurancePayer, ACTIVE: p => p.status === 'ACTIVE' };
  const count = key => rows.filter(kinds[key]).length;
  const tile = (key, label, icon) => ({ label, value: count(key), icon, onClick: () => setOnly(only === key ? '' : key), active: only === key });
  const fits = p => (!only || kinds[only](p)) && matches(search, personName(p), p.mrn, p.phone, p.alternatePhone, p.email, p.gender, p.bloodGroup, p.dateOfBirth, fmtDate(p.dateOfBirth), p.city, p.addressLine1);

  return (
    <>
      <ListHeader title="Patients" sub={list.data ? `${plural(rows.length, 'patient')} on record` : 'Everybody who has been registered'} search={search} onSearch={setSearch} placeholder="Search patients, MRN, phone…" onRefresh={again} loading={list.loading}>
        <Button icon={UserRoundSearch} onClick={() => place.go({ find: 1 })}>Search patient</Button>
        {mayAdd && <Button tone="primary" icon={Plus} onClick={() => place.go({ new: 1 })}>New patient</Button>}
      </ListHeader>
      <div className="page-body gaps">
        <StatStrip ready={!!list.data} items={[
          { label: 'Patients on record', value: rows.length, icon: UsersRound, onClick: () => setOnly(''), active: !only },
          tile('TODAY', 'Registered today', UserPlus), tile('INSURED', 'With insurance', ShieldCheck), tile('ACTIVE', 'Active', UserRoundCheck),
        ]} />
        <DataTable {...table} rows={list.data && rows.filter(fits)} loading={list.loading} error={list.error} onRetry={list.reload} empty="No patient matches." />
      </div>
    </>
  );
}

/** Asks the whole register first, so that nobody is registered twice. */
function FindPatient({ place, table, mayAdd }) {
  const [text, setText] = useState('');
  const [asked, setAsked] = useState('');
  const found = useLoad(asked ? '/patients/search' : null, { q: asked });
  const register = () => place.go({ find: null, new: 1, phone: /^\d{3,}$/.test(asked) ? asked : null });
  const known = asked && !found.loading && found.data;

  return (
    <>
      <PageHead back={{ label: 'Patients', go: () => place.go({ find: null }) }} title="Search patient" sub="Look for the patient before you register a new one">
        {mayAdd && known?.length > 0 && <Button icon={Plus} onClick={register}>Register new instead</Button>}
      </PageHead>
      <div className="page-body gaps">
        <form className="card card-pad" style={{ display: 'flex', gap: 10 }} onSubmit={e => { e.preventDefault(); setAsked(text.trim()); }}>
          <div className="find" style={{ flex: 1 }}>
            <Search size={17} />
            <input autoFocus type="search" className="field" value={text} onChange={e => { setText(e.target.value); setAsked(''); }} placeholder="Patient name, MRN or phone number" aria-label="Patient name, MRN or phone number" />
          </div>
          <Button type="submit" tone="primary" busy={found.loading && !!asked} disabled={!text.trim()}>Search</Button>
        </form>
        {asked && (known && !known.length
          ? <section className="card"><Empty action={mayAdd && <Button tone="primary" icon={Plus} onClick={register}>Register new patient</Button>}><strong style={{ display: 'block', color: C.ink, fontSize: 17 }}>No patient found</strong>Nobody is registered under “{asked}”.</Empty></section>
          : <DataTable {...table} rows={found.loading ? null : found.data} loading={found.loading} error={found.error} onRetry={found.reload} />)}
      </div>
    </>
  );
}
