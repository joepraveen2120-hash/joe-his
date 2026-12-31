// Images that a scanner sent and that the server could not give to one order: somebody chooses the order, or puts them away.
import { useState } from 'react';
import { Link2, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Badge, Button, DataTable, Empty, Facts, MiniTable, Modal, Note, Two } from '../../components/module/ui';
import { errorText, useNotify, useSave } from '../../components/module/hooks';
import api from '../../utils/api';
import { fmtWhen, matches, personName, plural } from '../../components/module/format';
import { stateOf } from './scanData';

const WHY = { NO_MATCH: ['No order waits for them', 'gray'], PATIENT_MISMATCH: ['Another patient', 'orange'], SEVERAL_ORDERS: ['Several orders fit', 'blue'] };
/** A scanner writes a name as RAO^LAKSHMI */
const nameOf = c => c.dicomPatientName?.replace(/\^+/g, ' ').trim() || 'No name';

export default function Unmatched({ lost, orders, search, again }) {
  const mayEdit = useAuth().hasPermission('RADIOLOGY_EDIT');
  const { busy, save } = useSave();
  const [open, setOpen] = useState(null);  // { what: 'link' | 'away', c }
  const rows = lost.data?.filter(c => matches(search, nameOf(c), c.dicomPatientId, c.modality, c.studyInstanceUid, c.accessionNumber));
  const close = () => setOpen(null), done = () => { close(); again(); };

  return (
    <>
      <DataTable rows={rows} loading={lost.loading} error={lost.error} onRetry={lost.reload} empty={lost.data?.length ? 'No images match.' : 'All images from the scanners belong to an order.'}
        acts={mayEdit && (c => <><Button small icon={Link2} onClick={() => setOpen({ what: 'link', c })}>Choose the order</Button><Button small tone="danger" onClick={() => setOpen({ what: 'away', c })}>Put away</Button></>)}
        columns={[
          { label: 'Name on the images', minWidth: 170, render: c => <Two top={<strong style={{ fontWeight: 500 }}>{nameOf(c)}</strong>} bottom={c.dicomPatientId || 'No number'} /> },
          { label: 'Images', nowrap: true, render: c => <Two top={c.modality} bottom={c.imageCount && plural(c.imageCount, 'image')} /> },
          { label: 'Arrived', nowrap: true, render: c => fmtWhen(c.arrivedAt) },
          { label: 'Why', minWidth: 240, render: c => { const [text, tone] = WHY[c.conflictReason] ?? WHY.NO_MATCH; return <><Badge tone={tone}>{text}</Badge>{c.conflictDetail && <span className="second" style={{ marginTop: 4 }}>{c.conflictDetail}</span>}</>; } },
          { label: 'Study number', nowrap: true, render: c => <span title={c.studyInstanceUid} className="second">{c.studyInstanceUid ? `…${c.studyInstanceUid.slice(-12)}` : '—'}</span> },
        ]} />
      {open?.what === 'link' && <Choose c={open.c} orders={orders.data || []} onClose={close} onDone={done} />}
      {open?.what === 'away' && (
        <Modal title="Put these images away?" sub={`${nameOf(open.c)}, ${open.c.modality ?? 'images'}`} width={480} onClose={close}
          footer={<><Button onClick={close}>Keep them here</Button><Button tone="danger" busy={busy} onClick={async () => { if (await save('delete', `/radiology/conflicts/${open.c.id}`, null, 'The images are put away')) done(); }}>Put away</Button></>}>
          <p style={{ margin: 0 }}>They disappear from this list and belong to no patient. The files stay on the server.</p>
        </Modal>
      )}
    </>
  );
}

/** The orders that may belong to the images: the one the scanner named first, then those of the same patient number, then all without images. */
function Choose({ c, orders, onClose, onDone }) {
  const notify = useNotify();
  const [search, setSearch] = useState(''), [chosen, setChosen] = useState(null), [doubt, setDoubt] = useState(null), [busy, setBusy] = useState(false);
  const number = (c.dicomPatientId || '').trim().toLowerCase();
  const fit = o => (c.accessionNumber && o.orderNumber === c.accessionNumber ? 2 : number && o.patient?.mrn?.toLowerCase() === number ? 1 : 0);
  const found = orders.filter(o => (search.trim() ? matches(search, personName(o.patient), o.patient?.mrn, o.orderNumber, o.modality, o.procedure) : !o.studyInstanceUid || fit(o) > 0)).sort((a, b) => fit(b) - fit(a)).slice(0, 20);

  // 409 is no failure: the server names what does not fit and waits for a second yes
  const link = async force => {
    setBusy(true);
    try {
      await api.put(`/radiology/conflicts/${c.id}/link`, null, { params: { orderId: chosen.id, force } });
      notify('The images belong to the order now');
      onDone();
    } catch (error) {
      if (error.response?.status === 409 && error.response.data?.mismatch) setDoubt(error.response.data); else notify(errorText(error), 'error');
    } finally { setBusy(false); }
  };

  if (doubt) return (
    <Modal title="Do these belong together?" width={600} onClose={onClose} footer={<><Button onClick={() => setDoubt(null)}>Choose another order</Button><Button tone="danger" busy={busy} onClick={() => link(true)}>Yes, link them anyway</Button></>}>
      <Note tone="orange">{doubt.message}</Note>
      <div style={{ marginTop: 16 }}>
        <MiniTable rows={[['Name', doubt.dicomName?.replace(/\^+/g, ' ').trim(), doubt.orderPatient], ['Number', doubt.dicomPatientId, doubt.orderMrn]]} rowKey={r => r[0]} columns={[{ label: '', render: r => <span className="second">{r[0]}</span> }, { label: 'On the images', render: r => <strong>{r[1] || '—'}</strong> }, { label: 'On the order', render: r => <strong>{r[2] || '—'}</strong> }]} />
      </div>
      <p style={{ margin: '14px 0 0', color: C.mut }}>Go on only if you know that this is the same person. Your name is kept with it.</p>
    </Modal>
  );
  return (
    <Modal title="Which order do the images belong to?" width={680} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button tone="primary" busy={busy} disabled={!chosen} onClick={() => link(false)}>Link the images</Button></>}>
      <Facts columns={3} items={[['Name on the images', nameOf(c)], ['Number', c.dicomPatientId], ['Images', [c.modality, c.imageCount && plural(c.imageCount, 'image')].filter(Boolean).join(', ')], ['What is unclear', c.conflictDetail, true]]} />
      <div className="find" style={{ margin: '18px 0 10px' }}>
        <Search size={17} /><input type="search" className="field" value={search} onChange={e => { setSearch(e.target.value); setChosen(null); }} placeholder="Search patient, MRN, order…" aria-label="Search patient, MRN, order…" />
      </div>
      {found.length === 0 && <Empty>{search ? 'No order matches.' : 'No order waits for images. Search for one.'}</Empty>}
      <div role="group" aria-label="Orders" className="choose">
        {found.map(o => (
          <button key={o.id} type="button" aria-pressed={chosen?.id === o.id} onClick={() => setChosen(o)}>
            <span><strong>{personName(o.patient)}</strong><span className="second">{[o.patient?.mrn, o.procedure, o.orderNumber].filter(Boolean).join(' · ')}</span></span>
            {fit(o) > 0 && <Badge tone="green">{fit(o) === 2 ? 'Named by the scanner' : 'Same number'}</Badge>}{o.studyInstanceUid && <Badge tone="orange">Has images already</Badge>}<Badge tone={stateOf(o.status).tone}>{stateOf(o.status).state}</Badge>
          </button>
        ))}
      </div>
    </Modal>
  );
}
