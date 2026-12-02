import DeviceCardBase from './DeviceCard';
import type { DeviceCardProps, DeviceReading } from './DeviceCard';
import markup from './door-card.svg?raw';

/** DOOR · Q1.0 · K6 — anti-sweat de la puerta. */
export type DoorCardData = Omit<DeviceReading, 'key'>;

export default function DoorCard({ data, ...rest }: DeviceCardProps<DoorCardData>) {
  return <DeviceCardBase deviceKey="DOOR" markup={markup} data={{ ...data, key: 'DOOR' }} {...rest} />;
}
