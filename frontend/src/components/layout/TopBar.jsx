import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ambulance, Bell, Droplets, HandHeart, LogOut, Moon, Pill, Search, Sparkles, Sun, TestTubes } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNight } from '../../utils/look';
import { ageSex, doctorName, initials, matches, personName, words } from '../module/format';
import api from '../../utils/api';
import { placesFor } from './menu';

const MAC = /Mac|iPhone|iPad/.test(navigator.platform);

export default function TopBar({ assistant }) {
  const [night, flipNight] = useNight();
  const colours = night ? 'Day colours' : 'Night colours';
  return (
    <div className="top">
      <Find />
      <div className="top-tools">
        <button type="button" className="btn" aria-expanded={assistant.open} onClick={() => assistant.setOpen(!assistant.open)} title={assistant.awake ? 'The assistant listens for its name' : 'Ask the assistant'}>
          <Sparkles size={18} style={{ color: assistant.awake ? 'var(--good)' : undefined }} /><span>Assistant</span>
        </button>
        <button type="button" className="btn square" aria-label={colours} title={colours} onClick={flipNight}>{night ? <Sun size={18} /> : <Moon size={18} />}</button>
        <Alerts />
        <Me />
      </div>
    </div>
  );
}

/** Closes a small menu with a click elsewhere or with Escape. */
function useAway(open, close) {
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = e => { if (e.key === 'Escape' || (e.type === 'mousedown' && !box.current?.contains(e.target))) close(); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', away);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', away); };
  }, [open, close]);
  return box;
}

// ─── Search ──────────────────────────────────────────────────────────────────

const INPATIENTS = ['ADT_VIEW', 'IPD_VIEW', 'NURSING_VIEW', 'ICU_VIEW', 'INSURANCE_VIEW'];
/** The numbers on printed labels and papers, and the page that opens them */
const LABELS = [
  { number: /^(SPEC|LAB)-\d{4,}/i, page: '/lab', see: 'LAB_VIEW', icon: TestTubes, side: 'Sample' },
  { number: /^RX-\d{4,}/i, page: '/pharmacy', see: 'PHARMACY_VIEW', icon: Pill, side: 'Prescription' },
  { number: /^ER-\d{4,}/i, page: '/emergency', see: 'EMERGENCY_VIEW', icon: Ambulance, side: 'Emergency visit' },
  { number: /^BR-\d{4,}/i, page: '/blood-bank', see: 'BLOODBANK_VIEW', icon: Droplets, side: 'Blood request' },
  { number: /^DN-\d{4,}/i, page: '/blood-bank', see: 'BLOODBANK_EDIT', icon: Droplets, side: 'Blood unit' }, { number: /^BD-\d{4,}/i, page: '/blood-bank', see: 'BLOODBANK_EDIT', icon: HandHeart, side: 'Blood donor' },
];

