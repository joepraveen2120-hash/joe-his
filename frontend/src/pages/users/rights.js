// The roles of the staff, what may be allowed in each part of the app, and what each role usually gets
import { words } from '../../components/module/format';

export const ROLES = [
  { value: 'DOCTOR', detail: 'OPD, IPD, orders and records' }, { value: 'NURSE', detail: 'Triage, nursing care, IPD and ICU' }, { value: 'RECEPTIONIST', detail: 'Patients, appointments and check-in' },
  { value: 'LAB_TECHNICIAN', detail: 'Samples and results' }, { value: 'RADIOLOGIST', detail: 'Scans and reports' }, { value: 'PHARMACIST', detail: 'Prescriptions and medicines' },
  { value: 'CASHIER', detail: 'Bills and payments' }, { value: 'INSURANCE_COORDINATOR', detail: 'Claims and approvals' }, { value: 'ADMIN', detail: 'Everything, without limits' },
].map(r => ({ ...r, label: words(r.value) }));

export const ACTIONS = [['VIEW', 'See'], ['CREATE', 'Add'], ['EDIT', 'Change'], ['DELETE', 'Delete']];
/** The parts of the app as in the menu. Only rights that the app asks for are listed; key + action is the name the server knows. */
export const AREAS = [
  { group: 'Overview', areas: [['DASHBOARD', 'Dashboard', 'V']] },
  { group: 'Patient Flow', areas: [['PATIENTS', 'Patients', 'VCED'], ['APPOINTMENTS', 'Appointments', 'VCED'], ['CHECKIN', 'Check-In', 'VCE'], ['TRIAGE', 'Triage / Vitals', 'VCE'], ['OPD', 'OPD', 'VCE'], ['EMERGENCY', 'Emergency', 'VCE'], ['EMR', 'Clinical Records', 'VCE']] },
  { group: 'Departments', areas: [['LAB', 'Laboratory', 'VCED'], ['RADIOLOGY', 'Radiology', 'VCED'], ['PHARMACY', 'Pharmacy', 'VCED'], ['BLOODBANK', 'Blood Bank', 'VCE']] },
  { group: 'Inpatient', areas: [['ADT', 'Admission', 'VCE'], ['IPD', 'IPD', 'VCE'], ['NURSING', 'Nursing', 'VCE'], ['OT', 'Operation Theatre', 'VCED'], ['ICU', 'ICU', 'VCE']] },
  { group: 'Finance', areas: [['BILLING', 'Billing', 'VCE'], ['INSURANCE', 'Insurance', 'VCE']] },
  { group: 'Records', areas: [['DISCHARGE', 'Discharge and Follow-Up', 'VCE'], ['MRD', 'MRD', 'VCE'], ['REPORTS', 'Reports', 'V']] },
  { group: 'Administration', areas: [['MASTERS', 'Master Data and Inventory', 'VCED'], ['USERS', 'Users', 'VCE'], ['SETTINGS', 'Settings', 'VE']] },
].map(g => ({ ...g, areas: g.areas.map(([key, label, may]) => ({ key, label, rights: ACTIONS.filter(([a]) => may.includes(a[0])).map(([a]) => `${key}_${a}`) })) }));
const EVERY = AREAS.flatMap(g => g.areas);
export const EVERYTHING = EVERY.flatMap(a => a.rights);

const all = (...areas) => areas.flatMap(a => [`${a}_VIEW`, `${a}_CREATE`, `${a}_EDIT`]), see = (...areas) => areas.map(a => `${a}_VIEW`);
export const USUAL = {
  ADMIN: EVERYTHING,
  RECEPTIONIST: [...see('DASHBOARD', 'BILLING', 'DISCHARGE', 'EMERGENCY'), 'EMERGENCY_CREATE', ...all('PATIENTS', 'APPOINTMENTS', 'CHECKIN')],
  DOCTOR: [...see('DASHBOARD', 'PATIENTS', 'APPOINTMENTS', 'CHECKIN', 'TRIAGE', 'LAB', 'RADIOLOGY', 'PHARMACY', 'IPD', 'BLOODBANK'), 'TRIAGE_CREATE', 'LAB_CREATE', 'RADIOLOGY_CREATE', 'BLOODBANK_CREATE', ...all('EMERGENCY', 'OPD', 'EMR', 'ICU', 'OT', 'DISCHARGE')],
  NURSE: [...see('DASHBOARD', 'PATIENTS', 'OPD', 'EMR', 'IPD', 'LAB', 'PHARMACY', 'OT', 'DISCHARGE', 'BLOODBANK'), 'BLOODBANK_CREATE', ...all('EMERGENCY', 'CHECKIN', 'TRIAGE', 'NURSING', 'ICU')],
  LAB_TECHNICIAN: [...see('DASHBOARD', 'PATIENTS', 'EMR', 'DISCHARGE'), ...all('LAB', 'BLOODBANK')], RADIOLOGIST: [...see('DASHBOARD', 'PATIENTS', 'DISCHARGE'), ...all('RADIOLOGY')],
  PHARMACIST: [...see('DASHBOARD', 'PATIENTS', 'MASTERS', 'DISCHARGE'), ...all('PHARMACY')], CASHIER: [...see('DASHBOARD', 'PATIENTS', 'DISCHARGE'), ...all('BILLING')],
  INSURANCE_COORDINATOR: [...see('DASHBOARD', 'PATIENTS', 'BILLING', 'DISCHARGE'), ...all('INSURANCE')],
};
export const usualOf = role => new Set(USUAL[role] ?? []);

/** What is ticked and what the ticks need: whoever may add or change something also sees it. */
export function toggle(rights, right, on) {
  const next = new Set(rights), view = `${right.split('_')[0]}_VIEW`, area = EVERY.find(a => a.rights.includes(right));
  if (on) { next.add(right); next.add(view); } else (right === view ? area.rights : [right]).forEach(r => next.delete(r));
  return next;
}

/** How rights differ from the usual ones of the role: "3 more, 1 fewer", or nothing. */
export function difference(rights, role) {
  const usual = usualOf(role), more = EVERYTHING.filter(r => rights.has(r) && !usual.has(r)).length, fewer = EVERYTHING.filter(r => !rights.has(r) && usual.has(r)).length;
  return [more && `${more} more`, fewer && `${fewer} fewer`].filter(Boolean).join(', ');
}
/** "see and add": the usual rights in one part of the app */
export const usualIn = (area, role) => ACTIONS.filter(([a]) => usualOf(role).has(`${area.key}_${a}`)).map(([, label]) => label.toLowerCase()).join(', ') || 'no access';
export const opens = rights => EVERY.filter(a => rights.has(a.rights[0])).length;
export const areasInAll = EVERY.length;
