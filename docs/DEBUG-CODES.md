# Pantalla Debug · códigos de prueba

Cada control de la pantalla `Debug` muestra su código. Reportar el código y la
respuesta de la consola es suficiente para reproducir el problema.

| Código | Acción | Comando / efecto |
|---|---|---|
| `DBG-ALL-01` | Suite segura | salud, snapshot, PLC, I/O, Hipot probe/config y logs |
| `DBG-ENV-01` | Salud de la app | `app_health` |
| `DBG-SAFE-01` | Snapshot de dispositivos | `device_snapshot` |
| `DBG-SAFE-02` | PANIC | `plc_abort`, `hipot_abort`, `plc_manual_all_off` |
| `DBG-PLC-01` | Estado PLC | `plc_status_info` |
| `DBG-PLC-02` | I/O | `plc_io_status` |
| `DBG-PLC-03` | DB100 crudo | `plc_raw_monitor` |
| `DBG-PLC-04` | Todo OFF | `plc_manual_all_off` |
| `DBG-PLC-05` | FAN ON | `plc_manual_output` FAN=true, pide confirmación |
| `DBG-PLC-06` | FAN OFF | `plc_manual_output` FAN=false |
| `DBG-PLC-07` | Resultados | `plc_read_results` |
| `DBG-HIPOT-01` | Probar Hipot | `hipot_probe` |
| `DBG-HIPOT-02` | Configuración | `hipot_config_get` |
| `DBG-HIPOT-03` | Preparar | `hipot_prepare` con V/mA/s |
| `DBG-HIPOT-04` | Iniciar | `hipot_test START`; exige preparación previa y confirmación |
| `DBG-HIPOT-05` | Detener | `hipot_test STOP` |
| `DBG-HIPOT-06` | Consultar | `hipot_command TD?` |
| `DBG-HIPOT-07` | Comando libre | `hipot_command`; comandos peligrosos piden confirmación |
| `DBG-HIPOT-08` | Precargar ADD | genera `ADD ACW,V,mA,0,0.1,s` |
| `DBG-RCP-01` | Cargar receta | `get_recipe_by_model` |
| `DBG-RCP-02` | Usar receta actual | carga V/mA/s de la receta |
| `DBG-RCP-03` | Crear receta | `create_recipe` |
| `DBG-RCP-04` | Actualizar receta | `update_recipe` |
| `DBG-RCP-05` | Duplicar receta | `duplicate_recipe` |
| `DBG-RCP-06` | Borrar receta | `delete_recipe`, pide confirmación |
| `DBG-PRN-01` | Probar Zebra | `print_test_zebra` |
| `DBG-PRN-02` | Etiqueta manual | `print_manual_label` |
| `DBG-DIAG-01` | Configuración | `get_config` redactado |
| `DBG-LOG-01` | Logs | `list_logs` |

## Notas de seguridad

- `DBG-HIPOT-04` no debe ejecutarse sin `DBG-HIPOT-03`.
- `DBG-HIPOT-07` puede energizar o borrar memoria del Hipot; está confirmado.
- `DBG-PLC-05` energiza una salida física; confirmar y despejar la zona.
- `DBG-SAFE-02` es el botón de pánico; siempre debe estar disponible.
- Debug no reemplaza el paro físico ni los interlocks del PLC.
- Debug es temporal y no tiene autenticación; no exponerlo en producción.