/** Finds patients by name, number, phone, bed or doctor, and pages of the menu. Ctrl K jumps here from every page. */
function Find() {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState({ q: '', list: [] });
  const [active, setActive] = useState(0);
  const [stays, setStays] = useState([]);
  const read = useRef(0);
  const input = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  const box = useAway(open, close);
  const q = text.trim();
  const seesPatients = hasPermission('EMR_VIEW', 'PATIENTS_VIEW'), seesBeds = hasPermission(...INPATIENTS);

  useEffect(() => {
    const jump = e => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k' || document.querySelector('[aria-modal=true]')) return;
      e.preventDefault();
      input.current.focus();
      input.current.select();
    };
    document.addEventListener('keydown', jump);
    return () => document.removeEventListener('keydown', jump);
  }, []);

  useEffect(() => {
    if (q.length < 2 || !seesPatients) return undefined;
    let old = false;
    const wait = setTimeout(() => api.get('/patients/search', { params: { q } }).then(r => { if (!old) setPeople({ q, list: r.data || [] }); }).catch(() => {}), 180);
    return () => { old = true; clearTimeout(wait); };
  }, [q, seesPatients]);

  // Who lies in which bed: read when somebody starts to search, and again after a minute
  const start = () => {
    setOpen(true);
    if (!seesBeds || Date.now() - read.current < 60000) return;
    read.current = Date.now();
    api.get('/admissions/active').then(r => setStays(r.data || [])).catch(() => {});
  };

  // What begins with the typed letters comes first: "re" means the reports before the purchase requests
  const begins = i => (i.label.toLowerCase().startsWith(q.toLowerCase()) ? 0 : 1), pages = q ? placesFor(hasPermission).filter(i => matches(q, i.label, i.words, i.of)).sort((a, b) => begins(a) - begins(b)).slice(0, 5) : [];
  const bedOf = s => s.bed?.bedNumber;
  const inBed = q.length > 1 ? stays.filter(s => matches(q, personName(s.patient), bedOf(s), s.ward?.wardName, s.doctor && doctorName(s.doctor))) : [];
  const found = q.length > 1 ? [...inBed.map(s => s.patient), ...(people.q ? people.list : []).filter(p => matches(q, personName(p), p.mrn, p.phone))].filter((p, i, all) => all.findIndex(x => x.id === p.id) === i).slice(0, 7) : [];
  // A scanner types the number of the label and presses Enter
  const label = LABELS.filter(l => l.number.test(q) && hasPermission(l.see)).map(l => ({ key: 'label', to: `${l.page}?find=${encodeURIComponent(q.toUpperCase())}`, icon: l.icon, name: q.toUpperCase(), side: l.side }));
  const hits = [
    ...label,
    ...found.map(p => { const s = stays.find(x => x.patient.id === p.id); return { key: `p${p.id}`, to: hasPermission('EMR_VIEW') ? `/emr?id=${p.id}` : `/patients?id=${p.id}`, face: initials(p), name: personName(p), about: [ageSex(p), s ? doctorName(s.doctor) : `MRN ${p.mrn}`].filter(Boolean).join(', '), side: s && bedOf(s) }; }),
    ...pages.map(i => ({ key: i.to, to: i.to, icon: i.icon, name: i.label, side: i.of })),
  ];
  const go = hit => { navigate(hit.to); setText(''); setOpen(false); input.current.blur(); };
  const onKeyDown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); setActive(a => Math.max(0, Math.min(hits.length - 1, a + (e.key === 'ArrowDown' ? 1 : -1)))); }
    else if (e.key === 'Enter' && open && hits[active]) { e.preventDefault(); go(hits[active]); }
    else if (e.key === 'Escape') { setOpen(false); input.current.blur(); }
  };

  return (
    <div ref={box} className="top-find">
      <label className="top-box">
        <Search size={18} />
        <input ref={input} className="bare" value={text} autoComplete="off" role="combobox" aria-expanded={open && !!q} aria-controls="find-list" aria-label="Find a patient or a page" placeholder={hasPermission('LAB_EDIT') && !seesBeds ? 'Find a patient, or scan a sample label' : seesBeds ? 'Find a patient, bed, doctor or page' : 'Find a patient or a page'}
          onFocus={start} onChange={e => { setText(e.target.value); setActive(0); setOpen(true); }} onKeyDown={onKeyDown} />
        <span className="key-cap" aria-hidden="true">{MAC ? '⌘ K' : 'Ctrl K'}</span>
      </label>
      {open && q && (
        <div id="find-list" role="listbox" className="menu" style={{ left: 0, right: 0, maxHeight: 'min(560px, 80vh)', overflowY: 'auto' }}>
          {hits.map((h, i) => (
            <div key={h.key} role="option" aria-selected={i === active} className={i === active ? 'menu-row on' : 'menu-row'} onMouseEnter={() => setActive(i)} onClick={() => go(h)}>
              <span className="face">{h.icon ? <h.icon size={18} /> : h.face}</span>
              <span style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}><strong style={{ display: 'block' }}>{h.name}</strong>{h.about && <span className="second">{h.about}</span>}</span>
              {h.side && <span style={{ fontSize: 14, color: 'var(--mut)', whiteSpace: 'nowrap' }}>{h.side}</span>}
            </div>
          ))}
          {!hits.length && <p style={{ margin: 0, padding: 12, color: 'var(--mut)' }}>{q.length < 2 ? 'Type one more letter.' : 'Nobody and no page has this name.'}</p>}
        </div>
      )}
    </div>
  );
}

// ─── Alerts ──────────────────────────────────────────────────────────────────

