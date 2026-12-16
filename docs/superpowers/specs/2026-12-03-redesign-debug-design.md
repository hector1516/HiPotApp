# Rediseño HiPotApp + pantalla Debug

Fecha: 2026-12-03
Estado: implementación por fases

## Objetivo

Aplicar el rediseño visual aprobado en `docs/ui-demo.html` a la app React/Tauri,
sin cambiar la lógica de PLC, Hipot, SQL ni el flujo de pruebas. Agregar una
pantalla temporal `DEBUG` para probar hardware y reportar fallas por código.

## Decisiones

- La app existente se mantiene funcional durante la migración.
- Debug **no pide contraseña ni gafete**.
- Debug usa los comandos Tauri existentes; no duplica lógica de hardware.
- Cada control de Debug tiene un código visible y estable.
- Las acciones que energizan hardware piden confirmación.
- El paro de emergencia siempre gana sobre cualquier prueba de Debug.
- El botón `Reconocer y cerrar` cierra el overlay, pero el paro físico y la
  alarma siguen activos.
- No se implementa el webserver en esta fase.

## Códigos Debug

- `DBG-ALL-01`: suite segura de diagnóstico.
- `DBG-ENV-01`: salud de app/BD.
- `DBG-SAFE-01`: snapshot de dispositivos/E-stop.
- `DBG-SAFE-02`: PANIC (abort PLC + abort Hipot + todo OFF).
- `DBG-PLC-01..07`: estado, I/O, DB100, todo OFF, FAN ON/OFF, resultados.
- `DBG-HIPOT-01..08`: probe, config, preparar, iniciar, detener, TD?, comando
  libre y precarga de `ADD ACW`.
- `DBG-RCP-01..06`: cargar, usar actual, crear, actualizar, duplicar y borrar.
- `DBG-PRN-01..02`: prueba Zebra y etiqueta manual.
- `DBG-DIAG-01`: configuración redactada.
- `DBG-LOG-01`: últimos logs.

Cada línea de la consola muestra hora, código, comando y respuesta cruda.

## Fases

1. Base técnica y Debug: ruta, botón visible, consola, códigos.
2. Shell STATION: dock, campana, notificaciones, E-stop de pantalla completa.
3. Manual rediseñado.
4. Admin con Branched Menu y 6 categorías.
5. Boot Thought Line y pulido visual/responsive.

## Seguridad

- No usar `hipot_command` con `TEST` sin preparación y confirmación.
- No permitir START sin un `prepare` exitoso con los mismos V/mA/s.
- No hardcodear credenciales.
- Debug no reemplaza interlocks ni PLC.
- Registrar cada acción de Debug con `log_action` en una fase posterior.

## Criterios de aceptación

- `npm run build` pasa.
- Debug accesible desde la barra superior sin gafete.
- Cada botón muestra su código.
- Los errores del backend se muestran como error, no como éxito.
- Las acciones peligrosas piden confirmación.
- La app actual sigue abriendo y navegando.
