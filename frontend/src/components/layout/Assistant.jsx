import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Ear, Mic, Pencil, Printer, Send, Sparkles, Trash2, TriangleAlert, Volume2, VolumeX, X } from 'lucide-react';
import api from '../../utils/api';
import { hospital } from '../module/hospital';

// ─── Answers as text with headings and lists ─────────────────────────────────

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
        return <strong key={idx}>{p.slice(2, -2)}</strong>;
      }
      // Inline code: `text`
      if (p.startsWith('`') && p.endsWith('`') && p.length > 2) {
        return <code key={idx} style={{ background: 'var(--card)', borderRadius: 5, padding: '1px 5px', fontSize: 14 }}>{p.slice(1, -1)}</code>;
      }
      return p;
    });
  }

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      elements.push(<hr key={i} style={{ border: 'none', borderTop: '1px solid var(--line)', margin: '10px 0' }} />);
      i++; continue;
    }

    // Heading: ### or ## or #
    const headMatch = trimmed.match(/^(#{1,3})\s+(.+)/);
    if (headMatch) {
      const level = headMatch[1].length;
      elements.push(
        <div key={i} style={{ fontWeight: 600, fontSize: level === 1 ? 17 : 15, marginTop: level === 1 ? 10 : 6, marginBottom: 2 }}>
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
            <span style={{ color: 'var(--brand)', flex: 'none' }}>•</span>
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
        <div key={i} className="note grn" style={{ margin: '0 0 6px', padding: '7px 11px', fontWeight: 600 }}>
          <Check size={18} /><span>{inlineFormat(trimmed.replace(/^✅\s*/, ''))}</span>
        </div>
      );
      i++; continue;
    }

    // ⚠️ warning line
    if (trimmed.startsWith('⚠️') || trimmed.startsWith('⚠')) {
      elements.push(
        <div key={i} className="note amb" style={{ margin: '0 0 6px', padding: '7px 11px', fontWeight: 600 }}>
          <TriangleAlert size={18} /><span>{inlineFormat(trimmed.replace(/^⚠️?\s*/u, ''))}</span>
        </div>
      );
      i++; continue;
    }

    // italics note at bottom: *text*
    if (trimmed.startsWith('*') && trimmed.endsWith('*') && !trimmed.startsWith('**')) {
      elements.push(
        <div key={i} style={{ color: 'var(--mut)', fontSize: 14, marginTop: 4 }}>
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
    elements.push(<div key={i}>{inlineFormat(trimmed)}</div>);
    i++;
  }

  return <>{elements}</>;
}

const escHtml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function markdownToHtml(text) {
  if (!text) return '';
  const lines = text.split('\n');
  const out = [];
  let inList = false;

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
    <div class="hospital-name">${escHtml(hospital().name)}</div>
    <div class="hospital-sub">Generated: ${new Date().toLocaleString()} &nbsp;|&nbsp; Confidential Medical Document</div>
  </div>
  ${bodyHtml}
  <div class="doc-footer">${escHtml(hospital().name)} &nbsp;•&nbsp; This document is computer-generated and for authorized use only.</div>
  </body></html>`);
  w.document.close();
  setTimeout(() => w.print(), 400);
}

// ─── The chat ────────────────────────────────────────────────────────────────

/** The assistant: a chat beside the page. It stays loaded while it is closed, because it can listen for its name. */
export default function Assistant({ user, open, setOpen, setAwake }) {
  const navigate = useNavigate();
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

  useEffect(() => { setAwake(wakeActive); }, [wakeActive, setAwake]);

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

  const state = commandMode ? 'Listening for your command…' : wakeActive ? `Say "Hey ${assistantName}" to start` : 'Ask about patients, results and appointments';
  if (!open) return null;
  return (
    <aside className="chat" aria-label="Assistant">
      <div className="chat-head">
        <span className="sign" style={{ width: 40, height: 40, ...(commandMode ? { background: 'var(--redsoft)', color: 'var(--red)' } : wakeActive ? { background: 'var(--grnsoft)', color: 'var(--grn)' } : {}) }}><Sparkles size={20} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          {editingName ? (
            <div className="key" style={{ gap: 4 }}>
              <input className="field" aria-label="Name of the assistant" autoFocus value={nameInput} onChange={e => setNameInput(e.target.value)} style={{ width: 120, minHeight: 32, padding: '3px 9px' }}
                onKeyDown={e => { if (e.key === 'Enter') saveName(nameInput); if (e.key === 'Escape') setEditingName(false); }} />
              <button type="button" className="close" style={{ margin: 0 }} aria-label="Save the name" title="Save the name" onClick={() => saveName(nameInput)}><Check size={17} /></button>
              <button type="button" className="close" style={{ margin: 0 }} aria-label="Keep the old name" title="Keep the old name" onClick={() => setEditingName(false)}><X size={17} /></button>
            </div>
          ) : (
            <strong className="key" style={{ gap: 3, fontSize: 17 }}>{assistantName}
              <button type="button" className="close" style={{ width: 26, height: 26, margin: 0 }} aria-label="Rename assistant" title="Rename assistant" onClick={() => { setNameInput(assistantName); setEditingName(true); }}><Pencil size={14} /></button>
            </strong>
          )}
          <div style={{ fontSize: 14, color: 'var(--mut)', lineHeight: 1.35 }}>{state}</div>
        </div>
        <button type="button" className="close" aria-label="Close" title="Close" onClick={() => setOpen(false)}><X size={20} /></button>
      </div>

      <div className="chat-list">
        {messages.length === 0 && !sending && (
          <div style={{ margin: 'auto 0', display: 'grid', gap: 8 }}>
            <strong style={{ fontSize: 17 }}>What would you like to know?</strong>
            <span style={{ color: 'var(--mut)', marginBottom: 6 }}>Ask in your own words, or start with one of these.</span>
            {['How many patients today?', "Show today's appointments", 'Any pending lab results?', 'Recent radiology orders'].map(q => (
              <button key={q} type="button" className="btn" style={{ justifyContent: 'flex-start', fontWeight: 500 }} onClick={() => { setInput(q); setTimeout(() => inputRef.current?.focus(), 50); }}>{q}</button>
            ))}
          </div>
        )}
        {messages.map((m, i) => {
          const mine = m.role === 'user';
          const text = mine ? m.content : m.content.replace(/\[NAV:[^\]]+\]/g, '').trim();
          return (
            <div key={i} className={mine ? 'chat-text mine' : 'chat-text'}>
              {mine ? <span style={{ whiteSpace: 'pre-wrap' }}>{text}</span> : renderMarkdown(text)}
              {!mine && PAPERS.some(word => m.content.includes(word)) && <button type="button" className="btn small" style={{ marginTop: 10 }} onClick={() => printChatContent('Clinical report', m.content)}><Printer size={16} />Print report</button>}
            </div>
          );
        })}
        {sending && <div className="chat-text" style={{ display: 'flex', gap: 5 }} role="status" aria-label="The assistant is writing">{[0, 1, 2].map(d => <span key={d} className="chat-dot" style={{ animationDelay: `${d * 0.2}s` }} />)}</div>}
        <div ref={bottomRef} />
      </div>

      <div className="chat-foot">
        {listening && (
          <div className="note red" style={{ margin: '0 0 10px', padding: '7px 12px', alignItems: 'center' }}><Mic size={18} style={{ margin: 0 }} /><span style={{ flex: 1 }}>{commandMode ? `Hey ${assistantName}: speak your command…` : 'Listening… speak now'}</span><button type="button" className="link" onClick={stopVoice}>Stop</button></div>
        )}
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <textarea ref={inputRef} className="field" rows={1} aria-label="Your question" value={input} placeholder="Ask anything about the hospital…" style={{ flex: 1, minHeight: 44, maxHeight: 110, padding: '10px 13px', resize: 'none' }}
            onChange={e => { setInput(e.target.value); if (listening) stopVoice(); }} onKeyDown={handleKey} />
          {voiceSupported && <button type="button" className="btn square" style={{ minHeight: 44, width: 44 }} aria-label={listening ? 'Stop listening' : 'Speak'} title={listening ? 'Stop listening' : 'Speak'} onClick={listening ? stopVoice : startVoice}><Mic size={18} /></button>}
          <button type="button" className="btn main square" style={{ minHeight: 44, width: 44 }} aria-label="Send" title="Send" disabled={sending || !input.trim()} onClick={() => sendMessage()}><Send size={18} /></button>
        </div>
        <div className="chat-tools">
          {voiceSupported && <button type="button" aria-pressed={wakeEnabled} title={wakeEnabled ? `Listens for "Hey ${assistantName}"` : `Start with the words "Hey ${assistantName}"`} onClick={toggleWake}><Ear size={16} />{wakeEnabled ? `Hears "Hey ${assistantName}"` : 'Listen for my call'}</button>}
          {voiceSupported && <button type="button" aria-pressed={autoSpeak} onClick={() => { setAutoSpeak(s => !s); window.speechSynthesis.cancel(); }}>{autoSpeak ? <Volume2 size={16} /> : <VolumeX size={16} />}{autoSpeak ? 'Reads aloud' : 'Read aloud'}</button>}
          <button type="button" title="Clear history" onClick={clearHistory}><Trash2 size={16} />Clear</button>
        </div>
      </div>
    </aside>
  );
}

// Answers with one of these words are papers that somebody may want to print
const PAPERS = ['Report Generated', 'Lab Report', 'Radiology Report', 'TECHNIQUE', 'FINDINGS', 'IMPRESSION', 'RECOMMENDATION', 'clinical significance', 'Discharge Summary', 'Prescription'];
