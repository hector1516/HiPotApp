# Plan de ajuste UI a estilo demo (`docs/ui-demo.html`)

> **Para agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) o superpowers:executing-plans para implementar este plan tarea por tarea. Steps usan checkbox (`- [ ]`) syntax para tracking.

**Goal:** Que la app Tauri `HiPotApp` coincida visualmente con `docs/ui-demo.html` (STATION full-bleed oscuro, topbar oculto por defecto, dock oculto con magnificación, fondos animados IMG_16xx, valores grandes, estación-foot, dock al estilo demo, sin barra legacy).

**Architecture:** Mantener la estructura React + Tauri existente. Solo tocar la capa de presentación: `App.tsx` (shell), `styles.css` (tokens globales), `HomeScreen.tsx` (página principal STATION), `AppDock.tsx`, `DeviceBackdrop.tsx`, `ManualScreen.tsx`, `AdminPanel.tsx`, `BootGate.tsx`. No tocar backend ni comandos Tauri.

**Tech Stack:** React 18 + TypeScript + Vite + Framer Motion + CSS (archivos existentes).

**Spec:** `docs/ui-demo.html` (fuente autoritativa de diseño), `docs/REDESIGN-PLAN.md`, `docs/HERO-ASSETS.md`, `docs/BACKDROP-ASSETS.md`.

## Global Constraints

- Fondo oscuro `#05080d` full-bleed; nunca blanco/gris claro.
- Topbar oculto por defecto (`opacity:0`, `translateY(-100%)`), aparece con `.show-chrome`.
- Chips de estado centrados y ocultos por defecto, aparecen con `.show-chrome`.
- Footer/barra legacy eliminada; solo `station-foot` fina dentro del main.
- Fondos animados `IMG_16xx` con `position: fixed`, `pointer-events: none`, opacidad ~0.18–0.24 (E-stop ~0.85).
- Valores enormes (voltaje, corriente) centrados; número tabular.
- Dock oculto por defecto, aparece en touch/click con magnificación macOS.
- Todas las pantallas secundarias (Manual, Admin, Boot, E-stop) como ventanas/overlay, no dentro de STATION.
- `prefers-reduced-motion` respetado.

## Review Focus

1. Fondo blanco/gris claro en `body` o `.app-shell` → debe ser oscuro `#05080d`.
2. Topbar siempre visible → debe ocultarse por defecto y mostrarse solo con `show-chrome`.
3. Barra legacy abajo ("LOADED, EQUIPOS, PLC...") → eliminar.
4. Fondo de imagen no se ve / muy pequeño → `DeviceBackdrop` debe cubrir todo con `object-fit: cover`.
5. Valores pequeños → deben ser `clamp(92px, 14vw, 176px)` para voltaje, etc.
6. Dock siempre visible → debe ocultarse y aparecer en touch.
7. Padding-bottom 72px del shell → eliminar (causa espacio sobrante abajo).

---

### Task 1: Shell y topbar estilo demo en `App.tsx`

**Files:**
- Modify: `tauri/src/App.tsx`

**Interfaces:**
- Consumes: estado `estop`, `health`, `cycleActive`, `view` (existentes).
- Produces: clase `.show-chrome` en body cuando corresponda, `AppDock` con `visible` controlado, sin footer legacy.

- [ ] **Step 1: Reemplazar topbar legacy por topbar demo oculto**

```tsx
// En el return de App, reemplazar <header className="app-topbar">...</header>
// por:
<header className={`topbar${showChrome ? ' show-chrome' : ''}`}>
  <div className="brand">...</div>
  <div className="chips">...</div>
  <span className="spacer"></span>
</header>
```

- [ ] **Step 2: Eliminar footer legacy y `padding-bottom: 72px` de `.app-shell`**
- [ ] **Step 3: Agregar `show-chrome` al body cuando el usuario toque la pantalla (o timer corto) para mostrar topbar/chips**
- [ ] **Step 4: Verificar `npm run build` pasa sin errores TS**

---

### Task 2: Tokens globales oscuros en `styles.css`

**Files:**
- Modify: `tauri/src/styles.css`

**Interfaces:**
- Consumes: ninguna.
- Produces: variables CSS oscuras (`--bg: #05080d`, `--surface: #0b121d`, texto claro) aplicables a toda la app.

