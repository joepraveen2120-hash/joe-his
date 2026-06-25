export default function ICU() {
  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' }}>
      <div style={{ display:'flex', alignItems:'center', gap:16, padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
        <div style={{ flex:1 }}>
          <h2 style={{ color:'#0f172a', fontSize:18, fontWeight:700, margin:'0 0 2px' }}>ICU</h2>
          <p style={{ color:'#64748b', fontSize:12, margin:0 }}>Intensive care unit management</p>
        </div>
      </div>
      <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', gap:16 }}>
        <div style={{ width:64, height:64, borderRadius:16, background:'rgba(239,68,68,0.08)', display:'flex', alignItems:'center', justifyContent:'center' }}>
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="1.5" strokeLinecap="round">
            <polyline points="3,17 9,11 13,15 21,7"/><path d="M12 7h4v4"/>
          </svg>
        </div>
        <div style={{ textAlign:'center' }}>
          <div style={{ color:'#0f172a', fontSize:18, fontWeight:700, marginBottom:6 }}>ICU Module</div>
          <div style={{ color:'#64748b', fontSize:13 }}>This module is under development.</div>
        </div>
        <div style={{ background:'rgba(245,158,11,0.1)', border:'1px solid rgba(245,158,11,0.3)', borderRadius:8, padding:'8px 20px', color:'#d97706', fontSize:12, fontWeight:600 }}>
          Coming Soon
        </div>
      </div>
    </div>
  );
}
