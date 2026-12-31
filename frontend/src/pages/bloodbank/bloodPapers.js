// Papers and labels of the blood bank.
import { html, table } from '../../components/module/print';
import { printLabels } from '../../components/module/labels';
import { hospital } from '../../components/module/hospital';
import { ageSex, degrees, doctorName, fmtDate, fmtDateTime, fmtShort, fmtTime, mrnOf, personName, plural } from '../../components/module/format';
import { COMPONENT, CROSSMATCH, KIND, MATCH, QUESTIONS, REACTION, TESTS, URGENCY, amount, donorName, givenOf, hasCells, placeOf } from './bloodData';

const known = v => v !== null && v !== undefined && v !== '' && v !== false;
const part = (title, text) => known(text) && html`<h2>${title}</h2><p>${text}</p>`;
const upper = text => text[0].toUpperCase() + text.slice(1);
const licence = () => (hospital().bloodLicence ? `Blood bank licence ${hospital().bloodLicence}. ` : '');
const KEEP = { RED_CELLS: 'Keep at 2 to 6 °C', WHOLE_BLOOD: 'Keep at 2 to 6 °C', PLASMA: 'Keep at −30 °C or colder', CRYO: 'Keep at −30 °C or colder', PLATELETS: 'Keep at 20 to 24 °C, moving' };

const facts = r => [
  ['Patient', personName(r.patient)], ['MRN', r.patient.mrn], ['Age and sex', ageSex(r.patient)], ['Date of birth', fmtDate(r.patient.dateOfBirth)], ['Where', placeOf(r)], ['Doctor', r.doctor && doctorName(r.doctor)],
];
const groupLine = r => (r.groupedAt ? `${r.bloodGroup}, ${r.antibodies === 'POSITIVE' ? `antibodies: ${r.antibodyNote}` : 'no antibodies found'}` : 'Not tested yet');

const requestPaper = ({ request: r }) => ({
  title: 'Request for blood', number: r.requestNumber, facts: [...facts(r), ['Asked for', fmtDateTime(r.requestedAt)], ['Needed at', fmtDateTime(r.neededAt)], ['Urgency', URGENCY[r.urgency][0]]],
  body: html`<h2>What is needed</h2><p><b>${upper(amount(r))}</b></p>${part('Reason', r.indication)}
    ${part('Values', [r.haemoglobin && `Haemoglobin ${r.haemoglobin} g/dL`, known(r.platelets) && `Platelets ${r.platelets.toLocaleString('en-IN')} /µL`].filter(Boolean).join(', '))}
    ${part('Earlier transfusions, reactions, births', r.earlier)}${part('Special wishes', r.special)}${part('Consent', r.consentBy && `Signed by ${r.consentBy}`)}`,
  signatures: ['Doctor who asks for it', 'Received in the blood bank'], foot: licence(),
});

const matchPaper = d => {
  const r = d.request, cells = hasCells(r.component), rows = d.matches.filter(m => !['FREED'].includes(m.status));
  return {
    title: cells ? 'Cross-match report' : 'Units for the patient', number: r.requestNumber, facts: [...facts(r), ['Asked for', upper(amount(r))], ['Sample taken', r.sampleTakenAt && fmtDateTime(r.sampleTakenAt)], ['Good until', d.sampleUntil && fmtDateTime(d.sampleUntil)]],
    body: html`${part('Blood group and antibodies', `${groupLine(r)}${r.groupedAt ? `\nTested by ${r.groupedBy}, ${fmtDateTime(r.groupedAt)}` : ''}`)}
      ${table('Units', ['Unit', 'Group', 'What', 'Ends', ...(cells ? ['Cross-match'] : []), 'Tested', 'State'], rows.map(m => [html`<b>${m.unit.unitNumber}</b>`, m.unit.bloodGroup, COMPONENT[m.unit.component], fmtDate(m.unit.expiresAt), ...(cells ? [CROSSMATCH[m.crossmatch][0]] : []), `${m.matchedBy}, ${fmtShort(m.matchedAt)}`, MATCH[m.status][0]]))}`,
    signatures: ['Tested by', 'Doctor of the blood bank'], foot: `Before the start, two people compare the patient, the wrist band and the bag. ${licence()}`,
  };
};

const readingTable = list => table('', ['Time', '#Temp. °C', '#Pulse', '#Pressure', '#Breaths', '#Oxygen %', 'By'], list.map(x => [fmtTime(x.recordedAt), degrees(x.temperature), x.pulse, x.systolic && `${x.systolic}/${x.diastolic ?? '—'}`, x.respiratoryRate, x.spo2, [x.recordedBy, x.note].filter(Boolean).join(': ')]));
const reactionText = m => (m.reactionAt ? [`${REACTION[m.reaction][0]}, ${fmtDateTime(m.reactionAt)}`, m.reactionNote, m.reactionTreatment && `Treatment: ${m.reactionTreatment}`, m.finding && `Finding of the blood bank: ${m.finding} (${m.findingBy})`].filter(Boolean).join('\n') : null);

