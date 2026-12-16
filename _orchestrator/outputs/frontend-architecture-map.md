# Agent 4 — Frontend Architecture Map (HiPotApp)

- **Skills loaded**: `using-superpowers` (session base), `codebase-map` (archetype: frontend app; traced render path component → state → data source), `verification-before-completion` (claims checked against files read in this session).
- **Mode**: read-only survey (`codebase-map` INIT structure, no application code touched).
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp` · commit `3e45247` · working tree dirty (frontend files modified, uncommitted).
- **Scope surveyed**: `tauri/src/**` (79 files: 53 `.tsx`, 6 `.css`, 2 hooks, 2 config, 1 theme), plus `tauri/public/`, `tauri/index.html`, `tauri/vite.config.ts`, `tauri/package.json`, and the reference `docs/ui-demo.html`.
- **Not surveyed**: `tauri/src-tauri/**` (Rust) except invoke names needed for the frontend catalog; no runtime execution, no build (forbidden by brief).

All file:line references below were read in this session. Sections marked INFERRED are reasoning from code, not observed runtime behaviour.

---

## 1. TL;DR

Frontend is a **single-page React 18 app** running inside Tauri 2. No router library: `App.tsx` holds a `view` string union and swaps pages with `framer-motion` `AnimatePresence`. All global state lives in one ~30-field `useState` block in `App.tsx`; the only context is `DeviceProvider` (hardware polling). Styling is a global `styles.css` (2,657 lines, 65 CSS custom properties) plus **page-scoped dark-industrial CSS files** (`station-redesign.css`, `manual-redesign.css`, `admin-branched.css`, `boot-thought.css`, `debug.css`, `device-backdrop.css`).

The demo-style migration is ~60% done visually and **~35% done structurally**: the page-level design language already matches the demo, but the *shell* still wraps everything in a legacy 58px topbar + 44px footer + reserved dock padding, and the STATION pages are still two-column (main + 320px side rail) while `docs/ui-demo.html` is a single full-bleed column with a foot strip.

### If you remember only 5 things

1. `App.tsx` is the entire shell + router + domain state machine. Removing the topbar/footer and un-reserving dock space happens there, in `App.tsx:535-753` and `styles.css:88-94`.
2. `EmergencyStopOverlay.tsx` is **imported but never rendered** (`App.tsx:20` only). The live E-stop UI is `DeviceBackdrop estop` + `.estop-banner`. The full-screen E-stop visual the demo wants already exists — it is dead code.
3. `.app-estop-locked` and `.manual-panel.estop-locked` have **no CSS rules anywhere**; blocking is enforced only by JS guards (`App.tsx:346-360`, `ManualScreen` `estopActive` props). Classes are a DOM contract only.
4. Keyboard logic depends on `.admin-panel`, `.manual-panel`, `.debug-page` via `Element.closest()` (`App.tsx:199-204`). Any layout rewrite must keep those class names on an ancestor of every input.
5. `HomeScreen`, `TestScreen`, `ResultScreen` each lay out `.station-body` as `grid-template-columns: minmax(0,1fr) 320px` (`station-redesign.css:122-129`). Demo has no side rail; the 320px column is the single largest structural delta.

---

## 2. Entry points and render pipeline

```
tauri/index.html  (single #root, no other markup)
  └─ src/main.tsx:8-16
       ErrorBoundary (components/ErrorBoundary.tsx)
         DeviceProvider enabled   (hooks/useDevices.tsx — polls device_snapshot 1500 ms)
           App                    (src/App.tsx)
```

- `tauri/splash.html` is a **second Vite entry** (`vite.config.ts` rollup input) rendered by `src/splash.tsx`; unrelated to the main shell.
- `src/main.rs` is a 0-byte placeholder file inside `src/` (not compiled by Vite, no imports).
- `main.tsx` imports `./styles.css` once → all global tokens/classes load for every view.

### Shell tree as rendered today (`App.tsx:535-753`)

```
<div .app-shell[.app-estop-locked]>              App.tsx:537
  <Backdrop phase/>                              phase-tinted veil + logo watermark (z 0)
  {estop.active && <DeviceBackdrop estop/>}      App.tsx:539  (only estop backdrop at shell level)
  <UpdateNotification/> <FeedbackHost/>
  <VirtualKeyboard visible layout/>
  {!health && <BootGate/>}                       fixed z 4000 overlay
  <header .app-topbar>                           8 children: brand, PASO pill, model pill,
                                                 admin pill, spacer, clock, health, remote pill,
                                                 PLC pill, <NotificationBell/>
  {estop.active && estopCollapsed && <div .estop-banner>}
  <main .app-body>                               AnimatePresence mode="wait", key={view}
      home | test | result | admin | manual | debug
  <AppDock/>                                     fixed bottom, visible={dockVisible}
  <footer .app-footer>                           phase pill, EquipmentStatus, SQL status,
                                                 estop warning, version string
  <ReprintPopup/> <LogPopup/> <HistoryPopup/> <DbSetupDialog/> <ConfigGatePopup/>
  <AnimatePresence>{godActive && GOD MODE splash}</AnimatePresence>
```

`Backdrop` paints a phase colour (`Backdrop.tsx:5-15`, duplicated in `styles/theme.ts:7-17`) and the logo watermark; it stays mounted for every view.

---

## 3. Component inventory

### 3.1 Pages (6 reachable views + 3 orphans)

| File | View key | Render root | Demo target |
|---|---|---|---|
| `pages/HomeScreen.tsx` (211 L) | `home` | `.station-page.station-home` | STATION full-bleed idle/home |
| `pages/TestScreen.tsx` (221 L) | `test` | `.station-page.station-test` | STATION live (Hipot / eléctrica) |
| `pages/ResultScreen.tsx` (252 L) | `result` | `.station-page.station-result` | STATION PASS/FAIL + auto-return |
| `pages/ManualScreen.tsx` (1,136+ L) | `manual` | `SplitLayout.manual-panel` | full-screen dark, Hipot panel + device grid |
| `pages/AdminPanel.tsx` (2,300+ L) | `admin` | `.admin-panel` | branched nav (6 groups) + context header |
| `pages/DebugScreen.tsx` (22 KB) | `debug` | `.debug-page` | hardware test codes |
| `pages/HipotScreen.tsx` | — | **orphan, never imported** | — |
| `pages/LiveScreen.tsx` | — | **orphan, never imported** | — |
| `pages/LogicScreen.tsx` | — | **orphan, never imported** | — |

Pages own their domain logic; `App.tsx` passes props down and receives callbacks (`onSelectModel`, `onScanBatch`, `onStop`, `onNext`).

### 3.2 Shell / chrome components

| Component | Used by | Responsibility | Notes for demo |
|---|---|---|---|
| `components/Backdrop.tsx` | App | phase tint + watermark | demo: per-state gradients inside `.station`; shell veil is extra |
| `components/DeviceBackdrop.tsx` | App (estop), Home, Test, Result, Manual | `<img .device-backdrop>` from `IMAGES` map | CSS opacity 0.24, hidden on reduced-motion |
| `components/AppDock.tsx` | App | 9 fixed items + magnification + tooltips | demo dock is state-driven (idle/hipot/eléctrica/pass/fail + boot + estop) with goo indicator |
| `components/NotificationBell.tsx` | App (topbar) | 44 px button + badge + popup of last 10 logs | demo: fixed 38 px circle top-right, panel 370 px |
| `components/BootGate.tsx` | App | thought line, live clock, 5-step chain, summary fold | structurally matches demo |
| `components/EmergencyStopOverlay.tsx` | **imported, never rendered** | full-screen E-stop card, rotating text, arrow | demo `.estop-layer` matches this component |
| `components/VirtualKeyboard.tsx` | App | integrated touch keyboard | unaffected |
| `components/ConfigGatePopup.tsx` | App | admin-batch gate before Manual/Admin | demo has no gate; keep for auth |
| `components/DbSetupDialog.tsx` | App + BootGate | SQL Express config | unaffected |
| `components/UpdateNotification.tsx` | App | updater banner | unaffected |
| `components/Feedback.tsx` (`FeedbackHost`, `askConfirm`, `notify`) | App, Admin, Debug | toasts + confirm | unaffected |
| `components/ErrorBoundary.tsx` | main | crash screen, logs via `log_action` | unaffected |

### 3.3 Layout / primitives

`SplitLayout` (`.split` + `.split-aside` + `.split-main`, motion x/y), `PageHeader` (`.page-head-wrap`, back row), `SafetyNote`, `BarcodeInput`, `HoldButton` + `HoldSurface` (long-press with liquid fill), `CountUp`, `Gauge`, `GaugeZoomModal`, `EquipmentStatus` (footer), `LabelEditor`, `AppVariableMap`, `LiveHardwarePanel`.

### 3.4 Feature components

`components/devices/` — `DeviceCards` (grid + `output_map_get`), `DeviceCard`, `DeviceGrid`, and per-device wrappers `FanCard`, `DoorCard`, `FrameCard`, `DrainCard`, `DefrostCard`, `LightCard`, `TotalCard` (each wraps a local `.svg`).
`components/instruments/` — `HipotStatus` (+`hipot-status.svg`), `PlcStatus` (+`plc-status.svg`).
`components/HistoryPopup`, `LogPopup`, `ReprintPopup` — modal readers over `history_list` / `list_logs` / `reprint_zebra`.

### 3.5 Dead code (confirmed by usage scan)

| Item | Evidence |
|---|---|
| `components/EmergencyStopOverlay.tsx` | only import site `App.tsx:20`; no JSX usage |
| `components/Confetti.tsx` | zero imports |
| `components/UpdateChangelog.tsx` | zero imports |
| `pages/HipotScreen.tsx`, `pages/LiveScreen.tsx`, `pages/LogicScreen.tsx` | zero imports; they keep `Gauge`, `GaugeZoomModal`, `AppVariableMap`, `logic_flow_*` invokes alive |
| CSS `.app-estop-locked`, `.manual-panel.estop-locked` | no selector definitions in any `.css` |
| CSS `.log-popup*`, `.bell-*` (demo names) | not present; app uses `.app-bell*` |

**Risk**: deleting orphans would drop the only callers of `GaugeZoomModal`, `CountUp`, `Gauge` and all `logic_flow_*` invokes. Treat removal as a separate task.

---

## 4. CSS architecture

### 4.1 Layers and load order

`styles.css` is imported by `main.tsx` (global). Page CSS is imported by the page module and therefore only injected when that page module is loaded — in Vite prod all are concatenated, so **order is module-evaluation order, not literal one-file-after-another**. Keep new selectors scoped.

| File | Lines | Scope root | Purpose |
|---|---|---|---|
| `src/styles.css` | 2,657 | global + `.app-*`, `.split`, `.rail-*`, `.card`, `.btn`, `.pill`, `.alert`, `.estop-*`, `.vkeyboard`, `.boot-gate`, `.logic-*`, `.live-*`, `.gauge-zoom*`, `.debug`-adjacent utilities | shell, tokens, shared primitives |
| `src/pages/station-redesign.css` | 845 | `.station-page` (15 local vars) | Home/Test/Result dark surface, 2-col body |
| `src/pages/manual-redesign.css` | 552 | `.manual-panel` | dark manual surface, Hipot deck, device grid |
| `src/pages/admin-branched.css` | 379 | `.admin-panel` | 252 px rail, branch groups, context header |
| `src/components/boot-thought.css` | 360 | `.boot-gate-thought` | thought track, summary, services |
| `src/debug.css` | 131 | `.debug-page` | diagnostic grid + console |
| `src/device-backdrop.css` | 18 | `.device-backdrop` | fixed full-viewport image, opacity 0.24 (0.16 ≤900 px), `display:none` on reduced motion |

### 4.2 Global token map (`styles.css:4-68`)

- Surfaces: `--bg #eef2f7`, `--bg-soft #f6f8fb`, `--surface #fff`, `--surface-2 #f8fafc`, `--rail #0f172a`, `--rail-2 #162033`, `--rail-3 #1e2a3f`
- Text: `--text #0f172a`, `--text-2 #334155`, `--muted #526176`, `--muted-2 #7b8a9e`, `--on-rail #e7edf5`, `--on-rail-muted #9fb0c6`
- Semantic: `--accent #b45309`, `--accent-2 #d97706`, `--accent-soft #fff4e5`, `--ok #15803d`, `--bad #b91c1c`, `--warn #a16207`, `--info #1d4ed8` (+ `*-bg`, `--ok-line`, `--bad-line`)
- Lines/shadows: `--line #dbe3ee`, `--line-2 #e8eef6`, `--shadow-sm|md|rail`
- Radii `--r-sm…--r-xl` (8/12/16/22), spacing `--s-1…--s-6` (4/8/12/16/24/32)
- Type: `--font`/`--font-display` (Segoe UI Variable), `--t-caption 12 … --t-hero 28`
- Motion (declared later, `styles.css:2394-2398`): `--ease-brand cubic-bezier(.22,1,.36,1)`, `--motion-fast 160ms`, `--motion-med 260ms`
- Dark overrides: `body.high-contrast` (`styles.css:1102-1121`) and `body.kb-open` layout squashing (`1727-1745`)

### 4.3 Station page tokens (`station-redesign.css:4-19`)

`--st-bg #05080d`, `--st-panel rgba(12,20,33,.74)`, `--st-line rgba(255,255,255,.12)`, `--st-text #edf4ff`, `--st-muted #8a9ab1`, `--st-orange #f59e0b`, `--st-green #4ade80`, `--st-red #fb7185`, `--st-blue #60a5fa`; aliases `--station-pass/--station-fail` consumed by `ResultScreen.tsx:58`.

Demo uses the same palette family (`#05080d`, `#f59e0b`, `#4ade80`, `#fb7185`, `#60a5fa` in `docs/ui-demo.html:36-238`), so station visuals do **not** need a colour rewrite.

### 4.4 Shell geometry (what breaks full-bleed)

| Selector | Line | Value | Consequence |
|---|---|---|---|
| `.app-shell` | `styles.css:88-94` | `height:100vh; padding-bottom:72px; overflow:hidden; flex column` | reserves 72 px for a dock that is hidden most of the time; content never reaches the bottom edge |
| `.app-topbar` | `100-106` | `height:58px; background:var(--rail)` | permanent legacy strip above every view |
| `.app-body` | `281` | `flex:1; overflow:hidden; display:flex` | page fills remainder, not viewport |
| `.app-footer` | `390-396` | `min-height:44px; background:var(--rail)` | second permanent strip |
| `.app-dock` | `285-296` | `position:fixed; bottom:20px; left:50%; transform:translateX(-50%)` | correct demo position; visibility logic differs |
| `.boot-gate` | `2450-2457` | `fixed inset:0 z 4000` | already a full-screen layer |
| `.estop-overlay` | `1571-1583` | `fixed inset:0 z 100000` | dead (component unused) |

Demo equivalents: `.topbar` is `position:absolute` **and hidden by default**, revealed by `.station.show-chrome` (`docs/ui-demo.html:45-60`); `.demo-bar` hidden until `body.chrome-open` (`208-238`); no footer at all — metadata lives in `.station-foot` (`docs/ui-demo.html:840-850`).

### 4.5 Z-index map (current)

`Backdrop/DeviceBackdrop` 0 → station aura 0(auto) → `.app-body` 1 → `.app-topbar`(flow) → `.app-dock` 40 → `.estop-banner` 40 → dialogs 8000-9500 → `.vkeyboard` 9200 → `.estop-overlay` 100000 → `.boot-gate` 4000 (above dialogs, below estop).

---

## 5. Routing and state machine (`App.tsx`)

### 5.1 Router (hand-rolled)

```ts
type View = 'home' | 'test' | 'result' | 'admin' | 'manual' | 'debug';   // App.tsx:31
const [view, setView] = useState<View>('home');                        // :34
```

- Navigation sources: `setView('test')` on test start (`:401`), `setView('result')` on completion/error (`:440`, `:467`), `AppDock.onNavigate` (`:662`), `ConfigGatePopup.onAdmin` (`:709-718`), Debug back button (`:653`).
- `reset()` (`:482-494`) is the "go home" path used by `AppDock` `home`, Admin back, Manual back: clears serial/batch/error/execId/values/detail, re-reads `result_hold_seconds`, restores step from `recipe`.
- Transitions: `AnimatePresence mode="wait"` + `motion.div key={view}` fade/slide 0.24 s (`:617-655`); global `MotionConfig` 0.26 s brand ease (`:536`).

### 5.2 Phase machine (`styles/theme.ts:2-4`)

`IDLE → SCANNING → LOADED → READY → HIPOT_RUNNING → PLC_RUNNING → COMPLETE_GOOD | COMPLETE_BAD`, plus `ERROR`.

Driven by `scanSerial` (`:330-339`), `scanBatch` (`:340-470`), Tauri events `test-phase` (`:129-138`), and `run_test_cycle` result (`:437-438`). `cycleActive = phase==='HIPOT_RUNNING' || phase==='PLC_RUNNING' || aborting` (`:90`) disables dock navigation, bell polling and keyboard shortcuts.

### 5.3 State inventory (all in `App.tsx`)

| Group | Fields |
|---|---|
| Navigation/motion | `view`, `dockVisible`, `dockHideTimer`, `estopCollapsed`, `godActive`, `adminBatch`, `gateTarget` |
| Test flow | `phase`, `step`, `recipe`, `models`, `selectedModel`, `serial`, `batch`, `execId`, `testDetail`, `values`, `activeComponent`, `final`, `t0`, `elapsed`, `holdSeconds`, `printStatus`, `aborting`, `warning`, `error` |
| Infra | `health`, `dbError`, `dbInitializing`, `remote`, `showDbSetup`, `clock` |
| UI | `kbVisible`, `kbLayout`, `showReprint`, `showLog`, `showHistory` |
| Refs | `timers[]`, `estopWasActive`, `dockHideTimer` |

`localStorage` keys: `contrast_mode`, `last_model`, `keyboard_mode`, `hipotapp_bell_seen_id`.

### 5.4 Side effects worth knowing before a shell rewrite

| Effect | Lines | Behaviour |
|---|---|---|
| E-stop watchdog | `94-101` | on rising edge of `estop.active` → `plc_abort` + `hipot_abort`; never re-fires until released |
| Clock + hold seconds | `116-123` | 1 s interval; `get_config.result_hold_seconds` clamped 3-60 |
| Tauri event listeners | `126-147` | `test-phase`, `test-values` (payload merge, first key becomes `activeComponent`) |
| Last model restore | `150-167` | `list_recipes` filtered `is_active !== false`, then `get_recipe_by_model` |
| Health poll | `170-190` | `app_health` every 1.5 s; sets `health = db_ready`, `dbError`, `dbInitializing`, `remote` |
| Keyboard auto-show | `193-243` | focusin on `.admin-panel` (any), `.manual-panel` (numeric only), `.debug-page`; honours `keyboard_mode` |
| Shortcuts | `256-279` | Ctrl+Shift+K GodMode (2.3 s splash → admin), Ctrl+Shift+M manual (gate if no batch) |
| Dock reveal | `297-307` | `pointerdown` anywhere except `.app-dock/.app-bell/.app-topbar` → showDock (3.5 s auto-hide) |

---

## 6. Hooks

### `useDevices` (`hooks/useDevices.tsx`, 88 L)

- Context provider instantiated once in `main.tsx:11` with `enabled={true}`.
- `DeviceSnapshot = { plc, raw, hipot, hipot_live?, estop{active,connected,enabled,raw,inverted,address}, test_running, timestamp }` (`:4-19`).
- `invoke('device_snapshot')` immediately + every **1500 ms** (`:72-77`).
- Overlap control: `busy` ref + `queued` ref → one in-flight call, one queued rerun (`:42-70`).
- Null-merge: `plc/raw/hipot` keep previous value when the new snapshot returns null (`:53-59`). **Do not replace with a plain spread** — E-stop and device states would flicker to null.
- Default estop: `{active:false, connected:false, enabled:false, raw:null, inverted:true, address:'DB100.DBX0.0'}` (`:21-28`).
- Consumers: `App` (estop + `plcStatusLabel`), `TestScreen`, `ManualScreen` (`devices.data.plc/hipot/estop`).

### `useUpdater` (`hooks/useUpdater.ts`, 2.5 KB)

Updater state helper; used indirectly by `UpdateNotification`/System tab.

---

## 7. Tauri invoke catalog (frontend → Rust)

**Shell / status**: `app_health`, `boot_status`, `device_snapshot`, `db_retry`, `get_config`, `set_config`, `auth_login`, `log_action`, `show_touch_keyboard` (via `__TAURI__` global).

**Test flow**: `list_recipes`, `get_recipe_by_model`, `resolve_model_by_serial`, `barcode_scan`, `start_execution`, `run_test_cycle`, `test_running`, `reprint_zebra`, `print_test_zebra`, `print_manual_label`, `print_hipot_result`, `history_list`.

**E-stop / abort**: `plc_abort`, `hipot_abort`, `plc_manual_all_off`, `plc_set_mode`.

**PLC**: `plc_config_get`, `plc_config_set`, `plc_probe`, `plc_status`, `plc_status_info`, `plc_tags_list`, `plc_tags_add`, `plc_tags_delete`, `plc_tag_write_by_id`, `plc_io_status`, `plc_io_write`, `plc_manual_output`, `plc_read_results`, `plc_raw_monitor`.

**Hipot**: `hipot_config_get`, `hipot_config_set`, `hipot_list_ports`, `hipot_probe`, `hipot_status`, `hipot_command`, `hipot_prepare`, `hipot_test`, `hipot_close`.

**Recipes / users**: `create_recipe`, `update_recipe`, `delete_recipe`, `duplicate_recipe`, `recipes_restore_defaults`, `list_users`, `add_user`, `user_update`, `delete_user`, `user_get`.

**Outputs / calibration / mapping**: `output_map_get`, `output_map_save`, `calibration_get`, `calibration_save`, `variable_mappings_get`, `variable_mappings_save`.

**DB / sync / audit / config**: `local_db_scan_servers`, `local_db_config_get`, `local_db_config_set`, `local_db_test_config`, `local_db_test_connection`, `local_db_setup`, `local_db_ensure_tables`, `local_db_migrate`, `db_backup`, `remote_probe`, `sync_pending`, `sync_log_list`, `audit_table_names`, `audit_ensure_tables`, `audit_tables_status`, `config_export`, `config_import`.

**Logs / templates / logic**: `list_logs`, `logs_prune`, `import_export_log_list`, `template_list`, `template_get`, `template_create`, `template_update`, `template_delete`, `logic_flow_get`, `logic_flow_save_draft`, `logic_flow_publish`, `logic_flow_rollback`.

**Runtime events** (not invokes): `listen('test-phase')`, `listen('test-values')`; DOM event `show-virtual-keyboard`; app events `hipotapp-log-opened`.

> Invoke signatures are out of bounds per context pack ("Changing Tauri invoke signatures" forbidden). Shell work must not touch this surface.

---

## 8. Keyboard / DOM contracts (must preserve)

`App.tsx:194-212` resolves the focused input's container with `closest()`:

| Class | Required on | Effect | Where applied |
|---|---|---|---|
| `.admin-panel` | ancestor of admin inputs | virtual keyboard for **all** input types | `AdminPanel.tsx:88` root div |
| `.manual-panel` | ancestor of manual inputs | keyboard only for `inputMode=numeric/decimal` or `type=number` | `ManualScreen.tsx:639` on `SplitLayout` (renders `.split.manual-panel`) |
| `.debug-page` | ancestor of debug inputs | keyboard for all inputs | `DebugScreen` root |

Related: `manual-redesign.css` selects `.manual-panel.split`, `.manual-panel .split-main`, `.manual-panel .split-aside` (`:4-23`) — the layout may change, but the `.manual-panel` root and those descendant hooks must keep working or the dark theme dies with it.

`body.kb-open` reflows `.split-main/.split-aside/.admin-panel/.app-footer/.station-page/.debug-page` (`styles.css:1727-1745`); removing the footer means pruning `1727-1745` carefully.

Other DOM contracts: `document.body` class `high-contrast`; `.app-shell`/`.app-body` used by shell CSS only; `data-dock={id}` attributes are unused by anything except CSS/tests.

---

## 9. Motion (framer-motion)

- Version `^11.0.0` (`package.json`). Global `MotionConfig` duration 0.26, ease `[0.22,1,0.36,1]` (`App.tsx:536`).
- View transitions: `AnimatePresence mode="wait"` + `key={view}`, `opacity/y` (`618-624`).
- `AppDock`: `motion.nav` enter/exit `opacity/y/scale`, per-item `scale` transform + `whileHover/whileTap` (`AppDock.tsx:69-86, 139-180`) — magnification is implemented with `transform: scale()` driven by a computed `hoveredIndex`, **not** layout animation.
- `NotificationBell`: popup `opacity/y/scale` 0.18 s (`:116-125`).
- `BootGate`: CSS-only animation in `boot-thought.css` (3 keyframes); JS re-renders the 100 ms tick.
- `TestScreen`: infinite `x: ['-110%','320%']` sweep on `.station-time-fill` (`:121-126`); **no reduced-motion guard in TSX**, only CSS media queries (`device-backdrop.css:13`, `styles.css:387, 1828`).
- `ResultScreen`: spring hero (`:83-88`), `strokeDashoffset` hold ring (`:188-192`), 200 ms `setTimeout` tick (`:30-45`).
- `EmergencyStopOverlay` / GodMode splash: infinite pulse/rotate loops; GodMode is inline styles in `App.tsx:721-751`.

---

## 10. Assets

`tauri/public/backdrops/` — 11 files, exactly the set the context pack lists: `IMG_1590.png` (idle, 672 KB), `IMG_1601…1606.gif` (FAN, DOOR, FRAME, DRAIN, DEFROST, LIGHT; 4.3-5.0 MB each ≈ 29 MB total), `IMG_1607.gif` (Hipot), `IMG_1608.gif` (FAIL), `IMG_1609.gif` (PASS), `IMG_1610.png` (E-stop).

`DeviceBackdrop` maps names 1:1 (`DeviceBackdrop.tsx:4-16`): keys `idle, FAN, DOOR, FRAME, DRAIN, DEFROST, LIGHT, Hipot, pass, fail, estop`. PASS/FAIL auto-revert to `device||idle` after **4500 ms** (`:34-43`). Unknown key falls back to idle (`:47`).
Also `public/logo.png` (watermark, topbar brand, boot logo) and `public/IMG_0854.png` (manual rail image card).

Note: `docs/ui-demo.html` does **not** reference any `IMG_16xx`; its backgrounds are pure CSS gradients (`.hero-bg`, `docs/ui-demo.html:187-196`). The photo/GIF backdrops are an app-side addition, so "match the demo background" means *keep the assets, tune opacity/placement* — there is no demo pixel reference for them.

---

## 11. Gap analysis: current vs `docs/ui-demo.html`

Legend: ✅ parity · ⚠️ partial · ❌ missing/mismatched.

### 11.1 Shell and chrome — ❌

| Demo behaviour | Evidence in demo | Current | Delta to implement |
|---|---|---|---|
| Topbar is an **overlay hidden by default**, revealed with chrome | `.topbar{position:absolute; opacity/transform hidden}`, `.station.show-chrome .topbar` (`ui-demo.html:45-60`) | permanent 58 px flow strip with 9 children (`App.tsx:545-572`, `styles.css:100-106`) | convert to overlay, reduce to brand + chips + spacer; move clock/health/remote/PLC into chips or the station foot; bell becomes fixed top-right |
| Chips centred, only 3 statuses | `.chips{position:absolute;left:50%}` (`64-77`), markup `813-816` | 5-6 pills spread across the bar (`:550-570`) | collapse to `PLC / Hipot / SQL` chips |
| Dock hidden until interaction, auto-hides | `.demo-bar{opacity:0;pointer-events:none}` + `body.chrome-open` (`208-238`) | already hidden (`visible=false`) but shown on **any** `pointerdown` for **3.5 s** (`App.tsx:286-307`) | keep mechanism; align trigger (tap/edge) and hide delay; remove `.app-shell` 72 px reservation so the bar overlays content |
| Dock has goo/liquid indicator + magnification | `.dock-goo` + `filter:url(#goo)` + `dockLiquid` keyframes (`625-637`, `234-237`); pointermove magnification (`1787-1800`) | magnification only (`AppDock.tsx:154-167`); no goo, no liquid gradient | add goo pill + SVG `#goo` filter + liquid background; no framer change needed |
| Dock item set is state/tool driven | `idle/run/electrical/pass/fail`, `manual/admin/boot/history/reprint/logs/estop` (`857-905`) | `home/manual/debug/history/reprint/logs/config` (`AppDock.tsx:21-31`) | decide mapping: `debug`+`home` → `boot`/`idle`; add `estop` demo item only if it must not fire real abort |
| No footer | absent in demo; metadata in `.station-foot` | `.app-footer` with 5 lines (`App.tsx:672-686`) | delete footer; move phase + SQL/PLC state into station chips/foot |

### 11.2 STATION (Home/Test/Result) — ⚠️

Demo single column (`station-main` + `station-foot`, `820-851`). Current: `station-head` (eyebrow/title/chips) + `station-body` grid `1fr / 320px` with `station-side` rail (`station-redesign.css:122-154`); Home puts sequence + unit + recipe in the rail (`HomeScreen.tsx:141-207`), Test puts phase status + instrument cards + stop button (`TestScreen.tsx:152-217`), Result puts hold ring + unit + actions (`ResultScreen.tsx:183-248`).

Deltas:
- Collapse the 320 px rail into the main column (sections stacked below the hero) or a collapsible drawer; delete `grid-template-columns` at `station-redesign.css:128`.
- Add demo primitives not present: `component-strip` (6 chips) and `station-foot` 4-meta row (`ui-demo.html:832-850`). Current equivalents are the whole side rail.
- Home currently renders a **form** (model `<select>` + continue button, `HomeScreen.tsx:82-116`) and barcode input (`117-133`). Demo has no form at all (it is a live-status screen). Decision needed: keep flow (functional requirement) but render it as the demo's centre block.
- `TestScreen` duplicates the timer twice (chip `mm:ss` + `.station-time`, `:77, 115-127`); demo has one `time-progress`.
- `ResultScreen` hold ring is extra vs demo; keep (functional auto-return), style as demo's foot/summary.
- `DeviceBackdrop` inside each station page (`HomeScreen.tsx:54`, `TestScreen.tsx:65`, `ResultScreen.tsx:62`) sits under the dark station surface at 0.24 opacity; demo's `.hero-bg` is a gradient. Verify visually which wins before tuning.

### 11.3 Manual — ⚠️

Demo (`ui-demo.html:908-953`): window chrome (dots/title/close) → `.manual-top` (recipe, voltage, print test, count) → big holdable `.manual-hipot` card → device grid → `.manual-foot` meta/message. Content ends there.

Current (`ManualScreen.tsx:633-1112`): `SplitLayout` dark rail aside → `PageHeader` → topbar (recipe, voltage, **duration input**, 4 status pills) → `manual-deck` (Hipot panel **with 3 form inputs** + badge + 4 metrics, device grid) → then **six extra cards**: batch sequence/all, `DeviceCards` monitoring, "Salidas app → PLC" table, `LiveHardwarePanel`, PLC tag table, `AppVariableMap`, manual label print (`:885-1111`).

Deltas:
- Wrap/limit extra cards: demo shows Hipot panel + device grid + a foot note; everything else must move behind a secondary view (drawer/section) or be removed from the default surface.
- Add window-chrome look if the demo's floating-window metaphor is desired; current is a full-page split.
- Keep `.manual-panel` (keyboard + theme contract) and keep `HoldButton`/`HoldSurface` semantics for "hold to test".
- `manual-redesign.css` styles the removed cards' `.card` children via `.manual-panel .card`; prune selectors only after the JSX moves.

### 11.4 Admin — ✅ mostly

Demo (`ui-demo.html:955-1035`): 252 px rail, 6 branch groups, sticky `.admin-content` with context header. Current `AdminPanel.tsx:19-26` has exactly the 6 groups (Recetas, PLC, Hipot, Impresión, Base de datos, Sistema) over 12 tabs, plus `admin-context` header (`:157-170`) and `admin-view` motion wrapper.
Deltas: confirm the context header is `position:sticky` in `admin-branched.css`; verify branch group open/close matches demo animation; nothing structural.

### 11.5 Boot — ✅

`BootGate` + `boot-thought.css` reproduce the demo's thought line (live clock `clock()` `BootGate.tsx:47-53`, 5 steps `141-181`, progress track `183-188`, summary `253-258`, services grid `260-265`). Differences: demo is a `.boot-layer` with a demo-only close button; app auto-dismisses when `health` turns true (`App.tsx:543`). Keep.
Minor: app's PLC/Hipot steps are hard-coded `pending`/`al operar` (`BootGate.tsx:167-180`) instead of demo's `enlazando`/`listo`.

### 11.6 E-stop — ❌

Demo (`ui-demo.html:759-777`, `1057-1075`): full-screen `.estop-layer` with red radial gradient, full-bleed card, corner "Paro físico" arrow, rotating circular text, giant STOP core, meta line, 2-3 actions.

Current: `DeviceBackdrop estop` (24% opacity background, under content) + optional `.estop-banner` strip; the matching `EmergencyStopOverlay` component exists but is **not rendered**.
Deltas:
1. Render `EmergencyStopOverlay` when `estop.active && !estopCollapsed`, wire `onCollapse={() => setEstopCollapsed(true)}` and pass `connected/raw/inverted/address`. The `.estop-overlay` CSS already exists (`styles.css:1571-1723`) and matches the demo structure.
2. Add the full-screen layer to the z-stack above `.app-body` but below `.boot-gate`? Demo puts it above everything (z 180); boot uses 4000 — decide, and keep `.app-dock` reachable if "allow admin/nav/print/logs" is required. Demo's dock is z 100 < estop 180, so demo actually **blocks** the dock; context pack says allow nav → needs an explicit decision.
3. `.app-estop-locked` / `.estop-locked` rules do not exist. Either define them (dim/disable electrical actions) or delete the classes; the JS guards at `App.tsx:346-360` and Manual's `estopActive` props remain the real enforcement.
4. Never remove `plc_abort`/`hipot_abort` on E-stop edge (`App.tsx:94-101`).

### 11.7 Notifications — ✅

Demo: fixed top-right 38 px circle, badge, 370 px dark panel, item levels. Current `NotificationBell` (44 px in topbar) already does counter + popup + seen-id persistence; needs relocation to fixed top-right once the topbar becomes an overlay, and demo's left dot/level styling.

### 11.8 Backgrounds — ⚠️

`DeviceBackdrop` is correct in mechanism; the mismatch is that the demo has no photo backdrop, and app backdrops render at 24% under dark station surfaces. Tune per-state opacity/placement (`device-backdrop.css`), and make sure E-stop uses `IMG_1610.png` as a full-bleed layer (its current use is only inside `DeviceBackdrop`, behind UI).

---

## 12. Change plan (ordered, smallest risk first)

1. **Shell CSS geometry** (`styles.css:88-94, 100-139, 390-402`): drop `padding-bottom:72px`; turn `.app-topbar` into an absolutely positioned overlay with a `hidden|revealed` state; remove `.app-footer`. Keep class names so media queries at `381-389`, `1554-1567`, `1727-1745` still resolve; update the `body.kb-open .app-footer` rule.
2. **Topbar content** (`App.tsx:545-572`): brand + 3 chips + spacer; move clock/health/remote/PLC into chips; relocate `<NotificationBell>` to a fixed wrapper.
3. **E-stop layer** (`App.tsx:539, 574-586`): render `EmergencyStopOverlay`; keep the banner as the collapsed state; define or delete `app-estop-locked`.
4. **Dock** (`AppDock.tsx`, `styles.css:284-380`): add `.dock-goo` + `#goo` filter + liquid gradients; align item set; keep the show/hide timer API (`visible`, `onMouseEnter/Leave`).
5. **Station full-bleed** (`station-redesign.css:122-154`, the three pages): collapse the side rail into the column; add `component-strip` + `station-foot`; keep huge live value + time track.
6. **Manual surface** (`ManualScreen.tsx:885-1111`, `manual-redesign.css`): gate the six extra cards behind a secondary panel; keep Hipot deck + device grid + foot; preserve `.manual-panel`.
7. **Admin sticky header** (`admin-branched.css`): verify only.
8. **Motion/a11y pass**: centralise `prefers-reduced-motion` in TSX for infinite loops; ensure ≥44 px targets (`styles.css:2404-2412` already sets coarse-pointer min-heights).

Each step compiles independently (`npm run build` = `tsc --noEmit && vite build`).

---

## 13. Risks and hard constraints

- **Do not** remove `.manual-panel` / `.admin-panel` / `.debug-page` ancestors → virtual keyboard silently dies for operators.
- **Do not** change `useDevices` merge semantics → E-stop and PLC readings flicker to null.
- **Do not** touch invoke names/args; 70+ commands are shared with Rust and admin tabs.
- Removing the footer removes the only always-visible `SQL Express` state and estop-unavailable warning; relocate them into chips before deleting (`EquipmentStatus` also lives only there).
- `estop.active` also triggers global abort; a demo "simulate E-stop" dock item must not call `plc_abort` unless intended.
- 29 MB of GIFs in `public/backdrops/` are bundled as-is; bundling cost is unchanged by UI work but avoid `<img>` preload-all hacks.
- `tsc --noEmit` is the only automated gate: no ESLint, no unit/E2E tests in the repo (`package.json` devDependencies).

---

## 14. Open questions

1. Does "full-bleed STATION" mean **one** screen with state variants (demo model) or **three** views with identical chrome (current model)? The router, `step` state and Result auto-return all assume three views.
2. Where do Home's model `<select>` and barcode inputs live in the demo layout, which has no form?
3. Manual: which of the six extra panels are operationally required on the floor (PLC tag table, output map, variable map, live hardware) vs admin-only?
4. Should the E-stop layer trap navigation (demo does, dock is below it) or allow admin/nav/print/logs (context pack says it should)? These conflict; pick one.
5. Delete the three orphan pages (+ `Gauge`/`GaugeZoomModal`/`Confetti`/`UpdateChangelog`) or keep as internal tools? Removing them deletes all `logic_flow_*` callers.
6. `IMG_1610` — context pack says `.png` (present); an earlier note claims the demo uses `.gif` (no such asset, demo references no image). Confirm PNG is canonical.

### What was not explored

- `tauri/src-tauri/**` beyond invoke names; no Rust-side behaviour verified.
- Runtime rendering, actual pixel output, and behaviour at 800×600 / 1280×800 were not tested (read-only brief, no build).
- `docs/ui-demo.html` inspected for structure/CSS only; its demo JS behaviours (state transitions, hold gestures) were read partially (`1290-1800`).
- `LabelEditor`, `DbSetupDialog`, `AdminPanel` tab internals (2.3k lines) were mapped by export/structure, not traced line by line.
- No CSS computed-style verification: stacking/opacity interactions between `Backdrop`, `DeviceBackdrop` and `.station-page` are INFERRED from source order and z-index.
