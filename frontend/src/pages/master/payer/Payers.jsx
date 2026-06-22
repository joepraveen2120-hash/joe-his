import { useEffect, useState } from 'react';
import api from '../../../utils/api';
import { phoneError, normalizePhone } from '../../../utils/validation';

const onlyDigits = (v) => v.replace(/\D/g, '').slice(0, 10);

const PAYER_TYPES = ['CASH','INSURANCE','CORPORATE','GOVERNMENT','NGO'];

const s = {
  page: { padding: 24 },
  header: { display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: 20 },
  title: { color:'#0f172a', fontSize: 22, fontWeight: 700, margin: 0 },
  btnPrimary: { background:'#1d4ed8', color:'#fff', border:'none', borderRadius: 8, padding:'8px 18px', fontSize: 14, fontWeight: 600, cursor:'pointer' },
  card: { background:'#ffffff', borderRadius: 12, padding: 24, marginBottom: 20, border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  sectionLabel: { color:'#64748b', fontSize: 12, fontWeight: 600, marginBottom: 10 },
  grid2: { display:'grid', gridTemplateColumns:'1fr 1fr', gap: 14 },
  grid3: { display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap: 14 },
  grid4: { display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap: 14 },
  field: { display:'flex', flexDirection:'column', gap: 4 },
  label: { color:'#64748b', fontSize: 12, fontWeight: 500 },
  input: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius: 6, padding:'8px 10px', color:'#0f172a', fontSize: 14, outline:'none' },
  select: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius: 6, padding:'8px 10px', color:'#0f172a', fontSize: 14, outline:'none' },
  textarea: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius: 6, padding:'8px 10px', color:'#0f172a', fontSize: 14, outline:'none', resize:'vertical', minHeight: 70 },
  actions: { display:'flex', gap: 10, marginTop: 20, justifyContent:'flex-end' },
  btnSecondary: { background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius: 6, padding:'8px 18px', fontSize: 14, cursor:'pointer' },
  table: { width:'100%', borderCollapse:'collapse' },
  th: { textAlign:'left', color:'#374151', fontSize: 11, fontWeight: 600, padding:'10px 12px', borderBottom:'1px solid #e2e8f0', textTransform:'uppercase', background:'#f8fafc' },
  td: { color:'#1e293b', fontSize: 13, padding:'12px 12px', borderBottom:'1px solid #e2e8f0' },
  badge: (status) => ({ display:'inline-block', padding:'2px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600,
    background: status==='ACTIVE'?'rgba(16,185,129,0.12)':'rgba(239,68,68,0.12)', color: status==='ACTIVE'?'#059669':'#dc2626' }),
  typeBadge: { display:'inline-block', padding:'2px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600, background:'rgba(29,78,216,0.1)', color:'#1d4ed8' },
  searchInput: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius: 6, padding:'8px 12px', color:'#0f172a', fontSize: 14, outline:'none', flex: 1 },
  actionBtn: { background:'transparent', color:'#1d4ed8', border:'none', fontSize: 13, cursor:'pointer', padding:'2px 8px' },
  error: { color:'#dc2626', fontSize: 13, marginTop: 8 },
  divider: { borderTop:'1px solid #e2e8f0', marginBottom: 16, marginTop: 4 },
};

const empty = {
  payerCode:'', payerName:'', payerType:'', address:'', phone:'', email:'',
  contactPerson:'', contactPhone:'', discountPercent:'', creditLimit:'', notes:'', status:'ACTIVE'
};

