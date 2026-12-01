# HiPotApp v1.3.11 — Prueba 110 V sin Hipot

> **Release de banco.** Watchdog PLC y HIL siguen pendientes.

## Receta de prueba

- Nuevo botón **Crear prueba 110 V** en Recetas.
  - Modelo `TEST-110`.
  - 110 V.
  - Todos los componentes: FAN, DOOR, FRAME, DRAIN, DEFROST, LIGHT.
  - Rangos amplios `0.01–50 A` para prueba de activación.
  - TOTAL `0.01–50 A`.
  - **Sin Hipot**: voltaje/corriente Hipot en NULL.

## Secuencia

- El ciclo omite Hipot si la receta no tiene voltaje/corriente/tiempo Hipot.
- La prueba eléctrica continúa y evalúa los componentes.
- Voltaje esperado para tolerancia ahora es el voltaje real de la receta:
  110, 120, 208, 220 o 240 V.
- Se agregó 110 V a los selectores de receta y manual.
- Se mantiene Q0.0 KM2 para 110/120 y Q0.1 KM1 para 208/220/240.

## PLC

- La app escribe DB100 y también intenta Q física.
- Si Q directa no está disponible, no aborta; DB100 queda escrito.
- FC1 debe copiar `DB100.QB` a `QB` para salida física permanente.

## Verificación

- `npm run build`: pass.
- `cargo test`: 49/49.

## Assets

- `HiPotApp_1.3.11_x64-setup.exe`
- `HiPotApp_1.3.11_x64-setup.exe.sig`
- `latest.json`
