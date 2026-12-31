import {
  Activity, Apple, Baby, Bean, Bone, Brain, BrainCog, Building2, Droplet, Droplets, Dumbbell, Ear, Eye, HandHeart, Heart, Microscope, Ribbon, ScanFace, ScanLine, Scissors, Siren, Smile, Stethoscope, Syringe, Utensils, Wind,
} from 'lucide-react';

// The first word found in the name of the department decides, so neurosurgery stands before surgery.
const ICONS = [
  ['neurosurg', BrainCog], ['neuro', Brain], ['psychiat', Brain], ['cardi', Heart], ['pulmo', Wind], ['chest', Wind], ['respir', Wind], ['critical', Activity], ['intensive', Activity], ['emergency', Siren], ['casualty', Siren],
  ['gastro', Utensils], ['endocr', Droplet], ['diabet', Droplet], ['nephro', Droplets], ['urolog', Bean], ['oncolog', Ribbon], ['cancer', Ribbon], ['ortho', Bone], ['obstet', HandHeart], ['gynae', HandHeart], ['matern', HandHeart],
  ['paediat', Baby], ['pediat', Baby], ['neonat', Baby], ['ent', Ear, true], ['ophthal', Eye], ['eye', Eye], ['derma', ScanFace], ['skin', ScanFace], ['anaesth', Syringe], ['anesth', Syringe], ['radiolog', ScanLine],
  ['pathol', Microscope], ['laborat', Microscope], ['dent', Smile], ['physio', Dumbbell], ['rehab', Dumbbell], ['diet', Apple], ['nutrition', Apple], ['surg', Scissors], ['medicine', Stethoscope],
];

/** A small picture for a department, found by its name. */
export function departmentIcon(name) {
  const text = String(name ?? '').toLowerCase();
  return ICONS.find(([word, , whole]) => (whole ? text === word : text.includes(word)))?.[1] ?? Building2;
}
