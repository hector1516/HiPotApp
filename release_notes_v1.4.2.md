# HiPotApp v1.4.2 — Arranque guiado y SQL remoto opcional

> **Release de banco.** Watchdog/heartbeat PLC y HIL siguen pendientes.
> `GODMODE` se conserva por decisión del usuario. No liberar a producción hasta
> cerrar esos TODOs y validar el hardware.

## Pantalla de arranque

- Nueva pantalla `BootGate` a pantalla completa mientras la BD local no responde.
- Logo de la app como marca de agua grande.
- Marca, título y subtítulo con el mismo lenguaje visual de HiPotApp.
- Tiempo de arranque en vivo.
- Pasos visibles:
  - aplicación;
  - servicio SQL Express;
  - instancia local y base `HiPotDB`;
  - esquema/migración;
  - servidor remoto opcional;
  - SQL Browser opcional.
- Estado de servicios Windows vía `sc.exe`: en ejecución, detenido, no encontrado,
  iniciando, etc.
- Botones `Configurar SQL` y `Reintentar`.
- Reintento automático cada 5 s si la conexión local falla.
- Si la BD local está lista, la app continúa aunque el servidor remoto no exista.

## SQL remoto opcional

- `sql_server` vacío por defecto: la app inicia directamente en modo local.
- Si hay servidor remoto configurado, se prueba la conexión con timeout de 3 s.
- La prueba corre en segundo plano y nunca bloquea el arranque ni la UI.
- Si falla, la app queda en **modo local** y sigue operativa.
- Indicador en la barra superior: `Remoto`, `Remoto…` o `Local`.
- El sync automático solo se ejecuta si la prueba remota está online.
- Admin → Base de datos remota:
  - campo marcado como opcional;
  - texto de ayuda para dejar vacío y usar solo modo local;
  - botón **Probar remoto**;
  - al guardar la configuración remota se vuelve a probar la conexión.

## Backend

- Nuevo comando `boot_status` con tiempo de arranque, estado de BD local,
  servicio SQL Express, SQL Browser y remoto.
- Nuevo comando `remote_probe` con timeout de conexión de 3 s.
- `app_health` incluye el estado remoto cacheado.
- El sync periódico verifica el remoto antes de intentar sincronizar.
- Credenciales SQL siguen inyectándose desde el almacenamiento local; la UI no
  recibe la contraseña real.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.
- Validación de tag/versiones: pendiente al publicar.
- Pendiente de prueba real: SQL detenido, arranque lento, remoto offline,
  remoto online y reinicio de PC.

## Assets

- `HiPotApp_1.4.2_x64-setup.exe`
- `HiPotApp_1.4.2_x64-setup.exe.sig`
- `latest.json`

## Limitaciones conocidas

- FC1 actual copia `Q → DB100`; falta `DB100 → Q` en el PLC para que la app
  pueda mandar las salidas físicas. Validar en HIL.
- Hipot nuevo puede responder NAK en `TD?`/`FN/FSA`; validar modo, seguridad y
  memoria en hardware real.
- Sin watchdog/heartbeat PLC ni HIL completo.
- No se validó el servicio SQL/red remota real ni el arranque tras reinicio.