const transfusionPaper = d => {
  const r = d.request;
  return {
    title: 'Transfusion record', number: r.requestNumber, facts: [...facts(r), ['Blood group', r.bloodGroup], ['Reason', r.indication], ['Asked for', upper(amount(r))]],
    body: givenOf(d).map(m => html`<h2>${m.unit.unitNumber}, ${m.unit.bloodGroup}, ${COMPONENT[m.unit.component].toLowerCase()}</h2>
      <p>Handed out ${fmtDateTime(m.issuedAt)} by ${m.issuedBy}, compared by ${m.checkedBy}, taken along by ${m.collectedBy}${m.signedBy && `. Without a cross-match, ${m.signedBy} answers for it`}.
Started ${fmtDateTime(m.startedAt)} by ${m.startedBy}, checked at the bed with ${m.secondCheck}.
${m.endedAt ? `Ended ${fmtDateTime(m.endedAt)} by ${m.endedBy}, ${m.volumeGiven} mL given${m.stopped ? ', stopped early' : ''}.` : 'Still running.'}</p>
      ${readingTable(d.readings[m.id] || [])}${m.reactionAt ? html`<p><b>Reaction:</b> ${reactionText(m)}</p>` : m.endedAt && html`<p>No reaction.</p>`}`),
    signatures: ['Nurse', 'Doctor'], foot: licence(),
  };
};

const reactionPaper = (d, m) => ({
  title: 'Transfusion reaction', number: m.unit.unitNumber, facts: [...facts(d.request), ['Blood group', d.request.bloodGroup], ['Unit', `${m.unit.unitNumber}, ${m.unit.bloodGroup}`], ['What', COMPONENT[m.unit.component]], ['Started', fmtDateTime(m.startedAt)], ['Reaction at', fmtDateTime(m.reactionAt)], ['Volume given', known(m.volumeGiven) && `${m.volumeGiven} mL`]],
  body: html`${part('Kind', REACTION[m.reaction][0])}${part('What was seen', m.reactionNote)}${part('Treatment', m.reactionTreatment)}${part('Finding of the blood bank', m.finding ? `${m.finding}\n${m.findingBy}` : 'Still open')}<h2>Readings</h2>${readingTable(d.readings[m.id] || [])}`,
  signatures: ['Doctor in the ward', 'Doctor of the blood bank'], foot: licence(),
});

/** What can be printed of a request at this moment. */
export const requestPapers = d => [
  { key: 'request', name: 'Request for blood', about: 'What is needed and why', doc: () => requestPaper(d) },
  d.matches.length > 0 && { key: 'match', name: hasCells(d.request.component) ? 'Cross-match report' : 'Units for the patient', about: 'Group, antibodies and the units', doc: () => matchPaper(d) },
  givenOf(d).length > 0 && { key: 'record', name: 'Transfusion record', about: 'Every unit with its readings', doc: () => transfusionPaper(d) },
  ...d.matches.filter(m => m.reactionAt).map(m => ({ key: `r${m.id}`, name: `Transfusion reaction, ${m.unit.unitNumber}`, about: REACTION[m.reaction][0], doc: () => reactionPaper(d, m) })),
].filter(Boolean);

// ── Labels ──

/** The licence stands first: a long name of the hospital may be cut at the edge. */
const foot = () => [hospital().bloodLicence && `Licence ${hospital().bloodLicence}`, hospital().name].filter(Boolean).join(', ');
/** For the bags of a patient: who gets it, and that it fits. */
export const bagLabels = d => printLabels(`Units for ${personName(d.request.patient)}`, d.matches.filter(m => ['RESERVED', 'ISSUED'].includes(m.status)).map(m => ({
  head: personName(d.request.patient), side: d.request.bloodGroup, long: `${COMPONENT[m.unit.component]} ${m.unit.bloodGroup}${hasCells(m.unit.component) ? `, cross-match: ${CROSSMATCH[m.crossmatch][0].toLowerCase()}` : ''}`,
  lines: [`MRN ${mrnOf(d.request.patient)}, born ${fmtDate(d.request.patient.dateOfBirth)}`, m.reservedUntil && `Kept until ${fmtShort(m.reservedUntil)}`, `Use before ${fmtDate(m.unit.expiresAt)}`], code: m.unit.unitNumber, foot: foot(),
})), true);
/** For the bag itself, when it is made or comes from another bank. Until the tests are finished it says so. */
export const unitLabels = units => printLabels('Blood units', units.map(u => ({ head: COMPONENT[u.component], side: u.bloodGroup ?? '?', long: `Use before ${fmtDate(u.expiresAt)}`, lines: [[`From ${fmtDate(u.collectedAt)}`, u.volume && `${u.volume} mL`].filter(Boolean).join(', '), KEEP[u.component], u.status === 'QUARANTINE' ? html`<b>Not tested yet. Do not use.</b>` : 'Tests for infections: negative'], code: u.unitNumber, foot: foot() })), true);

