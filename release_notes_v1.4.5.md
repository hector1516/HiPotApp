# HiPotApp v1.4.5 — Etiqueta manual e impresión en secuencia

> **Release de banco.** Validar en hardware antes de producción. Watchdog/HIL
> siguen pendientes; `GODMODE` se conserva por decisión del usuario.

## Etiqueta en Manual

- Nuevo botón **Imprimir etiqueta**.
- Campos nuevos: **Serie** y **Lote / batch**.
- Usa los datos actuales de la prueba:
  - modelo de la receta;
  - voltaje;
  - valores por componente;
  - duración;
  - estado PASS / FAIL;
  - fecha y hora.
- Si falta un dato, el campo se imprime **en blanco**; la etiqueta sí se imprime.
- Después de imprimir muestra qué campos quedaron en blanco.
- Usa la plantilla predeterminada y la impresora configurada en Admin.
- Registro en Logs, categoría `PRINT`, acción `manual_label`.

## Secuencia manual

- Al terminar una secuencia completa, intenta imprimir la etiqueta
  automáticamente.
- Si la secuencia se cancela o falla, no imprime.
- Si faltan datos, imprime con campos en blanco.
- Al terminar la prueba manual se apagan salida, rango y voltaje, como ya
  ocurre en el modo automático.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.
- Pendiente de validación física: Hipot, Zebra, E-stop, interlocks y arranque.

## Assets

- `HiPotApp_1.4.5_x64-setup.exe`
- `HiPotApp_1.4.5_x64-setup.exe.sig`
- `latest.json`

## Limitaciones

- No liberar a producción hasta cerrar HIL, watchdog y validación física.
- Validar FC1 `DB100.QB0..3 → QB0..3`.
- Validar Hipot 3865 y la impresora Zebra en el equipo real.
