import { useState } from 'react';
import { ModulePage } from '../../components/module/ui';
import { useLoad, usePlace } from '../../components/module/hooks';
import StayList from '../ipd/StayList';
import NursingChart from './NursingChart';

export default function Nursing() {
  return <ModulePage><NursingHome /></ModulePage>;
}

function NursingHome() {
  const [round, setRound] = useState(0);
  const again = () => setRound(n => n + 1);
  const place = usePlace('patients', again), list = useLoad('/admissions/active', null, round);
  if (place.id) return <NursingChart key={place.id} id={place.id} list={list} place={place} />;
  return <StayList title="Nursing" sub="Care of the patients in the wards" place={place} list={list} round={round} again={again} />;
}
