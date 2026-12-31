import { useState } from 'react';
import { ModulePage } from '../../components/module/ui';
import { useLoad, usePlace } from '../../components/module/hooks';
import ScanList from './ScanList';
import ScanRecord from './ScanRecord';

export default function Radiology() {
  return <ModulePage><RadiologyHome /></ModulePage>;
}

function RadiologyHome() {
  const [round, setRound] = useState(0);
  const again = () => setRound(n => n + 1), place = usePlace('orders', again);
  const orders = useLoad('/radiology/orders', null, round);
  return place.id ? <ScanRecord key={place.id} id={place.id} place={place} all={orders.data} /> : <ScanList {...{ place, orders, round, again }} />;
}
