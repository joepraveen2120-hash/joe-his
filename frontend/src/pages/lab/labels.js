// The labels for sample tubes
import { ageSex, fmtDay, personName } from '../../components/module/format';
import * as sheet from '../../components/module/labels';
import { labelNumber } from './labData';
import { sampleName, testOf } from '../../components/module/labtests';

/** orders with the bed of each patient, when there is one: bedOf(order) */
export const sampleLabels = (orders, bedOf) => orders.map(o => {
  const type = o.sampleType || testOf(o.testName)?.sample, number = labelNumber(o);
  return { head: personName(o.patient), side: bedOf(o), lines: [[o.patient?.mrn, ageSex(o.patient)].filter(Boolean).join(' · '), [o.testName, type && sampleName(type)].filter(Boolean).join(', ')], code: number, foot: [number, o.priority === 'STAT' && 'STAT', fmtDay(o.createdDate)].filter(Boolean).join(' · ') };
});
export const printLabels = (orders, bedOf) => sheet.printLabels('Sample labels', sampleLabels(orders, bedOf));
