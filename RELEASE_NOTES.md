# HiPotApp v1.4.5 — Etiqueta manual e impresión en secuencia

> **Release de banco.** Validar en hardware antes de producción. Watchdog/HIL
> siguen pendientes; `GODMODE` se conserva por decisión del usuario.

## Etiqueta manual

- Botón `Imprimir etiqueta`.
- Campos `Serie` y `Lote / batch`.
- Imprime modelo, voltaje, valores, duración, estado, fecha y hora.
- Los datos faltantes salen en blanco; no bloquean la impresión.
- Indica qué campos quedaron vacíos.
- La secuencia imprime automáticamente al terminar correctamente.

## Apagado

- La prueba manual apaga salida, rango y voltaje al terminar.
- La secuencia apaga todo al finalizar o si se cancela.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.
- Pendiente de validación física de Hipot, Zebra e interlocks.

## Limitaciones

- No liberar a producción hasta cerrar HIL, watchdog y validación física.
- Validar FC1 `DB100.QB0..3 → QB0..3`.
- Validar Hipot 3865 y la impresora Zebra en el equipo real.
