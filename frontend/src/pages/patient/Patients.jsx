import { useState, useEffect, useRef } from 'react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { phoneError, normalizePhone } from '../../utils/validation';

const onlyDigits = (v) => v.replace(/\D/g, '').slice(0, 10);

const TITLES        = ['Mr','Mrs','Ms','Dr','Prof','Baby','Master'];
const GENDERS       = ['MALE','FEMALE','OTHER'];
const BLOOD_GROUPS  = ['A+','A-','B+','B-','AB+','AB-','O+','O-'];
const MARITAL       = ['SINGLE','MARRIED','DIVORCED','WIDOWED','SEPARATED'];
const RELATIONSHIPS = ['Spouse','Parent','Child','Sibling','Friend','Guardian','Other'];

const emptyForm = {
  title:'Mr', firstName:'', middleName:'', lastName:'',
  gender:'MALE', dateOfBirth:'', bloodGroup:'', maritalStatus:'', nationality:'Indian',
  phone:'', alternatePhone:'', email:'',
  addressLine1:'', addressLine2:'', city:'', state:'', country:'India', zipCode:'',
  emergencyContactName:'', emergencyContactRelationship:'', emergencyContactPhone:'',
  insurancePayer:{ id:'' }, insurancePolicyNumber:'', insuranceMemberId:'', insuranceValidityDate:'',
  status:'ACTIVE',
};

