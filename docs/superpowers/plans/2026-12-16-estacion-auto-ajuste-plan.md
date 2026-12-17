# Ajuste pantalla principal automática (v1.5.2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pantalla principal automática que espera número de serie, muestra la serie grande al escanear, pide batch y arranca la prueba; sin banner inferior, con dock auto-oculto, E-stop sin modal y sin barra de título blanca.

**Architecture:** Se reusa el flujo de estados ya existente en `App.tsx` (`step`, `phase`, `serial`, `batch`, `scanSerial`, `scanBatch`). `HomeScreen` pasa a dibujar el prompt real según ese estado. `AppDock` (ya implementado, nunca montado) se monta con auto-ocultado por `pointerdown`. `EmergencyStopOverlay` se elimina: el E-stop queda como fondo `DeviceBackdrop estop` + texto gris en la pantalla activa.

**Tech Stack:** Tauri v2, React 18 + TypeScript, Vite, framer-motion, CSS plano por componente.

**Spec:** `docs/superpowers/specs/2026-12-16-estacion-auto-ajuste-design.md`

## Global Constraints

- Pantalla objetivo: 1280×800 @ 100% de escala.
- No tocar lógica de test, PLC, Hipot, impresión ni base de datos.
- No añadir botones de prueba/demo a la app real.
- No tocar `src-tauri/src/**` (Rust) en este plan.
- Copia visible: español. Tono industrial, discreto.
- Fondos: `IMG_1610.gif` para E-stop (PNG con `prefers-reduced-motion`).
- No cambiar versión a 1.5.2 hasta completar todos los tasks y verificar.
- Comandos de build: `npm run build` desde `tauri/`; `cargo check` desde `tauri/src-tauri/`.

## Review Focus

- Escaneo de serie con caracteres en minúsculas o espacios: debe normalizarse a mayúsculas y recortarse antes de enviarse.
- Escaneo de serie que resuelve modelo distinto al cargado (`resolve_model_by_serial`): la serie escaneada debe seguir mostrándose grande aunque cambie la receta.
- Operator sin receta cargada: la pantalla debe permitir elegir modelo antes de pedir serie, no quedarse en bucle.
- Operator con E-stop activo que intenta iniciar prueba: el backend ya bloquea; la UI no debe habilitar ni ocultar ese bloqueo.
- Window resize a 800×600 (mínimo de `tauri.conf.json`): el recuadro de escaneo y la serie grande deben seguir cabiendo sin scroll horizontal.

---


**Files:**
- Create: `tauri/src/components/ScanField.tsx`
- Modify: `tauri/src/pages/HomeScreen.tsx`
- Modify: `tauri/src/pages/station-redesign.css`

**Interfaces:**
- Consumes: `onScan: (code: string) => void`; evento global `show-virtual-keyboard` con `detail.layout: 'text'`.
- Produces: componente `<ScanField onScan={fn} placeholder={string} disabled={boolean} autoFocus={boolean} />` que normaliza a mayúsculas y recorta, confirma con Enter, y muestra botón de teclado en pantalla.

- [x] **Step 1: Crear `tauri/src/components/ScanField.tsx`**

Componente con input de texto (`autoComplete="off"`, `spellCheck={false}`, `inputMode="text"`), botón teclado en pantalla a la izquierda que despacha:

```ts
window.dispatchEvent(new CustomEvent('show-virtual-keyboard', { detail: { layout: 'text' } }));
```

Al confirmar (`Enter`/`NumpadEnter`): `const code = v.trim().toUpperCase(); if (code) { onScan(code); setV(''); }`. Sin botón OK. Clase raíz `scan-field`.

- [x] **Step 2: Verificar que el componente compila**

Run: `cd tauri && npm run build`
Expected: PASS. Si falla por `ScanField` no importado todavía, es esperado: el build se vuelve a pasar en Step 4.

- [x] **Step 3: Usar `ScanField` en `HomeScreen` para el paso de serie**

En `tauri/src/pages/HomeScreen.tsx`: sustituir el bloque de escaneo por `<ScanField onScan={onScanSerial} placeholder="Escanea el número de serie" />` cuando `step === stepNumber('serial')` (importar `stepNumber` de `../config/autoSteps`). Añadir prop `onScanBatch` ya existente al flujo.

- [x] **Step 4: Añadir estilos en `station-redesign.css`**

