# Spec — v1.5.3 (siguiente versión): limpieza de interfaz, legibilidad y seguridad de medida

Fecha: 2026-12-17. Origen: 17 requisitos del usuario (ver `docs/superpowers/plans/2026-12-17-siguiente-version-notas.md`).
Estado: aprobado por el usuario ("Puedes empezar a hacer todos los cambios").

## Objetivo
Interfaz más limpia y legible, estados reales en el banner, escaneo robusto con Enter, medición segura
(apagar salidas antes de medir), configuración navegable y usable, y editor de recetas operativo.

## No objetivos
- No se toca la lógica de medición Rust más allá del apagado previo de salidas (requisito 12).
- No se cambia el modelo de datos ni el esquema de BD.
- No se publica release hasta nueva orden expresa del usuario.

## Reparto de archivos (sin solapes entre implementadores)
| Implementador | Archivos |
|---|---|
| A — Configuración | `tauri/src/pages/AdminPanel.tsx`, `tauri/src/pages/admin-branched.css`, `tauri/src/pages/ScannerConfig.tsx` (nuevo), `tauri/src/pages/scanner-config.css` (nuevo) |
| B — Manual | `tauri/src/pages/ManualScreen.tsx`, `tauri/src/pages/manual-redesign.css`, `tauri/src/components/HoldButton.tsx` |
| C — Global/Home | `tauri/src/styles.css`, `tauri/src/components/AppDock.tsx`, `tauri/src/pages/HomeScreen.tsx`, `tauri/src/pages/station-redesign.css`, `tauri/src/pages/homeMeta.ts`, `tauri/src/App.tsx` (solo banner/dock/timers) |
| Coordinador | `tauri/src-tauri/src/pc_engine.rs` (apagado previo por componente), tests, docs, build, verificación |

## Requisitos y decisiones

### R1. Menú/dock centrado y auto-oculto como el banner
- Una sola fuente de verdad: `showChrome` (banner) y `dockVisible` se sincronizan. Al expirar el timer del banner (4000 ms) el dock se oculta también.
- El dock sigue centrado abajo (`left: 50%`), pero `framer-motion` escribe `transform` inline y anula `translateX(-50%)`: pasar `x: '-50%'` en `motion.nav` (`AppDock.tsx`) y dejar el CSS sin `transform` en el estado animado.
- El hover sobre el dock lo mantiene abierto (comportamiento actual de `hoveredIndex`).

### R2. Modo automático sin banners de estado de fase
- En `HomeScreen` y `TestScreen` se eliminan las líneas de chrome secondary: `.eyebrow` ("Prueba automatica · Hipot"), `.live-detail` y el bloque de fase del pie (`.foot-right`, p.ej. "Hipot 3865 · esperando serie").
- Se conservan: bloque central grande (`live-state`), valor grande (`serial-hero`), campo de escaneo y pie de metadatos (Receta / Serie / Voltaje).
- `homeMeta.ts`: `footStageLabel` deja de usarse en el pie de Home; se mantiene la función (tests) pero el pie ya no la imprime.

### R3. Escáner con Enter
- `ScanField` ya captura `Enter`/`NumpadEnter`/`keyCode 13` y entrega el código: se mantiene.
- `normalizeScanCode` recorta CR/LF (`trim`) y pasa a mayúsculas: se mantiene.
- El flujo batch → `start_execution` ya arranca la prueba al escanear el código del operador: se mantiene.
- La pantalla nueva de Configuración documenta y verifica el suffijo CR del Zebra.

### R4. Batch = código del operador (nada de "Lote")
- Home, paso batch: título `ESCANEA BATCH`, placeholder `Escanea el batch del operador`.
- `homeMeta.ts`: `footStageLabel('batch')` → `"esperando batch"`.
- Ninguna cadena visible con "Lote"/"lote" en Home, Manual, Configuración o Resultado.

### R5. Interfaz más limpia (general)
- Menos chrome, más aire, un solo bloque focal por pantalla. Se aplica en los cambios R2, R7, R8, R14.

