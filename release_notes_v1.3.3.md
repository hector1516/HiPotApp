# HiPotApp v1.3.3 — Hipot nuevo, variables en Manual y Zebra Ethernet

> **Release de banco.** Watchdog PLC y HIL siguen pendientes. No usar en
> producción hasta completar las pruebas de seguridad.

## Hipot 3865 nuevo

- La app intenta crear `HIPOTAPP` en memorias `1950–2000` y `1–10`.
- Si `FN` falla, prueba `FL + FN` y luego `FSA`.
- El error incluye el último comando y respuesta del Hipot.
- Un Hipot sin recetas no requiere archivos creados a mano: la app prepara
  el archivo temporal y el paso ACW.

## Modo Manual

- Nueva tabla **Variables PLC configuradas** con:
  - Nombre, DB, offset, tipo.
  - Estado `En línea` / `Sin lectura`.
  - Valor real y error por variable.
- Se actualiza automáticamente cada 5 s.

## Impresora Zebra ZT231

- Configuración nueva en **Etiquetas**:
  - IP, puerto y nombre Windows.
  - Guardar impresora.
  - Probar impresión.
- Para ZPL directo usar puerto `9100`.
- Si la ZT231 está en emulación PDF, cambiar a ZPL.

## Mapa PLC confirmado

- PDF `HIPOT PLC 2` confirma FC1/OB1/DB100:
  - `IB0–IB3 → DBB0–DBB3`
  - `QB0–QB3 → DBB4–DBB7`
  - `AIW0–AIW3 → DBW8/10/12/14`
- Diagrama de tablero confirma:
  - IA1 = A2 0–1 A
  - IA2 = A3 0–10 A
  - IA3 = A4 0–20 A
  - IA4 = A1 0–220 V
- `docs/PLC-PC-IO-MAP.md` actualizado.

## Verificación

- `npm run build`: pass.
- `cargo test`: 48/48.

## Assets

- `HiPotApp_1.3.3_x64-setup.exe`
- `HiPotApp_1.3.3_x64-setup.exe.sig`
- `latest.json`
