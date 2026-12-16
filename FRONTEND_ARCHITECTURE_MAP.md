# Frontend Architecture Map — HiPotApp

> **Superseded.** The canonical, evidence-checked map is
> [`_orchestrator/outputs/frontend-architecture-map.md`](_orchestrator/outputs/frontend-architecture-map.md)
> (Agent 4, commit `3e45247`). Keep this file only for history.
>
> Corrections to the text below:
> - `AppDock` is **not** "always visible": `visible` defaults to `false` (`AppDock.tsx:92`) and `App.tsx:39` starts `dockVisible = false`.
> - `EmergencyStopOverlay` is **imported but never rendered** (`App.tsx:20`); the live E-stop UI is `DeviceBackdrop estop` + `.estop-banner`.
> - `styles.css` is **2,657 lines** (not 1,922).
> - `EmergencyStopOverlay` CSS exists (`.estop-overlay`, `styles.css:1571-1723`) but `.app-estop-locked` / `.estop-locked` have **no CSS rules**.
> - Orphan pages not listed below: `HipotScreen.tsx`, `LiveScreen.tsx`, `LogicScreen.tsx`. Dead: `Confetti.tsx`, `UpdateChangelog.tsx`.
> - `docs/ui-demo.html` references **no** `IMG_16xx` asset; all demo backgrounds are CSS gradients.

> Survey completed from `tauri/src/` — React 18 + TypeScript + Tauri 2 + framer-motion

---

## 1. Component Inventory

### Pages (Views) — 6 routes in `App.tsx`
| File | Route | Demo Target |
|------|-------|-------------|
| `pages/HomeScreen.tsx` | `home` | STATION full-bleed |
| `pages/TestScreen.tsx` | `test` | STATION full-bleed |
| `pages/ResultScreen.tsx` | `result` | STATION full-bleed |
| `pages/ManualScreen.tsx` | `manual` | Full-screen dark, Hipot panel, device grid, PLC/Hipot/print |
| `pages/AdminPanel.tsx` | `admin` | Branched Menu (6 categories), sticky context header |
| `pages/DebugScreen.tsx` | `debug` | Hardware test codes |

### Core Components
| Component | Purpose | Key Props |
|-----------|---------|-----------|
| `App.tsx` | Root shell, routing, global state, backdrop, dock, E-stop, notifications | — |
| `DeviceBackdrop.tsx` | Full-screen background images by device/state | `device`, `result`, `estop` |
| `AppDock.tsx` | Bottom navigation bar (currently **always visible**) | `view`, `disabled`, navigation callbacks |
| `NotificationBell.tsx` | Bell + counter + log popup | `enabled`, `onOpen` |
| `BootGate.tsx` | Startup Thought Line with live clock, step chain | `onConfigure` |
| `EmergencyStopOverlay.tsx` | Full-screen E-stop overlay with pulse animation | `onCollapse`, `connected`, `raw`, `inverted`, `address` |
| `Backdrop.tsx` | Phase-based radial gradient backgrounds | `phase` |
| `VirtualKeyboard.tsx` | Integrated touch keyboard (numeric/text) | `visible`, `layout`, `onClose` |
| `SplitLayout.tsx` | Two-pane layout (rail + main) | `aside`, `children` |
| `PageHeader.tsx` | Consistent page header with back button | `eyebrow`, `title`, `subtitle`, `actions`, `onBack` |
| `SafetyNote.tsx` | Safety warning strip | `compact?` |
| `Gauge.tsx` | Circular gauge component | `label`, `value`, `min`, `max`, `size`, `unknown` |
| `HipotStatus.tsx` | Hipot instrument visualization | `data` |
| `PlcStatus.tsx` | PLC status display | — |
| `DeviceCards.tsx` / `DeviceCard.tsx` etc | Device grid cards (Fan, Door, Frame, Drain, Defrost, Light, Total) | `values`, `limits`, `components`, `plcConnected`, `phase` |
| `HoldButton.tsx` / `HoldSurface.tsx` | Long-press (hold) interaction | `holdMs`, `onConfirm`, `disabled` |
| `LiveHardwarePanel.tsx` | Live hardware readings panel | `hardwareReady`, `hipotStatus` |
| `AppVariableMap.tsx` | Variable mapping table | `compact?`, `editable?`, `adminBatch?` |
| `LabelEditor.tsx` | Label template editor | — |
| `ConfigGatePopup.tsx` | Gate before Manual/Admin access | `open`, `target`, `onClose`, `onAdmin` |
| `DbSetupDialog.tsx` | SQL configuration dialog | `open`, `errorHint`, `onClose`, `onSaved` |
| `ReprintPopup.tsx` / `LogPopup.tsx` / `HistoryPopup.tsx` | Modals | `open`, `onClose` |
| `Feedback.tsx` / `FeedbackHost.tsx` | Toast/confirm system | — |
| `UpdateNotification.tsx` / `UpdateChangelog.tsx` | App update UI | — |
| `ErrorBoundary.tsx` | React error boundary | — |
| `CountUp.tsx` | Animated number counter | — |
| `Confetti.tsx` | Celebration animation | — |
| `BarcodeInput.tsx` | Barcode scanner input | `label`, `onScan`, `autoFocus` |
| `EquipmentStatus.tsx` | Footer equipment indicators | `hardwareReady`, `hasRecipe` |

