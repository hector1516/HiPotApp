import DeviceCardBase from './DeviceCard';
import type { DeviceCardProps, DeviceReading } from './DeviceCard';
import markup from './light-card.svg?raw';

/** LIGHT · Q0.6 · K4 — iluminación del evaporador. */
export type LightCardData = Omit<DeviceReading, 'key'>;

export default function LightCard({ data, ...rest }: DeviceCardProps<LightCardData>) {
  return <DeviceCardBase deviceKey="LIGHT" markup={markup} data={{ ...data, key: 'LIGHT' }} {...rest} />;
}
