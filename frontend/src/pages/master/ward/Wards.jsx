// The wards of the hospital and their beds: how many there are, what a day costs, and which are out of use
import { useState } from 'react';
import { BedDouble, BedSingle, Building2, CalendarCheck, CircleCheck, UserRound, Wrench } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { Button, Meter, ModulePage, Tabs, Two } from '../../../components/module/ui';
import { FormDialog } from '../../../components/module/Form';
import { NameCell, SetupList, onlyWhole } from '../../../components/module/setup';
import { BED_STATES, BedStatus, byBed } from '../../../components/module/beds';
import { useLoad, usePlace, useRound, useSave } from '../../../components/module/hooks';
import { money, options, plural, unique, words } from '../../../components/module/format';

const WARD_KINDS = ['GENERAL', 'ICU', 'PRIVATE', 'SEMI_PRIVATE', 'MATERNITY', 'PEDIATRIC', 'NICU', 'OT', 'EMERGENCY'], BED_KINDS = ['GENERAL', 'ICU', 'PRIVATE', 'SEMI_PRIVATE', 'DELUXE'];
const FREE = ['AVAILABLE', 'RESERVED', 'MAINTENANCE'];
const price = { name: 'chargePerDay', label: 'Price per day', type: 'number', min: 0, unit: '₹' };
const kind = { name: 'bedType', label: 'Kind', type: 'select', required: true, options: options(BED_KINDS) };

export default function Wards() { return <ModulePage><Setup /></ModulePage>; }

