# Plan de rediseño de HiPotApp

> Documento de planeación. No modifica la app ni el backend.
> Preview visual: `docs/ui-preview.html`
> Demo navegable: `docs/ui-demo.html`
> Revisión pantalla por pantalla: `docs/ui-review.html`
> Especificación de imágenes del hero: `docs/HERO-ASSETS.md`

## 1. Dirección

La app pasa de un conjunto de pantallas de administración dentro de una sola
ventana a una **estación de operación** clara y una serie de **ventanas
secundarias**.

La pantalla principal será la estación:

- full bleed;
- valores grandes;
- estado del proceso al centro;
- PASS/FAIL con color;
- tiempo en reversa;
- receta, serie, lote y datos secundarios discretos;
- botones de opciones reducidos a iconos discretos.

Las opciones de configuración, manual, reportes, etc. se abren en **ventanas
nuevas**, no dentro de la pantalla de operación.

## 2. Inventario nuevo

### `STATION` — pantalla principal

Reemplaza visualmente a:

- `APP-HOME`
- `APP-TEST`
- `APP-RESULT`

Estados:

| Estado | Contenido |
|---|---|
| `IDLE` | Listo para escanear modelo/serie/batch |
| `LOADED` | Receta cargada, esperando serie/batch |
| `HIPOT` | Valor grande de Hipot, mA, tiempo, progreso |
| `ELECTRICAL` | Componente activo, valor, rango, tiempo |
| `PASS` | Resultado verde, valores finales, etiqueta |
| `FAIL` | Resultado rojo, causa, valores finales |

Elementos fijos:

- logo y nombre de la estación;
- imagen de fondo full bleed, animada por estado/proceso;
- estado de PLC, Hipot, SQL y remoto, en pills pequeñas y **centradas**;
- pills e iconos **ocultos** hasta que el operador toque cualquier parte de la pantalla;
- al mostrarse, desaparecen solos después de unos segundos;
- iconos discretos: manual, historial, reimprimir, ajustes;
- reloj;
- marca de agua industrial de fondo;
- acciones de operador grandes solo cuando correspondan;
- barra de tiempo sobre la línea que separa los datos discretos, vaciándose de
  derecha a izquierda;
- segundos restantes antes del texto `Hipot 3865` (`03s`, `02s`, `01s`).

No hay recuadro de “espacio para imagen”. La imagen es el fondo de la
aplicación, no un panel dentro de la pantalla.

Datos discretos:

- modelo/receta;
- serie;
- lote;
- voltaje de receta;
- operador;
- versión.

### `BOOT` — arranque

- Overlay compacto y semitransparente.
- Fondo de la app visible detrás.
- Animación grande de porcentaje.
- Lista de servicios:
  - SQL Express;
  - SQL Browser;
  - base local;
  - remoto opcional;
  - Hipot;
  - PLC.
- No inicia servicios: solo monitorea.
- Sin ventanas de CMD visibles.
- Si todo está listo, se retira solo.
- Si hay error, ofrece `Configurar SQL` y `Reintentar`.

### `MANUAL` — ventana nueva

Combina lo útil de `APP-MANUAL` y `APP-HIPOT`:

- consola Hipot grande;
- todo el recuadro Hipot es el botón de retención, con relleno líquido;
- PASS/FAIL;
- V y mA;
- selector discreto de receta;
- selector discreto de voltaje;
- un solo botón `Probar impresión` junto al voltaje;
- cuadrícula generada desde los componentes de la receta;
- tarjeta completa de cada dispositivo como botón de retención;
- números grandes por dispositivo;
- relleno líquido durante la pulsación;
- sin tablas de variables ni secciones administrativas.

Se eliminan de esta ventana:

- `LiveHardwarePanel`;
- `AppVariableMap`;
- mapeo detallado;
- tarjetas superiores duplicadas;
- secciones que no sean Hipot/dispositivos.

### `ADMIN` — ventanas nuevas

Cada pestaña puede ser una ventana independiente o una ventana con navegación
interna, pero no debe abrirse dentro de `STATION`.

| ID | Acción |
|---|---|
| `ADM-RECIPES` | Mantener función, rediseñar estética |
| `ADM-HIPOT` | Mantener como está |
| `ADM-LABELS` | Optimizar; probar etiqueta actual y plantilla actual |
| `ADM-PLC` | Mantener; reemplazar códigos por alertas humanas |
| `ADM-CALIBRATION` | Tarjetas animadas; quitar bloque de validación |
| `ADM-OUTPUTS` | Animación en vivo de entradas/salidas/estado PLC |
| `ADM-MAPPING` | Más visual, agrupado por componente |
| `ADM-DB` | Ver todas las pruebas, incluidas manuales |
| `ADM-LOGS` | Registrar todo: botones, parámetros, cambios, errores |
| `ADM-USERS` | Mantener |
| `ADM-SYSTEM` | Mantener |

### Se eliminan

