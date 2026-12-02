import DeviceCardBase from './DeviceCard';
import type { DeviceCardProps, DeviceReading } from './DeviceCard';
import markup from './total-card.svg?raw';

/** TOTAL · sin salida — suma de consumos del ciclo. */
export type TotalCardData = Omit<DeviceReading, 'key'>;

export default function TotalCard({ data, ...rest }: DeviceCardProps<TotalCardData>) {
  return <DeviceCardBase deviceKey="TOTAL" markup={markup} data={{ ...data, key: 'TOTAL' }} {...rest} />;
}
