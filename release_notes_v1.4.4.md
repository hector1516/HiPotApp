# HiPotApp v1.4.4 — Retención de botones y progreso Manual

> **Release de banco.** Validar en hardware antes de producción. Watchdog/HIL
> siguen pendientes; `GODMODE` se conserva por decisión del usuario.

## Botones de riesgo

- Los botones peligrosos de Manual ahora exigen **mantener presionado**:
  - `ON` de salida PLC: 1.5 s.
  - `Probar` dispositivo: 1.5 s.
  - `Probar todos en secuencia`: 2 s.
  - `Encender todos`: 2 s.
- Mientras se mantiene presionado, el botón se rellena de color.
- Si se suelta antes, se cancela.
- Funciona con mouse, touch y teclado (Espacio/Enter mantenido).
- Se eliminaron los popups de confirmación de esas acciones.

## Progreso de pruebas por lote

- Barra de progreso durante la secuencia.
- Muestra dispositivo activo, porcentaje, tiempo restante y duración por
  dispositivo.
- La misma barra aparece en `Encender todos`, indicando rango 20 A.
- Actualización cada 250 ms.

## Correcciones en Manual

- El campo de duración ya permite borrar el `20` completo y escribir otro valor.
- Se normaliza entre 1 y 3600 s al salir del campo.
- La secuencia se detiene al primer fallo; ya no borra el error con el apagado.
- Antes de arrancar el conteo se confirma por lectura que la salida quedó
  encendida.
- Si el PLC no confirma, muestra el dispositivo y el valor intentado.
- El refresco de dispositivos encola actualizaciones para no dejar estados
  viejos.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.
- Pendiente: Hipot físico, impresora física, paro de emergencia, interlocks,
  arranque con SQL detenido y reinicio de PC.

## Assets

- `HiPotApp_1.4.4_x64-setup.exe`
- `HiPotApp_1.4.4_x64-setup.exe.sig`
- `latest.json`

## Limitaciones conocidas

- No liberar a producción hasta cerrar HIL, watchdog y validación física.
- Validar FC1 `DB100.QB0..3 → QB0..3` en el PLC.
- Validar el Hipot 3865 en modo remoto, seguridad y memoria.
- Validar la Zebra por IP o por nombre Windows.
