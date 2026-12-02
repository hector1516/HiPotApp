# HiPotApp v1.4.3 — Pruebas por lote, Hipot y salidas

> **Release de banco.** Validar en hardware antes de producción. Watchdog/HIL
> siguen pendientes; `GODMODE` se conserva por decisión del usuario.

## Manual y recetas

- Prueba secuencial de todos los componentes con contador total en reversa.
- Prueba de todos los dispositivos al mismo tiempo durante la duración
  configurada, con rango 20 A.
- Botón para detener el lote y apagar todas las salidas.
- Valor esperado por receta en cada componente y comparación
  `DENTRO` / `FUERA` / `N/D`.
- En “todos a la vez” solo el canal de 20 A tiene lectura válida.

## Salidas manuales

- Confirmación por lectura del PLC después de `ON`/`OFF`.
- El botón queda bloqueado hasta confirmar el estado.
- Error visible si el PLC no confirma.
- Refresco de dispositivos encolado para no perder actualizaciones.

## Hipot manual

- Reconocer estados terminales `HI-LMT`, `LO-LMT`, `OTP`, `CONT-F`,
  `OUT-ERROR`, `Abort`, etc.
- Consulta `TD?` directa durante la prueba.
- `ST?` con manejo de error para no usar un paso viejo.
- Pendiente de validación física.

## Impresora Zebra

- Corregido `print` de Windows con nombres que contienen espacios.
- Timeout Ethernet y mensajes de error detallados.
- Logs de impresión en categoría `PRINT`.
- Pendiente de validación física.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.

## Limitaciones

- No liberar a producción hasta cerrar HIL, watchdog y validación física.
- Validar FC1 `DB100.QB0..3 → QB0..3` en el PLC.
- Validar Hipot 3865 en modo remoto, seguridad y memoria.
