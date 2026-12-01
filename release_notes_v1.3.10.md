# HiPotApp v1.3.10 — Comandos manuales Hipot y salida Q

> **Release de banco.** Watchdog PLC y HIL siguen pendientes.

## Hipot manual

La pantalla **Manual → Hipot 3865** usa los comandos reales del 3865:

- **Voltaje Hipot (V)**, **Corriente (mA)** y **Tiempo (s)** se envían al
  preparar el paso:
  `ADD ACW,<V>,<mA>,...,<tiempo>` + `SS 1`.
- **Iniciar Hipot** → preparación + `TEST`.
- **Detener** → `RESET`.
- **Consultar estado** → `TD?`; si el Hipot responde NAK por no tener prueba
  activa, prueba `*IDN?` y muestra `IDLE`.
- Último resultado Hipot por dispositivo.

## Salida Q

- La app escribe DB100.QB y también intenta Q física.
- Si el PLC rechaza Q directa, ya no aborta toda la operación: DB100 queda
  escrito y el mensaje indica que FC1 debe copiar `DB100.QB` a `QB`.
- Para control físico permanente, FC1 debe incluir:
  `"QB0" := "DB100".QB0;` y QB1–QB3.

## Verificación

- `npm run build`: pass.
- `cargo test`: 49/49.

## Assets

- `HiPotApp_1.3.10_x64-setup.exe`
- `HiPotApp_1.3.10_x64-setup.exe.sig`
- `latest.json`
