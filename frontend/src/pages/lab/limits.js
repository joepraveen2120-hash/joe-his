// How long a laboratory result may take: set on the test catalogue and on the settings page
import { loadCatalogue, minutesText } from '../../components/module/labtests';

const TIMES = [15, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720, 1440, 2 * 1440, 3 * 1440, 5 * 1440, 7 * 1440, 10 * 1440, 14 * 1440, 21 * 1440, 28 * 1440, 42 * 1440, 56 * 1440];
/** Usual times to choose from, and the one that is set now. */
export const timeOptions = now => [...new Set([...TIMES, now].filter(Boolean))].sort((a, b) => a - b).map(value => ({ value, label: minutesText(value) }));

export const ABOUT_LIMITS = 'Late orders turn red and appear on the home page. A test can have a limit of its own, such as a culture: it then counts for every priority.';
/** The form for the limits, as useCatalogue() knows them. */
export const limitForm = limits => {
  const time = (name, label, now, more) => ({ name, label, type: 'select', numeric: true, required: true, options: timeOptions(now), ...more });
  const after = (than, text) => ({ check: (value, v) => (v[than] && Number(value) < Number(v[than]) ? text : null) });
  return {
    initial: { statMinutes: limits.STAT, urgentMinutes: limits.URGENT, routineMinutes: limits.ROUTINE, callMinutes: limits.call },
    fields: [
      time('statMinutes', 'STAT', limits.STAT), time('urgentMinutes', 'Urgent', limits.URGENT, after('statMinutes', 'Not less than STAT')),
      time('routineMinutes', 'Routine', limits.ROUTINE, after('urgentMinutes', 'Not less than urgent')), time('callMinutes', 'Critical result', limits.call, { hint: 'Until the ward is told' }),
    ],
  };
};
export async function sendLimits(save, body) {
  const saved = await save('put', '/lab/limits', body, 'The time limits are changed');
  if (saved) await loadCatalogue();
  return saved;
}
