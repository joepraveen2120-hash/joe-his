export default function Insurance() {
  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', background:'#f1f5f9' }}>
      <div style={{ display:'flex', alignItems:'center', gap:16, padding:'12px 20px', background:'#fff', borderBottom:'1px solid #e2e8f0', flexShrink:0 }}>
        <div style={{ flex:1 }}>
          <h2 style={{ color:'#0f172a', fontSize:18, fontWeight:700, margin:'0 0 2px' }}>Insurance</h2>
          <p style={{ color:'#64748b', fontSize:12, margin:0 }}>Insurance claims and management</p>
        </div>
      </div>
      <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', gap:16 }}>
        <div style={{ width:64, height:64, borderRadius:16, background:'rgba(16,185,129,0.08)', display:'flex', alignItems:'center', justifyContent:'center' }}>
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="1.5" strokeLinecap="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          </svg>
        </div>
        <div style={{ textAlign:'center' }}>
          <div style={{ color:'#0f172a', fontSize:18, fontWeight:700, marginBottom:6 }}>Insurance Module</div>
          <div style={{ color:'#64748b', fontSize:13 }}>This module is under development.</div>
        </div>
        <div style={{ background:'rgba(245,158,11,0.1)', border:'1px solid rgba(245,158,11,0.3)', borderRadius:8, padding:'8px 20px', color:'#d97706', fontSize:12, fontWeight:600 }}>
          Coming Soon
        </div>
      </div>
    </div>
  );
}