function timeAgo(date) {
  const s = Math.floor((Date.now() - new Date(date)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const days = Math.floor(s / 86400);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

// The record a message is about, by its link type. EMR links carry the patient's id.
const PAGE_OF = {
  ICU: id => `/icu?id=${id}`,
  INSURANCE: id => `/insurance?id=${id}`,
  DISCHARGE: id => `/discharge?id=${id}`,
  FOLLOWUP: id => `/followup?id=${id}`,
  EMR: id => `/emr?id=${id}&section=referrals`,
  EMERGENCY: id => `/emergency?id=${id}`,
  BLOODBANK: id => `/blood-bank?id=${id}`,
  ADT: () => '/adt?tab=pending',
};

function Alerts() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const box = useAway(open, close);

  useEffect(() => {
    if (!user?.id) return undefined;
    const count = () => api.get('/notifications/unread-count').then(r => setUnread(r.data.count || 0)).catch(() => {});
    count();
    const every = setInterval(count, 30000);
    return () => clearInterval(every);
  }, [user?.id]);

  const flip = () => {
    setOpen(!open);
    if (open || !user?.id) return;
    setLoading(true);
    api.get('/notifications').then(r => setList((r.data || []).slice(0, 10))).catch(() => {}).finally(() => setLoading(false));
  };
  const follow = n => {
    api.post(`/notifications/${n.id}/read`).then(() => {
      setList(all => all.map(x => (x.id === n.id ? { ...x, read: true } : x)));
      if (!n.read) setUnread(c => Math.max(0, c - 1));
    }).catch(() => {});
    setOpen(false);
    if (n.linkType === 'LAB_ORDER' && n.linkId) navigate(`/lab?order=${n.linkId}`);
    else if (PAGE_OF[n.linkType] && n.linkId) navigate(PAGE_OF[n.linkType](n.linkId));
  };
  const readAll = () => api.post('/notifications/mark-all-read').then(() => { setList(all => all.map(n => ({ ...n, read: true }))); setUnread(0); }).catch(() => {});

  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button type="button" className="btn square" title="Notifications" aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'} aria-expanded={open} onClick={flip}>
        <Bell size={18} />{unread > 0 && <span className="top-count">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="menu" style={{ right: 0, width: 390 }}>
          <div className="card-head" style={{ padding: '10px 12px 8px' }}><h2>Notifications</h2>{unread > 0 && <button type="button" className="link" onClick={readAll}>Mark all read</button>}</div>
          <div style={{ maxHeight: 'min(440px, 70vh)', overflowY: 'auto' }}>
            {loading && <p style={{ margin: 0, padding: 16, color: 'var(--mut)' }}>Loading…</p>}
            {!loading && !list.length && <p style={{ margin: 0, padding: 16, color: 'var(--mut)' }}>No notifications</p>}
            {!loading && list.map(n => (
              <button key={n.id} type="button" className="menu-row" style={{ alignItems: 'flex-start' }} onClick={() => follow(n)}>
                <span aria-hidden="true" style={{ flex: 'none', width: 9, height: 9, marginTop: 6, borderRadius: '50%', background: n.read ? 'var(--line)' : 'var(--c1)' }} />
                <span style={{ flex: 1, minWidth: 0, lineHeight: 1.4 }}><span style={{ display: 'block', fontWeight: n.read ? 400 : 600 }}>{n.message}</span><span className="second">{timeAgo(n.createdAt)}</span></span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── The user ────────────────────────────────────────────────────────────────

function Me() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const box = useAway(open, close);
  const name = user?.fullName || 'User', role = user?.role === 'ADMIN' ? 'Whole hospital' : [words(user?.role), user?.department].filter(Boolean).join(', ');
  const short = name.split(' ').filter(Boolean).map(w => w[0]).filter((_, i, all) => i === 0 || i === all.length - 1).join('').toUpperCase();
  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button type="button" className="me" aria-label={`${name}, ${role}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="face" style={{ width: 38, height: 38, borderRadius: 12, fontSize: 14 }}>{short}</span>
        <span className="who"><strong>{name}</strong><span>{role}</span></span>
      </button>
      {open && (
        <div className="menu" style={{ right: -8, minWidth: 220 }}>
          <div style={{ padding: '8px 10px 10px', lineHeight: 1.35 }}><strong style={{ display: 'block' }}>{name}</strong><span className="second">{role}</span></div>
          <button type="button" className="menu-row" onClick={logout}><LogOut size={18} />Sign out</button>
        </div>
      )}
    </div>
  );
}
