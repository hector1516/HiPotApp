# HiPotApp v1.4.1 — Estandarización UI y correcciones de seguridad

> **Release de banco.** Watchdog/heartbeat PLC y HIL siguen pendientes.
> `GODMODE` se conserva por decisión del usuario.

## UI / navegación

- Escala única de botones: `btn` 48 px, `sm` 44 px, `lg` 56 px, `icon` 44 px.
- Topbar, alarma de paro, switch Live y tabs Admin a 44 px mínimo.
- **Volver** unificado: `PageHeader` con slot de retroceso; Manual, Live y Lógica
  lo muestran arriba del contenido, no enterrado en el riel.
- Admin usa `← Volver` consistente.
- Eliminado “Salir de edición” duplicado en Lógica.
- Acciones del riel sticky al fondo.
- Manual: `Todo OFF` neutro; `ON` ámbar con confirmación.
- Teclado virtual: cerrar en neutro, no rojo.
- Reimprimir: un solo cierre; sin botón duplicado.
- Configurar: acciones alineadas a la derecha.
- Actualización/changelog usan `.btn` reales.

## Seguridad y operación

- Aborto/E-stop: se limpia el latch al iniciar un ciclo con paro liberado.
- Hipot: chequeo de aborto antes de `TEST`; PASS solo con progreso real.
- Telemetría Hipot durante la prueba.
- Salidas: interlocks KM1/KM2 y un solo rango; orden rango→carga y carga→rango.
- Escrituras Q con warning si el PLC rechaza Q física.
- Hipot omitido ya no se registra como PASS falso.
- DB100: `config_value`/logs largos y migraciones más seguras.
- Credenciales SQL redactadas; auth de comandos sensibles; GODMODE intacto.
- Sync ya no pisa usuarios/configuración; CI ejecuta tests.

## Recetas

- `TEST-110`: 110 V, todos los componentes, sin Hipot.
- Receta sin Hipot permitida explícitamente para banco.
- `hipot_skipped` visible como **OMITIDO**, no PASS.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.
- Validación de release: OK.

## Assets

- `HiPotApp_1.4.1_x64-setup.exe`
- `HiPotApp_1.4.1_x64-setup.exe.sig`
- `latest.json`