- `APP-LIVE`
- `APP-LOGIC`
- `ADM-IO`
- `ADM-MANUAL`
- `APP-HIPOT` como pantalla independiente (se integra a `MANUAL` y `STATION`)

## 3. Navegación y ventanas

Regla:

```text
STATION siempre vive en la ventana principal.
Todo lo demás abre una ventana nueva.
```

Ventanas sugeridas:

- `Manual`
- `Administración`
- `Historial`
- `Reimprimir`
- `Logs`
- `Configuración`
- `Etiquetas`

Comportamiento:

- una sola instancia por ventana;
- si ya está abierta, enfocar;
- no bloquear `STATION` salvo operaciones críticas;
- recordar posición/tamaño;
- tamaño mínimo táctil;
- cierre con confirmación solo si hay cambios sin guardar.

Para Tauri: `WebviewWindow` o ventanas nativas. En la futura versión web serían
ventanas del navegador o rutas independientes.

## 4. Sistema visual

### Dirección

- full bleed;
- fondo industrial oscuro con textura/marca de agua sutil;
- números tabulares grandes;
- naranja de marca como acento;
- verde/rojo solo para estado;
- tarjetas solo donde aportan;
- iconos discretos, no barras de botones;
- menos cromo, más lectura.

### Tipografía

- Display: `Segoe UI Variable Display` / Segoe UI.
- Números: `tabular-nums`.
- Jerarquía:
  - valor Hipot: muy grande;
  - estado: grande;
  - unidad: pequeña;
  - receta/serie: discreta.

### Botones

Unificar:

- `btn` 48;
- `sm` 44;
- `lg` 56;
- `icon` 44.

En `STATION`, las opciones secundarias no usan botones grandes: usan iconos
discretos con tooltip y foco visible.

### Movimiento

- progreso circular del Hipot;
- cuenta regresiva;
- relleno líquido en tarjetas Manual;
- LEDs de salidas/entradas en Admin;
- transición de PASS/FAIL;
- respetar `prefers-reduced-motion`.

## 5. Modo automático

El modo automático se muestra en `STATION`, no en una pantalla aparte.

Secuencia visual:

1. Escaneo de modelo/serie/batch.
2. Hipot:
   - valor grande;
   - mA;
   - tiempo restante;
   - progreso.
3. Transición a eléctrica:
   - componente activo en grande;
   - valor medido en grande;
   - rango y DENTRO/FUERA;
   - tiempo;
   - tira compacta con los valores de todos los dispositivos de la receta.
4. Resultado:
   - PASS/FAIL en grande;
   - valores finales;
   - etiqueta;
   - siguiente unidad.

El resultado no debe abrir otra pantalla: se muestra dentro de `STATION`.

## 6. Datos y backend necesarios

Estos cambios implican backend, no solo UI:

- guardar pruebas manuales en BD;
- registrar cada botón/parámetro en logs;
- enviar estado de salidas/entradas en vivo a Admin;
- usar plantilla actual en prueba de etiqueta;
- evitar ventanas CMD al consultar servicios (`CREATE_NO_WINDOW`);
- agregar estado de porcentaje de arranque;
- eliminar o deshabilitar pantallas retiradas;
- manejar ventanas múltiples.

## 7. Fases de implementación

### Fase 0 — Acuerdos

- confirmar preview;
- confirmar qué se elimina;
- confirmar ventanas nuevas;
- confirmar si `STATION` reemplaza Home/Test/Result.

### Fase 1 — Shell y navegación

- nueva pantalla `STATION`;
- iconos discretos;
- abrir Manual/Admin/Historial/Reimprimir/Logs en ventanas nuevas;
- retirar Live/Logic/Inyección de rutas.

### Fase 2 — Boot

- overlay compacto semitransparente;
- porcentaje animado;
- servicios;
- eliminar CMD;
- fallback de error.

### Fase 3 — Estación automática

- estados IDLE/HIPOT/ELECTRICAL/PASS/FAIL;
- valores grandes;
- cuenta regresiva;
- resultado dentro de la estación.

### Fase 4 — Manual

- nueva ventana;
- Hipot + tarjetas;
- receta/voltaje discretos;
- quitar tablas y paneles extra.

### Fase 5 — Admin

- Recetas estética;
- Labels;
- PLC alertas;
- Calibración;
- Outputs vivo;
- Mapping;
- BD manuales;
- Logs completos.

### Fase 6 — QA

- 1280×800, 1366×768, 1920×1080;
- teclado/touch;
- PASS/FAIL;
- pérdida de red;
- SQL lento;
- Hipot/PLC desconectado;
- logs y etiquetas.

## 8. Configuración simplificada

Hoy hay 13 pestañas y el hardware está fragmentado. La propuesta es reducir a
**6 categorías principales**, conservando todas las funciones dentro de
sub-pestañas. La navegación usa el patrón **Branched Menu**: un tronco vertical,
ramas por categoría y una línea que marca la ruta seleccionada.

