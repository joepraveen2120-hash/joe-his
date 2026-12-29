import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Sidebar from './Sidebar';
import { useState, useEffect, useRef, useCallback } from 'react';
import api from '../../utils/api';

const PAGE_TITLES = {
  '/':                             { title: 'Dashboard',          sub: 'Overview & key metrics' },
  '/patients':                     { title: 'Patients',           sub: 'Patient registry' },
  '/appointments':                 { title: 'Appointments',       sub: 'Schedule & booking' },
  '/checkin':                      { title: 'Patient Check-In',   sub: 'Arrival & registration' },
  '/triage':                       { title: 'Triage / Vitals',    sub: 'Vitals & risk assessment' },
  '/opd':                          { title: 'OPD',                sub: 'Outpatient consultations' },
  '/emr':                          { title: 'Clinical Records',   sub: 'Electronic medical records' },
  '/lab':                          { title: 'Laboratory',         sub: 'Lab orders & results' },
  '/radiology':                    { title: 'Radiology',          sub: 'Imaging orders & reports' },
  '/pharmacy':                     { title: 'Pharmacy',           sub: 'Dispensing & prescriptions' },
  '/adt':                          { title: 'Admission',          sub: 'Admit, Transfer, Discharge' },
  '/ipd':                          { title: 'Inpatient (IPD)',    sub: 'Ward management' },
  '/nursing':                      { title: 'Nursing',            sub: 'Nursing care & notes' },
  '/ot':                           { title: 'Operation Theatre',  sub: 'Surgical scheduling' },
  '/icu':                          { title: 'ICU',                sub: 'Intensive care unit' },
  '/billing':                      { title: 'Billing',            sub: 'Invoices & payments' },
  '/insurance':                    { title: 'Insurance',          sub: 'Claims management' },
  '/inventory':                    { title: 'Inventory',          sub: 'Stock & supply' },
  '/discharge':                    { title: 'Discharge',          sub: 'Patient discharge summary' },
  '/mrd':                          { title: 'MRD',                sub: 'Medical records department' },
  '/followup':                     { title: 'Follow-Up',          sub: 'Post-discharge follow-up' },
  '/users':                        { title: 'Users',              sub: 'User management' },
  '/master/departments':           { title: 'Departments',        sub: 'Master settings' },
  '/master/staff':                 { title: 'Staff Directory',    sub: 'Master settings' },
  '/master/services':              { title: 'Services',           sub: 'Master settings' },
  '/master/wards':                 { title: 'Wards & Beds',       sub: 'Master settings' },
  '/master/payers':                { title: 'Payers',             sub: 'Master settings' },
  '/master/insurance-plans':       { title: 'Insurance Plans',    sub: 'Master settings' },
  '/master/radiology-procedures':  { title: 'Radiology Procedures', sub: 'Master settings' },
};