```css
.scan-field { display: flex; align-items: center; gap: 8px; width: min(440px, 100%); }
.scan-field input { flex: 1; min-width: 0; min-height: 44px; text-align: center;
  text-transform: uppercase; letter-spacing: .06em; font-weight: 800; }
.scan-field .scan-kb { width: 44px; height: 44px; flex-shrink: 0; }
```

- [x] **Step 5: Verificar build**

Run: `cd tauri && npm run build`
Expected: PASS (`✓ built in ...`).

- [x] **Step 6: Commit**

```bash
git add tauri/src/components/ScanField.tsx tauri/src/pages/HomeScreen.tsx tauri/src/pages/station-redesign.css
git commit -m "feat(home): recuadro de escaneo discreto con teclado en pantalla"
```

---


**Files:**
- Modify: `tauri/src/pages/HomeScreen.tsx`
- Modify: `tauri/src/pages/station-redesign.css`
- Modify: `tauri/src/App.tsx` (pasar `batch` y `step` ya presentes)

**Interfaces:**
- Consumes: props existentes `step`, `recipe`, `models`, `selectedModel`, `serial`, `batch`, `onSelectModel`, `onChangeModel`, `onScanSerial`, `onScanBatch`.
- Produces: `HomeScreen` con cuatro estados visualmente distintos: (a) sin receta → selector de modelo; (b) con receta, sin serie → "ESPERANDO NÚMERO DE SERIE" + `ScanField`; (c) con serie → serie grande + `ScanField` de batch; (d) E-stop → texto gris.

- [x] **Step 1: Definir estados en `HomeScreen`**

Derivar del prop `step` (usar `stepNumber` de `../config/autoSteps`):

```ts
const stepModel = stepNumber('model');      // 1
const stepSerial = stepNumber('serial');    // 2
const stepBatch = stepNumber('batch');      // 3
```

- [x] **Step 2: Estado sin receta (`step === stepModel`)**

Mostrar eyebrow "Prueba automática", texto grande "ELIGE RECETA", y un `<select className="input">` con `models` (`option value={m.model}`) que llama `onSelectModel`. Botón fantasma "Cambiar receta" solo cuando hay receta cargada.

- [x] **Step 3: Estado esperando serie (`step === stepSerial`)**

Mostrar `live-state` = "ESPERANDO NÚMERO DE SERIE" (texto grande, color muted, sin números de kV/mA). Debajo, `<ScanField onScan={onScanSerial} placeholder="Escanea el número de serie" autoFocus />`. Debajo, botón fantasma "Cambiar receta" (`onChangeModel`).

- [x] **Step 4: Estado con serie (`step === stepBatch`)**

Mostrar la serie en grande: `<div className="serial-hero">{serial}</div>` con `font-size: clamp(56px, 9vw, 128px)`, `font-weight: 900`, `letter-spacing: -.05em`. Debajo, `live-state` = "ESCANEA BATCH" y `<ScanField onScan={onScanBatch} placeholder="Escanea el lote" />`.

- [x] **Step 5: Estado E-stop**

`HomeScreen` lee `useDevices()` (`devices.data.estop?.active`). Si activo: sustituir el bloque central por texto `PARO DE EMERGENCIA` en `var(--st-red)` atenuado (`opacity: .72`), sin recuadro de escaneo.

- [x] **Step 6: Quitar valores falsos de la espera**

Eliminar de la rama de espera `live-value` (kV), `live-current` (mA), `time-progress` y `component-strip`. Esos valores solo existen durante la prueba, en `TestScreen`. Mantener `station-foot` con Receta/Serie/Lote/Voltaje.

- [x] **Step 7: Estilos nuevos en `station-redesign.css`**

```css
.station-select { width: min(440px, 100%); }
.serial-hero { font-size: clamp(56px, 9vw, 128px); font-weight: 900; letter-spacing: -.05em;
  line-height: .95; color: var(--st-text); text-align: center; word-break: break-all; }
.station-ghost-btn { background: none; border: 0; color: var(--st-muted-2); font-size: 11px;
  font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.station-ghost-btn:hover { color: var(--st-text); }
.station-estop-text { color: var(--st-red); opacity: .72; font-size: clamp(28px, 4vw, 52px);
  font-weight: 900; letter-spacing: .05em; }
```

- [x] **Step 8: Verificar build**

Run: `cd tauri && npm run build`
Expected: PASS.

- [x] **Step 9: Commit**

