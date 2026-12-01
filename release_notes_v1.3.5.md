# HiPotApp v1.3.5 — Guardado de calibración y control manual

> **Release de banco.** Watchdog PLC y HIL siguen pendientes.

## Corrección crítica

- La columna `configurations.config_value` era `NVARCHAR(500)` y truncaba el
  JSON de calibración/mapa de salidas:
  `SQL Server: String or binary data would be truncated`.
- Migración automática a `NVARCHAR(MAX)` al iniciar.
- La calibración ya se puede guardar y Live recibe los valores.

## Calibración

- Se aceptan cuatro valores completos aunque no se haya pulsado
  “Tomar crudo actual”.
- Valores nominales S7-1200: IA1 0–1 A, IA2 0–10 A, IA3 0–20 A,
  IA4 0–220 V; crudo 0–27648.
- Después de guardar, `PLC conectado` y los canales dejan de mostrar
  “sin calibrar”.

## Manual

- La tarjeta de componente ahora usa el PLC puente:
  - selecciona KM2/KM1 según voltaje;
  - selecciona rango 1 A / 10 A / 20 A;
  - enciende la salida del componente;
  - lee IA1/IA2/IA3;
  - apaga al terminar.
- Ya no usa DB1001.
- La tabla **Salidas app → PLC** sigue permitiendo ON/OFF manual y Todo OFF.

## Verificación

- `npm run build`: pass.
- `cargo test`: 48/48.

## Assets

- `HiPotApp_1.3.5_x64-setup.exe`
- `HiPotApp_1.3.5_x64-setup.exe.sig`
- `latest.json`
