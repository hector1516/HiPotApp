# HiPotApp v1.4.4 — Retención de botones y progreso Manual

> **Release de banco.** Validar en hardware antes de producción. Watchdog/HIL
> siguen pendientes; `GODMODE` se conserva por decisión del usuario.

## Botones de riesgo

- `ON` de salida PLC: mantener 1.5 s.
- `Probar` dispositivo: mantener 1.5 s.
- `Probar todos en secuencia`: mantener 2 s.
- `Encender todos`: mantener 2 s.
- Relleno visual mientras se mantiene presionado.
- Se cancela al soltar antes de tiempo.
- Funciona con mouse, touch y teclado.

## Manual

- Barra de progreso con dispositivo activo, porcentaje, tiempo restante y
  duración por dispositivo.
- La barra también aplica a `Encender todos`.
- Campo de duración editable: se puede borrar el `20` y escribir otro valor.
- La secuencia se detiene al primer fallo y conserva el mensaje de error.
- Confirmación por lectura del PLC antes de iniciar el conteo.
- Refresco de dispositivos encolado para evitar estados viejos.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.
- Pendiente de validación física: Hipot, Zebra, E-stop, interlocks y arranque.

## Limitaciones

- No liberar a producción hasta cerrar HIL, watchdog y validación física.
- Validar FC1 `DB100.QB0..3 → QB0..3`.
- Validar Hipot 3865 y la impresora Zebra en el equipo real.