```bash
git add tauri/src/pages/HomeScreen.tsx tauri/src/pages/station-redesign.css tauri/src/App.tsx
git commit -m "feat(home): estados espera serie, serie grande y batch sin valores previos"
```

---


**Files:**
- Modify: `tauri/src/App.tsx`
- Modify: `tauri/src/styles.css`

**Interfaces:**
- Consumes: componente `AppDock` existente en `tauri/src/components/AppDock.tsx` con props `view`, `disabled`, `visible`, `onNavigate`, `onManual`, `onHistory`, `onReprint`, `onLog`, `onConfig`, `onMouseEnter`, `onMouseLeave`.
- Produces: dock renderizado en `App.tsx` con `visible={dockVisible}`; se elimina el `<footer className="app-footer">`.

- [x] **Step 1: Estado `dockVisible` en `App.tsx`**

```ts
const [dockVisible, setDockVisible] = useState(false);
```

- [x] **Step 2: Mostrar dock al tocar cualquier punto**

En el `useEffect` existente de `pointerdown` (línea ~247, el que ya usa `showChrome`), añadir:

```ts
setDockVisible(true);
const dockId = window.setTimeout(() => setDockVisible(false), 3500);
timers.current.push(dockId);
```

- [x] **Step 3: Renderizar `AppDock`**

Colocar justo antes de `</main>` o después del `</main>`, dentro de `.app-shell`:

```tsx
<AppDock
  view={view}
  disabled={cycleActive}
  visible={dockVisible}
  onNavigate={(v) => { if (v === 'admin') setGateTarget('config'); else if (v === 'manual') { adminBatch ? setView('manual') : setGateTarget('manual'); } else setView(v); }}
  onManual={() => (adminBatch ? setView('manual') : setGateTarget('manual'))}
  onHistory={() => setShowHistory(true)}
  onReprint={() => setShowReprint(true)}
  onLog={() => setShowLog(true)}
  onConfig={() => setGateTarget('config')}
  onMouseEnter={() => setDockVisible(true)}
  onMouseLeave={() => {}}
/>
```

- [x] **Step 4: Quitar el footer legacy**

Eliminar el bloque completo `<footer className="app-footer">…</footer>` (líneas ~1230-1258) y el import de `EquipmentStatus`. Borrar `tauri/src/components/EquipmentStatus.tsx`.

- [x] **Step 5: Limpiar CSS del footer**

En `tauri/src/styles.css`, eliminar las reglas `.app-footer {…}`, `.footer-equipment {…}`, `.footer-equipment-label {…}`, `.footer-equipment .equip-item {…}`, `.footer-equipment .dot {…}`, `.footer-equipment .dot.ok {…}`, `.footer-equipment .dot.bad {…}`, y la regla `body.kb-open .app-footer {…}`. No tocar `.app-topbar`.

- [x] **Step 6: Verificar build**

Run: `cd tauri && npm run build`
Expected: PASS, sin warnings de `EquipmentStatus` ni `AppDock` sin usar.

- [x] **Step 7: Commit**

```bash
git add tauri/src/App.tsx tauri/src/styles.css tauri/src/components/EquipmentStatus.tsx
git commit -m "feat(shell): dock auto-oculto y eliminación del banner inferior"
```

---


**Files:**
- Modify: `tauri/src/App.tsx`
- Delete: `tauri/src/components/EmergencyStopOverlay.tsx`
- Modify: `tauri/src/styles.css`
- Modify: `tauri/src/pages/TestScreen.tsx`

**Interfaces:**
- Consumes: `DeviceBackdrop` con prop `estop` (ya renderizado en `App.tsx` línea ~1030).
- Produces: `App.tsx` sin `EmergencyStopOverlay`; `TestScreen` con texto E-stop en gris coherente con `HomeScreen`.

- [x] **Step 1: Quitar el modal del shell**

En `tauri/src/App.tsx`: borrar la línea `{estop.active && <EmergencyStopOverlay connected={estop.connected} />}` y el import de `EmergencyStopOverlay`. Borrar el archivo `tauri/src/components/EmergencyStopOverlay.tsx`.

- [x] **Step 2: Limpiar CSS del modal**