// ── Donors and register ──

export const donorCard = d => {
  const x = d.donor, taken = d.visits.filter(v => v.donation.takenAt);
  return {
    title: 'Donor card', number: x.donorNumber, facts: [['Name', donorName(x)], ['Blood group', x.bloodGroup && `${x.bloodGroup}${x.groupTested ? '' : ', as told'}`], ['Date of birth', fmtDate(x.dateOfBirth)], ['Phone', x.phone], ['Donations', plural(taken.length, 'time')], ['May give again from', d.state === 'READY' ? 'today' : d.mayGiveFrom && fmtDate(d.mayGiveFrom)]],
    body: html`${table('Donations', ['Date', 'Number', 'Kind', '#Volume', '#Haemoglobin'], taken.map(v => [fmtDate(v.donation.takenAt), v.donation.donationNumber, KIND[v.donation.kind], `${v.donation.volume} mL`, `${v.donation.haemoglobin} g/dL`]))}${part('Before the next donation', 'Eat and drink well, sleep enough, and bring this card. Men wait at least 3 months between two donations, women 4 months.')}`,
    foot: `Thank you for giving blood. ${licence()}`,
  };
};
const box = html`<span style="display:inline-block;width:12px;height:12px;border:1px solid #1a1a1a;border-radius:2px;vertical-align:-2px"></span>`;
/** The donor fills it in and signs it before the check. */
export const donorForm = d => {
  const x = d.donor;
  return {
    title: 'Questions and consent', number: x.donorNumber, facts: [['Name', donorName(x)], ['Date of birth', fmtDate(x.dateOfBirth)], ['Sex', upper(x.gender.toLowerCase())], ['Phone', x.phone], ['Last donation', d.lastTaken ? fmtDate(d.lastTaken) : 'none here']],
    body: html`<p style="margin-top:10px">Please answer every question. Your answers protect you and the patient. Ask us when something is not clear.</p>
      <div class="tight">${Object.entries(QUESTIONS).map(([part, name]) => table('', [name, '#Yes', '#No'], d.questions.filter(q => q.part === part).map(q => [q.text, box, box])))}<h2>Consent</h2><p>I have understood the questions and answered them truthfully. I give my blood of my own free will and without payment. It may be tested for HIV, hepatitis B and C, syphilis and malaria, and I want to be told the result in private. It may be given to any patient who needs it. I can change my mind until the needle is placed. If I fall ill in the next two weeks, or remember something that speaks against using my blood, I will call the blood bank.</p></div>`,
    signatures: ['Donor, date', 'Asked by'], foot: `Thank you for giving blood. ${licence()}`,
  };
};
export const callList = (rows, group) => ({
  title: 'Donors to call', number: group ? `Group ${group}` : 'All groups', facts: [['Donors', rows.length], ['Can give', 'now']],
  body: table('', ['Name', 'Group', 'Phone', 'Last donation', '#Donations', 'Answer'], rows.map(({ donor: x, lastTaken, donations }) => [html`<b>${donorName(x)}</b>`, x.bloodGroup, x.phone, lastTaken ? fmtDate(lastTaken) : 'never', donations, ''])), foot: licence(),
});
export const registerPaper = (uses, discarded, dates) => ({
  title: 'Register of the blood bank', number: `${fmtDate(dates[0])} to ${fmtDate(dates[1])}`, wide: true, facts: [['Units handed out', uses.length], ['Given', uses.filter(u => u.match.status === 'GIVEN').length], ['Reactions', uses.filter(u => u.match.reactionAt).length], ['Thrown away', discarded.length]],
  body: html`${table('Units handed out', ['Out', 'Unit', 'Group', 'What', 'Patient', 'MRN', 'Group of the patient', 'Started', 'Ended', '#mL', 'Reaction'], uses.map(({ match: m, ...u }) => [fmtShort(m.issuedAt), m.unit.unitNumber, m.unit.bloodGroup, COMPONENT[m.unit.component], u.patient, mrnOf(u.mrn), u.patientGroup, m.startedAt && fmtShort(m.startedAt), m.endedAt && fmtShort(m.endedAt), m.volumeGiven, m.status === 'RETURNED' ? 'came back' : m.reactionAt ? REACTION[m.reaction][0] : m.endedAt && 'none']))}
    ${table('Units thrown away', ['Date', 'Unit', 'Group', 'What', 'Reason', 'By'], discarded.map(u => [fmtDate(u.discardedAt), u.unitNumber, u.bloodGroup, COMPONENT[u.component], u.discardReason, u.discardedBy]))}`,
  signatures: ['Blood bank technician', 'Doctor of the blood bank'], foot: licence(),
});
/** The results of a donation in one line: "Negative" or "Positive: HIV" */
export const testLine = x => { const bad = Object.entries(TESTS).filter(([key]) => x[key] === 'POSITIVE').map(([, name]) => name); return !x.testedAt ? null : bad.length ? `Positive: ${bad.join(', ')}` : 'All negative'; };
