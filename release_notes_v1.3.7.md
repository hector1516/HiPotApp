# HiPotApp v1.3.7 — Salidas físicas Q y Hipot por dispositivo

> **Release de banco.** Watchdog PLC y HIL siguen pendientes.

## Causa de salidas que no encendían

El PDF del PLC muestra que FC1 solo hace:

```text
DB100.QB0 := QB0
```

Es decir, copia la salida física **hacia** DB100, pero no copia DB100
**hacia** QB0. La app escribía DB100.QB y la salida física nunca cambiaba.

v1.3.7 escribe también el área física `Q` después de DB100. Así funciona con
el programa puente actual. Si el PLC se corrige para copiar DB100.QB a QB,
ambos valores coinciden.

## Manual

- Hipot por dispositivo:
  - selector de dispositivo;
  - iniciar/detener/consultar;
  - último resultado Hipot por dispositivo (estado, V, mA, s, hora).
- El Hipot se aplica a la unidad completa; el resultado se asocia al
  dispositivo seleccionado.
- Tarjeta de componente usa salidas Q y lee IA1/IA2/IA3.
- Tabla de salidas ON/OFF y Todo OFF.

## Analógicas

- Crudo fuera de `0–27648` ya no genera valor falso.
- Equipo apagado se muestra sin lectura.

## Verificación

- `npm run build`: pass.
- `cargo test`: 49/49.

## Assets

- `HiPotApp_1.3.7_x64-setup.exe`
- `HiPotApp_1.3.7_x64-setup.exe.sig`
- `latest.json`
