import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../utils/api';

export function errorText(error) {
  const data = error?.response?.data;
  if (typeof data === 'string' && data && data.length < 300 && !data.startsWith('<')) return data;
  if (data?.message) return data.message;
  if (error?.response?.status === 403) return 'Your account does not have permission for this.';
  if (error?.response?.status === 404) return 'This entry was not found. It may have been deleted.';
  if (!error?.response) return 'The server did not answer. Check that the backend is running, then try again.';
  return 'Something went wrong on the server. Please try again.';
}

export const Notify = createContext(() => {});
/** notify('Saved') or notify('It failed', 'error') shows a message at the top of the page. */
export const useNotify = () => useContext(Notify);

/** Loads a URL, and again whenever the parameters or the version change. While it reloads, the old data stays on screen. */
export function useLoad(url, params, version = 0) {
  const [state, setState] = useState({ data: null, loading: !!url, error: null });
  const query = JSON.stringify(params ?? {});
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!url) return;
    const mine = ++latest.current;
    setState(old => ({ ...old, loading: true }));
    try {
      const { data } = await api.get(url, { params: JSON.parse(query) });
      if (mine === latest.current) setState({ data, loading: false, error: null });
    } catch (error) {
      if (mine === latest.current) setState(old => ({ ...old, loading: false, error: errorText(error) }));
    }
  }, [url, query]);

  useEffect(() => {
    reload();
    return () => { latest.current++; };
  }, [reload, version]);

  const setData = useCallback(data => { latest.current++; setState({ data, loading: false, error: null }); }, []);
  return { ...state, reload, setData };
}

/** [round, again]: the version for useLoad, and the way to load everything that uses it once more. */
export function useRound() {
  const [round, setRound] = useState(0);
  return [round, useCallback(() => setRound(n => n + 1), [])];
}

/** The time, renewed every minute: for what is due now or late. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(timer); }, []);
  return now;
}

/**
 * One save at a time: a second click while the first is on its way does nothing.
 * refused(data) sees the answer of a refusal first; when it returns true, the page shows it itself.
 */
export function useSave() {
  const notify = useNotify();
  const [busy, setBusy] = useState(false);
  const working = useRef(false);

  const save = useCallback(async (method, url, body, message, refused) => {
    if (working.current) return null;
    working.current = true;
    setBusy(true);
    try {
      const { data } = await api.request({ method, url, data: method === 'delete' ? undefined : body ?? {} });
      if (message) notify(typeof message === 'function' ? message(data) : message);
      return data || true; // an empty answer, as after deleting, is a success as well
    } catch (error) {
      if (!refused?.(error.response?.data)) notify(errorText(error), 'error');
      return null;
    } finally {
      working.current = false;
      setBusy(false);
    }
  }, [notify]);

  return { busy, save };
}

/**
 * A record page: loads the record and shows what the server sends back after each save.
 * A refused save often means that somebody else was faster, so the record is loaded again. Open forms keep what was typed.
 */
export function useRecord(url) {
  const { data, loading, error, reload, setData } = useLoad(url);
  const { busy, save } = useSave();
  const run = useCallback(async (method, path, body, message, refused) => {
    const result = await save(method, path, body, message, refused);
    if (result) setData(result);
    else reload();
    return result;
  }, [save, setData, reload]);
  return { data, loading, error, reload, setData, busy, run };
}

/** What was typed but not saved yet, kept while the user looks at another section of the same record. */
export const Drafts = createContext(null);
export const useDrafts = () => useContext(Drafts);

/**
 * Which tab, record and section is open. It lives in the address (/icu?id=10&section=rounds), so the browser's
 * back button, a reload and links from other modules all lead to the right place.
 */
export function usePlace(firstTab, onReturn) {
  const [params, setParams] = useSearchParams();
  const id = Number(params.get('id')) || null;

  // Starts from the address itself, so that two changes right after each other add up
  const go = useCallback((changes, replace) => {
    const next = new URLSearchParams(window.location.search);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    setParams(next, { replace });
  }, [setParams]);

  const before = useRef(id);
  const returned = useRef(onReturn);
  useEffect(() => { returned.current = onReturn; });
  useEffect(() => {
    if (before.current && !id) returned.current?.();
    before.current = id;
  }, [id]);

  return {
    id, tab: params.get('tab') || firstTab, section: params.get('section'), param: name => params.get(name), go,
    open: (record, section) => go({ id: record, section }),
    close: () => go({ id: null, section: null }),
    setTab: tab => go({ tab }, true),
    setSection: section => go({ section }, true),
  };
}

/** As the ref of something that has just been opened: scrolls only as far as needed to see it. */
export const intoView = el => el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
