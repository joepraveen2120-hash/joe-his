import { useState } from 'react';
import { ModulePage } from '../../components/module/ui';
import { useLoad, usePlace } from '../../components/module/hooks';
import TheatreList from './TheatreList';
import TheatreChart from './TheatreChart';

export default function OT() {
  return <ModulePage><Theatre /></ModulePage>;
}

function Theatre() {
  const [round, setRound] = useState(0);
  const again = () => setRound(n => n + 1);
  const place = usePlace('operations', again), requests = useLoad('/ot/requests', null, round);
  if (place.id) return <TheatreChart key={place.id} id={place.id} requests={requests} place={place} />;
  return <TheatreList place={place} requests={requests} round={round} again={again} />;
}
