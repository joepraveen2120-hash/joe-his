// Prescriptions of the consultation and the pharmacy.
// A line is { medicineId, drugName, strength, quantity, directions: "how often | how long", indication, route }

/** How often, with the doses that makes a day. */
const FREQUENCIES = {
  'Once daily (OD)': 1, 'Twice daily (BD)': 2, 'Three times daily (TID)': 3, 'Four times daily (QID)': 4, 'Every 6 hours (Q6H)': 4, 'Every 8 hours (Q8H)': 3, 'Every 12 hours (Q12H)': 2,
  'At bedtime (HS)': 1, 'As needed (SOS/PRN)': null, 'Before meals (AC)': 3, 'After meals (PC)': 3, 'Stat (immediately)': 1,
};
/** How long, in days. */
const DURATIONS = { '1 day': 1, '2 days': 2, '3 days': 3, '5 days': 5, '7 days': 7, '10 days': 10, '14 days': 14, '1 month': 30, '2 months': 60, '3 months': 90, Ongoing: null, 'Till review': null };
export const HOW_OFTEN = Object.keys(FREQUENCIES), HOW_LONG = Object.keys(DURATIONS);
export const RX_ROUTES = ['Oral', 'Under the tongue', 'IV', 'IM', 'SC', 'On the skin', 'Eye', 'Ear', 'Nose', 'Inhalation', 'Rectal', 'Vaginal'];

export const directionsOf = row => { const [often = '', long = ''] = (row.directions || '').split('|').map(x => x.trim()); return { often, long }; };
export const directions = (often, long) => [often, long].filter(Boolean).join(' | ');
/** How many tablets the directions add up to, or null. */
export const amountOf = row => { const { often, long } = directionsOf(row); return FREQUENCIES[often] * DURATIONS[long] || null; };

export const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
/** The medicine of our list that a line means, or nothing: then somebody has to choose one. */
export const medicineOf = (row, medicines) => medicines.find(m => (row.medicineId ? String(m.id) === String(row.medicineId) : same(m.medicineName, row.drugName)));
export const medicineOption = m => ({ value: m.id, label: m.medicineName, detail: [m.genericName, m.strength, m.dosageForm, m.stock > 0 ? `${m.stock} in stock` : 'not in stock'].filter(Boolean).join(' · ') });

const ROUTE_OF = { Tablet: 'Oral', Capsule: 'Oral', Syrup: 'Oral', Suspension: 'Oral', Inhaler: 'Inhalation', Cream: 'On the skin', Ointment: 'On the skin', Gel: 'On the skin', Lotion: 'On the skin', Patch: 'On the skin', Suppository: 'Rectal' };
export const routeOf = m => ROUTE_OF[m?.dosageForm] ?? (/\beye\b/i.test(m?.medicineName) ? 'Eye' : /\bear\b/i.test(m?.medicineName) ? 'Ear' : /nasal/i.test(m?.medicineName) ? 'Nose' : '');

/** "Three times daily (TID)" as a patient reads it: "three times daily". */
const plainly = text => String(text || '').replace(/\s*\([^)]*\)\s*$/, '').replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase());
/** "500mg, three times daily, for 5 days, oral" */
export const directionText = ({ dose, often, long, route }) => [dose, plainly(often), long && (/^\d/.test(long) ? `for ${long}` : plainly(long)), route && (/^(IV|IM|SC|NG)/.test(route) ? route : plainly(route))].filter(Boolean).join(', ');

// ── Allergies ──

/** Substances that are often not tolerated together. Sulphates (zinc, iron, magnesium) are no sulfa drugs. */
const FAMILIES = [
  /penicillin|\w*cillin\b|clavulan/i, /\bcef\w+|\bceph\w+/i, /\bsul(?:f|ph)a(?!te)|trimoxazole/i, /\bnsaid|aspirin|ibuprofen|fenac\b|ketorolac|naproxen|mefenamic|indomethacin|oxicam\b|coxib\b/i,
  /floxacin\b|quinolone/i, /thromycin\b|macrolide/i, /codeine|morphine|tramadol|fentanyl|opioid|opiate/i,
];
/** The allergy that speaks against a medicine, or nothing. It knows names and the usual families; it does not replace the look of a pharmacist. */
export function clash(allergies, ...names) {
  const text = names.filter(Boolean).join(' ').toLowerCase();
  return text ? (allergies || []).find(a => FAMILIES.some(f => f.test(a) && f.test(text)) || a.toLowerCase().split(/[^a-z]+/).some(w => w.length > 4 && text.includes(w))) : undefined;
}