- [ ] **Step 1: Cambiar `--bg` de `#eef2f7` a `#05080d`**
- [ ] **Step 2: Cambiar `--surface` de `#ffffff` a `#0b121d`**
- [ ] **Step 3: Cambiar texto de oscuro a claro (`--text: #edf4ff`)**
- [ ] **Step 4: Ajustar `--accent` a naranja `#f59e0b` (demo)**
- [ ] **Step 5: Verificar `npm run build` pasa**

---

### Task 3: DeviceBackdrop con fondos animados IMG_16xx

**Files:**
- Modify: `tauri/src/components/DeviceBackdrop.tsx`, `tauri/src/device-backdrop.css`

**Interfaces:**
- Consumes: prop `device`, `result`, `estop`.
- Produces: elemento `img`/`div` con `position: fixed`, `inset: 0`, `z-index: 0`, `object-fit: cover`, `pointer-events: none`, opacidad baja.

- [ ] **Step 1: Asegurar que `DeviceBackdrop` renderiza `IMG_1590.png` para idle, `IMG_1601–1607.gif` para equipo/hipot, `IMG_1609.gif` PASS, `IMG_1608.gif` FAIL, `IMG_1610.gif` E-stop**
- [ ] **Step 2: Aplicar `opacity: 0.24` para estados normales, `0.85` para E-stop**
- [ ] **Step 3: Respetar `prefers-reduced-motion` (PNG estático)**
- [ ] **Step 4: Insertar `<DeviceBackdrop>` como primera capa dentro de `.app-shell`, detrás del contenido**
- [ ] **Step 5: Verificar que la imagen cubre toda la pantalla (no pequeña)**

---

### Task 4: HomeScreen rehacer a estilo STATION demo

**Files:**
- Modify: `tauri/src/pages/HomeScreen.tsx`, `tauri/src/pages/station-redesign.css`

**Interfaces:**
- Consumes: `recipe`, `values`, `phase`, `step` (vía props de App).
- Produces: valores grandes (`1.50 kV`, `4.216 mA`), cuenta regresiva, componente strip, station-foot fina.

- [ ] **Step 1: Reemplazar el contenido actual por la estructura `.station-main` del demo (`eyebrow`, `live-state`, `live-value`, `live-current`, `live-detail`, `time-progress`, `component-strip`)**
- [ ] **Step 2: Aplicar `font-variant-numeric: tabular-nums` a los valores numéricos**
- [ ] **Step 3: Agregar `station-foot` con `meta` (receta, serie, lote, voltaje) y `foot-right`**
- [ ] **Step 4: Ocultar `component-strip` cuando no hay prueba eléctrica (`hidden` class)**
- [ ] **Step 5: Verificar `npm run build` pasa**

---

### Task 5: Dock oculto con magnificación macOS en `AppDock.tsx`

**Files:**
- Modify: `tauri/src/components/AppDock.tsx`, `tauri/src/styles.css`

**Interfaces:**
- Consumes: `visible`, `onNavigate`, `onManual`, etc. (existentes).
- Produces: dock con `opacity:0` por defecto, magnificación 1.45× centro / 1.15× vecinos, líquido animado.

- [ ] **Step 1: Asegurar que el dock está `visible={false}` por defecto y aparece en `pointerdown` en cualquier parte de la pantalla**
- [ ] **Step 2: Aplicar macOS magnification: center 1.45×, distance 1 → 1.15×, distance 2 → 1.05×**
- [ ] **Step 3: Fondo líquido animado (`dockLiquidShift` keyframes, 8s ease-in-out)**
- [ ] **Step 4: Tooltips en hover/focus**
- [ ] **Step 5: Separadores entre grupos (Inicio/Manual/Debug | Historial/Reimprimir/Logs | Configurar)**
- [ ] **Step 6: Sin botones de prueba/demo (no hay "Simular paro de emergencia", ni "Boot demo", ni botones de estado ficticio). Solo botones funcionales reales: Inicio, Manual, Debug, Historial, Reimprimir, Logs, Configurar.**
- [ ] **Step 7: Auto-hide tras 3.5s de inactividad**
- [ ] **Step 7: Verificar `npm run build` pasa**

---

### Task 6: ManualScreen como ventana separada estilo demo

**Files:**
- Modify: `tauri/src/pages/ManualScreen.tsx`, `tauri/src/pages/manual-redesign.css`

