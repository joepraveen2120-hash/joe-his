// The hospital that was filled with invented patients gets them for a new module too, but only when somebody wants it.
import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button, Modal } from './ui';
import { useLoad, useSave } from './hooks';

/** A button for the administrator while the emergency and the blood bank are empty; nothing for everybody else, or in a hospital with real patients. */
export function SampleData({ onDone }) {
  const { user } = useAuth(), more = useLoad(user?.role === 'ADMIN' ? '/demo-data/more' : null), { busy, save } = useSave(), [asking, setAsking] = useState(false);
  if (!more.data?.possible) return null;
  const add = async () => { if (await save('post', '/demo-data/more', {}, 'The sample data is there')) { setAsking(false); more.reload(); onDone(); } };
  return (
    <>
      <Button icon={Sparkles} onClick={() => setAsking(true)}>Add sample data</Button>
      {asking && (
        <Modal title="Add sample data?" width={500} onClose={() => setAsking(false)} footer={<><Button onClick={() => setAsking(false)}>Cancel</Button><Button tone="primary" busy={busy} onClick={add}>Add sample data</Button></>}>
          <p style={{ margin: 0 }}>This fills the emergency department and the blood bank with six weeks of invented visits, donors and blood units. Invented patients are registered for it, and the tests, scans and bills of these visits are added too. It takes a few seconds and cannot be undone.</p>
        </Modal>
      )}
    </>
  );
}
