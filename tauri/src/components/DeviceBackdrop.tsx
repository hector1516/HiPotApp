import React, { useEffect, useState } from 'react';
import '../device-backdrop.css';

/* Un solo <img> con un solo src: solo se descarga el asset activo. */
const DEVICE_BACKDROPS: Record<string, string> = {
  FAN: '/backdrops/IMG_1601.gif',
  DOOR: '/backdrops/IMG_1602.gif',
  FRAME: '/backdrops/IMG_1603.gif',
  DRAIN: '/backdrops/IMG_1604.gif',
  DEFROST: '/backdrops/IMG_1605.gif',
  LIGHT: '/backdrops/IMG_1606.gif',
  Hipot: '/backdrops/IMG_1607.gif',
};

const STATE_BACKDROPS: Record<string, string> = {
  pass: '/backdrops/IMG_1609.gif',
  fail: '/backdrops/IMG_1608.gif',
  estop: '/backdrops/IMG_1610.gif',
  idle: '/backdrops/IMG_1590.png',
};

const IDLE_PNG = '/backdrops/IMG_1590.png';
const ESTOP_PNG = '/backdrops/IMG_1610.png';

export function DeviceBackdrop({
  device,
  result = null,
  estop = false,
}: {
  device?: string | null;
  result?: 'pass' | 'fail' | null;
  estop?: boolean;
}) {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  let src: string;
  let opacity: number;

  if (estop) {
    src = STATE_BACKDROPS.estop;
    opacity = 0.75;
  } else if (result === 'pass') {
    src = STATE_BACKDROPS.pass;
    opacity = 0.16;
  } else if (result === 'fail') {
    src = STATE_BACKDROPS.fail;
    opacity = 0.16;
  } else if (device && device !== 'idle') {
    src = DEVICE_BACKDROPS[device] ?? STATE_BACKDROPS.idle;
    opacity = 0.16;
  } else {
    src = STATE_BACKDROPS.idle;
    opacity = 0.12;
  }

  if (reduced && src.endsWith('.gif')) {
    src = estop ? ESTOP_PNG : IDLE_PNG;
    if (!estop) opacity = 0.12;
  }

  return (
    <img
      className={`device-backdrop${estop ? ' is-estop' : ''}`}
      src={src}
      alt=""
      aria-hidden="true"
      style={{ opacity }}
    />
  );
}
