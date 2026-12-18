import React, { useRef, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

type DockView = 'home' | 'manual' | 'debug' | 'admin';

type DockItem =
  | { readonly id: string; readonly label: string; readonly view: DockView }
  | { readonly id: string; readonly label: string; readonly action: 'history' | 'reprint' | 'logs' }
  | { readonly id: string; readonly type: 'sep' };

const icon: Record<string, React.ReactNode> = {
  home: <><path d="M3 11.5 12 4l9 7.5" /><path d="M5 10v10h14V10" /><path d="M9 20v-6h6v6" /></>,
  manual: <><circle cx="12" cy="12" r="8" /><path d="M12 4v16M4 12h16" /></>,
  debug: <><path d="M8 9V6a4 4 0 0 1 8 0v3" /><path d="M6 9h12l-1.5 10h-9z" /><path d="M12 13v3" /></>,
  history: <><circle cx="12" cy="12" r="8" /><path d="M12 7v5l3 2" /></>,
  reprint: <><path d="M7 9V4h10v5" /><path d="M7 17H5v-6h14v6h-2" /><path d="M7 14h10v4H7z" /></>,
  logs: <><path d="M6 3h9l3 3v15H6z" /><path d="M9 9h6M9 13h6M9 17h4" /></>,
  config: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" /></>,
};

const dockItems = [
  { id: 'home', label: 'Inicio', view: 'home' as DockView },
  { id: 'manual', label: 'Manual', view: 'manual' as DockView },
  { id: 'debug', label: 'Debug', view: 'debug' as DockView },
  { id: 'sep1', type: 'sep' as const },
  { id: 'history', label: 'Historial', action: 'history' as const },
  { id: 'reprint', label: 'Reimprimir', action: 'reprint' as const },
  { id: 'logs', label: 'Logs', action: 'logs' as const },
  { id: 'sep2', type: 'sep' as const },
  { id: 'config', label: 'Configurar', view: 'admin' as DockView },
] as const;

function isSepItem(item: typeof dockItems[number]): item is Extract<typeof dockItems[number], { readonly type: 'sep' }> {
  return 'type' in item && item.type === 'sep';
}

function isActionItem(item: typeof dockItems[number]): item is Extract<typeof dockItems[number], { readonly action: string }> {
  return 'action' in item;
}

function isViewItem(item: typeof dockItems[number]): item is Extract<typeof dockItems[number], { readonly view: DockView }> {
  return 'view' in item;
}

function DockButton({
  item,
  active,
  disabled,
  onClick,
  scale = 1,
}: {
  item: typeof dockItems[number];
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  scale: number;
}) {
  if (isSepItem(item)) {
    return (
      <span
        className="app-dock-sep"
        aria-hidden="true"
        style={{ opacity: scale > 0.5 ? 1 : 0, transform: `scaleY(${scale})` }}
      />
    );
  }

  return (
    <motion.button
      type="button"
      className={`app-dock-item${active ? ' active' : ''}`}
      disabled={disabled}
      onClick={onClick}
      aria-label={item.label}
      data-dock={item.id}
      style={{ transform: `scale(${scale})`, transformOrigin: 'center bottom' }}
      whileHover={{ scale: Math.max(1.3, scale * 1.15) }}
      whileTap={{ scale: Math.max(1.05, scale * 0.95) }}
      layout
    >
      <span className="app-dock-tooltip">{item.label}</span>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        {icon[item.id]}
      </svg>
    </motion.button>
  );
}

export function AppDock({
  view,
  disabled,
  visible = false,
  onNavigate,
  onManual,
  onHistory,
  onReprint,
  onLog,
  onConfig,
  onMouseEnter,
  onMouseLeave,
}: {
  view: string;
  disabled: boolean;
  visible?: boolean;
  onNavigate: (view: DockView) => void;
  onManual: () => void;
  onHistory: () => void;
  onReprint: () => void;
  onLog: () => void;
  onConfig: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const dockRef = useRef<HTMLDivElement>(null);

  const handleItemClick = (item: typeof dockItems[number]) => {
    if (isSepItem(item)) return;
    if (isActionItem(item)) {
      switch (item.action) {
        case 'history': onHistory(); break;
        case 'reprint': onReprint(); break;
        case 'logs': onLog(); break;
      }
    } else if (isViewItem(item)) {
      onNavigate(item.view);
    }
  };

  const isActive = (item: typeof dockItems[number]) => {
    if (isSepItem(item)) return false;
    if (isActionItem(item)) return false;
    return isViewItem(item) && (view === item.view || (item.view === 'admin' && view === 'admin'));
  };

  if (!visible && hoveredIndex === null) return null;

  return (
    <AnimatePresence>
      <motion.nav
        ref={dockRef}
        className="app-dock"
        aria-label="Navegación principal"
        initial={{ opacity: 0, y: 20, scale: 0.9, x: '-50%' }}
        animate={{ opacity: 1, y: 0, scale: 1, x: '-50%' }}
        exit={{ opacity: 0, y: 20, scale: 0.9, x: '-50%' }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      >
        <div className="app-dock-bg" aria-hidden="true" />
        <div
          className="app-dock-content"
          onMouseMove={(e) => {
            const rect = dockRef.current?.getBoundingClientRect();
            if (!rect) return;
            const relX = e.clientX - rect.left;
            const itemWidth = 52;
            const index = Math.floor(relX / itemWidth);
            setHoveredIndex(index >= 0 && index < dockItems.length ? index : null);
          }}
          onMouseLeave={() => setHoveredIndex(null)}
        >
          {dockItems.map((item, index) => {
            const isHovered = hoveredIndex === index;
            const distance = isHovered ? 0 : hoveredIndex !== null ? Math.abs(index - hoveredIndex) : 0;
            const scale = distance === 0 ? 1.45 : distance === 1 ? 1.15 : distance === 2 ? 1.05 : 1;
            return (
              <DockButton
                key={item.id}
                item={item}
                active={isActive(item)}
                disabled={disabled}
                onClick={() => handleItemClick(item)}
                scale={scale}
              />
            );
          })}
        </div>
      </motion.nav>
    </AnimatePresence>
  );
}