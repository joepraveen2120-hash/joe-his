// How urgent it is: five levels, as most hospitals use them (Emergency Severity Index)
export const LEVELS = {
  1: { label: 'At once', about: 'Life is in danger. Treatment starts at the door.' },
  2: { label: 'Very urgent', about: 'It can get dangerous soon, or the pain is very strong.' },
  3: { label: 'Urgent', about: 'Stable, but needs several tests or treatments.' },
  4: { label: 'Less urgent', about: 'Needs one test or one treatment.' },
  5: { label: 'Not urgent', about: 'Needs advice or a prescription only.' },
};

/** The number of the level on its colour. Without a level: nobody has seen the patient yet. */
export const Level = ({ level, words }) => (
  <span className="level-box">
    <span className={`urgency l${level ?? 0}`} role="img" aria-label={level ? `Level ${level}, ${LEVELS[level].label.toLowerCase()}` : 'No triage yet'} title={level ? `Level ${level}: ${LEVELS[level].label.toLowerCase()}` : 'No triage yet'}>{level ?? '?'}</span>
    {words && <span aria-hidden="true">{level ? LEVELS[level].label : 'No triage yet'}</span>}
  </span>
);
