import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../utils/api';
import Can from '../../components/common/Can';
import { STOCK_CREATE, STOCK_EDIT } from '../../utils/permissions';
import { Package, CalendarClock, RefreshCw, PackageCheck, PackageOpen, BarChart2, Undo2, ClipboardCheck } from 'lucide-react';

const TABS = [
  { key: 'items',       label: 'Item Master' },
  { key: 'categories',  label: 'Categories' },
  { key: 'vendors',     label: 'Vendors' },
  { key: 'pr',          label: 'Purchase Requisition' },
  { key: 'po',          label: 'Purchase Orders' },
  { key: 'grn',         label: 'GRN' },
  { key: 'batches',     label: 'Batch / Stock' },
  { key: 'issues',      label: 'Stock Issue' },
  { key: 'transfers',   label: 'Stock Transfer' },
  { key: 'returns',     label: 'Stock Return' },
  { key: 'consumption', label: 'Consumption' },
  { key: 'expiry',      label: 'Expiry Alerts' },
  { key: 'audit',       label: 'Stock Audit' },
  { key: 'reorder',     label: 'Reorder' },
  { key: 'reports',     label: 'Reports' },
];

const ITEM_CATEGORIES = ['Medicine','Consumables','Laboratory Reagents','Radiology Supplies',
  'Surgical Items','Equipment','Stationery','Housekeeping'];
const UOM_OPTIONS = ['Tablet','Capsule','Syrup','Injection','Vial','Ampoule','Bottle','Strip','Box','Bag','Roll','Pair','Unit','ml','Litre','Kg','Gram','Each','Cream','Ointment','Gel','Drops','Inhaler','Patch','Powder','Suspension','Solution','Lotion','Spray','Suppository'];
const DEPARTMENTS = ['Pharmacy','Laboratory','Radiology','OT','ICU','IPD','OPD','Nursing','Emergency','Administration'];
const PRIORITY_OPTIONS = ['LOW','NORMAL','HIGH','URGENT'];

