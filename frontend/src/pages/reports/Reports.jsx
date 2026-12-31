import { useState } from 'react';
import { ArrowDown, ArrowUp, Download, Printer } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button, Card, DateRange, Empty, ListHeader, MiniTable, ModulePage, Pick, Problem, Spinner, Tabs } from '../../components/module/ui';
import { Bars, ChartCard, DayColumns, DayLines, Legend } from '../../components/module/charts';
import { SERIES } from '../../components/module/scale';
import { useLoad, usePlace, useRound } from '../../components/module/hooks';
import { isoDate, plural } from '../../components/module/format';
import { saveTable } from '../../components/module/csv';
import { PERIODS, REPORTS, arranged, beforeText, change, fileHeads, fileName, fileRows, isDate, isTime, periodText, scaleText, timeNames, written } from './reportData';
import { printReport } from './reportPaper';

export default function Reports() {
  return <ModulePage><ReportsPage /></ModulePage>;
}

/** Which report, which period and which department stand in the address, so a link shows the same figures again. */
function ReportsPage() {
  const { hasPermission } = useAuth();
  const [round, again] = useRound();
  const place = usePlace('overview');
  const tabs = REPORTS.map(r => ({ ...r, hidden: r.needs && !hasPermission(r.needs) })), tab = tabs.find(t => t.key === place.tab && !t.hidden) ?? tabs[0];
  const chosen = PERIODS.find(p => p.value === place.param('period')) ?? PERIODS.find(p => p.value === '30');
  const own = chosen.value === 'own', today = isoDate();
  const date = name => (isDate(place.param(name)) ? place.param(name) : today), [from, to] = own ? [date('from'), date('to')].sort() : chosen.dates();
  const departments = useLoad('/departments/active').data ?? [], department = tab.department ? departments.find(d => String(d.id) === place.param('department')) : undefined;
  const { data, loading, error, reload } = useLoad(`/reports/${tab.key}`, { from, to, ...(department && { departmentId: department.id }) }, round);
  // While another report loads, the figures of the one before must not stand under its name
  const [shown, setShown] = useState({ data: null, key: null });
  if (data && !loading && shown.data !== data) setShown({ data, key: tab.key });
  const report = shown.key === tab.key ? shown.data : null, before = beforeText(from, to), period = periodText(from, to);

  const setPeriod = value => place.go(value === 'own' ? { period: value, from, to } : { period: value, from: null, to: null }, true);
  const setDates = (a, b) => place.go({ period: 'own', from: a, to: b }, true);
  const print = () => printReport({ title: `Report: ${tab.label}`, period, before, to, report, facts: [['Department', tab.department ? department?.name ?? 'All departments' : null], ['Compared with', before]] });

  return (
    <>
      <ListHeader title="Reports" sub={`${period}, compared with ${before}`} onRefresh={again} loading={loading}
        tabs={<Tabs tabs={tabs} value={tab.key} onChange={place.setTab} />}>
        {tab.department && departments.length > 0 && <Pick label="Department" value={department ? String(department.id) : ''} onChange={id => place.go({ department: id }, true)} all="All departments" options={departments.map(d => ({ value: String(d.id), label: d.name }))} width={190} />}
        <Pick label="Period" value={chosen.value} onChange={setPeriod} all={null} options={PERIODS} width={158} />
        {own && <DateRange from={from} to={to} onChange={setDates} />}
        <Button icon={Printer} disabled={!report} onClick={print}>Print</Button>
      </ListHeader>
      <div className="page-body gaps">
        {error && <Problem text={error} onRetry={reload} />}
        {!report && loading && <Spinner />}
        {report && (
          <div className="gaps" style={{ opacity: loading ? 0.6 : 1 }}>
            <Figures list={report.figures} before={before} />
            <div className="two even">{arranged(report.blocks).map(b => <Block key={`${tab.key}-${b.title}`} b={b} to={to} name={fileName(tab.key, b.title, from, to)} />)}</div>
          </div>
        )}
      </div>
    </>
  );
}