**Interfaces:**
- Consumes: `recipe`, `hardwareReady` (existentes).
- Produces: panel Hipot grande (relleno líquido al mantener presionado), cuadrícula de dispositivos, sin tablas de variables ni secciones admin.

- [ ] **Step 1: Eliminar paneles extra (PLC tags, AppVariableMap, etiquetas, LiveHardwarePanel duplicado)**
- [ ] **Step 2: Panel Hipot como botón de retención con relleno líquido (`manual-hipot`)**
- [ ] **Step 3: Cuadrícula de dispositivos (`device-grid`) con valores grandes y rango DENTRO/FUERA**
- [ ] **Step 4: Selector discreto de receta y voltaje, botón "Probar impresión"**
- [ ] **Step 5: Verificar `npm run build` pasa**

---

### Task 7: AdminPanel como ventana separada con Branched Menu

**Files:**
- Modify: `tauri/src/pages/AdminPanel.tsx`, `tauri/src/pages/admin-branched.css`

**Interfaces:**
- Consumes: `adminBatch` (existente).
- Produces: navegación lateral con tronco vertical y ramas (Recetas, PLC, Hipot, Impresión, Base de datos, Sistema), sticky context header.

- [ ] **Step 1: Mantener solo las 6 categorías principales; fusionar Salidas+Mapeo**
- [ ] **Step 2: Estilo branched menu (línea vertical, ramas expandibles)**
- [ ] **Step 3: Abrir como ventana separada, no dentro de STATION**
- [ ] **Step 4: Verificar `npm run build` pasa**

---

### Task 8: BootGate como Thought Line inline

**Files:**
- Modify: `tauri/src/components/BootGate.tsx`, `tauri/src/components/boot-thought.css`

**Interfaces:**
- Consumes: estados de servicios (DB, SQL, remoto) existentes.
- Produces: pasos con reloj vivo, cadena, resumen final en línea.

- [ ] **Step 1: Asegurar que BootGate es un overlay compacto semitransparente, no una pantalla aparte**
- [ ] **Step 2: Reloj vivo animado y cadena de pasos (App, SQL, HiPotDB, PLC, Hipot)**
- [ ] **Step 3: Se retira solo si todo OK; ofrece Configurar SQL / Reintentar si hay error**
- [ ] **Step 4: Verificar `npm run build` pasa**

---

### Task 9: E-stop full-screen con IMG_1610 y texto circular

**Files:**
- Modify: `tauri/src/components/EmergencyStopOverlay.tsx`, `tauri/src/App.tsx`

**Interfaces:**
- Consumes: estado `estop.active` (existente).
- Produces: fondo full-screen `IMG_1610.gif`, texto circular animado, flecha al botón físico, botón "Reconocer y cerrar", bloquea acciones eléctricas.

- [ ] **Step 1: Fondo full-screen `IMG_1610.gif` (no card pequeña)**
- [ ] **Step 2: Texto circular animado en el botón de paro**
- [ ] **Step 3: Bloquear acciones eléctricas/Hipot/pruebas; permitir admin/nav/print/logs**
- [ ] **Step 4: No se cierra por software; solo libera con botón físico**
- [ ] **Step 5: Verificar `npm run build` pasa**

---

### Task 9b: Verificación final y build

**Files:**
- Modify: ninguno (solo comandos de verificación).

- [ ] **Step 1: `npm run build` pasa (tsc --noEmit + vite build)**
- [ ] **Step 2: `npm run tauri build` genera instalador NSIS**
- [ ] **Step 3: Comparar screenshots 1280×800 y 800×600 contra `docs/ui-demo.html`**
- [ ] **Step 4: Confirmar que no queda barra legacy, topbar oculto, fondo oscuro full-bleed**
- [ ] **Step 5: Commit de los cambios**

---

**Acceptance criteria:**
- La estación se entiende sin leer manual.
- El valor del Hipot domina la pantalla.
- PASS/FAIL se reconoce a distancia.
- El operador no ve botones administrativos en STATION.
- Las opciones se abren fuera de la estación (ventanas separadas).
- Boot no muestra CMD ni bloquea innecesariamente.
- Manual cabe en una pantalla.
- Admin conserva funciones y mejora lectura.
- Ningún cambio de UI rompe interlocks, paro de emergencia, apagado o trazabilidad.