export default function Inventory() {
  const [searchParams] = useSearchParams();
  const tab = searchParams.get('tab') || 'items';
  const [items, setItems]           = useState([]);
  const [categories, setCategories] = useState([]);
  const [vendors, setVendors]       = useState([]);
  const [prs, setPrs]               = useState([]);
  const [pos, setPos]               = useState([]);
  const [grns, setGrns]             = useState([]);
  const [batches, setBatches]       = useState([]);
  const [issues, setIssues]         = useState([]);
  const [transfers, setTransfers]   = useState([]);
  const [returns, setReturns]       = useState([]);
  const [consumption, setConsumption] = useState([]);
  const [audits, setAudits]         = useState([]);
  const [expiryItems, setExpiryItems] = useState([]);
  const [reorderItems, setReorderItems] = useState([]);

  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({});
  const [editId, setEditId]     = useState(null);
  const [saving, setSaving]     = useState(false);
  const [question, setQuestion] = useState('');   // the server needs an answer before it can save the form
  const [search, setSearch]     = useState('');
  const [msg, setMsg]           = useState('');
  const [syncing, setSyncing]   = useState(false);

  const flash = (m) => { setMsg(m); setTimeout(() => setMsg(''), 3000); };

  const syncFromPharmacy = async () => {
    setSyncing(true);
    try {
      const res = await api.post('/medicines/sync-to-inventory');
      const { created, updated, total } = res.data;
      flash(`Sync complete: ${created} created, ${updated} updated (${total} medicines total)`);
      load();
    } catch {
      flash('Sync failed — check backend');
    } finally {
      setSyncing(false);
    }
  };

  const load = useCallback(async () => {
    try {
      const [iRes, cRes, vRes, prRes, poRes, gRes, bRes, isRes, trRes, retRes, conRes, audRes, expRes, reordRes] =
        await Promise.allSettled([
          api.get('/inventory/items'),
          api.get('/inventory/categories'),
          api.get('/inventory/vendors'),
          api.get('/inventory/purchase-requisitions'),
          api.get('/inventory/purchase-orders'),
          api.get('/inventory/grn'),
          api.get('/inventory/batches'),
          api.get('/inventory/issues'),
          api.get('/inventory/transfers'),
          api.get('/inventory/returns'),
          api.get('/inventory/consumption'),
          api.get('/inventory/audits'),
          api.get('/inventory/batches/expiring?days=90'),
          api.get('/inventory/items/reorder'),
        ]);
      if (iRes.status === 'fulfilled')   setItems(iRes.value.data || []);
      if (cRes.status === 'fulfilled')   setCategories(cRes.value.data || []);
      if (vRes.status === 'fulfilled')   setVendors(vRes.value.data || []);
      if (prRes.status === 'fulfilled')  setPrs(prRes.value.data || []);
      if (poRes.status === 'fulfilled')  setPos(poRes.value.data || []);
      if (gRes.status === 'fulfilled')   setGrns(gRes.value.data || []);
      if (bRes.status === 'fulfilled')   setBatches(bRes.value.data || []);
      if (isRes.status === 'fulfilled')  setIssues(isRes.value.data || []);
      if (trRes.status === 'fulfilled')  setTransfers(trRes.value.data || []);
      if (retRes.status === 'fulfilled') setReturns(retRes.value.data || []);
      if (conRes.status === 'fulfilled') setConsumption(conRes.value.data || []);
      if (audRes.status === 'fulfilled') setAudits(audRes.value.data || []);
      if (expRes.status === 'fulfilled') setExpiryItems(expRes.value.data || []);
      if (reordRes.status === 'fulfilled') setReorderItems(reordRes.value.data || []);
    } catch {}
  }, []);

  useEffect(() => { load(); }, [load]);

  const openForm = (data = {}, id = null) => { setFormData(data); setEditId(id); setQuestion(''); setShowForm(true); };
  const closeForm = () => { setShowForm(false); setFormData({}); setEditId(null); setQuestion(''); };
  const setF = (k, v) => { setFormData(f => ({ ...f, [k]: v })); setQuestion(''); };

  const save = async (endpoint, buildBody, putEndpoint) => {
    setSaving(true);
    try {
      if (editId) await api.put(`${putEndpoint || endpoint}/${editId}`, buildBody());
      else        await api.post(endpoint, buildBody());
      flash(editId ? 'Updated successfully' : 'Created successfully');
      closeForm();
      load();
    } catch (e) {
      if (e.response?.data?.question) setQuestion(e.response.data.message);
      else flash('Error: ' + (e.response?.data?.message || e.message));
    } finally { setSaving(false); }
  };

  // sameGoods answers the question whether the goods are already in the stock, because their batch was entered before
  const saveGrn = (sameGoods) => save('/inventory/grn', () => ({
    vendorId: formData.vendorId, poId: formData.poId || null, itemId: formData.itemId,
    batchNumber: formData.batchNumber, manufacturingDate: formData.manufacturingDate,
    expiryDate: formData.expiryDate, receivedQuantity: formData.receivedQuantity,
    acceptedQuantity: formData.acceptedQuantity, rejectedQuantity: formData.rejectedQuantity || 0,
    remarks: formData.remarks, sameGoods,
  }));

  const patchStatus = async (endpoint, id, status) => {
    try { await api.patch(`${endpoint}/${id}/status?status=${status}`); load(); }
    catch {}
  };

  const stockColor = (item) => {
    if (!item.currentStock || item.currentStock === 0) return '#ef4444';
    if (item.reorderLevel && item.currentStock <= item.reorderLevel) return '#f59e0b';
    return '#0891b2';
  };

  const expiryColor = (dateStr) => {
    if (!dateStr) return '#6b7280';
    const days = Math.ceil((new Date(dateStr) - new Date()) / 86400000);
    if (days < 0) return '#ef4444';
    if (days <= 30) return '#ef4444';
    if (days <= 60) return '#f97316';
    if (days <= 90) return '#f59e0b';
    return '#0891b2';
  };

  const fmt = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' }) : '—';

  // ── Dashboard stats ──────────────────────────────────────────────────────
  const stats = [
    { label:'Total Items', value: items.length, color:'#3b82f6' },
    { label:'Active Items', value: items.filter(i => i.status === 'ACTIVE').length, color:'#0891b2' },
    { label:'Low / No Stock', value: items.filter(i => !i.currentStock || i.currentStock === 0 || (i.reorderLevel && i.currentStock <= i.reorderLevel)).length, color:'#f59e0b' },
    { label:'Expiring ≤90d', value: expiryItems.length, color:'#f97316' },
    { label:'Reorder Needed', value: reorderItems.length, color:'#ef4444' },
    { label:'Vendors', value: vendors.length, color:'#a78bfa' },
    { label:'Pending PRs', value: prs.filter(p => p.status === 'PENDING').length, color:'#60a5fa' },
    { label:'Open POs', value: pos.filter(p => p.status === 'PENDING' || p.status === 'SENT').length, color:'#34d399' },
  ];

  return (
    <div style={s.page}>
      {/* Header */}
      <div style={s.header}>
        <div style={{ flexShrink: 0 }}>
          <h2 style={s.title}>Inventory Management</h2>
          <p style={s.sub}>Item Master · Vendors · Procurement · Stock · Audits</p>
        </div>
        <div style={{ position:'relative', flex:'1 1 0', maxWidth:340, minWidth:180 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round"
            style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', pointerEvents:'none' }}>
            <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
          </svg>
          <input
            placeholder="Search items, categories…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0',
                     borderRadius:8, padding:'8px 12px 8px 32px',
                     color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' }}
          />
        </div>
        <button onClick={load} style={s.btnRefresh}>↻ Refresh</button>
      </div>

      {/* Flash message */}
      {msg && <div style={{ background: msg.startsWith('Error') ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)',
        border:`1px solid ${msg.startsWith('Error') ? '#fca5a5' : '#6ee7b7'}`,
        color: msg.startsWith('Error') ? '#dc2626' : '#059669',
        padding:'8px 20px', fontSize:13, flexShrink:0 }}>{msg}</div>}

      {/* Stats strip */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(8,1fr)', gap:8, padding:'10px 20px', background:'#f1f5f9', flexShrink:0 }}>
        {stats.map(st => (
          <div key={st.label} style={{ background:'#fff', borderRadius:8, padding:'10px 12px',
            border:`1px solid #e2e8f0`, borderLeft:`3px solid ${st.color}` }}>
            <div style={{ color: st.color, fontSize:20, fontWeight:800 }}>{st.value}</div>
            <div style={{ color:'#64748b', fontSize:10, marginTop:2 }}>{st.label}</div>
          </div>
        ))}
      </div>

      {/* Scrollable content */}
      <div style={{ flex:1, overflowY:'auto', padding:'16px 20px' }}>

      {/* ── ITEM MASTER ─────────────────────────────────────────────────────── */}
      {tab === 'items' && (
        <Section title="Item Master" onAdd={() => openForm({ status:'ACTIVE' })}
          extra={
            <Can any={STOCK_EDIT}><button onClick={syncFromPharmacy} disabled={syncing}
              style={{ padding:'6px 14px', borderRadius:8, border:'1px solid #1e3a5f',
                background: syncing ? '#eff6ff' : '#fff', color:'#1e3a5f',
                fontWeight:600, fontSize:13, cursor: syncing ? 'default' : 'pointer' }}>
              {syncing ? 'Syncing…' : '⟳ Sync from Pharmacy'}
            </button></Can>
          }>
          <SearchBar value={search} onChange={setSearch} placeholder="Search items..." />
          <Table cols={['Code','Name','Category','Sub-Cat','UOM','Stock','Reorder','Location','Status','']}>
            {items.filter(i => !search || i.itemName?.toLowerCase().includes(search.toLowerCase()) ||
              i.itemCode?.toLowerCase().includes(search.toLowerCase()) ||
              i.genericName?.toLowerCase().includes(search.toLowerCase())).map(item => (
              <tr key={item.id} style={s.tr}>
                <td style={{ ...s.td, fontFamily:'monospace', color:'#d97706' }}>{item.itemCode}</td>
                <td style={s.td}>
                  <div style={{ fontWeight:600, color:'#0f172a' }}>{item.itemName}</div>
                  {item.genericName && <div style={{ color:'#64748b', fontSize:11 }}>{item.genericName}</div>}
                  {item.brand && <div style={{ color:'#94a3b8', fontSize:10 }}>{item.manufacturer} · {item.brand}</div>}
                </td>
                <td style={s.td}>{item.category || '—'}</td>
                <td style={s.td}>{item.subCategory || '—'}</td>
                <td style={s.td}>{item.unitOfMeasure || '—'}</td>
                <td style={s.td}>
                  <span style={{ background: stockColor(item) + '20', color: stockColor(item),
                    padding:'2px 8px', borderRadius:12, fontWeight:700, fontSize:12 }}>
                    {item.currentStock ?? 0}
                  </span>
                </td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{item.reorderLevel ?? '—'}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{item.storageLocation || '—'}</td>
                <td style={s.td}><StatusBadge status={item.status} /></td>
                <td style={s.td}>
                  <Can any={STOCK_EDIT}><button style={s.btnEdit} onClick={() => openForm(item, item.id)}>Edit</button></Can>
                </td>
              </tr>
            ))}
          </Table>
          {showForm && (
            <Modal title={editId ? 'Edit Item' : 'Add Item'} onClose={closeForm}>
              <Grid3>
                <LabelInput label="Item Code" value={formData.itemCode || ''} onChange={v => setF('itemCode', v.toUpperCase())} required disabled={!!editId} />
                <LabelInput label="Item Name" value={formData.itemName || ''} onChange={v => setF('itemName', v)} required />
                <LabelInput label="Generic Name" value={formData.genericName || ''} onChange={v => setF('genericName', v)} />
              </Grid3>
              <Grid3>
                <LabelSelect label="Category" value={formData.category || ''} onChange={v => setF('category', v)} options={ITEM_CATEGORIES} />
                <LabelInput label="Sub Category" value={formData.subCategory || ''} onChange={v => setF('subCategory', v)} />
                <div>
                  <label style={s.label}>Unit of Measure</label>
                  <input list="uom-list" value={formData.unitOfMeasure || ''} onChange={e => setF('unitOfMeasure', e.target.value)} style={s.input} placeholder="e.g. Tablet, Syrup…" />
                  <datalist id="uom-list">{UOM_OPTIONS.map(o => <option key={o} value={o} />)}</datalist>
                </div>
              </Grid3>
              <Grid3>
                <LabelInput label="Manufacturer" value={formData.manufacturer || ''} onChange={v => setF('manufacturer', v)} />
                <LabelInput label="Brand" value={formData.brand || ''} onChange={v => setF('brand', v)} />
                <LabelInput label="HSN Code" value={formData.hsnCode || ''} onChange={v => setF('hsnCode', v)} />
              </Grid3>
              <Grid3>
                <LabelInput label="GST %" type="number" value={formData.gstPercentage || ''} onChange={v => setF('gstPercentage', v)} />
                <LabelInput label="Min Stock" type="number" value={formData.minimumStock || ''} onChange={v => setF('minimumStock', v)} />
                <LabelInput label="Max Stock" type="number" value={formData.maximumStock || ''} onChange={v => setF('maximumStock', v)} />
              </Grid3>
              <Grid3>
                <LabelInput label="Reorder Level" type="number" value={formData.reorderLevel || ''} onChange={v => setF('reorderLevel', v)} />
                <LabelInput label="Storage Location" value={formData.storageLocation || ''} onChange={v => setF('storageLocation', v)} />
                <LabelSelect label="Status" value={formData.status || 'ACTIVE'} onChange={v => setF('status', v)} options={['ACTIVE','INACTIVE','DISCONTINUED']} />
              </Grid3>
              {question && <div role="alert" style={s.question}>{question}</div>}
              <ModalActions saving={saving} onCancel={closeForm}
                onSave={() => save('/inventory/items', () => ({
                  itemCode: formData.itemCode, itemName: formData.itemName,
                  genericName: formData.genericName, category: formData.category,
                  subCategory: formData.subCategory, unitOfMeasure: formData.unitOfMeasure,
                  manufacturer: formData.manufacturer, brand: formData.brand,
                  hsnCode: formData.hsnCode, gstPercentage: formData.gstPercentage,
                  minimumStock: formData.minimumStock, maximumStock: formData.maximumStock,
                  reorderLevel: formData.reorderLevel, storageLocation: formData.storageLocation,
                  status: formData.status || 'ACTIVE',
                }))} />
            </Modal>
          )}
        </Section>
      )}

      {/* ── CATEGORIES ───────────────────────────────────────────────────────── */}
      {tab === 'categories' && (
        <Section title="Category Master" onAdd={() => openForm({ status:'ACTIVE' })}>
          <Table cols={['Code','Name','Description','Status','']}>
            {categories.map(c => (
              <tr key={c.id} style={s.tr}>
                <td style={{ ...s.td, fontFamily:'monospace', color:'#d97706' }}>{c.categoryCode}</td>
                <td style={{ ...s.td, fontWeight:600, color:'#0f172a' }}>{c.categoryName}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{c.description || '—'}</td>
                <td style={s.td}><StatusBadge status={c.status} /></td>
                <td style={s.td}><Can any={STOCK_EDIT}><button style={s.btnEdit} onClick={() => openForm(c, c.id)}>Edit</button></Can></td>
              </tr>
            ))}
          </Table>
          {showForm && (
            <Modal title={editId ? 'Edit Category' : 'Add Category'} onClose={closeForm}>
              <Grid3>
                <LabelInput label="Category Code" value={formData.categoryCode || ''} onChange={v => setF('categoryCode', v)} required disabled={!!editId} />
                <LabelInput label="Category Name" value={formData.categoryName || ''} onChange={v => setF('categoryName', v)} required />
                <LabelSelect label="Status" value={formData.status || 'ACTIVE'} onChange={v => setF('status', v)} options={['ACTIVE','INACTIVE']} />
              </Grid3>
              <LabelInput label="Description" value={formData.description || ''} onChange={v => setF('description', v)} />
              <ModalActions saving={saving} onCancel={closeForm}
                onSave={() => save('/inventory/categories', () => ({
                  categoryCode: formData.categoryCode, categoryName: formData.categoryName,
                  description: formData.description, status: formData.status || 'ACTIVE',
                }))} />
            </Modal>
          )}
        </Section>
      )}

      {/* ── VENDORS ──────────────────────────────────────────────────────────── */}
      {tab === 'vendors' && (
        <Section title="Vendor Management" onAdd={() => openForm({ status:'ACTIVE' })}>
          <Table cols={['Code','Vendor Name','Contact','Phone','Email','GST','Payment Terms','Status','']}>
            {vendors.map(v => (
              <tr key={v.id} style={s.tr}>
                <td style={{ ...s.td, fontFamily:'monospace', color:'#d97706' }}>{v.vendorCode}</td>
                <td style={{ ...s.td, fontWeight:600, color:'#0f172a' }}>{v.vendorName}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{v.contactPerson || '—'}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{v.phoneNumber || '—'}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{v.email || '—'}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{v.gstNumber || '—'}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{v.paymentTerms || '—'}</td>
                <td style={s.td}><StatusBadge status={v.status} /></td>
                <td style={s.td}><Can any={STOCK_EDIT}><button style={s.btnEdit} onClick={() => openForm(v, v.id)}>Edit</button></Can></td>
              </tr>
            ))}
          </Table>
          {showForm && (
            <Modal title={editId ? 'Edit Vendor' : 'Add Vendor'} onClose={closeForm}>
              <Grid3>
                <LabelInput label="Vendor Code" value={formData.vendorCode || ''} onChange={v => setF('vendorCode', v)} required disabled={!!editId} />
                <LabelInput label="Vendor Name" value={formData.vendorName || ''} onChange={v => setF('vendorName', v)} required />
                <LabelInput label="Contact Person" value={formData.contactPerson || ''} onChange={v => setF('contactPerson', v)} />
              </Grid3>
              <Grid3>
                <LabelInput label="Phone Number" value={formData.phoneNumber || ''} onChange={v => setF('phoneNumber', v)} />
                <LabelInput label="Email" value={formData.email || ''} onChange={v => setF('email', v)} />
                <LabelInput label="GST Number" value={formData.gstNumber || ''} onChange={v => setF('gstNumber', v)} />
              </Grid3>
              <Grid3>
                <LabelInput label="PAN Number" value={formData.panNumber || ''} onChange={v => setF('panNumber', v)} />
                <LabelInput label="Payment Terms" value={formData.paymentTerms || ''} onChange={v => setF('paymentTerms', v)} />
                <LabelSelect label="Status" value={formData.status || 'ACTIVE'} onChange={v => setF('status', v)} options={['ACTIVE','INACTIVE']} />
              </Grid3>
              <LabelInput label="Address" value={formData.address || ''} onChange={v => setF('address', v)} />
              <ModalActions saving={saving} onCancel={closeForm}
                onSave={() => save('/inventory/vendors', () => ({
                  vendorCode: formData.vendorCode, vendorName: formData.vendorName,
                  contactPerson: formData.contactPerson, phoneNumber: formData.phoneNumber,
                  email: formData.email, gstNumber: formData.gstNumber, panNumber: formData.panNumber,
                  address: formData.address, paymentTerms: formData.paymentTerms, status: formData.status || 'ACTIVE',
                }))} />
            </Modal>
          )}
        </Section>
      )}

      {/* ── PURCHASE REQUISITION ─────────────────────────────────────────────── */}
      {tab === 'pr' && (
        <Section title="Purchase Requisitions" onAdd={() => openForm({ priority:'NORMAL' })}>
          <Table cols={['PR#','Date','Department','Requested By','Item','Qty','Priority','Status','Actions']}>
            {prs.map(pr => (
              <tr key={pr.id} style={s.tr}>
                <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f' }}>{pr.prNumber}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{fmt(pr.requestDate)}</td>
                <td style={s.td}>{pr.department || '—'}</td>
                <td style={s.td}>{pr.requestedBy || '—'}</td>
                <td style={{ ...s.td, color:'#0f172a' }}>{pr.item?.itemName || '—'}</td>
                <td style={s.td}>{pr.quantity ?? '—'}</td>
                <td style={s.td}><PriorityBadge p={pr.priority} /></td>
                <td style={s.td}><StatusBadge status={pr.status} /></td>
                <td style={s.td}>
                  {pr.status === 'PENDING' && <Can any={STOCK_EDIT}>
                    <button style={{ ...s.btnSmall, background:'rgba(16,185,129,0.1)', color:'#059669', border:'1px solid rgba(16,185,129,0.3)' }}
                      onClick={() => patchStatus('/inventory/purchase-requisitions', pr.id, 'APPROVED')}>Approve</button>
                    <button style={{ ...s.btnSmall, background:'rgba(239,68,68,0.1)', color:'#dc2626', border:'1px solid rgba(239,68,68,0.3)', marginLeft:4 }}
                      onClick={() => patchStatus('/inventory/purchase-requisitions', pr.id, 'REJECTED')}>Reject</button>
                  </Can>}
                </td>
              </tr>
            ))}
          </Table>
          {showForm && (
            <Modal title="New Purchase Requisition" onClose={closeForm}>
              <Grid3>
                <LabelSelect label="Department" value={formData.department || ''} onChange={v => setF('department', v)} options={DEPARTMENTS} />
                <LabelInput label="Requested By" value={formData.requestedBy || ''} onChange={v => setF('requestedBy', v)} />
                <LabelSelect label="Priority" value={formData.priority || 'NORMAL'} onChange={v => setF('priority', v)} options={PRIORITY_OPTIONS} />
              </Grid3>
              <Grid3>
                <LabelSelect label="Item" value={formData.itemId || ''} onChange={v => setF('itemId', v)}
                  options={items.map(i => ({ value: i.id, label: i.itemName }))} />
                <LabelInput label="Quantity" type="number" value={formData.quantity || ''} onChange={v => setF('quantity', v)} />
                <LabelInput label="Remarks" value={formData.remarks || ''} onChange={v => setF('remarks', v)} />
              </Grid3>
              <ModalActions saving={saving} onCancel={closeForm}
                onSave={() => save('/inventory/purchase-requisitions', () => ({
                  department: formData.department, requestedBy: formData.requestedBy,
                  itemId: formData.itemId, quantity: formData.quantity,
                  priority: formData.priority || 'NORMAL', remarks: formData.remarks,
                }))} />
            </Modal>
          )}
        </Section>
      )}

      {/* ── PURCHASE ORDERS ──────────────────────────────────────────────────── */}
      {tab === 'po' && (
        <Section title="Purchase Orders" onAdd={() => openForm({})}>
          <Table cols={['PO#','Date','Vendor','Item','Qty','Rate','Tax%','Disc%','Total','Status','Actions']}>
            {pos.map(po => (
              <tr key={po.id} style={s.tr}>
                <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f' }}>{po.poNumber}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{fmt(po.poDate)}</td>
                <td style={s.td}>{po.vendor?.vendorName || '—'}</td>
                <td style={{ ...s.td, color:'#0f172a' }}>{po.item?.itemName || '—'}</td>
                <td style={s.td}>{po.quantity ?? '—'}</td>
                <td style={{ ...s.td, color:'#059669' }}>₹{po.rate ?? '—'}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{po.taxPercent ?? 0}%</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{po.discountPercent ?? 0}%</td>
                <td style={{ ...s.td, fontWeight:700, color:'#d97706' }}>₹{po.totalAmount ?? '—'}</td>
                <td style={s.td}><StatusBadge status={po.status} /></td>
                <td style={s.td}>
                  {po.status === 'PENDING' &&
                    <Can any={STOCK_EDIT}><button style={{ ...s.btnSmall, background:'rgba(29,78,216,0.1)', color:'#1e3a5f', border:'1px solid rgba(29,78,216,0.3)' }}
                      onClick={() => patchStatus('/inventory/purchase-orders', po.id, 'SENT')}>Send to Vendor</button></Can>}
                </td>
              </tr>
            ))}
          </Table>
          {showForm && (
            <Modal title="New Purchase Order" onClose={closeForm}>
              <Grid3>
                <LabelSelect label="Vendor" value={formData.vendorId || ''} onChange={v => setF('vendorId', v)}
                  options={vendors.map(v => ({ value: v.id, label: v.vendorName }))} />
                <LabelSelect label="Item" value={formData.itemId || ''} onChange={v => setF('itemId', v)}
                  options={items.map(i => ({ value: i.id, label: i.itemName }))} />
                <LabelInput label="Expected Delivery" type="date" value={formData.expectedDeliveryDate || ''} onChange={v => setF('expectedDeliveryDate', v)} />
              </Grid3>
              <Grid3>
                <LabelInput label="Quantity" type="number" value={formData.quantity || ''} onChange={v => setF('quantity', v)} />
                <LabelInput label="Rate (₹)" type="number" value={formData.rate || ''} onChange={v => setF('rate', v)} />
                <LabelInput label="Tax %" type="number" value={formData.taxPercent || '0'} onChange={v => setF('taxPercent', v)} />
              </Grid3>
              <Grid3>
                <LabelInput label="Discount %" type="number" value={formData.discountPercent || '0'} onChange={v => setF('discountPercent', v)} />
                <LabelSelect label="From PR" value={formData.prId || ''} onChange={v => setF('prId', v)}
                  options={[{ value:'', label:'None' }, ...prs.filter(p => p.status === 'APPROVED').map(p => ({ value: p.id, label: p.prNumber }))]} />
                <div />
              </Grid3>
              <ModalActions saving={saving} onCancel={closeForm}
                onSave={() => save('/inventory/purchase-orders', () => ({
                  vendorId: formData.vendorId, itemId: formData.itemId,
                  prId: formData.prId || null,
                  expectedDeliveryDate: formData.expectedDeliveryDate,
                  quantity: formData.quantity, rate: formData.rate,
                  taxPercent: formData.taxPercent || 0, discountPercent: formData.discountPercent || 0,
                }))} />
            </Modal>
          )}
        </Section>
      )}

      {/* ── GRN ──────────────────────────────────────────────────────────────── */}
      {tab === 'grn' && (
        <Section title="Goods Receipt Note" onAdd={() => openForm({})}>
          <Table cols={['GRN#','Received','Vendor','Item','Batch','Expiry','Received','Accepted','Rejected','Status']}>
            {grns.map(g => (
              <tr key={g.id} style={s.tr}>
                <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f' }}>{g.grnNumber}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{fmt(g.receivedDate)}</td>
                <td style={s.td}>{g.vendor?.vendorName || '—'}</td>
                <td style={{ ...s.td, color:'#0f172a' }}>{g.item?.itemName || '—'}</td>
                <td style={{ ...s.td, fontFamily:'monospace' }}>{g.batchNumber || '—'}</td>
                <td style={{ ...s.td, color: expiryColor(g.expiryDate) }}>{fmt(g.expiryDate)}</td>
                <td style={s.td}>{g.receivedQuantity ?? 0}</td>
                <td style={{ ...s.td, color:'#059669' }}>{g.acceptedQuantity ?? 0}</td>
                <td style={{ ...s.td, color:'#dc2626' }}>{g.rejectedQuantity ?? 0}</td>
                <td style={s.td}><StatusBadge status={g.status} /></td>
              </tr>
            ))}
          </Table>
          {showForm && (
            <Modal title="New GRN" onClose={closeForm}>
              <Grid3>
                <LabelSelect label="Vendor" value={formData.vendorId || ''} onChange={v => setF('vendorId', v)}
                  options={vendors.map(v => ({ value: v.id, label: v.vendorName }))} />
                <LabelSelect label="Purchase Order" value={formData.poId || ''} onChange={v => setF('poId', v)}
                  options={[{ value:'', label:'Direct / No PO' }, ...pos.map(p => ({ value: p.id, label: p.poNumber }))]} />
                <LabelSelect label="Item" value={formData.itemId || ''} onChange={v => setF('itemId', v)}
                  options={items.map(i => ({ value: i.id, label: i.itemName }))} />
              </Grid3>
              <Grid3>
                <LabelInput label="Batch Number" value={formData.batchNumber || ''} onChange={v => setF('batchNumber', v)} />
                <LabelInput label="Manufacturing Date" type="date" value={formData.manufacturingDate || ''} onChange={v => setF('manufacturingDate', v)} />
                <LabelInput label="Expiry Date" type="date" value={formData.expiryDate || ''} onChange={v => setF('expiryDate', v)} />
              </Grid3>
              <Grid3>
                <LabelInput label="Received Qty" type="number" value={formData.receivedQuantity || ''} onChange={v => setF('receivedQuantity', v)} />
                <LabelInput label="Accepted Qty" type="number" value={formData.acceptedQuantity || ''} onChange={v => setF('acceptedQuantity', v)} />
                <LabelInput label="Rejected Qty" type="number" value={formData.rejectedQuantity || '0'} onChange={v => setF('rejectedQuantity', v)} />
              </Grid3>
              <LabelInput label="Remarks" value={formData.remarks || ''} onChange={v => setF('remarks', v)} />
              {question ? (
                <div role="alert" style={s.question}>
                  <strong>{question}</strong>
                  <div style={{ margin:'6px 0 14px' }}>If yes, they are counted once, with the accepted quantity. If no, the accepted quantity is added to the stock.</div>
                  <div style={{ display:'flex', justifyContent:'flex-end', gap:10 }}>
                    <button onClick={closeForm} style={s.btnCancel}>Cancel</button>
                    <button onClick={() => saveGrn(false)} disabled={saving} style={s.btnSave}>No, another delivery</button>
                    <button onClick={() => saveGrn(true)} disabled={saving} style={s.btnSave}>Yes, the same goods</button>
                  </div>
                </div>
              ) : <ModalActions saving={saving} onCancel={closeForm} onSave={() => saveGrn()} />}
            </Modal>
          )}
        </Section>
      )}

      {/* ── BATCH / STOCK ────────────────────────────────────────────────────── */}
      {tab === 'batches' && (
        <Section title="Batch & Stock Management" onAdd={() => openForm({})}>
          <Table cols={['Item','Batch#','Mfg Date','Expiry','Purchase Cost','Sell Cost','Available','Reserved','Issued','Status']}>
            {batches.map(b => (
              <tr key={b.id} style={s.tr}>
                <td style={{ ...s.td, color:'#0f172a' }}>{b.item?.itemName || '—'}</td>
                <td style={{ ...s.td, fontFamily:'monospace', color:'#d97706' }}>{b.batchNumber}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{fmt(b.manufacturingDate)}</td>
                <td style={{ ...s.td, color: expiryColor(b.expiryDate) }}>{fmt(b.expiryDate)}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>₹{b.purchaseCost ?? '—'}</td>
                <td style={{ ...s.td, color:'#059669' }}>₹{b.sellingCost ?? '—'}</td>
                <td style={{ ...s.td, color:'#059669', fontWeight:700 }}>{b.quantityAvailable ?? 0}</td>
                <td style={{ ...s.td, color:'#d97706' }}>{b.quantityReserved ?? 0}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{b.quantityIssued ?? 0}</td>
                <td style={s.td}><StatusBadge status={b.status} /></td>
              </tr>
            ))}
          </Table>
          {showForm && (
            <Modal title="Add Batch" onClose={closeForm}>
              <Grid3>
                <LabelSelect label="Item" value={formData.itemId || ''} onChange={v => setF('itemId', v)}
                  options={items.map(i => ({ value: i.id, label: i.itemName }))} />
                <LabelInput label="Batch Number" value={formData.batchNumber || ''} onChange={v => setF('batchNumber', v)} required />
                <LabelInput label="Quantity Available" type="number" value={formData.quantityAvailable || ''} onChange={v => setF('quantityAvailable', v)} />
              </Grid3>
              <Grid3>
                <LabelInput label="Manufacturing Date" type="date" value={formData.manufacturingDate || ''} onChange={v => setF('manufacturingDate', v)} />
                <LabelInput label="Expiry Date" type="date" value={formData.expiryDate || ''} onChange={v => setF('expiryDate', v)} />
                <LabelInput label="Purchase Cost (₹)" type="number" value={formData.purchaseCost || ''} onChange={v => setF('purchaseCost', v)} />
              </Grid3>
              <Grid3>
                <LabelInput label="Selling Cost (₹)" type="number" value={formData.sellingCost || ''} onChange={v => setF('sellingCost', v)} />
                <div /><div />
              </Grid3>
              <ModalActions saving={saving} onCancel={closeForm}
                onSave={() => save('/inventory/batches', () => ({
                  itemId: formData.itemId, batchNumber: formData.batchNumber,
                  quantityAvailable: formData.quantityAvailable, manufacturingDate: formData.manufacturingDate,
                  expiryDate: formData.expiryDate, purchaseCost: formData.purchaseCost, sellingCost: formData.sellingCost,
                }))} />
            </Modal>
          )}
        </Section>
      )}

      {/* ── STOCK ISSUE ──────────────────────────────────────────────────────── */}
      {tab === 'issues' && (
        <Section title="Stock Issue" onAdd={() => openForm({})}>
          <Table cols={['Issue#','Date','Department','Item','Batch','Qty','Issued By','Status']}>
            {issues.map(iss => (
              <tr key={iss.id} style={s.tr}>
                <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f' }}>{iss.issueNumber}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{fmt(iss.issueDate)}</td>
                <td style={s.td}>{iss.department || '—'}</td>
                <td style={{ ...s.td, color:'#0f172a' }}>{iss.item?.itemName || '—'}</td>
                <td style={{ ...s.td, fontFamily:'monospace' }}>{iss.batchNumber || '—'}</td>
                <td style={{ ...s.td, fontWeight:700 }}>{iss.quantity ?? 0}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{iss.issuedBy || '—'}</td>
                <td style={s.td}><StatusBadge status={iss.status} /></td>
              </tr>
            ))}
          </Table>
          {showForm && (
            <Modal title="Issue Stock" onClose={closeForm}>
              <Grid3>
                <LabelSelect label="Department" value={formData.department || ''} onChange={v => setF('department', v)} options={DEPARTMENTS} />
                <LabelSelect label="Item" value={formData.itemId || ''} onChange={v => setF('itemId', v)}
                  options={items.filter(i => i.status === 'ACTIVE').map(i => ({ value: i.id, label: `${i.itemName} (Stock: ${i.currentStock ?? 0})` }))} />
                <LabelInput label="Batch Number" value={formData.batchNumber || ''} onChange={v => setF('batchNumber', v)} />
              </Grid3>
              <Grid3>
                <LabelInput label="Quantity" type="number" value={formData.quantity || ''} onChange={v => setF('quantity', v)} required />
                <LabelInput label="Issued By" value={formData.issuedBy || ''} onChange={v => setF('issuedBy', v)} />
                <LabelInput label="Remarks" value={formData.remarks || ''} onChange={v => setF('remarks', v)} />
              </Grid3>
              <ModalActions saving={saving} onCancel={closeForm}
                onSave={() => save('/inventory/issues', () => ({
                  department: formData.department, itemId: formData.itemId,
                  batchNumber: formData.batchNumber, quantity: formData.quantity,
                  issuedBy: formData.issuedBy, remarks: formData.remarks,
                }))} />
            </Modal>
          )}
        </Section>
      )}

      {/* ── STOCK TRANSFER ───────────────────────────────────────────────────── */}
      {tab === 'transfers' && (
        <Section title="Stock Transfer" onAdd={() => openForm({})}>
          <Table cols={['Transfer#','Date','From','To','Item','Batch','Qty','Transferred By']}>
            {transfers.map(t => (
              <tr key={t.id} style={s.tr}>
                <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f' }}>{t.transferNumber}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{fmt(t.transferDate)}</td>
                <td style={s.td}>{t.sourceLocation || '—'}</td>
                <td style={{ ...s.td, color:'#059669' }}>{t.destinationLocation || '—'}</td>
                <td style={{ ...s.td, color:'#0f172a' }}>{t.item?.itemName || '—'}</td>
                <td style={{ ...s.td, fontFamily:'monospace' }}>{t.batchNumber || '—'}</td>
                <td style={{ ...s.td, fontWeight:700 }}>{t.quantity ?? 0}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{t.transferredBy || '—'}</td>
              </tr>
            ))}
          </Table>
          {showForm && (
            <Modal title="Stock Transfer" onClose={closeForm}>
              <Grid3>
                <LabelSelect label="Source Location" value={formData.sourceLocation || ''} onChange={v => setF('sourceLocation', v)} options={['Main Store','Pharmacy','Laboratory','OT Store','ICU Store','Radiology Store']} />
                <LabelSelect label="Destination Location" value={formData.destinationLocation || ''} onChange={v => setF('destinationLocation', v)} options={['Pharmacy','Laboratory','OT Store','ICU Store','Radiology Store','Ward Store','Emergency']} />
                <LabelSelect label="Item" value={formData.itemId || ''} onChange={v => setF('itemId', v)}
                  options={items.map(i => ({ value: i.id, label: i.itemName }))} />
              </Grid3>
              <Grid3>
                <LabelInput label="Batch Number" value={formData.batchNumber || ''} onChange={v => setF('batchNumber', v)} />
                <LabelInput label="Quantity" type="number" value={formData.quantity || ''} onChange={v => setF('quantity', v)} required />
                <LabelInput label="Transferred By" value={formData.transferredBy || ''} onChange={v => setF('transferredBy', v)} />
              </Grid3>
              <LabelInput label="Remarks" value={formData.remarks || ''} onChange={v => setF('remarks', v)} />
              <ModalActions saving={saving} onCancel={closeForm}
                onSave={() => save('/inventory/transfers', () => ({
                  sourceLocation: formData.sourceLocation, destinationLocation: formData.destinationLocation,
                  itemId: formData.itemId, batchNumber: formData.batchNumber,
                  quantity: formData.quantity, transferredBy: formData.transferredBy, remarks: formData.remarks,
                }))} />
            </Modal>
          )}
        </Section>
      )}

      {/* ── STOCK RETURN ─────────────────────────────────────────────────────── */}
      {tab === 'returns' && (
        <Section title="Stock Return" onAdd={() => openForm({})}>
          <Table cols={['Return#','Date','Item','Batch','Qty','Reason','Returned By']}>
            {returns.map(r => (
              <tr key={r.id} style={s.tr}>
                <td style={{ ...s.td, fontFamily:'monospace', color:'#1e3a5f' }}>{r.returnNumber}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{fmt(r.returnDate)}</td>
                <td style={{ ...s.td, color:'#0f172a' }}>{r.item?.itemName || '—'}</td>
                <td style={{ ...s.td, fontFamily:'monospace' }}>{r.batchNumber || '—'}</td>
                <td style={{ ...s.td, fontWeight:700 }}>{r.quantity ?? 0}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{r.reason || '—'}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{r.returnedBy || '—'}</td>
              </tr>
            ))}
          </Table>
          {showForm && (
            <Modal title="Stock Return" onClose={closeForm}>
              <Grid3>
                <LabelSelect label="Item" value={formData.itemId || ''} onChange={v => setF('itemId', v)}
                  options={items.map(i => ({ value: i.id, label: i.itemName }))} />
                <LabelInput label="Batch Number" value={formData.batchNumber || ''} onChange={v => setF('batchNumber', v)} />
                <LabelInput label="Quantity" type="number" value={formData.quantity || ''} onChange={v => setF('quantity', v)} required />
              </Grid3>
              <Grid3>
                <LabelInput label="Reason" value={formData.reason || ''} onChange={v => setF('reason', v)} />
                <LabelInput label="Returned By" value={formData.returnedBy || ''} onChange={v => setF('returnedBy', v)} />
                <div />
              </Grid3>
              <ModalActions saving={saving} onCancel={closeForm}
                onSave={() => save('/inventory/returns', () => ({
                  itemId: formData.itemId, batchNumber: formData.batchNumber,
                  quantity: formData.quantity, reason: formData.reason, returnedBy: formData.returnedBy,
                }))} />
            </Modal>
          )}
        </Section>
      )}

      {/* ── CONSUMPTION ──────────────────────────────────────────────────────── */}
      {tab === 'consumption' && (
        <Section title="Consumption Tracking" onAdd={() => openForm({})}>
          <Table cols={['Date','Department','Item','Qty Used','Type','Patient Ref','Remarks']}>
            {consumption.map(c => (
              <tr key={c.id} style={s.tr}>
                <td style={{ ...s.td, color:'#94a3b8' }}>{fmt(c.consumptionDate)}</td>
                <td style={s.td}>{c.department || '—'}</td>
                <td style={{ ...s.td, color:'#0f172a' }}>{c.item?.itemName || '—'}</td>
                <td style={{ ...s.td, fontWeight:700, color:'#d97706' }}>{c.quantityUsed ?? 0}</td>
                <td style={s.td}><span style={{ background:'rgba(124,58,237,0.1)', color:'#7c3aed', padding:'2px 7px', borderRadius:8, fontSize:11 }}>{c.consumptionType || '—'}</span></td>
                <td style={{ ...s.td, color:'#1e3a5f', fontFamily:'monospace' }}>{c.patientReference || '—'}</td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{c.remarks || '—'}</td>
              </tr>
            ))}
          </Table>
          {showForm && (
            <Modal title="Record Consumption" onClose={closeForm}>
              <Grid3>
                <LabelSelect label="Department" value={formData.department || ''} onChange={v => setF('department', v)} options={DEPARTMENTS} />
                <LabelSelect label="Item" value={formData.itemId || ''} onChange={v => setF('itemId', v)}
                  options={items.map(i => ({ value: i.id, label: `${i.itemName} (Stock: ${i.currentStock ?? 0})` }))} />
                <LabelInput label="Quantity Used" type="number" value={formData.quantityUsed || ''} onChange={v => setF('quantityUsed', v)} required />
              </Grid3>
              <Grid3>
                <LabelSelect label="Type" value={formData.consumptionType || ''} onChange={v => setF('consumptionType', v)}
                  options={['MEDICINE_DISPENSED','LAB_REAGENT','OT_CONSUMABLE','ICU_SUPPLIES','RADIOLOGY','GENERAL']} />
                <LabelInput label="Patient Reference" value={formData.patientReference || ''} onChange={v => setF('patientReference', v)} />
                <LabelInput label="Remarks" value={formData.remarks || ''} onChange={v => setF('remarks', v)} />
              </Grid3>
              <ModalActions saving={saving} onCancel={closeForm}
                onSave={() => save('/inventory/consumption', () => ({
                  department: formData.department, itemId: formData.itemId,
                  quantityUsed: formData.quantityUsed, consumptionType: formData.consumptionType,
                  patientReference: formData.patientReference, remarks: formData.remarks,
                }))} />
            </Modal>
          )}
        </Section>
      )}

      {/* ── EXPIRY ALERTS ────────────────────────────────────────────────────── */}
      {tab === 'expiry' && (
        <Section title="Expiry Management (Next 90 Days)">
          <Table cols={['Item','Batch#','Expiry Date','Days Left','Qty Available','Status','Alert']}>
            {expiryItems.sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate)).map(b => {
              const days = Math.ceil((new Date(b.expiryDate) - new Date()) / 86400000);
              return (
                <tr key={b.id} style={s.tr}>
                  <td style={{ ...s.td, color:'#0f172a' }}>{b.item?.itemName || '—'}</td>
                  <td style={{ ...s.td, fontFamily:'monospace', color:'#d97706' }}>{b.batchNumber}</td>
                  <td style={{ ...s.td, color: expiryColor(b.expiryDate), fontWeight:700 }}>{fmt(b.expiryDate)}</td>
                  <td style={{ ...s.td, color: expiryColor(b.expiryDate), fontWeight:700 }}>
                    {days < 0 ? 'EXPIRED' : `${days} days`}
                  </td>
                  <td style={s.td}>{b.quantityAvailable ?? 0}</td>
                  <td style={s.td}><StatusBadge status={b.status} /></td>
                  <td style={s.td}>
                    <span style={{ background: days < 0 ? 'rgba(239,68,68,0.12)' : days <= 30 ? 'rgba(239,68,68,0.12)' : days <= 60 ? 'rgba(249,115,22,0.12)' : 'rgba(245,158,11,0.12)',
                      color: days < 0 ? '#dc2626' : days <= 30 ? '#dc2626' : days <= 60 ? '#ea580c' : '#d97706',
                      padding:'2px 8px', borderRadius:8, fontSize:11, fontWeight:700 }}>
                      {days < 0
                        ? <><span style={{ width:8, height:8, borderRadius:'50%', background:'#ef4444', display:'inline-block', marginRight:4 }} />EXPIRED</>
                        : days <= 30
                          ? <><span style={{ width:8, height:8, borderRadius:'50%', background:'#ef4444', display:'inline-block', marginRight:4 }} />30d Alert</>
                          : days <= 60
                            ? <><span style={{ width:8, height:8, borderRadius:'50%', background:'#f97316', display:'inline-block', marginRight:4 }} />60d Alert</>
                            : <><span style={{ width:8, height:8, borderRadius:'50%', background:'#eab308', display:'inline-block', marginRight:4 }} />90d Alert</>
                      }
                    </span>
                  </td>
                </tr>
              );
            })}
            {expiryItems.length === 0 && (
              <tr><td colSpan={7} style={{ ...s.td, textAlign:'center', color:'#059669', padding:24 }}>✓ No items expiring within 90 days</td></tr>
            )}
          </Table>
        </Section>
      )}

      {/* ── STOCK AUDIT ──────────────────────────────────────────────────────── */}
      {tab === 'audit' && (
        <Section title="Physical Stock Audit" onAdd={() => openForm({})}>
          <Table cols={['Date','Item','System Qty','Physical Qty','Difference','Audited By','Status','Action']}>
            {audits.map(a => (
              <tr key={a.id} style={s.tr}>
                <td style={{ ...s.td, color:'#9ca3af' }}>{fmt(a.auditDate)}</td>
                <td style={{ ...s.td, color:'#f9fafb' }}>{a.item?.itemName || '—'}</td>
                <td style={{ ...s.td, color:'#1e3a5f' }}>{a.systemQuantity ?? 0}</td>
                <td style={{ ...s.td, color:'#059669' }}>{a.physicalQuantity ?? 0}</td>
                <td style={{ ...s.td, fontWeight:700,
                  color: (a.difference ?? 0) === 0 ? '#059669' : (a.difference ?? 0) > 0 ? '#059669' : '#dc2626' }}>
                  {(a.difference ?? 0) > 0 ? '+' : ''}{a.difference ?? 0}
                </td>
                <td style={{ ...s.td, color:'#94a3b8' }}>{a.auditedBy || '—'}</td>
                <td style={s.td}><StatusBadge status={a.status} /></td>
                <td style={s.td}>
                  {a.status === 'PENDING' && a.difference !== 0 && (
                    <Can any={STOCK_EDIT}><button style={{ ...s.btnSmall, background:'rgba(16,185,129,0.1)', color:'#059669', border:'1px solid rgba(16,185,129,0.3)' }}
                      onClick={async () => { await api.patch(`/inventory/audits/${a.id}/adjust`); load(); }}>
                      Adjust Stock
                    </button></Can>
                  )}
                </td>
              </tr>
            ))}
          </Table>
          {showForm && (
            <Modal title="New Stock Audit" onClose={closeForm}>
              <Grid3>
                <LabelSelect label="Item" value={formData.itemId || ''} onChange={v => {
                  setF('itemId', v);
                  const item = items.find(i => String(i.id) === String(v));
                  if (item) setFormData(f => ({ ...f, itemId: v, systemQuantity: item.currentStock ?? 0 }));
                }} options={items.map(i => ({ value: i.id, label: i.itemName }))} />
                <LabelInput label="System Quantity" type="number" value={formData.systemQuantity ?? ''} onChange={v => setF('systemQuantity', v)} disabled />
                <LabelInput label="Physical Quantity" type="number" value={formData.physicalQuantity ?? ''} onChange={v => setF('physicalQuantity', v)} required />
              </Grid3>
              <Grid3>
                <LabelInput label="Audited By" value={formData.auditedBy || ''} onChange={v => setF('auditedBy', v)} />
                <LabelInput label="Remarks" value={formData.remarks || ''} onChange={v => setF('remarks', v)} />
                <div />
              </Grid3>
              <ModalActions saving={saving} onCancel={closeForm}
                onSave={() => save('/inventory/audits', () => ({
                  itemId: formData.itemId, systemQuantity: formData.systemQuantity,
                  physicalQuantity: formData.physicalQuantity, auditedBy: formData.auditedBy, remarks: formData.remarks,
                }))} />
            </Modal>
          )}
        </Section>
      )}

      {/* ── REORDER ──────────────────────────────────────────────────────────── */}
      {tab === 'reorder' && (
        <Section title="Reorder Management">
          <Table cols={['Item Code','Item Name','Category','Current Stock','Reorder Level','Suggested Qty','Action']}>
            {reorderItems.map(item => {
              const suggested = (item.maximumStock ?? (item.reorderLevel ?? 0) * 3) - (item.currentStock ?? 0);
              return (
                <tr key={item.id} style={s.tr}>
                  <td style={{ ...s.td, fontFamily:'monospace', color:'#d97706' }}>{item.itemCode}</td>
                  <td style={{ ...s.td, color:'#0f172a', fontWeight:600 }}>{item.itemName}</td>
                  <td style={{ ...s.td, color:'#94a3b8' }}>{item.category || '—'}</td>
                  <td style={{ ...s.td, color:'#dc2626', fontWeight:700 }}>{item.currentStock ?? 0}</td>
                  <td style={{ ...s.td, color:'#d97706' }}>{item.reorderLevel ?? '—'}</td>
                  <td style={{ ...s.td, color:'#059669', fontWeight:700 }}>{Math.max(0, suggested)}</td>
                  <td style={s.td}>
                    <Can any={STOCK_CREATE}><button style={{ ...s.btnSmall, background:'rgba(29,78,216,0.1)', color:'#1e3a5f', border:'1px solid rgba(29,78,216,0.3)' }}
                      onClick={async () => {
                        try {
                          await api.post('/inventory/purchase-requisitions', {
                            itemId: item.id, quantity: Math.max(1, suggested),
                            department: 'Inventory', requestedBy: 'System', priority: 'HIGH',
                            remarks: `Auto-generated reorder for ${item.itemName}`,
                          });
                          flash(`PR created for ${item.itemName}`);
                          load();
                        } catch { flash('Error creating PR'); }
                      }}>Generate PR</button></Can>
                  </td>
                </tr>
              );
            })}
            {reorderItems.length === 0 && (
              <tr><td colSpan={7} style={{ ...s.td, textAlign:'center', color:'#059669', padding:24 }}>✓ All stock levels are adequate</td></tr>
            )}
          </Table>
        </Section>
      )}

      {/* ── REPORTS ──────────────────────────────────────────────────────────── */}
      {tab === 'reports' && (
        <Section title="Inventory Reports">
          <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:16 }}>
            {[
              { title:'Stock Availability', Icon: Package,       desc:`${items.length} items · ${items.filter(i=>i.currentStock>0).length} in stock`, color:'#3b82f6',
                data: items, cols:['Item Code','Item Name','Category','UOM','Current Stock','Min','Max','Reorder Lvl','Status'],
                row: i => [i.itemCode, i.itemName, i.category||'—', i.unitOfMeasure||'—', i.currentStock??0, i.minimumStock??'—', i.maximumStock??'—', i.reorderLevel??'—', i.status] },
              { title:'Expiry Report',      Icon: CalendarClock, desc:`${expiryItems.length} batches expiring ≤90d`, color:'#f97316',
                data: expiryItems, cols:['Item','Batch','Expiry Date','Days Left','Qty'],
                row: b => [b.item?.itemName||'—', b.batchNumber, b.expiryDate, Math.ceil((new Date(b.expiryDate)-new Date())/86400000)+' days', b.quantityAvailable??0] },
              { title:'Reorder Report',     Icon: RefreshCw,     desc:`${reorderItems.length} items need reorder`, color:'#ef4444',
                data: reorderItems, cols:['Item Code','Item Name','Current Stock','Reorder Level'],
                row: i => [i.itemCode, i.itemName, i.currentStock??0, i.reorderLevel??'—'] },
              { title:'GRN Report',         Icon: PackageCheck,  desc:`${grns.length} GRNs recorded`, color:'#0891b2',
                data: grns, cols:['GRN#','Date','Vendor','Item','Received','Accepted','Rejected'],
                row: g => [g.grnNumber, g.receivedDate, g.vendor?.vendorName||'—', g.item?.itemName||'—', g.receivedQuantity??0, g.acceptedQuantity??0, g.rejectedQuantity??0] },
              { title:'Issue Report',       Icon: PackageOpen,   desc:`${issues.length} issues`, color:'#a78bfa',
                data: issues, cols:['Issue#','Date','Department','Item','Qty','Issued By'],
                row: i => [i.issueNumber, i.issueDate, i.department||'—', i.item?.itemName||'—', i.quantity??0, i.issuedBy||'—'] },
              { title:'Consumption Report', Icon: BarChart2,     desc:`${consumption.length} records`, color:'#f59e0b',
                data: consumption, cols:['Date','Department','Item','Qty Used','Type','Patient'],
                row: c => [c.consumptionDate, c.department||'—', c.item?.itemName||'—', c.quantityUsed??0, c.consumptionType||'—', c.patientReference||'—'] },
              { title:'Return Report',      Icon: Undo2,         desc:`${returns.length} returns`, color:'#34d399',
                data: returns, cols:['Return#','Date','Item','Batch','Qty','Reason'],
                row: r => [r.returnNumber, r.returnDate, r.item?.itemName||'—', r.batchNumber||'—', r.quantity??0, r.reason||'—'] },
              { title:'Audit Report',       Icon: ClipboardCheck,desc:`${audits.length} audits · ${audits.filter(a=>a.status==='ADJUSTED').length} adjusted`, color:'#60a5fa',
                data: audits, cols:['Date','Item','System Qty','Physical Qty','Difference','Status'],
                row: a => [a.auditDate, a.item?.itemName||'—', a.systemQuantity??0, a.physicalQuantity??0, a.difference??0, a.status] },
            ].map(({ Icon: ReportIcon, ...rpt }) => (
              <div key={rpt.title} style={{ background:'#ffffff', borderRadius:10, padding:16, border:`1px solid #e2e8f0`, borderTop:`3px solid ${rpt.color}`, boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
                <div style={{ marginBottom:10, color:rpt.color }}><ReportIcon size={22} strokeWidth={1.8} /></div>
                <div style={{ color:'#0f172a', fontWeight:700, fontSize:14, marginBottom:4 }}>{rpt.title}</div>
                <div style={{ color:'#64748b', fontSize:12, marginBottom:12 }}>{rpt.desc}</div>
                <button onClick={() => {
                  const csv = [rpt.cols.join(','), ...rpt.data.map(d => rpt.row(d).map(v => `"${v}"`).join(','))].join('\n');
                  const blob = new Blob([csv], { type:'text/csv' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a'); a.href = url;
                  a.download = `${rpt.title.replace(/ /g,'_')}.csv`; a.click();
                  URL.revokeObjectURL(url);
                }} style={{ background: rpt.color + '22', border:`1px solid ${rpt.color}55`, color: rpt.color,
                  borderRadius:7, padding:'6px 14px', fontSize:12, cursor:'pointer', fontWeight:600, width:'100%' }}>
                  ↓ Export CSV
                </button>
              </div>
            ))}
          </div>
        </Section>
      )}

      </div>{/* end scrollable content */}
    </div>
  );
}

// ── Sub-components ───────────────────────────────────────────────────────────

function Section({ title, onAdd, extra, children }) {
  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 }}>
        <h3 style={{ color:'#0f172a', fontSize:16, fontWeight:700, margin:0 }}>{title}</h3>
        <div style={{ display:'flex', gap:8 }}>
          {extra}
          {onAdd && <Can any={STOCK_CREATE}><button onClick={onAdd} style={s.btnAdd}>+ Add New</button></Can>}
        </div>
      </div>
      {children}
    </div>
  );
}

