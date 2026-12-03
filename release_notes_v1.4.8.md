# HiPotApp v1.4.8 — Hipot nuevo y tarjetas Manual

> **Release de banco.** Validar en hardware antes de producción. Watchdog/HIL
> siguen pendientes; `GODMODE` se conserva por decisión del usuario.

## Hipot 3865

- Corregido el error:
  `no se pudo preparar el archivo temporal HIPOTAPP ... LF?: NAK del Hipot`.
- Si el 3865 rechaza `LF n?` al consultar memoria, la app intenta crear/cargar
  `HIPOTAPP` en bloques seguros antes de rendirse.
- Se conserva el diagnóstico de inicio:
  `*IDN?`, `TD?`, `ST?`, `LF?` y `hipot_prepare`.
- `Iniciar Hipot` usa clic normal y muestra cada fase.

## Etiquetas

- `Probar impresión` usa la plantilla **default** de Configuración → Etiquetas.
- Reimpresión y etiqueta manual usan la misma plantilla.
- Los campos faltantes salen en blanco.

## Manual

- Cada tarjeta de dispositivo es ahora una superficie de retención completa.
- Al mantener presionada la tarjeta, el relleno sube desde abajo como líquido.
- No hay que buscar un botón aparte: el gauge y la tarjeta son el botón.
- Se mantiene la cuadrícula compacta para los 6 dispositivos.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.
- Pendiente de validación física: Hipot, Zebra, E-stop, interlocks y arranque.

## Assets

- `HiPotApp_1.4.8_x64-setup.exe`
- `HiPotApp_1.4.8_x64-setup.exe.sig`
- `latest.json`

## Limitaciones

- No liberar a producción hasta cerrar HIL, watchdog y validación física.
- Validar FC1 `DB100.QB0..3 → QB0..3`.
- Validar Hipot 3865 y la impresora Zebra en el equipo real.
