# HiPotApp v1.4.8 — Hipot nuevo y tarjetas Manual

> **Release de banco.** Validar en hardware antes de producción. Watchdog/HIL
> siguen pendientes; `GODMODE` se conserva por decisión del usuario.

## Hipot

- Intento alternativo de crear/cargar `HIPOTAPP` cuando el 3865 responde NAK
  a `LF n?`.
- Diagnóstico de inicio con `*IDN?`, `TD?`, `ST?`, `LF?` y `prepare`.
- Iniciar Hipot con clic normal y mensajes de fase.

## Etiquetas

- La prueba de impresión usa la plantilla default de configuración.
- Reimpresión y etiqueta manual usan la misma plantilla.

## Manual

- La tarjeta completa del dispositivo es el botón de retención.
- El relleno sube como líquido mientras se mantiene presionada.
- Cuadrícula compacta para los 6 dispositivos.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.
- Pendiente de validación física.

## Limitaciones

- No liberar a producción hasta cerrar HIL, watchdog y validación física.
- Validar FC1 `DB100.QB0..3 → QB0..3`.
- Validar Hipot 3865 y la impresora Zebra en el equipo real.
