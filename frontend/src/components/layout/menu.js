import {
  Activity, Ambulance, Archive, BedDouble, BedSingle, Building2, CalendarDays, ChartColumn, ClipboardCheck, ClipboardList, ClipboardPen, ContactRound, DoorOpen, Droplets, FileBadge, FolderHeart, Gauge, HeartPulse, Landmark, LayoutDashboard,
  ListChecks, Network, Package, Pill, Radiation, ReceiptText, Repeat, ScanLine, Scissors, Settings, ShieldCheck, Stethoscope, TestTubes, UserCog, UsersRound,
} from 'lucide-react';

/**
 * The menu of the app. Groups, names and order are the ones everybody in the hospital knows: they stay as they are, and a new page gets a name in the same style. The title of a page is its name here.
 * words: what people also type into the search to find the page. count: which number of /dashboard/counts stands beside it.
 * sub: the parts of a page. at: what the address says when this part is open; any: this one may have every value. A part with a path is a page of its own.
 */
export const MENU = [
  { title: 'Overview', items: [
    { path: '/', label: 'Dashboard', icon: LayoutDashboard, words: 'home overview today' },
  ] },
  { title: 'Patient Flow', items: [
    { path: '/patients', label: 'Patients', icon: UsersRound, perm: 'PATIENTS_VIEW', words: 'register registry mrn' },
    { path: '/appointments', label: 'Appointments', icon: CalendarDays, perm: 'APPOINTMENTS_VIEW', count: 'appointments', words: 'booking schedule clinic hours doctors timetable' },
    { path: '/checkin', label: 'Check-In', icon: ClipboardCheck, perm: 'CHECKIN_VIEW', words: 'arrival front desk' },
    { path: '/triage', label: 'Triage / Vitals', icon: HeartPulse, perm: 'TRIAGE_VIEW', count: 'triage', words: 'vital signs' },
    { path: '/opd', label: 'OPD', icon: Stethoscope, perm: 'OPD_VIEW', count: 'consultation', words: 'consultation outpatient doctor prescription clinic' },
    { path: '/emergency', label: 'Emergency', icon: Ambulance, perm: 'EMERGENCY_VIEW', count: 'emergency', words: 'casualty er trauma accident ambulance police medico-legal mlc urgent' },
    { path: '/emr', label: 'Clinical Records', icon: FolderHeart, perm: 'EMR_VIEW', words: 'emr history chart' },
  ] },
  { title: 'Departments', items: [
    { path: '/lab', label: 'Laboratory', icon: TestTubes, perm: 'LAB_VIEW', count: 'lab', words: 'lab blood test result', sub: [
      { path: '/lab/tests', label: 'Test Catalogue', icon: ClipboardList, perm: 'LAB_EDIT', words: 'normal range critical limit unit sample time' },
      { path: '/lab/quality', label: 'Quality Control', icon: Gauge, perm: 'LAB_EDIT', words: 'analyser qc levey jennings westgard lot' },
    ] },
    { path: '/radiology', label: 'Radiology', icon: ScanLine, perm: 'RADIOLOGY_VIEW', count: 'radiology', words: 'x-ray scan ct mri pacs images' },
    { path: '/pharmacy', label: 'Pharmacy', icon: Pill, perm: 'PHARMACY_VIEW', count: 'pharmacy', words: 'medicine dispense' },
    { path: '/blood-bank', label: 'Blood Bank', icon: Droplets, perm: 'BLOODBANK_VIEW', count: 'bloodBank', words: 'donor donation transfusion cross-match unit group plasma platelets red cells' },
  ] },
  { title: 'Inpatient', items: [
    { path: '/adt', label: 'Admission', icon: BedDouble, perm: 'ADT_VIEW', count: 'admissions', words: 'adt admissions bed', sub: [
      { at: 'tab=active', label: 'Active Patients', words: 'in hospital inpatients' }, { at: 'tab=pending', label: 'Pending Requests', words: 'waiting for a bed' }, { at: 'tab=admit', label: 'New Admission', perm: 'ADT_CREATE', words: 'admit' },
      { at: 'tab=discharge', label: 'Discharge', perm: 'ADT_EDIT', words: 'leave' }, { at: 'tab=transfer', label: 'Transfer', perm: 'ADT_EDIT', words: 'move other bed ward' }, { at: 'tab=beds', label: 'Bed Status', words: 'beds free occupied' }, { at: 'tab=history', label: 'History', words: 'discharged past stays' },
    ] },
    { path: '/ipd', label: 'IPD', icon: Building2, perm: 'IPD_VIEW', words: 'wards inpatient rounds' },
    { path: '/nursing', label: 'Nursing', icon: ClipboardPen, perm: 'NURSING_VIEW', words: 'nurse medicines care' },
    { path: '/ot', label: 'Operation Theatre', icon: Scissors, perm: 'OT_VIEW', count: 'theatre', words: 'ot surgery operation' },
    { path: '/icu', label: 'ICU', icon: Activity, perm: 'ICU_VIEW', count: 'icu', words: 'intensive care' },
  ] },
  { title: 'Finance', items: [
    { path: '/billing', label: 'Billing', icon: ReceiptText, perm: 'BILLING_VIEW', words: 'bill invoice payment' },
    { path: '/insurance', label: 'Insurance', icon: ShieldCheck, perm: 'INSURANCE_VIEW', words: 'claim pre-auth' },
    { path: '/inventory', label: 'Inventory', icon: Package, perm: 'MASTERS_VIEW', words: 'stock store', sub: [
      { at: 'tab=items', label: 'Item Master', words: 'items' }, { at: 'tab=categories', label: 'Categories' }, { at: 'tab=vendors', label: 'Vendors', words: 'suppliers' },
      { at: 'tab=buying&view=requests', label: 'Purchase Requisition', words: 'pr requests' }, { at: 'tab=buying&view=orders', label: 'Purchase Orders', words: 'po' }, { at: 'tab=buying&view=deliveries', label: 'GRN', words: 'goods receipt note deliveries' },
      { at: 'tab=batches', label: 'Batch / Stock', words: 'batches lot' }, { at: 'tab=movements&kind=issue', label: 'Stock Issue', words: 'issued to a department' }, { at: 'tab=movements&kind=move', label: 'Stock Transfer', words: 'moved to a store' },
      { at: 'tab=movements&kind=back', label: 'Stock Return', words: 'returned' }, { at: 'tab=movements&kind=use', label: 'Consumption', words: 'used' }, { at: 'tab=batches', any: 'expiry', label: 'Expiry Alerts', words: 'expired expires' },
      { at: 'tab=counts', label: 'Stock Audit', words: 'count counted' }, { at: 'tab=items&stock=low', label: 'Reorder', words: 'running low' }, { at: 'tab=reports', label: 'Reports', words: 'inventory excel' },
    ] },
  ] },
  { title: 'Records', items: [
    { path: '/discharge', label: 'Discharge', icon: DoorOpen, perm: 'DISCHARGE_VIEW', count: 'discharge', words: 'summary leave gate pass' },
    { path: '/mrd', label: 'MRD', icon: Archive, perm: 'MRD_VIEW', words: 'medical records files coding' },
    { path: '/followup', label: 'Follow-Up', icon: Repeat, perm: 'DISCHARGE_VIEW', words: 'calls after discharge' },
    { path: '/reports', label: 'Reports', icon: ChartColumn, perm: 'REPORTS_VIEW', words: 'figures statistics management income occupancy mis analysis' },
  ] },
  { title: 'Administration', items: [
    { path: '/master/departments', label: 'Departments', icon: Network, perm: 'MASTERS_VIEW' },
    { path: '/master/staff', label: 'Staff Directory', icon: ContactRound, perm: 'MASTERS_VIEW', words: 'doctors nurses' },
    { path: '/master/services', label: 'Services', icon: ListChecks, perm: 'MASTERS_VIEW', words: 'prices' },
    { path: '/master/wards', label: 'Wards & Beds', icon: BedSingle, perm: 'MASTERS_VIEW' },
    { path: '/master/payers', label: 'Payers', icon: Landmark, perm: 'MASTERS_VIEW' },
    { path: '/master/insurance-plans', label: 'Insurance Plans', icon: FileBadge, perm: 'MASTERS_VIEW' },
    { path: '/master/radiology-procedures', label: 'Radiology Procedures', icon: Radiation, perm: 'MASTERS_VIEW' },
    { path: '/users', label: 'Users', icon: UserCog, perm: 'USERS_VIEW', words: 'accounts rights permissions' },
    { path: '/settings', label: 'Settings', icon: Settings, perm: 'SETTINGS_VIEW', words: 'hospital name address limits rules paper header logo' },
  ] },
];

