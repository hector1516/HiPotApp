# HiPotApp v1.4.6 — Pantalla Hipot y apagado automático

> **Release de banco.** Validar en hardware antes de producción. Watchdog/HIL
> siguen pendientes; `GODMODE` se conserva por decisión del usuario.

## Nueva pantalla Hipot

- Acceso desde el botón **Hipot** en la barra superior.
- Valor de voltaje en grande, tomado del `TD?` real del 3865.
- Corriente en mA debajo.
- Estado grande:
  - `PASS` en verde.
  - `FAIL` / `HI-LMT` / `LO-LMT` / `OTP` en rojo.
  - `RAMP`, `DWELL`, `DELAY` mientras mide.
- Lectura cada 500 ms durante la prueba.
- `Iniciar Hipot` con retención de 2 s.
- `Detener`.
- `Imprimir resultado`.

## Etiqueta Hipot

- Al terminar en PASS intenta imprimir automáticamente una vez.
- La etiqueta contiene:
  - `HIPOT TEST`
  - `PASS`
  - voltaje en V
  - corriente en mA
  - fecha y hora
- Si el resultado no es PASS, no imprime.
- Si falla la impresora, el PASS permanece visible y se muestra el error.

## Diagnóstico en la pantalla Hipot

Mismos botones que Configuración → Hipot:

- `Probar Hipot`
- `Cerrar puerto`
- `Probar Zebra`
- Comandos rápidos: `*IDN?`, `TD?`, `LF?`, `ST?`, `TEST`, `RESET`
- Campo de comando y botón `Enviar`
- Respuesta JSON visible

## Apagado

- Manual individual: apaga salida, rango y voltaje al terminar.
- Secuencia manual: apaga todo al terminar, fallar o cancelar.
- Automático:
  - apaga todo si el Hipot falla antes de la fase eléctrica;
  - apaga todo al finalizar la secuencia eléctrica;
  - apaga todo en aborto, error o timeout;
  - registra `PLC / cycle_off` si el apagado falla.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.
- Pendiente de validación física: Hipot, Zebra, E-stop, interlocks y arranque.

## Assets

- `HiPotApp_1.4.6_x64-setup.exe`
- `HiPotApp_1.4.6_x64-setup.exe.sig`
- `latest.json`

## Limitaciones

- No liberar a producción hasta cerrar HIL, watchdog y validación física.
- Validar FC1 `DB100.QB0..3 → QB0..3`.
- Validar Hipot 3865 y la impresora Zebra en el equipo real.