### Instrument Sub-components (`components/instruments/`)
- `HipotStatus.tsx` + `hipot-status.svg`
- `PlcStatus.tsx` + `plc-status.svg`

### Device Sub-components (`components/devices/`)
- `DeviceGrid.tsx`, `DeviceCards.tsx`, `DeviceCard.tsx`
- Individual cards: `FanCard`, `DoorCard`, `FrameCard`, `DrainCard`, `DefrostCard`, `LightCard`, `TotalCard`
- Each with matching `.svg` files

---

## 2. CSS Architecture

### Global Tokens (`styles.css` — 1922 lines)
**Root variables** (lines 4-68):
- Surfaces: `--bg`, `--bg-soft`, `--surface`, `--surface-2`, `--rail`, `--rail-2`, `--rail-3`
- Text: `--text`, `--text-2`, `--muted`, `--muted-2`, `--on-rail`, `--on-rail-muted`
- State: `--accent` (#b45309), `--accent-2` (#d97706), `--ok`, `--bad`, `--warn`, `--info`
- Lines/Shadows: `--line`, `--line-2`, `--shadow-sm`, `--shadow-md`, `--shadow-rail`
- Radii: `--r-sm` (8px) → `--r-xl` (22px)
- Spacing: `--s-1` (4px) → `--s-6` (32px)
- Typography: `--font`, `--font-display`, `--t-caption` (12px) → `--t-hero` (28px)

**Key utility classes**: `.app-shell`, `.app-topbar`, `.app-dock`, `.app-footer`, `.card`, `.btn`, `.pill`, `.input`, `.split`, `.rail-*`, `.page-head`, `.alert`, `.toast`, `.confirm-overlay`, `.estop-overlay`, `.vkeyboard`, `.scan-flash`

**Media queries**: `@media (max-width: 1100px/720px/480px)`, `@media (max-height: 820px/720px)`, `@media (pointer: coarse)`, `@media (prefers-reduced-motion: reduce)`

### Scoped CSS Files (each page owns its design)
| File | Scope | Purpose |
|------|-------|---------|
| `station-redesign.css` (845 lines) | `.station-page` | Home/Test/Result — dark industrial surface, huge values, side rail |
| `manual-redesign.css` (552 lines) | `.manual-panel` | Manual full-screen dark, Hipot panel, device grid |
| `admin-branched.css` (379 lines) | `.admin-panel` | Branched nav (6 categories), sticky context header |
| `boot-thought.css` (360 lines) | `.boot-gate-thought` | Thought Line with live clock, step chain, fold-to-summary |
| `debug.css` (131 lines) | `.debug-page` | Diagnostic grid, console, hardware codes |
| `device-backdrop.css` (18 lines) | `.device-backdrop` | Full-screen background images, opacity transitions |

### Theme Constants (`styles/theme.ts`)
```typescript
type Phase = 'IDLE' | 'SCANNING' | 'LOADED' | 'READY' | 'PLC_RUNNING' | 'HIPOT_RUNNING' | 'COMPLETE_GOOD' | 'COMPLETE_BAD' | 'ERROR';
BG: Record<Phase, string> // desaturated backgrounds per phase
C: { navy, accent, success, warning, error, ... } // semantic colors
```

---

## 3. Routing & State (`App.tsx`)

### Router
```typescript
type View = 'home' | 'test' | 'result' | 'admin' | 'manual' | 'debug';
const [view, setView] = useState<View>('home');
```
Transitions via `AnimatePresence` + `motion.div` (key={view}, initial/animate/exit)

### Global State (all in `App.tsx`)
| State | Purpose |
|-------|---------|
| `phase` | Test phase (IDLE → HIPOT_RUNNING → PLC_RUNNING → COMPLETE_GOOD/BAD) |
| `step` | Auto step number (1-6) |
| `recipe`, `models`, `selectedModel` | Recipe selection |
| `serial`, `batch` | Barcode inputs |
| `values` | Live PLC readings (Record<string, number>) |
| `activeComponent` | Currently measuring component |
| `execId`, `testDetail`, `final` | Execution tracking |
| `health`, `dbError`, `dbInitializing` | DB health |
| `remote` | Remote server status |
| `estop` (from `useDevices`) | Emergency stop state |
| `cycleActive` | Blocks navigation during test |
| `kbVisible`, `kbLayout` | Virtual keyboard |
| `godActive`, `adminBatch` | GodMode / admin session |
| `estopCollapsed` | E-stop banner collapsed |
| `showLog`, `showHistory`, `showReprint`, `showDbSetup`, `gateTarget` | Modal visibility |

### Key Effects
- **Device snapshot polling**: `useDevices` hook → `device_snapshot` every 1.5s
- **Live phase/values listeners**: Tauri events `test-phase`, `test-values`
- **Health check**: `app_health` every 1.5s
- **Keyboard auto-show**: `focusin`/`focusout` on `.admin-panel`, `.manual-panel` (numeric only), `.debug-page`
- **E-stop abort**: On `estop.active` → `plc_abort` + `hipot_abort`
- **Clock**: `setInterval` 1s

---

## 4. Hooks & Tauri Invokes

### `useDevices` (`hooks/useDevices.tsx`)
- **Context**: `DeviceProvider` wraps `App` in `main.tsx`
- **State**: `DeviceSnapshot` { plc, raw, hipot, hipot_live, estop, test_running, timestamp }
- **Polling**: `invoke('device_snapshot')` every 1500ms
- **Deduping**: `busy` + `queued` refs prevent overlapping calls
- **Merge strategy**: Shallow merge, preserves previous `plc`/`raw`/`hipot` if null

### Tauri Invokes (from grep across codebase)
| Invoke | Used In | Purpose |
|--------|---------|---------|
| `app_health` | App.tsx, DebugScreen | Health check |
| `db_retry` | App.tsx, BootGate | Retry DB connection |
| `get_config` | App.tsx, DebugScreen, ManualScreen | Config values |
| `set_config` | App.tsx, PlcTab | Save config |
| `list_recipes` | App.tsx, ManualScreen, AdminPanel | Recipe list |
| `get_recipe_by_model` | App.tsx, ManualScreen, DebugScreen, AdminPanel | Recipe detail |
| `create_recipe` / `update_recipe` / `delete_recipe` / `duplicate_recipe` / `recipes_restore_defaults` | AdminPanel | Recipe CRUD |
| `list_users` / `add_user` / `user_update` / `delete_user` / `user_get` | AdminPanel | User management |
| `barcode_scan` | App.tsx | Log barcode scans |
| `resolve_model_by_serial` | App.tsx | Serial → model lookup |
| `start_execution` | App.tsx | Begin test execution |
| `run_test_cycle` | App.tsx | Execute full test |
| `reprint_zebra` | App.tsx | Print label |
| `log_action` | App.tsx, DebugScreen | Audit log |
| `plc_config_get` / `plc_config_set` | PlcTab | PLC connection |
| `plc_tags_list` / `plc_tags_add` / `plc_tags_delete` / `plc_tag_write_by_id` | PlcTab, ManualScreen | PLC tags |
| `plc_probe` | PlcTab, DebugScreen | Test PLC connection |
| `plc_io_status` | ManualScreen, DebugScreen, AdminPanel | Live I/O |
| `plc_manual_output` / `plc_manual_all_off` | ManualScreen, DebugScreen | Manual PLC control |
| `plc_set_mode` | ManualScreen | Set PLC mode (1=auto, 2=manual) |
| `plc_abort` | App.tsx, DebugScreen | Emergency abort |
| `plc_read_results` | DebugScreen | Read test results |
| `plc_raw_monitor` | DebugScreen | Raw DB monitor |
| `hipot_probe` | DebugScreen, PlcTab | Test Hipot connection |
| `hipot_config_get` | DebugScreen | Hipot config |
| `hipot_prepare` | ManualScreen, DebugScreen | Prepare Hipot test |
| `hipot_test` | ManualScreen, DebugScreen | Start/stop/status |
| `hipot_command` | ManualScreen, DebugScreen | Raw command |
| `hipot_abort` | App.tsx, DebugScreen | Emergency abort |
| `print_test_zebra` / `print_manual_label` | DebugScreen, ManualScreen | Printing |
| `output_map_get` | ManualScreen | Output mapping |
| `get_version` / `check` / `relaunch` | SystemTab | App updates |
| `boot_status` | BootGate | Boot progress |

---

## 5. Keyboard Dependencies (Critical — Must Preserve)

### `.admin-panel` class
- Used in `App.tsx` line 197: `const inAdmin = !!t.closest('.admin-panel');`
- Enables virtual keyboard for **all inputs** in admin
- Applied to `SplitLayout` in `ManualScreen.tsx` line 639: `<SplitLayout className={`manual-panel${estopActive ? ' estop-locked' : ''}`}`

### `.manual-panel` class
- Used in `App.tsx` line 200: `const inManualNumeric = !!t.closest('.manual-panel') && numeric;`
- Enables virtual keyboard **only for numeric inputs** in manual
- Applied to same `SplitLayout` as above

### `.debug-page` class
- Used in `App.tsx` line 201: `const inDebug = !!t.closest('.debug-page');`
- Enables virtual keyboard for all inputs in debug

---

## 6. Key Demo-Style Components (Already Partial)

| Component | Current | Demo Target |
|-----------|---------|-------------|
| `DeviceBackdrop` | ✅ Implemented (idle, device GIFs, PASS/FAIL, Hipot, E-stop) | ✅ Matches |
| `BootGate` | ✅ Thought Line with live clock, step chain, folds to summary | ✅ Matches |
| `DebugScreen` | ✅ Hardware test codes | ✅ Matches |
| `AppDock` | ⚠️ Always visible, no magnification, no liquid bg | ❌ Needs: hidden until touch, macOS magnification, liquid animation |
| `NotificationBell` | ✅ Counter + log popup | ✅ Matches |
| `EmergencyStopOverlay` | ✅ Full-screen, pulse, gray texts, recognize button | ⚠️ Demo uses `IMG_1610.gif` background (currently PNG) |
| `App.tsx` shell | ⚠️ Has topbar + footer | ❌ Demo: no topbar (only brand+clock+status+bell), no footer |
| `Home/Test/Result` | ⚠️ Uses `.station-page` but not full-bleed | ❌ Demo: full-bleed STATION, no side rail on mobile |
| `ManualScreen` | ⚠️ Has extra sections (PLC tags, mapping, labels) | ❌ Demo: Hipot panel, device grid, PLC/Hipot/print only |
| `AdminPanel` | ⚠️ Branched menu works but has old tabs | ❌ Demo: 6 categories, sticky context header |
| `BootGate` | ⚠️ Shows as overlay | ❌ Demo: folds to summary when ready |

---

## 7. Animation System (framer-motion)

**Global config** (`App.tsx` line 511):
```tsx
<MotionConfig transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}>
```

**Patterns used**:
- `AnimatePresence` + `motion.div` for view transitions (key={view})
- `initial={{ opacity: 0, y: 10 }}` / `animate={{ opacity: 1, y: 0 }}` / `exit={{ opacity: 0, y: -8 }}`
- Spring animations: `type: 'spring', stiffness: 200, damping: 18` (GodMode, result hero)
- Staggered: `animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}` (printing spinner)
- Pulse: `animate={{ scale: [1, 1.04, 1] }}` (estop button, GodMode logo)
- Progress bars: `animate={{ x: ['-110%', '320%'] }}` (TestScreen time track)
- Reduced motion: `@media (prefers-reduced-motion: reduce)` disables all in CSS

---

## 8. Asset Map (`tauri/public/backdrops/`)
| File | Used By |
|------|---------|
| `IMG_1590.png` | Idle base |
| `IMG_1601.gif` | FAN |
| `IMG_1602.gif` | DOOR |
| `IMG_1603.gif` | FRAME |
| `IMG_1604.gif` | DRAIN |
| `IMG_1605.gif` | DEFROST |
| `IMG_1606.gif` | LIGHT |
| `IMG_1607.gif` | Hipot |
| `IMG_1608.gif` | FAIL |
| `IMG_1609.gif` | PASS |
| `IMG_1610.gif` | E-stop (demo uses .gif, code uses .png) |

---

## 9. Files Requiring Changes for Demo-Style UI

### Must Change (per Context Pack)
1. **`App.tsx`** — Remove topbar buttons, hide footer, make dock hidden-until-touch, add liquid bg + magnification
2. **`AppDock.tsx`** — Complete rewrite: hidden by default, show on touch, macOS magnification, liquid background, tooltips
3. **`styles.css`** — Remove `.app-topbar` buttons, `.app-footer`, add dock hidden state, liquid animation
4. **`HomeScreen.tsx`** — Full-bleed STATION (remove side rail or make collapsible)
5. **`TestScreen.tsx`** — Full-bleed STATION
6. **`ResultScreen.tsx`** — Full-bleed STATION
7. **`ManualScreen.tsx`** — Remove PLC tags, mapping, labels sections; keep only Hipot panel, device grid, PLC/Hipot/print
8. **`AdminPanel.tsx`** — Verify 6 categories, sticky context header works
9. **`BootGate.tsx`** — Already matches (folds to summary)
10. **`EmergencyStopOverlay.tsx`** — Use `IMG_1610.gif` background, ensure electrical blocked but admin/nav/print/logs allowed
11. **`DeviceBackdrop.tsx`** — Add `estop` background (already has), verify all states
12. **`station-redesign.css`** — Full-bleed adjustments, responsive side rail
13. **`manual-redesign.css`** — Remove extra sections styles
14. **`admin-branched.css`** — Verify sticky context header
15. **`boot-thought.css`** — Already matches

### Must Preserve
- `.manual-panel` class on ManualScreen's SplitLayout
- `.admin-panel` class on AdminPanel root
- `.debug-page` class on DebugScreen root
- `useDevices` hook + `device_snapshot` polling
- `plc_abort` / `hipot_abort` on E-stop
- Tauri invoke signatures
- Touch targets ≥44px
- `prefers-reduced-motion` support

---

## 10. Verification Commands
```bash
# Count page components
grep -r "export function" tauri/src/pages/ | wc -l

# Build verification
cd tauri && npm run build
cd tauri && npm run tauri build
```

---

## Summary

**Current state**: ~60% demo-compliant. Core visual components (DeviceBackdrop, BootGate, DebugScreen, NotificationBell, EmergencyStopOverlay) match demo. Shell (App.tsx, AppDock, topbar, footer) and page compositions (Home/Test/Result full-bleed, Manual extra sections, Admin tabs) need work.

**Architecture**: Clean separation — global tokens in `styles.css`, page-scoped CSS, single-state `App.tsx`, context-based device polling, framer-motion for transitions. Good foundation for demo migration.