import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { motion, AnimatePresence } from 'framer-motion';

const SEEN_KEY = 'hipotapp_bell_seen_id';

export function NotificationBell({ onOpen, enabled = true }: { onOpen: () => void; enabled?: boolean }) {
  const [count, setCount] = useState(0);
  const [lastId, setLastId] = useState(() => {
    const n = Number(localStorage.getItem(SEEN_KEY) || 0);
    return Number.isFinite(n) ? n : 0;
  });
  const [recentLogs, setRecentLogs] = useState<any[]>([]);
  const [showPopup, setShowPopup] = useState(false);
  const maxIdRef = useRef(lastId);
  const popupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const load = async () => {
      try {
        const rows = await invoke<any[]>('list_logs', { limit: 50 });
        if (!active || !Array.isArray(rows)) return;
        const maxId = rows.reduce((max, row) => Math.max(max, Number(row?.id) || 0), 0);
        maxIdRef.current = maxId;
        const unread = rows.filter(row => (Number(row?.id) || 0) > lastId).length;
        setCount(unread);
        setRecentLogs(rows.slice(0, 10));
        // Si es la primera carga, no mostrar 50 pendientes históricos.
        if (lastId === 0 && maxId > 0) {
          localStorage.setItem(SEEN_KEY, String(maxId));
          setLastId(maxId);
          setCount(0);
        }
      } catch {
        // El log es opcional; no bloquear la app.
      }
    };
    load();
    const id = window.setInterval(load, 10000);
    return () => { active = false; window.clearInterval(id); };
  }, [enabled, lastId]);

  const markSeen = () => {
    const seen = Math.max(lastId, maxIdRef.current);
    localStorage.setItem(SEEN_KEY, String(seen));
    setLastId(seen);
    setCount(0);
  };
  useEffect(() => {
    const handler = () => markSeen();
    window.addEventListener('hipotapp-log-opened', handler);
    return () => window.removeEventListener('hipotapp-log-opened', handler);
  }, [lastId]);

  const open = () => {
    markSeen();
    setShowPopup(true);
  };

  const close = () => {
    setShowPopup(false);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        close();
      }
    };
    if (showPopup) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showPopup]);

  const formatTime = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  const getLevelColor = (level: string) => {
    switch (level) {
      case 'ERROR': return 'var(--bad)';
      case 'WARN': return 'var(--warn)';
      case 'INFO': return 'var(--info)';
      default: return 'var(--muted)';
    }
  };

  return (
    <>
      <button
        type="button"
        className="app-bell"
        onClick={open}
        aria-label={count > 0 ? `${count} notificaciones nuevas` : 'Notificaciones'}
        title="Notificaciones y log"
        aria-expanded={showPopup}
        aria-haspopup="dialog"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </svg>
        {count > 0 && <span className="app-bell-badge">{count > 9 ? '9+' : count}</span>}
      </button>

      <AnimatePresence>
        {showPopup && (
          <motion.div
            ref={popupRef}
            className="app-bell-popup"
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-label="Log de notificaciones"
          >
            <div className="app-bell-popup-arrow" aria-hidden="true" />
            <div className="app-bell-popup-header">
              <h3>Notificaciones</h3>
              <button className="app-bell-popup-close" onClick={close} aria-label="Cerrar">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="app-bell-popup-list">
              {recentLogs.length === 0 ? (
                <div className="app-bell-popup-empty">Sin notificaciones recientes</div>
              ) : (
                recentLogs.map((log) => (
                  <div key={log.id} className="app-bell-popup-item">
                    <span className="app-bell-popup-time">{formatTime(log.created_at)}</span>
                    <span className="app-bell-popup-level" style={{ color: getLevelColor(log.level) }}>
                      {log.level}
                    </span>
                    <span className="app-bell-popup-action">{log.action}</span>
                    <span className="app-bell-popup-detail">{log.detail || ''}</span>
                  </div>
                ))
              )}
            </div>
            <div className="app-bell-popup-footer">
              <button className="btn sm" onClick={() => { close(); onOpen(); }}>
                Ver log completo
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
