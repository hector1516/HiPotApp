import DeviceCardBase from './DeviceCard';
import type { DeviceCardProps, DeviceReading } from './DeviceCard';
import markup from './frame-card.svg?raw';

/** FRAME · Q0.7 · K5 — anti-sweat del marco. */
export type FrameCardData = Omit<DeviceReading, 'key'>;

export default function FrameCard({ data, ...rest }: DeviceCardProps<FrameCardData>) {
  return <DeviceCardBase deviceKey="FRAME" markup={markup} data={{ ...data, key: 'FRAME' }} {...rest} />;
}
