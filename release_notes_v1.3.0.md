# HiPotApp v1.3.0 — Paneles de instrumentos en Live

> **Release de banco.** El watchdog del PLC sigue pendiente
> (`docs/PLC-WATCHDOG.md`). No usar en producción hasta completar las pruebas HIL.

## Instrumentos en Live

- Nueva vista **Instrumentos** en Live, con selector **Instrumentos / Lecturas**.
- **Hipot 3865**: conexión serial, puerto/baud, estado `TD?`, paso ACW,
  voltaje, corriente, tiempo y resultado PASS/FAIL/ABORT.
- **PLC S7-1200**: conexión DB100, salidas `Q0.0–Q1.7`, IP/rack/slot y
  estado de enlace.
- Una instancia de cada panel por vista; los IDs del SVG no se duplican.
- Diseño responsivo verificado en 1920×1080, 1366×768 y 1280×800 táctil.

## Seguridad de datos

- Sin lectura = `N/D` o `—`; nunca se inventa un cero.
- Offline no muestra PASS ni voltaje.
- El indicador de alta tensión solo enciende con enlace y estado
  `RAMP`/`DWELL`/`DELAY`.
- PASS, FAIL, ABORT, READY y UNKNOWN apagan el HV por contrato del panel.
- Los botones TEST/RESET del Hipot no se animan como pulsados por la app.

## Límites conocidos

- Modo CPU, LEDs, tiempo de ciclo y diagnóstico del PLC siguen en `N/D`:
  requieren integrar SZL en el backend.
- Serial, firmware y calibración del Hipot se muestran `—` hasta consultar
  `*IDN?` y publicarlo en `device_snapshot`.
- El estado del Hipot durante un ciclo aún no se publica en el snapshot;
  el panel usa el último `TD?` disponible.

## Verificación

- `npm run build`: pass.
- `cargo test`: 48/48.
- Revisión visual local en 1920×1080, 1366×768 y 1280×800 sin overflow horizontal.

## Assets

- `HiPotApp_1.3.0_x64-setup.exe`
- `HiPotApp_1.3.0_x64-setup.exe.sig`
- `latest.json`
