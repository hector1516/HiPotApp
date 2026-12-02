import DeviceCardBase from './DeviceCard';
import type { DeviceCardProps, DeviceReading } from './DeviceCard';
import markup from './fan-card.svg?raw';

/** FAN · Q0.5 · K3 — ventilador del evaporador. */
export type FanCardData = Omit<DeviceReading, 'key'>;

export default function FanCard({ data, ...rest }: DeviceCardProps<FanCardData>) {
  return <DeviceCardBase deviceKey="FAN" markup={markup} data={{ ...data, key: 'FAN' }} {...rest} />;
}