/** The part of the menu that this user may open */
export function menuFor(hasPermission) {
  const mine = list => list.filter(x => !x.perm || hasPermission(x.perm));
  return MENU.map(group => ({ ...group, items: mine(group.items).map(i => { const sub = i.sub && mine(i.sub); return { ...i, sub: sub?.length ? sub : undefined }; }) })).filter(group => group.items.length);
}

export const pathOf = (item, part) => part.path ?? `${item.path}?${part.at}${part.any ? `&${part.any}=all` : ''}`;
/** Which part of a page is open: the one that says the most about the address. An opened record, or a view without a line of its own, belongs to none of them. */
export function partOf(item, pathname, search) {
  const own = item.sub.find(p => p.path === pathname), now = new URLSearchParams(search);
  if (own || pathname !== item.path || now.get('id')) return own;
  if (!now.get('tab')) now.set('tab', new URLSearchParams(item.sub[0].at).get('tab'));
  const said = p => [...new URLSearchParams(p.at)], fits = item.sub.filter(p => p.at && said(p).every(([key, value]) => now.get(key) === value) && (!p.any || now.get(p.any)));
  const weight = p => said(p).length + (p.any ? 1 : 0);
  return fits.sort((a, b) => weight(b) - weight(a))[0];
}
/** The page at this address, also one that stands below another in the menu */
export const pageAt = pathname => MENU.flatMap(g => g.items).flatMap(i => [i, ...(i.sub ?? [])]).find(i => i.path === pathname);
/** Every page and then every part of a page, for the search: { to, label, icon, words, of } */
export function placesFor(hasPermission) {
  const items = menuFor(hasPermission).flatMap(g => g.items);
  return [...items.map(i => ({ to: i.path, label: i.label, icon: i.icon, words: i.words, of: 'Page' })), ...items.flatMap(i => (i.sub ?? []).map(p => ({ to: pathOf(i, p), label: p.label, icon: p.icon ?? i.icon, words: p.words, of: i.label })))];
}
