# HiPotApp v1.4.6 — Pantalla Hipot y apagado automático

> **Release de banco.** Validar en hardware antes de producción. Watchdog/HIL
> siguen pendientes; `GODMODE` se conserva por decisión del usuario.

## Pantalla Hipot

- Valor real de voltaje en grande y corriente en mA.
- PASS verde, FAIL rojo, estados de proceso visibles.
- Lectura directa del `TD?` cada 500 ms.
- Inicio con retención de 2 s, detener y imprimir resultado.
- Botones de diagnóstico iguales a Configuración → Hipot.
- Al terminar en PASS imprime automáticamente una etiqueta con V y mA.

## Apagado

- Manual individual y secuencia apagan todas las salidas al terminar.
- Automático apaga al final, en fallo de Hipot, aborto, error o timeout.
- Si falla el apagado, se registra `PLC / cycle_off`.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.
- Pendiente de validación física de Hipot, Zebra e interlocks.

## Limitaciones

- No liberar a producción hasta cerrar HIL, watchdog y validación física.
- Validar FC1 `DB100.QB0..3 → QB0..3`.
- Validar Hipot 3865 y la impresora Zebra en el equipo real.
