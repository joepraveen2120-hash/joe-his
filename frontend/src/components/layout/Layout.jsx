import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Sidebar from './Sidebar';

export default function Layout({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  return (
    <div style={{ display: 'flex', height: '100vh', width: '100vw', background: '#0f1117', overflow: 'hidden' }}>
      <Sidebar />
      <main style={{ flex: 1, overflowY: 'auto', padding: 24, color: '#f9fafb', minWidth: 0 }}>
        {children}
      </main>
    </div>
  );
}
