import { useState, useEffect } from 'react';
import api from '../../utils/api';

export default function Patients() {
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => { fetchPatients(); }, []);

  const fetchPatients = async (q = '') => {
    setLoading(true);
    try {
      const res = q
        ? await api.get(`/patients/search?q=${q}`)
        : await api.get('/patients');
      setPatients(res.data);
    } catch { setPatients([]); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <div style={styles.header}>
        <h2 style={styles.title}>Patient Registration</h2>
        <button style={styles.btn}>+ New Patient</button>
      </div>
      <input style={styles.search} placeholder="Search by name, MRN, phone..."
        value={search} onChange={e => { setSearch(e.target.value); fetchPatients(e.target.value); }} />
      <table style={styles.table}>
        <thead>
          <tr>{['MRN','Name','Gender','DOB','Phone','Blood Group','Actions'].map(h =>
            <th key={h} style={styles.th}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {loading ? <tr><td colSpan={7} style={styles.td}>Loading...</td></tr>
            : patients.length === 0 ? <tr><td colSpan={7} style={styles.td}>No patients found</td></tr>
            : patients.map(p => (
              <tr key={p.id} style={styles.tr}>
                <td style={styles.td}><span style={styles.mrn}>{p.mrn}</span></td>
                <td style={styles.td}>{p.firstName} {p.lastName}</td>
                <td style={styles.td}>{p.gender}</td>
                <td style={styles.td}>{p.dateOfBirth}</td>
                <td style={styles.td}>{p.phone}</td>
                <td style={styles.td}>{p.bloodGroup || '—'}</td>
                <td style={styles.td}>
                  <button style={styles.actionBtn}>View</button>
                  <button style={styles.actionBtn}>Edit</button>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

const styles = {
  header: { display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 },
  title: { color:'#f9fafb', fontSize:22, fontWeight:700, margin:0 },
  btn: { background:'#3b82f6', color:'#fff', border:'none', borderRadius:8, padding:'10px 20px',
         fontSize:14, fontWeight:600, cursor:'pointer' },
  search: { width:'100%', background:'#1a1d27', border:'1px solid #2d3148', borderRadius:8,
            padding:'10px 16px', color:'#fff', fontSize:14, marginBottom:20, boxSizing:'border-box' },
  table: { width:'100%', borderCollapse:'collapse' },
  th: { background:'#252836', color:'#9ca3af', padding:'12px 16px', textAlign:'left',
        fontSize:12, fontWeight:600, borderBottom:'1px solid #2d3148' },
  tr: { borderBottom:'1px solid #1f2230' },
  td: { padding:'12px 16px', color:'#d1d5db', fontSize:13 },
  mrn: { background:'#1e3a5f', color:'#60a5fa', padding:'2px 8px', borderRadius:4, fontSize:12 },
  actionBtn: { background:'transparent', border:'1px solid #374151', color:'#9ca3af',
               borderRadius:4, padding:'4px 10px', fontSize:12, cursor:'pointer', marginRight:4 },
};
