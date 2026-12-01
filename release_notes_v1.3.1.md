# HiPotApp v1.3.1 — Correcciones de recetas, Hipot manual y PLC

> **Release de banco.** El watchdog del PLC sigue pendiente
> (`docs/PLC-WATCHDOG.md`). No usar en producción hasta completar las pruebas HIL.

## Recetas / Hipot

- Corregido el guardado de recetas: `update_recipe` recibía `type_` y Tauri
  esperaba `type`. Ahora guarda voltaje, corriente y tiempo Hipot.
- Los campos numéricos de receta abren **teclado numérico** en el panel táctil.
- Corregido el teclado virtual en campos `type="number"`.
- Valores comunes editables:
  - `1500 V · 5 mA · 10 s` — predeterminado en receta nueva.
  - `1000 V · 3 mA · 5 s`.
  - `500 V · 1 mA · 3 s`.
- Validación Hipot: `1–5000 V`, `0.01–20 mA`, tiempo máximo `3600 s`.
- MIN/MAX de componentes y TOTAL también usan teclado numérico.

## Hardware manual

- Tarjeta visible **Hipot 3865** en el área principal de Manual:
  iniciar, detener, consultar estado, valores de receta, puerto y última respuesta.
- Corregido el estado Hipot enviado al panel de lectura directa.
- Eliminado el error `DB1001 no disponible` cuando el PLC es puente DB100:
  no se consulta DB1001 y se muestran las analógicas IA1–IA4.

## Variables PLC

- Lectura por renglón ahora informa `online`, `error` y valor real.
- Nueva columna **Online** y detalle del error de lectura.
- Aviso cuando ninguna variable responde.
- Campo de escritura con teclado numérico.

## Calibración

- Botón **Valores estándar S7-1200**:
  crudo `0–27648`; ingeniería `0–1 A`, `0–10 A`, `0–20 A`, `0–220 V`.
- Los canales siguen requiriendo captura real de dos puntos para validarse.

## Verificación

- `npm run build`: pass.
- `cargo test`: 48/48.
- Prueba de receta: `update_recipe` recibió `type`, `hipotVoltage: 110`,
  `hipotCurrentMax: 10`, `hipotTime: 10`.
- Manual con PLC puente: sin error DB1001 y sin llamada a `plc_read_results`.

## Assets

- `HiPotApp_1.3.1_x64-setup.exe`
- `HiPotApp_1.3.1_x64-setup.exe.sig`
- `latest.json`
