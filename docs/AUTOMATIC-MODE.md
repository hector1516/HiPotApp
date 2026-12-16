# Modo automático de HiPotApp

> Documento de referencia del flujo real actual. No modifica código.
> Las capturas de pantalla están en `docs/UI-SCREENS.md` y `docs/ui-review.html`.

## Resumen

El modo automático ejecuta un ciclo por unidad:

1. Hipot.
2. Eléctrica.
3. Resultado y etiqueta.

El Hipot va primero para detectar cortos antes de energizar la prueba eléctrica.
Si el Hipot falla, no se ejecuta la fase eléctrica.

## Flujo paso a paso

### 1. Inicio

Pantalla: `APP-HOME`.

- El operador selecciona modelo/receta.
- Se recuerda el último modelo usado.
- Se escanea la serie.
- Se escanea el batch/lote.

### 2. Validaciones antes de iniciar

La app valida:

- SQL Express disponible.
- Paro de emergencia no activo.
- PLC habilitado.
- PLC conectado.
- Lectura del paro disponible.
- Receta cargada.
- Parámetros Hipot de la receta.

Si falla una validación, no se crea la ejecución y se muestra el error.

### 3. Registro de la ejecución

- Se registra la ejecución en la base.
- Se guardan modelo, serie, batch y usuario/operador cuando aplica.
- Se obtiene el `execution_id`.

### 4. Fase Hipot

Pantalla: `APP-TEST` con fase `HIPOT_RUNNING`.

- Se leen de la receta:
  - voltaje Hipot;
  - corriente máxima;
  - tiempo.
- Se prepara el paso ACW en el 3865.
- Se envía `TEST`.
- Se consulta `TD?` durante la prueba.
- Se espera PASS/FAIL/estado terminal.
- Se envía `RESET` al terminar.

Si la receta no tiene Hipot:

- `TEST-110` puede continuar con Hipot **OMITIDO**.
- El resultado no acredita Hipot.
- No se muestra como PASS.

Si el Hipot falla:

- No se energiza la fase eléctrica.
- Se apagan las salidas.
- Se guarda el resultado como BAD.
- No se imprime una etiqueta PASS.

### 5. Fase eléctrica

Pantalla: `APP-TEST` con fase `PLC_RUNNING`.

Antes de energizar:

- se apagan todas las salidas;
- se valida el mapa de salidas;
- se valida la lógica publicada;
- se verifica el paro;
- se verifica la calibración de los canales usados.

Selección de voltaje:

- 110/120 V usa `KM2_120` / `Q0.0`.
- 208/220/240 V usa `KM1_220` / `Q0.1`.

Estabilización:

- se espera el tiempo configurado en la lógica;
- se mide el voltaje en `IA4`;
- se compara contra el voltaje esperado con la tolerancia configurada.

Si el voltaje está fuera de rango:

- se apagan las salidas;
- se marca la prueba como BAD;
- no se prueban componentes.

### 6. Prueba por componente

Por cada componente habilitado de la receta:

1. Se busca su salida PLC.
2. Se elige el rango:
   - `RANGE_1A` / `Q0.3` / `IA1`
   - `RANGE_10A` / `Q0.4` / `IA2`
   - `RANGE_20A` / `Q0.2` / `IA3`
3. Se enciende primero el rango y luego la carga.
4. Se espera el tiempo del componente.
5. Se lee el canal analógico.
6. Se convierte con la calibración.
7. Se compara contra MIN/MAX de la receta.
8. Se apaga primero la carga y luego el rango.
9. Se guarda el valor, raw, rango y PASS/FAIL.

Si un componente falla y `stop_on_fail` está activo:

- se detiene la secuencia;
- se apagan las salidas;
- el resultado final es BAD.

### 7. Cierre

- Se apagan los dos voltajes.
- Se apaga todo el mapa de salidas.
- Se calcula el resultado:
  - GOOD si Hipot pasó (u omitido explícitamente) y eléctrica pasó.
  - BAD si algo falló.
- Se guardan los resultados.
- Se registra la duración total.

### 8. Resultado

Pantalla: `APP-RESULT`.

- Se muestra BUENO/MALO.
- Se muestra el resumen de modelo, serie, batch, Hipot y eléctrica.
- Si es GOOD, se intenta imprimir la etiqueta.
- Se espera `result_hold_seconds`.
- Se puede reimprimir.
- Después vuelve al inicio para la siguiente unidad.

## Rutas de fallo

| Situación | Comportamiento |
|---|---|
| Hipot falla | No se ejecuta eléctrica; BAD; salidas apagadas |
| Hipot omitido | Solo receta de banco; se muestra OMITIDO |
| Paro de emergencia | Aborta, apaga salidas y Hipot |
| Voltaje fuera de rango | BAD; no prueba componentes |
| Calibración faltante | No inicia la fase eléctrica |
| Componente fuera de rango | BAD; corta si `stop_on_fail` |
| Timeout / aborto | BAD; apaga salidas |
| Impresora falla | El resultado no cambia; se reporta error de impresión |

## Lo que no se debe romper

- El Hipot siempre va antes de la eléctrica.
- Nunca presentar un Hipot omitido como PASS.
- Una sola prueba física a la vez.
- No cambiar receta/configuración durante el ciclo.
- Apagar salidas al terminar, fallar, abortar o timeout.
- No imprimir PASS si el resultado no es GOOD.
- El paro de emergencia siempre tiene prioridad.

## Cambios pendientes de decisión

- Si el modo automático debe imprimir también cuando el Hipot se lanza desde `APP-MANUAL` o `APP-HIPOT`.
- Si el resultado debe esperar confirmación del operador o volver solo.
- Si la receta debe recargarse al terminar el ciclo o al iniciar el siguiente.
- Si se permite editar configuración durante una prueba (recomendado: no).
- Si se permite abortar desde un cliente remoto (recomendado: solo admin local).
