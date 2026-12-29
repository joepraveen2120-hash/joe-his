import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Check, AlertTriangle, X } from 'lucide-react';
import api from '../../utils/api';
import { isoDate } from '../../components/module/format';
import { useAuth } from '../../context/AuthContext';
import Can from '../../components/common/Can';
import { STOCK_CREATE, STOCK_EDIT } from '../../utils/permissions';
import FilterPanel from '../../components/common/FilterPanel';

// ── Constants ──────────────────────────────────────────────────────────────────
const DOSAGE_FORMS  = ['Tablet','Capsule','Syrup','Injection','Cream','Ointment','Drops','Inhaler','Patch','Suppository','Powder','Gel','Lotion','Suspension'];
const CATEGORIES    = ['Antibiotic','Analgesic','Antifungal','Antiviral','Antidiabetic','Antihypertensive','Antihistamine','Vitamin','Supplement','Vaccine','Contraceptive','Psychotropic','Cardiovascular','Gastrointestinal','Respiratory','Other'];
const FREQUENCIES   = ['Once daily','Twice daily','Three times daily','Four times daily','Every 6 hours','Every 8 hours','Every 12 hours','As needed (PRN)','At bedtime','Before meals','After meals','Weekly','Monthly'];
const ROUTES        = ['Oral','Sublingual','Intravenous (IV)','Intramuscular (IM)','Subcutaneous (SC)','Topical','Inhalation','Rectal','Transdermal','Ophthalmic','Otic','Nasal'];
const DURATIONS     = ['1 day','2 days','3 days','5 days','7 days','10 days','14 days','21 days','30 days','Until finished','Ongoing'];

const FREQ_DOSES = {
  'Once daily': 1, 'Twice daily': 2, 'Three times daily': 3, 'Four times daily': 4,
  'Every 6 hours': 4, 'Every 8 hours': 3, 'Every 12 hours': 2,
  'At bedtime': 1, 'Before meals': 3, 'After meals': 3,
  'Weekly': null, 'Monthly': null, 'As needed (PRN)': null,
};

const DUR_DAYS = {
  '1 day': 1, '2 days': 2, '3 days': 3, '5 days': 5, '7 days': 7,
  '10 days': 10, '14 days': 14, '21 days': 21, '30 days': 30,
};

function calcQty(freq, dur) {
  const doses = FREQ_DOSES[freq];
  const days  = DUR_DAYS[dur];
  if (!doses || !days) return null;
  return doses * days;
}

const STATUS_FLOW = [
  { key:'PENDING',   label:'Pending',   color:'#d97706', bg:'#fef3c7', icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg> },
  { key:'VERIFIED',  label:'Verified',  color:'#1e3a5f', bg:'#dbeafe', icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg> },
  { key:'DISPENSED', label:'Dispensed', color:'#15803d', bg:'#dcfce7', icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="20,6 9,17 4,12"/></svg> },
  { key:'CANCELLED', label:'Cancelled', color:'#dc2626', bg:'#fee2e2', icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg> },
];

const statusInfo = (key) => STATUS_FLOW.find(s => s.key === key) || STATUS_FLOW[0];

const emptyMedForm = () => ({
  medicineCode:'', medicineName:'', genericName:'', category:'',
  strength:'', dosageForm:'', manufacturer:'', batchNumber:'',
  expiryDate:'', stock:'', reorderLevel:'', unitPrice:'', sellingPrice:'',
  location:'', status:'ACTIVE',
});

const emptyItem = () => ({
  medicineName:'', dose:'', frequency:'', route:'', duration:'', instructions:'',
  quantityPrescribed:'', medicineId:'', _medSearch:'', _medOpen:false,
});