En `tauri/src/styles.css`, eliminar el bloque-comment `/* emergency stop (demo style: estop-layer) */` con sus reglas `.estop-layer`, `.estop-physical`, `.estop-card.simple`, `.estop-core-wrap` (duplicado), `.estop-circular` (duplicado), `.estop-core`, `.estop-title`, `.estop-sub`, `.estop-meta-simple`, `.estop-actions-simple`. Conservar `.estop-overlay`, `.estop-banner`, `.estop-pulse`, `.estop-button`, `.estop-hint`, `.estop-arrow`, `.estop-ack` (los usa otra ruta de UI) y `@keyframes estopRingSpin` (lo referencia `TestScreen`).

- [x] **Step 3: Unificar texto E-stop en `TestScreen`**

En `tauri/src/pages/TestScreen.tsx`, el bloque `devices.data.estop?.active` ya existe (línea ~85): cambiar la clase `station-live-state run` por `station-estop-text` y `station-live-value estop-locked-value` por un `<div className="station-estop-text">ESTACIÓN BLOQUEADA</div>`.

- [x] **Step 4: Verificar build**

Run: `cd tauri && npm run build`
Expected: PASS.

- [x] **Step 5: Verificar backend intacto**

Run: `cd tauri/src-tauri && cargo check`
Expected: `Finished dev profile ...` sin errores nuevos. El bloqueo eléctrico sigue en Rust (`estop_status`, `estop_acknowledge`); este task no lo toca.

- [x] **Step 6: Commit**

```bash
git add tauri/src/App.tsx tauri/src/styles.css tauri/src/pages/TestScreen.tsx
git rm tauri/src/components/EmergencyStopOverlay.tsx
git commit -m "feat(estop): E-stop como fondo y texto, sin modal bloqueante"
```

---


**Files:**
- Modify: `tauri/src-tauri/tauri.conf.json`

**Interfaces:**
- Consumes: schema de ventana Tauri v2 (`titleBarStyle`, `hiddenTitle`, `theme`).
- Produces: ventana `main` sin franja blanca de título.

- [x] **Step 1: Editar la ventana `main`**

En `tauri/src-tauri/tauri.conf.json`, dentro del objeto de la ventana con `"label": "main"`, añadir:

```json
"titleBarStyle": "Overlay",
"hiddenTitle": true,
"theme": "Dark"
```

No tocar la ventana `splash`.

- [x] **Step 2: Verificar que Tauri acepta el schema**

Run: `cd tauri/src-tauri && cargo check`
Expected: PASS. Un `titleBarStyle` inválido falla en compilación de `tauri-build`.

- [x] **Step 3: Verificar config JSON**

Run: `cd tauri/src-tauri && cargo tauri build --no-bundle` no es necesario aquí; validar con `node -e "JSON.parse(require('fs').readFileSync('tauri.conf.json','utf8'))"` desde `tauri/src-tauri/`.
Expected: imprime `ok`.

- [x] **Step 4: Commit**

```bash
git add tauri/src-tauri/tauri.conf.json
git commit -m "feat(window): overlay de título oscuro sin franja blanca"
```

---


**Files:**
- Modify: `docs/superpowers/plans/2026-12-16-estacion-auto-ajuste-plan.md` (checkmarks)

**Interfaces:**
- Consumes: Tasks 1-5 completas.
- Produces: evidencia de build verde y captura a 1280×800.

- [x] **Step 1: Build de frontend**

Run: `cd tauri && npm run build`
Expected: PASS.

- [x] **Step 2: Build de Rust**

Run: `cd tauri/src-tauri && cargo check`
Expected: PASS.

- [x] **Step 3: Captura visual a 1280×800**

Run: `cd tauri && npm run dev` (background), esperar a que Vite sirva en `http://localhost:1420`, y capturar con Chrome DevTools a viewport 1280×800 en los estados: (a) esperando serie, (b) serie escaneada grande, (c) E-stop.
Expected: sin banner inferior, dock oculto por defecto, recuadro centrado y discreto, serie grande legible, sin franja blanca arriba.

- [x] **Step 4: Build de instalador**

Run: `cd tauri && npm run tauri build`
Expected: instalador generado en `tauri/src-tauri/target/release/bundle/nsis/`.
Resultado: `HiPotApp_1.5.2_x64-setup.exe` (54.965.951 bytes, SHA256 `979EF8CE6D7E668E1AAE28605C3536AD6FD6A8C634E619CEB4305AC01AD4D7C3`) y `.sig` firmado (436 bytes).

- [x] **Step 5: Commit de plan marcado**

```bash
git add docs/superpowers/plans/2026-12-16-estacion-auto-ajuste-plan.md
git commit -m "docs(plan): marcar plan v1.5.2 completado"
```
