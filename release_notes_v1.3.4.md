# HiPotApp v1.3.4 — Mapeo app ↔ PLC/Hipot y calibración

> **Release de banco.** Watchdog PLC y HIL siguen pendientes. No usar en
> producción hasta completar las pruebas de seguridad.

## Mapeo de variables

- Nueva pestaña **Configuración → Mapeo**.
- Catálogo inicial de 29 variables:
  - Salidas PLC: KM2, KM1, rangos, FAN, LIGHT, FRAME, DOOR, DRAIN, HEATERS.
  - Entradas PLC: paro, NA KM1, NA KM2.
  - Analógicas: IA1–IA4.
  - Hipot: conexión, puerto, baud, estado, tipo, paso, voltaje, corriente,
    duración y PASS.
- Contador de **Total / Enlazadas / Faltantes**.
- Valores actuales visibles en **Live** y **Manual**.
- El mapeo se guarda en `variable_mappings` de SQL Express.
- Al guardar salidas `PLC_Q` también se actualiza el mapa de salidas.

## Calibración

- Se aceptan los cuatro valores de calibración aunque `low_set/high_set`
  no se hayan marcado con “Tomar crudo”.
- Valores nominales S7-1200:
  - IA1 `0–1 A`
  - IA2 `0–10 A`
  - IA3 `0–20 A`
  - IA4 `0–220 V`
  - crudo `0–27648`.
- Guardar calibración ya no rechaza IA1 por “debe capturar punto bajo y alto”.

## PLC

- Soporte `BYTE` para `DB100.IB0–IB3` y `DB100.QB0–QB3`.
- **Cargar DB100** reemplaza las variables viejas WORD por BYTE y conserva
  analógicas INT y ESTOP BOOL.
- Control manual **ON/OFF** por salida lógica y **Todo OFF**.
- Se rechaza energizar con paro de emergencia activo.

## Valores iniciales

- Recetas nuevas/restauradas: `1500 V`, `5 mA`, `10 s`.
- Calibración estándar disponible como nominal editable.

## Verificación

- `npm run build`: pass.
- `cargo test`: 48/48.
- Revisión de código: sin hallazgos críticos.

## Assets

- `HiPotApp_1.3.4_x64-setup.exe`
- `HiPotApp_1.3.4_x64-setup.exe.sig`
- `latest.json`