// ── view: 'list' | 'search' | 'register' | 'view'
export default function Patients() {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('PATIENTS_CREATE');
  const canEdit   = hasPermission('PATIENTS_EDIT');
  const [view, setView]         = useState('list');
  const [patients, setPatients] = useState([]);
  const [payers, setPayers]     = useState([]);
  const [listSearch, setListSearch] = useState('');
  const [loading, setLoading]   = useState(false);

  // Search workflow state
  const [searchQ, setSearchQ]   = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchDone, setSearchDone] = useState(false);

  // Registration form state
  const [form, setForm]         = useState(emptyForm);
  const [editId, setEditId]     = useState(null);
  const [saving, setSaving]     = useState(false);
  const [error, setError]       = useState('');
  const [savedMrn, setSavedMrn] = useState('');

  // View patient
  const [viewPatient, setViewPatient] = useState(null);

  const searchRef = useRef();

  useEffect(() => { loadAll(); loadPayers(); }, []);

  async function loadAll(q = '') {
    setLoading(true);
    try {
      const r = q
        ? await api.get(`/patients/search?q=${encodeURIComponent(q)}`)
        : await api.get('/patients');
      setPatients(r.data);
    } catch { setPatients([]); }
    finally { setLoading(false); }
  }

  async function loadPayers() {
    try { setPayers((await api.get('/payers/active')).data); } catch {}
  }

  // ── SEARCH WORKFLOW ──────────────────────────────────────
  async function doSearch() {
    if (!searchQ.trim()) return;
    setSearching(true); setSearchDone(false);
    try {
      const r = await api.get(`/patients/search?q=${encodeURIComponent(searchQ)}`);
      setSearchResults(r.data); setSearchDone(true);
    } catch { setSearchResults([]); setSearchDone(true); }
    finally { setSearching(false); }
  }

  function startNewRegistration() {
    if (!canCreate) return;
    setForm({ ...emptyForm, phone: searchQ.match(/^\d/) ? searchQ : '' });
    setEditId(null); setError(''); setSavedMrn(''); setView('register');
  }

  function openEdit(p) {
    if (!canEdit) return;
    setForm({
      title: p.title || 'Mr',
      firstName: p.firstName || '', middleName: p.middleName || '', lastName: p.lastName || '',
      gender: p.gender || 'MALE', dateOfBirth: p.dateOfBirth || '',
      bloodGroup: p.bloodGroup || '', maritalStatus: p.maritalStatus || '',
      nationality: p.nationality || 'Indian',
      phone: p.phone || '', alternatePhone: p.alternatePhone || '', email: p.email || '',
      addressLine1: p.addressLine1 || '', addressLine2: p.addressLine2 || '',
      city: p.city || '', state: p.state || '', country: p.country || 'India', zipCode: p.zipCode || '',
      emergencyContactName: p.emergencyContactName || '',
      emergencyContactRelationship: p.emergencyContactRelationship || '',
      emergencyContactPhone: p.emergencyContactPhone || '',
      insurancePayer: { id: p.insurancePayer?.id || '' },
      insurancePolicyNumber: p.insurancePolicyNumber || '',
      insuranceMemberId: p.insuranceMemberId || '',
      insuranceValidityDate: p.insuranceValidityDate || '',
      status: p.status || 'ACTIVE',
    });
    setEditId(p.id); setError(''); setSavedMrn(''); setView('register');
  }

  function set(field, val) { setForm(f => ({ ...f, [field]: val })); }

  // ── SAVE ──────────────────────────────────────────────────
  async function save() {
    if (!form.firstName.trim()) return setError('First Name is required');
    if (!form.lastName.trim())  return setError('Last Name is required');
    if (!form.dateOfBirth)      return setError('Date of Birth is required');
    const phoneErr = phoneError(form.phone, true);
    if (phoneErr) return setError(phoneErr);
    if (form.alternatePhone && phoneError(form.alternatePhone, false))
      return setError('Alternate phone: ' + phoneError(form.alternatePhone, false));
    if (form.emergencyContactPhone && phoneError(form.emergencyContactPhone, false))
      return setError('Emergency contact phone: ' + phoneError(form.emergencyContactPhone, false));
    setSaving(true); setError('');
    try {
      const payload = {
        ...form,
        insurancePayer: form.insurancePayer?.id ? { id: Number(form.insurancePayer.id) } : null,
      };
      let saved;
      if (editId) {
        saved = (await api.put(`/patients/${editId}`, payload)).data;
      } else {
        saved = (await api.post('/patients', payload)).data;
        setSavedMrn(saved.mrn);
      }
      await loadAll();
      if (!editId) {
        // Show MRN confirmation then go back to list
        setTimeout(() => setView('list'), 3000);
      } else {
        setView('list');
      }
    } catch (e) { setError(e.response?.data?.message || 'Registration failed'); }
    finally { setSaving(false); }
  }

  // ── Auto-calculate age ────────────────────────────────────
  function calcAge(dob) {
    if (!dob) return '';
    const diff = new Date() - new Date(dob);
    const years = Math.floor(diff / (365.25 * 24 * 3600 * 1000));
    if (years === 0) {
      const months = Math.floor(diff / (30.44 * 24 * 3600 * 1000));
      return `${months} month${months !== 1 ? 's' : ''}`;
    }
    return `${years} yr${years !== 1 ? 's' : ''}`;
  }

  const listFiltered = patients.filter(p =>
    !listSearch || `${p.mrn} ${p.firstName} ${p.lastName} ${p.phone} ${p.email}`.toLowerCase()
      .includes(listSearch.toLowerCase())
  );

  // ════════════════════════════════════════════════════════════
  // VIEW: PATIENT DETAIL
  // ════════════════════════════════════════════════════════════
  if (view === 'view' && viewPatient) {
    const p = viewPatient;
    const age = calcAge(p.dateOfBirth);
    return (
      <div style={s.page}>
        <div style={s.header}>
          <div>
            <h2 style={s.title}>{p.title} {p.firstName} {p.middleName} {p.lastName}</h2>
            <span style={s.mrnBig}>{p.mrn}</span>
          </div>
          <div style={{ display:'flex', gap: 10 }}>
            <button style={s.btnSec} onClick={() => setView('list')}>← Back</button>
            {canEdit && <button style={s.btnPrimary} onClick={() => openEdit(p)}>Edit Patient</button>}
          </div>
        </div>

        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap: 16 }}>
          {/* Demographics */}
          <InfoCard title="Demographics">
            <InfoRow label="Full Name"    value={`${p.title} ${p.firstName} ${p.middleName||''} ${p.lastName}`.replace(/\s+/g,' ')} />
            <InfoRow label="Gender"       value={p.gender} />
            <InfoRow label="Date of Birth" value={p.dateOfBirth} />
            <InfoRow label="Age"          value={age} />
            <InfoRow label="Blood Group"  value={p.bloodGroup} />
            <InfoRow label="Marital Status" value={p.maritalStatus} />
            <InfoRow label="Nationality"  value={p.nationality} />
          </InfoCard>

          {/* Contact */}
          <InfoCard title="Contact Information">
            <InfoRow label="Phone"         value={p.phone} />
            <InfoRow label="Alternate"     value={p.alternatePhone} />
            <InfoRow label="Email"         value={p.email} />
            <InfoRow label="Address"       value={[p.addressLine1, p.addressLine2, p.city, p.state, p.zipCode, p.country].filter(Boolean).join(', ')} />
          </InfoCard>

          {/* Emergency */}
          <InfoCard title="Emergency Contact">
            <InfoRow label="Name"         value={p.emergencyContactName} />
            <InfoRow label="Relationship" value={p.emergencyContactRelationship} />
            <InfoRow label="Phone"        value={p.emergencyContactPhone} />
          </InfoCard>

          {/* Insurance */}
          <InfoCard title="Insurance">
            <InfoRow label="Payer"        value={p.insurancePayer?.payerName} />
            <InfoRow label="Policy No."   value={p.insurancePolicyNumber} />
            <InfoRow label="Member ID"    value={p.insuranceMemberId} />
            <InfoRow label="Valid Until"  value={p.insuranceValidityDate} />
          </InfoCard>
        </div>
      </div>
    );
  }

  // ════════════════════════════════════════════════════════════
  // VIEW: REGISTRATION FORM
  // ════════════════════════════════════════════════════════════
  if (view === 'register') {
    if (editId && !canEdit) { setView('list'); return null; }
    if (!editId && !canCreate) { setView('list'); return null; }
    const age = calcAge(form.dateOfBirth);
    const insurancePayers = payers.filter(p => p.payerType === 'INSURANCE');
    const otherPayers = payers.filter(p => p.payerType !== 'INSURANCE');

    return (
      <div style={s.page}>
        <div style={s.header}>
          <div>
            <h2 style={s.title}>{editId ? 'Edit Patient' : 'New Patient Registration'}</h2>
            <p style={s.sub}>{editId ? 'Update patient demographics' : 'Complete all sections and save to generate MRN'}</p>
          </div>
          <button style={s.btnSec} onClick={() => setView('list')}>← Back to List</button>
        </div>

        {/* MRN Banner (after save) */}
        {savedMrn && (
          <div style={{ background:'#064e3b', border:'1px solid #10b981', borderRadius: 10, padding: '16px 20px', marginBottom: 20, display:'flex', alignItems:'center', gap: 16 }}>
            <div style={{ fontSize: 28 }}>✓</div>
            <div>
              <div style={{ color:'#6ee7b7', fontWeight: 700, fontSize: 16 }}>Patient Registered Successfully!</div>
              <div style={{ color:'#d1fae5', fontSize: 14 }}>MRN assigned: <strong style={{ fontFamily:'monospace', fontSize: 16 }}>{savedMrn}</strong> — Returning to list...</div>
            </div>
          </div>
        )}

        {/* ── Section 1: Demographics ── */}
        <FormSection title="1. Demographic Information" icon="👤">
          {/* MRN display for edit */}
          {editId && (
            <div style={{ marginBottom: 14 }}>
              <label style={s.label}>MRN (System Generated)</label>
              <div style={{ ...s.input, background:'#111827', color:'#60a5fa', fontFamily:'monospace', fontWeight: 700, cursor:'not-allowed' }}>
                {patients.find(p => p.id === editId)?.mrn || '—'}
              </div>
            </div>
          )}
          <div style={{ display:'grid', gridTemplateColumns:'90px 1fr 1fr 1fr', gap: 12, marginBottom: 14 }}>
            <Field label="Title">
              <select style={s.select} value={form.title} onChange={e => set('title', e.target.value)}>
                {TITLES.map(t => <option key={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="First Name *">
              <input style={s.input} value={form.firstName}
                onChange={e => set('firstName', e.target.value)} placeholder="First name" />
            </Field>
            <Field label="Middle Name">
              <input style={s.input} value={form.middleName}
                onChange={e => set('middleName', e.target.value)} placeholder="Middle name" />
            </Field>
            <Field label="Last Name *">
              <input style={s.input} value={form.lastName}
                onChange={e => set('lastName', e.target.value)} placeholder="Last name" />
            </Field>
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap: 12, marginBottom: 14 }}>
            <Field label="Gender *">
              <select style={s.select} value={form.gender} onChange={e => set('gender', e.target.value)}>
                {GENDERS.map(g => <option key={g}>{g}</option>)}
              </select>
            </Field>
            <Field label="Date of Birth *">
              <input style={{ ...s.input, colorScheme:'dark' }} type="date" value={form.dateOfBirth}
                onChange={e => set('dateOfBirth', e.target.value)} />
            </Field>
            <Field label="Age (Auto)">
              <input style={{ ...s.input, background:'#111827', cursor:'not-allowed' }} value={age} disabled />
            </Field>
            <Field label="Blood Group">
              <select style={s.select} value={form.bloodGroup} onChange={e => set('bloodGroup', e.target.value)}>
                <option value="">— Select —</option>
                {BLOOD_GROUPS.map(g => <option key={g}>{g}</option>)}
              </select>
            </Field>
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap: 12 }}>
            <Field label="Marital Status">
              <select style={s.select} value={form.maritalStatus} onChange={e => set('maritalStatus', e.target.value)}>
                <option value="">— Select —</option>
                {MARITAL.map(m => <option key={m}>{m}</option>)}
              </select>
            </Field>
            <Field label="Nationality">
              <input style={s.input} value={form.nationality}
                onChange={e => set('nationality', e.target.value)} placeholder="e.g. Indian" />
            </Field>
            <Field label="Status">
              <select style={s.select} value={form.status} onChange={e => set('status', e.target.value)}>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="DECEASED">Deceased</option>
              </select>
            </Field>
          </div>
        </FormSection>

        {/* ── Section 2: Contact ── */}
        <FormSection title="2. Contact Information" icon="📞">
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap: 12 }}>
            <Field label="Phone Number *">
              <input style={{ ...s.input, borderColor: form.phone && phoneError(form.phone) ? '#ef4444' : undefined }}
                value={form.phone} maxLength={10} inputMode="numeric"
                onChange={e => set('phone', onlyDigits(e.target.value))}
                onBlur={e => set('phone', normalizePhone(e.target.value))}
                placeholder="10-digit mobile number" />
              {form.phone && phoneError(form.phone) && <span style={s.fieldErr}>Enter valid 10-digit number</span>}
            </Field>
            <Field label="Alternate Number">
              <input style={{ ...s.input, borderColor: form.alternatePhone && phoneError(form.alternatePhone, false) ? '#ef4444' : undefined }}
                value={form.alternatePhone} maxLength={10} inputMode="numeric"
                onChange={e => set('alternatePhone', onlyDigits(e.target.value))}
                onBlur={e => set('alternatePhone', normalizePhone(e.target.value))}
                placeholder="Optional" />
              {form.alternatePhone && phoneError(form.alternatePhone, false) && <span style={s.fieldErr}>Enter valid 10-digit number</span>}
            </Field>
            <Field label="Email">
              <input style={s.input} type="email" value={form.email}
                onChange={e => set('email', e.target.value)} placeholder="patient@email.com" />
            </Field>
          </div>
        </FormSection>

        {/* ── Section 3: Address ── */}
        <FormSection title="3. Address" icon="🏠">
          <div style={{ marginBottom: 12 }}>
            <Field label="Address Line 1">
              <input style={s.input} value={form.addressLine1}
                onChange={e => set('addressLine1', e.target.value)} placeholder="House No, Building, Street" />
            </Field>
          </div>
          <div style={{ marginBottom: 12 }}>
            <Field label="Address Line 2">
              <input style={s.input} value={form.addressLine2}
                onChange={e => set('addressLine2', e.target.value)} placeholder="Area, Landmark" />
            </Field>
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap: 12 }}>
            <Field label="City">
              <input style={s.input} value={form.city}
                onChange={e => set('city', e.target.value)} placeholder="City" />
            </Field>
            <Field label="State">
              <input style={s.input} value={form.state}
                onChange={e => set('state', e.target.value)} placeholder="State" />
            </Field>
            <Field label="Country">
              <input style={s.input} value={form.country}
                onChange={e => set('country', e.target.value)} placeholder="Country" />
            </Field>
            <Field label="Zip Code">
              <input style={s.input} value={form.zipCode}
                onChange={e => set('zipCode', e.target.value)} placeholder="600001" />
            </Field>
          </div>
        </FormSection>

        {/* ── Section 4: Emergency Contact ── */}
        <FormSection title="4. Emergency Contact" icon="🆘">
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap: 12 }}>
            <Field label="Contact Name">
              <input style={s.input} value={form.emergencyContactName}
                onChange={e => set('emergencyContactName', e.target.value)} placeholder="Full name" />
            </Field>
            <Field label="Relationship">
              <select style={s.select} value={form.emergencyContactRelationship}
                onChange={e => set('emergencyContactRelationship', e.target.value)}>
                <option value="">— Select —</option>
                {RELATIONSHIPS.map(r => <option key={r}>{r}</option>)}
              </select>
            </Field>
            <Field label="Phone Number">
              <input style={{ ...s.input, borderColor: form.emergencyContactPhone && phoneError(form.emergencyContactPhone, false) ? '#ef4444' : undefined }}
                value={form.emergencyContactPhone} maxLength={10} inputMode="numeric"
                onChange={e => set('emergencyContactPhone', onlyDigits(e.target.value))}
                onBlur={e => set('emergencyContactPhone', normalizePhone(e.target.value))}
                placeholder="Optional" />
              {form.emergencyContactPhone && phoneError(form.emergencyContactPhone, false) && <span style={s.fieldErr}>Enter valid 10-digit number</span>}
            </Field>
          </div>
        </FormSection>

        {/* ── Section 5: Insurance ── */}
        <FormSection title="5. Insurance" icon="🛡️">
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap: 12, marginBottom: 12 }}>
            <Field label="Payer / Insurance Provider">
              <select style={s.select} value={form.insurancePayer?.id}
                onChange={e => set('insurancePayer', { id: e.target.value })}>
                <option value="">— No Insurance / Cash —</option>
                {insurancePayers.length > 0 && (
                  <>
                    <option disabled>── Insurance ──</option>
                    {insurancePayers.map(p => <option key={p.id} value={p.id}>{p.payerName}</option>)}
                  </>
                )}
                {otherPayers.length > 0 && (
                  <>
                    <option disabled>── Other Payers ──</option>
                    {otherPayers.map(p => <option key={p.id} value={p.id}>{p.payerName} ({p.payerType})</option>)}
                  </>
                )}
              </select>
            </Field>
            <Field label="Policy Number">
              <input style={s.input} value={form.insurancePolicyNumber}
                onChange={e => set('insurancePolicyNumber', e.target.value)} placeholder="Policy number" />
            </Field>
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap: 12 }}>
            <Field label="Member ID">
              <input style={s.input} value={form.insuranceMemberId}
                onChange={e => set('insuranceMemberId', e.target.value)} placeholder="Member / Beneficiary ID" />
            </Field>
            <Field label="Validity Date">
              <input style={{ ...s.input, colorScheme:'dark' }} type="date" value={form.insuranceValidityDate}
                onChange={e => set('insuranceValidityDate', e.target.value)} />
            </Field>
          </div>
        </FormSection>

        {/* ── Footer ── */}
        {error && <div style={{ color:'#f87171', fontSize: 13, marginBottom: 12 }}>{error}</div>}
        <div style={{ display:'flex', justifyContent:'flex-end', gap: 12, marginTop: 8 }}>
          <button style={s.btnSec} onClick={() => setView('list')}>Cancel</button>
          <button style={s.btnPrimary} onClick={save} disabled={saving}>
            {saving ? 'Saving...' : editId ? 'Update Patient' : 'Register Patient & Generate MRN'}
          </button>
        </div>
      </div>
    );
  }

  // ════════════════════════════════════════════════════════════
  // VIEW: SEARCH (workflow entry point)
  // ════════════════════════════════════════════════════════════
  if (view === 'search') {
    return (
      <div style={s.page}>
        <div style={s.header}>
          <div>
            <h2 style={s.title}>Patient Search</h2>
            <p style={s.sub}>Search existing patients before registering a new one</p>
          </div>
          <button style={s.btnSec} onClick={() => { setView('list'); setSearchQ(''); setSearchResults([]); setSearchDone(false); }}>
            ← Back to List
          </button>
        </div>



        <div style={{ ...s.card, padding: 24, marginBottom: 20 }}>
          <div style={{ color:'#9ca3af', fontSize: 12, fontWeight: 600, marginBottom: 8 }}>SEARCH BY NAME, MRN OR PHONE</div>
          <div style={{ display:'flex', gap: 10 }}>
            <input ref={searchRef} style={{ ...s.input, flex: 1, fontSize: 15 }}
              value={searchQ} onChange={e => { setSearchQ(e.target.value); setSearchDone(false); }}
              onKeyDown={e => e.key === 'Enter' && doSearch()}
              placeholder="Type patient name, MRN (e.g. MRN20240101), or phone number..." />
            <button style={s.btnPrimary} onClick={doSearch} disabled={searching}>
              {searching ? 'Searching...' : '🔍 Search'}
            </button>
          </div>
        </div>

        {/* Search Results */}
        {searchDone && (
          <div style={s.card}>
            {searchResults.length === 0 ? (
              <div style={{ padding: 32, textAlign:'center' }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>🔍</div>
                <div style={{ color:'#f9fafb', fontSize: 16, fontWeight: 600, marginBottom: 8 }}>No Patient Found</div>
                <div style={{ color:'#6b7280', fontSize: 14, marginBottom: 20 }}>
                  No match for "<strong style={{ color:'#9ca3af' }}>{searchQ}</strong>" — register as a new patient.
                </div>
                {canCreate && (
                  <button style={s.btnPrimary} onClick={startNewRegistration}>
                    + Register New Patient
                  </button>
                )}
              </div>
            ) : (
              <div style={{ padding: 20 }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: 16 }}>
                  <div style={{ color:'#10b981', fontWeight: 600, fontSize: 14 }}>
                    ✓ {searchResults.length} patient{searchResults.length > 1 ? 's' : ''} found
                  </div>
                  <button style={s.btnPrimary} onClick={startNewRegistration}>+ Register New Instead</button>
                </div>
                {searchResults.map(p => {
                  const age = calcAge(p.dateOfBirth);
                  const isExpired = p.insuranceValidityDate && new Date(p.insuranceValidityDate) < new Date();
                  return (
                    <div key={p.id} style={{ background:'#111827', borderRadius: 10, padding: 16, marginBottom: 10, border:'1px solid #374151', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                      <div style={{ display:'flex', gap: 20, alignItems:'center' }}>
                        <div style={{ background:'#1e3a5f', borderRadius: 8, padding:'10px 14px', textAlign:'center' }}>
                          <div style={{ color:'#60a5fa', fontFamily:'monospace', fontSize: 13, fontWeight: 700 }}>{p.mrn}</div>
                          <div style={{ color:'#374151', fontSize: 10, marginTop: 2 }}>MRN</div>
                        </div>
                        <div>
                          <div style={{ color:'#f9fafb', fontWeight: 700, fontSize: 15 }}>{p.title} {p.firstName} {p.middleName ? p.middleName + ' ' : ''}{p.lastName}</div>
                          <div style={{ color:'#9ca3af', fontSize: 12, marginTop: 2 }}>
                            {p.gender} · {p.dateOfBirth} ({age}) · {p.bloodGroup || 'Blood Grp N/A'}
                          </div>
                          <div style={{ color:'#6b7280', fontSize: 12, marginTop: 2 }}>
                            📞 {p.phone} {p.email ? `· ✉ ${p.email}` : ''}
                          </div>
                          {p.insurancePayer && (
                            <div style={{ fontSize: 11, marginTop: 4 }}>
                              <span style={{ background: isExpired ? '#7f1d1d' : '#064e3b', color: isExpired ? '#fca5a5' : '#6ee7b7', padding:'1px 8px', borderRadius: 20 }}>
                                🛡 {p.insurancePayer.payerName} · {p.insurancePolicyNumber}
                                {isExpired ? ' (Expired)' : ''}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                      <div style={{ display:'flex', gap: 8, flexShrink: 0 }}>
                        <button style={{ ...s.btnPrimary, background:'#10b981' }}
                          onClick={() => { setViewPatient(p); setView('view'); }}>
                          Use This Patient
                        </button>
                        {canEdit && <button style={s.btnSec} onClick={() => openEdit(p)}>Edit</button>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ════════════════════════════════════════════════════════════
  // VIEW: LIST
  // ════════════════════════════════════════════════════════════
  const today = new Date();
  const stats = {
    total:    patients.length,
    today:    patients.filter(p => p.createdDate?.startsWith(today.toISOString().slice(0, 10))).length,
    insured:  patients.filter(p => p.insurancePayer).length,
    active:   patients.filter(p => p.status === 'ACTIVE').length,
  };

  return (
    <div style={s.page}>
      <div style={s.header}>
        <div>
          <h2 style={s.title}>Patient Registration</h2>
          <p style={s.sub}>Search or register patients · {patients.length} records</p>
        </div>
        <div style={{ display:'flex', gap: 10 }}>
          <button style={s.btnSec} onClick={() => { setSearchQ(''); setSearchResults([]); setSearchDone(false); setView('search'); }}>
            🔍 Search Patient
          </button>
          {canCreate && (
            <button style={s.btnPrimary} onClick={() => { setForm(emptyForm); setEditId(null); setError(''); setSavedMrn(''); setView('register'); }}>
              + New Patient
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap: 14, marginBottom: 20 }}>
        {[
          { label:'Total Patients', value: stats.total,   color:'#3b82f6' },
          { label:'Registered Today', value: stats.today, color:'#10b981' },
          { label:'With Insurance',  value: stats.insured, color:'#8b5cf6' },
          { label:'Active',          value: stats.active,  color:'#f59e0b' },
        ].map(st => (
          <div key={st.label} style={{ background:'#1f2937', borderRadius: 10, padding: 16 }}>
            <div style={{ color:'#6b7280', fontSize: 12, marginBottom: 4 }}>{st.label}</div>
            <div style={{ color: st.color, fontSize: 26, fontWeight: 700 }}>{st.value}</div>
          </div>
        ))}
      </div>

      {/* Search bar */}
      <div style={{ display:'flex', gap: 10, marginBottom: 16 }}>
        <input style={{ ...s.input, flex: 1 }} placeholder="Filter by MRN, name, phone, email..."
          value={listSearch} onChange={e => setListSearch(e.target.value)} />
      </div>

      {/* Table */}
      <div style={s.card}>
        <table style={s.table}>
          <thead>
            <tr>
              {['MRN','Patient Name','Gender / Age','Phone','Blood Group','Insurance','Status','Actions'].map(h => (
                <th key={h} style={s.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} style={{ padding: 40, textAlign:'center', color:'#6b7280' }}>Loading...</td></tr>
            ) : listFiltered.length === 0 ? (
              <tr><td colSpan={8} style={{ padding: 40, textAlign:'center', color:'#6b7280' }}>No patients found</td></tr>
            ) : listFiltered.map(p => {
              const age = calcAge(p.dateOfBirth);
              const isExpired = p.insuranceValidityDate && new Date(p.insuranceValidityDate) < new Date();
              return (
                <tr key={p.id} style={{ borderBottom:'1px solid #111827' }}>
                  <td style={s.td}>
                    <span style={{ background:'#1e3a5f', color:'#60a5fa', padding:'2px 8px', borderRadius: 4, fontFamily:'monospace', fontSize: 12, fontWeight: 600 }}>
                      {p.mrn}
                    </span>
                  </td>
                  <td style={s.td}>
                    <div style={{ fontWeight: 600, color:'#f3f4f6' }}>{p.title} {p.firstName} {p.middleName ? p.middleName+' ':''}{p.lastName}</div>
                    <div style={{ color:'#6b7280', fontSize: 11 }}>{p.email}</div>
                  </td>
                  <td style={s.td}>
                    <div style={{ color:'#d1d5db' }}>{p.gender}</div>
                    <div style={{ color:'#6b7280', fontSize: 12 }}>{p.dateOfBirth} · {age}</div>
                  </td>
                  <td style={s.td}>{p.phone}</td>
                  <td style={s.td}>
                    {p.bloodGroup
                      ? <span style={{ background:'#1e1b4b', color:'#a5b4fc', padding:'2px 8px', borderRadius: 20, fontSize: 12, fontWeight: 700 }}>{p.bloodGroup}</span>
                      : <span style={{ color:'#4b5563' }}>—</span>
                    }
                  </td>
                  <td style={s.td}>
                    {p.insurancePayer
                      ? <div>
                          <div style={{ fontSize: 12, color:'#d1d5db' }}>{p.insurancePayer.payerName}</div>
                          <div style={{ fontSize: 11, color: isExpired ? '#f87171' : '#6b7280' }}>
                            {p.insurancePolicyNumber} {isExpired ? '· Expired' : ''}
                          </div>
                        </div>
                      : <span style={{ color:'#4b5563', fontSize: 12 }}>Cash / None</span>
                    }
                  </td>
                  <td style={s.td}>
                    <span style={{
                      padding:'3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600,
                      background: p.status==='ACTIVE'?'rgba(16,185,129,.15)':p.status==='DECEASED'?'rgba(107,114,128,.15)':'rgba(239,68,68,.15)',
                      color:      p.status==='ACTIVE'?'#10b981':p.status==='DECEASED'?'#9ca3af':'#ef4444',
                    }}>{p.status}</span>
                  </td>
                  <td style={s.td}>
                    <button style={s.actBtn} onClick={() => { setViewPatient(p); setView('view'); }}>View</button>
                    {canEdit && <button style={{ ...s.actBtn, color:'#60a5fa' }} onClick={() => openEdit(p)}>Edit</button>}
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

// ── Reusable sub-components ───────────────────────────────────────────────────

function FormSection({ title, icon, children }) {
  return (
    <div style={{ background:'#1f2937', borderRadius: 10, padding: 20, marginBottom: 16, border:'1px solid #374151' }}>
      <div style={{ color:'#60a5fa', fontSize: 13, fontWeight: 700, textTransform:'uppercase', letterSpacing: 1, marginBottom: 16, display:'flex', alignItems:'center', gap: 8 }}>
        <span>{icon}</span> {title}
      </div>
      {children}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div style={{ display:'flex', flexDirection:'column', gap: 4 }}>
      <label style={{ color:'#9ca3af', fontSize: 11, fontWeight: 600, textTransform:'uppercase', letterSpacing:.5 }}>{label}</label>
      {children}
    </div>
  );
}

function InfoCard({ title, children }) {
  return (
    <div style={{ background:'#1f2937', borderRadius: 10, padding: 20, border:'1px solid #374151' }}>
      <div style={{ color:'#60a5fa', fontSize: 12, fontWeight: 700, textTransform:'uppercase', letterSpacing: 1, marginBottom: 14, paddingBottom: 10, borderBottom:'1px solid #374151' }}>{title}</div>
      {children}
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div style={{ display:'flex', justifyContent:'space-between', marginBottom: 10 }}>
      <span style={{ color:'#6b7280', fontSize: 13 }}>{label}</span>
      <span style={{ color:'#f9fafb', fontSize: 13, fontWeight: 500, textAlign:'right', maxWidth:'60%' }}>{value || '—'}</span>
    </div>
  );
}

const s = {
  page: { padding: 24 },
  header: { display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom: 20 },
  title: { color:'#f9fafb', fontSize: 22, fontWeight: 700, margin:'0 0 4px' },
  sub: { color:'#6b7280', fontSize: 13, margin: 0 },
  mrnBig: { background:'#1e3a5f', color:'#60a5fa', padding:'4px 14px', borderRadius: 6, fontFamily:'monospace', fontSize: 16, fontWeight: 700 },
  btnPrimary: { background:'#3b82f6', color:'#fff', border:'none', borderRadius: 8, padding:'10px 20px', fontSize: 14, fontWeight: 600, cursor:'pointer' },
  btnSec: { background:'transparent', color:'#9ca3af', border:'1px solid #374151', borderRadius: 8, padding:'10px 20px', fontSize: 14, cursor:'pointer' },
  card: { background:'#1f2937', borderRadius: 12, border:'1px solid #374151' },
  table: { width:'100%', borderCollapse:'collapse' },
  th: { textAlign:'left', color:'#6b7280', fontSize: 11, fontWeight: 600, padding:'12px 14px', borderBottom:'1px solid #374151', textTransform:'uppercase', letterSpacing:.5 },
  td: { color:'#d1d5db', fontSize: 13, padding:'12px 14px', borderBottom:'1px solid #111827' },
  actBtn: { background:'transparent', color:'#9ca3af', border:'1px solid #374151', borderRadius: 6, padding:'5px 12px', fontSize: 12, cursor:'pointer', marginRight: 6 },
  input: { background:'#374151', border:'1px solid #4b5563', borderRadius: 6, padding:'8px 10px', color:'#f9fafb', fontSize: 14, outline:'none', width:'100%', boxSizing:'border-box' },
  select: { background:'#374151', border:'1px solid #4b5563', borderRadius: 6, padding:'8px 10px', color:'#f9fafb', fontSize: 14, outline:'none', width:'100%' },
  label: { color:'#9ca3af', fontSize: 11, fontWeight: 600, textTransform:'uppercase', letterSpacing:.5 },
  fieldErr: { color:'#ef4444', fontSize:11, marginTop:3, display:'block' },
};
