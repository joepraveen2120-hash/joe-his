import { useState } from 'react';
import { Eye, Printer } from 'lucide-react';
import { Button, Card, MiniTable, Modal, Paper, Two } from './ui';
import { printDocument } from './print';

/** What can be printed of a record: look at it first, or print it at once. list: { key, name, about, doc() }, written from the record at this moment. */
export default function PaperList({ title = 'Papers', sub, list, empty = 'Nothing to print yet.' }) {
  const [open, setOpen] = useState(null), rows = list.filter(Boolean), doc = open?.doc();
  return (
    <Card title={title} sub={sub}>
      <MiniTable rows={rows} rowKey={r => r.key} empty={empty} columns={[
        { label: 'Paper', render: r => <Two top={<strong>{r.name}</strong>} bottom={r.about} /> },
        { label: '', align: 'right', render: r => <span className="row-acts"><Button small icon={Eye} onClick={() => setOpen(r)} aria-label={`Show ${r.name}`}>Show</Button><Button small icon={Printer} onClick={() => printDocument(r.doc())} aria-label={`Print ${r.name}`}>Print</Button></span> },
      ]} />
      {open && (
        <Modal title={open.name} sub={open.about} width={doc.wide ? 1120 : 860} onClose={() => setOpen(null)} footer={<><Button onClick={() => setOpen(null)}>Close</Button><Button tone="primary" icon={Printer} onClick={() => printDocument(doc)}>Print</Button></>}>
          <Paper doc={doc} />
        </Modal>
      )}
    </Card>
  );
}
