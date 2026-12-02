# HiPotApp v1.4.0 — Tarjetas de dispositivo

> **Release de banco.** Watchdog PLC y HIL siguen pendientes. No publicar a
> producción hasta cerrar esos TODOs.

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

## Seguridad y datos (v1.4.0)

- Sin contraseña SQL hardcodeada por defecto; usuario vacío = Windows Auth.
- `get_config`, exportación y respuestas admin redactan contraseñas/hashes.
- Comandos destructivos exigen admin o sesión admin; GODMODE sigue como bypass.
- `insert_id` usa `OUTPUT INSERTED.id`/`SCOPE_IDENTITY()` en el mismo batch.
- Transacciones con `XACT_ABORT ON`.
- `app_logs.detail`, `value_sent` y `value_received` pasan a `NVARCHAR(MAX)`.
- Sync ya no copia usuarios, configuraciones ni plantillas sin estrategia de
  conflicto.
- `open_external` solo acepta HTTPS sin metacaracteres.

## Verificación

- `cargo test --locked`: 58/58.
- `npm run build`: pass.
- CI: `npm ci` + `cargo test --locked` antes de construir/publicar.

## Assets

- `HiPotApp_1.4.0_x64-setup.exe`
- `HiPotApp_1.4.0_x64-setup.exe.sig`
- `latest.json`

## Limitaciones

- GODMODE sin sesión backend: ver `docs/ARCHITECTURE.md`.
- Auto-update no se bloquea durante ciclo activo; TODO en UI/updater.
- Dirección FC1 `DB100 → Q` pendiente de validar en HIL.
- Watchdog PLC real pendiente.
