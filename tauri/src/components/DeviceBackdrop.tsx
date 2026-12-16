import React, { useEffect, useState } from 'react';
import '../device-backdrop.css';

const IMAGES: Record<string, string> = {
  idle: '/backdrops/IMG_1590.png',
  FAN: '/backdrops/IMG_1601.gif',
  DOOR: '/backdrops/IMG_1602.gif',
  FRAME: '/backdrops/IMG_1603.gif',
  DRAIN: '/backdrops/IMG_1604.gif',
  DEFROST: '/backdrops/IMG_1605.gif',
  LIGHT: '/backdrops/IMG_1606.gif',
  Hipot: '/backdrops/IMG_1607.gif',
  pass: '/backdrops/IMG_1609.gif',
  fail: '/backdrops/IMG_1608.gif',
  estop: '/backdrops/IMG_1610.png',
};

export function DeviceBackdrop({
  device,
  result = null,
  estop = false,
}: {
  device?: string | null;
  result?: 'pass' | 'fail' | null;
  estop?: boolean;
}) {
  const [shown, setShown] = useState<string>(estop ? 'estop' : device || 'idle');

  useEffect(() => {
    if (estop) {
      setShown('estop');
      return;
    }
    if (result === 'pass') {
      setShown('pass');
      const id = window.setTimeout(() => setShown(device || 'idle'), 4500);
      return () => window.clearTimeout(id);
    }
    if (result === 'fail') {
      setShown('fail');
      const id = window.setTimeout(() => setShown(device || 'idle'), 4500);
      return () => window.clearTimeout(id);
    }
    setShown(device || 'idle');
  }, [device, result, estop]);

  const src = IMAGES[shown] ?? IMAGES.idle;
  return <img className="device-backdrop" src={src} alt="" aria-hidden="true" />;
}
