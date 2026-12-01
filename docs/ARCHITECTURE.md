# Arquitectura de HiPotApp

> Estado: v1.2.0 en desarrollo. Este documento es el mapa de responsabilidades.
> El PLC S7-1200 es un puente de E/S; la secuencia vive en la PC.

## Capas

| Capa | Ubicación | Responsabilidad |
|---|---|---|
| UI operador | `tauri/src/App.tsx`, `pages/HomeScreen.tsx`, `TestScreen.tsx`, `ResultScreen.tsx` | Flujo de unidad, bloqueo de navegación durante ciclo, resultado visible |
| UI monitoreo | `pages/LiveScreen.tsx`, `components/Gauge*.tsx` | Instrumentos, DB100, Hipot, lectura ampliada |
| UI lógica | `pages/LogicScreen.tsx`, `logic_flow.rs` | Vista animada, simulación, borrador/publicación |
| UI admin | `pages/AdminPanel.tsx` | Recetas, PLC, calibración, salidas, BD, logs, usuarios |
| Estado de dispositivos | `hooks/useDevices.tsx` | **Un solo poller** PLC/Hipot/DB100 para toda la app |
| Seguridad de ejecución | `runtime.rs` | Aborto compartido, paro de emergencia, flag de ciclo |
| Motor de ciclo | `pc_engine.rs` | Secuencia eléctrica, calibración, voltaje, componentes, salida segura |
| Integración Hipot | `hipot/mod.rs` | Protocolo serial 3865, aborto/RESET |
| PLC puente | `plc/mod.rs` | DB100, lectura/escritura de bits, S7 |
| Calibración | `calibration.rs` | Dos puntos, rangos, validación |
| Mapa de salidas | `output_map.rs` | Salida lógica ↔ Q física |
| Flujo lógico | `logic_flow.rs` | Validación, versiones, componentes/tiempos |
| Datos | `db/*` | SQL Express, migraciones, sync, outbox local |
| Comandos Tauri | `main.rs` | Adaptadores; no debe contener lógica de secuencia nueva |

## Flujos críticos

### Ciclo
1. UI bloquea navegación (`cycleActive`).
2. `run_test_cycle` limpia aborto y marca `TEST_RUNNING`.
3. Hipot se ejecuta con chequeo de `runtime::is_requested()`.
4. Si Hipot falla/aborta, no se energiza la parte eléctrica.
5. Motor PC ejecuta voltaje + componentes; wrapper `run_electrical` apaga todas las salidas en cualquier salida.
6. Resultado se guarda en BD y además en `%APPDATA%\HiPotApp\outbox` (evidencia local).

### Aborto
- Botón **Parar prueba** → `plc_abort` + `hipot_abort`.
- `plc_abort` apaga todas las salidas mapeadas + defaults y pide `RESET` al Hipot.
- `runtime::request()` activa el flag; Hipot y motor lo consultan.
- Paro eléctrico sigue siendo la protección primaria.

## Reglas de seguridad

- Ninguna salida debe quedar activa si el ciclo termina por error, aborto o timeout.
- El PLC debe tener watchdog/ heartbeat; sin él no hay release de producción.
- La receta decide qué componentes se prueban; el flujo solo ordena/tiempos.
- Guardar calibración, mapa o lógica requiere rol admin y secuencia detenida.

## Estado de dispositivos

`hooks/useDevices.tsx` llama una sola vez a `device_snapshot` cada 1.5 s.
Devuelve PLC, DB100 crudo, Hipot, Hipot live, paro y `test_running`.
Las pantallas no deben crear timers propios de PLC/Hipot.

## Persistencia

- SQL Express es la fuente principal.
- `outbox` guarda cada ciclo en JSON aunque falle SQL.
- `sync_pending` hace upsert por tabla y solo marca sincronizado después del éxito.
- `schema_migrations` registra la versión 1.
- **Respaldar BD** en Admin → Sistema → `db_backup`.

## Pendiente

- Watchdog PLC real (`docs/PLC-WATCHDOG.md`).
- Pruebas HIL.
- Separar `AdminPanel.tsx` y `main.rs` en módulos por dominio.
- Sustituir los modales manuales restantes por un `Modal` compartido con focus trap.
