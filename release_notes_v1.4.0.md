# HiPotApp v1.4.0 — Tarjetas de dispositivo

> **Release de banco.** Watchdog PLC y HIL siguen pendientes.

## Tarjetas integradas

- 7 tarjetas SVG del entregable de diseño:
  - FAN `Q0.5`
  - LIGHT `Q0.6`
  - FRAME `Q0.7`
  - DOOR `Q1.0`
  - DRAIN `Q1.1`
  - DEFROST/HEATERS `Q2.0`
  - TOTAL
- Componentes React `DeviceCard`, `DeviceGrid` y wrappers por dispositivo.
- Una instancia por dispositivo; IDs propios por tarjeta.

## Dónde se ven

- **Manual**: las tarjetas son lo primero que aparece, antes de Hipot y
  variables PLC. Muestran valor, rango, último valor, duración y estado.
- **Live**: grid de tarjetas al inicio de Instrumentos.
- **Automático**:
  - fase Hipot: panel Hipot 3865 animado con valores;
  - fase eléctrica: grid de tarjetas de dispositivos con los valores de la
    prueba.

## Datos

- Valores reales de PLC/analógicas.
- Sin dato: `N/D` o `—`; nunca cero falso.
- Estado APAGADO / PROBANDO / PASS / FALLO / SIN LECTURA.
- TOTAL suma los componentes activos.

## Verificación

- `npm run build`: pass.
- `cargo test`: 49/49.
- Prueba de navegador: 7 tarjetas, sin overflow horizontal.

## Assets

- `HiPotApp_1.4.0_x64-setup.exe`
- `HiPotApp_1.4.0_x64-setup.exe.sig`
- `latest.json`
