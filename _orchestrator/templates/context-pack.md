# Context Pack: HiPotApp UI Redesign to Demo Style

## Project Overview
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`
- **Branch**: `main`
- **Tech Stack**: React 18 + TypeScript + Tauri 2 + Rust (backend)
- **Target**: Migrate current Tauri app to match `docs/ui-demo.html` visual design
- **Demo Reference**: `docs/ui-demo.html` (97KB HTML with full STATION, Manual, Admin, Boot, E-stop, Debug, backgrounds)

## Current State (as of 2026-12-09)
> **Stack verificado**: Tauri 2 + React 18.3 + TypeScript 5.5 + Rust (rusqlite, s7,
> serialport, odbc-api). `docs/01-arquitectura.md` describe el diseño original
> FastAPI + Python: legacy. No hay Vitest/Playwright/ESLint; única verificación
> es `npm run build` (`tsc --noEmit && vite build`).
- **Build**: Passes (`npm run build` in `tauri/`)
- **Partially Migrated**:
  - Home, Test, Result → `station-page` with `DeviceBackdrop`
  - Manual → `manual-panel` with `DeviceBackdrop`
  - Admin → Branched Menu (6 categories)
  - BootGate → Thought Line style
  - DebugScreen → Complete with hardware codes
  - DeviceBackdrop → Backgrounds for idle, devices, PASS/FAIL, E-stop
  - E-stop → Full-screen `IMG_1610.png` background, texts gray, electrical actions blocked
  - BootGate → Thought Line (live clock, step chain)
  - DebugScreen → Complete with hardware test codes
  - Dock → Bottom bar with magnification, tooltips
  - NotificationBell → Counter + log popup
  - `DeviceBackdrop` component → backgrounds for idle, devices, PASS/FAIL, E-stop
  - `IMG_1610.png` → E-stop background
- **Not Yet Demo-Style**:
  - Topbar still present with old buttons
  - Footer still present
  - Dock visible by default (not hidden until touch)
  - No full-bleed STATION
  - Manual has extra sections (PLC tags, mapping, labels)
  - BootGate still shows as overlay
  - E-stop uses gray texts but keeps some structure
  - No hidden dock (appears on touch)
  - Admin still has some old tabs
  - Manual has extra panels

## Demo Reference (`docs/ui-demo.html`)
Key features to replicate:
- **STATION full-bleed**: Home, Test, Result as single screen
- **Hidden dock**: Appears only on touch/click, macOS magnification, liquid animation
- **Backgrounds**: `IMG_1590.png` idle, device GIFs during test, PASS/FAIL GIFs
- **Boot**: Thought Line with live clock, step chain, folds to summary
- **Manual**: Full-screen dark, Hipot panel, device grid, PLC/Hipot/print below
- **Admin**: Branched Menu (6 categories), sticky context header
- **Boot**: Thought Line (live clock, step chain, summary)
- **E-stop**: Full-screen `IMG_1610.png`, short text, no popup, recognize button
- **Backgrounds**: `IMG_1590.png` idle, device GIFs, PASS/FAIL, Hipot, E-stop `IMG_1610.png`
- **Dock**: Hidden until touch, macOS magnification, liquid bg, tooltips
- **Notifications**: Bell with counter + log popup
- **E-stop**: Blocks electrical, allows admin/nav/print/logs

## Assets (copied to `tauri/public/backdrops/`)
- `IMG_1590.png` (idle base)
- `IMG_1601.gif` (FAN) ... `IMG_1606.gif` (LIGHT)
- `IMG_1607.gif` (Hipot)
- `IMG_1608.gif` (FAIL)
- `IMG_1609.gif` (PASS)
- `IMG_1610.png` (E-stop background)

## Key Files to Modify
- `tauri/src/App.tsx` — Shell, routing, dock, E-stop, backdrop
- `tauri/src/pages/HomeScreen.tsx` — Home STATION
- `tauri/src/pages/TestScreen.tsx` — Test STATION
- `tauri/src/pages/ResultScreen.tsx` — Result STATION
- `tauri/src/pages/ManualScreen.tsx` — Manual full-screen
- `tauri/src/pages/AdminPanel.tsx` — Admin Branched Menu
- `tauri/src/components/BootGate.tsx` — Thought Line
- `tauri/src/components/EmergencyStopOverlay.tsx` — E-stop full-screen
- `tauri/src/components/DeviceBackdrop.tsx` — Backgrounds
- `tauri/src/components/AppDock.tsx` — Hidden dock
- `tauri/src/components/NotificationBell.tsx` — Bell + log popup
- `tauri/src/components/NotificationBell.tsx` — Bell + log popup
- `tauri/src/components/NotificationBell.tsx` — Bell + log popup
- `tauri/src/styles.css` — Global tokens, shell, dock, E-stop, backgrounds
- `tauri/src/device-backdrop.css` — Background component styles
- `tauri/public/backdrops/` — 11 asset files

## Constraints
- **Touch-first**: 1280×800 minimum, 800×600 tablet
- **No topbar**: Only brand + clock + status + bell
- **Dock hidden**: Appears on touch, macOS magnification, liquid bg
- **E-stop**: Full-screen `IMG_1610.png`, blocks electrical, allows admin/nav/print
- **Boot**: Thought Line, folds to summary
- **Backgrounds**: `IMG_1590.png` idle, device GIFs, PASS/FAIL GIFs
- **Admin**: Branched Menu (6 categories), sticky context
- **Manual**: Full-screen, Hipot panel, device grid, PLC/Hipot/print below
- **Boot**: Thought Line, live clock, step chain, folds to summary
- **Backgrounds**: `IMG_1590.png` idle, device GIFs, PASS/FAIL, Hipot, E-stop
- **Dock**: Hidden until touch, macOS magnification, liquid bg, tooltips
- **No topbar buttons**: Only brand, clock, status, bell
- **Touch targets**: ≥44px
- **`prefers-reduced-motion`**: Disable animations
- **Preserve**: `manual-panel` and `admin-panel` classes for keyboard logic

## Acceptance Criteria
1. `npm run build` passes
2. Home/Test/Result → full-bleed STATION with `DeviceBackdrop`
2. Dock hidden until touch, macOS magnification, liquid animation
3. Backgrounds change by device/state (idle, device, PASS, FAIL, Hipot, E-stop)
3. Boot → Thought Line with live clock, step chain, summary fold
4. Manual → full-screen dark, Hipot panel, device grid, PLC/Hipot/print
5. Admin → Branched Menu (6 categories), sticky context header
6. E-stop → full-screen `IMG_1610.png`, short text, recognize button, blocks electrical
7. `prefers-reduced-motion` respected
7. `npm run build` passes
8. Touch targets ≥44px, 1280×800 and 800×600 tested
9. `manual-panel` and `admin-panel` classes preserved
10. `npm run tauri build` produces working `.exe`

## Forbidden
- Deleting `manual-panel` / `admin-panel` classes
- Breaking `useDevices` hook or `device_snapshot` polling
- Removing `plc_abort` / `hipot_abort` on E-stop
- Changing Tauri invoke signatures
- Hardcoding secrets
- Committing `contras.txt` or credentials

## Test/Build Commands
```bash
cd tauri && npm run build
cd tauri && npm run tauri build
```