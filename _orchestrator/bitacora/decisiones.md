# Decisiones de Diseño — HiPotApp UI Redesign

## 2026-12-09 — Decisiones clave del rediseño a Demo Style

### 1. Arquitectura de pantalla: STATION full-bleed
**Decisión**: Home, Test, Result como una sola pantalla STATION full-bleed con `DeviceBackdrop` dinámico.
**Trade-off**: Simplifica routing pero requiere state management complejo para transiciones de background.
**Alternativa**: Mantener páginas separadas con topbar compartida. Rechazada: rompe inmersión demo.

### 2. Dock oculto hasta touch
**Decisión**: `AppDock` hidden por defecto, aparece en `pointerdown`/`touchstart` con macOS magnification + liquid glass bg.
**Trade-off**: Mejora inmersión visual; riesgo de discoverability en desktop sin touch.
**Alternativa**: Dock siempre visible (estilo actual). Rechazada: no match demo.

### 3. Backgrounds por estado/dispositivo
**Decisión**: `DeviceBackdrop` usa 11 assets en `public/backdrops/`:
- Idle: `IMG_1590.png`
- Devices: `IMG_1601-1606.gif` (FAN, HEATER, LIGHT, etc.)
- Hipot: `IMG_1607.gif`
- PASS: `IMG_1609.gif`
- FAIL: `IMG_1608.gif`
- E-stop: `IMG_1610.png`
**Trade-off**: Assets grandes (GIFs animados); precarga crítica para UX fluida.
**Alternativa**: CSS gradients/animations. Rechazada: demo usa assets reales.

### 4. BootGate → Thought Line
**Decisión**: `BootGate` deja de ser overlay modal; pasa a Thought Line inline con:
- Live clock (top-right)
- Step chain vertical (left)
- Fold to summary on complete
**Trade-off**: Requiere refactor completo del componente; rompe flujo boot actual.
**Alternativa**: Mantener overlay con estilos nuevos. Rechazada: demo muestra inline.

### 5. Manual full-screen dark
**Decisión**: `ManualScreen` full-screen, tema dark, estructura:
- Hipot panel (top)
- Device grid (center)
- PLC tags / Hipot config / Print (bottom tabs)
**Trade-off**: Elimina secciones extra (mapping, labels) que existían en versión actual.
**Alternativa**: Mantener todas las secciones en accordion. Rechazada: demo no las tiene.

### 6. Admin → Branched Menu (6 categorías)
**Decisión**: `AdminPanel` usa Branched Menu con 6 categorías + sticky context header.
**Trade-off**: Navegación distinta a tabs actuales; migración de lógica keyboard (`admin-panel` class preservada).
**Alternativa**: Tabs modernizadas. Rechazada: demo usa Branched Menu.

### 7. E-stop full-screen
**Decisión**: `EmergencyStopOverlay` full-screen `IMG_1610.png`, texto corto, botón "Recognize", bloquea acciones eléctricas (plc_abort, hipot_abort), permite admin/nav/print/logs.
**Trade-off**: Texto gris minimalista vs textos descriptivos actuales; UX más agresiva.
**Alternativa**: Modal con más info. Rechazada: demo es full-screen minimal.

### 8. No topbar / No footer
**Decisión**: Eliminar topbar y footer completamente. Solo brand + clock + status + bell en shell.
**Trade-off**: Pierde navegación persistente; navegación solo via dock hidden.
**Alternativa**: Topbar minimal. Rechazada: demo no tiene topbar.

### 9. `prefers-reduced-motion`
**Decisión**: Respeto total en `styles.css` y `device-backdrop.css`: desactiva magnification, liquid bg, GIF loops, transiciones.
**Trade-off**: GIFs de fondo no se pueden pausar nativamente; requiere swap a PNG estático.
**Alternativa**: Solo desactivar CSS animations. Rechazada: incompleto para GIFs.

### 10. Preservar `manual-panel` / `admin-panel` classes
**Decisión**: Mantener clases CSS para keyboard navigation logic existente.
**Trade-off**: Constrains estructura DOM; limita freedom de layout.
**Alternativa**: Reescribir keyboard logic. Rechazada: riesgo de regresión, out of scope.

### 11. Tauri invoke signatures intactas
**Decisión**: No cambiar signatures de `invoke` (Rust commands). Solo ajustar payloads internos.
**Trade-off**: Limita refactor de backend; mantiene compatibilidad.
**Alternativa**: Rediseñar API Rust. Rechazada: breaking change innecesario.

### 12. Touch targets ≥44px
**Decisión**: Enforzar en todos los componentes interactivos (dock items, botones, tabs).
**Trade-off**: Puede requerir espaciado extra en layouts densos (device grid).
**Alternativa**: 40px como mínimo. Rechazada: HIG Apple y accesibilidad exigen 44px.

### 13. E-stop asset: `IMG_1610.png` (no GIF)
**Decisión**: Corrección detectada en vault audit — `DeviceBackdrop.tsx` y assets reales usan PNG (1.0 MB), no GIF. Todos los docs, briefs y context-pack actualizados.
**Trade-off**: PNG estático vs GIF animado; demo usa imagen fija full-screen.
**Alternativa**: Mantener referencia GIF. Rechazada: asset real es PNG, evitar 404.

### 14. Stack verificado: Rust-only (no Python/FastAPI)
**Decisión**: `docs/01-arquitectura.md` describe diseño legacy (Python). Código real: Tauri 2 + React 18.3 + TypeScript 5.5 + Rust (`rusqlite`, `s7`, `serialport`, `odbc-api`). Vault ficha actualizada con regla "gana el código".
**Trade-off**: Docs legacy conviven como referencia histórica; contexto "legacy" etiquetado.
**Alternativa**: Borrar docs legacy. Rechazada: trazabilidad.

### 15. Chunk size warning (632 KB main bundle)
**Decisión**: Aceptado para MVP. Límite Vite 500 KB superado por `framer-motion`, `konva`, `react-konva` en bundle principal.
**Trade-off**: Carga inicial más lenta en red lenta; no afecta funcionalidad.
**Alternativa**: `manualChunks` en `vite.config.ts` separando vendor/chunks. Diferida a sprint post-MVP.