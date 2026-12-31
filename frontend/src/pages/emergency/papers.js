// Papers of the emergency department: the record, advice for home, the letter for another hospital, the medico-legal report and its register.
import { html, table } from '../../components/module/print';
import { resultTables } from '../../components/module/resultPaper';
import { asResult } from '../../components/module/results';
import { directionText } from '../../components/module/rx';
import { hospital } from '../../components/module/hospital';
import { age, ageSex, degrees, doctorName, fmtDate, fmtDateTime, fmtShort, fmtTime, mrnOf, personName, plural, span } from '../../components/module/format';
import { CONDITION, MODES, NOTES, OUTCOME, fromEr, isHere, legalWord, placeOf, sinceText, trackOf, warning } from './erData';
import { LEVELS } from './levels';
import { ABCDE } from './Assess';

const known = v => v !== null && v !== undefined && v !== '';
const part = (title, text) => known(text) && text !== false && html`<h2>${title}</h2><p>${text}</p>`;
const lines = list => list.filter(Boolean).join('\n');
const address = p => [p.addressLine1, p.addressLine2, p.city, p.state, p.zipCode].filter(Boolean).join(', ');
const allergyWords = allergies => (!allergies ? 'Could not be loaded, ask the patient' : allergies.join(', ') || 'None on record');
const diagnosis = v => [v.diagnosis, v.icd10Code && `(ICD-10 ${v.icd10Code})`].filter(Boolean).join(' ');

const facts = (v, allergies) => [
  ['Patient', personName(v.patient)], ['MRN', v.patient.mrn], ['Age and sex', ageSex(v.patient)], ['Arrived', fmtDateTime(v.arrivedAt)], ['Came by', MODES[v.arrivalMode]], ['Urgency', v.level && `Level ${v.level}, ${LEVELS[v.level].label.toLowerCase()}`],
  ['Doctor', v.doctor && doctorName(v.doctor)], isHere(v) ? ['Place', placeOf(v)] : ['Left', fmtDateTime(v.closedAt)], ['Allergies', allergyWords(allergies)],
];
const signTable = (list, p, title = 'Vital signs') => {
  const rows = [...list].reverse().map(fromEr), has = key => rows.some(r => known(r[key])), score = rows.some(r => warning(r, p));
  const cols = [['#Pulse', 'pulse'], ['#Pressure', 'bloodPressure'], ['#Oxygen %', 'spo2'], ['#Breaths', 'respiratoryRate'], ['#Temp. °C', 'temperature'], ['#Coma score', 'gcs'], ['#Pain', 'painScore'], ['#Sugar', 'bloodSugar'], ['Oxygen given', 'oxygen']].filter(([, key]) => has(key));
  return table(title, ['Time', ...cols.map(([name]) => name), ...(score ? ['#NEWS2'] : []), 'By'], rows.map(r => [fmtShort(r.recordedAt), ...cols.map(([, key]) => (key === 'temperature' ? degrees(r[key]) : r[key])), ...(score ? [warning(r, p)?.total] : []), r.recordedBy]));
};
const doneTable = (treatments, title = 'Medicines and procedures') => table(title, ['Time', 'What', 'Way', 'By', 'Effect'], treatments.filter(t => t.status === 'DONE').sort((a, b) => a.doneAt.localeCompare(b.doneAt)).map(t => [fmtTime(t.doneAt), html`<b>${t.name}</b>${t.dose && `, ${t.dose}`}`, t.route, t.doneBy, t.result]));
const scanTable = scans => table('Examinations', ['Date', 'Examination', 'Impression'], scans.filter(s => ['APPROVED', 'DELIVERED'].includes(s.status)).map(s => [fmtDate(s.approvedAt ?? s.createdDate), s.procedure, s.impression]));
const medicineTable = rx => rx && table('Medicines for home', ['Medicine', 'How to take it', '#Amount', 'For'], rx.items.map(i => [html`<b>${i.name}</b>`, directionText({ dose: i.dose, often: i.often, long: i.long }), i.quantity, i.about]));
const review = v => v.reviewOn && lines([fmtDate(v.reviewOn), v.reviewWith]);