// ── Main Component ─────────────────────────────────────────────────────────────
export default function Pharmacy() {
  const { user, hasPermission } = useAuth();
  const seesOrders = hasPermission('PHARMACY_VIEW');   // the medicine list opens with the master data permission too
  const canDispense = hasPermission('PHARMACY_EDIT');
  const currentUserName = user ? [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || '' : '';

  const [tab, setTab]           = useState(seesOrders ? 'queue' : 'master');      // 'queue' | 'master'
  const [orders, setOrders]     = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors]   = useState([]);
  const [loading, setLoading]   = useState(false);

  // Queue filters
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [search, setSearch]             = useState('');
  const [fromDate, setFromDate]         = useState('');
  const [toDate, setToDate]             = useState('');

  // Detail / new order view
  const [view, setView]           = useState('list');    // 'list' | 'detail' | 'new'
  const [selected, setSelected]   = useState(null);
  const [activeSection, setActiveSection] = useState('prescription');
  const [saving, setSaving]       = useState(false);
  const [saveMsg, setSaveMsg]     = useState('');

  // New order form
  const [patSearch, setPatSearch]   = useState('');
  const [patOpen, setPatOpen]       = useState(false);
  const [docSearch, setDocSearch]   = useState('');
  const [docOpen, setDocOpen]       = useState(false);
  const [newPatientId, setNewPatientId] = useState('');
  const [newDoctorId, setNewDoctorId]   = useState('');
  const [newNotes, setNewNotes]         = useState('');
  const [newItems, setNewItems]         = useState([emptyItem()]);

  // Dispense modal
  const [dispenseModal, setDispenseModal] = useState(false);
  const [dispensedBy, setDispensedBy]     = useState('');
  const [dispenseQtys, setDispenseQtys]   = useState({});  // itemId -> qty
  const [dispenseBatches, setDispenseBatches] = useState({});

  // Verify modal
  const [verifyModal, setVerifyModal] = useState(false);
  const [verifiedBy, setVerifiedBy]   = useState('');
  const [verifying, setVerifying]     = useState(false);

  // Medicine master
  const [medForm, setMedForm]     = useState(emptyMedForm());
  const [editMedId, setEditMedId] = useState(null);
  const [stockSeen, setStockSeen] = useState(null); // stock when the edit form was opened
  const [showMedForm, setShowMedForm] = useState(false);
  const [medSearch, setMedSearch] = useState('');
  const [medFilterStatus, setMedFilterStatus] = useState('ALL');
  const [medPage, setMedPage] = useState(1);
  const MED_PAGE_SIZE = 20;
  const [medError, setMedError]   = useState('');
  const [medSaving, setMedSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult]   = useState(null);
  const [aiError, setAiError]     = useState('');

  // ── Load ──────────────────────────────────────────────────────────────────
  const loadOrders = useCallback(async () => {
    if (!seesOrders) return;
    setLoading(true);
    try {
      const params = [];
      if (fromDate) params.push(`from=${fromDate}`);
      if (toDate)   params.push(`to=${toDate}`);
      const res = await api.get('/pharmacy/orders' + (params.length ? '?' + params.join('&') : ''));
      setOrders(Array.isArray(res.data) ? res.data : []);
    } catch { setOrders([]); }
    finally { setLoading(false); }
  }, [seesOrders, fromDate, toDate]);

  const loadMedicines = useCallback(async () => {
    try { setMedicines((await api.get('/medicines')).data); } catch {}
  }, []);

  useEffect(() => { loadOrders(); }, [loadOrders]);
  useEffect(() => { loadMedicines(); }, [loadMedicines]);
  useEffect(() => {
    if (!seesOrders) return;
    api.get('/patients').then(r => setPatients(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    api.get('/doctors').then(r => setDoctors(Array.isArray(r.data) ? r.data : [])).catch(() => {});
  }, [seesOrders]);

  const flash = (msg) => { setSaveMsg(msg); setTimeout(() => setSaveMsg(''), 2500); };

  // ── Helpers ────────────────────────────────────────────────────────────────
  const filteredPats = patients.filter(p =>
    patSearch.length > 1 && (
      `${p.firstName} ${p.lastName}`.toLowerCase().includes(patSearch.toLowerCase()) ||
      (p.mrn || '').toLowerCase().includes(patSearch.toLowerCase())
    )
  ).slice(0, 8);

  const filteredDocs = doctors.filter(d =>
    docSearch.length > 0 && (
      `${d.firstName} ${d.lastName}`.toLowerCase().includes(docSearch.toLowerCase()) ||
      (d.specialization || '').toLowerCase().includes(docSearch.toLowerCase())
    )
  ).slice(0, 6);

  const filteredMeds = (q) => medicines.filter(m =>
    m.status === 'ACTIVE' && q.length > 1 && (
      m.medicineName.toLowerCase().includes(q.toLowerCase()) ||
      (m.genericName || '').toLowerCase().includes(q.toLowerCase()) ||
      (m.medicineCode || '').toLowerCase().includes(q.toLowerCase())
    )
  ).slice(0, 8);

  const filteredOrders = orders.filter(o => {
    if (filterStatus !== 'ALL' && o.status !== filterStatus) return false;
    if (search) {
      const q = search.toLowerCase();
      const name = `${o.patient?.firstName || ''} ${o.patient?.lastName || ''}`.toLowerCase();
      const mrn  = (o.patient?.mrn || '').toLowerCase();
      const num  = (o.orderNumber || '').toLowerCase();
      if (!name.includes(q) && !mrn.includes(q) && !num.includes(q)) return false;
    }
    return true;
  });

  // Stats
  const totalToday    = orders.filter(o => o.createdDate?.startsWith(isoDate())).length;
  const pendingCount  = orders.filter(o => o.status === 'PENDING').length;
  const dispensedCount= orders.filter(o => o.status === 'DISPENSED').length;
  const lowStock      = medicines.filter(m => m.status === 'ACTIVE' && m.stock <= (m.reorderLevel || 10)).length;

  // ── Item helpers ──────────────────────────────────────────────────────────
  const setItem = (idx, field, val) => setNewItems(items => items.map((it, i) => i === idx ? { ...it, [field]: val } : it));
  const addItem = () => setNewItems(items => [...items, emptyItem()]);
  const removeItem = (idx) => setNewItems(items => items.filter((_, i) => i !== idx));

  // ── Actions ───────────────────────────────────────────────────────────────
  const openDetail = (order) => {
    setSelected(order);
    setActiveSection('prescription');
    setView('detail');
  };

  const openNew = () => {
    setNewPatientId(''); setNewDoctorId(''); setNewNotes('');
    setPatSearch(''); setDocSearch('');
    setNewItems([emptyItem()]);
    setView('new');
  };

  const createOrder = async () => {
    if (!newPatientId) { alert('Select a patient.'); return; }
    const validItems = newItems.filter(it => it.medicineName.trim());
    if (!validItems.length) { alert('Add at least one medicine.'); return; }
    const unlinked = validItems.filter(it => !it.medicineId);
    if (unlinked.length > 0) {
      alert(`These medicines are not in the Medicine Master:\n${unlinked.map(it => it.medicineName).join(', ')}\n\nPlease search and select from the master list.`);
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/pharmacy/orders', {
        patientId: newPatientId,
        doctorId:  newDoctorId || undefined,
        notes:     newNotes,
        items: validItems.map(it => ({
          medicineName:       it.medicineName,
          dose:               it.dose,
          frequency:          it.frequency,
          route:              it.route,
          duration:           it.duration,
          instructions:       it.instructions,
          quantityPrescribed: it.quantityPrescribed ? Number(it.quantityPrescribed) : 1,
          medicineId:         it.medicineId || undefined,
        })),
      });
      await loadOrders();
      openDetail(res.data);
      flash('Order created');
    } catch (e) { alert('Failed: ' + (e.response?.data || e.message)); }
    finally { setSaving(false); }
  };

  // Someone else may have changed the order meanwhile: show why the server refused, then the order as it is now
  const showRefusal = async (e) => {
    alert(typeof e.response?.data === 'string' && e.response.data ? e.response.data : 'Failed: ' + e.message);
    if (e.response?.status !== 400) return;
    setVerifyModal(false); setDispenseModal(false);
    const now = await api.get(`/pharmacy/orders/${selected.id}`).catch(() => null);
    if (now) setSelected(now.data);
    await loadOrders();
  };

  const confirmVerify = async () => {
    if (!verifiedBy.trim()) { alert('Enter your name.'); return; }
    setVerifying(true);
    try {
      const res = await api.post(`/pharmacy/orders/${selected.id}/verify`, { verifiedBy: verifiedBy.trim() });
      setSelected(res.data); await loadOrders();
      setVerifyModal(false); flash('Order verified');
    } catch (e) { await showRefusal(e); }
    finally { setVerifying(false); }
  };

  const openDispenseModal = () => {
    const qtys = {};
    const batches = {};
    selected.items?.forEach(it => {
      qtys[it.id]    = it.quantityPrescribed || 1;
      batches[it.id] = it.medicine?.batchNumber || '';
    });
    setDispenseQtys(qtys);
    setDispenseBatches(batches);
    setDispensedBy(currentUserName);
    setDispenseModal(true);
  };

  const confirmDispense = async () => {
    if (!dispensedBy.trim()) { alert('Enter pharmacist name.'); return; }
    setSaving(true);
    try {
      const items = selected.items?.map(it => ({
        itemId:            it.id,
        quantityDispensed: Number(dispenseQtys[it.id] || it.quantityPrescribed || 1),
        batchNumber:       dispenseBatches[it.id] || '',
      })) || [];
      const res = await api.post(`/pharmacy/orders/${selected.id}/dispense`, { dispensedBy, items });
      setSelected(res.data); await loadOrders(); await loadMedicines();
      setDispenseModal(false); flash('Medicines dispensed');
    } catch (e) { await showRefusal(e); }
    finally { setSaving(false); }
  };

  const cancelOrder = async () => {
    if (!window.confirm('Cancel this pharmacy order?')) return;
    setSaving(true);
    try {
      const res = await api.post(`/pharmacy/orders/${selected.id}/cancel`);
      setSelected(res.data); await loadOrders();
      flash('Order cancelled');
    } catch (e) { await showRefusal(e); }
    finally { setSaving(false); }
  };

  // ── Medicine master ───────────────────────────────────────────────────────
  const setMf = (k, v) => setMedForm(f => ({ ...f, [k]: v }));

  const saveMedicine = async () => {
    if (!medForm.medicineCode.trim()) return setMedError('Medicine Code required');
    if (!medForm.medicineName.trim()) return setMedError('Medicine Name required');
    setMedSaving(true); setMedError('');
    try {
      const payload = { ...medForm,
        stock: medForm.stock !== '' ? Number(medForm.stock) : editMedId ? 0 : null,   // null: as in the inventory
        unitPrice: medForm.unitPrice === '' ? 0 : Number(medForm.unitPrice),
        sellingPrice: medForm.sellingPrice === '' ? 0 : Number(medForm.sellingPrice),
        reorderLevel: medForm.reorderLevel === '' ? 0 : Number(medForm.reorderLevel),
      };
      if (editMedId) await api.put(`/medicines/${editMedId}`, payload, { params: { stockSeen } });
      else           await api.post('/medicines', payload);
      setShowMedForm(false); loadMedicines();
    } catch (e) { setMedError(e.response?.data || 'Failed to save'); }
    finally { setMedSaving(false); }
  };

  const fetchDrugInfo = async () => {
    const name = (medForm.medicineName || medForm.genericName || '').trim();
    if (!name) return;
    setAiLoading(true); setAiError(''); setAiResult(null);
    try {
      const prompt = `You are a clinical pharmacist. Return ONLY valid JSON for drug: "${name}". No extra text.
{"drugClass":"...","standardDosageForms":["Tablet"],"commonInteractions":["Drug A — risk"],"storageRequirements":"...","commonSideEffects":["..."],"isControlledSubstance":false,"controlledSchedule":"OTC","suggestedReorderLevel":50,"clinicalNotes":"..."}`;
      const res = await api.post('/ai/suggest', { prompt });
      const match = (res.data?.text || '').match(/\{[\s\S]*\}/);
      if (!match) throw new Error('bad format');
      setAiResult(JSON.parse(match[0]));
    } catch { setAiError('AI lookup failed. Try again.'); }
    finally { setAiLoading(false); }
  };

  const filteredMedicineList = medicines.filter(m => {
    if (medFilterStatus !== 'ALL' && m.status !== medFilterStatus) return false;
    if (medSearch) {
      const q = medSearch.toLowerCase();
      return (m.medicineName || '').toLowerCase().includes(q) ||
             (m.medicineCode || '').toLowerCase().includes(q) ||
             (m.genericName  || '').toLowerCase().includes(q);
    }
    return true;
  });
  const medTotalPages = Math.max(1, Math.ceil(filteredMedicineList.length / MED_PAGE_SIZE));
  const medPageSafe   = Math.min(medPage, medTotalPages);
  const medPagedList  = filteredMedicineList.slice((medPageSafe - 1) * MED_PAGE_SIZE, medPageSafe * MED_PAGE_SIZE);

  // ── Print label ───────────────────────────────────────────────────────────
  const printLabel = (order) => {
    const w = window.open('', '_blank');
    const pat = order.patient;
    const doc = order.doctor;
    w.document.write(`<html><head><title>Prescription Label</title>
    <style>body{font-family:Arial,sans-serif;padding:20px;font-size:12px;max-width:600px;margin:0 auto}
    h2{margin:0;font-size:16px}hr{border:1px solid #000;margin:8px 0}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:4px 20px;margin:8px 0}
    .label{color:#666;font-size:10px;text-transform:uppercase;letter-spacing:0.5px}
    .val{font-weight:600;font-size:12px;margin-bottom:4px}
    table{width:100%;border-collapse:collapse;margin-top:8px}
    th{text-align:left;font-size:10px;text-transform:uppercase;color:#666;padding:4px;border-bottom:1px solid #000}
    td{padding:5px 4px;font-size:11px;border-bottom:1px solid #ddd}
    .footer{margin-top:16px;font-size:10px;color:#666;text-align:center}
    </style></head><body>
    <div style="display:flex;justify-content:space-between">
      <div><h2>Joe HIS — Pharmacy</h2><div style="font-size:10px;color:#666">Dispensing Label</div></div>
      <div style="text-align:right;font-size:10px;color:#666">
        ${new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}<br/>
        <strong style="font-family:monospace">${order.orderNumber}</strong>
      </div>
    </div>
    <hr style="border-top:2px solid #000"/>
    <div class="grid">
      <div><div class="label">Patient</div><div class="val">${pat?.firstName} ${pat?.lastName}</div></div>
      <div><div class="label">MRN</div><div class="val">${pat?.mrn}</div></div>
      <div><div class="label">Prescribed by</div><div class="val">${doc ? 'Dr. '+doc.firstName+' '+doc.lastName : '—'}</div></div>
      <div><div class="label">Dispensed by</div><div class="val">${order.dispensedBy || '—'}</div></div>
    </div>
    <hr/>
    <table>
      <thead><tr><th>Medicine</th><th>Dose</th><th>Frequency</th><th>Duration</th><th>Route</th><th>Qty</th></tr></thead>
      <tbody>
        ${(order.items||[]).map(it=>`<tr>
          <td><strong>${it.medicineName||'—'}</strong>${it.medicine?.genericName?`<br/><span style="color:#666;font-size:10px">${it.medicine.genericName}</span>`:''}</td>
          <td>${it.dose||'—'}</td>
          <td>${it.frequency||'—'}</td>
          <td>${it.duration||'—'}</td>
          <td>${it.route||'—'}</td>
          <td>${it.quantityDispensed||it.quantityPrescribed||'—'}</td>
        </tr>${it.instructions?`<tr><td colspan="6" style="color:#555;font-size:10px;padding-top:0">Instructions: ${it.instructions}</td></tr>`:''}`).join('')}
      </tbody>
    </table>
    ${order.totalAmount ? `<div style="text-align:right;margin-top:8px;font-size:13px;font-weight:700">Total: ₹${Number(order.totalAmount).toFixed(2)}</div>` : ''}
    <div class="footer">Joe HIS · Dispensed ${order.dispensedAt ? new Date(order.dispensedAt).toLocaleString('en-GB') : ''} · Keep medicines out of reach of children</div>
    </body></html>`);
    w.document.close();
    setTimeout(() => w.print(), 300);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // ── LIST VIEW ──────────────────────────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════
  if (view === 'list') return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}::-webkit-scrollbar{width:5px;height:5px}::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:3px}`}</style>

      {/* Top bar */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
        padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0, gap:12 }}>
        <div>
          <h2 style={{ margin:0, color:'#0f172a', fontSize:20, fontWeight:700 }}>Pharmacy</h2>
          <p style={{ margin:0, color:'#64748b', fontSize:12 }}>Prescription queue & dispensing</p>
        </div>

        {/* Tabs */}
        <div style={{ display:'flex', gap:2, background:'#f1f5f9', borderRadius:8, padding:3 }}>
          {[['queue','Queue'],['master','Medicine Master']].filter(([k]) => k === 'master' || seesOrders).map(([k,l]) => (
            <button key={k} onClick={() => setTab(k)}
              style={{ padding:'6px 16px', borderRadius:6, border:'none', cursor:'pointer', fontSize:13, fontWeight:600,
                background: tab===k ? '#fff' : 'transparent',
                color: tab===k ? '#1e3a5f' : '#64748b',
                boxShadow: tab===k ? '0 1px 3px rgba(0,0,0,0.08)' : 'none' }}>
              {l}
            </button>
          ))}
        </div>

        {tab === 'queue' && (
          <div style={{ display:'flex', gap:8, alignItems:'center' }}>
            <div style={{ position:'relative' }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" style={{ position:'absolute', left:9, top:'50%', transform:'translateY(-50%)', pointerEvents:'none' }}>
                <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
              </svg>
              <input placeholder="Search patient, MRN, RX#…" value={search} onChange={e => setSearch(e.target.value)}
                style={{ padding:'7px 10px 7px 28px', border:'1px solid #e2e8f0', borderRadius:7, fontSize:13, outline:'none', background:'#f8fafc', width:240 }} />
            </div>
            <FilterPanel
              filters={{ search, fromDate, toDate, status: filterStatus }}
              statusOptions={STATUS_FLOW.map(s => ({ value: s.key, label: s.label }))}
              onApply={f => {
                setSearch(f.search || '');
                setFromDate(f.fromDate || '');
                setToDate(f.toDate || '');
                setFilterStatus(f.status || 'ALL');
              }}
              onReset={() => { setSearch(''); setFromDate(''); setToDate(''); setFilterStatus('ALL'); }}
            />
            <Can any={['PHARMACY_CREATE']}><button onClick={() => openNew()}
              style={{ background:'#1e3a5f', color:'#fff', border:'none', borderRadius:7, padding:'7px 16px', fontSize:13, fontWeight:700, cursor:'pointer' }}>
              + New RX
            </button></Can>
          </div>
        )}
        {tab === 'master' && (
          <div style={{ display:'flex', gap:8, alignItems:'center' }}>
            <div style={{ position:'relative' }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" style={{ position:'absolute', left:9, top:'50%', transform:'translateY(-50%)', pointerEvents:'none' }}>
                <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
              </svg>
              <input placeholder="Search medicines…" value={medSearch} onChange={e => { setMedSearch(e.target.value); setMedPage(1); }}
                style={{ padding:'7px 10px 7px 28px', border:'1px solid #e2e8f0', borderRadius:7, fontSize:13, outline:'none', background:'#f8fafc', width:220 }} />
            </div>
            <select value={medFilterStatus} onChange={e => { setMedFilterStatus(e.target.value); setMedPage(1); }}
              style={{ padding:'7px 10px', border:'1px solid #e2e8f0', borderRadius:7, fontSize:13, outline:'none', background:'#f8fafc' }}>
              <option value="ALL">All</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="DISCONTINUED">Discontinued</option>
            </select>
            <Can any={STOCK_CREATE}><button onClick={() => { setMedForm(emptyMedForm()); setEditMedId(null); setMedError(''); setAiResult(null); setShowMedForm(true); }}
              style={{ background:'#1e3a5f', color:'#fff', border:'none', borderRadius:7, padding:'7px 16px', fontSize:13, fontWeight:700, cursor:'pointer' }}>
              + Add Medicine
            </button></Can>
          </div>
        )}
      </div>

      {/* Stats */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, padding:'12px 20px', flexShrink:0 }}>
        {[
          { label:'Today\'s Orders', value: totalToday,     color:'#3b82f6', bg:'#eff6ff', icon:<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/></svg> },
          { label:'Pending',         value: pendingCount,   color:'#d97706', bg:'#fffbeb', icon:<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg> },
          { label:'Dispensed',       value: dispensedCount, color:'#15803d', bg:'#f0fdf4', icon:<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="20,6 9,17 4,12"/></svg> },
          { label:'Low Stock',       value: lowStock,       color:'#dc2626', bg:'#fef2f2', icon:<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg> },
        ].map(st => (
          <div key={st.label} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:'14px 16px', display:'flex', alignItems:'center', gap:12 }}>
            <div style={{ width:36, height:36, borderRadius:10, background:st.bg, display:'flex', alignItems:'center', justifyContent:'center', color:st.color, flexShrink:0 }}>{st.icon}</div>
            <div>
              <div style={{ color:'#64748b', fontSize:11 }}>{st.label}</div>
              <div style={{ color:st.color, fontSize:22, fontWeight:700, lineHeight:1.2 }}>{st.value}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Content */}
      <div style={{ flex:1, overflowY:'auto', padding:'0 20px 20px' }}>

        {/* ── QUEUE TAB ── */}
        {tab === 'queue' && (
          <div style={{ background:'#fff', borderRadius:10, border:'1px solid #e2e8f0' }}>
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr>
                  {['RX #','Patient','Doctor','Items','Status','Created','Actions'].map(h => (
                    <th key={h} style={{ padding:'10px 14px', textAlign:'left', color:'#374151', fontSize:11,
                      fontWeight:600, textTransform:'uppercase', letterSpacing:'0.05em',
                      background:'#f8fafc', borderBottom:'1px solid #e2e8f0', whiteSpace:'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={7} style={{ padding:40, textAlign:'center', color:'#94a3b8' }}>Loading…</td></tr>
                ) : filteredOrders.length === 0 ? (
                  <tr><td colSpan={7} style={{ padding:40, textAlign:'center', color:'#94a3b8' }}>No orders found</td></tr>
                ) : filteredOrders.map(o => {
                  const si = statusInfo(o.status);
                  return (
                    <tr key={o.id} style={{ borderBottom:'1px solid #f1f5f9' }}
                      onMouseEnter={e => e.currentTarget.style.background='#f8fafc'}
                      onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                      <td style={{ padding:'12px 14px', fontSize:13 }}>
                        <span style={{ fontFamily:'monospace', color:'#1e3a5f', fontWeight:700 }}>{o.orderNumber}</span>
                      </td>
                      <td style={{ padding:'12px 14px', fontSize:13 }}>
                        <div style={{ fontWeight:600, color:'#0f172a' }}>{o.patient?.firstName} {o.patient?.lastName}</div>
                        <div style={{ color:'#64748b', fontSize:11, fontFamily:'monospace' }}>{o.patient?.mrn}</div>
                      </td>
                      <td style={{ padding:'12px 14px', fontSize:13, color:'#374151' }}>
                        {o.doctor ? `Dr. ${o.doctor.firstName} ${o.doctor.lastName}` : '—'}
                      </td>
                      <td style={{ padding:'12px 14px', fontSize:13, color:'#374151' }}>
                        <span style={{ background:'#dbeafe', color:'#1e3a5f', borderRadius:12, padding:'2px 8px', fontSize:11, fontWeight:700 }}>
                          {o.items?.length || 0} item{(o.items?.length || 0) !== 1 ? 's' : ''}
                        </span>
                      </td>
                      <td style={{ padding:'12px 14px' }}>
                        <span style={{ display:'inline-flex', alignItems:'center', gap:4, padding:'3px 10px',
                          borderRadius:20, fontSize:11, fontWeight:700, background:si.bg, color:si.color }}>
                          {si.icon} {si.label}
                        </span>
                      </td>
                      <td style={{ padding:'12px 14px', fontSize:12, color:'#64748b' }}>
                        {o.createdDate ? new Date(o.createdDate).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : '—'}
                      </td>
                      <td style={{ padding:'12px 14px' }}>
                        <button onClick={() => openDetail(o)}
                          style={{ background:'#dbeafe', border:'none', color:'#1e3a5f', borderRadius:6, padding:'5px 12px', fontSize:12, cursor:'pointer', fontWeight:600 }}>
                          Open
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── MEDICINE MASTER TAB ── */}
        {tab === 'master' && (
          <>
            {showMedForm && (
              <div style={{ background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', padding:20, marginBottom:16 }}>
                <div style={{ color:'#1e3a5f', fontSize:13, fontWeight:700, textTransform:'uppercase', letterSpacing:1, marginBottom:16 }}>
                  {editMedId ? 'Edit Medicine' : 'Add New Medicine'}
                </div>

                {/* Row 1 */}
                <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:14 }}>
                  {[
                    { label:'Medicine Code *', field:'medicineCode', disabled:!!editMedId, upper:true },
                    { label:'Medicine Name *', field:'medicineName' },
                    { label:'Generic Name',    field:'genericName' },
                  ].map(({ label, field, disabled, upper }) => (
                    <div key={field}>
                      <label style={lbl}>{label}</label>
                      <input style={inp} value={medForm[field]} disabled={disabled}
                        onChange={e => setMf(field, upper ? e.target.value.toUpperCase() : e.target.value)}
                        placeholder={label.replace(' *','')} />
                    </div>
                  ))}
                  <div>
                    <label style={lbl}>Category</label>
                    <select style={inp} value={medForm.category} onChange={e => setMf('category', e.target.value)}>
                      <option value="">Select</option>
                      {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                </div>

                {/* Row 2 */}
                <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:14 }}>
                  <div>
                    <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:4 }}>
                      <label style={lbl}>Strength</label>
                      <button onClick={fetchDrugInfo} disabled={aiLoading || (!medForm.medicineName && !medForm.genericName)}
                        style={{ fontSize:11, fontWeight:700, padding:'2px 10px', borderRadius:5, border:'none', cursor:'pointer',
                          background: aiLoading ? '#e2e8f0' : '#1e3a5f', color: aiLoading ? '#94a3b8' : '#fff',
                          display:'flex', alignItems:'center', gap:4 }}>
                        {aiLoading
                          ? <><span style={{ width:9,height:9,border:'2px solid #fff',borderTopColor:'transparent',borderRadius:'50%',display:'inline-block',animation:'spin 0.7s linear infinite'}}/>…</>
                          : <><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>AI Info</>}
                      </button>
                    </div>
                    <input style={inp} value={medForm.strength} onChange={e => setMf('strength', e.target.value)} placeholder="e.g. 500mg" />
                  </div>
                  <div>
                    <label style={lbl}>Dosage Form</label>
                    <select style={inp} value={medForm.dosageForm} onChange={e => setMf('dosageForm', e.target.value)}>
                      <option value="">Select</option>
                      {DOSAGE_FORMS.map(f => <option key={f}>{f}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={lbl}>Manufacturer</label>
                    <input style={inp} value={medForm.manufacturer} onChange={e => setMf('manufacturer', e.target.value)} placeholder="Manufacturer" />
                  </div>
                  <div>
                    <label style={lbl}>Status</label>
                    <select style={inp} value={medForm.status} onChange={e => setMf('status', e.target.value)}>
                      <option value="ACTIVE">Active</option>
                      <option value="INACTIVE">Inactive</option>
                      <option value="DISCONTINUED">Discontinued</option>
                    </select>
                  </div>
                </div>

                {/* Row 3 */}
                <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:14 }}>
                  <div>
                    <label style={lbl}>Batch Number</label>
                    <input style={inp} value={medForm.batchNumber} onChange={e => setMf('batchNumber', e.target.value)} placeholder="Batch/Lot #" />
                  </div>
                  <div>
                    <label style={lbl}>Expiry Date</label>
                    <input style={inp} type="date" value={medForm.expiryDate} onChange={e => setMf('expiryDate', e.target.value)} />
                  </div>
                  <div>
                    <label style={lbl}>Storage Location</label>
                    <input style={inp} value={medForm.location} onChange={e => setMf('location', e.target.value)} placeholder="e.g. Shelf A3" />
                  </div>
                  <div>
                    <label style={lbl}>Reorder Level</label>
                    <input style={inp} type="number" min="0" value={medForm.reorderLevel} onChange={e => setMf('reorderLevel', e.target.value)} placeholder="Min stock alert" />
                  </div>
                </div>

                {/* Row 4 */}
                <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12, marginBottom:14 }}>
                  <div>
                    <label style={lbl}>Current Stock (Units)</label>
                    <input style={inp} type="number" min="0" value={medForm.stock} onChange={e => setMf('stock', e.target.value)} placeholder={editMedId ? '0' : '0, or as in the inventory'} />
                  </div>
                  <div>
                    <label style={lbl}>Purchase Price</label>
                    <input style={inp} type="number" min="0" step="0.01" value={medForm.unitPrice} onChange={e => setMf('unitPrice', e.target.value)} placeholder="0.00" />
                  </div>
                  <div>
                    <label style={lbl}>Selling Price</label>
                    <input style={inp} type="number" min="0" step="0.01" value={medForm.sellingPrice} onChange={e => setMf('sellingPrice', e.target.value)} placeholder="0.00" />
                  </div>
                </div>

                {/* AI Result */}
                {aiError && <div style={{ color:'#dc2626', fontSize:12, padding:'8px 12px', background:'#fef2f2', borderRadius:6, marginBottom:10 }}>{aiError}</div>}
                {aiResult && (
                  <div style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:8, padding:14, marginBottom:14 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:10, flexWrap:'wrap' }}>
                      <span style={{ background:'#dbeafe', color:'#1e3a5f', borderRadius:20, padding:'2px 10px', fontSize:12, fontWeight:700 }}>{aiResult.drugClass}</span>
                      <span style={{ background: aiResult.isControlledSubstance ? '#fee2e2' : '#dcfce7', color: aiResult.isControlledSubstance ? '#dc2626' : '#15803d', borderRadius:20, padding:'2px 10px', fontSize:12, fontWeight:700 }}>
                        {aiResult.controlledSchedule || (aiResult.isControlledSubstance ? 'Controlled' : 'Non-controlled')}
                      </span>
                      <span style={{ marginLeft:'auto', color:'#94a3b8', fontSize:10, fontStyle:'italic' }}>AI — verify before use</span>
                    </div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                      <div>
                        {aiResult.commonSideEffects?.length > 0 && <>
                          <div style={{ color:'#1e3a5f', fontSize:10, fontWeight:700, textTransform:'uppercase', marginBottom:4 }}>Side Effects</div>
                          <ul style={{ margin:'0 0 8px', paddingLeft:16, color:'#374151', fontSize:11 }}>{aiResult.commonSideEffects.map((e,i)=><li key={i}>{e}</li>)}</ul>
                        </>}
                        {aiResult.storageRequirements && <><div style={{ color:'#1e3a5f', fontSize:10, fontWeight:700, textTransform:'uppercase', marginBottom:4 }}>Storage</div><div style={{ color:'#374151', fontSize:11, marginBottom:8 }}>{aiResult.storageRequirements}</div></>}
                      </div>
                      <div>
                        {aiResult.commonInteractions?.length > 0 && <>
                          <div style={{ color:'#1e3a5f', fontSize:10, fontWeight:700, textTransform:'uppercase', marginBottom:4 }}>Interactions</div>
                          <ul style={{ margin:'0 0 8px', paddingLeft:16, color:'#374151', fontSize:11 }}>{aiResult.commonInteractions.map((i,idx)=><li key={idx}>{i}</li>)}</ul>
                        </>}
                        {aiResult.suggestedReorderLevel != null && (
                          <div style={{ display:'flex', alignItems:'center', gap:8, marginTop:4 }}>
                            <span style={{ color:'#1e3a5f', fontSize:11, fontWeight:600 }}>Reorder: {aiResult.suggestedReorderLevel} units</span>
                            <button onClick={() => setMf('reorderLevel', String(aiResult.suggestedReorderLevel))}
                              style={{ background:'#1e3a5f', color:'#fff', border:'none', borderRadius:4, padding:'2px 8px', fontSize:11, fontWeight:700, cursor:'pointer' }}>Apply</button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {medError && <div style={{ color:'#dc2626', fontSize:13, marginBottom:10 }}>{medError}</div>}
                <div style={{ display:'flex', gap:10, justifyContent:'flex-end' }}>
                  <button onClick={() => setShowMedForm(false)} style={{ background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'8px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:600 }}>Cancel</button>
                  <button onClick={saveMedicine} disabled={medSaving} style={{ background:'#1e3a5f', border:'none', color:'#fff', padding:'8px 20px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
                    {medSaving ? 'Saving…' : editMedId ? 'Update' : 'Save Medicine'}
                  </button>
                </div>
              </div>
            )}

            <div style={{ background:'#fff', borderRadius:10, border:'1px solid #e2e8f0' }}>
              <table style={{ width:'100%', borderCollapse:'collapse' }}>
                <thead>
                  <tr>
                    {['Code','Name','Generic','Strength/Form','Batch','Expiry','Stock','Price','Status','Actions'].map(h => (
                      <th key={h} style={{ padding:'10px 14px', textAlign:'left', color:'#374151', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:'0.05em', background:'#f8fafc', borderBottom:'1px solid #e2e8f0', whiteSpace:'nowrap' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredMedicineList.length === 0 ? (
                    <tr><td colSpan={10} style={{ padding:40, textAlign:'center', color:'#94a3b8' }}>No medicines found</td></tr>
                  ) : medPagedList.map(m => {
                    const isExpired = m.expiryDate && new Date(m.expiryDate) < new Date();
                    const isLow = m.stock <= (m.reorderLevel || 10);
                    return (
                      <tr key={m.id} style={{ borderBottom:'1px solid #f1f5f9' }}
                        onMouseEnter={e => e.currentTarget.style.background='#f8fafc'}
                        onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                        <td style={{ padding:'10px 14px', fontSize:12 }}><span style={{ fontFamily:'monospace', color:'#1e3a5f' }}>{m.medicineCode}</span></td>
                        <td style={{ padding:'10px 14px', fontSize:12 }}><div style={{ fontWeight:600 }}>{m.medicineName}</div><div style={{ color:'#64748b', fontSize:11 }}>{m.category}</div></td>
                        <td style={{ padding:'10px 14px', fontSize:12, color:'#374151' }}>{m.genericName || '—'}</td>
                        <td style={{ padding:'10px 14px', fontSize:12, color:'#374151' }}>{[m.strength, m.dosageForm].filter(Boolean).join(' / ') || '—'}</td>
                        <td style={{ padding:'10px 14px', fontSize:12, color:'#374151' }}>{m.batchNumber || '—'}</td>
                        <td style={{ padding:'10px 14px', fontSize:12 }}>
                          <span style={{ color: isExpired ? '#dc2626' : '#374151' }}>
                            {m.expiryDate ? new Date(m.expiryDate).toLocaleDateString('en-GB') : '—'}
                          </span>
                          {isExpired && <span style={{ display:'block', color:'#dc2626', fontSize:10, fontWeight:700 }}>EXPIRED</span>}
                        </td>
                        <td style={{ padding:'10px 14px' }}>
                          <span style={{ padding:'2px 8px', borderRadius:12, fontSize:11, fontWeight:700,
                            background: isLow ? '#fee2e2' : m.stock > 50 ? '#dcfce7' : '#fef3c7',
                            color: isLow ? '#dc2626' : m.stock > 50 ? '#15803d' : '#d97706' }}>
                            {m.stock || 0}
                          </span>
                          {isLow && <span style={{ display:'block', color:'#dc2626', fontSize:10, fontWeight:700 }}>LOW</span>}
                        </td>
                        <td style={{ padding:'10px 14px', fontSize:12, color:'#374151' }}>
                          {m.sellingPrice ? `₹${Number(m.sellingPrice).toFixed(2)}` : '—'}
                        </td>
                        <td style={{ padding:'10px 14px' }}>
                          <span style={{ padding:'2px 8px', borderRadius:12, fontSize:11, fontWeight:700,
                            background: m.status==='ACTIVE' ? '#dcfce7' : '#f1f5f9',
                            color: m.status==='ACTIVE' ? '#15803d' : '#64748b' }}>{m.status}</span>
                        </td>
                        <td style={{ padding:'10px 14px' }}><Can any={STOCK_EDIT}>
                          <button onClick={() => {
                            setMedForm({ medicineCode:m.medicineCode||'', medicineName:m.medicineName||'', genericName:m.genericName||'', category:m.category||'', strength:m.strength||'', dosageForm:m.dosageForm||'', manufacturer:m.manufacturer||'', batchNumber:m.batchNumber||'', expiryDate:m.expiryDate||'', stock:m.stock??'', reorderLevel:m.reorderLevel??'', unitPrice:m.unitPrice??'', sellingPrice:m.sellingPrice??'', location:m.location||'', status:m.status||'ACTIVE' });
                            setEditMedId(m.id); setStockSeen(m.stock); setMedError(''); setAiResult(null); setShowMedForm(true);
                          }} style={{ background:'none', border:'none', color:'#1e3a5f', fontSize:12, cursor:'pointer', fontWeight:600, marginRight:4 }}>Edit</button>
                          <button onClick={async () => {
                            await api.put(`/medicines/${m.id}`, { ...m, status: m.status==='ACTIVE'?'INACTIVE':'ACTIVE' }, { params: { stockSeen: m.stock } });
                            loadMedicines();
                          }} style={{ background:'none', border:'none', color: m.status==='ACTIVE'?'#dc2626':'#15803d', fontSize:12, cursor:'pointer', fontWeight:600 }}>
                            {m.status==='ACTIVE' ? 'Deactivate' : 'Activate'}
                          </button>
                        </Can></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Pagination */}
              {filteredMedicineList.length > MED_PAGE_SIZE && (
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
                  padding:'10px 16px', borderTop:'1px solid #e2e8f0', background:'#f8fafc', borderRadius:'0 0 10px 10px' }}>
                  <span style={{ color:'#64748b', fontSize:12 }}>
                    Showing {(medPageSafe - 1) * MED_PAGE_SIZE + 1}–{Math.min(medPageSafe * MED_PAGE_SIZE, filteredMedicineList.length)} of {filteredMedicineList.length} medicines
                  </span>
                  <div style={{ display:'flex', gap:4, alignItems:'center' }}>
                    <button onClick={() => setMedPage(1)} disabled={medPageSafe === 1}
                      style={{ padding:'4px 8px', borderRadius:6, border:'1px solid #e2e8f0', background: medPageSafe===1?'#f1f5f9':'#fff', color: medPageSafe===1?'#94a3b8':'#374151', cursor: medPageSafe===1?'default':'pointer', fontSize:12 }}>«</button>
                    <button onClick={() => setMedPage(p => Math.max(1, p - 1))} disabled={medPageSafe === 1}
                      style={{ padding:'4px 10px', borderRadius:6, border:'1px solid #e2e8f0', background: medPageSafe===1?'#f1f5f9':'#fff', color: medPageSafe===1?'#94a3b8':'#374151', cursor: medPageSafe===1?'default':'pointer', fontSize:12 }}>‹</button>

                    {Array.from({ length: medTotalPages }, (_, i) => i + 1)
                      .filter(p => p === 1 || p === medTotalPages || Math.abs(p - medPageSafe) <= 2)
                      .reduce((acc, p, i, arr) => {
                        if (i > 0 && p - arr[i - 1] > 1) acc.push('…');
                        acc.push(p);
                        return acc;
                      }, [])
                      .map((p, i) => p === '…'
                        ? <span key={`e${i}`} style={{ padding:'4px 6px', color:'#94a3b8', fontSize:12 }}>…</span>
                        : <button key={p} onClick={() => setMedPage(p)}
                            style={{ padding:'4px 10px', borderRadius:6, border:'1px solid', fontSize:12, cursor:'pointer', fontWeight: p===medPageSafe?700:400,
                              borderColor: p===medPageSafe?'#1e3a5f':'#e2e8f0',
                              background:  p===medPageSafe?'#1e3a5f':'#fff',
                              color:       p===medPageSafe?'#fff':'#374151' }}>{p}</button>
                      )}

                    <button onClick={() => setMedPage(p => Math.min(medTotalPages, p + 1))} disabled={medPageSafe === medTotalPages}
                      style={{ padding:'4px 10px', borderRadius:6, border:'1px solid #e2e8f0', background: medPageSafe===medTotalPages?'#f1f5f9':'#fff', color: medPageSafe===medTotalPages?'#94a3b8':'#374151', cursor: medPageSafe===medTotalPages?'default':'pointer', fontSize:12 }}>›</button>
                    <button onClick={() => setMedPage(medTotalPages)} disabled={medPageSafe === medTotalPages}
                      style={{ padding:'4px 8px', borderRadius:6, border:'1px solid #e2e8f0', background: medPageSafe===medTotalPages?'#f1f5f9':'#fff', color: medPageSafe===medTotalPages?'#94a3b8':'#374151', cursor: medPageSafe===medTotalPages?'default':'pointer', fontSize:12 }}>»</button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // ── NEW ORDER VIEW ─────────────────────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════
  if (view === 'new') return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}::-webkit-scrollbar{width:5px}::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:3px}`}</style>

      {/* Top bar */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'10px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
        <div style={{ display:'flex', alignItems:'center', gap:16 }}>
          <button onClick={() => setView('list')} style={{ background:'none', border:'none', color:'#1e3a5f', cursor:'pointer', fontSize:13, display:'flex', alignItems:'center', gap:6 }}><ArrowLeft size={14} /> Queue</button>
          <div style={{ width:1, height:20, background:'#e2e8f0' }} />
          <div style={{ color:'#0f172a', fontWeight:700, fontSize:15 }}>New Prescription Order</div>
        </div>
        <div style={{ display:'flex', gap:10, alignItems:'center' }}>
          {saveMsg && <span style={{ color:'#16a34a', fontSize:12, fontWeight:600, display:'flex', alignItems:'center', gap:4 }}><Check size={12} /> {saveMsg}</span>}
          <button onClick={createOrder} disabled={saving}
            style={{ background:'#1e3a5f', border:'none', color:'#fff', padding:'8px 20px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
            {saving ? 'Creating…' : 'Create Order'}
          </button>
        </div>
      </div>

      <div style={{ flex:1, overflowY:'auto', padding:24 }}>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 300px', gap:20 }}>

          {/* Left — form */}
          <div>
            {/* Patient & Doctor */}
            <div style={{ background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', padding:20, marginBottom:16 }}>
              <div style={{ color:'#1e3a5f', fontSize:12, fontWeight:700, textTransform:'uppercase', letterSpacing:1, marginBottom:14 }}>Patient & Prescribing Doctor</div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
                {/* Patient search */}
                <div style={{ position:'relative' }}>
                  <label style={lbl}>Patient *</label>
                  <input style={inp} placeholder="Search by name or MRN…" value={patSearch}
                    onFocus={() => setPatOpen(true)}
                    onChange={e => { setPatSearch(e.target.value); setPatOpen(true); setNewPatientId(''); }}
                    onBlur={() => setTimeout(() => setPatOpen(false), 150)} />
                  {newPatientId && <div style={{ color:'#16a34a', fontSize:11, marginTop:2, display:'flex', alignItems:'center', gap:4 }}><Check size={12} /> {patSearch}</div>}
                  {patOpen && filteredPats.length > 0 && (
                    <DropDown>
                      {filteredPats.map(p => (
                        <DropItem key={p.id} onMouseDown={() => { setNewPatientId(p.id); setPatSearch(`${p.firstName} ${p.lastName}`); setPatOpen(false); }}>
                          <div style={{ fontWeight:600 }}>{p.firstName} {p.lastName}</div>
                          <div style={{ color:'#64748b', fontSize:11 }}>{p.mrn} · {p.phone}</div>
                        </DropItem>
                      ))}
                    </DropDown>
                  )}
                </div>
                {/* Doctor search */}
                <div style={{ position:'relative' }}>
                  <label style={lbl}>Prescribing Doctor</label>
                  <input style={inp} placeholder="Search doctor…" value={docSearch}
                    onFocus={() => setDocOpen(true)}
                    onChange={e => { setDocSearch(e.target.value); setDocOpen(true); setNewDoctorId(''); }}
                    onBlur={() => setTimeout(() => setDocOpen(false), 150)} />
                  {newDoctorId && <div style={{ color:'#16a34a', fontSize:11, marginTop:2, display:'flex', alignItems:'center', gap:4 }}><Check size={12} /> {docSearch}</div>}
                  {docOpen && filteredDocs.length > 0 && (
                    <DropDown>
                      {filteredDocs.map(d => (
                        <DropItem key={d.id} onMouseDown={() => { setNewDoctorId(d.id); setDocSearch(`Dr. ${d.firstName} ${d.lastName}`); setDocOpen(false); }}>
                          <div style={{ fontWeight:600 }}>Dr. {d.firstName} {d.lastName}</div>
                          <div style={{ color:'#64748b', fontSize:11 }}>{d.specialization}</div>
                        </DropItem>
                      ))}
                    </DropDown>
                  )}
                </div>
              </div>
              <div style={{ marginTop:14 }}>
                <label style={lbl}>Notes</label>
                <textarea style={{ ...inp, resize:'vertical', fontFamily:'inherit', lineHeight:1.6 }} rows={2}
                  value={newNotes} onChange={e => setNewNotes(e.target.value)} placeholder="Prescription notes, allergies, special instructions…" />
              </div>
            </div>

            {/* Prescription items */}
            <div style={{ background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', padding:20 }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
                <div style={{ color:'#1e3a5f', fontSize:12, fontWeight:700, textTransform:'uppercase', letterSpacing:1 }}>Prescription Items</div>
                <button onClick={addItem} style={{ background:'#dbeafe', border:'1px solid #93c5fd', color:'#1e3a5f', borderRadius:6, padding:'5px 14px', fontSize:12, fontWeight:700, cursor:'pointer' }}>+ Add Medicine</button>
              </div>

              {newItems.map((item, idx) => (
                <div key={idx} style={{ border:'1px solid #e2e8f0', borderRadius:8, padding:14, marginBottom:12, background:'#f8fafc' }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 }}>
                    <span style={{ background:'#dbeafe', color:'#1e3a5f', borderRadius:20, padding:'2px 10px', fontSize:11, fontWeight:700 }}>#{idx+1}</span>
                    {newItems.length > 1 && (
                      <button onClick={() => removeItem(idx)} style={{ background:'#fee2e2', border:'none', color:'#dc2626', borderRadius:6, padding:'3px 10px', fontSize:12, cursor:'pointer' }}>Remove</button>
                    )}
                  </div>

                  {/* Medicine search */}
                  <div style={{ position:'relative', marginBottom:12 }}>
                    <label style={lbl}>Medicine Name *</label>
                    <input style={{ ...inp, borderColor: item.medicineId ? '#86efac' : undefined }}
                      placeholder="Search medicine from master…"
                      value={item._medSearch || item.medicineName}
                      onFocus={() => setItem(idx, '_medOpen', true)}
                      onChange={e => { setItem(idx, '_medSearch', e.target.value); setItem(idx, 'medicineName', e.target.value); setItem(idx, 'medicineId', ''); setItem(idx, '_medOpen', true); }}
                      onBlur={() => setTimeout(() => {
                        setItem(idx, '_medOpen', false);
                        // Clear if not linked from master
                        setNewItems(items => items.map((it, i) => i === idx && it.medicineName && !it.medicineId
                          ? { ...it, medicineName: '', _medSearch: '' }
                          : it));
                      }, 150)} />
                    {item._medOpen && filteredMeds(item._medSearch || item.medicineName).length > 0 && (
                      <DropDown>
                        {filteredMeds(item._medSearch || item.medicineName).map(m => (
                          <DropItem key={m.id} onMouseDown={() => {
                            setItem(idx, 'medicineName', m.medicineName);
                            setItem(idx, '_medSearch', m.medicineName);
                            setItem(idx, 'medicineId', m.id);
                            setItem(idx, '_medOpen', false);
                          }}>
                            <div style={{ fontWeight:600 }}>{m.medicineName}</div>
                            <div style={{ color:'#64748b', fontSize:11 }}>{m.genericName} · {m.strength} {m.dosageForm} · Stock: {m.stock}</div>
                          </DropItem>
                        ))}
                      </DropDown>
                    )}
                    {item.medicineId
                      ? <div style={{ color:'#16a34a', fontSize:11, marginTop:2, display:'flex', alignItems:'center', gap:4 }}><Check size={12} /> Linked to master</div>
                      : item.medicineName && <div style={{ color:'#dc2626', fontSize:11, marginTop:2, display:'flex', alignItems:'center', gap:4 }}><AlertTriangle size={12} /> Must select from master</div>}
                  </div>

                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10, marginBottom:10 }}>
                    <div>
                      <label style={lbl}>Dose</label>
                      <input style={inp} placeholder="e.g. 500mg, 1 tablet" value={item.dose} onChange={e => setItem(idx, 'dose', e.target.value)} />
                    </div>
                    <div>
                      <label style={lbl}>Frequency</label>
                      <select style={inp} value={item.frequency} onChange={e => {
                        const freq = e.target.value;
                        const suggested = calcQty(freq, item.duration);
                        setNewItems(items => items.map((it, i) => i === idx
                          ? { ...it, frequency: freq, quantityPrescribed: suggested ? String(suggested) : it.quantityPrescribed }
                          : it));
                      }}>
                        <option value="">Select</option>
                        {FREQUENCIES.map(f => <option key={f}>{f}</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={lbl}>Route</label>
                      <select style={inp} value={item.route} onChange={e => setItem(idx, 'route', e.target.value)}>
                        <option value="">Select</option>
                        {ROUTES.map(r => <option key={r}>{r}</option>)}
                      </select>
                    </div>
                  </div>

                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
                    <div>
                      <label style={lbl}>Duration</label>
                      <select style={inp} value={item.duration} onChange={e => {
                        const dur = e.target.value;
                        const suggested = calcQty(item.frequency, dur);
                        setNewItems(items => items.map((it, i) => i === idx
                          ? { ...it, duration: dur, quantityPrescribed: suggested ? String(suggested) : it.quantityPrescribed }
                          : it));
                      }}>
                        <option value="">Select</option>
                        {DURATIONS.map(d => <option key={d}>{d}</option>)}
                      </select>
                    </div>
                    <div>
                      {(() => {
                        const suggested = calcQty(item.frequency, item.duration);
                        const entered   = parseInt(item.quantityPrescribed, 10);
                        const mismatch  = suggested && item.quantityPrescribed && !isNaN(entered) && entered !== suggested;
                        return (
                          <div>
                            <label style={lbl}>
                              Qty Prescribed
                              {suggested && <span style={{ color:'#64748b', fontWeight:400, marginLeft:4 }}>
                                ({FREQ_DOSES[item.frequency]}×/day × {DUR_DAYS[item.duration]} days)
                              </span>}
                            </label>
                            <div style={{ position:'relative' }}>
                              <input
                                style={{ ...inp,
                                  borderColor: mismatch ? '#f97316' : undefined,
                                  background:  mismatch ? '#fff7ed' : undefined,
                                }}
                                type="number" min="1"
                                placeholder={suggested ? String(suggested) : '1'}
                                value={item.quantityPrescribed}
                                onChange={e => setItem(idx, 'quantityPrescribed', e.target.value)}
                              />
                              {suggested && (!item.quantityPrescribed || mismatch) && (
                                <button
                                  title={`Auto-fill calculated quantity: ${suggested}`}
                                  onClick={() => setItem(idx, 'quantityPrescribed', String(suggested))}
                                  style={{ position:'absolute', right:3, top:'50%', transform:'translateY(-50%)',
                                    background: mismatch ? '#f97316' : '#1e3a5f', border:'none', color:'#fff',
                                    borderRadius:4, padding:'2px 6px', fontSize:10, fontWeight:700,
                                    cursor:'pointer', lineHeight:1.4 }}>
                                  ={suggested}
                                </button>
                              )}
                            </div>
                            {mismatch && (
                              <div style={{ color:'#f97316', fontSize:10, marginTop:3, fontWeight:600, display:'flex', alignItems:'center', gap:4 }}>
                                <AlertTriangle size={12} /> Should be {suggested} ({item.frequency} × {item.duration})
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <div style={{ marginTop:10 }}>
                    <label style={lbl}>Instructions</label>
                    <input style={inp} placeholder="e.g. Take after meals, avoid alcohol…" value={item.instructions} onChange={e => setItem(idx, 'instructions', e.target.value)} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right — info cards */}
          <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
            <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
              <div style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>Quick Guide</div>
              {[
                ['1. Select patient & doctor',''],
                ['2. Add prescription items','Each medicine line has dose, frequency, route, duration'],
                ['3. Create Order → Verify → Dispense','Complete the workflow to update stock'],
              ].map(([title, sub], i) => (
                <div key={i} style={{ display:'flex', gap:10, marginBottom:10, alignItems:'flex-start' }}>
                  <div style={{ width:20, height:20, borderRadius:'50%', background:'#dbeafe', color:'#1e3a5f', fontSize:11, fontWeight:700, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0, marginTop:1 }}>{i+1}</div>
                  <div>
                    <div style={{ color:'#0f172a', fontSize:12, fontWeight:600 }}>{title}</div>
                    {sub && <div style={{ color:'#64748b', fontSize:11, marginTop:2 }}>{sub}</div>}
                  </div>
                </div>
              ))}
            </div>

            {/* Low stock warning */}
            {newItems.some(it => {
              if (!it.medicineId) return false;
              const m = medicines.find(med => med.id === Number(it.medicineId));
              return m && m.stock <= (m.reorderLevel || 10);
            }) && (
              <div style={{ background:'#fef2f2', border:'1px solid #fca5a5', borderRadius:10, padding:14 }}>
                <div style={{ color:'#dc2626', fontSize:11, fontWeight:700, textTransform:'uppercase', marginBottom:8 }}>Stock Warning</div>
                {newItems.filter(it => it.medicineId).map((it, i) => {
                  const m = medicines.find(med => med.id === Number(it.medicineId));
                  if (!m || m.stock > (m.reorderLevel || 10)) return null;
                  return <div key={i} style={{ color:'#dc2626', fontSize:12, marginBottom:4, display:'flex', alignItems:'center', gap:4 }}><AlertTriangle size={12} /> {m.medicineName}: only {m.stock} units left</div>;
                })}
              </div>
            )}

            {/* Medicine stock preview */}
            {newItems.some(it => it.medicineId) && (
              <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
                <div style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>Stock Availability</div>
                {newItems.filter(it => it.medicineId).map((it, i) => {
                  const m = medicines.find(med => med.id === Number(it.medicineId));
                  if (!m) return null;
                  const ok = m.stock >= (Number(it.quantityPrescribed) || 1);
                  return (
                    <div key={i} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6, padding:'6px 0', borderBottom:'1px solid #f1f5f9' }}>
                      <div>
                        <div style={{ fontSize:12, fontWeight:600 }}>{m.medicineName}</div>
                        <div style={{ fontSize:11, color:'#64748b' }}>Need: {it.quantityPrescribed || 1}</div>
                      </div>
                      <span style={{ padding:'2px 8px', borderRadius:12, fontSize:11, fontWeight:700,
                        background: ok ? '#dcfce7' : '#fee2e2', color: ok ? '#15803d' : '#dc2626',
                        display:'inline-flex', alignItems:'center', gap:3 }}>
                        {ok ? <><Check size={11} /> {m.stock}</> : <><X size={11} /> {m.stock}</>}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // ── DETAIL VIEW ────────────────────────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════
  const si = statusInfo(selected?.status);

  return (
    <>
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}::-webkit-scrollbar{width:5px}::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:3px}`}</style>

      {/* Top bar */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'10px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
        <div style={{ display:'flex', alignItems:'center', gap:16 }}>
          <button onClick={() => setView('list')} style={{ background:'none', border:'none', color:'#1e3a5f', cursor:'pointer', fontSize:13, display:'flex', alignItems:'center', gap:6 }}><ArrowLeft size={14} /> Queue</button>
          <div style={{ width:1, height:20, background:'#e2e8f0' }} />
          <div>
            <div style={{ color:'#0f172a', fontWeight:700, fontSize:15 }}>Order: {selected?.orderNumber}</div>
            <span style={{ fontSize:12, fontWeight:600, color:si.color, display:'flex', alignItems:'center', gap:4 }}>{si.icon} {si.label}</span>
          </div>
        </div>
        <div style={{ display:'flex', gap:10, alignItems:'center' }}>
          {saveMsg && <span style={{ color:'#16a34a', fontSize:12, fontWeight:600, display:'flex', alignItems:'center', gap:4 }}><Check size={12} /> {saveMsg}</span>}
          {selected?.status === 'PENDING' && canDispense && (
            <button onClick={() => { setVerifiedBy(currentUserName); setVerifyModal(true); }}
              style={{ background:'#dbeafe', border:'1px solid #93c5fd', color:'#1e3a5f', padding:'7px 16px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
              Verify Order
            </button>
          )}
          {selected?.status === 'VERIFIED' && canDispense && (
            <button onClick={openDispenseModal} disabled={saving}
              style={{ background:'#1e3a5f', border:'none', color:'#fff', padding:'7px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
              Dispense Medicines
            </button>
          )}
          {selected?.status === 'DISPENSED' && (
            <button onClick={() => printLabel(selected)}
              style={{ background:'#cffafe', border:'1px solid #67e8f9', color:'#0e7490', padding:'7px 16px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:700 }}>
              Print Label
            </button>
          )}
          {['PENDING','VERIFIED'].includes(selected?.status) && canDispense && (
            <button onClick={cancelOrder} disabled={saving}
              style={{ background:'#fee2e2', border:'1px solid #fca5a5', color:'#dc2626', padding:'7px 14px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:600 }}>
              Cancel
            </button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div style={{ background:'#fff', borderBottom:'1px solid #e2e8f0', padding:'10px 24px', flexShrink:0 }}>
        <div style={{ display:'flex', alignItems:'center' }}>
          {STATUS_FLOW.filter(sf => sf.key !== 'CANCELLED').map((sf, i) => {
            const allSteps = STATUS_FLOW.filter(s => s.key !== 'CANCELLED');
            const done    = i < allSteps.findIndex(s => s.key === selected?.status);
            const current = sf.key === selected?.status;
            return (
              <div key={sf.key} style={{ display:'flex', alignItems:'center', flex:1 }}>
                <div style={{ display:'flex', flexDirection:'column', alignItems:'center', flex:1 }}>
                  <div style={{ width:28, height:28, borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center',
                    background: current ? sf.color : done ? '#16a34a' : '#e2e8f0',
                    border:`2px solid ${current ? sf.color : done ? '#16a34a' : '#cbd5e1'}`,
                    color: current || done ? '#fff' : '#94a3b8', fontSize: done ? 13 : 11, fontWeight:700 }}>
                    {done ? <Check size={12} /> : sf.icon}
                  </div>
                  <div style={{ color: current ? sf.color : done ? '#16a34a' : '#94a3b8', fontSize:10, marginTop:4, whiteSpace:'nowrap', fontWeight: current ? 700 : 400 }}>
                    {sf.label}
                  </div>
                </div>
                {i < 2 && <div style={{ height:2, flex:1, background: done ? '#16a34a' : '#e2e8f0', marginBottom:18 }} />}
              </div>
            );
          })}
        </div>
      </div>

      {/* Body */}
      <div style={{ display:'flex', flex:1, overflow:'hidden' }}>

        {/* Sidebar */}
        <div style={{ width:185, background:'#fff', borderRight:'1px solid #e2e8f0', padding:'12px 0', flexShrink:0, overflowY:'auto' }}>
          {[
            { key:'prescription', label:'Prescription', icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg> },
            { key:'verify',       label:'Verify',       icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg> },
            { key:'dispense',     label:'Dispense',     icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="20,6 9,17 4,12"/></svg> },
          ].map(sec => (
            <button key={sec.key} onClick={() => setActiveSection(sec.key)}
              style={{ display:'flex', alignItems:'center', gap:10, width:'100%', background:'none', border:'none',
                padding:'10px 14px', cursor:'pointer', textAlign:'left',
                borderLeft: activeSection===sec.key ? '3px solid #1e3a5f' : '3px solid transparent',
                backgroundColor: activeSection===sec.key ? '#dbeafe44' : 'transparent' }}>
              <span style={{ color: activeSection===sec.key ? '#1e3a5f' : '#64748b', display:'flex', alignItems:'center' }}>{sec.icon}</span>
              <span style={{ color: activeSection===sec.key ? '#1e3a5f' : '#64748b', fontSize:12, fontWeight: activeSection===sec.key ? 600 : 400 }}>{sec.label}</span>
            </button>
          ))}

          {selected && (
            <div style={{ padding:14, marginTop:8, borderTop:'1px solid #e2e8f0' }}>
              <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', fontWeight:700, marginBottom:4 }}>Patient</div>
              <div style={{ color:'#1e293b', fontSize:12, fontWeight:600, marginBottom:2 }}>{selected.patient?.firstName} {selected.patient?.lastName}</div>
              <div style={{ color:'#1e3a5f', fontSize:11, fontFamily:'monospace', marginBottom:10 }}>{selected.patient?.mrn}</div>
              <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', fontWeight:700, marginBottom:4 }}>Doctor</div>
              <div style={{ color:'#1e293b', fontSize:12, marginBottom:10 }}>{selected.doctor ? `Dr. ${selected.doctor.firstName} ${selected.doctor.lastName}` : '—'}</div>
              <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', fontWeight:700, marginBottom:4 }}>Items</div>
              <span style={{ background:'#dbeafe', color:'#1e3a5f', borderRadius:12, padding:'2px 8px', fontSize:11, fontWeight:700 }}>{selected.items?.length || 0}</span>
            </div>
          )}
        </div>

        {/* Main panel */}
        <div style={{ flex:1, overflowY:'auto', padding:24 }}>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 280px', gap:20 }}>

            {/* ── PRESCRIPTION SECTION ── */}
            {activeSection === 'prescription' && (
              <div>
                <SectionHead title="Prescription" sub="Medicines prescribed by the doctor" icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/></svg>} />

                {selected?.status === 'PENDING' && <InfoBox color="#1e3a5f">Review the prescription items below. Click <strong>Verify Order</strong> to confirm stock availability before dispensing.</InfoBox>}
                {selected?.status === 'VERIFIED' && <InfoBox color="#1e3a5f">Order verified by {selected.verifiedBy}. Click <strong>Dispense Medicines</strong> to dispense and deduct stock.</InfoBox>}
                {selected?.status === 'DISPENSED' && <InfoBox color="#15803d">Medicines dispensed by {selected.dispensedBy} on {selected.dispensedAt ? new Date(selected.dispensedAt).toLocaleString('en-GB') : '—'}. Print the dispensing label for the patient.</InfoBox>}

                {selected?.notes && (
                  <div style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:8, padding:'10px 14px', marginBottom:16 }}>
                    <div style={{ color:'#1e3a5f', fontSize:11, fontWeight:700, textTransform:'uppercase', marginBottom:4 }}>Notes</div>
                    <div style={{ color:'#374151', fontSize:13 }}>{selected.notes}</div>
                  </div>
                )}

                {/* Prescription items */}
                {selected?.items?.map((item, idx) => {
                  const med = item.medicine;
                  const isExpired = med?.expiryDate && new Date(med.expiryDate) < new Date();
                  const stockOk = !med || med.stock >= (item.quantityPrescribed || 1);
                  return (
                    <div key={item.id} style={{ border:'1px solid #e2e8f0', borderRadius:10, padding:16, marginBottom:12, background:'#fff' }}>
                      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:10 }}>
                        <div>
                          <span style={{ color:'#94a3b8', fontSize:11, marginRight:8 }}>#{idx+1}</span>
                          <span style={{ fontWeight:700, fontSize:14, color:'#0f172a' }}>{item.medicineName}</span>
                          {med?.genericName && <span style={{ color:'#64748b', fontSize:12, marginLeft:8 }}>({med.genericName})</span>}
                          {med && <span style={{ marginLeft:8, padding:'1px 8px', borderRadius:20, fontSize:11, background:'#dbeafe', color:'#1e3a5f' }}>{med.strength} {med.dosageForm}</span>}
                        </div>
                        <div style={{ display:'flex', gap:6 }}>
                          {isExpired && <span style={{ background:'#fee2e2', color:'#dc2626', borderRadius:20, padding:'2px 8px', fontSize:10, fontWeight:700 }}>EXPIRED</span>}
                          {!stockOk && <span style={{ background:'#fffbeb', color:'#d97706', borderRadius:20, padding:'2px 8px', fontSize:10, fontWeight:700 }}>LOW STOCK</span>}
                        </div>
                      </div>

                      <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:10 }}>
                        {[
                          { label:'Dose',      value: item.dose     },
                          { label:'Frequency', value: item.frequency },
                          { label:'Route',     value: item.route     },
                          { label:'Duration',  value: item.duration  },
                          { label:'Qty',       value: item.quantityDispensed != null ? `${item.quantityDispensed} (dispensed)` : `${item.quantityPrescribed || '—'} prescribed` },
                        ].map(({ label, value }) => (
                          <div key={label}>
                            <div style={{ color:'#94a3b8', fontSize:10, textTransform:'uppercase', marginBottom:2 }}>{label}</div>
                            <div style={{ color:'#1e293b', fontSize:12, fontWeight:600 }}>{value || '—'}</div>
                          </div>
                        ))}
                      </div>

                      {item.instructions && (
                        <div style={{ marginTop:8, padding:'6px 10px', background:'#f0f9ff', borderRadius:6, color:'#0369a1', fontSize:12 }}>
                          Instructions: {item.instructions}
                        </div>
                      )}

                      {med && (
                        <div style={{ marginTop:8, display:'flex', gap:12, alignItems:'center' }}>
                          <span style={{ color:'#64748b', fontSize:11 }}>Stock: <strong style={{ color: stockOk ? '#15803d' : '#dc2626' }}>{med.stock}</strong></span>
                          {med.batchNumber && <span style={{ color:'#64748b', fontSize:11 }}>Batch: <strong>{med.batchNumber}</strong></span>}
                          {med.location && <span style={{ color:'#64748b', fontSize:11 }}>Location: <strong>{med.location}</strong></span>}
                          {item.lineTotal && <span style={{ color:'#64748b', fontSize:11, marginLeft:'auto' }}>₹{Number(item.lineTotal).toFixed(2)}</span>}
                        </div>
                      )}
                    </div>
                  );
                })}

                {selected?.totalAmount && (
                  <div style={{ background:'#f0fdf4', border:'1px solid #86efac', borderRadius:8, padding:'10px 16px', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                    <span style={{ color:'#15803d', fontWeight:700 }}>Total Amount</span>
                    <span style={{ color:'#15803d', fontSize:18, fontWeight:800 }}>₹{Number(selected.totalAmount).toFixed(2)}</span>
                  </div>
                )}
              </div>
            )}

            {/* ── VERIFY SECTION ── */}
            {activeSection === 'verify' && (
              <div>
                <SectionHead title="Stock Verification" sub="Confirm availability before dispensing" icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>} />

                {selected?.status === 'VERIFIED' ? (
                  <div style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:8, padding:'12px 16px', marginBottom:16 }}>
                    <div style={{ color:'#1e3a5f', fontWeight:700, fontSize:13, display:'flex', alignItems:'center', gap:4 }}><Check size={13} /> Verified by {selected.verifiedBy}</div>
                    <div style={{ color:'#3b82f6', fontSize:12, marginTop:4 }}>{selected.verifiedAt ? new Date(selected.verifiedAt).toLocaleString('en-GB') : ''}</div>
                  </div>
                ) : selected?.status !== 'PENDING' ? (
                  <InfoBox color="#64748b">Order is {selected?.status?.toLowerCase()} — verification step completed.</InfoBox>
                ) : null}

                <div style={{ background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', overflow:'hidden' }}>
                  <table style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead>
                      <tr>
                        {['Medicine','Prescribed Qty','Stock Available','Batch','Expiry','Status'].map(h => (
                          <th key={h} style={{ padding:'10px 14px', textAlign:'left', color:'#374151', fontSize:11, fontWeight:600, textTransform:'uppercase', background:'#f8fafc', borderBottom:'1px solid #e2e8f0' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {selected?.items?.map(item => {
                        const med = item.medicine;
                        const ok = med && med.stock >= (item.quantityPrescribed || 1);
                        const isExpired = med?.expiryDate && new Date(med.expiryDate) < new Date();
                        return (
                          <tr key={item.id} style={{ borderBottom:'1px solid #f1f5f9' }}>
                            <td style={{ padding:'12px 14px' }}>
                              <div style={{ fontWeight:600, fontSize:13 }}>{item.medicineName}</div>
                              {med?.genericName && <div style={{ color:'#64748b', fontSize:11 }}>{med.genericName}</div>}
                            </td>
                            <td style={{ padding:'12px 14px', fontSize:13 }}>{item.quantityPrescribed || 1}</td>
                            <td style={{ padding:'12px 14px' }}>
                              <span style={{ fontWeight:700, fontSize:13, color: ok ? '#15803d' : med ? '#dc2626' : '#94a3b8' }}>
                                {med ? med.stock : 'Not linked'}
                              </span>
                            </td>
                            <td style={{ padding:'12px 14px', fontSize:12, color:'#374151' }}>{med?.batchNumber || '—'}</td>
                            <td style={{ padding:'12px 14px', fontSize:12 }}>
                              <span style={{ color: isExpired ? '#dc2626' : '#374151' }}>
                                {med?.expiryDate ? new Date(med.expiryDate).toLocaleDateString('en-GB') : '—'}
                              </span>
                            </td>
                            <td style={{ padding:'12px 14px' }}>
                              <span style={{ padding:'2px 8px', borderRadius:12, fontSize:11, fontWeight:700,
                                background: isExpired ? '#fee2e2' : ok ? '#dcfce7' : med ? '#fef3c7' : '#f1f5f9',
                                color: isExpired ? '#dc2626' : ok ? '#15803d' : med ? '#d97706' : '#94a3b8' }}>
                                {isExpired ? 'EXPIRED' : ok ? 'AVAILABLE' : med ? 'LOW' : 'NOT LINKED'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ── DISPENSE SECTION ── */}
            {activeSection === 'dispense' && (
              <div>
                <SectionHead title="Dispense Record" sub="Stock deduction & dispensing details" icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="20,6 9,17 4,12"/></svg>} />

                {selected?.status !== 'DISPENSED' ? (
                  <InfoBox color="#64748b">Complete the Verify step, then click <strong>Dispense Medicines</strong> to record dispensing and deduct stock.</InfoBox>
                ) : (
                  <div style={{ background:'#f0fdf4', border:'1px solid #86efac', borderRadius:8, padding:'12px 16px', marginBottom:16 }}>
                    <div style={{ color:'#15803d', fontWeight:700, fontSize:13, display:'flex', alignItems:'center', gap:4 }}><Check size={13} /> Dispensed by {selected.dispensedBy}</div>
                    <div style={{ color:'#16a34a', fontSize:12, marginTop:2 }}>{selected.dispensedAt ? new Date(selected.dispensedAt).toLocaleString('en-GB') : ''}</div>
                    {selected.totalAmount && <div style={{ color:'#15803d', fontWeight:700, fontSize:14, marginTop:6 }}>Total: ₹{Number(selected.totalAmount).toFixed(2)}</div>}
                  </div>
                )}

                {selected?.status === 'DISPENSED' && (
                  <div style={{ background:'#fff', borderRadius:10, border:'1px solid #e2e8f0', overflow:'hidden' }}>
                    <table style={{ width:'100%', borderCollapse:'collapse' }}>
                      <thead>
                        <tr>
                          {['Medicine','Dose','Frequency','Route','Duration','Qty Dispensed','Batch','Price'].map(h => (
                            <th key={h} style={{ padding:'10px 14px', textAlign:'left', color:'#374151', fontSize:11, fontWeight:600, textTransform:'uppercase', background:'#f8fafc', borderBottom:'1px solid #e2e8f0', whiteSpace:'nowrap' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {selected.items?.map(item => (
                          <tr key={item.id} style={{ borderBottom:'1px solid #f1f5f9' }}>
                            <td style={{ padding:'12px 14px' }}>
                              <div style={{ fontWeight:600, fontSize:13 }}>{item.medicineName}</div>
                              {item.medicine?.genericName && <div style={{ color:'#64748b', fontSize:11 }}>{item.medicine.genericName}</div>}
                            </td>
                            <td style={{ padding:'12px 14px', fontSize:12 }}>{item.dose || '—'}</td>
                            <td style={{ padding:'12px 14px', fontSize:12 }}>{item.frequency || '—'}</td>
                            <td style={{ padding:'12px 14px', fontSize:12 }}>{item.route || '—'}</td>
                            <td style={{ padding:'12px 14px', fontSize:12 }}>{item.duration || '—'}</td>
                            <td style={{ padding:'12px 14px' }}>
                              <span style={{ background:'#dcfce7', color:'#15803d', borderRadius:12, padding:'2px 8px', fontSize:11, fontWeight:700 }}>
                                {item.quantityDispensed || item.quantityPrescribed || '—'}
                              </span>
                            </td>
                            <td style={{ padding:'12px 14px', fontSize:12 }}>{item.batchNumber || '—'}</td>
                            <td style={{ padding:'12px 14px', fontSize:12, fontWeight:600 }}>
                              {item.lineTotal ? `₹${Number(item.lineTotal).toFixed(2)}` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Right info cards */}
            <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
              {/* Order summary */}
              <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
                <div style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>Order Summary</div>
                <InfoRow label="RX #" value={<span style={{ fontFamily:'monospace', color:'#1e3a5f' }}>{selected?.orderNumber}</span>} />
                <InfoRow label="Status" value={<span style={{ padding:'2px 8px', borderRadius:12, fontSize:11, fontWeight:700, background:si.bg, color:si.color }}>{si.label}</span>} />
                <InfoRow label="Items" value={`${selected?.items?.length || 0} medicine${(selected?.items?.length || 0) !== 1 ? 's' : ''}`} />
                <InfoRow label="Created" value={selected?.createdDate ? new Date(selected.createdDate).toLocaleDateString('en-GB') : '—'} />
                {selected?.totalAmount && <InfoRow label="Total" value={<span style={{ fontWeight:700, color:'#15803d' }}>₹{Number(selected.totalAmount).toFixed(2)}</span>} />}
              </div>

              {/* Patient */}
              {selected?.patient && (
                <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
                  <div style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:10 }}>Patient</div>
                  <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:10 }}>
                    <div style={{ width:36, height:36, borderRadius:'50%', background:'#dbeafe', display:'flex', alignItems:'center', justifyContent:'center', color:'#1e3a5f', fontWeight:700, fontSize:14, flexShrink:0 }}>
                      {(selected.patient.firstName?.[0]||'') + (selected.patient.lastName?.[0]||'')}
                    </div>
                    <div>
                      <div style={{ fontWeight:600, color:'#0f172a', fontSize:13 }}>{selected.patient.firstName} {selected.patient.lastName}</div>
                      <div style={{ color:'#1e3a5f', fontSize:11, fontFamily:'monospace' }}>{selected.patient.mrn}</div>
                    </div>
                  </div>
                  <InfoRow label="Gender" value={selected.patient.gender} />
                  <InfoRow label="DOB" value={selected.patient.dateOfBirth ? new Date(selected.patient.dateOfBirth).toLocaleDateString('en-GB') : '—'} />
                  {selected.patient.phone && <InfoRow label="Phone" value={selected.patient.phone} />}
                </div>
              )}

              {/* Doctor */}
              {selected?.doctor && (
                <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
                  <div style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:8 }}>Prescribing Doctor</div>
                  <InfoRow label="Name" value={<span style={{ fontWeight:600 }}>Dr. {selected.doctor.firstName} {selected.doctor.lastName}</span>} />
                  {selected.doctor.specialization && <InfoRow label="Specialty" value={selected.doctor.specialization} />}
                </div>
              )}

              {/* Verification trail */}
              {(selected?.verifiedBy || selected?.dispensedBy) && (
                <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:16 }}>
                  <div style={{ color:'#64748b', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.5, marginBottom:8 }}>Audit Trail</div>
                  {selected.verifiedBy && <InfoRow label="Verified by" value={selected.verifiedBy} />}
                  {selected.verifiedAt && <InfoRow label="Verified at" value={new Date(selected.verifiedAt).toLocaleString('en-GB')} />}
                  {selected.dispensedBy && <InfoRow label="Dispensed by" value={selected.dispensedBy} />}
                  {selected.dispensedAt && <InfoRow label="Dispensed at" value={new Date(selected.dispensedAt).toLocaleString('en-GB')} />}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>

    {/* ── Verify Modal ── */}
    {verifyModal && (
      <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center' }}>
        <div style={{ background:'#fff', borderRadius:14, width:460, boxShadow:'0 20px 60px rgba(0,0,0,0.2)', overflow:'hidden' }}>
          <div style={{ background:'#1e3a5f', padding:'16px 22px', display:'flex', alignItems:'center', gap:12 }}>
            <div style={{ width:34, height:34, borderRadius:'50%', background:'rgba(255,255,255,0.15)', display:'flex', alignItems:'center', justifyContent:'center' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            </div>
            <div>
              <div style={{ color:'#fff', fontWeight:700, fontSize:14 }}>Verify Pharmacy Order</div>
              <div style={{ color:'#bfdbfe', fontSize:12 }}>Confirm stock is available before dispensing</div>
            </div>
          </div>
          <div style={{ padding:'16px 22px 20px' }}>
            <div style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:8, padding:'10px 14px', marginBottom:14 }}>
              <InfoRow label="Order #" value={selected?.orderNumber} />
              <InfoRow label="Patient" value={`${selected?.patient?.firstName} ${selected?.patient?.lastName}`} />
              <InfoRow label="Items" value={`${selected?.items?.length} medicines`} />
            </div>
            <label style={{ display:'block', color:'#374151', fontSize:12, fontWeight:600, marginBottom:5 }}>Verified by (Pharmacist) *</label>
            <input autoFocus value={verifiedBy} onChange={e => setVerifiedBy(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && verifiedBy.trim() && confirmVerify()}
              placeholder="Enter your name…"
              style={{ width:'100%', border:'1px solid #e2e8f0', borderRadius:8, padding:'10px 12px', fontSize:13, outline:'none', boxSizing:'border-box', background:'#f8fafc', marginBottom:16 }} />
            <div style={{ display:'flex', gap:10, justifyContent:'flex-end' }}>
              <button onClick={() => setVerifyModal(false)} style={{ background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'9px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:600 }}>Cancel</button>
              <button onClick={confirmVerify} disabled={verifying || !verifiedBy.trim()}
                style={{ background: verifying || !verifiedBy.trim() ? '#e2e8f0' : '#1e3a5f', border:'none', color: verifying || !verifiedBy.trim() ? '#94a3b8' : '#fff', padding:'9px 22px', borderRadius:7, cursor: verifying || !verifiedBy.trim() ? 'not-allowed' : 'pointer', fontSize:13, fontWeight:700, display:'flex', alignItems:'center', gap:6 }}>
                {verifying ? 'Verifying…' : <><Check size={14} /> Confirm Verify</>}
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* ── Dispense Modal ── */}
    {dispenseModal && (
      <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center' }}>
        <div style={{ background:'#fff', borderRadius:14, width:560, maxHeight:'80vh', boxShadow:'0 20px 60px rgba(0,0,0,0.2)', overflow:'hidden', display:'flex', flexDirection:'column' }}>
          <div style={{ background:'#1e3a5f', padding:'16px 22px', display:'flex', alignItems:'center', gap:12, flexShrink:0 }}>
            <div style={{ width:34, height:34, borderRadius:'50%', background:'rgba(255,255,255,0.15)', display:'flex', alignItems:'center', justifyContent:'center' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round"><polyline points="20,6 9,17 4,12"/></svg>
            </div>
            <div>
              <div style={{ color:'#fff', fontWeight:700, fontSize:14 }}>Dispense Medicines</div>
              <div style={{ color:'#bfdbfe', fontSize:12 }}>Set quantities and confirm dispensing — stock will be deducted</div>
            </div>
          </div>
          <div style={{ overflowY:'auto', padding:'16px 22px', flex:1 }}>
            {selected?.items?.map(item => (
              <div key={item.id} style={{ border:'1px solid #e2e8f0', borderRadius:8, padding:12, marginBottom:10 }}>
                <div style={{ fontWeight:700, fontSize:13, marginBottom:8 }}>{item.medicineName}</div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
                  <div>
                    <label style={lbl}>Quantity to Dispense</label>
                    <input style={inp} type="number" min="0" max={item.medicine?.stock || 999}
                      value={dispenseQtys[item.id] ?? item.quantityPrescribed ?? 1}
                      onChange={e => setDispenseQtys(q => ({ ...q, [item.id]: e.target.value }))} />
                    {item.medicine && <div style={{ color:'#64748b', fontSize:11, marginTop:2 }}>Available: {item.medicine.stock}</div>}
                  </div>
                  <div>
                    <label style={lbl}>Batch Number</label>
                    <input style={inp} value={dispenseBatches[item.id] ?? (item.medicine?.batchNumber || '')}
                      onChange={e => setDispenseBatches(b => ({ ...b, [item.id]: e.target.value }))} />
                  </div>
                </div>
              </div>
            ))}
            <div style={{ marginTop:6 }}>
              <label style={lbl}>Dispensed by (Pharmacist) *</label>
              <input style={inp} value={dispensedBy} onChange={e => setDispensedBy(e.target.value)} placeholder="Pharmacist name…" />
            </div>
          </div>
          <div style={{ padding:'12px 22px', borderTop:'1px solid #e2e8f0', display:'flex', gap:10, justifyContent:'flex-end', flexShrink:0 }}>
            <button onClick={() => setDispenseModal(false)} style={{ background:'#f1f5f9', border:'1px solid #e2e8f0', color:'#374151', padding:'9px 18px', borderRadius:7, cursor:'pointer', fontSize:13, fontWeight:600 }}>Cancel</button>
            <button onClick={confirmDispense} disabled={saving || !dispensedBy.trim()}
              style={{ background: saving || !dispensedBy.trim() ? '#e2e8f0' : '#1e3a5f', border:'none', color: saving || !dispensedBy.trim() ? '#94a3b8' : '#fff', padding:'9px 22px', borderRadius:7, cursor: saving || !dispensedBy.trim() ? 'not-allowed' : 'pointer', fontSize:13, fontWeight:700, display:'flex', alignItems:'center', gap:6 }}>
              {saving ? 'Dispensing…' : <><Check size={14} /> Confirm Dispense</>}
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}

// ── Shared helpers ─────────────────────────────────────────────────────────────
function InfoRow({ label, value }) {
  return (
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6, gap:8 }}>
      <span style={{ color:'#94a3b8', fontSize:11, flexShrink:0 }}>{label}</span>
      <span style={{ color:'#1e293b', fontSize:12, fontWeight:500, textAlign:'right' }}>{value || '—'}</span>
    </div>
  );
}

function SectionHead({ icon, title, sub }) {
  return (
    <div style={{ marginBottom:18, paddingBottom:12, borderBottom:'1px solid #e2e8f0' }}>
      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
        <span style={{ color:'#1e3a5f', display:'flex', alignItems:'center' }}>{icon}</span>
        <div>
          <div style={{ color:'#0f172a', fontSize:17, fontWeight:700 }}>{title}</div>
          {sub && <div style={{ color:'#64748b', fontSize:12, marginTop:1 }}>{sub}</div>}
        </div>
      </div>
    </div>
  );
}

function InfoBox({ children, color = '#1e3a5f' }) {
  return (
    <div style={{ background:color+'18', border:`1px solid ${color}44`, borderRadius:8, padding:'10px 14px', marginBottom:16, color, fontSize:13 }}>
      {children}
    </div>
  );
}

function DropDown({ children }) {
  return (
    <div style={{ position:'absolute', top:'100%', left:0, right:0, zIndex:999, background:'#fff', border:'1px solid #e2e8f0', borderRadius:8, boxShadow:'0 8px 24px rgba(0,0,0,0.08)', maxHeight:200, overflowY:'auto' }}>
      {children}
    </div>
  );
}

function DropItem({ children, onMouseDown }) {
  return (
    <div onMouseDown={onMouseDown} style={{ padding:'9px 12px', cursor:'pointer', borderBottom:'1px solid #f1f5f9' }}
      onMouseEnter={e => e.currentTarget.style.background='#f8fafc'}
      onMouseLeave={e => e.currentTarget.style.background='transparent'}>
      {children}
    </div>
  );
}

const lbl = { display:'block', color:'#374151', fontSize:12, fontWeight:500, marginBottom:4 };
const inp = { width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:7, padding:'8px 10px', color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' };
