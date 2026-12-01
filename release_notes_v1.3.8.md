# HiPotApp v1.3.8 — Manual: tiempo, último valor e Hipot por dispositivo

> **Release de banco.** Watchdog PLC y HIL siguen pendientes.

## Manual

- Botón **Probar** de cada dispositivo:
  - duración configurable, por defecto **20 s**;
  - cuenta regresiva visible;
  - enciende contacto/rango/salida;
  - lee el canal analógico durante la prueba;
  - apaga todo al terminar;
  - guarda **último valor, hora, duración y RAW** por dispositivo.
- Hipot manual por dispositivo:
  - campos editables de voltaje, corriente y tiempo;
  - último resultado por dispositivo (estado, V, mA, s, hora).
- El Hipot se aplica a la unidad completa; el resultado se asocia al
  dispositivo seleccionado.

## Salida Q

- Si el PLC rechaza escribir el área Q, el error ahora indica:
  `DB100 escrito, pero la salida Qx.x no está disponible`.
- Causa: el FC1 del PLC solo copia `QB0 → DB100.QB0`. Para control físico
  permanente agregue en FC1:
  `"QB0" := "DB100".QB0;` y lo mismo para QB1–QB3.
- La app intenta escribir Q física directamente; si el PLC no lo permite,
  muestra el error en lugar de fallar en silencio.

## Analógicas

- Crudo fuera de `0–27648` se descarta.
- Equipo apagado se muestra sin lectura.

## Verificación

- `npm run build`: pass.
- `cargo test`: 49/49.

## Assets

- `HiPotApp_1.3.8_x64-setup.exe`
- `HiPotApp_1.3.8_x64-setup.exe.sig`
- `latest.json`
