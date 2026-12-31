import { useCallback, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import api from '../../utils/api';
import { C, grid } from './theme';
import { Badge, Button, Card, Problem, Spinner } from './ui';
import { words } from './format';

/** Asks the AI service. ask(prompt) takes a text or a function that builds it, and gives back the JSON object in the answer, or null. */
export function useAi() {
  const [state, setState] = useState({ busy: false, error: '', data: null });
  const ask = useCallback(async prompt => {
    setState({ busy: true, error: '', data: null });
    try {
      const { data } = await api.post('/ai/suggest', { prompt: typeof prompt === 'function' ? await prompt() : prompt });
      const json = (data?.text || '').match(/\{[\s\S]*\}/);
      const found = json && JSON.parse(json[0]);
      setState({ busy: false, error: found ? '' : 'The answer of the AI service could not be read. Please try again.', data: found });
      return found;
    } catch {
      setState({ busy: false, error: 'The AI service did not answer. Please try again.', data: null });
      return null;
    }
  }, []);
  const clear = useCallback(() => setState({ busy: false, error: '', data: null }), []);
  return { ...state, ask, clear };
}

const LEVEL = { P1: 'red', HIGH: 'red', CRITICAL: 'red', STAT: 'red', IMMEDIATE: 'red', SEVERE: 'red', P2: 'orange', MEDIUM: 'orange', MODERATE: 'orange', URGENT: 'orange', ABNORMAL: 'orange', P3: 'green', LOW: 'green', NORMAL: 'green', ROUTINE: 'blue' };
/** "HIGH: two reasons" as a coloured word with the reason under it. */
export function AiLevel({ children }) {
  const [word, ...rest] = String(children || '—').trim().split(/\s+/), code = word.replace(/\W/g, '').toUpperCase();
  const reason = rest.join(' ').replace(/^[-–—/:,\s]+/, '');
  return <><Badge tone={LEVEL[code]}>{/^P\d$/.test(code) ? code : words(code)}</Badge>{reason && <div style={{ marginTop: 5 }}>{reason}</div>}</>;
}

const Text = ({ value }) => (Array.isArray(value)
  ? <ul style={{ margin: 0, paddingLeft: 18 }}>{value.map((x, i) => <li key={i}>{typeof x === 'object' ? Object.values(x).join(', ') : String(x)}</li>)}</ul>
  : <div style={{ whiteSpace: 'pre-line' }}>{value}</div>);

/** What the AI service wrote, always marked as such. parts: [label, text, list of lines or element]; empty ones are left out. */
export function AiCard({ ai, title, busyText = 'Asking the AI service…', sub = 'Written by AI. It does not replace a clinical judgement.', lead, parts, onRetry, onClose, width = 230, children }) {
  if (ai.busy) return <section className="card"><Spinner text={busyText} /></section>;
  if (ai.error) return <Problem text={ai.error} onRetry={onRetry} />;
  if (!ai.data) return null;
  const shown = parts(ai.data).filter(([, value]) => value && value.length !== 0);
  return (
    <Card icon={Sparkles} title={title} sub={sub} action={onClose && <button type="button" className="close" aria-label="Close" onClick={onClose}><X size={18} /></button>}>
      {lead && <p style={{ margin: '0 0 16px', fontSize: 16, lineHeight: 1.6 }}>{lead(ai.data)}</p>}
      <div style={grid(`repeat(auto-fit, minmax(${width}px, 1fr))`, '16px 26px')}>
        {shown.map(([label, value]) => <div key={label}><div style={{ color: C.mut, fontSize: 14, marginBottom: 3 }}>{label}</div>{typeof value === 'string' || Array.isArray(value) ? <Text value={value} /> : value}</div>)}
      </div>
      {children}
    </Card>
  );
}

/**
 * Above the fields of a form: a draft from the AI service that one press takes over. question(values) builds the prompt.
 * names: which text of the answer belongs to which field: [name, label, allowed values]. missing: what has to be written first.
 */
export function AiDraft({ names, question, button = 'Draft with AI', title, values, fill, missing }) {
  const ai = useAi(), ask = () => ai.ask(() => question(values));
  const use = () => {
    const good = ([name, , allowed]) => ai.data[name] && (!allowed || allowed.includes(String(ai.data[name])));
    fill(Object.fromEntries(names.filter(good).map(([name]) => [name, String(ai.data[name])])));
    ai.clear();
  };
  return (
    <div style={{ marginBottom: 16 }}>
      {!ai.data && <Button small icon={Sparkles} busy={ai.busy} disabled={!!missing} title={missing || undefined} onClick={ask}>{ai.busy ? 'Writing a draft…' : button}</Button>}
      {(ai.data || ai.error) && (
        <AiCard ai={ai} title={title} sub="Written by AI from this record. Read and correct it before you save." onClose={ai.clear} onRetry={ask} parts={d => names.map(([name, label, allowed]) => [label, allowed ? d[name] && words(d[name]) : d[name]])}>
          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
            <Button tone="primary" onClick={use}>Use this draft</Button><Button onClick={ai.clear}>Discard</Button>
          </div>
        </AiCard>
      )}
    </div>
  );
}
