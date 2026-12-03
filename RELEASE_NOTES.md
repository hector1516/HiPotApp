# HiPotApp v1.4.7 — Diagnóstico Hipot y etiqueta default

> **Release de banco.** Validar en hardware antes de producción. Watchdog/HIL
> siguen pendientes; `GODMODE` se conserva por decisión del usuario.

## Hipot

- Iniciar Hipot con clic normal.
- Avisos de Hipot deshabilitado, sin receta, sin conexión o paro activo.
- Botón `Diagnóstico de inicio` con `*IDN?`, `TD?`, `ST?`, `LF?` y `prepare`.
- Mensajes de fase: preparando, preparado, TEST enviado, esperando TD?.
- Pantalla grande con PASS verde / FAIL rojo e impresión automática en PASS.

## Etiqueta de prueba

- Usa la plantilla default de Configuración → Etiquetas.
- Reimpresión y etiqueta manual usan la misma plantilla.
- Campos faltantes salen en blanco.

## Manual

- Cuadrícula compacta para mostrar los 6 dispositivos en una sola pantalla.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.
- Pendiente de validación física de Hipot, Zebra e interlocks.

## Limitaciones

- No liberar a producción hasta cerrar HIL, watchdog y validación física.
- Validar FC1 `DB100.QB0..3 → QB0..3`.
- Validar Hipot 3865 y la impresora Zebra en el equipo real.
