// Who the hospital is and the rules it works by, as the page "Settings" keeps them.
// They are loaded when the app opens, before the first page is drawn, so that every paper and page can use them at once.
import { useSyncExternalStore } from 'react';
import api from '../../utils/api';

/** What counts until the answer of the server is there, and when it does not come. The server has the same: HospitalSettings.java */
const USUAL = {
  name: 'Joe HIS', tagline: 'Multi-Specialty Hospital', level2Minutes: 10, level3Minutes: 30, level4Minutes: 60, level5Minutes: 120, bedWaitMinutes: 240, emergencyPlaces: [],
  cleaningMinutes: 20, lateOperationMinutes: 60, bloodReserveHours: 72, bloodMinimum: {}, ready: false,
};
let now = USUAL, answer = '', asked = 0;
const watchers = new Set();
const tell = next => { now = next; watchers.forEach(f => f()); };
const watch = f => { watchers.add(f); return () => watchers.delete(f); };

/** Takes over what the server sent. Without a change nothing is drawn again. */
export function setHospital(data) {
  const text = JSON.stringify(data);
  if (text !== answer || !now.ready) { answer = text; tell({ ...USUAL, ...data, ready: true }); }
}
export async function loadHospital() {
  asked = Date.now();
  try { setHospital((await api.get('/settings')).data); } catch { if (!now.ready) tell({ ...now, ready: true }); }
}
/** Reads them again when they are older than so many minutes: somebody else may have changed them. */
export const refreshHospital = minutes => { if (Date.now() - asked > minutes * 60000) loadHospital(); };

/** For papers and calculations: the settings as they are now. */
export const hospital = () => now;
/** The same for a page, which is drawn again after a change. */
export const useHospital = () => useSyncExternalStore(watch, () => now);

/** Below the name on a paper: [address, how to reach it] */
export const addressLines = h => [h.address, [h.phone && `Phone ${h.phone}`, h.emergencyPhone && `emergency ${h.emergencyPhone}`, h.email, h.website].filter(Boolean).join('  ·  ')].filter(Boolean);
/** The numbers under which the authorities know it, for the last line of a paper */
export const officialLine = h => [h.registrationNumber && `Registration ${h.registrationNumber}`, h.gstNumber && `GSTIN ${h.gstNumber}`].filter(Boolean).join('  ·  ');
