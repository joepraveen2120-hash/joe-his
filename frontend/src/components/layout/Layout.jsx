import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Sidebar from './Sidebar';

export default function Layout({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  return (
    <div style={{ display:'flex', minHeight:'100vh', background:'#0f1117' }}>
      <Sidebar />
      <main style={{ flex:1, padding:24, overflowY:'auto', color:'#f9fafb' }}>
        {children}
      </main>
    </div>
  );
}