function SearchBar({ value, onChange, placeholder }) {
  return (
    <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
      style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, color:'#0f172a',
        padding:'8px 14px', width:'100%', maxWidth:320, marginBottom:12, fontSize:13, outline:'none' }} />
  );
}

function Table({ cols, children }) {
  return (
    <div style={{ overflowX:'auto', borderRadius:10, border:'1px solid #e2e8f0' }}>
      <table style={{ width:'100%', borderCollapse:'collapse', fontSize:13 }}>
        <thead>
          <tr style={{ background:'#f8fafc' }}>
            {cols.map((c, i) => <th key={i} style={{ padding:'10px 12px', textAlign:'left', color:'#374151',
              fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:0.5,
              borderBottom:'1px solid #e2e8f0', whiteSpace:'nowrap' }}>{c}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.4)', zIndex:1000, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}>
      <div style={{ background:'#ffffff', borderRadius:14, width:'100%', maxWidth:760, maxHeight:'90vh',
        overflowY:'auto', border:'1px solid #e2e8f0', padding:24, boxShadow:'0 4px 24px rgba(0,0,0,0.12)' }}>
        <div style={{ display:'flex', justifyContent:'space-between', marginBottom:20 }}>
          <h3 style={{ color:'#0f172a', margin:0, fontSize:16, fontWeight:700 }}>{title}</h3>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'#64748b', cursor:'pointer', fontSize:20 }}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Grid3({ children }) {
  return <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:12, marginBottom:12 }}>{children}</div>;
}

