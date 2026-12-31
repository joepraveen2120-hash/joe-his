import { useState } from 'react';
import { ModulePage } from '../../components/module/ui';
import { useLoad, usePlace } from '../../components/module/hooks';
import StayList from './StayList';
import StayChart from './StayChart';

export default function IPD() {
  return <ModulePage><Wards /></ModulePage>;
}

function Wards() {
  const [round, setRound] = useState(0);
  const again = () => setRound(n => n + 1);
  const place = usePlace('patients', again), list = useLoad('/admissions/active', null, round);
  if (place.id) return <StayChart key={place.id} id={place.id} list={list} place={place} onChange={again} />;
  return <StayList title="IPD" sub="Everyone who is in the wards" place={place} list={list} round={round} again={again} />;
}