/** Everything about the visit. */
export function recordPaper({ er, allergies, labs, scans }) {
  const v = er.visit, track = trackOf(er, Date.now()), o = OUTCOME[v.outcome];
  return {
    title: 'Emergency record', number: v.visitNumber, facts: [...facts(v, allergies), o && ['Outcome', o.label], ['Came along', [v.broughtBy, v.broughtByPhone].filter(Boolean).join(', ')]],
    body: html`${part('Complaint', [v.complaint, sinceText(v.since)].filter(Boolean).join(', '))}${part('Triage', lines([v.triagedAt && `${fmtTime(v.triagedAt)}, ${v.triagedBy}`, v.triageNote]))}
      ${table('First look', ['', 'Finding'], ABCDE.filter(([key]) => v[key]).map(([key, label]) => [label, v[key]]))}
      ${part('What happened', v.history)}${part('Illnesses, medicines and allergies', v.background)}${part('Examination', v.examination)}${part('Diagnosis', diagnosis(v))}${part('Plan', v.plan)}
      ${signTable(er.observations, v.patient)}${doneTable(er.treatments)}
      ${track && table(`Fast track: ${track.name.toLowerCase()}`, ['Step', 'Goal', 'Done', 'After'], track.steps.map(s => [s.name, `${s.minutes} min`, s.at ? fmtShort(s.at) : 'not done', s.at && `${s.took} min`]))}
      ${resultTables(labs.map(asResult), v.patient)}${scanTable(scans)}
      ${table('Notes', ['Time', 'Kind', 'Note', 'By'], [...er.notes].reverse().map(n => [fmtShort(n.recordedAt), NOTES[n.kind], n.text, n.recordedBy]))}
      ${o && part('How the visit ended', lines([`${o.label}, ${fmtDateTime(v.decidedAt)}, ${v.decidedBy}`, v.sentTo && `Hospital: ${v.sentTo}`, v.diedAt && `Time of death: ${fmtDateTime(v.diedAt)}`, v.causeOfDeath && `Cause: ${v.causeOfDeath}`, v.conditionAtEnd && `Condition: ${CONDITION[v.conditionAtEnd].toLowerCase()}`, v.summary]))}
      ${medicineTable(er.prescription)}${part('Advice', v.advice)}${part('Come back at once when', v.warningSigns)}${part('Next visit', review(v))}`,
    signatures: ['Doctor', 'Nurse in charge'],
  };
}

/** What the patient takes home. */
export function advicePaper({ er, allergies }) {
  const v = er.visit, phone = hospital().emergencyPhone || hospital().phone;
  return {
    title: 'Advice for home', number: v.visitNumber, facts: facts(v, allergies),
    body: html`${part('Diagnosis', diagnosis(v))}${v.outcome === 'HOME' && part('What was done', v.summary)}${doneTable(er.treatments, 'What you were given here')}${medicineTable(er.prescription)}${part('Advice', v.advice)}
      ${part('Come back at once when', v.warningSigns)}${part('Next visit', review(v))}${phone && html`<p style="margin-top:16px"><b>Emergency, day and night: ${phone}</b></p>`}`,
    signatures: ['Patient or relative', 'Doctor'],
  };
}

/** For the hospital that goes on with the treatment. */
export function letterPaper({ er, allergies, labs, scans }) {
  const v = er.visit;
  return {
    title: 'Transfer letter', number: v.visitNumber, facts: [...facts(v, allergies), ['Sent to', v.sentTo], ['Transport', v.transport], ['Condition', CONDITION[v.conditionAtEnd]]],
    body: html`${part('Diagnosis', diagnosis(v))}${part('Why the patient came', [v.complaint, sinceText(v.since)].filter(Boolean).join(', '))}${part('Summary', v.summary)}${part('Illnesses, medicines and allergies', v.background)}${part('Examination', v.examination)}
      ${doneTable(er.treatments, 'Treatment until now')}${signTable(er.observations.slice(0, 4), v.patient, 'Last vital signs')}${resultTables(labs.map(asResult), v.patient)}${scanTable(scans)}${part('To watch on the way', v.advice)}`,
    signatures: ['Doctor', 'Goes with the patient', 'Received by'],
  };
}

export function againstPaper({ er, allergies }) {
  const v = er.visit;
  return {
    title: 'Leaving against medical advice', number: v.visitNumber, facts: facts(v, allergies),
    body: html`${part('Diagnosis', diagnosis(v))}${part('What was explained', v.summary)}${part('Advice', v.advice)}${part('Come back at once when', v.warningSigns)}
      <h2>Statement</h2><p>I was told about the illness, the treatment that is needed, and what can happen without it, in a language that I understand. I could ask questions. I leave the hospital against the advice of the doctors and take the responsibility for this decision. I know that I can come back at any time.</p>`,
    signatures: ['Patient or relative', 'Witness', 'Doctor'],
  };
}

export function deathPaper({ er, allergies }) {
  const v = er.visit;
  return {
    title: v.outcome === 'BROUGHT_DEAD' ? 'Brought dead' : 'Death summary', number: v.visitNumber, facts: [...facts(v, allergies), [v.outcome === 'BROUGHT_DEAD' ? 'No sign of life at' : 'Time of death', fmtDateTime(v.diedAt)], ['Came along', [v.broughtBy, v.broughtByPhone].filter(Boolean).join(', ')]],
    body: html`${part('Cause of death', v.causeOfDeath || 'Not known')}${part('Diagnosis', diagnosis(v))}${part('Course', v.summary)}${doneTable(er.treatments, 'Treatment')}${signTable(er.observations, v.patient)}
      ${v.medicoLegal && part('Police case', lines([legalWord(v.legalKind), v.policeStation && `Police station: ${v.policeStation}`, v.policeToldAt && `Told on ${fmtDateTime(v.policeToldAt)}`]))}`,
    signatures: ['Doctor', 'Received by'],
  };
}