function LabelInput({ label, value, onChange, type = 'text', required, disabled }) {
  return (
    <div>
      <label style={s.label}>{label}{required && <span style={{ color:'#ef4444' }}> *</span>}</label>
      <input type={type} value={value ?? ''} onChange={e => onChange(e.target.value)} disabled={disabled}
        step={type === 'number' ? 'any' : undefined}
        style={{ ...s.input, opacity: disabled ? 0.5 : 1 }} />
    </div>
  );
}

function LabelSelect({ label, value, onChange, options }) {
  return (
    <div>
      <label style={s.label}>{label}</label>
      <select value={value ?? ''} onChange={e => onChange(e.target.value)} style={s.input}>
        <option value="">-- Select --</option>
        {options.map(o => typeof o === 'string'
          ? <option key={o} value={o}>{o}</option>
          : <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function ModalActions({ saving, onCancel, onSave }) {
  return (
    <div style={{ display:'flex', justifyContent:'flex-end', gap:10, marginTop:20, paddingTop:16, borderTop:'1px solid #e2e8f0' }}>
      <button onClick={onCancel} style={s.btnCancel}>Cancel</button>
      <button onClick={onSave} disabled={saving} style={s.btnSave}>{saving ? 'Saving...' : 'Save'}</button>
    </div>
  );
}

function StatusBadge({ status }) {
  const m = {
    ACTIVE:    { bg:'rgba(16,185,129,0.12)', color:'#059669' },
    INACTIVE:  { bg:'#f1f5f9', color:'#64748b' },
    DISCONTINUED: { bg:'rgba(239,68,68,0.12)', color:'#dc2626' },
    PENDING:   { bg:'rgba(245,158,11,0.12)', color:'#d97706' },
    APPROVED:  { bg:'rgba(16,185,129,0.12)', color:'#059669' },
    REJECTED:  { bg:'rgba(239,68,68,0.12)', color:'#dc2626' },
    ORDERED:   { bg:'rgba(59,130,246,0.12)', color:'#1e3a5f' },
    SENT:      { bg:'rgba(59,130,246,0.12)', color:'#1e3a5f' },
    RECEIVED:  { bg:'rgba(16,185,129,0.12)', color:'#059669' },
    CANCELLED: { bg:'rgba(239,68,68,0.12)', color:'#dc2626' },
    ACCEPTED:  { bg:'rgba(16,185,129,0.12)', color:'#059669' },
    ISSUED:    { bg:'rgba(124,58,237,0.12)', color:'#7c3aed' },
    COMPLETED: { bg:'rgba(16,185,129,0.12)', color:'#059669' },
    RETURNED:  { bg:'rgba(245,158,11,0.12)', color:'#d97706' },
    ADJUSTED:  { bg:'rgba(16,185,129,0.12)', color:'#059669' },
    EXPIRED:   { bg:'rgba(239,68,68,0.12)', color:'#dc2626' },
    EXHAUSTED: { bg:'#f1f5f9', color:'#64748b' },
  }[status] || { bg:'#f1f5f9', color:'#64748b' };
  return <span style={{ background:m.bg, color:m.color, padding:'2px 8px', borderRadius:20, fontSize:11, fontWeight:700 }}>{status}</span>;
}

function PriorityBadge({ p }) {
  const c = { LOW:'#64748b', NORMAL:'#1e3a5f', HIGH:'#d97706', URGENT:'#dc2626' }[p] || '#64748b';
  return <span style={{ background: c + '22', color: c, padding:'2px 8px', borderRadius:8, fontSize:11, fontWeight:700 }}>{p}</span>;
}

const s = {
  page:       { display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' },
  header:     { display:'flex', justifyContent:'space-between', alignItems:'center', gap:16, padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 },
  title:      { color:'#0f172a', fontSize:22, fontWeight:700, margin:'0 0 4px' },
  sub:        { color:'#64748b', fontSize:14, margin:0 },
  btnRefresh: { background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 16px', borderRadius:8, cursor:'pointer', fontSize:13 },
  tabBar:     { display:'flex', gap:4, borderBottom:'1px solid #e2e8f0', marginBottom:16, overflowX:'auto', flexWrap:'nowrap' },
  tabBtn:     { background:'none', border:'none', padding:'10px 14px', cursor:'pointer', fontSize:13, fontWeight:600, whiteSpace:'nowrap', transition:'color .15s' },
  tr:         { borderBottom:'1px solid #e2e8f0' },
  td:         { padding:'10px 12px', color:'#1e293b', verticalAlign:'middle' },
  btnEdit:    { background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'4px 12px', borderRadius:6, cursor:'pointer', fontSize:12 },
  btnAdd:     { background:'#1e3a5f', border:'none', color:'#fff', padding:'8px 18px', borderRadius:8, cursor:'pointer', fontSize:13, fontWeight:600 },
  btnSmall:   { padding:'3px 10px', borderRadius:6, cursor:'pointer', fontSize:11, fontWeight:600 },
  btnCancel:  { background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'9px 20px', borderRadius:8, cursor:'pointer', fontSize:14 },
  btnSave:    { background:'#0d9488', border:'none', color:'#fff', padding:'9px 20px', borderRadius:8, cursor:'pointer', fontSize:14, fontWeight:700 },
  question:   { marginTop:20, padding:14, background:'#fffbeb', border:'1px solid #fcd34d', borderRadius:10, color:'#78350f', fontSize:13 },
  label:      { display:'block', color:'#64748b', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:4 },
  input:      { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:7, color:'#0f172a', fontSize:13, padding:'8px 10px', width:'100%', outline:'none', boxSizing:'border-box' },
};
