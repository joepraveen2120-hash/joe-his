import { useState, useRef, useEffect } from 'react';

/**
 * FilterPanel — slide-down filter panel triggered by a "Filter" button.
 *
 * Props:
 *   filters        — object: { search, fromDate, toDate, status, [extra keys] }
 *   onApply(f)     — called with the final filter object when "Apply Now" clicked
 *   onReset()      — called when "Reset" clicked
 *   statusOptions  — array of { value, label } for status dropdown
 *   extraFilters   — optional JSX rendered inside the panel after Status
 *   activeCount    — number of active filters (shows badge on button)
 */
export default function FilterPanel({
  filters = {},
  onApply,
  onReset,
  statusOptions = [],
  extraFilters = null,
  activeCount = 0,
}) {
  const [open, setOpen]     = useState(false);
  const [draft, setDraft]   = useState(filters);
  const panelRef            = useRef(null);

  // Sync draft when filters prop changes externally
  useEffect(() => { setDraft(filters); }, [JSON.stringify(filters)]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const set = (key, val) => setDraft(d => ({ ...d, [key]: val }));

  const handleApply = () => {
    onApply(draft);
    setOpen(false);
  };

  const handleReset = () => {
    const empty = Object.fromEntries(Object.keys(draft).map(k => [k, '']));
    setDraft(empty);
    onReset();
    setOpen(false);
  };

  const count = activeCount || Object.values(filters).filter(v => v && v !== 'ALL').length;

  return (
    <div ref={panelRef} style={{ position: 'relative' }}>
      {/* Trigger button */}
      <button onClick={() => setOpen(o => !o)} style={{ ...fp.btn, ...(open ? fp.btnOpen : {}) }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <line x1="4" y1="6" x2="20" y2="6"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="11" y1="18" x2="13" y2="18"/>
        </svg>
        Filter
        {count > 0 && (
          <span style={fp.badge}>{count}</span>
        )}
      </button>

      {/* Panel */}
      {open && (
        <div style={fp.panel}>
          <div style={fp.header}>
            <span style={fp.headerTitle}>Filter</span>
            <button onClick={() => setOpen(false)} style={fp.closeBtn}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>

          <div style={fp.body}>
            {/* Date Range */}
            <div style={fp.section}>
              <div style={fp.sectionLabel}>Select Date</div>
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <div style={{ flex: 1 }}>
                  <div style={fp.fieldLabel}>From:</div>
                  <div style={fp.inputWrap}>
                    <input type="date" value={draft.fromDate || ''} onChange={e => set('fromDate', e.target.value)}
                      style={fp.dateInput} />
                  </div>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={fp.fieldLabel}>To:</div>
                  <div style={fp.inputWrap}>
                    <input type="date" value={draft.toDate || ''} onChange={e => set('toDate', e.target.value)}
                      style={fp.dateInput} />
                  </div>
                </div>
              </div>
              {(draft.fromDate || draft.toDate) && (
                <button onClick={() => { set('fromDate', ''); set('toDate', ''); }} style={fp.clearLink}>Clear</button>
              )}
            </div>

            {/* Status */}
            {statusOptions.length > 0 && (
              <div style={fp.section}>
                <div style={fp.sectionLabel}>Status</div>
                <div style={fp.inputWrap}>
                  <select value={draft.status || 'ALL'} onChange={e => set('status', e.target.value)} style={fp.select}>
                    <option value="ALL">All Statuses</option>
                    {statusOptions.map(o => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5" style={fp.selectArrow}>
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </div>
                {draft.status && draft.status !== 'ALL' && (
                  <button onClick={() => set('status', 'ALL')} style={fp.clearLink}>Clear</button>
                )}
              </div>
            )}

            {/* Extra filters slot */}
            {extraFilters && (
              <div style={fp.section}>{extraFilters(draft, set)}</div>
            )}

            {/* Search */}
            <div style={fp.section}>
              <div style={fp.sectionLabel}>Search by Keywords</div>
              <div style={{ position: 'relative' }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round"
                  style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
                  <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
                </svg>
                <input placeholder="Search…" value={draft.search || ''} onChange={e => set('search', e.target.value)}
                  style={{ ...fp.input, paddingLeft: 32 }} />
              </div>
              {draft.search && (
                <button onClick={() => set('search', '')} style={fp.clearLink}>Clear</button>
              )}
            </div>
          </div>

          {/* Footer */}
          <div style={fp.footer}>
            <button onClick={handleReset} style={fp.resetBtn}>Reset</button>
            <button onClick={handleApply} style={fp.applyBtn}>Apply Now</button>
          </div>
        </div>
      )}
    </div>
  );
}

const fp = {
  btn: {
    display: 'flex', alignItems: 'center', gap: 7,
    background: '#ffffff', border: '1px solid #e2e8f0',
    borderRadius: 8, padding: '8px 14px',
    color: '#374151', fontSize: 13, fontWeight: 500,
    cursor: 'pointer', position: 'relative',
  },
  btnOpen: {
    background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e3a5f',
  },
  badge: {
    position: 'absolute', top: -6, right: -6,
    background: '#1e3a5f', color: '#fff',
    borderRadius: '50%', width: 16, height: 16,
    fontSize: 10, fontWeight: 700,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  panel: {
    position: 'absolute', top: 'calc(100% + 8px)', right: 0,
    width: 320, background: '#ffffff',
    border: '1px solid #e2e8f0', borderRadius: 12,
    boxShadow: '0 8px 24px rgba(0,0,0,0.10)',
    zIndex: 1000,
    overflow: 'hidden',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '14px 16px 12px',
    borderBottom: '1px solid #f1f5f9',
  },
  headerTitle: { color: '#0f172a', fontSize: 14, fontWeight: 600 },
  closeBtn: {
    background: 'none', border: 'none', cursor: 'pointer',
    padding: 4, borderRadius: 4,
    display: 'flex', alignItems: 'center',
  },
  body: {
    padding: '4px 0 0',
    maxHeight: 420, overflowY: 'auto',
  },
  section: {
    padding: '12px 16px',
    borderBottom: '1px solid #f8fafc',
    position: 'relative',
  },
  sectionLabel: {
    color: '#94a3b8', fontSize: 11, fontWeight: 600,
    textTransform: 'uppercase', letterSpacing: '0.06em',
    marginBottom: 8,
  },
  fieldLabel: {
    color: '#374151', fontSize: 12, fontWeight: 500, marginBottom: 5,
  },
  inputWrap: { position: 'relative' },
  dateInput: {
    width: '100%', background: '#f8fafc', border: '1px solid #e2e8f0',
    borderRadius: 8, padding: '9px 12px', color: '#0f172a',
    fontSize: 13, outline: 'none', boxSizing: 'border-box',
    colorScheme: 'light',
  },
  select: {
    width: '100%', background: '#f8fafc', border: '1px solid #e2e8f0',
    borderRadius: 8, padding: '9px 36px 9px 12px', color: '#0f172a',
    fontSize: 13, outline: 'none', appearance: 'none', cursor: 'pointer',
    boxSizing: 'border-box',
  },
  selectArrow: {
    position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
    pointerEvents: 'none',
  },
  input: {
    width: '100%', background: '#f8fafc', border: '1px solid #e2e8f0',
    borderRadius: 8, padding: '9px 12px', color: '#0f172a',
    fontSize: 13, outline: 'none', boxSizing: 'border-box',
    fontFamily: 'inherit',
  },
  clearLink: {
    background: 'none', border: 'none', color: '#1e3a5f',
    fontSize: 11, fontWeight: 500, cursor: 'pointer',
    padding: '4px 0 0', display: 'block',
  },
  footer: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '12px 16px',
    borderTop: '1px solid #f1f5f9',
    background: '#fafafa',
  },
  resetBtn: {
    background: '#ffffff', border: '1px solid #e2e8f0',
    borderRadius: 8, padding: '8px 18px',
    color: '#374151', fontSize: 13, fontWeight: 500, cursor: 'pointer',
  },
  applyBtn: {
    background: '#1e3a5f', border: 'none',
    borderRadius: 8, padding: '8px 22px',
    color: '#ffffff', fontSize: 13, fontWeight: 600, cursor: 'pointer',
  },
};
