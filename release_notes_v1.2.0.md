# HiPotApp v1.2.0 — Hardening de seguridad y operación

> **Release de banco.** El watchdog del PLC sigue pendiente (`docs/PLC-WATCHDOG.md`).
> No usar en producción hasta completar las pruebas HIL.

## Seguridad de ciclo

- **Parar prueba ahora aborta de verdad**: apaga todas las salidas DB100 y envía
  `RESET` al Hipot, en cualquier momento del ciclo.
- `run_test_cycle` corre en un hilo de trabajo: la UI y el botón de paro siguen
  respondiendo durante Hipot y secuencia eléctrica.
- El motor apaga todas las salidas mapeadas y las de reserva en cualquier salida
  (éxito, error, aborto, timeout, paro).
- El Hipot revisa la señal de aborto dentro de su bucle de `TD?`.
- Un ciclo concurrente se rechaza (`TEST_RUNNING` atómico).
- La pantalla de prueba bloquea navegación y atajos; solo permite operar el paro.
- El paro se lee desde la dirección configurada, no desde un bit fijo.

## Datos y comunicación

- **Outbox local**: cada ciclo se guarda en `%APPDATA%\HiPotApp\outbox` aunque
  falle SQL Express.
- `start_execution` devuelve error real; no se inicia un ciclo con `-1`.
- Sincronización local→remota pasa de insert-only a **upsert** y solo marca
  sincronizado después del éxito.
- Migraciones con `schema_migrations`, errores de columnas ya no se silencian.
- Nuevo botón **Respaldar BD** en Admin → Sistema.
- **Un solo poller** `device_snapshot` para PLC, DB100, Hipot, Hipot live y paro.
  Se eliminaron los hooks `usePLC`, `useHipot` y `useEmergencyStop`.
- Escritura de varias salidas en una sola operación DB100.
- Se retiró el comando de SQL arbitrario y se activó CSP.

## Operación y UI

- Live usa los límites reales de la receta, no un rango fijo 0–25 A.
- Live marca datos no disponibles si falla la lectura y conserva la última
  lectura válida con timestamp.
- El resultado BAD muestra la causa concreta del fallo.
- Calibración validada por rango de ingeniería, separación mínima de puntos y
  bloqueo durante ciclo.
- Guardar calibración, mapa de salidas o lógica exige rol administrador y
  secuencia detenida.
- El editor de lógica tiene **simulación local animada** sin PLC/Hipot.
- Mejoras táctiles (48 px), `MotionConfig` global y movimiento coherente con la
  marca.
- Documento `docs/ARCHITECTURE.md` con capas, flujos y reglas.

## Pendiente crítico

- Watchdog/heartbeat real en PLC.
- Pruebas HIL: paro, red, cierre de PC, salidas atascadas, calibración real.
- Separar `AdminPanel.tsx` y `main.rs` en módulos por dominio en una siguiente
  iteración.

## Assets

- `HiPotApp_1.2.0_x64-setup.exe`
- `HiPotApp_1.2.0_x64-setup.exe.sig`
- `latest.json`
