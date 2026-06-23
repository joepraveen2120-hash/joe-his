import { useEffect, useState } from 'react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import FilterPanel from '../../components/common/FilterPanel';

const spinKeyframes = `@keyframes aiSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`;

const DOSAGE_FORMS = ['Tablet','Capsule','Syrup','Injection','Cream','Ointment','Drops','Inhaler','Patch','Suppository','Powder','Gel','Lotion','Suspension'];
const CATEGORIES  = ['Antibiotic','Analgesic','Antifungal','Antiviral','Antidiabetic','Antihypertensive','Antihistamine','Vitamin','Supplement','Vaccine','Contraceptive','Psychotropic','Cardiovascular','Gastrointestinal','Respiratory','Other'];

const s = {
  page: { padding: 24 },
  header: { display:'flex', alignItems:'center', gap:16, marginBottom: 20 },
  title: { color:'#0f172a', fontSize: 22, fontWeight: 700, margin: 0 },
  btnPrimary: { background:'#1d4ed8', color:'#fff', border:'none', borderRadius: 8, padding:'8px 18px', fontSize: 14, fontWeight: 600, cursor:'pointer' },
  card: { background:'#ffffff', borderRadius: 12, padding: 24, marginBottom: 20, border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  sectionTitle: { color:'#1d4ed8', fontSize: 13, fontWeight: 700, textTransform:'uppercase', letterSpacing: 1, marginBottom: 14 },
  grid2: { display:'grid', gridTemplateColumns:'1fr 1fr', gap: 14 },
  grid3: { display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap: 14 },
  grid4: { display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap: 14 },
  field: { display:'flex', flexDirection:'column', gap: 4 },
  label: { color:'#64748b', fontSize: 12, fontWeight: 500 },
  input: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius: 6, padding:'8px 10px', color:'#0f172a', fontSize: 14, outline:'none' },
  select: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius: 6, padding:'8px 10px', color:'#0f172a', fontSize: 14, outline:'none' },
  actions: { display:'flex', gap: 10, marginTop: 20, justifyContent:'flex-end' },
  btnSecondary: { background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius: 6, padding:'8px 18px', fontSize: 14, cursor:'pointer' },
  table: { width:'100%', borderCollapse:'collapse' },
  th: { textAlign:'left', color:'#374151', fontSize: 11, fontWeight: 600, padding:'10px 12px', borderBottom:'1px solid #e2e8f0', textTransform:'uppercase', background:'#f8fafc' },
  td: { color:'#1e293b', fontSize: 13, padding:'12px 12px', borderBottom:'1px solid #e2e8f0' },
  badge: (s) => ({ display:'inline-block', padding:'2px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600,
    background: s==='ACTIVE' ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
    color:       s==='ACTIVE' ? '#059669' : '#dc2626' }),
  stockBadge: (qty) => ({ display:'inline-block', padding:'2px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600,
    background: qty > 50 ? 'rgba(16,185,129,0.12)' : qty > 10 ? 'rgba(245,158,11,0.12)' : 'rgba(239,68,68,0.12)',
    color:       qty > 50 ? '#059669' : qty > 10 ? '#d97706' : '#dc2626' }),
  searchRow: { display:'flex', gap: 10, marginBottom: 16 },
  searchInput: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius: 6, padding:'8px 12px', color:'#0f172a', fontSize: 14, outline:'none', flex: 1 },
  filterSelect: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius: 6, padding:'8px 12px', color:'#0f172a', fontSize: 14, outline:'none' },
  actionBtn: { background:'transparent', color:'#1d4ed8', border:'none', fontSize: 13, cursor:'pointer', padding:'2px 8px' },
  error: { color:'#dc2626', fontSize: 13, marginTop: 8 },
};

const emptyForm = {
  medicineCode:'', medicineName:'', genericName:'', category:'',
  strength:'', dosageForm:'', manufacturer:'', batchNumber:'',
  expiryDate:'', stock:'', reorderLevel:'', unitPrice:'', sellingPrice:'',
  location:'', status:'ACTIVE'
};

