import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../utils/api';
import { loadHospital, refreshHospital, useHospital } from '../module/hospital';
import { loadCatalogue, refreshCatalogue, useCatalogue } from '../module/labtests';
import { Spinner } from '../module/ui';
import Assistant from './Assistant';
import Guard from './Guard';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import { pageAt } from './menu';

/** How much waits on each page: the numbers in the menu. Read again on every change of page and once a minute. */
function useCounts(user, pathname) {
  const [counts, setCounts] = useState({});
  const [works, setWorks] = useState(true);
  useEffect(() => {
    if (!user || !works) return undefined;
    const read = () => api.get('/dashboard/counts').then(r => setCounts(r.data || {})).catch(() => setWorks(false));
    read();
    const every = setInterval(read, 60000);
    return () => clearInterval(every);
  }, [user, works, pathname]);
  return works ? counts : {};
}

const loadShared = () => { loadCatalogue(); loadHospital(); };
const refreshShared = () => { refreshCatalogue(5); refreshHospital(5); };
/** What every page works with: the test catalogue and the settings of the hospital. Before the first page asks for a normal range or prints a paper, and fresh again after some minutes. False until the first answer. */
function useShared(user, pathname) {
  const { ready, error } = useCatalogue(), hospital = useHospital();
  useEffect(() => {
    if (!user) return undefined;
    loadShared();
    const every = setInterval(refreshShared, 60000);
    return () => clearInterval(every);
  }, [user]);
  useEffect(() => { if (user) refreshShared(); }, [user, pathname]);
  return (ready || !!error) && hospital.ready;
}

/** The frame of every page: menu on the left, search and tools on top, the page itself, and the assistant beside it. */
export default function Layout({ children }) {
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  const [chat, setChat] = useState(false);
  const [awake, setAwake] = useState(false);
  const counts = useCounts(user, pathname), ready = useShared(user, pathname), { name } = useHospital();

  useEffect(() => {
    const page = pageAt(pathname);
    document.title = page && pathname !== '/' ? `${page.label} · ${name}` : name;
  }, [pathname, name]);

  if (!user) return <Navigate to="/login" />;
  return (
    <div className="app">
      <Sidebar counts={counts} />
      <div className="panel">
        <TopBar assistant={{ open: chat, setOpen: setChat, awake }} />
        <main className="stage"><Guard at={pathname + search}>{ready ? children : <Spinner />}</Guard></main>
      </div>
      <Assistant user={user} open={chat} setOpen={setChat} setAwake={setAwake} />
    </div>
  );
}
