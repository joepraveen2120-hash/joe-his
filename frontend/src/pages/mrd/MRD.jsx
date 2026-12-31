import { useState } from 'react';
import { Archive, ClipboardCheck, FileClock, FileQuestion, FolderInput, FolderOutput, ScanSearch, Tags } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Badge, Button, Card, DataTable, DateRange, Kpis, ListHeader, MiniTable, ModulePage, Num, PatientCell, Pick, Problem, Spinner, Stack, StatStrip, Tabs, Two } from '../../components/module/ui';
import { Bars, ChartCard } from '../../components/module/charts';
import { useLoad, usePlace, useSave } from '../../components/module/hooks';
import { daysBetween, daysFromNow, doctorName, fmtDate, isoDate, matches, mrnOf, personName, plural, unique } from '../../components/module/format';
import { STAGE, daysOverdue, dischargeType, isLate, place as placeOf } from './mrdData';
import MrdChart from './MrdChart';

export default function MRD() {
  return <ModulePage><MrdHome /></ModulePage>;
}

const STAGES = ['AWAITED', 'RECEIVED', 'CODED', 'AUDITED'];
const ago = date => { const n = daysBetween(date); return n === 0 ? 'today' : `${plural(n, 'day')} ago`; };

function MrdHome() {
  const { hasPermission } = useAuth();
  const [round, setRound] = useState(0);
  const again = () => setRound(n => n + 1);
  const place = usePlace('todo', again);
  const list = useLoad('/mrd/files', null, round);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [stage, setStage] = useState('');
  const [special, setSpecial] = useState('');
  const [[from, to], setDates] = useState([daysFromNow(-30), isoDate()]);
  const { busy, save } = useSave();

  if (place.id) return <MrdChart key={place.id} id={place.id} place={place} />;

  const rows = (list.data || []).map(r => ({ ...r, id: r.file.id, stay: r.file.admission, patient: r.file.admission.patient, overdue: daysOverdue(r.movement) }));
  const open = rows.filter(r => r.file.status !== 'ARCHIVED').sort((a, b) => STAGES.indexOf(a.file.status) - STAGES.indexOf(b.file.status) || a.id - b.id);
  const archived = rows.filter(r => r.file.status === 'ARCHIVED');
  const issued = rows.filter(r => r.movement).sort((a, b) => b.overdue - a.overdue);
  const missing = open.filter(r => r.file.status !== 'AWAITED').flatMap(r => r.missing.map(m => ({ ...r, ...m, key: `${r.id}-${m.document}` })));
  const fits = (r, ...more) => matches(search, personName(r.patient), r.patient.mrn, r.stay.admissionNumber, r.file.fileNumber, r.primaryCode?.code, r.primaryCode?.description, ...more) && (!department || r.stay.department?.name === department);
  const tab = place.tab;
  const show = key => { place.setTab('todo'); setStage(tab === 'todo' && stage === key ? '' : key); };
  const count = key => open.filter(r => r.file.status === key).length;
  const lookForFiles = async () => { if (await save('post', '/mrd/sync', {}, r => (r.created ? `${plural(r.created, 'file')} opened for earlier discharges` : 'Every discharged patient has a file'))) again(); };

  const file = { label: 'File', render: r => <Two mono top={r.file.fileNumber} bottom={r.stay.admissionNumber} /> };
  const who = [
    { label: 'Patient', render: r => <PatientCell patient={r.patient} detail={mrnOf(r.patient)} /> },
    { label: 'Department', render: r => <Two top={r.stay.department?.name} bottom={doctorName(r.stay.doctor)} /> },
  ];
  const left = { label: 'Discharged', nowrap: true, render: r => <div><div>{fmtDate(r.stay.dischargeDate)}</div><div style={{ fontSize: 13, marginTop: 1, color: isLate(r.file) ? C.red : C.mut, fontWeight: isLate(r.file) ? 600 : 400 }}>{ago(r.stay.dischargeDate)}{isLate(r.file) ? ', late' : ''}</div></div> };
  const code = { label: 'Diagnosis', minWidth: 130, render: r => (r.primaryCode ? <Two mono top={r.primaryCode.code} bottom={r.primaryCode.description} /> : <span style={{ fontSize: 13, color: C.mut }}>{r.stay.finalDiagnosis || 'Not coded yet'}</span>) };
  const marks = r => (r.file.medicoLegal || (r.stay.dischargeType && r.stay.dischargeType !== 'REGULAR')) && <div style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>{r.file.medicoLegal && <Badge tone="red">Medico-legal</Badge>}{r.stay.dischargeType && r.stay.dischargeType !== 'REGULAR' && <Badge tone={dischargeType(r.stay).tone}>{dischargeType(r.stay).label}</Badge>}</div>;
  const table = { loading: list.loading, error: list.error, onRetry: list.reload, openLabel: 'Open' };
  const chosen = { MLC: r => r.file.medicoLegal, DEATH: r => r.stay.dischargeType === 'EXPIRED', OVER: r => r.file.retainUntil && r.file.retainUntil < isoDate() }[special];

  return (
    <>
      <ListHeader title="MRD" sub="The file of every discharged patient, from the ward to the archive" search={tab === 'statistics' ? '' : search} onSearch={tab === 'statistics' ? undefined : setSearch} placeholder="Search patient, file, code…" onRefresh={again} loading={list.loading} tabs={
        <Tabs value={tab} onChange={place.setTab} tabs={[
          { key: 'todo', label: 'To Do', count: open.length }, { key: 'missing', label: 'Missing Documents', count: missing.length, alert: true }, { key: 'issued', label: 'Issued', count: issued.length, alert: issued.some(r => r.overdue) },
          { key: 'archive', label: 'Archive' }, { key: 'statistics', label: 'Statistics' },
        ]}>
          {tab === 'statistics' && <DateRange from={from} to={to} onChange={(a, b) => setDates([a, b])} />}
          {tab === 'todo' && <Pick label="Stage" value={stage} onChange={setStage} all="All stages" options={STAGES.map(value => ({ value, label: STAGE[value].label }))} width={170} />}
          {tab === 'archive' && <Pick label="Kind of file" value={special} onChange={setSpecial} all="All files" options={[{ value: 'MLC', label: 'Medico-legal' }, { value: 'DEATH', label: 'Deaths' }, { value: 'OVER', label: 'Storage time is over' }]} width={170} />}
          {tab !== 'statistics' && <Pick label="Department" value={department} onChange={setDepartment} all="All departments" options={unique(rows.map(r => r.stay.department?.name))} />}
        </Tabs>
      }>
        {hasPermission('MRD_CREATE') && <Button icon={ScanSearch} busy={busy} onClick={lookForFiles} title="Opens files for patients who were discharged without one">Find missing files</Button>}
      </ListHeader>
      <div className="page-body gaps">
        {tab !== 'statistics' && (
          <StatStrip ready={!!list.data} items={[
            { label: 'Waiting for the file', value: count('AWAITED'), icon: FolderInput, onClick: () => show('AWAITED'), active: tab === 'todo' && stage === 'AWAITED' },
            { label: 'To code', value: count('RECEIVED'), icon: Tags, onClick: () => show('RECEIVED'), active: tab === 'todo' && stage === 'RECEIVED' },
            { label: 'To audit', value: count('CODED'), icon: ClipboardCheck, onClick: () => show('CODED'), active: tab === 'todo' && stage === 'CODED' },
            { label: 'To archive', value: count('AUDITED'), icon: Archive, onClick: () => show('AUDITED'), active: tab === 'todo' && stage === 'AUDITED' },
            { label: 'Missing documents', value: missing.length, icon: FileQuestion, tone: 'red', onClick: () => place.setTab('missing'), active: tab === 'missing' },
            { label: 'Issued files overdue', value: issued.filter(r => r.overdue).length, icon: FileClock, tone: 'red', onClick: () => place.setTab('issued'), active: tab === 'issued' },
          ]} />
        )}
        {tab === 'todo' && (
          <DataTable {...table} rows={list.data && open.filter(r => fits(r) && (!stage || r.file.status === stage))} onOpen={r => place.open(r.id, { AWAITED: 'receipt', RECEIVED: 'coding', CODED: r.missing.length ? 'documents' : 'audit', AUDITED: 'storage' }[r.file.status])}
            empty={open.length ? 'No file matches.' : 'All files are archived.'} columns={[
              file, ...who, left,
              { label: 'Stage', render: r => <><Badge tone={STAGE[r.file.status].tone}>{STAGE[r.file.status].label}</Badge>{marks(r)}</> },
              { label: 'Documents', render: r => (r.file.status === 'AWAITED' ? '—' : r.missing.length ? <div title={r.missing.map(m => m.document).join(', ')} style={{ minWidth: 110 }}><Badge tone="red">{r.missing.length} missing</Badge><div className="second">{r.missing[0].document}{r.missing.length > 1 ? '…' : ''}</div></div> : <Badge tone="green">Complete</Badge>) },
              code,
            ]} />
        )}
        {tab === 'missing' && (
          <DataTable {...table} rowKey={r => r.key} rows={list.data && missing.filter(r => fits(r, r.document, r.responsible))} onOpen={r => place.open(r.id, 'documents')} empty="No document is missing." columns={[
            { label: 'Missing document', minWidth: 170, render: r => <strong style={{ color: C.ink, fontWeight: 600 }}>{r.document}</strong> }, { label: 'To be completed by', render: r => r.responsible || '—' }, file, ...who, left,
          ]} />
        )}
        {tab === 'issued' && (
          <DataTable {...table} rows={list.data && issued.filter(r => fits(r, r.movement.issuedTo, r.movement.purpose))} onOpen={r => place.open(r.id, 'movement')} empty="No file is out of the archive." columns={[
            file, { label: 'Patient', render: r => <PatientCell patient={r.patient} detail={mrnOf(r.patient)} /> }, { label: 'Issued to', render: r => <Two top={r.movement.issuedTo} bottom={r.movement.department} /> }, { label: 'For', render: r => r.movement.purpose }, { label: 'Issued', nowrap: true, render: r => <Two top={fmtDate(r.movement.issuedAt)} bottom={`by ${r.movement.issuedBy}`} /> },
            { label: 'Due back', nowrap: true, render: r => <><div>{fmtDate(r.movement.dueBack)}</div>{r.overdue > 0 && <div style={{ marginTop: 3 }}><Badge tone="red">{plural(r.overdue, 'day')} overdue</Badge></div>}</> },
          ]} />
        )}
        {tab === 'archive' && (
          <DataTable {...table} rows={list.data && archived.filter(r => fits(r, placeOf(r.file)) && (!chosen || chosen(r)))} onOpen={r => place.open(r.id)} empty="No file matches." columns={[
            file, ...who, left, code, { label: 'Place', nowrap: true, render: r => <><Two top={`Rack ${r.file.rack}, shelf ${r.file.shelf}`} bottom={r.file.box && `Box ${r.file.box}`} />{r.movement && <div style={{ marginTop: 3 }}><Badge tone={r.overdue ? 'red' : 'orange'}><FolderOutput size={11} /> Issued</Badge></div>}</> },
            { label: 'Keep until', nowrap: true, render: r => <><div>{fmtDate(r.file.retainUntil)}</div>{marks(r)}</> },
          ]} />
        )}
        {tab === 'statistics' && <Statistics from={from} to={to} round={round} />}
      </div>
    </>
  );
}

