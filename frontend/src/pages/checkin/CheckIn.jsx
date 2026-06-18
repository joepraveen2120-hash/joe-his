import { useState, useEffect } from 'react';
import api from '../../utils/api';

const queueStatuses = ['BOOKED','CHECKED_IN','IN_PROGRESS','COMPLETED'];

export default function CheckIn() {
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch]   = useState('');
  const [today]               = useState(new Date().toISOString().split('T')[0]);

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try { const r = await api.get(`/appointments?date=${today}`); setRows(r.data); }
    catch { setRows([]); } finally { setLoading(false); }
  };

  const checkIn = async (appt) => {
    if (appt.status !== 'BOOKED') return;
    try {
      await api.patch(`/appointments/${appt.id}/status?status=CHECKED_IN`);
      load();
    } catch {}
  };

  const markNoShow = async (appt) => {
    try { await api.patch(`/appointments/${appt.id}/status?status=NO_SHOW`); load(); } catch {}
  };

  const filtered = rows.filter(a =>
    `${a.patient?.firstName} ${a.patient?.lastName} ${a.patient?.mrn} ${a.appointmentNumber}`
      .toLowerCase().includes(search.toLowerCase())
  );

  const waiting    = rows.filter(r=>r.status==='BOOKED').length;
  const checkedIn  = rows.filter(r=>r.status==='CHECKED_IN').length;
  const inProgress = rows.filter(r=>r.status==='IN_PROGRESS').length;
  const completed  = rows.filter(r=>r.status==='COMPLETED').length;

  return (
    <div>
      <div style={s.header}>
        <div><h2 style={s.title}>Patient Check-In</h2><p style={s.sub}>Today: {new Date().toDateString()}</p></div>
        <button style={s.btnRefresh} onClick={load}>↻ Refresh</button>
      </div>

      {/* Queue stats */}
      <div style={s.statsRow}>
        {[
          {label:'Waiting',    count:waiting,    color:'#3b82f6'},
          {label:'Checked In', count:checkedIn,  color:'#10b981'},
          {label:'In Progress',count:inProgress, color:'#f59e0b'},
          {label:'Completed',  count:completed,  color:'#6b7280'},
        ].map(st=>(
          <div key={st.label} style={{...s.statCard, borderTop:`3px solid ${st.color}`}}>
            <p style={{color:'#9ca3af',fontSize:12,margin:'0 0 4px'}}>{st.label}</p>
            <p style={{color:st.color,fontSize:28,fontWeight:700,margin:0}}>{st.count}</p>
          </div>
        ))}
      </div>

      <input style={s.search} placeholder="Search by patient name, MRN, appointment number..."
        value={search} onChange={e=>setSearch(e.target.value)} />

      <div style={s.card}>
        <table style={s.table}>
          <thead>
            <tr>{['Token','Appt. No','Patient','MRN','Doctor','Time','Arrival Time','Status','Action'].map(h=><th key={h} style={s.th}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {loading ? <tr><td colSpan={9} style={s.empty}>Loading...</td></tr>
            : filtered.length===0 ? <tr><td colSpan={9} style={s.empty}>No appointments found</td></tr>
            : filtered.map((a,i)=>(
              <tr key={a.id} style={{...s.tr,...(a.status==='CHECKED_IN'?{background:'rgba(16,185,129,.05)'}:{})}}>
                <td style={s.td}><span style={s.token}>{String(i+1).padStart(3,'0')}</span></td>
                <td style={s.td}><span style={s.code}>{a.appointmentNumber}</span></td>
                <td style={s.td}><strong style={{color:'#f3f4f6'}}>{a.patient?.firstName} {a.patient?.lastName}</strong></td>
                <td style={s.td}><span style={s.mrn}>{a.patient?.mrn}</span></td>
                <td style={s.td}>Dr. {a.doctor?.firstName} {a.doctor?.lastName}</td>
                <td style={s.td}>{a.appointmentTime}</td>
                <td style={s.td}>{a.arrivalTime || '—'}</td>
                <td style={s.td}>
                  <span style={{fontSize:11,padding:'3px 10px',borderRadius:12,
                    background:a.status==='BOOKED'?'rgba(59,130,246,.15)':a.status==='CHECKED_IN'?'rgba(16,185,129,.15)':a.status==='IN_PROGRESS'?'rgba(245,158,11,.15)':'rgba(107,114,128,.15)',
                    color:a.status==='BOOKED'?'#3b82f6':a.status==='CHECKED_IN'?'#10b981':a.status==='IN_PROGRESS'?'#f59e0b':'#6b7280'}}>
                    {a.status?.replace(/_/g,' ')}
                  </span>
                </td>
                <td style={s.td}>
                  {a.status==='BOOKED' && (
                    <>
                      <button style={{...s.act,background:'rgba(16,185,129,.1)',color:'#10b981',borderColor:'#10b981'}} onClick={()=>checkIn(a)}>✓ Check In</button>
                      <button style={{...s.act,color:'#ef4444'}} onClick={()=>markNoShow(a)}>No Show</button>
                    </>
                  )}
                  {a.status==='CHECKED_IN' && <span style={{color:'#10b981',fontSize:12}}>✓ Checked In</span>}
                  {a.status==='IN_PROGRESS' && <span style={{color:'#f59e0b',fontSize:12}}>● In Progress</span>}
                  {a.status==='COMPLETED'   && <span style={{color:'#6b7280',fontSize:12}}>✓ Done</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const s = {
  header:{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:20},
  title:{color:'#f9fafb',fontSize:22,fontWeight:700,margin:'0 0 4px'},sub:{color:'#6b7280',fontSize:13,margin:0},
  btnRefresh:{background:'transparent',color:'#9ca3af',border:'1px solid #374151',borderRadius:8,padding:'10px 20px',fontSize:14,cursor:'pointer'},
  statsRow:{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12,marginBottom:20},
  statCard:{background:'#1a1d27',border:'1px solid #2d3148',borderRadius:12,padding:'16px 20px'},
  search:{width:'100%',background:'#1a1d27',border:'1px solid #2d3148',borderRadius:8,padding:'10px 16px',color:'#fff',fontSize:14,marginBottom:16,boxSizing:'border-box',outline:'none'},
  card:{background:'#1a1d27',borderRadius:12,border:'1px solid #2d3148',overflow:'hidden'},
  table:{width:'100%',borderCollapse:'collapse'},
  th:{background:'#252836',color:'#6b7280',padding:'12px 16px',textAlign:'left',fontSize:11,fontWeight:600,letterSpacing:.5,textTransform:'uppercase',borderBottom:'1px solid #2d3148'},
  tr:{borderBottom:'1px solid #1f2230'},td:{padding:'12px 16px',color:'#d1d5db',fontSize:13},
  empty:{padding:'40px',textAlign:'center',color:'#4b5563',fontSize:14},
  code:{background:'#1e3a5f',color:'#60a5fa',padding:'2px 8px',borderRadius:4,fontSize:11,fontWeight:600},
  mrn:{background:'#1c2538',color:'#93c5fd',padding:'2px 8px',borderRadius:4,fontSize:11},
  token:{background:'#252836',color:'#f9fafb',padding:'4px 10px',borderRadius:6,fontSize:13,fontWeight:700},
  act:{background:'transparent',border:'1px solid #374151',color:'#9ca3af',borderRadius:6,padding:'5px 10px',fontSize:11,cursor:'pointer',marginRight:4},
};