function timeAgo(dateStr) {
  const diff = Math.floor((Date.now() - new Date(dateStr)) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
  return Math.floor(diff / 86400) + 'd ago';
}

// The record a message is about, by its link type. EMR links carry the patient's id.
const NOTIFICATION_PAGE = {
  ICU: id => `/icu?id=${id}`,
  INSURANCE: id => `/insurance?id=${id}`,
  DISCHARGE: id => `/discharge?id=${id}`,
  FOLLOWUP: id => `/followup?id=${id}`,
  EMR: id => `/emr?id=${id}&section=referrals`,
};

function NotificationBell({ user }) {
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();
  const userId = user?.id;

  const fetchUnreadCount = useCallback(() => {
    if (!userId) return;
    api.get('/notifications/unread-count')
      .then(r => setUnreadCount(r.data.count || 0))
      .catch(() => {});
  }, [userId]);

  const fetchNotifications = useCallback(() => {
    if (!userId) return;
    setLoading(true);
    api.get('/notifications')
      .then(r => setNotifications((r.data || []).slice(0, 10)))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [userId]);

  // Poll unread count every 30s
  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 30000);
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  function handleBellClick() {
    if (!open) {
      fetchNotifications();
    }
    setOpen(o => !o);
  }

  function handleMarkRead(notif) {
    api.post(`/notifications/${notif.id}/read`)
      .then(() => {
        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, read: true } : n));
        setUnreadCount(c => Math.max(0, c - 1));
      })
      .catch(() => {});
    setOpen(false);
    // Navigate to the linked resource
    if (notif.linkType === 'LAB_ORDER' && notif.linkId) {
      navigate('/lab', { state: { openOrderId: notif.linkId } });
    } else if (NOTIFICATION_PAGE[notif.linkType] && notif.linkId) {
      navigate(NOTIFICATION_PAGE[notif.linkType](notif.linkId));
    }
  }

  function handleMarkAllRead() {
    if (!userId) return;
    api.post('/notifications/mark-all-read')
      .then(() => {
        setNotifications(prev => prev.map(n => ({ ...n, read: true })));
        setUnreadCount(0);
      })
      .catch(() => {});
  }

  return (
    <div ref={dropdownRef} style={{ position: 'relative' }}>
      {/* Bell button */}
      <button
        onClick={handleBellClick}
        style={{
          background: 'transparent', border: 'none', cursor: 'pointer',
          padding: '7px', borderRadius: 8, display: 'flex', alignItems: 'center',
          position: 'relative',
        }}
        title="Notifications"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round">
          <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/>
        </svg>
        {unreadCount > 0 && (
          <span style={{
            position: 'absolute', top: 3, right: 3,
            background: '#ef4444', color: '#fff',
            borderRadius: '50%', fontSize: 9, fontWeight: 700,
            minWidth: 14, height: 14, display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '0 2px', lineHeight: 1,
          }}>
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 8px)', right: 0,
          width: 340, background: '#fff',
          border: '1px solid #e2e8f0', borderRadius: 12,
          boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
          zIndex: 1000, overflow: 'hidden',
        }}>
          {/* Header */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '12px 16px', borderBottom: '1px solid #f1f5f9',
          }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>Notifications</span>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: '#1e3a5f', fontSize: 12, fontWeight: 600, padding: 0,
                }}
              >
                Mark all read
              </button>
            )}
          </div>

          {/* List */}
          <div style={{ maxHeight: 360, overflowY: 'auto' }}>
            {loading && (
              <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
                Loading…
              </div>
            )}
            {!loading && notifications.length === 0 && (
              <div style={{ padding: '24px 16px', textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
                No notifications
              </div>
            )}
            {!loading && notifications.map(n => (
              <div
                key={n.id}
                onClick={() => handleMarkRead(n)}
                style={{
                  display: 'flex', alignItems: 'flex-start', gap: 10,
                  padding: '12px 16px', cursor: 'pointer',
                  background: n.read ? '#fff' : '#f0f6ff',
                  borderBottom: '1px solid #f1f5f9',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                onMouseLeave={e => e.currentTarget.style.background = n.read ? '#fff' : '#f0f6ff'}
              >
                {/* Status dot */}
                <span style={{
                  width: 8, height: 8, borderRadius: '50%', flexShrink: 0, marginTop: 4,
                  background: n.read ? '#cbd5e1' : '#1e3a5f',
                }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{
                    margin: 0, fontSize: 13, color: '#1e293b', lineHeight: 1.4,
                    fontWeight: n.read ? 400 : 600,
                  }}>
                    {n.message}
                  </p>
                  <p style={{ margin: '3px 0 0', fontSize: 11, color: '#94a3b8' }}>
                    {timeAgo(n.createdAt)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function TopBar({ user }) {
  const loc = useLocation();
  const info = PAGE_TITLES[loc.pathname] || { title: 'Joe HIS', sub: '' };
  const now  = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const initials = user?.fullName
    ? user.fullName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
    : 'U';

  return (
    <div style={ts.bar}>
      <div>
        <h1 style={ts.title}>{info.title}</h1>
        <p style={ts.sub}>{now}{info.sub ? ' · ' + info.sub : ''}</p>
      </div>
      <div style={ts.right}>
        {/* Search */}
        <div style={ts.search}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" style={{ flexShrink: 0 }}>
            <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
          </svg>
          <span style={{ color: '#94a3b8', fontSize: 13 }}>Quick search…</span>
        </div>
        {/* Bell with live notifications */}
        <NotificationBell user={user} />
        {/* User pill */}
        <div style={ts.userPill}>
          <div style={ts.avatar}>{initials}</div>
          <span style={ts.userName}>{user?.fullName}</span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5">
            <path d="M6 9l6 6 6-6"/>
          </svg>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════
// CHATBOT MARKDOWN RENDERER
// ════════════════════════════════════════════════════════
function renderMarkdown(text) {
  if (!text) return null;
  const lines = text.split('\n');
  const elements = [];
  let i = 0;

  function inlineFormat(line) {
    // Bold: **text**
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((p, idx) => {
      if (p.startsWith('**') && p.endsWith('**')) {
        return <strong key={idx} style={{ fontWeight: 700 }}>{p.slice(2, -2)}</strong>;
      }
      // Inline code: `text`
      if (p.startsWith('`') && p.endsWith('`') && p.length > 2) {
        return <code key={idx} style={{ background: 'rgba(0,0,0,0.08)', borderRadius: 3, padding: '1px 4px', fontSize: '0.9em', fontFamily: 'monospace' }}>{p.slice(1, -1)}</code>;
      }
      return p;
    });
  }

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      elements.push(<hr key={i} style={{ border: 'none', borderTop: '1px solid rgba(0,0,0,0.12)', margin: '8px 0' }} />);
      i++; continue;
    }

    // Heading: ### or ## or #
    const headMatch = trimmed.match(/^(#{1,3})\s+(.+)/);
    if (headMatch) {
      const level = headMatch[1].length;
      const sizes = [15, 14, 13];
      elements.push(
        <div key={i} style={{ fontWeight: 700, fontSize: sizes[level - 1] || 13, color: '#0f172a', marginTop: level === 1 ? 10 : 6, marginBottom: 2 }}>
          {inlineFormat(headMatch[2])}
        </div>
      );
      i++; continue;
    }

    // Bullet list items: • or - or *
    if (/^[•\-*]\s/.test(trimmed)) {
      const listItems = [];
      while (i < lines.length && /^[•\-*]\s/.test(lines[i].trim())) {
        listItems.push(
          <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'flex-start', marginBottom: 2 }}>
            <span style={{ color: '#3b82f6', flexShrink: 0, marginTop: 1 }}>•</span>
            <span>{inlineFormat(lines[i].trim().replace(/^[•\-*]\s/, ''))}</span>
          </div>
        );
        i++;
      }
      elements.push(<div key={`list-${i}`} style={{ marginTop: 4, marginBottom: 4 }}>{listItems}</div>);
      continue;
    }

    // ✅ success line
    if (trimmed.startsWith('✅')) {
      elements.push(
        <div key={i} style={{ background: '#dcfce7', border: '1px solid #86efac', borderRadius: 8, padding: '6px 10px', marginBottom: 6, color: '#15803d', fontWeight: 600, fontSize: 13 }}>
          {inlineFormat(trimmed)}
        </div>
      );
      i++; continue;
    }

    // ⚠️ warning line
    if (trimmed.startsWith('⚠️') || trimmed.startsWith('⚠')) {
      elements.push(
        <div key={i} style={{ background: '#fef9c3', border: '1px solid #fde047', borderRadius: 8, padding: '6px 10px', marginBottom: 6, color: '#854d0e', fontWeight: 600, fontSize: 13 }}>
          {inlineFormat(trimmed)}
        </div>
      );
      i++; continue;
    }

    // italics note at bottom: *text*
    if (trimmed.startsWith('*') && trimmed.endsWith('*') && !trimmed.startsWith('**')) {
      elements.push(
        <div key={i} style={{ color: '#64748b', fontSize: 11, fontStyle: 'italic', marginTop: 4 }}>
          {trimmed.slice(1, -1)}
        </div>
      );
      i++; continue;
    }

    // Empty line → spacer
    if (trimmed === '') {
      elements.push(<div key={i} style={{ height: 4 }} />);
      i++; continue;
    }

    // Normal line
    elements.push(<div key={i} style={{ lineHeight: 1.55 }}>{inlineFormat(trimmed)}</div>);
    i++;
  }

  return <>{elements}</>;
}

function markdownToHtml(text) {
  if (!text) return '';
  const lines = text.split('\n');
  const out = [];
  let inList = false;

  function escHtml(s) { return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function inlineFmt(s) {
    return escHtml(s)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code style="background:#f1f5f9;padding:1px 4px;border-radius:3px;font-size:0.9em">$1</code>');
  }

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const t = raw.trim();

    if (/^---+$/.test(t)) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push('<hr style="border:none;border-top:1.5px solid #cbd5e1;margin:14px 0"/>');
      continue;
    }
    const hm = t.match(/^(#{1,3})\s+(.+)/);
    if (hm) {
      if (inList) { out.push('</ul>'); inList = false; }
      const lvl = hm[1].length;
      if (lvl === 1) {
        out.push(`<table width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 4px"><tr><td align="center"><strong style="font-size:18px;color:#000">${inlineFmt(hm[2])}</strong></td></tr></table>`);
      } else if (lvl === 2) {
        out.push(`<h3 style="color:#000;font-size:15px;margin:12px 0 4px">${inlineFmt(hm[2])}</h3>`);
      } else {
        out.push(`<h4 style="color:#000;font-size:13px;margin:10px 0 2px">${inlineFmt(hm[2])}</h4>`);
      }
      continue;
    }
    if (/^[•\-*]\s/.test(t)) {
      if (!inList) { out.push('<ul style="margin:6px 0 6px 18px;padding:0">'); inList = true; }
      out.push(`<li style="margin-bottom:3px;line-height:1.6">${inlineFmt(t.replace(/^[•\-*]\s/,''))}</li>`);
      continue;
    }
    if (inList) { out.push('</ul>'); inList = false; }

    if (t.startsWith('✅') || t.startsWith('⚠️') || t.startsWith('⚠')) {
      // Skip the status line entirely in print output
      continue;
    }
    if (t.startsWith('*') && t.endsWith('*') && !t.startsWith('**')) {
      out.push(`<p style="color:#64748b;font-size:12px;font-style:italic;margin:8px 0">${escHtml(t.slice(1,-1))}</p>`);
      continue;
    }
    if (t === '') { out.push('<div style="height:4px"></div>'); continue; }
    out.push(`<p style="margin:3px 0;line-height:1.6">${inlineFmt(t)}</p>`);
  }
  if (inList) out.push('</ul>');
  return out.join('\n');
}

function printChatContent(title, content) {
  const w = window.open('', '_blank');
  if (!w) return;
  const bodyHtml = markdownToHtml(content);
  w.document.write(`<!DOCTYPE html><html><head><title>${title}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Arial, sans-serif; max-width: 760px; margin: 36px auto; color: #000; font-size: 14px; line-height: 1.6; }
    h2 { color: #000; font-size: 18px; margin: 20px 0 4px; }
    h3 { color: #000; font-size: 15px; margin: 14px 0 4px; }
    h4 { color: #000; font-size: 13px; margin: 10px 0 2px; }
    ul { margin: 6px 0 6px 20px; padding: 0; }
    li { margin-bottom: 3px; }
    strong { font-weight: 700; }
    .doc-header { text-align: center; padding-bottom: 16px; border-bottom: 2px solid #1e3a5f; margin-bottom: 20px; }
    .doc-header .hospital-name { font-size: 22px; font-weight: 800; color: #1e3a5f; }
    .doc-header .hospital-sub { font-size: 12px; color: #64748b; margin-top: 2px; }
    .doc-footer { text-align: center; font-size: 11px; color: #94a3b8; margin-top: 32px; padding-top: 12px; border-top: 1px solid #e2e8f0; }
    @media print { body { margin: 18px 24px; } }
  </style></head><body>
  <div class="doc-header">
    <div class="hospital-name">Joe Hospital Information System</div>
    <div class="hospital-sub">Generated: ${new Date().toLocaleString()} &nbsp;|&nbsp; Confidential Medical Document</div>
  </div>
  ${bodyHtml}
  <div class="doc-footer">Joe HIS &nbsp;•&nbsp; This document is computer-generated and for authorized use only.</div>
  </body></html>`);
  w.document.close();
  setTimeout(() => w.print(), 400);
}

// ════════════════════════════════════════════════════════
// CHATBOT COMPONENT
// ════════════════════════════════════════════════════════
function ChatBot({ user }) {
  const navigate = useNavigate();
  const [open, setOpen]           = useState(false);
  const [messages, setMessages]   = useState([]);
  const [input, setInput]         = useState('');
  const [sending, setSending]     = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [listening, setListening] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [assistantName, setAssistantName] = useState(() => localStorage.getItem('his_assistant_name') || 'Joe');
  const [editingName, setEditingName]     = useState(false);
  const [nameInput, setNameInput]         = useState('');
  const [wakeEnabled, setWakeEnabled]     = useState(false);
  const [wakeActive, setWakeActive]       = useState(false);
  const [commandMode, setCommandMode]     = useState(false);
  const recognitionRef   = useRef(null);
  const wakeRef          = useRef(null);
  const wakeEnabledRef   = useRef(false);
  const assistantNameRef = useRef(assistantName);
  const voiceSupported   = typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  const bottomRef  = useRef(null);
  const inputRef   = useRef(null);
  const userId = user?.id;

  // Load history when first opened
  useEffect(() => {
    if (open && !historyLoaded && userId) {
      api.get('/chat/history')
        .then(r => {
          setMessages(r.data || []);
          setHistoryLoaded(true);
        })
        .catch(() => setHistoryLoaded(true));
    }
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open, historyLoaded, userId]);

  // Scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Cleanup wake recognition on unmount
  useEffect(() => {
    return () => {
      wakeEnabledRef.current = false;
      wakeRef.current?.stop();
    };
  }, []);

  function speakText(text) {
    if (!autoSpeak || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const clean = text.replace(/\[NAV:[^\]]+\]/g, '').replace(/[*_#`>]/g, '').trim();
    const utt = new SpeechSynthesisUtterance(clean);
    utt.lang = 'en-IN';
    utt.rate = 1.0;
    window.speechSynthesis.speak(utt);
  }

  function handleNavTag(text) {
    const match = text.match(/\[NAV:([^\]]+)\]/);
    if (!match) return;
    const path = match[1];
    setTimeout(() => {
      if (window.location.pathname === path) {
        window.location.reload();
      } else {
        navigate(path);
      }
    }, 800);
  }

  function startVoice() {
    if (!voiceSupported || listening) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;
    setListening(true);
    rec.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      setListening(false);
      sendMessage(transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend   = () => setListening(false);
    rec.start();
  }

  function stopVoice() {
    recognitionRef.current?.stop();
    setListening(false);
  }

  function saveName(name) {
    const trimmed = (name || '').trim() || 'Joe';
    setAssistantName(trimmed);
    assistantNameRef.current = trimmed;
    localStorage.setItem('his_assistant_name', trimmed);
    setEditingName(false);
  }

  function startCommandAfterWake() {
    if (!voiceSupported) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;
    setListening(true);
    setCommandMode(true);
    let gotResult = false;
    rec.onresult = (e) => {
      gotResult = true;
      const transcript = e.results[0][0].transcript;
      setListening(false);
      setCommandMode(false);
      sendMessage(transcript);
      if (wakeEnabledRef.current) setTimeout(startWakeLoop, 2000);
    };
    rec.onerror = () => {
      setListening(false);
      setCommandMode(false);
      if (wakeEnabledRef.current) setTimeout(startWakeLoop, 500);
    };
    rec.onend = () => {
      if (!gotResult) {
        setListening(false);
        setCommandMode(false);
        if (wakeEnabledRef.current) setTimeout(startWakeLoop, 500);
      }
    };
    try { rec.start(); } catch { setListening(false); setCommandMode(false); }
  }

  function startWakeLoop() {
    if (!voiceSupported) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let wakeDetected = false;
    rec.onresult = (e) => {
      const latest = e.results[e.results.length - 1];
      const transcript = latest[0].transcript.toLowerCase().trim();
      const wakePhrase = `hey ${assistantNameRef.current.toLowerCase()}`;
      if (transcript.includes(wakePhrase) && !wakeDetected) {
        wakeDetected = true;
        setOpen(true);
        rec.stop(); // onend will fire → start command listening there
      }
    };
    rec.onend = () => {
      setWakeActive(false);
      if (wakeDetected) {
        // Mic fully released — safe to start command recognizer now
        setTimeout(startCommandAfterWake, 150);
      } else if (wakeEnabledRef.current) {
        setTimeout(() => { if (wakeEnabledRef.current) startWakeLoop(); }, 400);
      }
    };
    rec.onerror = (e) => {
      if (e.error === 'aborted') return;
      setWakeActive(false);
      if (wakeEnabledRef.current) setTimeout(() => { if (wakeEnabledRef.current) startWakeLoop(); }, 1200);
    };
    try {
      rec.start();
      wakeRef.current = rec;
      setWakeActive(true);
    } catch { /* browser blocked mic */ }
  }

  function toggleWake() {
    if (wakeEnabled) {
      wakeEnabledRef.current = false;
      wakeRef.current?.stop();
      setWakeEnabled(false);
      setWakeActive(false);
    } else {
      wakeEnabledRef.current = true;
      setWakeEnabled(true);
      startWakeLoop();
    }
  }

  async function sendMessage(overrideText) {
    const text = (overrideText !== undefined ? overrideText : input).trim();
    if (!text || sending || !userId) return;
    setInput('');
    const userMsg = { role: 'user', content: text, createdAt: new Date().toISOString() };
    setMessages(prev => [...prev, userMsg]);
    setSending(true);
    try {
      const r = await api.post('/chat/send', { message: text });
      const reply = r.data?.reply || 'No response received.';
      setMessages(prev => [...prev, { role: 'assistant', content: reply, createdAt: new Date().toISOString() }]);
      handleNavTag(reply);
      speakText(reply);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Sorry, something went wrong. Please try again.', createdAt: new Date().toISOString() }]);
    } finally {
      setSending(false);
    }
  }

  async function clearHistory() {
    if (!userId) return;
    await api.delete('/chat/history').catch(() => {});
    setMessages([]);
  }

  function handleKey(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  }

  return (
    <>
      {/* Floating bubble */}
      <style>{`
        @keyframes wakeRing { 0%{box-shadow:0 0 0 0 rgba(16,185,129,0.7),0 4px 20px rgba(0,0,0,0.25)} 70%{box-shadow:0 0 0 14px rgba(16,185,129,0),0 4px 20px rgba(0,0,0,0.25)} 100%{box-shadow:0 0 0 0 rgba(16,185,129,0),0 4px 20px rgba(0,0,0,0.25)} }
        @keyframes cmdRing  { 0%{box-shadow:0 0 0 0 rgba(239,68,68,0.7),0 4px 20px rgba(0,0,0,0.25)}  70%{box-shadow:0 0 0 14px rgba(239,68,68,0),0 4px 20px rgba(0,0,0,0.25)}  100%{box-shadow:0 0 0 0 rgba(239,68,68,0),0 4px 20px rgba(0,0,0,0.25)}  }
      `}</style>
      <button
        onClick={() => setOpen(o => !o)}
        title={wakeEnabled ? `Hey ${assistantName} is listening` : assistantName}
        style={{
          position: 'fixed', bottom: 28, right: 28, zIndex: 9000,
          width: 52, height: 52, borderRadius: '50%',
          background: open ? '#374151' : commandMode ? '#ef4444' : '#1e3a5f',
          border: 'none', cursor: 'pointer',
          boxShadow: '0 4px 20px rgba(0,0,0,0.25)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'background 0.3s',
          animation: commandMode ? 'cmdRing 1.2s infinite' : wakeActive ? 'wakeRing 2s infinite' : 'none',
        }}
      >
        {open
          ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
          : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
        }
      </button>

      {/* Chat panel */}
      {open && (
        <div style={{
          position: 'fixed', bottom: 92, right: 28, zIndex: 9000,
          width: 380, height: 540,
          background: '#fff', borderRadius: 16,
          boxShadow: '0 12px 48px rgba(0,0,0,0.18)',
          border: '1px solid #e2e8f0',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
        }}>
          {/* Header */}
          <div style={{
            background: '#1e3a5f', padding: '12px 14px',
            display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0,
          }}>
            <div style={{
              width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
              background: commandMode ? '#ef4444' : wakeActive ? '#10b981' : '#3b82f6',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'background 0.3s',
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              {editingName ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <input
                    autoFocus
                    value={nameInput}
                    onChange={e => setNameInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') saveName(nameInput); if (e.key === 'Escape') setEditingName(false); }}
                    style={{
                      background: '#2d4f6b', border: '1px solid #3b82f6', borderRadius: 4,
                      color: '#fff', fontSize: 13, padding: '1px 6px', width: 80,
                      outline: 'none', fontWeight: 700,
                    }}
                  />
                  <button onClick={() => saveName(nameInput)} style={{ background: '#10b981', border: 'none', borderRadius: 4, padding: '2px 6px', color: '#fff', fontSize: 10, fontWeight: 700, cursor: 'pointer', display:'flex', alignItems:'center' }}><Check size={12} /></button>
                  <button onClick={() => setEditingName(false)} style={{ background: 'none', border: 'none', color: '#93c5fd', fontSize: 12, cursor: 'pointer', padding: 0 }}>✕</button>
                </div>
              ) : (
                <div style={{ color: '#fff', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                  {assistantName}
                  <button
                    onClick={() => { setNameInput(assistantName); setEditingName(true); }}
                    title="Rename assistant"
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#6b9fd4', lineHeight: 1 }}
                  >
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                      <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                      <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
                    </svg>
                  </button>
                </div>
              )}
              <div style={{ color: '#93c5fd', fontSize: 10, marginTop: 1 }}>
                {commandMode
                  ? 'Listening for your command…'
                  : wakeActive
                    ? `Say "Hey ${assistantName}" to activate`
                    : voiceSupported
                      ? 'Voice · Ask about patients, labs…'
                      : 'Ask about patients, labs, appointments…'
                }
              </div>
            </div>
            {/* Wake word toggle */}
            {voiceSupported && (
              <button
                onClick={toggleWake}
                title={wakeEnabled ? `Wake word ON — say "Hey ${assistantName}"` : `Enable "Hey ${assistantName}" wake word`}
                style={{
                  background: wakeEnabled ? '#10b981' : 'rgba(255,255,255,0.12)',
                  border: 'none', cursor: 'pointer', padding: '4px 7px',
                  borderRadius: 6, color: '#fff', fontSize: 10, fontWeight: 700,
                  display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0,
                  animation: wakeActive ? 'voicePulse 2s infinite' : 'none',
                }}
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <rect x="9" y="2" width="6" height="12" rx="3"/>
                  <path d="M5 10a7 7 0 0014 0M12 19v3M9 22h6"/>
                </svg>
                {wakeEnabled ? 'Hey' : '···'}
              </button>
            )}
            {/* Speaker toggle */}
            {voiceSupported && (
              <button
                onClick={() => { setAutoSpeak(s => !s); window.speechSynthesis.cancel(); }}
                title={autoSpeak ? 'Mute voice responses' : 'Enable voice responses'}
                style={{ background: autoSpeak ? '#3b82f6' : 'none', border: 'none', cursor: 'pointer',
                  padding: 5, borderRadius: 6, color: autoSpeak ? '#fff' : '#93c5fd' }}
              >
                {autoSpeak
                  ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 010 14.14M15.54 8.46a5 5 0 010 7.07"/></svg>
                  : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>
                }
              </button>
            )}
            <button
              onClick={clearHistory}
              title="Clear history"
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, borderRadius: 6, color: '#93c5fd' }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>
              </svg>
            </button>
          </div>

          {/* Messages */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '14px 14px 8px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {messages.length === 0 && !sending && (
              <div style={{ textAlign: 'center', marginTop: 40 }}>
                <div style={{ fontSize: 32, marginBottom: 10, color:'#1e3a5f', fontWeight:700 }}>HIS</div>
                <div style={{ color: '#1e293b', fontSize: 14, fontWeight: 600, marginBottom: 6 }}>Hi, I'm your HIS Assistant</div>
                <div style={{ color: '#64748b', fontSize: 12, lineHeight: 1.6 }}>
                  Ask me anything about patients, lab results,<br/>appointments, or radiology orders.
                </div>
                <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {["How many patients today?", "Show today's appointments", "Any pending lab results?", "Recent radiology orders"].map(q => (
                    <button key={q} onClick={() => { setInput(q); setTimeout(() => inputRef.current?.focus(), 50); }}
                      style={{ background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 20, padding: '6px 14px', fontSize: 12, color: '#374151', cursor: 'pointer', textAlign: 'left' }}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => {
              const displayContent = m.role === 'assistant'
                ? m.content.replace(/\[NAV:[^\]]+\]/g, '').trim()
                : m.content;
              const isPrintable = m.role === 'assistant' && (
                m.content.includes('Report Generated') ||
                m.content.includes('Lab Report') ||
                m.content.includes('Radiology Report') ||
                m.content.includes('TECHNIQUE') ||
                m.content.includes('FINDINGS') ||
                m.content.includes('IMPRESSION') ||
                m.content.includes('RECOMMENDATION') ||
                m.content.includes('clinical significance') ||
                m.content.includes('Discharge Summary') ||
                m.content.includes('Prescription')
              );
              const isSuccess = m.role === 'assistant' && m.content.startsWith('✅');
              return (
                <div key={i} style={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
                  <div style={{
                    maxWidth: '88%',
                    background: m.role === 'user' ? '#1e3a5f' : isSuccess ? '#f0fdf4' : '#f1f5f9',
                    color: m.role === 'user' ? '#fff' : '#1e293b',
                    borderRadius: m.role === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                    border: isSuccess ? '1px solid #86efac' : 'none',
                    padding: '9px 13px',
                    fontSize: 13,
                    wordBreak: 'break-word',
                  }}>
                    {m.role === 'user'
                      ? <span style={{ whiteSpace: 'pre-wrap' }}>{displayContent}</span>
                      : renderMarkdown(displayContent)
                    }
                    {isPrintable && (
                      <button
                        onClick={() => printChatContent('Clinical Report', m.content)}
                        style={{
                          marginTop: 8, display: 'flex', alignItems: 'center', gap: 5,
                          background: '#1e3a5f', color: '#fff', border: 'none',
                          borderRadius: 6, padding: '4px 10px', fontSize: 11,
                          cursor: 'pointer', fontWeight: 600,
                        }}
                      >
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round">
                          <polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>
                        </svg>
                        Print Report
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {sending && (
              <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                <div style={{ background: '#f1f5f9', borderRadius: '16px 16px 16px 4px', padding: '10px 14px', display: 'flex', gap: 4, alignItems: 'center' }}>
                  {[0,1,2].map(d => (
                    <span key={d} style={{
                      width: 7, height: 7, borderRadius: '50%', background: '#94a3b8',
                      animation: `bounce 1.2s ${d * 0.2}s infinite`,
                    }} />
                  ))}
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div style={{ padding: '10px 12px', borderTop: '1px solid #e2e8f0', flexShrink: 0 }}>
            {listening && (
              <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:6,
                background: commandMode ? '#fef0ff' : '#fef2f2',
                border: `1px solid ${commandMode ? '#e9d5ff' : '#fecaca'}`,
                borderRadius:8, padding:'5px 10px' }}>
                <span style={{ width:8, height:8, borderRadius:'50%',
                  background: commandMode ? '#9333ea' : '#ef4444',
                  animation:'voicePulse 1s infinite', display:'inline-block' }}/>
                <span style={{ fontSize:12, color: commandMode ? '#7e22ce' : '#dc2626', fontWeight:600 }}>
                  {commandMode ? `Hey ${assistantName} — speak your command…` : 'Listening… speak now'}
                </span>
                <button onClick={stopVoice} style={{ marginLeft:'auto', background:'none', border:'none',
                  color: commandMode ? '#7e22ce' : '#dc2626', cursor:'pointer', fontSize:11, fontWeight:600 }}>Stop</button>
              </div>
            )}
            <div style={{ display:'flex', gap:8, alignItems:'flex-end' }}>
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={e => { setInput(e.target.value); if (listening) stopVoice(); }}
                onKeyDown={handleKey}
                placeholder="Ask anything about the hospital…"
                style={{
                  flex: 1, resize: 'none', border: '1px solid #e2e8f0', borderRadius: 10,
                  padding: '9px 12px', fontSize: 13, color: '#1e293b',
                  background: '#f8fafc', outline: 'none', fontFamily: 'inherit',
                  maxHeight: 80, overflowY: 'auto', lineHeight: 1.5,
                }}
              />
              {voiceSupported && (
                <button
                  onClick={listening ? stopVoice : startVoice}
                  title={listening ? 'Stop listening' : 'Voice input (click to speak)'}
                  style={{
                    width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                    background: listening ? '#ef4444' : '#f1f5f9',
                    border: listening ? 'none' : '1px solid #e2e8f0',
                    cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    transition: 'all 0.2s',
                    animation: listening ? 'voicePulse 1s infinite' : 'none',
                    boxShadow: listening ? '0 0 0 4px rgba(239,68,68,0.2)' : 'none',
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
                    stroke={listening ? '#fff' : '#64748b'} strokeWidth="2" strokeLinecap="round">
                    <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/>
                    <path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/>
                  </svg>
                </button>
              )}
              <button
                onClick={() => sendMessage()}
                disabled={sending || !input.trim()}
                style={{
                  width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                  background: sending || !input.trim() ? '#e2e8f0' : '#1e3a5f',
                  border: 'none', cursor: sending || !input.trim() ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'background 0.15s',
                }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={sending || !input.trim() ? '#94a3b8' : '#fff'} strokeWidth="2.5" strokeLinecap="round">
                  <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>
                </svg>
              </button>
            </div>
            <style>{`
              @keyframes voicePulse { 0%,100% { opacity:1; } 50% { opacity:0.4; } }
              @keyframes bounce { 0%,80%,100% { transform:translateY(0); } 40% { transform:translateY(-5px); } }
            `}</style>
          </div>
        </div>
      )}
    </>
  );
}

export default function Layout({ children }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (!user) return <Navigate to="/login" />;
  // OPD manages its own scroll internally; all other pages get a standard scroll wrapper
  const isFullScreen = [
    '/opd', '/lab', '/radiology', '/pharmacy', '/adt', '/ipd', '/nursing', '/inventory',
    '/billing', '/insurance', '/discharge', '/mrd', '/followup', '/ot', '/icu',
    '/patients', '/appointments', '/checkin', '/triage', '/emr',
    '/master/departments', '/master/services', '/master/wards', '/master/payers',
    '/master/insurance-plans', '/master/radiology-procedures', '/master/staff',
  ].includes(loc.pathname);
  return (
    <div style={{ display: 'flex', height: '100vh', width: '100vw', background: '#f1f5f9', overflow: 'hidden' }}>
      <Sidebar />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' }}>
        <TopBar user={user} />
        <main style={{ flex: 1, display:'flex', flexDirection:'column', overflow: 'hidden', minWidth: 0 }}>
          {isFullScreen
            ? children
            : <div style={{ flex:1, overflowY:'auto', padding:'20px 24px 24px', minWidth:0 }}>{children}</div>
          }
        </main>
      </div>
      <ChatBot user={user} />
    </div>
  );
}

const ts = {
  bar: {
    background: '#ffffff',
    borderBottom: '1px solid #e2e8f0',
    padding: '12px 24px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0,
    height: 64,
    gap: 16,
  },
  title: { color: '#0f172a', fontSize: 18, fontWeight: 700, margin: 0, lineHeight: 1.2 },
  sub:   { color: '#94a3b8', fontSize: 12, margin: '2px 0 0', lineHeight: 1 },
  right: { display: 'flex', alignItems: 'center', gap: 10 },
  search: {
    display: 'flex', alignItems: 'center', gap: 8,
    background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8,
    padding: '7px 14px', cursor: 'text', minWidth: 180,
  },
  iconBtn: {
    background: 'transparent', border: 'none', cursor: 'pointer',
    padding: '7px', borderRadius: 8, display: 'flex', alignItems: 'center',
  },
  userPill: {
    display: 'flex', alignItems: 'center', gap: 8,
    background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10,
    padding: '5px 10px 5px 5px', cursor: 'pointer',
  },
  avatar: {
    width: 28, height: 28, borderRadius: '50%',
    background: '#1e3a5f', color: '#fff',
    fontSize: 10.5, fontWeight: 700,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    letterSpacing: '0.5px',
  },
  userName: { color: '#374151', fontSize: 13, fontWeight: 600 },
};