function Figures({ list, before }) {
  return (
    <section className="card cells" style={{ '--n': list.length === 8 ? 4 : 3 }} aria-label="Key figures">
      {list.map(f => {
        const c = change(f), Arrow = c?.up ? ArrowUp : ArrowDown;
        return (
          <div key={f.label} className="cell figure">
            <div className="cell-name">{f.label}</div>
            <div className="figure-value">
              <strong>{written(f.value, f.type)}</strong>
              {c && <span className={`chip ${c.good === undefined ? '' : c.good ? 'grn' : 'amb'}`} title={`${c.up ? 'More' : 'Less'} than in ${before}${c.good === undefined ? '' : c.good ? ': better' : ': worse'}`}><Arrow size={14} aria-hidden="true" />{c.text}<span className="unseen">{c.up ? ' more' : ' less'}{c.good === undefined ? '' : c.good ? ', better' : ', worse'}</span></span>}
            </div>
            {f.before !== null && <div className="cell-name">Before: {written(f.before, f.type)}</div>}
            {f.hint && <div className="cell-name">{f.hint}</div>}
          </div>
        );
      })}
    </section>
  );
}

const MOST = 10;

/** One chart or table, with the same numbers as a table and as a file. */
function Block({ b, to, name }) {
  const [all, setAll] = useState(false);
  const [head, ...rest] = b.columns, time = isTime(head.type), names = time ? timeNames(b.rows, head.type, to) : [];
  const save = b.rows.length > 0 && <Button small square icon={Download} aria-label={`Save “${b.title}” as a file`} title="Save as a file for a spreadsheet" onClick={() => saveTable(name, fileHeads(b.columns), fileRows(b.rows))} />;
  const columns = [
    { label: time ? { DAY: 'Date', WEEK: 'Week', MONTH: 'Month' }[head.type] : head.title, render: r => (time ? names[b.rows.indexOf(r)].title : written(r[0], head.type)) },
    ...rest.map((c, i) => ({ label: c.title, align: c.type === 'TEXT' ? undefined : 'right', nowrap: c.type !== 'TEXT', render: r => written(r[i + 1], c.type) })),
  ];
  const card = { title: b.title, sub: b.note ?? (b.level ? <>&nbsp;</> : undefined), className: b.full ? 'full' : '' };
  const shown = all ? b.rows : b.rows.slice(0, MOST), more = b.rows.length > MOST && <button type="button" className="link" style={{ marginTop: 10 }} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${b.rows.length}`}</button>;

  if (b.form === 'TABLE') return <Card {...card} action={save}><MiniTable columns={columns} rows={shown} rowKey={(r, i) => i} empty="Nothing in this period." />{more}</Card>;
  const chart = { ...card, action: save, table: { columns, rows: b.rows } }, type = rest[0].type;
  if (b.form === 'LINES') {
    const some = b.rows.some(r => r.slice(1).some(v => v > 0));
    return (
      <ChartCard {...chart}>
        {some ? <><Legend items={rest.map((c, i) => ({ name: c.title, color: SERIES[i] }))} /><DayLines label={b.title} names={rest.map(c => c.title)} running={to >= isoDate() && b.rows.length > 1} days={b.rows.map((r, i) => ({ ...names[i], values: r.slice(1).map(Number) }))} /></>
          : <Empty>Nothing in this period.</Empty>}
      </ChartCard>
    );
  }
  if (b.form === 'COLUMNS') return <ChartCard {...chart}><DayColumns label={b.title} data={b.rows.map((r, i) => ({ ...(time ? names[i] : { key: r[0], label: r[0], title: r[0] }), value: Number(r[1]), detail: rest[0].title.toLowerCase() }))} format={v => written(v, type)} axis={scaleText(type)} whole={type !== 'MONEY'} height={230} /></ChartCard>;
  const long = Math.max(...b.rows.map(r => String(r[0]).length), 0);
  return (
    <ChartCard {...chart}>
      <Bars label={b.title} least={type === 'NUMBER' ? 4 : 0} nameWidth={Math.min(b.full ? 420 : 250, Math.max(110, long * 7.8))} format={v => written(v, type)}
        rows={shown.map(r => ({ name: r[0], value: Number(r[1]), detail: rest.length > 1 ? rest.slice(1).map((c, i) => (c.type === 'NUMBER' && c.title === 'Payments' ? plural(r[i + 2], 'payment') : `${c.title}: ${written(r[i + 2], c.type)}`)).join(', ') : undefined }))} />
      {b.rows.length > 0 && more}
    </ChartCard>
  );
}
