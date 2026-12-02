import DeviceCardBase from './DeviceCard';
import type { DeviceCardProps, DeviceReading } from './DeviceCard';
import markup from './defrost-card.svg?raw';

/** DEFROST · Q2.0 · K1 — resistencias de deshielo. */
export type DefrostCardData = Omit<DeviceReading, 'key'>;

export default function DefrostCard({ data, ...rest }: DeviceCardProps<DefrostCardData>) {
  return <DeviceCardBase deviceKey="DEFROST" markup={markup} data={{ ...data, key: 'DEFROST' }} {...rest} />;
}
