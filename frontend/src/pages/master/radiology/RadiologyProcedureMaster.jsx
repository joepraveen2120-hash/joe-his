// The examinations of the radiology: what they need, how long they take and what they cost
import { useState } from 'react';
import { ClipboardList, Droplets, IndianRupee, Trash2 } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { Badge, Button, Modal, ModulePage, Two } from '../../../components/module/ui';
import { NameCell, SetupList, onlyWhole } from '../../../components/module/setup';
import { useLoad, useRound, useSave } from '../../../components/module/hooks';
import { money, unique } from '../../../components/module/format';
import { kindsOf } from '../../radiology/scanData';

const CATEGORIES = ['Diagnostic', 'Screening', 'Interventional', 'Oncology', 'Therapeutic'];
const SIDES = { NA: 'No side', BILATERAL: 'Both sides', LEFT: 'Left', RIGHT: 'Right' };
const whole = (name, label, unit) => ({ name, label, type: 'number', min: 0, unit, check: onlyWhole });
const ALL = { includeInactive: true };

export default function RadiologyProcedures() { return <ModulePage><Procedures /></ModulePage>; }

function Procedures() {
  const { hasPermission } = useAuth(), { busy, save } = useSave(), [round, again] = useRound(), list = useLoad('/radiology/procedures', ALL, round), [going, setGoing] = useState(null), all = list.data || [];
  const fill = async () => { if (await save('post', '/radiology/procedures/seed', {}, r => `${r.seeded} examinations added`)) again(); };
  const remove = async () => { if (await save('delete', `/radiology/procedures/${going.id}`, null, `${going.procedureName} is deleted`)) { setGoing(null); again(); } };
  return (
    <>
      <SetupList title="Radiology Procedures" sub="Examinations and their prices" one="Procedure" many="procedures" url="/radiology/procedures" code="procedureCode" name="procedureName" list={list} again={again} find={p => [p.modality, p.bodyPart, p.cptCode, p.category, p.department]}
        views={{
          contrast: { label: 'With contrast medium', icon: Droplets, fits: p => p.contrastRequired }, prepare: { label: 'Need preparation', icon: ClipboardList, fits: p => !!p.preparationRequired },
          free: { label: 'Without a price', icon: IndianRupee, tone: 'orange', fits: p => p.status === 'ACTIVE' && !(p.chargeAmount > 0) },
        }}
        filters={[{ key: 'kind', label: 'Kind', all: 'All kinds', width: 200, options: unique(all.map(p => p.modality)).map(value => ({ value, label: `${value} (${all.filter(p => p.modality === value).length})` })), fits: (p, v) => p.modality === v }]}
        empty={<>No procedure yet.{hasPermission('MASTERS_CREATE') && <div style={{ marginTop: 12 }}><Button busy={busy} onClick={fill}>Start with 43 common examinations</Button></div>}</>}
        columns={[
          { label: 'Examination', minWidth: 220, render: p => <NameCell row={p} name={p.procedureName}>{[p.procedureCode, p.cptCode && `CPT ${p.cptCode}`].filter(Boolean).join(' · ')}</NameCell> },
          { label: 'Kind', render: p => <Two top={p.modality} bottom={p.category !== 'Diagnostic' && p.category} /> }, { label: 'Part of the body', render: p => <Two top={p.bodyPart} bottom={p.laterality && p.laterality !== 'NA' && SIDES[p.laterality]} /> },
          { label: 'Takes', align: 'right', nowrap: true, render: p => (p.durationMinutes ? `${p.durationMinutes} min` : '—') }, { label: 'Price', align: 'right', nowrap: true, render: p => <strong>{money(p.chargeAmount)}</strong> },
          { label: 'Before the scan', render: p => (p.contrastRequired || p.preparationRequired ? <Two top={<>{p.contrastRequired && <Badge tone="blue">Contrast medium</Badge>} {!p.contrastRequired && p.preparationRequired}</>} bottom={p.contrastRequired && p.preparationRequired} /> : '—') },
        ]}
        acts={hasPermission('MASTERS_DELETE') ? p => <Button square small icon={Trash2} title="Delete" aria-label={`Delete ${p.procedureName}`} onClick={() => setGoing(p)} /> : undefined}
        form={{
          codeHint: 'XR-013', width: 860, start: { modality: 'X-Ray', category: 'Diagnostic', department: 'Radiology', laterality: 'NA', radiologistRequired: true, technologistRequired: true },
          nameHint: (name, old) => (old && name !== old.procedureName ? `Bills find the price by the name. Orders for “${old.procedureName}” then have no price.` : undefined),
          fields: () => [
            { name: 'modality', label: 'Kind', type: 'select', required: true, options: unique([...kindsOf(all), 'Interventional Radiology']) }, { name: 'bodyPart', label: 'Part of the body', maxLength: 100, placeholder: 'Chest', suggestions: unique(all.map(p => p.bodyPart)) }, { name: 'laterality', label: 'Side', type: 'select', options: Object.entries(SIDES).map(([value, label]) => ({ value, label })) },
            { ...whole('chargeAmount', 'Price', '₹'), check: v => (/^\d+$/.test(v) ? null : 'Enter whole rupees') }, whole('durationMinutes', 'Takes', 'min'), whole('viewCount', 'Views'),
            { name: 'category', label: 'Category', type: 'select', options: CATEGORIES }, { name: 'department', label: 'Department', maxLength: 50 }, { name: 'cptCode', label: 'CPT code', maxLength: 10, placeholder: '71046' },
            { type: 'heading', label: 'What it needs' },
            { name: 'contrastRequired', label: 'Contrast medium', type: 'checkbox' }, { name: 'radiologistRequired', label: 'A radiologist', type: 'checkbox' }, { name: 'technologistRequired', label: 'A technician', type: 'checkbox' },
            { name: 'preparationRequired', label: 'How the patient prepares', type: 'textarea', rows: 2, maxLength: 300, placeholder: 'Nothing to eat for 6 hours' },
          ],
        }} />
      {going && (
        <Modal title="Delete this procedure?" sub={`${going.procedureName}, ${going.procedureCode}`} width={480} onClose={() => setGoing(null)} footer={<><Button onClick={() => setGoing(null)}>Keep it</Button><Button tone="danger" busy={busy} onClick={remove}>Delete the procedure</Button></>}>
          <p style={{ margin: 0 }}>Nobody can order it any more, and new bills have no price for it. Old orders and reports stay. To stop it for a while only, take it out of use.</p>
        </Modal>
      )}
    </>
  );
}
