# HiPotApp v1.4.7 — Diagnóstico Hipot y etiqueta default

> **Release de banco.** Validar en hardware antes de producción. Watchdog/HIL
> siguen pendientes; `GODMODE` se conserva por decisión del usuario.

## Hipot

- `Iniciar Hipot` ahora es clic normal, no retención de 2 s.
- Ya no se deshabilita por un estado de conexión cacheado.
- Muestra avisos si Hipot está deshabilitado, sin receta, sin conexión o con
  paro de emergencia.
- Nuevo botón **Diagnóstico de inicio**:
  - lee configuración;
  - ejecuta `*IDN?`, `TD?`, `ST?`, `LF?`;
  - ejecuta `hipot_prepare` con V, mA y tiempo actuales;
  - muestra cada respuesta/error.
- `Iniciar Hipot` informa las fases:
  - preparando;
  - paso preparado;
  - TEST enviado;
  - esperando `TD?`.
- La pantalla conserva el valor grande, PASS verde / FAIL rojo, impresión
  automática en PASS y los comandos de diagnóstico.

## Etiqueta de prueba

- `Probar impresión` usa la plantilla marcada como **default** en
  Configuración → Etiquetas.
- Si no hay plantilla default, usa la plantilla interna de respaldo.
- La reimpresión y la etiqueta manual usan la misma plantilla default.
- Los campos faltantes siguen saliendo en blanco.

## Manual

- Los dispositivos se acomodan en una cuadrícula compacta.
- Se redujo el gauge y el padding para que los 6 dispositivos quepan mejor en
  una sola pantalla.
- La cuadrícula es adaptable a pantallas pequeñas.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.
- Pendiente de validación física: Hipot, Zebra, E-stop, interlocks y arranque.

## Assets

- `HiPotApp_1.4.7_x64-setup.exe`
- `HiPotApp_1.4.7_x64-setup.exe.sig`
- `latest.json`

## Limitaciones

- No liberar a producción hasta cerrar HIL, watchdog y validación física.
- Validar FC1 `DB100.QB0..3 → QB0..3`.
- Validar Hipot 3865 y la impresora Zebra en el equipo real.
