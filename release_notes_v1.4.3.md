# HiPotApp v1.4.3 — Pruebas por lote, Hipot y salidas

> **Release de banco.** Validar en hardware antes de producción. Watchdog/HIL
> siguen pendientes; `GODMODE` se conserva por decisión del usuario.

## Manual: pruebas por lote

- Botón **Probar todos en secuencia**: enciende un componente a la vez con la
  duración configurada (20 s por defecto).
- Contador total en reversa: componentes habilitados × duración.
- Contador individual por componente.
- Botón **Detener secuencia** y apagado total de salidas.
- Botón **Encender todos**: enciende todas las salidas al mismo tiempo durante
  la duración configurada, usando rango 20 A.
- En el modo “todos a la vez”, solo el dispositivo del canal de 20 A tiene
  lectura válida; el resto se muestra como `N/D` / `SIN LECTURA`.
- Confirmación antes de energizar y bloqueo durante la prueba.
- Si se activa el paro de emergencia, se cancelan las salidas.

## Valor esperado por receta

- Cada componente muestra su rango esperado de la receta (`MIN–MAX`).
- El valor medido se compara en el momento:
  - `DENTRO`
  - `FUERA`
  - `N/D` si no hay lectura.
- Aplica a prueba individual, secuencial y todos a la vez.

## Salidas manuales

- Después de `ON`/`OFF`, la app lee `plc_io_status` hasta confirmar el estado.
- El botón no se rehabilita hasta recibir confirmación.
- Si el PLC no confirma, muestra el dispositivo, dirección y valor intentado.
- El refresco de dispositivos ya no descarta una actualización manual cuando
  hay un snapshot periódico en curso; se encola el siguiente.
- Se conserva el aviso de FC1 si la salida física Q no acepta la escritura.

## Hipot manual

- La espera de resultado ahora reconoce todos los estados terminales:
  `PASS`, `HI-LMT`, `LO-LMT`, `OTP`, `CONT-F`, `OUT-ERROR`, `Abort`, etc.
- Ya no espera hasta timeout cuando el equipo reporta un fallo.
- La consulta durante la prueba usa `TD?` directo, sin caer a `*IDN?` y ocultar
  un NAK real.
- `ST?` ya no se ignora si falla; evita seleccionar un paso viejo.
- Pendiente de validación física con el 3865.

## Impresora Zebra

- Corregido el comando Windows para nombres con espacios (`Zebra ZT231`).
- Timeout de conexión Ethernet de 3 s y de escritura de 5 s.
- Mensajes de error con IP/puerto o código de Windows.
- Registro en Logs, categoría `PRINT`.
- Admin muestra si imprimirá por red o por impresora Windows.
- Pendiente de validación con la impresora física; en el equipo de desarrollo
  solo existe `Microsoft Print to PDF`.

## Verificación

- `npm run build`: pass.
- `cargo test`: 58/58.
- Pendiente: Hipot físico, impresora física, paro de emergencia, interlocks,
  arranque con SQL detenido y reinicio de PC.

## Assets

- `HiPotApp_1.4.3_x64-setup.exe`
- `HiPotApp_1.4.3_x64-setup.exe.sig`
- `latest.json`

## Limitaciones conocidas

- No liberar a producción hasta cerrar HIL, watchdog y validación física.
- FC1 debe copiar `DB100.QB0..3 → QB0..3`; validar en el PLC.
- El Hipot nuevo puede responder NAK en `TD?`/`FN`/`FSA`; validar seguridad,
  modo remoto y memoria del equipo.
- En “todos a la vez” no hay lectura válida para los dispositivos de 1 A/10 A.
