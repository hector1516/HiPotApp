# Diseño — Ajuste final pantalla principal automática (v1.5.2)

Fecha: 2026-12-16
Pantalla objetivo: 1280×800 @ 100% de escala.

## Intención

Dejar la pantalla principal de modo automático como pantalla de trabajo real:
espera número de serie, muestra la serie grande al escanear, pide batch y arranca
la prueba. Quitar cromo que roba pantalla (barra inferior legacy, modal de paro),
y dejar el menú flotante auto-oculto.

## Objetivos

1. Sin banner inferior legacy (`app-footer`: EQUIPOS/PLC/Hipot/SQL + versión).
2. Menú (dock) flotante, oculto por defecto, aparece al tocar y se auto-oculta a 3.5 s.
3. Paro de emergencia: solo cambia el fondo (IMG_1610) y el texto de la pantalla
   actual. Sin modal, sin botón de cierre por software.
4. Pantalla principal automática:
   - Espera número de serie (sin valores falsos de kV/mA/tiempo antes de la prueba).
   - Serie escaneada se ve en grande.
   - Después pide batch (mismo recuadro discreto). Luego arranca la prueba.
   - Botón discreto "Cambiar receta".
   - Recuadro de escaneo con botón de teclado en pantalla, centrado y discreto.
   - El recuadro desaparece cuando la prueba está en curso (cambia de pantalla).
5. Quitar barra de título blanca de la ventana (overlay nativo, botones sobre la app).

## No objetivos

- No tocar lógica de test, PLC, Hipot, impresión ni base de datos.
- No cambiar versión todavía; este ajuste entra en v1.5.2 tras validación visual.
- No añadir botones de prueba/demo.

## Restricciones

- Tauri v2, React + Vite. Estado de flujo ya existe en `App.tsx`
  (`step`, `phase`, `serial`, `batch`, `scanSerial`, `scanBatch`).
- `AppDock` ya existe pero nunca se monta en `App.tsx` (importado, no renderizado).
  Por eso el menú "no aparece".
- El lote (batch) se mantiene: se escanea después de la serie para conservar
  trazabilidad en BD y etiqueta.
- `barcode_scan` + `resolve_model_by_serial` ya resuelven modelo por serie.

## Enfoques considerados

1. **Reusar flujo y componentes existentes** (elegido): `HomeScreen` recibe el
   estado real (`serial`, `batch`, `recipe`, `step`) y dibuja el prompt correcto.
   `BarcodeInput`/evento `show-virtual-keyboard` se reutilizan para el teclado.
   `AppDock` se monta con auto-ocultado. Coste: mínimo; riesgo: bajo.
2. **Pantalla nueva desde cero** con máquina de estados propia: más control visual,
   pero duplica el flujo ya probado en `App.tsx` y arriesga regresión en escaneo.
3. **Ventana separada para el modo automático**: no aporta; el operador quiere una
   sola pantalla de trabajo a pantalla completa.

## Decisiones de diseño

- **Dock auto-oculto**: un `pointerdown` en cualquier punto muestra dock y topbar
  durante 3.5 s (dock) / 4 s (chips), luego se ocultan. Items deshabilitados
  durante prueba en curso (`cycleActive`) para no abrir Manual/Admin en pleno test.
- **E-stop sin modal**: `App.tsx` deja de renderizar `EmergencyStopOverlay`.
  Fondo: `DeviceBackdrop estop` (IMG_1610, opacidad 0.85). Texto:
  `HomeScreen` y `TestScreen` muestran "PARO DE EMERGENCIA" en gris, sustituyendo
  el valor en vivo. Navegación sigue disponible (el paro aborta la prueba).
- **Home sin valores previos**: se eliminan kV/mA/tiempo demo de la espera.
  Los valores reales aparecen solo en `TestScreen` durante la prueba.
- **Recuadro de escaneo discreto**: input centrado, ancho máximo ~440 px, altura
  ~44 px, botón de teclado en pantalla a la izquierda (mismo evento
  `show-virtual-keyboard` que `BarcodeInput`). Sin botón OK: Enter confirma.
- **Cambiar receta**: botón fantasma (texto 11 px, sin borde) debajo del recuadro.
  Si no hay receta cargada, aparece selector de modelo discreto.
- **Barra de ventana**: `tauri.conf.json` ventana main →
  `titleBarStyle: "Overlay"`, `hiddenTitle: true`, `theme: "Dark"`.
  Los botones de ventana quedan sobre la app en vez de la franja blanca.

## Piezas del cambio

| Archivo | Cambio |
|---|---|
| `tauri/src/App.tsx` | Montar `AppDock` con auto-ocultado; quitar `<footer className="app-footer">`; dejar de renderizar `EmergencyStopOverlay`; pasar `serial`/`batch` a `HomeScreen`; manojos del dock (manual/admin con gate, historial, reimprimir, logs). |
| `tauri/src/pages/HomeScreen.tsx` | Estados: sin receta → selector de modelo; con receta → "ESPERANDO NÚMERO DE SERIE" + recuadro; con serie → serie grande + recuadro batch; E-stop → texto gris. Botón "Cambiar receta". |
| `tauri/src/pages/station-redesign.css` | Estilos del recuadro discreto, serie grande, botón fantasma, estado E-stop. |
| `tauri/src/styles.css` | Quitar reglas de `.app-footer` / `.footer-equipment` y bloque `.estop-layer` del modal eliminado. |
| `tauri/src/components/EmergencyStopOverlay.tsx` | Eliminar (reemplazado por fondo + texto). |
| `tauri/src/components/EquipmentStatus.tsx` | Eliminar (solo se usaba en el footer). |
| `tauri/src-tauri/tauri.conf.json` | `titleBarStyle`, `hiddenTitle`, `theme` de la ventana main. |

## Verificación

- `npm run build` en `tauri` (tsc + vite) sin errores.
- `cargo check` en `tauri/src-tauri` sin errores nuevos.
- Captura a 1280×800 de la pantalla principal en los tres estados
  (espera serie, serie grande, E-stop) para confirmar centrado y ausencia de
  banner inferior.
- Build completo `npm run tauri build` antes de publicar v1.5.2.

## Riesgos

- `titleBarStyle: Overlay` es solo Windows: en otros SO no cambia nada. La app
  es Windows 11 en la estación, sin impacto.
- Auto-ocultado del dock: si el operador pierde la referencia del toque, el
  dock reaparece al tocar cualquier punto (mismo gesto que muestra los chips).
- Sin modal de E-stop: el texto gris y el fondo son la única señal. Se refuerza
  con `PARO DE EMERGENCIA` grande y fijo, y el bloqueo eléctrico ya lo aplica
  el backend.
