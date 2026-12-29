// Codes that come up often in a multi-specialty hospital, offered while typing. Any other code can be typed as well.
// Diagnoses: ICD-10 of the WHO, as used in India. Procedures: ICD-9-CM volume 3.

const list = text => text.trim().split('\n').map(line => { const cut = line.trim().indexOf(' '); return { value: line.trim().slice(0, cut), label: line.trim().slice(cut + 1) }; });

export const DIAGNOSES = list(`
  A01.0 Typhoid fever
  A09.9 Gastroenteritis and colitis, unspecified
  A15.0 Tuberculosis of lung, confirmed by sputum microscopy
  A41.9 Sepsis, unspecified organism
  A97.0 Dengue without warning signs
  A97.1 Dengue with warning signs
  A97.2 Severe dengue
  B18.1 Chronic viral hepatitis B
  B34.9 Viral infection, unspecified
  B50.9 Plasmodium falciparum malaria
  B51.9 Plasmodium vivax malaria
  C16.9 Carcinoma of stomach
  C18.9 Carcinoma of colon
  C34.9 Carcinoma of bronchus or lung
  C50.9 Carcinoma of breast
  C53.9 Carcinoma of cervix uteri
  C61 Carcinoma of prostate
  D25.9 Fibroid of uterus
  D50.9 Iron deficiency anaemia
  D64.9 Anaemia, unspecified
  D69.6 Thrombocytopenia, unspecified
  D70 Agranulocytosis (neutropenia)
  E03.9 Hypothyroidism, unspecified
  E04.2 Nontoxic multinodular goitre
  E05.9 Thyrotoxicosis, unspecified
  E10.1 Type 1 diabetes mellitus with ketoacidosis
  E10.9 Type 1 diabetes mellitus without complications
  E11.1 Type 2 diabetes mellitus with ketoacidosis
  E11.2 Type 2 diabetes mellitus with renal complications
  E11.5 Type 2 diabetes mellitus with peripheral circulatory complications
  E11.6 Type 2 diabetes mellitus with other specified complications
  E11.9 Type 2 diabetes mellitus without complications
  E28.2 Polycystic ovarian syndrome
  E66.9 Obesity, unspecified
  E78.5 Hyperlipidaemia, unspecified
  E87.1 Hyponatraemia
  E87.6 Hypokalaemia
  F03 Dementia, unspecified
  F10.2 Alcohol dependence syndrome
  F17.2 Tobacco dependence syndrome
  F32.9 Depressive episode, unspecified
  F41.1 Generalized anxiety disorder
  G00.9 Bacterial meningitis, unspecified
  G20 Parkinson disease
  G40.9 Epilepsy, unspecified
  G41.9 Status epilepticus, unspecified
  G43.9 Migraine, unspecified
  G45.9 Transient cerebral ischaemic attack
  H25.9 Senile cataract, unspecified
  H40.1 Primary open-angle glaucoma
  H66.9 Otitis media, unspecified
  H81.1 Benign paroxysmal vertigo
  I10 Essential (primary) hypertension
  I20.0 Unstable angina
  I20.9 Angina pectoris, unspecified
  I21.0 Acute transmural myocardial infarction of anterior wall
  I21.1 Acute transmural myocardial infarction of inferior wall
  I21.4 Acute subendocardial myocardial infarction (NSTEMI)
  I25.1 Atherosclerotic heart disease
  I25.5 Ischaemic cardiomyopathy
  I26.9 Pulmonary embolism
  I46.9 Cardiac arrest, unspecified
  I48.9 Atrial fibrillation and atrial flutter, unspecified
  I50.0 Congestive heart failure
  I50.1 Left ventricular failure
  I50.9 Heart failure, unspecified
  I61.9 Intracerebral haemorrhage, unspecified
  I63.9 Cerebral infarction, unspecified
  I80.2 Deep vein thrombosis of lower extremities
  I83.9 Varicose veins of lower extremities
  J06.9 Acute upper respiratory infection, unspecified
  J18.0 Bronchopneumonia, unspecified
  J18.1 Lobar pneumonia, unspecified
  J18.9 Pneumonia, unspecified
  J21.9 Acute bronchiolitis, unspecified
  J35.0 Chronic tonsillitis
  J44.0 COPD with acute lower respiratory infection
  J44.1 COPD with acute exacerbation
  J44.9 COPD, unspecified
  J45.9 Asthma, unspecified
  J46 Status asthmaticus
  J80 Adult respiratory distress syndrome
  J90 Pleural effusion
  J93.9 Pneumothorax, unspecified
  J96.0 Acute respiratory failure
  K21.9 Gastro-oesophageal reflux disease without oesophagitis
  K29.7 Gastritis, unspecified
  K35.8 Acute appendicitis
  K40.9 Inguinal hernia without obstruction or gangrene
  K42.9 Umbilical hernia without obstruction or gangrene
  K56.6 Intestinal obstruction
  K64.9 Haemorrhoids, unspecified
  K70.3 Alcoholic cirrhosis of liver
  K74.6 Cirrhosis of liver
  K76.0 Fatty liver
  K80.0 Calculus of gallbladder with acute cholecystitis
  K80.2 Calculus of gallbladder without cholecystitis
  K85.9 Acute pancreatitis, unspecified
  K92.2 Gastrointestinal haemorrhage, unspecified
  L03.1 Cellulitis of limb
  L89.9 Pressure ulcer
  M06.9 Rheumatoid arthritis, unspecified
  M17.0 Primary osteoarthritis of both knees
  M17.1 Primary osteoarthritis of one knee
  M51.2 Intervertebral disc displacement
  M54.5 Low back pain
  M81.0 Postmenopausal osteoporosis
  N04.9 Nephrotic syndrome, unspecified
  N10 Acute pyelonephritis
  N13.2 Hydronephrosis with renal and ureteral calculous obstruction
  N17.9 Acute renal failure, unspecified
  N18.3 Chronic kidney disease, stage 3
  N18.4 Chronic kidney disease, stage 4
  N18.5 Chronic kidney disease, stage 5
  N20.0 Calculus of kidney
  N20.1 Calculus of ureter
  N39.0 Urinary tract infection, site not specified
  N40 Hyperplasia of prostate
  N92.0 Excessive menstruation with regular cycle
  O14.1 Severe pre-eclampsia
  O21.1 Hyperemesis gravidarum with metabolic disturbance
  O24.4 Diabetes mellitus arising in pregnancy
  O72.1 Postpartum haemorrhage
  O80.9 Single spontaneous delivery
  O82.0 Delivery by elective caesarean section
  O82.1 Delivery by emergency caesarean section
  P07.3 Preterm newborn
  P22.0 Respiratory distress syndrome of newborn
  P36.9 Bacterial sepsis of newborn
  P59.9 Neonatal jaundice, unspecified
  R07.4 Chest pain, unspecified
  R10.4 Abdominal pain, unspecified
  R50.9 Fever, unspecified
  R55 Syncope and collapse
  R56.0 Febrile convulsions
  R57.0 Cardiogenic shock
  R57.2 Septic shock
  S06.0 Concussion
  S06.5 Traumatic subdural haemorrhage
  S42.2 Fracture of upper end of humerus
  S52.5 Fracture of lower end of radius
  S72.0 Fracture of neck of femur
  S72.1 Pertrochanteric fracture of femur
  S72.3 Fracture of shaft of femur
  S82.2 Fracture of shaft of tibia
  S83.5 Cruciate ligament injury of knee
  T07 Multiple injuries, unspecified
  T60.0 Organophosphate or carbamate poisoning
  T63.0 Snake bite, toxic effect of venom
  T78.2 Anaphylactic shock, unspecified
  T81.4 Infection following a procedure
  V89.2 Motor-vehicle traffic accident, unspecified
  W19 Fall, unspecified
  Z34.9 Supervision of normal pregnancy
  Z49.1 Haemodialysis session
  Z51.1 Chemotherapy session
  Z95.1 Coronary bypass graft in place
  Z95.5 Coronary stent in place
  Z96.6 Joint implant in place
`);

