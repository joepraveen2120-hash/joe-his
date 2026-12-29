import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../utils/api';

export function errorText(error) {
  const data = error?.response?.data;
  if (typeof data === 'string' && data && data.length < 300 && !data.startsWith('<')) return data;
  if (data?.message) return data.message;
  if (error?.response?.status === 403) return 'Your account does not have permission for this.';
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

/** One save at a time: a second click while the first is on its way does nothing. */
export function useSave() {
  const notify = useNotify();
  const [busy, setBusy] = useState(false);
  const working = useRef(false);

  const save = useCallback(async (method, url, body, message) => {
    if (working.current) return null;
    working.current = true;
    setBusy(true);
    try {
      const { data } = await api.request({ method, url, data: method === 'delete' ? undefined : body ?? {} });
      if (message) notify(typeof message === 'function' ? message(data) : message);
      return data ?? true;
    } catch (error) {
      notify(errorText(error), 'error');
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
  const run = useCallback(async (method, path, body, message) => {
    const result = await save(method, path, body, message);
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

  const go = useCallback((changes, replace) => setParams(old => {
    const next = new URLSearchParams(old);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    return next;
  }, { replace }), [setParams]);

  const before = useRef(id);
  const returned = useRef(onReturn);
  useEffect(() => { returned.current = onReturn; });
  useEffect(() => {
    if (before.current && !id) returned.current?.();
    before.current = id;
  }, [id]);

  return {
    id, tab: params.get('tab') || firstTab, section: params.get('section'), param: name => params.get(name),
    open: (record, section) => go({ id: record, section }),
    close: () => go({ id: null, section: null }),
    setTab: tab => go({ tab }, true),
    setSection: section => go({ section }, true),
  };
}

/** As the ref of something that has just been opened: scrolls only as far as needed to see it. */
export const intoView = el => el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