// ─── Statistics ──────────────────────────────────────────────────────────────

function Statistics({ from, to, round }) {
  const { data: s, error, reload, loading } = useLoad('/mrd/statistics', { from, to }, round);
  if (error && !s) return <Problem text={error} onRetry={reload} />;
  if (!s) return <Spinner />;
  const specialties = [...s.bySpecialty].sort((a, b) => b.discharges - a.discharges || b.admissions - a.admissions || a.name.localeCompare(b.name));
  const gone = specialties.filter(x => x.discharges > 0);
  const days = v => `${v} ${v === 1 ? 'day' : 'days'}`;
  return (
    <div style={{ opacity: loading ? 0.6 : 1 }}>
      <Kpis items={[
        { label: 'Admissions', value: s.admissions }, { label: 'Discharges', value: s.discharges }, { label: 'Average stay', value: s.discharges ? days(s.averageStay) : '—' },
        { label: 'Beds occupied', value: `${s.occupancy}%`, sub: `of ${plural(s.beds, 'bed')}, average of the period` }, { label: 'Deaths', value: s.deaths, sub: s.discharges ? `${s.deathRate}% of the discharges` : undefined, tone: s.deaths ? 'red' : undefined },
      ]} />
      <Stack columns={2}>
        <ChartCard title="Discharges by department" sub="Patients who left in this period" table={{ columns: [{ label: 'Department', render: r => r.name }, { label: 'Discharges', align: 'right', render: r => r.discharges }], rows: gone }}>
          <Bars label="Discharges by department" rows={gone.map(x => ({ name: x.name, value: x.discharges, detail: `${plural(x.admissions, 'admission')} in the same time` }))} />
        </ChartCard>
        <ChartCard title="Average stay by department" sub="Of the patients who were discharged" table={{ columns: [{ label: 'Department', render: r => r.name }, { label: 'Average stay', align: 'right', render: r => days(r.averageStay) }], rows: gone }}>
          <Bars label="Average stay by department" rows={gone.map(x => ({ name: x.name, value: x.averageStay, detail: plural(x.discharges, 'discharge') }))} format={days} />
        </ChartCard>
        <ChartCard title="Most frequent diagnoses" sub="Primary diagnosis of the discharged patients" table={{ columns: [{ label: 'Code', render: r => <Num>{r.code}</Num> }, { label: 'Diagnosis', render: r => r.description }, { label: 'Patients', align: 'right', render: r => r.count }], rows: s.topDiagnoses }}>
          <Bars label="Most frequent diagnoses" nameWidth={250} rows={s.topDiagnoses.map(x => ({ name: `${x.code} ${x.description}`, value: x.count, detail: x.description }))} />
        </ChartCard>
        <ChartCard title="How patients left" sub="Of all discharges in this period" table={{ columns: [{ label: 'Type', render: r => dischargeType({ dischargeType: r.name }).label }, { label: 'Patients', align: 'right', render: r => r.count }], rows: s.byType }}>
          <Bars label="How patients left" nameWidth={170} rows={[...s.byType].sort((a, b) => b.count - a.count).map(x => ({ name: dischargeType({ dischargeType: x.name }).label, value: x.count, detail: `${Math.round((x.count / s.discharges) * 100)}% of the discharges` }))} />
        </ChartCard>
      </Stack>
      <div style={{ height: 14 }} />
      <Card title="All departments" style={{ marginBottom: 0 }}>
        <MiniTable rows={specialties} rowKey={r => r.name} empty="Nothing in this period." columns={[{ label: 'Department', render: r => r.name }, { label: 'Admissions', align: 'right', render: r => r.admissions }, { label: 'Discharges', align: 'right', render: r => r.discharges }, { label: 'Average stay', align: 'right', render: r => (r.discharges ? days(r.averageStay) : '—') }, { label: 'Deaths', align: 'right', render: r => r.deaths }]} />
      </Card>
    </div>
  );
}
