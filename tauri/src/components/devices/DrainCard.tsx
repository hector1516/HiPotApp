import DeviceCardBase from './DeviceCard';
import type { DeviceCardProps, DeviceReading } from './DeviceCard';
import markup from './drain-card.svg?raw';

/** DRAIN · Q1.1 · K7 — calentador de drenaje. */
export type DrainCardData = Omit<DeviceReading, 'key'>;

export default function DrainCard({ data, ...rest }: DeviceCardProps<DrainCardData>) {
  return <DeviceCardBase deviceKey="DRAIN" markup={markup} data={{ ...data, key: 'DRAIN' }} {...rest} />;
}