/** For the police and the court. */
export function legalPaper({ er }) {
  const v = er.visit, p = v.patient, first = er.observations.at(-1);
  return {
    title: 'Medico-legal report', number: v.visitNumber,
    facts: [['Patient', personName(p)], ['MRN', p.mrn], ['Age and sex', ageSex(p)], ['Address', address(p) || 'Not known'], ['Phone', p.phone], ['Arrived', fmtDateTime(v.arrivedAt)], ['Came by', MODES[v.arrivalMode]], ['Brought by', [v.broughtBy, v.broughtByPhone].filter(Boolean).join(', ')], ['Examined by', v.doctor && doctorName(v.doctor)],
      ['What happened', legalWord(v.legalKind)], ['Police station', v.policeStation], ['Number or officer', v.policeReference], ['Police told', v.policeToldAt ? `${fmtDateTime(v.policeToldAt)}, ${v.policeToldBy}` : 'Not yet']],
    body: html`${part('As it was told', v.legalStory)}${part('Complaint', [v.complaint, sinceText(v.since)].filter(Boolean).join(', '))}${part('Injuries', v.legalInjuries || 'None written down')}${part('Examination', v.examination)}
      ${first && signTable([first], p, 'Vital signs on arrival')}${part('Diagnosis', diagnosis(v))}${part('Kept as evidence', v.legalEvidence)}${v.outcome && part('What happened next', lines([`${OUTCOME[v.outcome].label}, ${fmtDateTime(v.decidedAt)}`, v.sentTo]))}`,
    signatures: ['Doctor', 'Received by the police'], foot: 'Confidential. For the patient, the police and the court only.',
  };
}

/** Which of them there are for this visit, as the list of documents wants them. */
export function papersOf(d) {
  const v = d.er.visit, made = (key, name, about, doc) => ({ key, name, about, doc: () => doc(d) }), here = o => String(o.createdDate) >= String(v.arrivedAt).slice(0, 10);
  const own = { ...d, labs: d.labs.filter(here), scans: d.scans.filter(here) };
  return [
    { ...made('record', 'Emergency record', 'Triage, assessment, treatment and results', recordPaper), doc: () => recordPaper(own) },
    ['HOME', 'AGAINST_ADVICE'].includes(v.outcome) && v.advice && made('advice', 'Advice for home', 'For the patient: medicines, advice, when to come back', advicePaper),
    v.outcome === 'AGAINST_ADVICE' && made('against', 'Leaving against medical advice', 'To be signed by the patient', againstPaper),
    v.outcome === 'TRANSFERRED' && { ...made('letter', 'Transfer letter', `For ${v.sentTo}`, letterPaper), doc: () => letterPaper(own) },
    ['DIED', 'BROUGHT_DEAD'].includes(v.outcome) && made('death', v.outcome === 'DIED' ? 'Death summary' : 'Brought dead', 'Time, cause and course', deathPaper),
    v.medicoLegal && made('legal', 'Medico-legal report', legalWord(v.legalKind), legalPaper),
  ].filter(Boolean);
}

/** The medico-legal register of a period. */
export const registerPaper = (visits, [from, to]) => ({
  title: 'Medico-legal register', number: `${fmtDate(from)} to ${fmtDate(to)}`, wide: true,
  facts: [['Cases', visits.length], ['Police told', visits.filter(v => v.policeToldAt).length], ['Not told yet', visits.filter(v => !v.policeToldAt).length]],
  body: html`${table(null, ['Visit', 'Arrived', 'Patient', 'What happened', 'Injuries', 'Brought by', 'Police', 'Told', 'Outcome'], [...visits].sort((a, b) => a.arrivedAt.localeCompare(b.arrivedAt)).map(v => [
    v.visitNumber, fmtShort(v.arrivedAt), html`<b>${personName(v.patient)}</b><br>${[age(v.patient.dateOfBirth), v.patient.gender?.toLowerCase(), mrnOf(v.patient)].filter(Boolean).join(', ')}`, html`<b>${legalWord(v.legalKind)}</b><br>${v.legalStory || v.complaint}`, v.legalInjuries, html`${MODES[v.arrivalMode]}<br>${v.broughtBy}`,
    html`${v.policeStation}<br>${v.policeReference}`, v.policeToldAt ? html`${fmtShort(v.policeToldAt)}<br>${v.policeToldBy}` : 'Not yet', isHere(v) ? 'Still here' : `${OUTCOME[v.outcome]?.label ?? ''}, ${span(v.arrivedAt, v.closedAt)}`,
  ]))}`,
  signatures: ['Medical officer'], foot: `${plural(visits.length, 'case')}. Confidential.`,
});