### R6. Banner superior con estados reales
- Chip PLC: estado real de conexión PLC (`devices.data.plc?.read_ok === true`), no el estado de SQL. Texto: `en línea` / `sin conexión` / `deshabilitado` (si `estop.enabled === false`).
- Chip Hipot: `devices.data.hipot?.connected` (estado real del instrumento), no `estop.connected`.
- Chip SQL: `health` (`db_ready` de `app_health`).
- Estilos: `.topbar .chip.ok` (verde) y `.topbar .chip.bad` (rojo) y `.off` (gris). El chip deja de verse verde cuando el estado no es real.

### R7. Letras más grandes
- Tokens de `styles.css`: `--t-caption` 12→13, `--t-small` 13→14, `--t-body` 14→15, `--t-body-lg` 15→16, `--t-title` 18→20, `--t-page` 22→24, `--t-hero` 28→30.
- `body { font-size: 15px }`. Chips del banner 9→11px. Marca 20→22px. Tooltip dock 10→11px.
- Inputs de estación: 13→15px. Pie: etiquetas 8→10px, valores 11→13px.

### R8. Fondo menos oscuro
- `--bg` #05080d → #070b12; `--st-bg` #05080d → #070b12.
- `DeviceBackdrop` opacidad normal 0.24 → 0.16 (idle 0.18 → 0.12). E-stop se mantiene fuerte (0.85 → 0.75).
- No tocar `.app-estop-locked` (contraste de seguridad).

### R9. Configuración más legible
- Tema oscuro coherente (ver R14), tipografía ≥13px en todo el panel, contraste de texto ≥ `#c3d1e5` sobre fondos oscuros, más aire (padding), botones con altura mínima 40px.

### R10. Pantalla de configuración del escáner Zebra DS3678 (nueva)
Ubicación: Configuración → Sistema → submenú nuevo `Escáner Zebra` (o categoría propia si el menú lo permite).

