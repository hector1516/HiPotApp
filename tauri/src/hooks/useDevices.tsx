import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';

export type DeviceSnapshot = {
  plc: any;
  raw: any;
  hipot: any;
  hipot_live?: any;
  estop: {
    active: boolean;
    connected: boolean;
    enabled: boolean;
    raw: boolean | null;
    inverted: boolean;
    address: string;
  };
  test_running: boolean;
  timestamp: string;
};

const EMPTY: DeviceSnapshot = {
  plc: null,
  raw: null,
  hipot: null,
  estop: { active: false, connected: false, enabled: false, raw: null, inverted: true, address: 'DB100.DBX0.0' },
  test_running: false,
  timestamp: '',
};

const DeviceContext = createContext<{
  data: DeviceSnapshot;
  error: string | null;
  refresh: () => Promise<void>;
}>({ data: EMPTY, error: null, refresh: async () => {} });

export function DeviceProvider({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const [data, setData] = useState<DeviceSnapshot>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const queued = useRef(false);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    // Si el refresco periódico está en vuelo, no perder la solicitud manual:
    // se encola un segundo snapshot para que la UI no quede con estado viejo.
    if (busy.current) {
      queued.current = true;
      return;
    }
    busy.current = true;
    try {
      const snapshot = await invoke<DeviceSnapshot>('device_snapshot');
      setData(prev => ({
        ...prev,
        ...snapshot,
        plc: snapshot.plc ?? prev.plc,
        raw: snapshot.raw ?? prev.raw,
        hipot: snapshot.hipot ?? prev.hipot,
      }));
      setError(null);
    } catch (e: any) {
      setError(String(e?.message ?? e));
    } finally {
      busy.current = false;
      if (queued.current) {
        queued.current = false;
        void refresh();
      }
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    refresh();
    const id = window.setInterval(refresh, 1500);
    return () => window.clearInterval(id);
  }, [enabled, refresh]);

  return (
    <DeviceContext.Provider value={{ data, error, refresh }}>
      {children}
    </DeviceContext.Provider>
  );
}

export function useDevices() {
  return useContext(DeviceContext);
}
