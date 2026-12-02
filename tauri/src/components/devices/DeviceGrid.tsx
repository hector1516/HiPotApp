/**
 * DeviceGrid — una instancia por dispositivo.
 *
 * Orden fijo FAN, LIGHT, FRAME, DOOR, DRAIN, DEFROST, TOTAL. Si llegan datos
 * duplicados, gana el primero: nunca se pintan dos tarjetas del mismo equipo
 * (los IDs del SVG deben ser únicos en el documento).
 */
import type { ComponentType } from 'react';
import type { DeviceKey, DeviceReading } from './DeviceCard';
import FanCard from './FanCard';
import LightCard from './LightCard';
import FrameCard from './FrameCard';
import DoorCard from './DoorCard';
import DrainCard from './DrainCard';
import DefrostCard from './DefrostCard';
import TotalCard from './TotalCard';

const ORDER: DeviceKey[] = ['FAN', 'LIGHT', 'FRAME', 'DOOR', 'DRAIN', 'DEFROST', 'TOTAL'];

type GridCard = ComponentType<{
  data: Omit<DeviceReading, 'key'>;
  onOpenDetail?: () => void;
}>;

const CARD: Record<DeviceKey, GridCard> = {
  FAN: FanCard,
  LIGHT: LightCard,
  FRAME: FrameCard,
  DOOR: DoorCard,
  DRAIN: DrainCard,
  DEFROST: DefrostCard,
  TOTAL: TotalCard,
};

export interface DeviceGridProps {
  devices: DeviceReading[];
  onOpenDetail?: (key: DeviceKey) => void;
  className?: string;
}

export function DeviceGrid({ devices, onOpenDetail, className }: DeviceGridProps) {
  const first = new Map<DeviceKey, DeviceReading>();
  for (const d of devices) if (!first.has(d.key)) first.set(d.key, d);

  return (
    <div
      className={className}
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
        gap: 16,
        alignItems: 'start',
      }}
    >
      {ORDER.filter((k) => first.has(k)).map((k) => {
        const Card = CARD[k];
        const { key, ...data } = first.get(k)!;
        return (
          <Card
            key={key}
            data={data}
            onOpenDetail={onOpenDetail ? () => onOpenDetail(key) : undefined}
          />
        );
      })}
    </div>
  );
}

export default DeviceGrid;
