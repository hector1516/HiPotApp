# HiPotApp v1.3.6 — Lecturas analógicas fuera de rango

> **Release de banco.** Watchdog PLC y HIL siguen pendientes.

## Corrección

- Si el crudo analógico está fuera de `0–27648`, la app ya no calcula un valor
  de ingeniería falso.
- Ejemplo reportado: IA1 = `65469` con dispositivo apagado. Antes podía
  interpretarse como corriente; ahora se muestra sin lectura válida.
- Se mantiene la migración de `configurations.config_value` a `NVARCHAR(MAX)`
  introducida en v1.3.5.

## Comportamiento

- Dispositivo apagado o entrada sin señal: `—` / sin lectura.
- Señal dentro de rango con calibración válida: valor real en Live.
- Calibración nominal S7-1200: `0–27648`.

## Verificación

- `npm run build`: pass.
- `cargo test`: 49/49.

## Assets

- `HiPotApp_1.3.6_x64-setup.exe`
- `HiPotApp_1.3.6_x64-setup.exe.sig`
- `latest.json`
