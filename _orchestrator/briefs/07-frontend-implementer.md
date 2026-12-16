# Agent 7: Frontend Implementer
- **Model**: `opencode-go/kimi-k2.7-code`
- **Permission**: write (tauri/src only)
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`
- **Branch**: `main`
- **Context Pack**: `_orchestrator/templates/context-pack.md`

## Skills (load before first action)
- **Base**: `using-superpowers`, `verification-before-completion`
- **Role**: `impeccable`, `apple-design`, `unslop`, `writing-plans`, `executing-plans`, `test-driven-development`, `systematic-debugging`
- `frontend-design` is **not installed** on this machine (see `skills-lock.json`). Use `impeccable` + `unslop` + `apple-design` for design craft. Report this substitution; do not skip the design work.
- Name the skills you loaded at the top of your report.

## Task
Implement all frontend changes for demo-style UI. Work in `tauri/src/`.

## Responsibilities
Implement in phases:

### Phase 1: Shell & Dock
- `App.tsx`: Remove topbar buttons, keep brand/clock/status/bell
- `App.tsx`: Add hidden dock (`AppDock`) with magnification, liquid bg
- `App.tsx`: Dock items: Inicio, Manual, Debug, Historial, Reimprimir, Logs, Configurar
- `AppDock.tsx`: Hidden until touch, macOS magnification, liquid bg, tooltips
- `NotificationBell.tsx`: Counter + log popup
- `styles.css`: Dock styles, hidden dock, magnification, liquid bg
- Remove topbar buttons (Manual, Hipot, Live, Lógica, Configurar)

### Phase 2: STATION Full-Bleed
- `HomeScreen.tsx`: Full-screen, `DeviceBackdrop`, large values, steps rail
- `TestScreen.tsx`: Full-screen, large live values, `DeviceBackdrop` by device
- `ResultScreen.tsx`: Full-screen, PASS/FAIL giant, `DeviceBackdrop` PASS/FAIL
- `App.tsx`: Apply `DeviceBackdrop` to STATION views
- `DeviceBackdrop.tsx`: Opacity, `prefers-reduced-motion`, precaching
- `device-backdrop.css`: Opacity, cover, transitions

### Phase 3: Manual
- `ManualScreen.tsx`: Full-screen dark, Hipot panel, device grid
- Remove PLC tags, mapping, labels tabs (keep PLC/Hipot/print)
- `manual-redesign.css`: Dark industrial, compact

### Phase 4: Admin
- `AdminPanel.tsx`: Branched Menu (6 categories), sticky context header
- `admin-branched.css`: Rail, branch lines, active branch, sticky context

### Phase 5: Boot, E-stop, Notifications
- `BootGate.tsx`: Thought Line (live clock, step chain, summary fold)
- `EmergencyStopOverlay.tsx`: Full-screen `IMG_1610.png`, short text, recognize button
- `App.tsx`: E-stop blocks electrical, allows admin/nav/print
- `NotificationBell.tsx`: Counter + log popup
- `styles.css`: E-stop full-screen, gray texts, recognize button

### Phase 6: Backgrounds & Motion
- `DeviceBackdrop.tsx`: All states (idle, devices, PASS, FAIL, Hipot, E-stop)
- `App.tsx`: Background changes by device/state
- `TestScreen.tsx`: Background by active device
- `ResultScreen.tsx`: PASS/FAIL backgrounds
- `ManualScreen.tsx`: Background by device/Hipot/result
- `prefers-reduced-motion` respected
- Precaching active + next

### Phase 7: QA
- `npm run build` passes
- `npm run tauri build` produces `.exe`
- Touch targets ≥44px
- `manual-panel` / `admin-panel` classes preserved
- `prefers-reduced-motion` respected
- Touch targets ≥44px

## Files in Scope
- `tauri/src/App.tsx`
- `tauri/src/pages/HomeScreen.tsx`
- `tauri/src/pages/TestScreen.tsx`
- `tauri/src/pages/ResultScreen.tsx`
- `tauri/src/pages/ManualScreen.tsx`
- `tauri/src/pages/AdminPanel.tsx`
- `tauri/src/components/BootGate.tsx`
- `tauri/src/components/EmergencyStopOverlay.tsx`
- `tauri/src/components/DeviceBackdrop.tsx`
- `tauri/src/components/AppDock.tsx`
- `tauri/src/components/NotificationBell.tsx`
- `tauri/src/components/NotificationBell.tsx`
- `tauri/src/components/NotificationBell.tsx`
- `tauri/src/styles.css`
- `tauri/src/device-backdrop.css`
- `tauri/src/debug.css`
- `tauri/src/pages/manual-redesign.css`
- `tauri/src/pages/admin-branched.css`
- `tauri/src/components/AppDock.tsx`
- `tauri/src/components/BootGate.tsx`
- `tauri/src/components/EmergencyStopOverlay.tsx`
- `tauri/src/components/DeviceBackdrop.tsx`
- `tauri/src/components/NotificationBell.tsx`

## Forbidden Actions
- Breaking `manual-panel` / `admin-panel` classes
- Changing Tauri invoke signatures
- Removing `plc_abort` / `hipot_abort` on E-stop
- Hardcoding secrets
- Committing credentials

## Test/Build Command
```bash
cd tauri && npm run build
cd tauri && npm run tauri build
```

## Expected Output
- All phases implemented
- `npm run build` passes
- `npm run tauri build` produces `.exe`

## Acceptance Criteria
- All phases complete
- Build passes
- Tauri build produces working `.exe`
- Visual match to demo