export const PROCEDURES = list(`
  00.66 Coronary angioplasty (PTCA)
  01.24 Craniotomy
  06.4 Complete thyroidectomy
  13.41 Phacoemulsification of cataract
  13.71 Lens implant during cataract surgery
  28.2 Tonsillectomy
  28.3 Tonsillectomy with adenoidectomy
  34.04 Chest drain insertion
  36.07 Drug-eluting coronary stent
  37.22 Left heart catheterization
  38.93 Central venous line
  39.95 Haemodialysis
  45.13 Upper GI endoscopy
  45.23 Colonoscopy
  47.01 Laparoscopic appendicectomy
  47.09 Open appendicectomy
  51.22 Open cholecystectomy
  51.23 Laparoscopic cholecystectomy
  53.00 Inguinal hernia repair
  54.91 Abdominal paracentesis
  56.31 Ureteroscopy
  60.29 Transurethral resection of prostate
  68.49 Total abdominal hysterectomy
  74.1 Lower segment caesarean section
  79.35 Open reduction and internal fixation, femur
  79.36 Open reduction and internal fixation, tibia and fibula
  81.51 Total hip replacement
  81.52 Partial hip replacement
  81.54 Total knee replacement
  86.22 Surgical debridement of wound
  96.04 Endotracheal intubation
  96.71 Mechanical ventilation, less than 96 hours
  96.72 Mechanical ventilation, 96 hours or more
  99.04 Transfusion of packed cells
`);

const TEXT = new Map([...PROCEDURES, ...DIAGNOSES].map(c => [c.value, c.label]));
/** What a code stands for, when it is in the list. */
export const codeText = code => TEXT.get(String(code || '').trim().toUpperCase());

/** For a form with a code field and a text field: choosing a code fills the text while that is empty or still from another code. */
export const fillFromCode = (codeField, textField) => (values, name) => {
  const text = name === codeField && codeText(values[codeField]);
  return text && (!values[textField]?.trim() || [...TEXT.values()].includes(values[textField].trim())) ? { [textField]: text } : null;
};