function Setup() {
  const { hasPermission } = useAuth(), place = usePlace('wards'), [round, again] = useRound(), [filling, setFilling] = useState(null);
  const wards = useLoad('/wards', null, round), beds = useLoad('/beds', null, round), tab = place.tab === 'beds' ? 'beds' : 'wards', state = place.param('state');
  const all = beds.data || [], of = w => all.filter(b => b.ward?.id === w.id), used = list => list.filter(b => b.status === 'OCCUPIED').length;
  const missing = w => Math.max(0, (w.capacity ?? 0) - of(w).length), show = key => place.go({ tab: 'beds', state: tab === 'beds' && state === key ? null : key, view: null }, true);

  const page = {
    title: 'Wards & Beds', sub: 'What the hospital has', again,
    tabs: picks => <Tabs value={tab} onChange={key => place.go({ tab: key, state: null, ward: null, kind: null, view: null }, true)} tabs={[{ key: 'wards', label: 'Wards' }, { key: 'beds', label: 'Beds' }]}>{picks}</Tabs>,
    tiles: [
      { label: 'Wards', value: wards.data?.length ?? '—', icon: Building2, onClick: () => place.go({ tab: null, state: null, ward: null, kind: null }, true), active: tab === 'wards' },
      { label: 'Beds', value: beds.data?.length ?? '—', icon: BedDouble, onClick: () => show(null), active: tab === 'beds' && !state },
      ...[['AVAILABLE', 'Free', CircleCheck], ['OCCUPIED', 'In use', UserRound], ['RESERVED', 'Reserved', CalendarCheck], ['MAINTENANCE', 'In repair', Wrench]].map(([key, label, icon]) => ({ label, icon, value: beds.data ? all.filter(b => b.status === key).length : '—', onClick: () => show(key), active: tab === 'beds' && state === key })),
    ],
  };

  return tab === 'wards' ? (
    <>
      <SetupList key="wards" {...page} one="Ward" many="wards" url="/wards" code="wardCode" name="wardName" list={wards} find={w => [w.floor, w.wardType && words(w.wardType)]} onOpen={w => place.go({ tab: 'beds', ward: String(w.id) })} openLabel="Beds"
        acts={hasPermission('MASTERS_CREATE') ? w => missing(w) > 0 && w.status === 'ACTIVE' && <Button small icon={BedSingle} aria-label={`Make beds for ${w.wardName}`} onClick={() => setFilling(w)}>Make {missing(w)}</Button> : undefined}
        columns={[
          { label: 'Ward', minWidth: 190, render: w => <NameCell row={w} name={w.wardName}>{w.wardCode}</NameCell> }, { label: 'Kind', render: w => words(w.wardType) }, { label: 'Floor', render: w => w.floor || '—' },
          { label: 'Beds', align: 'right', nowrap: true, render: w => <Two top={<strong>{of(w).length}</strong>} bottom={missing(w) > 0 && `of ${w.capacity}`} /> },
          { label: 'In use', render: w => (of(w).length ? <Meter value={used(of(w))} max={of(w).length} text={`· ${used(of(w))} of ${of(w).length}`} width={130} /> : '—') },
        ]}
        form={{
          codeHint: 'GEN01', start: { wardType: 'GENERAL' }, after: (saved, old) => { if (!old && saved.capacity > 0) setFilling(saved); },
          fields: w => [
            { name: 'wardType', label: 'Kind', type: 'select', required: true, options: options(WARD_KINDS) }, { name: 'floor', label: 'Floor', maxLength: 20, placeholder: '2nd Floor', suggestions: unique((wards.data || []).map(x => x.floor)) },
            { name: 'capacity', label: 'Room for', type: 'number', min: 0, max: 200, unit: 'beds', check: onlyWhole, hint: v => (w && Number(v.capacity) < of(w).length ? `It has ${plural(of(w).length, 'bed')} already` : undefined) },
          ],
        }} />
      {filling && <Fill ward={filling} there={of(filling)} onClose={() => setFilling(null)} onSaved={again} />}
    </>
  ) : (
    <SetupList key="beds" {...page} one="Bed" many="beds" url="/beds" code="bedNumber" switches={false} list={{ ...beds, data: beds.data && [...beds.data].sort(byBed) }} placeholder="Search bed, room, ward…" find={b => [b.roomNumber, b.ward?.wardName, b.bedType && words(b.bedType)]}
      filters={[
        { key: 'ward', label: 'Ward', all: 'All wards', width: 210, options: (wards.data || []).map(w => ({ value: String(w.id), label: w.wardName })), fits: (b, v) => String(b.ward?.id) === v },
        { key: 'kind', label: 'Kind', all: 'All kinds', width: 140, options: unique(all.map(b => b.bedType)).map(value => ({ value, label: words(value) })), fits: (b, v) => b.bedType === v },
        { key: 'state', label: 'State', all: 'Any state', width: 130, options: BED_STATES.filter(o => all.some(b => b.status === o.value) || o.value === state), fits: (b, v) => b.status === v },
      ]}
      columns={[
        { label: 'Bed', nowrap: true, render: b => <strong>{b.bedNumber}</strong> }, { label: 'Ward', minWidth: 180, render: b => <Two top={b.ward?.wardName} bottom={b.ward?.floor} /> }, { label: 'Room', render: b => b.roomNumber || '—' }, { label: 'Kind', render: b => words(b.bedType) },
        { label: 'Price per day', align: 'right', nowrap: true, render: b => money(b.chargePerDay) }, { label: 'State', render: b => <BedStatus status={b.status} /> },
      ]}
      form={{
        codeLabel: 'Number', codeHint: 'GWM-09', start: { status: 'AVAILABLE', bedType: 'GENERAL', wardId: place.param('ward') }, read: b => ({ ...b, wardId: b.ward?.id }),
        // What is not in the form of a bed with a patient stays as it is
        write: ({ wardId, ...body }, b) => ({ ...body, ward: { id: wardId ?? b.ward.id }, status: body.status ?? null }),
        fields: b => [
          ...(b?.status === 'OCCUPIED' ? [{ type: 'note', tone: 'blue', label: 'A patient lies in this bed. It becomes free when the patient is moved or discharged.' }] : [{ name: 'wardId', label: 'Ward', type: 'select', numeric: true, required: true, span: b ? 1 : 2, options: (wards.data || []).filter(w => w.status === 'ACTIVE' || w.id === b?.ward?.id).map(w => ({ value: w.id, label: w.wardName })) }]),
          { name: 'roomNumber', label: 'Room', maxLength: 20 }, kind, price,
          ...(b?.status === 'OCCUPIED' ? [] : [{ name: 'status', label: 'State', type: 'select', required: true, options: BED_STATES.filter(o => FREE.includes(o.value) || o.value === b?.status) }]),
        ],
      }} />
  );
}

/** Makes the beds that are missing in a ward, all of one kind and price. */
function Fill({ ward, there, onClose, onSaved }) {
  const { busy, save } = useSave(), n = ward.capacity - there.length, like = there[0];
  const send = async body => { const saved = await save('post', `/beds/generate/${ward.id}`, body, r => `${plural(r.generated, 'bed')} made${r.first ? `: ${r.first}${r.last !== r.first ? ` to ${r.last}` : ''}` : ''}`); if (saved) onSaved(); return saved; };
  return (
    <FormDialog title={`Make ${plural(n, 'bed')}`} sub={`${ward.wardName}: ${there.length} of ${ward.capacity} ${there.length === 1 ? 'is' : 'are'} there`} width={460} columns={2} busy={busy} onClose={onClose} onSubmit={send} submitTone="primary" submitLabel={`Make ${plural(n, 'bed')}`}
      initial={{ bedType: like?.bedType ?? (BED_KINDS.includes(ward.wardType) ? ward.wardType : ward.wardType === 'NICU' ? 'ICU' : 'GENERAL'), chargePerDay: like?.chargePerDay }} fields={[kind, { ...price, hint: v => (v.chargePerDay ? undefined : 'Without it, bills have no price for the stay') }]} />
  );
}
