# HiPotApp v1.3.2 — Escáner, Hipot y variables DB100

> **Release de banco.** El watchdog del PLC sigue pendiente
> (`docs/PLC-WATCHDOG.md`). No usar en producción hasta completar las pruebas HIL.

## Escáner en pantalla principal

- `Enter`, `NumpadEnter` o código 13 confirman el código escaneado.
- Enter equivale al botón **OK**.
- Se usa el valor actual del campo, no el estado anterior de React.
- Probado: serie `ON6004267826` + Enter avanzó a `Escanea tu batch para iniciar`.

## Hipot 3865

- La preparación del archivo temporal ahora busca memorias `1950–2000`
  (antes solo `1998–2000`).
- Si falla, el error incluye el último comando `FN` y su respuesta.
- Diagnóstico de la captura: los logs muestran `TD?` con `NAK`.
  Eso significa que el Hipot rechaza comandos; revise menú/local, `PLC Remote`,
  acceso a memoria y espacio de archivos en el equipo.

## Variables PLC

- Nuevo botón **Cargar DB100** en Configuración → PLC.
- Crea variables del PLC puente:
  - `DB100_IB0_IB1`, `DB100_IB2_IB3`
  - `DB100_QB0_QB1`, `DB100_QB2_QB3`
  - `DB100_IW100/102/104/106`
  - `DB100_ESTOP`
- Se omiten las que ya existan por nombre.
- Los tags viejos que respondan `CPU: item not available` deben borrarse o
  reemplazarse por los de DB100.

## Verificación

- `npm run build`: pass.
- `cargo test`: 48/48.
- Prueba de navegador: Enter en escáner avanza al paso Batch.

## Assets

- `HiPotApp_1.3.2_x64-setup.exe`
- `HiPotApp_1.3.2_x64-setup.exe.sig`
- `latest.json`