export default function Pharmacy() {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('PHARMACY_CREATE');
  const canEdit   = hasPermission('PHARMACY_EDIT');

  const [medicines, setMedicines]   = useState([]);
  const [showForm, setShowForm]     = useState(false);
  const [form, setForm]             = useState(emptyForm);
  const [editId, setEditId]         = useState(null);
  const [search, setSearch]         = useState('');
  const [filterStatus, setFilter]   = useState('ALL');
  const [filterForm, setFilterForm] = useState('ALL');
  const [error, setError]           = useState('');
  const [saving, setSaving]         = useState(false);
  const [aiResult, setAiResult]     = useState(null);
  const [aiLoading, setAiLoading]   = useState(false);
  const [aiError, setAiError]       = useState('');

  useEffect(() => { load(); }, []);

  async function load() {
    try { setMedicines((await api.get('/medicines')).data); } catch {}
  }

  function openNew() {
    if (!canCreate) return;
    setForm(emptyForm); setEditId(null); setError(''); setAiResult(null); setAiError(''); setShowForm(true);
  }

  function openEdit(m) {
    setForm({
      medicineCode: m.medicineCode || '',
      medicineName: m.medicineName || '',
      genericName:  m.genericName  || '',
      category:     m.category     || '',
      strength:     m.strength     || '',
      dosageForm:   m.dosageForm   || '',
      manufacturer: m.manufacturer || '',
      batchNumber:  m.batchNumber  || '',
      expiryDate:   m.expiryDate   || '',
      stock:        m.stock        ?? '',
      reorderLevel: m.reorderLevel ?? '',
      unitPrice:    m.unitPrice    ?? '',
      sellingPrice: m.sellingPrice ?? '',
      location:     m.location     || '',
      status:       m.status       || 'ACTIVE',
    });
    setEditId(m.id); setError(''); setAiResult(null); setAiError(''); setShowForm(true);
  }

  function set(field, val) { setForm(f => ({ ...f, [field]: val })); }

  async function fetchDrugInfo() {
    const drugName = (form.medicineName || form.genericName || '').trim();
    if (!drugName) return;
    setAiLoading(true); setAiError(''); setAiResult(null);
    try {
      const prompt = `You are a clinical pharmacist. Provide drug information for: "${drugName}"${form.genericName ? ` (generic: ${form.genericName})` : ''}.
Return ONLY valid JSON matching this exact schema, no extra text:
{
  "drugClass": "Pharmacological class of the drug",
  "standardDosageForms": ["Tablet", "Capsule"],
  "commonInteractions": ["Drug A — risk description", "Drug B — risk description"],
  "storageRequirements": "Storage temperature and conditions",
  "commonSideEffects": ["Side effect 1", "Side effect 2", "Side effect 3"],
  "isControlledSubstance": false,
  "controlledSchedule": "Schedule H / Schedule X / OTC / null",
  "suggestedReorderLevel": 50,
  "clinicalNotes": "Any important clinical pharmacology notes"
}`;
      const res = await api.post('/ai/suggest', { prompt });
      const text = res.data?.text || '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('Invalid AI response format');
      const parsed = JSON.parse(jsonMatch[0]);
      setAiResult(parsed);
    } catch (e) {
      setAiError(e.message === 'Invalid AI response format' ? 'AI returned an unexpected format. Please try again.' : 'Failed to get AI drug info. Please try again.');
    } finally {
      setAiLoading(false);
    }
  }

  async function save() {
    if (!form.medicineCode.trim()) return setError('Medicine Code is required');
    if (!form.medicineName.trim()) return setError('Medicine Name is required');
    setSaving(true); setError('');
    try {
      const payload = { ...form, stock: form.stock === '' ? 0 : Number(form.stock),
        unitPrice: form.unitPrice === '' ? 0 : Number(form.unitPrice),
        sellingPrice: form.sellingPrice === '' ? 0 : Number(form.sellingPrice),
        reorderLevel: form.reorderLevel === '' ? 0 : Number(form.reorderLevel) };
      if (editId) await api.put(`/medicines/${editId}`, payload);
      else        await api.post('/medicines', payload);
      setShowForm(false); load();
    } catch (e) {
      setError(e.response?.data || 'Failed to save medicine');
    } finally { setSaving(false); }
  }

  const filtered = medicines.filter(m => {
    const matchSearch = !search || m.medicineName?.toLowerCase().includes(search.toLowerCase())
      || m.medicineCode?.toLowerCase().includes(search.toLowerCase())
      || m.genericName?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === 'ALL' || m.status === filterStatus;
    const matchForm   = filterForm   === 'ALL' || m.dosageForm === filterForm;
    return matchSearch && matchStatus && matchForm;
  });

  const totalStock = medicines.reduce((s, m) => s + (m.stock || 0), 0);
  const lowStock   = medicines.filter(m => m.stock <= (m.reorderLevel || 10)).length;
  const expired    = medicines.filter(m => m.expiryDate && new Date(m.expiryDate) < new Date()).length;
  const active     = medicines.filter(m => m.status === 'ACTIVE').length;

  return (
    <div style={s.page}>
      <div style={s.header}>
        <div style={{ flexShrink:0 }}>
          <h2 style={s.title}>Pharmacy Master</h2>
          <p style={{ color:'#64748b', fontSize:13, margin:0 }}>Medicine inventory & dispensing</p>
        </div>
        <div style={{ position:'relative', flex:'1 1 0', maxWidth:340, minWidth:180 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round"
            style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', pointerEvents:'none' }}>
            <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
          </svg>
          <input
            placeholder="Search prescriptions, patients, drugs…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0',
                     borderRadius:8, padding:'8px 12px 8px 32px',
                     color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' }}
          />
        </div>
        <div style={{ display:'flex', gap:10, alignItems:'center', marginLeft:'auto' }}>
          <FilterPanel
            filters={{ search, status: filterStatus, form: filterForm }}
            onApply={f => {
              setSearch(f.search || '');
              setFilter(f.status || 'ALL');
              setFilterForm(f.form || 'ALL');
            }}
            onReset={() => {
              setSearch(''); setFilter('ALL'); setFilterForm('ALL');
            }}
            statusOptions={[
              { value: 'ACTIVE', label: 'Active' },
              { value: 'INACTIVE', label: 'Inactive' },
              { value: 'DISCONTINUED', label: 'Discontinued' },
            ]}
          />
          {canCreate && <button style={s.btnPrimary} onClick={openNew}>+ Add Medicine</button>}
        </div>
      </div>

      {/* Stats */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap: 14, marginBottom: 20 }}>
        {[
          { label:'Total Medicines', value: medicines.length, color:'#3b82f6' },
          { label:'Active',          value: active,           color:'#10b981' },
          { label:'Low Stock',       value: lowStock,         color:'#f59e0b' },
          { label:'Expired',         value: expired,          color:'#ef4444' },
        ].map(stat => (
          <div key={stat.label} style={{ background:'#ffffff', borderRadius: 10, padding: 16, border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
            <div style={{ color:'#64748b', fontSize: 12, marginBottom: 4 }}>{stat.label}</div>
            <div style={{ color: stat.color, fontSize: 26, fontWeight: 700 }}>{stat.value}</div>
          </div>
        ))}
      </div>

      {/* Form */}
      {showForm && (
        <div style={s.card}>
          <div style={s.sectionTitle}>{editId ? 'Edit Medicine' : 'Add New Medicine'}</div>

          {/* Identification */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ color:'#64748b', fontSize: 12, fontWeight: 600, marginBottom: 10 }}>Identification</div>
            <div style={s.grid4}>
              <div style={s.field}>
                <label style={s.label}>Medicine Code *</label>
                <input style={s.input} value={form.medicineCode} disabled={!!editId}
                  onChange={e => set('medicineCode', e.target.value.toUpperCase())}
                  placeholder="e.g. MED001" />
              </div>
              <div style={s.field}>
                <label style={s.label}>Medicine Name *</label>
                <input style={s.input} value={form.medicineName}
                  onChange={e => set('medicineName', e.target.value)} placeholder="Brand name" />
              </div>
              <div style={s.field}>
                <label style={s.label}>Generic Name</label>
                <input style={s.input} value={form.genericName}
                  onChange={e => set('genericName', e.target.value)} placeholder="Generic / INN name" />
              </div>
              <div style={s.field}>
                <label style={s.label}>Category</label>
                <select style={s.select} value={form.category} onChange={e => set('category', e.target.value)}>
                  <option value="">Select Category</option>
                  {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
            </div>
          </div>

          {/* Drug Details */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ display:'flex', alignItems:'center', gap: 10, marginBottom: 10 }}>
              <div style={{ color:'#64748b', fontSize: 12, fontWeight: 600 }}>Drug Details</div>
              <button
                type="button"
                onClick={fetchDrugInfo}
                disabled={aiLoading || (!form.medicineName && !form.genericName)}
                style={{
                  background: (aiLoading || (!form.medicineName && !form.genericName)) ? '#e2e8f0' : '#1d4ed8',
                  color: (aiLoading || (!form.medicineName && !form.genericName)) ? '#94a3b8' : '#fff',
                  border: 'none', borderRadius: 6, padding: '4px 12px',
                  fontSize: 12, fontWeight: 600, cursor: (aiLoading || (!form.medicineName && !form.genericName)) ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', gap: 5,
                }}
              >
                {aiLoading ? (
                  <>
                    <span style={{ width: 10, height: 10, border: '2px solid #fff', borderTopColor: 'transparent', borderRadius: '50%', display: 'inline-block', animation: 'aiSpin 0.7s linear infinite' }} />
                    Fetching...
                  </>
                ) : (
                  <>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
                    </svg>
                    AI Drug Info
                  </>
                )}
              </button>
            </div>
            <div style={s.grid3}>
              <div style={s.field}>
                <label style={s.label}>Strength</label>
                <input style={s.input} value={form.strength}
                  onChange={e => set('strength', e.target.value)} placeholder="e.g. 500mg, 10mg/5ml" />
              </div>
              <div style={s.field}>
                <label style={s.label}>Dosage Form</label>
                <select style={s.select} value={form.dosageForm} onChange={e => set('dosageForm', e.target.value)}>
                  <option value="">Select Form</option>
                  {DOSAGE_FORMS.map(f => <option key={f}>{f}</option>)}
                </select>
              </div>
              <div style={s.field}>
                <label style={s.label}>Manufacturer</label>
                <input style={s.input} value={form.manufacturer}
                  onChange={e => set('manufacturer', e.target.value)} placeholder="Manufacturer name" />
              </div>
            </div>
          </div>

          {/* Batch & Expiry */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ color:'#64748b', fontSize: 12, fontWeight: 600, marginBottom: 10 }}>Batch & Expiry</div>
            <div style={s.grid3}>
              <div style={s.field}>
                <label style={s.label}>Batch Number</label>
                <input style={s.input} value={form.batchNumber}
                  onChange={e => set('batchNumber', e.target.value)} placeholder="Batch / Lot number" />
              </div>
              <div style={s.field}>
                <label style={s.label}>Expiry Date</label>
                <input style={s.input} type="date" value={form.expiryDate}
                  onChange={e => set('expiryDate', e.target.value)} />
              </div>
              <div style={s.field}>
                <label style={s.label}>Storage Location</label>
                <input style={s.input} value={form.location}
                  onChange={e => set('location', e.target.value)} placeholder="e.g. Shelf A3, Refrigerator 2" />
              </div>
            </div>
          </div>

          {/* Stock & Pricing */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ color:'#64748b', fontSize: 12, fontWeight: 600, marginBottom: 10 }}>Stock & Pricing</div>
            <div style={s.grid4}>
              <div style={s.field}>
                <label style={s.label}>Current Stock (Units)</label>
                <input style={s.input} type="number" min="0" value={form.stock}
                  onChange={e => set('stock', e.target.value)} placeholder="0" />
              </div>
              <div style={s.field}>
                <label style={s.label}>Reorder Level</label>
                <input style={s.input} type="number" min="0" value={form.reorderLevel}
                  onChange={e => set('reorderLevel', e.target.value)} placeholder="Minimum stock alert" />
              </div>
              <div style={s.field}>
                <label style={s.label}>Unit / Purchase Price</label>
                <input style={s.input} type="number" min="0" step="0.01" value={form.unitPrice}
                  onChange={e => set('unitPrice', e.target.value)} placeholder="0.00" />
              </div>
              <div style={s.field}>
                <label style={s.label}>Selling Price</label>
                <input style={s.input} type="number" min="0" step="0.01" value={form.sellingPrice}
                  onChange={e => set('sellingPrice', e.target.value)} placeholder="0.00" />
              </div>
            </div>
          </div>

          {/* Status */}
          <div style={s.grid2}>
            <div style={s.field}>
              <label style={s.label}>Status</label>
              <select style={s.select} value={form.status} onChange={e => set('status', e.target.value)}>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="DISCONTINUED">Discontinued</option>
              </select>
            </div>
          </div>

          {/* AI Drug Info Panel */}
          <style>{spinKeyframes}</style>
          {aiError && (
            <div style={{ background:'#fef2f2', border:'1px solid #fecaca', borderRadius: 8, padding:'10px 14px', marginBottom: 12, color:'#dc2626', fontSize: 13 }}>
              {aiError}
            </div>
          )}
          {aiResult && (
            <div style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius: 10, padding: 16, marginBottom: 16 }}>
              {/* Header row: drug class + controlled substance */}
              <div style={{ display:'flex', alignItems:'center', gap: 10, flexWrap:'wrap', marginBottom: 12 }}>
                <span style={{ background:'#dbeafe', color:'#1d4ed8', borderRadius: 20, padding:'3px 12px', fontSize: 12, fontWeight: 700 }}>
                  {aiResult.drugClass || 'Unknown Class'}
                </span>
                {aiResult.isControlledSubstance && (
                  <span style={{ background:'rgba(239,68,68,0.12)', color:'#dc2626', borderRadius: 20, padding:'3px 12px', fontSize: 12, fontWeight: 700, display:'flex', alignItems:'center', gap: 4 }}>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
                    </svg>
                    Controlled — {aiResult.controlledSchedule || 'Restricted'}
                  </span>
                )}
                {!aiResult.isControlledSubstance && (
                  <span style={{ background:'rgba(16,185,129,0.1)', color:'#059669', borderRadius: 20, padding:'3px 12px', fontSize: 12, fontWeight: 600 }}>
                    {aiResult.controlledSchedule && aiResult.controlledSchedule !== 'null' ? aiResult.controlledSchedule : 'Non-controlled'}
                  </span>
                )}
                <span style={{ marginLeft:'auto', color:'#64748b', fontSize: 11, fontStyle:'italic' }}>AI-generated — verify before use</span>
              </div>

              {/* Two-column body */}
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap: 14 }}>
                {/* Left column */}
                <div style={{ display:'flex', flexDirection:'column', gap: 10 }}>
                  {/* Dosage forms */}
                  {aiResult.standardDosageForms?.length > 0 && (
                    <div>
                      <div style={{ color:'#1d4ed8', fontSize: 11, fontWeight: 700, textTransform:'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Dosage Forms</div>
                      <div style={{ display:'flex', flexWrap:'wrap', gap: 5 }}>
                        {aiResult.standardDosageForms.map((f, i) => (
                          <span key={i} style={{ background:'#dbeafe', color:'#1d4ed8', borderRadius: 4, padding:'2px 8px', fontSize: 12 }}>{f}</span>
                        ))}
                      </div>
                      {!form.dosageForm && aiResult.standardDosageForms.length > 0 && (
                        <div style={{ marginTop: 5, display:'flex', alignItems:'center', gap: 6 }}>
                          <span style={{ color:'#64748b', fontSize: 11 }}>Suggested: <strong>{aiResult.standardDosageForms[0]}</strong></span>
                          <button
                            type="button"
                            onClick={() => set('dosageForm', aiResult.standardDosageForms[0])}
                            style={{ background:'#1d4ed8', color:'#fff', border:'none', borderRadius: 4, padding:'1px 8px', fontSize: 11, fontWeight: 600, cursor:'pointer' }}
                          >Apply</button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Storage */}
                  {aiResult.storageRequirements && (
                    <div>
                      <div style={{ color:'#1d4ed8', fontSize: 11, fontWeight: 700, textTransform:'uppercase', letterSpacing: 0.8, marginBottom: 4 }}>Storage</div>
                      <div style={{ color:'#1e293b', fontSize: 12 }}>{aiResult.storageRequirements}</div>
                    </div>
                  )}

                  {/* Side effects */}
                  {aiResult.commonSideEffects?.length > 0 && (
                    <div>
                      <div style={{ color:'#1d4ed8', fontSize: 11, fontWeight: 700, textTransform:'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Common Side Effects</div>
                      <ul style={{ margin: 0, paddingLeft: 16, color:'#374151', fontSize: 12 }}>
                        {aiResult.commonSideEffects.map((e, i) => <li key={i}>{e}</li>)}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Right column */}
                <div style={{ display:'flex', flexDirection:'column', gap: 10 }}>
                  {/* Drug interactions */}
                  {aiResult.commonInteractions?.length > 0 && (
                    <div>
                      <div style={{ color:'#1d4ed8', fontSize: 11, fontWeight: 700, textTransform:'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Drug Interactions</div>
                      <ul style={{ margin: 0, paddingLeft: 16, color:'#374151', fontSize: 12 }}>
                        {aiResult.commonInteractions.map((i, idx) => <li key={idx}>{i}</li>)}
                      </ul>
                    </div>
                  )}

                  {/* Clinical notes */}
                  {aiResult.clinicalNotes && (
                    <div>
                      <div style={{ color:'#1d4ed8', fontSize: 11, fontWeight: 700, textTransform:'uppercase', letterSpacing: 0.8, marginBottom: 4 }}>Clinical Notes</div>
                      <div style={{ color:'#374151', fontSize: 12 }}>{aiResult.clinicalNotes}</div>
                    </div>
                  )}

                  {/* Suggested reorder level */}
                  {aiResult.suggestedReorderLevel != null && (
                    <div style={{ marginTop:'auto' }}>
                      <div style={{ color:'#1d4ed8', fontSize: 11, fontWeight: 700, textTransform:'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Suggested Reorder Level</div>
                      <div style={{ display:'flex', alignItems:'center', gap: 8 }}>
                        <span style={{ background:'#dbeafe', color:'#1d4ed8', borderRadius: 20, padding:'3px 14px', fontSize: 13, fontWeight: 700 }}>
                          {aiResult.suggestedReorderLevel} units
                        </span>
                        <button
                          type="button"
                          onClick={() => set('reorderLevel', String(aiResult.suggestedReorderLevel))}
                          style={{ background:'#1d4ed8', color:'#fff', border:'none', borderRadius: 6, padding:'4px 12px', fontSize: 12, fontWeight: 600, cursor:'pointer' }}
                        >Apply</button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {error && <div style={s.error}>{error}</div>}
          <div style={s.actions}>
            <button style={s.btnSecondary} onClick={() => setShowForm(false)}>Cancel</button>
            <button style={s.btnPrimary} onClick={save} disabled={saving}>
              {saving ? 'Saving...' : editId ? 'Update Medicine' : 'Save Medicine'}
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div style={s.card}>
        <table style={s.table}>
          <thead>
            <tr>
              <th style={s.th}>Code</th>
              <th style={s.th}>Medicine Name</th>
              <th style={s.th}>Generic Name</th>
              <th style={s.th}>Strength / Form</th>
              <th style={s.th}>Batch</th>
              <th style={s.th}>Expiry</th>
              <th style={s.th}>Stock</th>
              <th style={s.th}>Selling Price</th>
              <th style={s.th}>Status</th>
              <th style={s.th}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={10} style={{ ...s.td, textAlign:'center', color:'#64748b' }}>No medicines found</td></tr>
            ) : filtered.map(m => {
              const isExpired = m.expiryDate && new Date(m.expiryDate) < new Date();
              return (
                <tr key={m.id}>
                  <td style={s.td}><span style={{ fontFamily:'monospace', color:'#1d4ed8' }}>{m.medicineCode}</span></td>
                  <td style={s.td}><div style={{ fontWeight: 600 }}>{m.medicineName}</div><div style={{ color:'#64748b', fontSize: 12 }}>{m.category}</div></td>
                  <td style={s.td}>{m.genericName || '—'}</td>
                  <td style={s.td}>{[m.strength, m.dosageForm].filter(Boolean).join(' / ') || '—'}</td>
                  <td style={s.td}>{m.batchNumber || '—'}</td>
                  <td style={s.td}>
                    <span style={{ color: isExpired ? '#dc2626' : '#1e293b' }}>
                      {m.expiryDate ? new Date(m.expiryDate).toLocaleDateString() : '—'}
                      {isExpired && <span style={{ color:'#f87171', fontSize: 11, marginLeft: 4 }}>(Expired)</span>}
                    </span>
                  </td>
                  <td style={s.td}><span style={s.stockBadge(m.stock || 0)}>{m.stock || 0}</span></td>
                  <td style={s.td}>{m.sellingPrice ? `₹${Number(m.sellingPrice).toFixed(2)}` : '—'}</td>
                  <td style={s.td}><span style={s.badge(m.status)}>{m.status}</span></td>
                  <td style={s.td}>
                    {canEdit && <button style={s.actionBtn} onClick={() => openEdit(m)}>Edit</button>}
                    {canEdit && (
                      <button style={{ ...s.actionBtn, color: m.status==='ACTIVE'?'#f87171':'#10b981' }}
                        onClick={async () => {
                          await api.put(`/medicines/${m.id}`, { ...m, status: m.status==='ACTIVE'?'INACTIVE':'ACTIVE' });
                          load();
                        }}>{m.status==='ACTIVE'?'Deactivate':'Activate'}</button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
