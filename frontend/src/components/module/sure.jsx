import { useState } from 'react';
import { Note } from './ui';

/**
 * What the server asks before it does something unusual. The question stands in the form until something is changed there; pressing the button again is the answer.
 * run(method, path, body, message, refused): from useRecord or useSave. send(path, body, values, message) saves; extra(values) and label(values, first, then) belong into the form.
 */
export function useSure(run) {
  const [asked, setAsked] = useState(null), key = values => JSON.stringify(values), open = values => (asked?.values === key(values) ? asked.data : null);
  return {
    open,
    send: (path, body, values, message, method = 'post') => run(method, path, { ...body, sure: !!open(values) }, message, data => { if (data?.question) setAsked({ data, values: key(values) }); return !!data?.question; }),
    extra: values => open(values) && <div role="alert" style={{ marginTop: 16 }}><Note tone="orange" style={{ margin: 0 }}>{open(values).message}</Note></div>,
    label: (values, first, then) => (open(values) ? then : first),
  };
}
