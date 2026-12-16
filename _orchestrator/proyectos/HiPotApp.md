# HiPotApp — Proyecto

## Estado actual (2026-12-09)
**Fase**: Rediseño completo a Demo Style — En verificación final
**Branch**: `main`
**Build**: `npm run build` ✓ | `npm run tauri build` ✓ (produce .exe funcional)

## Resumen ejecutivo
App Tauri 2 (React 18 + TypeScript + Rust) para testing de rigidez dieléctrica (Hipot). Migración total desde UI legacy a diseño visual definido en `docs/ui-demo.html` (97KB, referencia completa con STATION, Manual, Admin, Boot, E-stop, Debug, backgrounds).

## Arquitectura

### Frontend (tauri/src/)
```
App.tsx                 # Shell, routing, E-stop, Dock, DeviceBackdrop
main.tsx                # Entry point
pages/
  HomeScreen.tsx        # STATION Home (full-bleed)
  TestScreen.tsx        # STATION Test (full-bleed)
  ResultScreen.tsx      # STATION Result (full-bleed)
  ManualScreen.tsx      # Manual full-screen dark
  AdminPanel.tsx        # Admin Branched Menu (6 cats)
components/
  BootGate.tsx          # Thought Line (live clock, step chain, fold)
  EmergencyStopOverlay.tsx  # E-stop full-screen IMG_1610.png
  DeviceBackdrop.tsx    # Backgrounds por estado/dispositivo
  AppDock.tsx           # Hidden dock, magnification, liquid glass
  NotificationBell.tsx  # Bell + counter + log popup
styles.css              # Global tokens, shell, reduced-motion
device-backdrop.css     # Background component styles
```

### Backend (tauri/src-tauri/)
- Rust commands: `device_snapshot` polling, `plc_abort`, `hipot_abort`, `print_report`
- SQLite: test results, device configs, user sessions
- Tauri invoke signatures: **inalteradas**

### Assets (tauri/public/backdrops/)
| Archivo | Uso |
|---------|-----|
| IMG_1590.png | Idle base |
| IMG_1601-1606.gif | Device animations (FAN, HEATER, LIGHT...) |
| IMG_1607.gif | Hipot test |
| IMG_1608.gif | FAIL |
| IMG_1609.gif | PASS |
| IMG_1610.png | E-stop background |

## Key Files (modificados en rediseño)
1. `App.tsx` — Shell integration completo
2. `HomeScreen.tsx` / `TestScreen.tsx` / `ResultScreen.tsx` — STATION pages
3. `ManualScreen.tsx` — Manual full-screen
4. `AdminPanel.tsx` — Branched Menu
5. `BootGate.tsx` — Thought Line
6. `EmergencyStopOverlay.tsx` — E-stop
7. `DeviceBackdrop.tsx` + `device-backdrop.css` — Background system
8. `AppDock.tsx` — Hidden dock
9. `NotificationBell.tsx` — Notifications
10. `styles.css` — Global design tokens

## Constraints críticos
- **Touch-first**: 1280×800 min, 800×600 tablet
- **No topbar**: Solo brand + clock + status + bell
- **Dock hidden**: Aparece en touch, macOS magnification, liquid bg
- **E-stop**: Full-screen IMG_1610.png, bloquea eléctrico, permite admin/nav/print/logs
- **Boot**: Thought Line inline, live clock, step chain, fold summary
- **Backgrounds**: Cambio dinámico por device/state
- **Admin**: Branched Menu 6 categorías, sticky context header
- **Manual**: Full-screen dark, Hipot panel, device grid, PLC/Hipot/print tabs
- **Touch targets**: ≥44px
- **Reduced motion**: `prefers-reduced-motion` respetado
- **Preservar**: `manual-panel` y `admin-panel` classes para keyboard logic

## Acceptance Criteria
- [x] `npm run build` passes
- [x] Home/Test/Result → full-bleed STATION con DeviceBackdrop
- [ ] Dock hidden hasta touch, magnification, liquid animation
- [ ] Backgrounds cambian por device/state (idle, device, PASS, FAIL, Hipot, E-stop)
- [ ] Boot → Thought Line con live clock, step chain, summary fold
- [ ] Manual → full-screen dark, Hipot panel, device grid, PLC/Hipot/print
- [ ] Admin → Branched Menu (6 cats), sticky context header
- [ ] E-stop → full-screen IMG_1610.png, texto corto, recognize button, bloquea eléctrico
- [ ] `prefers-reduced-motion` respetado
- [ ] Touch targets ≥44px en 1280×800 y 800×600
- [ ] Clases `manual-panel` / `admin-panel` preservadas
- [ ] `npm run tauri build` produce .exe funcional

## Riesgos abiertos
1. Topbar/Footer legacy aún presentes — eliminación pendiente
2. Dock visible por defecto — hidden implementation pendiente
3. Manual tiene panels extra (PLC tags, mapping, labels) — limpieza pendiente
4. BootGate como overlay — refactor a Thought Line inline pendiente
5. E-stop textos grises con estructura residual — limpieza visual pendiente
6. Admin tabs legacy — migración completa a Branched Menu pendiente
7. Testing físico en dispositivos touch pendiente

## Próximos pasos
1. Completar items pendientes listados arriba
2. Testing visual frame-a-frame contra `docs/ui-demo.html`
3. Testing en device real (1280×800 y 800×600)
4. Commit final + tag release
5. Deploy a entorno staging