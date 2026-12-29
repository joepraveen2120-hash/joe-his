import { useState, useEffect } from 'react';
import { ArrowLeft, Check, ArrowRight } from 'lucide-react';
import api from '../../utils/api';
import { phoneError, normalizePhone } from '../../utils/validation';
import { errorText } from '../../components/module/hooks';

const onlyDigits = (v) => v.replace(/\D/g, '').slice(0, 10);

// All 9 roles
const ROLES = [
  { value:'ADMIN',                label:'Admin',                color:'#ef4444', bg:'rgba(239,68,68,.15)' },
  { value:'RECEPTIONIST',         label:'Receptionist',         color:'#f59e0b', bg:'rgba(245,158,11,.15)' },
  { value:'DOCTOR',               label:'Doctor',               color:'#3b82f6', bg:'rgba(59,130,246,.15)' },
  { value:'NURSE',                label:'Nurse',                color:'#8b5cf6', bg:'rgba(139,92,246,.15)' },
  { value:'LAB_TECHNICIAN',       label:'Lab Technician',       color:'#06b6d4', bg:'rgba(6,182,212,.15)' },
  { value:'RADIOLOGIST',          label:'Radiologist',          color:'#10b981', bg:'rgba(16,185,129,.15)' },
  { value:'PHARMACIST',           label:'Pharmacist',           color:'#f97316', bg:'rgba(249,115,22,.15)' },
  { value:'CASHIER',              label:'Cashier',              color:'#84cc16', bg:'rgba(132,204,22,.15)' },
  { value:'INSURANCE_COORDINATOR',label:'Insurance Coordinator',color:'#ec4899', bg:'rgba(236,72,153,.15)' },
];