export default function Payers() {
  const [payers, setPayers]   = useState([]);
  const [showForm, setShow]   = useState(false);
  const [form, setForm]       = useState(empty);
  const [editId, setEditId]   = useState(null);
  const [search, setSearch]   = useState('');
  const [filter, setFilter]   = useState('ALL');
  const [error, setError]     = useState('');
  const [saving, setSaving]   = useState(false);

  useEffect(() => { load(); }, []);

  async function load() {
    try { setPayers((await api.get('/payers')).data); } catch {}
  }

  function openNew()  { setForm(empty); setEditId(null); setError(''); setShow(true); }
  function openEdit(p) {
    setForm({
      payerCode: p.payerCode||'', payerName: p.payerName||'', payerType: p.payerType||'',
      address: p.address||'', phone: p.phone||'', email: p.email||'',
      contactPerson: p.contactPerson||'', contactPhone: p.contactPhone||'',
      discountPercent: p.discountPercent??'', creditLimit: p.creditLimit??'',
      notes: p.notes||'', status: p.status||'ACTIVE',
    });
    setEditId(p.id); setError(''); setShow(true);
  }

  function set(f, v) { setForm(x => ({ ...x, [f]: v })); }

  async function save() {
    if (!form.payerCode.trim()) return setError('Payer Code is required');
    if (!form.payerName.trim()) return setError('Payer Name is required');
    if (!form.payerType)        return setError('Payer Type is required');
    setSaving(true); setError('');
    try {
      const payload = { ...form,
        discountPercent: form.discountPercent === '' ? null : Number(form.discountPercent),
        creditLimit:     form.creditLimit     === '' ? null : Number(form.creditLimit) };
      if (editId) await api.put(`/payers/${editId}`, payload);
      else        await api.post('/payers', payload);
      setShow(false); load();
    } catch (e) { setError(e.response?.data || 'Failed to save'); }
    finally { setSaving(false); }
  }

  const filtered = payers.filter(p => {
    const ms = !search || p.payerName?.toLowerCase().includes(search.toLowerCase()) || p.payerCode?.toLowerCase().includes(search.toLowerCase());
    const mf = filter === 'ALL' || p.status === filter;
    return ms && mf;
  });

  return (
    <div style={s.page}>
      <div style={s.header}>
        <h2 style={s.title}>Payers Master</h2>
        <button style={s.btnPrimary} onClick={openNew}>+ Add Payer</button>
      </div>

      {/* Stats */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap: 14, marginBottom: 20 }}>
        {PAYER_TYPES.map(t => (
          <div key={t} style={{ background:'#ffffff', borderRadius: 10, padding: 14, border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
            <div style={{ color:'#64748b', fontSize: 11, marginBottom: 4 }}>{t}</div>
            <div style={{ color:'#1d4ed8', fontSize: 22, fontWeight: 700 }}>{payers.filter(p=>p.payerType===t).length}</div>
          </div>
        ))}
      </div>

      {showForm && (
        <div style={s.card}>
          <div style={{ color:'#1d4ed8', fontSize: 13, fontWeight: 700, textTransform:'uppercase', letterSpacing: 1, marginBottom: 14 }}>
            {editId ? 'Edit Payer' : 'Add New Payer'}
          </div>

          <div style={s.sectionLabel}>Basic Information</div>
          <div style={{ ...s.grid4, marginBottom: 14 }}>
            <div style={s.field}>
              <label style={s.label}>Payer Code *</label>
              <input style={s.input} value={form.payerCode} disabled={!!editId}
                onChange={e => set('payerCode', e.target.value.toUpperCase())} placeholder="e.g. PAY001" />
            </div>
            <div style={s.field}>
              <label style={s.label}>Payer Name *</label>
              <input style={s.input} value={form.payerName}
                onChange={e => set('payerName', e.target.value)} placeholder="Organization / Company name" />
            </div>
            <div style={s.field}>
              <label style={s.label}>Payer Type *</label>
              <select style={s.select} value={form.payerType} onChange={e => set('payerType', e.target.value)}>
                <option value="">Select Type</option>
                {PAYER_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div style={s.field}>
              <label style={s.label}>Status</label>
              <select style={s.select} value={form.status} onChange={e => set('status', e.target.value)}>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>

          <div style={s.sectionLabel}>Contact Details</div>
          <div style={{ ...s.grid3, marginBottom: 14 }}>
            <div style={s.field}>
              <label style={s.label}>Phone</label>
              <input style={{ ...s.input, borderColor: form.phone && phoneError(form.phone, false) ? '#ef4444' : undefined }}
                value={form.phone} maxLength={10} inputMode="numeric"
                onChange={e => set('phone', onlyDigits(e.target.value))}
                onBlur={e => set('phone', normalizePhone(e.target.value))}
                placeholder="10-digit mobile number" />
              {form.phone && phoneError(form.phone, false) && <span style={{ color:'#ef4444', fontSize:11, marginTop:3, display:'block' }}>Enter valid 10-digit number</span>}
            </div>
            <div style={s.field}>
              <label style={s.label}>Email</label>
              <input style={s.input} type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="contact@payer.com" />
            </div>
            <div style={s.field}>
              <label style={s.label}>Address</label>
              <input style={s.input} value={form.address} onChange={e => set('address', e.target.value)} placeholder="Full address" />
            </div>
          </div>

          <div style={s.sectionLabel}>Contact Person</div>
          <div style={{ ...s.grid2, marginBottom: 14 }}>
            <div style={s.field}>
              <label style={s.label}>Contact Person Name</label>
              <input style={s.input} value={form.contactPerson} onChange={e => set('contactPerson', e.target.value)} placeholder="Designated contact name" />
            </div>
            <div style={s.field}>
              <label style={s.label}>Contact Person Phone</label>
              <input style={{ ...s.input, borderColor: form.contactPhone && phoneError(form.contactPhone, false) ? '#ef4444' : undefined }}
                value={form.contactPhone} maxLength={10} inputMode="numeric"
                onChange={e => set('contactPhone', onlyDigits(e.target.value))}
                onBlur={e => set('contactPhone', normalizePhone(e.target.value))}
                placeholder="10-digit mobile number" />
              {form.contactPhone && phoneError(form.contactPhone, false) && <span style={{ color:'#ef4444', fontSize:11, marginTop:3, display:'block' }}>Enter valid 10-digit number</span>}
            </div>
          </div>

          <div style={s.sectionLabel}>Financial Terms</div>
          <div style={{ ...s.grid2, marginBottom: 14 }}>
            <div style={s.field}>
              <label style={s.label}>Discount % (for this payer)</label>
              <input style={s.input} type="number" min="0" max="100" step="0.01" value={form.discountPercent}
                onChange={e => set('discountPercent', e.target.value)} placeholder="0.00" />
            </div>
            <div style={s.field}>
              <label style={s.label}>Credit Limit</label>
              <input style={s.input} type="number" min="0" step="0.01" value={form.creditLimit}
                onChange={e => set('creditLimit', e.target.value)} placeholder="Maximum credit allowed" />
            </div>
          </div>

          <div style={s.field}>
            <label style={s.label}>Notes / Remarks</label>
            <textarea style={s.textarea} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Additional notes, contract terms, etc." />
          </div>

          {error && <div style={s.error}>{error}</div>}
          <div style={s.actions}>
            <button style={s.btnSecondary} onClick={() => setShow(false)}>Cancel</button>
            <button style={s.btnPrimary} onClick={save} disabled={saving}>
              {saving ? 'Saving...' : editId ? 'Update Payer' : 'Save Payer'}
            </button>
          </div>
        </div>
      )}

      <div style={s.card}>
        <div style={{ display:'flex', gap: 10, marginBottom: 16 }}>
          <input style={s.searchInput} placeholder="Search by name or code..."
            value={search} onChange={e => setSearch(e.target.value)} />
          <select style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius: 6, padding:'8px 12px', color:'#0f172a', fontSize: 14, outline:'none' }}
            value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>

        <table style={s.table}>
          <thead>
            <tr>
              <th style={s.th}>Code</th>
              <th style={s.th}>Payer Name</th>
              <th style={s.th}>Type</th>
              <th style={s.th}>Phone</th>
              <th style={s.th}>Contact Person</th>
              <th style={s.th}>Discount %</th>
              <th style={s.th}>Credit Limit</th>
              <th style={s.th}>Status</th>
              <th style={s.th}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={9} style={{ ...s.td, textAlign:'center', color:'#6b7280' }}>No payers found</td></tr>
            ) : filtered.map(p => (
              <tr key={p.id}>
                <td style={s.td}><span style={{ fontFamily:'monospace', color:'#1d4ed8' }}>{p.payerCode}</span></td>
                <td style={s.td}><div style={{ fontWeight: 600 }}>{p.payerName}</div><div style={{ color:'#64748b', fontSize: 12 }}>{p.email}</div></td>
                <td style={s.td}><span style={s.typeBadge}>{p.payerType}</span></td>
                <td style={s.td}>{p.phone || '—'}</td>
                <td style={s.td}>{p.contactPerson || '—'}</td>
                <td style={s.td}>{p.discountPercent != null ? `${p.discountPercent}%` : '—'}</td>
                <td style={s.td}>{p.creditLimit != null ? `₹${Number(p.creditLimit).toLocaleString()}` : '—'}</td>
                <td style={s.td}><span style={s.badge(p.status)}>{p.status}</span></td>
                <td style={s.td}>
                  <button style={s.actionBtn} onClick={() => openEdit(p)}>Edit</button>
                  <button style={{ ...s.actionBtn, color: p.status==='ACTIVE'?'#f87171':'#10b981' }}
                    onClick={async () => { await api.put(`/payers/${p.id}`, { ...p, status: p.status==='ACTIVE'?'INACTIVE':'ACTIVE' }); load(); }}>
                    {p.status==='ACTIVE'?'Deactivate':'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
