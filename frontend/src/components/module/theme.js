// Colours and styles shared by the ICU, Billing, Insurance, Discharge, MRD, Follow-Up and Clinical Records screens.

export const C = {
  navy: '#1e3a5f', teal: '#0d9488', red: '#dc2626', green: '#059669', amber: '#d97706', purple: '#7c3aed',
  ink: '#0f172a', text: '#1e293b', label: '#374151', sub: '#64748b', faint: '#94a3b8',
  line: '#e2e8f0', soft: '#f1f5f9', field: '#f8fafc', white: '#ffffff',
};

export const TONES = {
  green:  { bg: '#f0fdf4', text: '#059669', border: '#bbf7d0' },
  red:    { bg: '#fef2f2', text: '#dc2626', border: '#fecaca' },
  orange: { bg: '#fffbeb', text: '#b45309', border: '#fde68a' },
  blue:   { bg: '#eff6ff', text: '#1e3a5f', border: '#bfdbfe' },
  gray:   { bg: '#f8fafc', text: '#64748b', border: '#e2e8f0' },
  purple: { bg: '#faf5ff', text: '#7c3aed', border: '#e9d5ff' },
};

export const S = {
  page:     { position: 'relative', display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: C.soft },
  header:   { display: 'flex', alignItems: 'center', gap: 14, padding: '12px 20px', background: C.white, borderBottom: `1px solid ${C.line}`, flexShrink: 0 },
  title:    { color: C.ink, fontSize: 18, fontWeight: 700, margin: '0 0 2px', whiteSpace: 'nowrap' },
  sub:      { color: C.sub, fontSize: 12, margin: 0 },
  scroll:   { flex: 1, overflowY: 'auto', padding: '14px 20px 88px' },  // room for the chat button

  card:     { background: C.white, border: `1px solid ${C.line}`, borderRadius: 10, padding: 16, minWidth: 0 },
  cardHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 },
  cardTitle:{ color: C.ink, fontSize: 14, fontWeight: 700, margin: 0 },

  table:    { width: '100%', borderCollapse: 'collapse' },
  tableWrap:{ background: C.white, borderRadius: 10, overflow: 'auto', border: `1px solid ${C.line}`, boxShadow: '0 1px 3px rgba(0,0,0,0.04)' },
  th:       { padding: '10px 14px', textAlign: 'left', background: C.field, color: C.sub, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: `1px solid ${C.line}`, whiteSpace: 'nowrap' },
  td:       { padding: '10px 14px', color: C.text, fontSize: 13, verticalAlign: 'middle', borderBottom: `1px solid ${C.soft}` },
  number:   { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontWeight: 700, color: C.navy, fontSize: 12, whiteSpace: 'nowrap' },

  // Not in capitals: that would turn µL into ML and mmHg into MMHG.
  label:    { display: 'block', color: '#475569', fontSize: 12, fontWeight: 600, marginBottom: 5 },
  input:    { width: '100%', background: C.field, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 11px', color: C.ink, fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' },
  // backgroundColor, not background: the arrow of a select is a background image from index.css.
  select:   { width: '100%', backgroundColor: C.field, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 11px', color: C.ink, fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' },
};

export const grid = (columns, gap = 12) => ({ display: 'grid', gridTemplateColumns: typeof columns === 'number' ? `repeat(${columns}, minmax(0, 1fr))` : columns, gap });