// Module permissions per role (defaults shown when a role is selected)
const MODULES = [
  { key:'DASHBOARD',    label:'Dashboard',         icon:'⊞' },
  { key:'PATIENTS',     label:'Patients',           icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg> },
  { key:'APPOINTMENTS', label:'Appointments',       icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg> },
  { key:'CHECKIN',      label:'Check-In',           icon:<Check size={14} /> },
  { key:'TRIAGE',       label:'Triage / Vitals',    icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4.8 2.3A.3.3 0 105 2H4a2 2 0 00-2 2v5a6 6 0 006 6 6 6 0 006-6V4a2 2 0 00-2-2h-1a.2.2 0 10.3.3"/><path d="M8 15v1a6 6 0 006 6v0a6 6 0 006-6v-4"/><circle cx="20" cy="10" r="2"/></svg> },
  { key:'OPD',          label:'OPD Consultation',   icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9,22 9,12 15,12 15,22"/></svg> },
  { key:'EMR',          label:'EMR',                icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg> },
  { key:'LAB',          label:'Laboratory',         icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14.5 2v17.5c0 1.4-1.1 2.5-2.5 2.5s-2.5-1.1-2.5-2.5V2"/><path d="M8.5 2h7"/><path d="M14.5 16h-5"/></svg> },
  { key:'RADIOLOGY',    label:'Radiology',          icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg> },
  { key:'PHARMACY',     label:'Pharmacy',           icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10.5 20H4a2 2 0 01-2-2V5c0-1.1.9-2 2-2h3.93a2 2 0 011.66.9l.82 1.2a2 2 0 001.66.9H20a2 2 0 012 2v2"/><circle cx="18" cy="18" r="3"/><path d="M18 15v6M15 18h6"/></svg> },
  { key:'ADT',          label:'Admission (ADT)',     icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16,17 21,12 16,7"/><line x1="21" y1="12" x2="9" y2="12"/></svg> },
  { key:'IPD',          label:'IPD',                icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9,22 9,12 15,12 15,22"/></svg> },
  { key:'NURSING',      label:'Nursing',            icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg> },
  { key:'OT',           label:'Operation Theatre',  icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg> },
  { key:'ICU',          label:'ICU',                icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg> },
  { key:'BILLING',      label:'Billing',            icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg> },
  { key:'INSURANCE',    label:'Insurance Claims',   icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg> },
  { key:'DISCHARGE',    label:'Discharge',          icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16,17 21,12 16,7"/><line x1="21" y1="12" x2="9" y2="12"/></svg> },
  { key:'MRD',          label:'MRD',                icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/></svg> },
  { key:'REPORTS',      label:'Reports',            icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg> },
  { key:'MASTERS',      label:'Master Management',  icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93l-1.41 1.41M4.93 4.93l1.41 1.41M12 2v2m0 16v2m7.07-4.93l-1.41-1.41M4.93 19.07l1.41-1.41M22 12h-2M4 12H2"/></svg> },
  { key:'USERS',        label:'User Management',    icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg> },
];

const ACTIONS = ['VIEW','CREATE','EDIT','DELETE'];

// Default permissions per role
const ROLE_DEFAULTS = {
  ADMIN:                 MODULES.flatMap(m => ACTIONS.map(a => `${m.key}_${a}`)),
  RECEPTIONIST:          ['DASHBOARD_VIEW','PATIENTS_VIEW','PATIENTS_CREATE','PATIENTS_EDIT','APPOINTMENTS_VIEW','APPOINTMENTS_CREATE','APPOINTMENTS_EDIT','CHECKIN_VIEW','CHECKIN_CREATE','CHECKIN_EDIT','BILLING_VIEW','DISCHARGE_VIEW'],
  DOCTOR:                ['DASHBOARD_VIEW','PATIENTS_VIEW','APPOINTMENTS_VIEW','CHECKIN_VIEW','TRIAGE_VIEW','TRIAGE_CREATE','OPD_VIEW','OPD_CREATE','OPD_EDIT','EMR_VIEW','EMR_CREATE','EMR_EDIT','LAB_VIEW','LAB_CREATE','RADIOLOGY_VIEW','RADIOLOGY_CREATE','PHARMACY_VIEW','IPD_VIEW','ICU_VIEW','ICU_CREATE','ICU_EDIT','DISCHARGE_VIEW','DISCHARGE_CREATE','DISCHARGE_EDIT'],
  NURSE:                 ['DASHBOARD_VIEW','PATIENTS_VIEW','CHECKIN_VIEW','CHECKIN_CREATE','CHECKIN_EDIT','TRIAGE_VIEW','TRIAGE_CREATE','TRIAGE_EDIT','OPD_VIEW','EMR_VIEW','NURSING_VIEW','NURSING_CREATE','NURSING_EDIT','IPD_VIEW','ICU_VIEW','ICU_CREATE','ICU_EDIT','LAB_VIEW','PHARMACY_VIEW','DISCHARGE_VIEW'],
  LAB_TECHNICIAN:        ['DASHBOARD_VIEW','PATIENTS_VIEW','LAB_VIEW','LAB_CREATE','LAB_EDIT','DISCHARGE_VIEW'],
  RADIOLOGIST:           ['DASHBOARD_VIEW','PATIENTS_VIEW','RADIOLOGY_VIEW','RADIOLOGY_CREATE','RADIOLOGY_EDIT','DISCHARGE_VIEW'],
  PHARMACIST:            ['DASHBOARD_VIEW','PATIENTS_VIEW','PHARMACY_VIEW','PHARMACY_CREATE','PHARMACY_EDIT','MASTERS_VIEW','DISCHARGE_VIEW'],
  CASHIER:               ['DASHBOARD_VIEW','PATIENTS_VIEW','BILLING_VIEW','BILLING_CREATE','BILLING_EDIT','DISCHARGE_VIEW'],
  INSURANCE_COORDINATOR: ['DASHBOARD_VIEW','PATIENTS_VIEW','BILLING_VIEW','INSURANCE_VIEW','INSURANCE_CREATE','INSURANCE_EDIT','DISCHARGE_VIEW'],
};

// ── Steps ────────────────────────────────────────────────────────────────────
const STEPS = ['User Details', 'Assign Role', 'Set Permissions'];

const emptyForm = {
  username:'', password:'', confirmPassword:'', firstName:'', lastName:'',
  role:'', department:{ id:'' }, email:'', phone:'', status:'ACTIVE',
  specialization:'', licenseNumber:'', consultationFee:'',
};

export default function Users() {
  const [users, setUsers]       = useState([]);
  const [depts, setDepts]       = useState([]);
  const [view, setView]         = useState('list');   // 'list' | 'create' | 'edit' | 'permissions'
  const [step, setStep]         = useState(0);
  const [form, setForm]         = useState(emptyForm);
  const [editId, setEditId]     = useState(null);
  const [savedUser, setSavedUser] = useState(null);   // user just saved, for permission step
  const [permissions, setPerms] = useState(new Set());
  const [search, setSearch]     = useState('');
  const [filterRole, setFilter] = useState('ALL');
  const [error, setError]       = useState('');
  const [saving, setSaving]     = useState(false);
  const [resetPw, setResetPw]   = useState({ show:false, userId:null, name:'', pw:'', pw2:'' });

  useEffect(() => { load(); loadDepts(); }, []);

  async function load() {
    try { setUsers((await api.get('/users')).data); } catch {}
  }
  async function loadDepts() {
    try { setDepts((await api.get('/departments/active')).data); } catch {}
  }

  // ── Open create flow ──
  function startCreate() {
    setForm(emptyForm); setEditId(null); setStep(0); setError('');
    setPerms(new Set()); setView('create');
  }

  // ── Open edit (skip to details, no step wizard) ──
  function startEdit(u) {
    setForm({
      username: u.username, password:'', confirmPassword:'',
      firstName: u.firstName, lastName: u.lastName,
      role: u.role, department:{ id: u.department?.id || '' },
      email: u.email||'', phone: u.phone||'', status: u.status,
      specialization: u.specialization||'', licenseNumber: u.licenseNumber||'',
      consultationFee: u.consultationFee != null ? String(u.consultationFee) : '',
    });
    setPerms(new Set(u.permissions || []));
    setEditId(u.id); setStep(0); setError(''); setView('edit');
  }

  // ── Open permissions editor directly ──
  async function openPermissions(u) {
    try {
      const res = await api.get(`/users/${u.id}/permissions`);
      setPerms(new Set(res.data));
    } catch { setPerms(new Set(u.permissions || [])); }
    setSavedUser(u); setView('permissions');
  }

  function set(f, v) { setForm(x => ({ ...x, [f]: v })); }

  // ── Step 1 validation ──
  function validateStep0() {
    if (!form.firstName.trim()) return 'First Name is required';
    if (!form.lastName.trim())  return 'Last Name is required';
    if (!form.username.trim())  return 'Username is required';
    if (!editId && !form.password.trim()) return 'Password is required';
    if (!editId && form.password.length < 6) return 'Password must be at least 6 characters';
    if (!editId && form.password !== form.confirmPassword) return 'Passwords do not match';
    return null;
  }
  function validateStep1() {
    if (!form.role) return 'Please select a role';
    return null;
  }

  function nextStep() {
    const err = step === 0 ? validateStep0() : step === 1 ? validateStep1() : null;
    if (err) { setError(err); return; }
    setError('');
    if (step === 1 && !editId) {
      // auto-load default permissions for the chosen role
      setPerms(new Set(ROLE_DEFAULTS[form.role] || []));
    }
    setStep(s => s + 1);
  }
  function prevStep() { setError(''); setStep(s => s - 1); }

  // ── Save user (steps 0+1 data) ──
  async function saveUser() {
    setSaving(true); setError('');
    try {
      const payload = {
        username: form.username, firstName: form.firstName, lastName: form.lastName,
        role: form.role, email: form.email, phone: form.phone, status: form.status,
        department: form.department?.id ? { id: Number(form.department.id) } : null,
        password: form.password || undefined,
        specialization: form.specialization || null,
        licenseNumber: form.licenseNumber || null,
        consultationFee: form.consultationFee !== '' ? Number(form.consultationFee) : null,
      };
      let saved;
      if (editId) {
        saved = (await api.put(`/users/${editId}`, payload)).data;
      } else {
        saved = (await api.post('/users', payload)).data;
      }
      setSavedUser(saved);
      // Save permissions immediately
      await api.put(`/users/${saved.id}/permissions`, { permissions: [...permissions] });
      await load();
      setView('list');
    } catch (e) { setError(errorText(e)); }
    finally { setSaving(false); }
  }

  // ── Save permissions only ──
  async function savePermissions() {
    if (!savedUser) return;
    setSaving(true);
    try {
      await api.put(`/users/${savedUser.id}/permissions`, { permissions: [...permissions] });
      await load(); setView('list');
    } catch { setError('Failed to save permissions'); }
    finally { setSaving(false); }
  }

  // ── Permission helpers ──
  function togglePerm(perm) {
    setPerms(prev => {
      const n = new Set(prev);
      n.has(perm) ? n.delete(perm) : n.add(perm);
      return n;
    });
  }
  function toggleModule(moduleKey) {
    const all = ACTIONS.map(a => `${moduleKey}_${a}`);
    const allOn = all.every(p => permissions.has(p));
    setPerms(prev => {
      const n = new Set(prev);
      all.forEach(p => allOn ? n.delete(p) : n.add(p));
      return n;
    });
  }
  function applyRoleDefaults() {
    setPerms(new Set(ROLE_DEFAULTS[form.role || savedUser?.role] || []));
  }
  function clearAll() { setPerms(new Set()); }
  function selectAll() { setPerms(new Set(MODULES.flatMap(m => ACTIONS.map(a => `${m.key}_${a}`)))); }

  // ── Password reset ──
  async function doResetPw() {
    if (!resetPw.pw || resetPw.pw.length < 6) { setError('Min 6 characters'); return; }
    if (resetPw.pw !== resetPw.pw2) { setError('Passwords do not match'); return; }
    try {
      await api.put(`/users/${resetPw.userId}/reset-password`, { password: resetPw.pw });
      setResetPw({ show:false, userId:null, name:'', pw:'', pw2:'' }); setError('');
    } catch { setError('Reset failed'); }
  }

  const filtered = users.filter(u => {
    const ms = !search || `${u.firstName} ${u.lastName} ${u.username} ${u.email}`.toLowerCase().includes(search.toLowerCase());
    const mf = filterRole === 'ALL' || u.role === filterRole;
    return ms && mf;
  });

  const roleOf = (val) => ROLES.find(r => r.value === val);

  // ══════════════════════════════════════════════════════════
  // PERMISSIONS VIEW
  // ══════════════════════════════════════════════════════════
  if (view === 'permissions') {
    const r = roleOf(savedUser?.role);
    return (
      <div style={s.page}>
        <div style={s.header}>
          <div>
            <h2 style={s.title}>Assign Permissions</h2>
            <p style={s.sub}>{savedUser?.firstName} {savedUser?.lastName} · <span style={{ color: r?.color }}>{r?.label}</span></p>
          </div>
          <button style={{ ...s.btnSec, display:'flex', alignItems:'center', gap:6 }} onClick={() => setView('list')}><ArrowLeft size={14} /> Back to Users</button>
        </div>

        <div style={s.card}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: 16 }}>
            <span style={{ color:'#64748b', fontSize: 13 }}>{permissions.size} permissions selected</span>
            <div style={{ display:'flex', gap: 8 }}>
              <button style={s.btnMini} onClick={applyRoleDefaults}>Role Defaults</button>
              <button style={s.btnMini} onClick={selectAll}>Select All</button>
              <button style={{ ...s.btnMini, color:'#f87171' }} onClick={clearAll}>Clear All</button>
            </div>
          </div>

          <PermissionGrid modules={MODULES} actions={ACTIONS} permissions={permissions}
            togglePerm={togglePerm} toggleModule={toggleModule} />

          {error && <div style={s.error}>{error}</div>}
          <div style={{ display:'flex', gap: 10, justifyContent:'flex-end', marginTop: 20 }}>
            <button style={s.btnSec} onClick={() => setView('list')}>Cancel</button>
            <button style={s.btnSave} onClick={savePermissions} disabled={saving}>
              {saving ? 'Saving...' : 'Save Permissions'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════
  // CREATE / EDIT WIZARD
  // ══════════════════════════════════════════════════════════
  if (view === 'create' || view === 'edit') {
    const isEdit = view === 'edit';
    return (
      <div style={s.page}>
        <div style={s.header}>
          <div>
            <h2 style={s.title}>{isEdit ? 'Edit User' : 'Create New User'}</h2>
            <p style={s.sub}>{isEdit ? `Editing: ${form.firstName} ${form.lastName}` : 'Follow the 3-step workflow'}</p>
          </div>
          <button style={{ ...s.btnSec, display:'flex', alignItems:'center', gap:6 }} onClick={() => setView('list')}><ArrowLeft size={14} /> Back</button>
        </div>

        {/* Step indicator */}
        <div style={{ display:'flex', alignItems:'center', marginBottom: 24, gap: 0 }}>
          {STEPS.map((label, i) => (
            <div key={i} style={{ display:'flex', alignItems:'center', flex: i < STEPS.length - 1 ? 1 : 'none' }}>
              <div style={{ display:'flex', alignItems:'center', gap: 10 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: '50%', display:'flex', alignItems:'center', justifyContent:'center',
                  fontWeight: 700, fontSize: 14,
                  background: i < step ? '#10b981' : i === step ? '#1e3a5f' : '#e2e8f0',
                  color: i <= step ? '#fff' : '#64748b',
                }}>
                  {i < step ? <Check size={12} /> : i + 1}
                </div>
                <div>
                  <div style={{ color: i === step ? '#0f172a' : i < step ? '#10b981' : '#64748b', fontSize: 13, fontWeight: 600 }}>{label}</div>
                </div>
              </div>
              {i < STEPS.length - 1 && (
                <div style={{ flex: 1, height: 2, background: i < step ? '#10b981' : '#e2e8f0', margin:'0 16px' }} />
              )}
            </div>
          ))}
        </div>

        <div style={s.card}>
          {/* ── STEP 0: User Details ── */}
          {step === 0 && (
            <div>
              <div style={s.sectionTitle}>Account Information</div>
              <div style={{ ...s.grid3, marginBottom: 14 }}>
                <div style={s.field}>
                  <label style={s.label}>Username *</label>
                  <input style={{ ...s.input, ...(isEdit ? { opacity:.6, cursor:'not-allowed' } : {}) }}
                    value={form.username} disabled={isEdit}
                    onChange={e => set('username', e.target.value.toLowerCase().replace(/\s/g,''))}
                    placeholder="e.g. john.doe" />
                </div>
                <div style={s.field}>
                  <label style={s.label}>Email</label>
                  <input style={s.input} type="email" value={form.email}
                    onChange={e => set('email', e.target.value)} placeholder="user@hospital.com" />
                </div>
                <div style={s.field}>
                  <label style={s.label}>Status</label>
                  <select style={s.select} value={form.status} onChange={e => set('status', e.target.value)}>
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </div>
              </div>
              {!isEdit && (
                <div style={{ ...s.grid2, marginBottom: 14 }}>
                  <div style={s.field}>
                    <label style={s.label}>Password *</label>
                    <input style={s.input} type="password" value={form.password}
                      onChange={e => set('password', e.target.value)} placeholder="Min 6 characters" />
                  </div>
                  <div style={s.field}>
                    <label style={s.label}>Confirm Password *</label>
                    <input style={s.input} type="password" value={form.confirmPassword}
                      onChange={e => set('confirmPassword', e.target.value)} placeholder="Re-enter password" />
                  </div>
                </div>
              )}

              <div style={{ borderTop:'1px solid #e2e8f0', marginBottom: 14, marginTop: 4 }} />
              <div style={s.sectionTitle}>Personal Information</div>
              <div style={{ ...s.grid3, marginBottom: 14 }}>
                <div style={s.field}>
                  <label style={s.label}>First Name *</label>
                  <input style={s.input} value={form.firstName}
                    onChange={e => set('firstName', e.target.value)} placeholder="First name" />
                </div>
                <div style={s.field}>
                  <label style={s.label}>Last Name *</label>
                  <input style={s.input} value={form.lastName}
                    onChange={e => set('lastName', e.target.value)} placeholder="Last name" />
                </div>
                <div style={s.field}>
                  <label style={s.label}>Phone</label>
                  <input style={{ ...s.input, borderColor: form.phone && phoneError(form.phone, false) ? '#ef4444' : undefined }}
                    value={form.phone} maxLength={10} inputMode="numeric"
                    onChange={e => set('phone', onlyDigits(e.target.value))}
                    onBlur={e => set('phone', normalizePhone(e.target.value))}
                    placeholder="10-digit mobile number" />
                  {form.phone && phoneError(form.phone, false) && <span style={{ color:'#ef4444', fontSize:11, marginTop:3, display:'block' }}>Enter valid 10-digit number</span>}
                </div>
              </div>

              {isEdit && form.role === 'DOCTOR' && (
                <>
                  <div style={{ borderTop:'1px solid #e2e8f0', marginBottom: 14, marginTop: 4 }} />
                  <div style={s.sectionTitle}>Doctor Details</div>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap: 14 }}>
                    <div style={s.field}>
                      <label style={s.label}>Specialization</label>
                      <input style={s.input} value={form.specialization}
                        onChange={e => set('specialization', e.target.value)}
                        placeholder="e.g. Cardiology, General Medicine" />
                    </div>
                    <div style={s.field}>
                      <label style={s.label}>License / Reg. Number</label>
                      <input style={s.input} value={form.licenseNumber}
                        onChange={e => set('licenseNumber', e.target.value)}
                        placeholder="Medical registration no." />
                    </div>
                    <div style={s.field}>
                      <label style={s.label}>Consultation Fee (₹)</label>
                      <input style={s.input} type="number" min="0" step="0.01" value={form.consultationFee}
                        onChange={e => set('consultationFee', e.target.value)}
                        placeholder="e.g. 500" />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── STEP 1: Assign Role ── */}
          {step === 1 && (
            <div>
              <div style={s.sectionTitle}>Select Role *</div>
              <p style={{ color:'#64748b', fontSize: 13, marginBottom: 20, marginTop: -8 }}>
                Each role controls what this user can see and do. Permissions will be pre-filled based on the role in the next step.
              </p>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap: 12, marginBottom: 20 }}>
                {ROLES.map(r => (
                  <button key={r.value} onClick={() => set('role', r.value)} style={{
                    background: form.role === r.value ? `${r.bg}` : '#f8fafc',
                    border: `2px solid ${form.role === r.value ? r.color : '#e2e8f0'}`,
                    borderRadius: 10, padding: '14px 16px', cursor:'pointer', textAlign:'left',
                    transition:'all .15s',
                  }}>
                    <div style={{ color: r.color, fontSize: 13, fontWeight: 700 }}>{r.label}</div>
                    <div style={{ color:'#64748b', fontSize: 11, marginTop: 4 }}>{roleDesc(r.value)}</div>
                  </button>
                ))}
              </div>

              <div style={{ borderTop:'1px solid #e2e8f0', marginBottom: 14, marginTop: 4 }} />
              <div style={s.sectionTitle}>Department Assignment</div>
              <div style={s.grid2}>
                <div style={s.field}>
                  <label style={s.label}>Department</label>
                  <select style={s.select} value={form.department?.id}
                    onChange={e => set('department', { id: e.target.value })}>
                    <option value="">— No specific department —</option>
                    {depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
              </div>

              {form.role === 'DOCTOR' && (
                <>
                  <div style={{ borderTop:'1px solid #374151', marginBottom: 14, marginTop: 16 }} />
                  <div style={s.sectionTitle}>Doctor Details</div>
                  <p style={{ color:'#64748b', fontSize: 12, margin:'-8px 0 14px' }}>
                    These details will appear in appointment booking.
                  </p>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap: 14 }}>
                    <div style={s.field}>
                      <label style={s.label}>Specialization</label>
                      <input style={s.input} value={form.specialization}
                        onChange={e => set('specialization', e.target.value)}
                        placeholder="e.g. Cardiology, General Medicine" />
                    </div>
                    <div style={s.field}>
                      <label style={s.label}>License / Reg. Number</label>
                      <input style={s.input} value={form.licenseNumber}
                        onChange={e => set('licenseNumber', e.target.value)}
                        placeholder="Medical registration no." />
                    </div>
                    <div style={s.field}>
                      <label style={s.label}>Consultation Fee (₹)</label>
                      <input style={s.input} type="number" min="0" step="0.01" value={form.consultationFee}
                        onChange={e => set('consultationFee', e.target.value)}
                        placeholder="e.g. 500" />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── STEP 2: Permissions ── */}
          {step === 2 && (
            <div>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: 16 }}>
                <div>
                  <div style={s.sectionTitle}>Module Permissions</div>
                  <p style={{ color:'#6b7280', fontSize: 12, margin:'-8px 0 0' }}>
                    Pre-filled with defaults for <span style={{ color: roleOf(form.role)?.color }}>{roleOf(form.role)?.label}</span>. Adjust as needed.
                  </p>
                </div>
                <div style={{ display:'flex', gap: 8 }}>
                  <button style={s.btnMini} onClick={applyRoleDefaults}>Role Defaults</button>
                  <button style={s.btnMini} onClick={selectAll}>Select All</button>
                  <button style={{ ...s.btnMini, color:'#f87171' }} onClick={clearAll}>Clear All</button>
                </div>
              </div>
              <p style={{ color:'#64748b', fontSize: 12, marginBottom: 14 }}>{permissions.size} permissions selected</p>
              <PermissionGrid modules={MODULES} actions={ACTIONS} permissions={permissions}
                togglePerm={togglePerm} toggleModule={toggleModule} />
            </div>
          )}

          {error && <div style={s.error}>{error}</div>}

          <div style={{ display:'flex', justifyContent:'space-between', marginTop: 24 }}>
            <div>
              {step > 0 && <button style={{ ...s.btnSec, display:'flex', alignItems:'center', gap:6 }} onClick={prevStep}><ArrowLeft size={14} /> Back</button>}
            </div>
            <div style={{ display:'flex', gap: 10 }}>
              <button style={s.btnSec} onClick={() => setView('list')}>Cancel</button>
              {step < 2
                ? <button style={{ ...s.btnPrimary, display:'flex', alignItems:'center', gap:6 }} onClick={nextStep}>Next <ArrowRight size={14} /></button>
                : <button style={s.btnSave} onClick={saveUser} disabled={saving}>
                    {saving ? 'Saving...' : isEdit ? 'Update User' : 'Create User'}
                  </button>
              }
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════
  // LIST VIEW
  // ══════════════════════════════════════════════════════════
  return (
    <div style={s.page}>
      <div style={s.header}>
        <div style={{ flexShrink: 0 }}>
          <h2 style={s.title}>User Management</h2>
          <p style={s.sub}>Control access · {users.length} users registered</p>
        </div>
        <div style={{ position:'relative', flex:'1 1 0', maxWidth:340, minWidth:180 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round"
            style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', pointerEvents:'none' }}>
            <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
          </svg>
          <input
            placeholder="Search users, roles…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0',
                     borderRadius:8, padding:'8px 12px 8px 32px',
                     color:'#0f172a', fontSize:13, outline:'none', boxSizing:'border-box' }}
          />
        </div>
        <div style={{ marginLeft:'auto' }}>
          <button style={s.btnPrimary} onClick={startCreate}>+ Create User</button>
        </div>
      </div>



      {/* Role stats */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap: 12, marginBottom: 20 }}>
        {ROLES.map(r => {
          const count = users.filter(u => u.role === r.value).length;
          return (
            <div key={r.value} style={{ background:'#ffffff', borderRadius: 8, padding: '12px 16px', display:'flex', justifyContent:'space-between', alignItems:'center',
              border: `1px solid ${count > 0 ? r.color + '33' : '#e2e8f0'}`, boxShadow:'0 1px 3px rgba(0,0,0,0.04)' }}>
              <div>
                <div style={{ color:'#64748b', fontSize: 11, marginBottom: 2 }}>{r.label}</div>
                <div style={{ color: count > 0 ? r.color : '#94a3b8', fontSize: 22, fontWeight: 700 }}>{count}</div>
              </div>
              <div style={{ display:'flex', alignItems:'center' }}>{roleIcon(r.value)}</div>
            </div>
          );
        })}
      </div>

      {/* Filters */}
      <div style={{ display:'flex', gap: 10, marginBottom: 16 }}>
        <input style={{ ...s.input, flex: 1 }} placeholder="Search by name, username, email..."
          value={search} onChange={e => setSearch(e.target.value)} />
        <select style={s.select} value={filterRole} onChange={e => setFilter(e.target.value)}>
          <option value="ALL">All Roles</option>
          {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>

      {/* Table */}
      <div style={s.card}>
        <table style={s.table}>
          <thead>
            <tr>
              {['Username','Full Name','Role','Department','Contact','Permissions','Status','Actions'].map(h => (
                <th key={h} style={s.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={8} style={{ ...s.td, textAlign:'center', color:'#6b7280', padding: 40 }}>No users found</td></tr>
            ) : filtered.map(u => {
              const r = roleOf(u.role);
              return (
                <tr key={u.id}>
                  <td style={s.td}>
                    <div style={{ background:'rgba(29,78,216,0.1)', color:'#1e3a5f', display:'inline-block', padding:'2px 8px', borderRadius: 4, fontFamily:'monospace', fontSize: 12, fontWeight: 600 }}>
                      {u.username}
                    </div>
                  </td>
                  <td style={s.td}>
                    <div style={{ fontWeight: 600, color:'#0f172a' }}>{u.firstName} {u.lastName}</div>
                    <div style={{ color:'#64748b', fontSize: 11 }}>{u.email}</div>
                  </td>
                  <td style={s.td}>
                    <span style={{ padding:'3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: r?.bg, color: r?.color }}>
                      {r?.label}
                    </span>
                  </td>
                  <td style={s.td}>{u.department?.name || '—'}</td>
                  <td style={s.td}>
                    <div style={{ color:'#1e293b', fontSize: 12 }}>{u.phone || '—'}</div>
                  </td>
                  <td style={s.td}>
                    <span style={{ color:'#1e3a5f', fontSize: 12, cursor:'pointer', textDecoration:'underline' }}
                      onClick={() => openPermissions(u)}>
                      {(u.permissions?.length || 0)} perms
                    </span>
                  </td>
                  <td style={s.td}>
                    <span style={{ padding:'3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600,
                      background: u.status==='ACTIVE'?'rgba(16,185,129,.15)':'rgba(239,68,68,.15)',
                      color:      u.status==='ACTIVE'?'#10b981':'#ef4444' }}>
                      {u.status}
                    </span>
                  </td>
                  <td style={s.td}>
                    <button style={s.actBtn} onClick={() => startEdit(u)}>Edit</button>
                    <button style={{ ...s.actBtn, color:'#8b5cf6' }} onClick={() => openPermissions(u)}>Permissions</button>
                    <button style={{ ...s.actBtn, color:'#f59e0b' }}
                      onClick={() => setResetPw({ show:true, userId:u.id, name:`${u.firstName} ${u.lastName}`, pw:'', pw2:'' })}>
                      Reset PW
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Reset Password Modal */}
      {resetPw.show && (
        <div style={s.overlay} onClick={e => e.target === e.currentTarget && setResetPw(r => ({ ...r, show:false }))}>
          <div style={{ background:'#ffffff', borderRadius: 12, padding: 28, width: 380, border:'1px solid #e2e8f0', boxShadow:'0 4px 24px rgba(0,0,0,0.12)' }}>
            <div style={{ color:'#0f172a', fontSize: 16, fontWeight: 700, marginBottom: 4 }}>Reset Password</div>
            <div style={{ color:'#64748b', fontSize: 13, marginBottom: 20 }}>{resetPw.name}</div>
            <div style={{ ...s.field, marginBottom: 14 }}>
              <label style={s.label}>New Password</label>
              <input style={s.input} type="password" value={resetPw.pw}
                onChange={e => setResetPw(r => ({ ...r, pw: e.target.value }))} placeholder="Min 6 characters" />
            </div>
            <div style={{ ...s.field, marginBottom: 14 }}>
              <label style={s.label}>Confirm Password</label>
              <input style={s.input} type="password" value={resetPw.pw2}
                onChange={e => setResetPw(r => ({ ...r, pw2: e.target.value }))} placeholder="Re-enter password" />
            </div>
            {error && <div style={s.error}>{error}</div>}
            <div style={{ display:'flex', gap: 10, justifyContent:'flex-end', marginTop: 16 }}>
              <button style={s.btnSec} onClick={() => { setResetPw(r=>({...r,show:false})); setError(''); }}>Cancel</button>
              <button style={s.btnSave} onClick={doResetPw}>Reset Password</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Permission Grid Component ─────────────────────────────────────────────────
function PermissionGrid({ modules, actions, permissions, togglePerm, toggleModule }) {
  return (
    <div style={{ overflowX:'auto' }}>
      <table style={{ width:'100%', borderCollapse:'collapse' }}>
        <thead>
          <tr>
            <th style={{ textAlign:'left', color:'#374151', fontSize: 11, fontWeight: 600, padding:'8px 12px', borderBottom:'1px solid #e2e8f0', width: 180, background:'#f8fafc' }}>MODULE</th>
            {actions.map(a => (
              <th key={a} style={{ textAlign:'center', color:'#374151', fontSize: 11, fontWeight: 600, padding:'8px 12px', borderBottom:'1px solid #e2e8f0', background:'#f8fafc' }}>{a}</th>
            ))}
            <th style={{ textAlign:'center', color:'#374151', fontSize: 11, fontWeight: 600, padding:'8px 12px', borderBottom:'1px solid #e2e8f0', background:'#f8fafc' }}>ALL</th>
          </tr>
        </thead>
        <tbody>
          {modules.map(m => {
            const allOn = actions.every(a => permissions.has(`${m.key}_${a}`));
            const someOn = actions.some(a => permissions.has(`${m.key}_${a}`));
            return (
              <tr key={m.key} style={{ borderBottom:'1px solid #e2e8f0' }}>
                <td style={{ padding:'10px 12px', color:'#1e293b', fontSize: 13 }}>
                  <span style={{ marginRight: 8 }}>{m.icon}</span>{m.label}
                </td>
                {actions.map(a => {
                  const perm = `${m.key}_${a}`;
                  const on = permissions.has(perm);
                  return (
                    <td key={a} style={{ textAlign:'center', padding:'10px 12px' }}>
                      <button onClick={() => togglePerm(perm)} style={{
                        width: 22, height: 22, borderRadius: 4, border: `2px solid ${on ? '#1e3a5f' : '#e2e8f0'}`,
                        background: on ? '#1e3a5f' : 'transparent', cursor:'pointer',
                        display:'inline-flex', alignItems:'center', justifyContent:'center',
                        color:'#fff', fontSize: 12,
                      }}>{on ? <Check size={12} /> : ''}</button>
                    </td>
                  );
                })}
                <td style={{ textAlign:'center', padding:'10px 12px' }}>
                  <button onClick={() => toggleModule(m.key)} style={{
                    width: 22, height: 22, borderRadius: 4,
                    border: `2px solid ${allOn ? '#10b981' : someOn ? '#d97706' : '#e2e8f0'}`,
                    background: allOn ? '#10b981' : someOn ? '#f59e0b33' : 'transparent',
                    cursor:'pointer', display:'inline-flex', alignItems:'center', justifyContent:'center',
                    color:'#fff', fontSize: 12,
                  }}>{allOn ? <Check size={12} /> : someOn ? '−' : ''}</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function roleDesc(role) {
  const map = {
    ADMIN: 'Full system access',
    RECEPTIONIST: 'Front desk, appointments, check-in',
    DOCTOR: 'Consultation, orders, EMR',
    NURSE: 'Vitals, nursing care, IPD',
    LAB_TECHNICIAN: 'Lab orders & results',
    RADIOLOGIST: 'Radiology orders & reports',
    PHARMACIST: 'Dispensing & pharmacy master',
    CASHIER: 'Billing & payments',
    INSURANCE_COORDINATOR: 'Insurance claims & approvals',
  };
  return map[role] || '';
}

function roleIcon(role) {
  const map = {
    ADMIN: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
    RECEPTIONIST: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
    DOCTOR: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4.8 2.3A.3.3 0 105 2H4a2 2 0 00-2 2v5a6 6 0 006 6 6 6 0 006-6V4a2 2 0 00-2-2h-1a.2.2 0 10.3.3"/><path d="M8 15v1a6 6 0 006 6v0a6 6 0 006-6v-4"/><circle cx="20" cy="10" r="2"/></svg>,
    NURSE: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4.8 2.3A.3.3 0 105 2H4a2 2 0 00-2 2v5a6 6 0 006 6 6 6 0 006-6V4a2 2 0 00-2-2h-1a.2.2 0 10.3.3"/><path d="M8 15v1a6 6 0 006 6v0a6 6 0 006-6v-4"/><circle cx="20" cy="10" r="2"/></svg>,
    LAB_TECHNICIAN: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14.5 2v17.5c0 1.4-1.1 2.5-2.5 2.5s-2.5-1.1-2.5-2.5V2"/><path d="M8.5 2h7"/><path d="M14.5 16h-5"/></svg>,
    RADIOLOGIST: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>,
    PHARMACIST: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10.5 20H4a2 2 0 01-2-2V5c0-1.1.9-2 2-2h3.93a2 2 0 011.66.9l.82 1.2a2 2 0 001.66.9H20a2 2 0 012 2v2"/><circle cx="18" cy="18" r="3"/><path d="M18 15v6M15 18h6"/></svg>,
    CASHIER: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>,
    INSURANCE_COORDINATOR: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>,
  };
  return map[role] || <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>;
}

const s = {
  page: { padding: 24 },
  header: { display:'flex', justifyContent:'space-between', alignItems:'center', gap:16, marginBottom: 20 },
  title: { color:'#0f172a', fontSize: 22, fontWeight: 700, margin:'0 0 4px' },
  sub: { color:'#64748b', fontSize: 13, margin: 0 },
  btnPrimary: { background:'#1e3a5f', color:'#fff', border:'none', borderRadius: 8, padding:'10px 20px', fontSize: 14, fontWeight: 600, cursor:'pointer' },
  btnSave: { background:'#0d9488', color:'#fff', border:'none', borderRadius: 8, padding:'10px 20px', fontSize: 14, fontWeight: 600, cursor:'pointer' },
  btnSec: { background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius: 8, padding:'10px 20px', fontSize: 14, cursor:'pointer' },
  btnMini: { background:'#f1f5f9', color:'#374151', border:'1px solid #e2e8f0', borderRadius: 6, padding:'5px 12px', fontSize: 12, cursor:'pointer' },
  card: { background:'#ffffff', borderRadius: 12, padding: 24, border:'1px solid #e2e8f0', boxShadow:'0 1px 3px rgba(0,0,0,0.04)' },
  sectionTitle: { color:'#1e3a5f', fontSize: 12, fontWeight: 700, textTransform:'uppercase', letterSpacing: 1, marginBottom: 12 },
  grid2: { display:'grid', gridTemplateColumns:'1fr 1fr', gap: 14 },
  grid3: { display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap: 14 },
  field: { display:'flex', flexDirection:'column', gap: 4 },
  label: { color:'#64748b', fontSize: 12, fontWeight: 500 },
  input: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius: 6, padding:'8px 10px', color:'#0f172a', fontSize: 14, outline:'none' },
  select: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius: 6, padding:'8px 10px', color:'#0f172a', fontSize: 14, outline:'none' },
  table: { width:'100%', borderCollapse:'collapse' },
  th: { textAlign:'left', color:'#374151', fontSize: 11, fontWeight: 600, padding:'12px 14px', borderBottom:'1px solid #e2e8f0', textTransform:'uppercase', letterSpacing:.5, background:'#f8fafc' },
  td: { color:'#1e293b', fontSize: 13, padding:'12px 14px', borderBottom:'1px solid #e2e8f0' },
  actBtn: { background:'transparent', color:'#1e3a5f', border:'none', fontSize: 12, cursor:'pointer', padding:'2px 8px', marginRight: 4 },
  overlay: { position:'fixed', inset:0, background:'rgba(0,0,0,0.4)', display:'flex', alignItems:'center', justifyContent:'center', zIndex: 1000 },
  error: { color:'#dc2626', fontSize: 13, marginTop: 10 },
};
