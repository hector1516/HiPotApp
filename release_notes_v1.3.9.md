# HiPotApp v1.3.9 — Estado Hipot sin prueba activa

> **Release de banco.** Watchdog PLC y HIL siguen pendientes.

## Corrección

- Un Hipot nuevo sin archivo/prueba puede responder **NAK** a `TD?`.
- La app ahora intenta `*IDN?`:
  - si `*IDN?` responde, el puerto está bien y el estado se muestra como
    **IDLE / Sin prueba activa**;
  - si `*IDN?` tampoco responde, sí se reporta desconectado.
- Ya no se marca el Hipot como “sin conexión” solo porque `TD?` devuelva NAK.

## Manual

- Se mantiene la duración de prueba configurable (20 s por defecto).
- Cuenta regresiva y último valor por dispositivo.
- Hipot con voltaje, corriente y tiempo editables.
- Último resultado Hipot por dispositivo.

## Salidas Q

- Si el PLC rechaza Q, el error indica que DB100 sí se escribió y que FC1
  debe copiar `DB100.QB` a `QB`.

## Verificación

- `npm run build`: pass.
- `cargo test`: 49/49.

## Assets

- `HiPotApp_1.3.9_x64-setup.exe`
- `HiPotApp_1.3.9_x64-setup.exe.sig`
- `latest.json`
