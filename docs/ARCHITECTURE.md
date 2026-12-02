# Arquitectura de HiPotApp

> Estado: v1.4.0. Este documento es el mapa de responsabilidades.
> El PLC S7-1200 es un puente de E/S; la secuencia vive en la PC.
> Release de banco: watchdog PLC real y pruebas HIL siguen pendientes.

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
  No sincroniza `users`, `configurations` ni `label_templates` (sin estrategia de conflicto).
- `schema_migrations` registra la versión 1.
- **Respaldar BD** en Admin → Sistema → `db_backup`.

## Limitaciones conocidas (v1.4.0)

### GODMODE

- `GODMODE` es un bypass local de la UI (Ctrl+Shift+K) y del backend cuando un
  comando recibe `user = "GODMODE"`.
- Los comandos sensibles que la UI llama sin `user` usan la sesión admin abierta
  por `auth_login`; si se entra por GODMODE sin `auth_login`, esos comandos
  pueden denegarse hasta que se inicie sesión admin o se envíe `user`.
- TODO: mover la marca GODMODE a una sesión backend explícita y pasarla en
  todas las llamadas de `AdminPanel.tsx`.

### Dirección FC1 DB100 → Q

- La dirección aprobada para el PLC puente es: la app escribe la orden en
  `DB100` y el FC1 del PLC traduce esa orden a las salidas físicas `Q`.
- No se debe escribir `Q` directo desde la app como camino principal. El mapa
  `output_map.rs` describe la correspondencia lógica, no una segunda ruta de
  escritura.
- TODO: validar FC1 con PLC real/HIL y documentar el handshake completo.

### Auto-update

- El updater de Tauri sigue activo y puede reiniciar la app.
- TODO: bloquear la instalación mientras `test_running` o `cycleActive` estén
  activos. Requiere cambio en la capa UI/updater; no se implementa en backend.

### Credenciales

- `get_config`, `config_export` y las respuestas admin redactan
  `sql_password`, `db_local_password` y `password_hash`.
- No hay credenciales SQL por defecto: usuario vacío usa Windows Auth. Si se
  configura un usuario SQL, la contraseña es obligatoria.

## Pendiente

- Watchdog PLC real (`docs/PLC-WATCHDOG.md`).
- Pruebas HIL.
- Separar `AdminPanel.tsx` y `main.rs` en módulos por dominio.
- Sustituir los modales manuales restantes por un `Modal` compartido con focus trap.