```text
Configuración
├─ Recetas
├─ PLC
├─ Hipot
├─ Impresión
├─ Base de datos
└─ Sistema
```

### PLC

Agrupa:

- conexión PLC: IP, rack, slot, habilitar, probar;
- calibración de canales;
- salidas y mapeo;
- diagnóstico IO / DB100;
- configuración del modo manual.

Sub-pestañas propuestas:

1. Conexión
2. Calibración
3. Salidas y mapeo
4. Diagnóstico IO
5. Manual

### Hipot

Agrupa:

- puerto y baudios;
- habilitar;
- probar / cerrar puerto;
- comandos manuales;
- diagnóstico;
- parámetros manuales.

Sub-pestañas propuestas:

1. Conexión
2. Comandos
3. Diagnóstico

### Impresión

Agrupa:

- impresora Zebra;
- IP / puerto / nombre;
- plantilla default;
- editor de etiqueta;
- probar etiqueta actual.

Sub-pestañas propuestas:

1. Impresora
2. Plantillas y prueba

### Base de datos

Agrupa:

- SQL local;
- SQL remoto;
- sincronización;
- respaldo;
- pruebas automáticas y manuales.

Sub-pestañas propuestas:

1. Local
2. Remota
3. Sincronización
4. Respaldo
5. Pruebas

### Sistema

Agrupa:

- usuarios;
- logs completos;
- versión y actualización;
- seguridad/sesión;
- salud del sistema.

Sub-pestañas propuestas:

1. Usuarios
2. Logs
3. Actualización
4. Seguridad
5. Salud

### Se eliminan como categorías principales

- `ADM-IO`: pasa a PLC → Diagnóstico IO.
- `ADM-MANUAL`: pasa a PLC → Manual.
- `ADM-OUTPUTS`: pasa a PLC → Salidas y mapeo.
- `ADM-MAPPING`: pasa a PLC → Salidas y mapeo.
- `ADM-CALIBRATION`: pasa a PLC → Calibración.
- `ADM-LABELS`: pasa a Impresión.
- `ADM-DB`: pasa a Base de datos.

## 9. Decisiones confirmadas

1. `STATION` reemplaza por completo a `APP-HOME`, `APP-TEST` y `APP-RESULT`.
   El proceso y el resultado viven en la pantalla principal.
2. `APP-MANUAL` será una ventana separada.
3. Todas las pantallas secundarias serán ventanas maximizadas.
   Suposición de trabajo: cada pestaña de administración abre su propia ventana
   maximizada. Si se prefiere una sola ventana Admin con pestañas, corregirlo
   antes de implementar.
4. Las pruebas manuales se guardan en una **tabla nueva**, separada de las
   ejecuciones automáticas.
5. En Calibración se quita el bloqueo/validación: se guarda lo que el usuario
   capture. No se valida el valor contra límites.
6. Todos los mensajes de la app usan una sola estructura visual: severidad,
   origen, título, detalle y hora. Se muestran en el centro de mensajes y se
   registran en Logs.
7. El paro de emergencia tiene pantalla completa propia: estado activo, origen,
   hora, salidas/Hipot detenidos y acciones. No se puede cerrar sin liberación
   física del botón.
8. El dock usa el patrón **Gooey Nav**: una pastilla activa fluye entre iconos.
9. El arranque usa el patrón **Thought Line**: pasos con reloj vivo y resumen
   final en una línea.
10. Las notificaciones aparecen en el banner superior con fecha y hora. El
    banner baja al ocurrir un evento, se oculta solo y al tocarlo abre el popup
    de Logs. Una campana arriba a la derecha lleva contador y muestra las
    últimas notificaciones.
11. El paro de emergencia ocupa toda la pantalla, usa texto circular animado,
    flecha al botón físico y un solo botón `Reconocer y cerrar`. Su notificación
    queda fija en el panel de la campana; la liberación real sigue dependiendo
    del PLC.

## 10. Decisiones pendientes

1. ¿Los logs completos deben guardar cada cambio de valor o solo cambios
   confirmados?
2. ¿La etiqueta manual debe usar la plantilla default o permitir seleccionar?
3. ¿El PASS/FAIL del Hipot debe imprimirse automáticamente también desde
   Manual?
4. ¿La tabla nueva de pruebas manuales debe aparecer también en reportes
   generales o solo en una vista separada?

## 11. Criterio de aceptación

- La estación se entiende sin leer manual.
- El valor del Hipot domina la pantalla.
- PASS/FAIL se reconoce a distancia.
- El operador no ve botones administrativos.
- Las opciones se abren fuera de la estación.
- Boot no muestra CMD ni bloquea innecesariamente.
- Manual cabe en una pantalla.
- Admin conserva funciones y mejora lectura.
- Ningún cambio de UI rompe interlocks, paro de emergencia, apagado o
  trazabilidad.