Contenido (datos verificados en el PRG oficial DS36X8, `ds36x8-prg-en.pdf`):
- **Paso 1** — Conectar el DS3678 por USB (cable al host; el DS3678 es wireless con cradle: conectar el cradle por USB, luego emparejar/registrar el scanner).
- **Paso 2** — Host type: `USB Keyboard (HID)` (PRG cap. 8, "USB Device Type").
- **Paso 3** — Añadir Enter: PRG pág. 6-41, código `Add Enter Key (Carriage Return/Line Feed)`.
- **Paso 4** (alternativa explícita, PRG págs. 6-43/6-44):
  - `Scan Data Transmission Format` (Parameter #235) → `<DATA> <SUFFIX 1>` (1).
  - `Scan Suffix 1` (Parameter #98).
  - Cuatro códigos numéricos del Appendix H: `7`, `0`, `1`, `3` → valor `7013` = `<CR><LF>` (Enter). El PRG indica que "The default prefix and suffix value is 7013 <CR><LF> (the Enter key)".
  - `Cancel` (Appendix H, pág. H-2) para corregir.
- **Paso 5** — Reset: `Restore Factory Defaults` (PRG apéndice L, Attribute #6001, valor 1 = Restore Factory Defaults) si hace falta rehacer la config.
- **Paso 6** — Verificar: probar un escaneo en la app y comprobar que el proceso avanza solo (Enter recibido).

Implementación de la pantalla:
- Lista de pasos numerados, cada uno con el nombre exacto del código y la referencia de página del PRG.
- Códigos imprimibles: los **códigos numéricos** `7`, `0`, `1`, `3` se renderizan como Code 128 (el Appendix H del PRG los muestra con dígito legible; el dato codificado es el propio dígito) para poder imprimirlos desde la app.
- El código `Add Enter Key` y `Scan Suffix 1` son barcodes de parámetro del fabricante: NO se inventan payloads; la pantalla indica que se toman del PRG impreso (o de 123Scan) y muestra el nombre exacto y la página.
- **Panel de prueba**: input que captura la tecla y muestra si llegó el Enter tras el escaneo (resultado "Enter recibido" / "sin Enter"), con el valor leído.
- Enlace al PRG oficial.

### R11. Animaciones más suaves (toda la app)
- Tokens de easing en `styles.css`: `--ease-out: cubic-bezier(.22, 1, .36, 1)`, `--ease-in-out: cubic-bezier(.65, 0, .35, 1)`.
- Transiciones de UI 0.25s → 0.35s con `--ease-out`; hover de botones con transición de transform + sombra.
- `framer-motion`: transiciones 0.3 → 0.4s con `ease: [0.22, 1, 0.36, 1]` en dock y modales.
- `@media (prefers-reduced-motion: reduce)` anula animaciones no esenciales (ya hay bloque parcial: extenderlo).

### R12. Apagar todas las salidas antes de medir
- Manual (`ManualScreen.runDevice`): antes de energizar voltaje/dispositivo, invocar `plc_manual_all_off` (comando existente, `main.rs:3639`) y continuar aunque devuelva error (log en consola).
- Automático (Rust, `pc_engine.rs`): antes de energizar cada componente (bloque que enciende `range_key` + `output_key`), llamar `output_off_all(client, &opts.output_map)`.
- El apagado final y el apagado por E-stop se conservan intactos.

### R13. Botones del modo Manual: llenado tipo líquido
- `HoldButton`/`HoldSurface`:
  - Mientras se mantiene presionado: el relleno sube de 0 a 100% en `holdMs` (2000 ms) con degradado animado (onda) y borde superior redondeado.
  - Al llegar al 100% se confirma la acción y el relleno pasa a estado "medición": se vacía de 100% a 0% según el tiempo restante de la medición.
  - Al terminar la medición el relleno queda en 0 y el dispositivo marca `tested`.
- `ManualScreen`: calcula el porcentaje restante (dispositivo: 5 s; Hipot: `hipot_time` de la receta) y lo pasa al botón.
- El botón Hipot manual usa el mismo mecanismo (hoy solo responde a teclado y su relleno nunca sube).

### R14. Fondos blancos → tema actual (excepto etiqueta Zebra)
- `admin-branched.css`: tema claro → oscuro (tokens `--paper`, `--paper-line`, `--paper-text`; sidebar; tablas; chips).
- `styles.css`: inputs/tarjetas/tablas dentro de `.win.admin` en oscuro.
- Excepción: el lienzo de `LabelEditor` (fondo `#fff` inline, `tauri/src/components/LabelEditor.tsx:112`) y la plantilla de etiqueta (`bg_color #FFFFFF`) NO se tocan: la etiqueta Zebra sigue blanca.
- Manual y estación: revisar fondos claros residuales y pasarlos al tema oscuro.

### R15. Escaneo de serie más grande
- `.scan-field` ancho `min(440px,100%)` → `min(760px,100%)`; input `min-height` 48→64px, `font-size` 15→22px, `letter-spacing` .06→.12em; botón teclado 48→56px.
- `.station-scan` ancho 680→900px.

### R16. Navegación de sub-menús en Configuración
- Al hacer click en un sub-menú (ej. PLC → Calibración) la vista debe ir a esa sección: una sección por sub-menú, con `data-anchor={subKey}` y scroll al activarla.
- Categorías que hoy ignoran `sub` (Hipot, Impresión, BD) reciben anclas reales dentro de su tab y scroll al sub-menú elegido.
- Efecto visible: la sección destino queda arriba/en foco, con borde o fondo de sección activa.

### R17. Editar recetas
- `AdminPanel` monta la tabla estática; se sustituye por el componente real `RecipesTab` (ya implementado en el mismo archivo, con `list_recipes`, `openEdit`, `doSave`, `update_recipe`/`create_recipe`).
- El botón `Editar` abre el editor y guarda cambios.

## Verificación (coordinador)
1. `cd tauri && npm test` (tests `node:test` existentes + nuevos para funciones puras tocadas).
2. `cd tauri && npm run build`.
3. `cd tauri/src-tauri && cargo check` (0 errores).
4. Capturas Chrome DevTools 1280×800: Home (espera serie, serie grande, batch), Manual (botón líquido en progreso y drenando), Configuración (categoría con submenú + calibración + recetas + pantalla Zebra), banner con estados.
5. Ningún archivo fuera del reparto por implementador debe cambiar.

## Riesgos
- Sin hardware: PLC/Hipot/Zebra no se validan físicamente. La pantalla Zebra y el apagado previo quedan verificados solo en código.
- `plc_manual_all_off` bloquea durante `TEST_RUNNING`: el flujo manual no compite con ciclo, pero si se solapa, el error se ignora y se registra.
- El payload del barcode `Add Enter Key` no es extraíble del PDF (es imagen); la pantalla no lo inventa.
