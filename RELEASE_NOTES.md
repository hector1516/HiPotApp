# HiPotApp v1.4.2 — Arranque guiado y SQL remoto opcional

> **Release de banco.** Watchdog/heartbeat PLC y HIL siguen pendientes.
> `GODMODE` se conserva por decisión del usuario. No liberar a producción hasta
> cerrar esos TODOs y validar el hardware.

## Pantalla de arranque

- Nueva pantalla `BootGate` a pantalla completa mientras la BD local no responde.
- Logo de la app como marca de agua grande.
- Marca, título y subtítulo con el mismo lenguaje visual de HiPotApp.
- Tiempo de arranque en vivo.
- Pasos visibles: aplicación, servicio SQL Express, instancia local y base
  `HiPotDB`, esquema/migración, servidor remoto opcional y SQL Browser opcional.
- Estado de servicios Windows vía `sc.exe`.
- Botones `Configurar SQL` y `Reintentar`, con reintento automático cada 5 s.
- Si la BD local está lista, la app continúa aunque el servidor remoto no exista.

## SQL remoto opcional

- `sql_server` vacío por defecto: modo local directo.
- Prueba de conexión con timeout de 3 s, en segundo plano.
- Si falla, indicador `Local` y la app sigue operativa.
- Indicador superior: `Remoto`, `Remoto…` o `Local`.
- El sync automático solo corre si el remoto está online.
- Admin permite probar el remoto y muestra que el campo es opcional.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.
- Pendiente de prueba real: SQL detenido, arranque lento, remoto offline,
  remoto online y reinicio de PC.

## Limitaciones conocidas

- FC1 actual copia `Q → DB100`; falta `DB100 → Q` en el PLC. Validar en HIL.
- Hipot nuevo puede responder NAK en `TD?`/`FN/FSA`; validar en hardware real.
- Sin watchdog/heartbeat PLC ni HIL completo.
- No se validó el servicio SQL/red remota real ni el arranque tras reinicio.
