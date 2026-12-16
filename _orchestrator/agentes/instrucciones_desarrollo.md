# Instrucciones de Desarrollo — HiPotApp

> **Para**: Todos los agentes que trabajen en HiPotApp
> **Versión**: 1.0
> **Fecha**: 2026-12-09

---

## 1. Principios Generales

### 1.1 Contexto Primero
- **Siempre** leer `_orchestrator/proyectos/HiPotApp.md` antes de empezar
- **Siempre** consultar `docs/ui-demo.html` como referencia visual obligatoria
- **Nunca** editar código sin entender el flujo completo (ver `docs/ARCHITECTURE.md` y `docs/FLUJO-AUTOMATICO-V2.md`)

### 1.2 Reglas de Oro (No Negociables)

| Regla | Descripción |
|-------|-------------|
| **No romper interlocks** | E-stop, `plc_abort`, `hipot_abort`, apagado salidas son sagrados |
| **No borrar clases clave** | `manual-panel`, `admin-panel` — requeridas para lógica teclado |
| **No cambiar firmas Tauri** | `invoke` signatures son contrato con backend Rust |
| **No hardcodear secretos** | Tokens, passwords, credenciales → variables de entorno |
| **Touch-first siempre** | 1280×800 mínimo, targets ≥44px, guantes |
| **Reduced-motion** | Respetar `prefers-reduced-motion` en todas las animaciones |

### 1.3 Flujo de Trabajo

```
1. LEER contexto (_orchestrator/proyectos/HiPotApp.md + docs/ui-demo.html)
2. ENTENDER el cambio (qué pantalla, qué estado, qué assets)
3. PLANEAR (writing-plans skill si es multi-paso)
4. IMPLEMENTAR (pequeños commits, build pasando cada vez)
5. VERIFICAR (npm run build + visual check en 1280×800 y 800×600)
6. DOCUMENTAR (actualizar bitácora, decisiones, fichas)
```

---

## 2. Estructura de Pantallas (IDs Oficiales)

Usar **siempre** estos IDs en commits, tickets, comentarios:

| ID | Pantalla | Archivo Principal |
|----|----------|-------------------|
| `APP-SPLASH` | Splash inicial | `tauri/src/splash.tsx` |
| `APP-BOOTGATE` / `BOOT` | Arranque / Thought Line | `components/BootGate.tsx` |
| `STATION` / `APP-HOME` | Home full-bleed | `pages/HomeScreen.tsx` |
| `STATION` / `APP-TEST` | Test full-bleed (Hipot/Eléctrica) | `pages/TestScreen.tsx` |
| `STATION` / `APP-RESULT` | Resultado full-bleed | `pages/ResultScreen.tsx` |
| `MANUAL` | Ventana Manual | `pages/ManualScreen.tsx` |
| `ADMIN` | Branched Menu | `pages/AdminPanel.tsx` |
| `OVL-ESTOP` / `E-STOP` | Paro emergencia full-screen | `components/EmergencyStopOverlay.tsx` |
| `APP-DOCK` / `DOCK` | Dock oculto | `components/AppDock.tsx` |
| `NOTIFICATION-BELL` | Campana notificaciones | `components/NotificationBell.tsx` |
| `DEVICE-BACKDROP` | Fondos animados | `components/DeviceBackdrop.tsx` |

**Nota**: `STATION` reemplaza a `APP-HOME`, `APP-TEST`, `APP-RESULT` — son **una sola pantalla** con estados.

---

## 3. Estados de STATION

| Estado | Descripción | Fondo / Asset |
|--------|-------------|---------------|
| `IDLE` | Esperando modelo/serie | `IMG_1590.png` (idle base) |
| `LOADED` | Receta cargada, esperando batch | `IMG_1590.png` + overlay receta |
| `HIPOT` | Prueba Hipot corriendo | Device GIFs (`IMG_1601–1606.gif`), `IMG_1607.gif` Hipot |
| `ELECTRICAL` | Prueba eléctrica corriendo | Device GIFs activos |
| `PASS` | Resultado BUENO | `IMG_1609.gif` (PASS) + tinte verde |
| `FAIL` | Resultado MALO | `IMG_1608.gif` (FAIL) + tinte rojo |
| `E-STOP` | Paro emergencia | `IMG_1610.png` full-screen |

---

## 4. Assets — Referencia Rápida

Ubicación: `tauri/public/backdrops/`

| Archivo | Uso | Estado STATION |
|---------|-----|----------------|
| `IMG_1590.png` | Base idle | `IDLE`, `LOADED` |
| `IMG_1601.gif` | FAN | `HIPOT`, `ELECTRICAL` |
| `IMG_1602.gif` | DOOR | `HIPOT`, `ELECTRICAL` |
| `IMG_1603.gif` | FRAME | `HIPOT`, `ELECTRICAL` |
| `IMG_1604.gif` | DRAIN | `HIPOT`, `ELECTRICAL` |
| `IMG_1605.gif` | DEFROST | `HIPOT`, `ELECTRICAL` |
| `IMG_1606.gif` | LIGHT | `HIPOT`, `ELECTRICAL` |
| `IMG_1607.gif` | Hipot tester | `HIPOT` |
| `IMG_1608.gif` | FAIL | `FAIL` |
| `IMG_1609.gif` | PASS | `PASS` |
| `IMG_1610.png` | E-stop | `E-STOP` |

**Regla**: `DeviceBackdrop.tsx` maneja transiciones crossfade 350–500ms.

---

## 5. Admin — Branched Menu (6 Categorías)

```
Configuración
├─ Recetas
├─ PLC
├─ Hipot
├─ Impresión
├─ Base de datos
└─ Sistema
```

Cada categoría = sub-pestañas internas. **No** tabs planos 13+.
Header contextual sticky muestra ruta: `Configuración > PLC > Calibración`

---

## 6. Boot — Thought Line

- Overlay compacto semitransparente
- Fondo app visible detrás (`IMG_1590.png`)
- % animado grande
- Lista servicios: SQL Local, SQL Browser, BD Local, Remoto, Hipot, PLC
- Reloj vivo
- Cadena de pasos con estado
- Si todo OK → se retira solo
- Si error → `Configurar SQL` + `Reintentar`
- Al terminar → se pliega a **una línea resumen**

---

## 7. E-Stop — Comportamiento Exacto

| Qué HACE | Qué NO HACE |
|----------|-------------|
| Full-screen `IMG_1610.png` | Popup/modal pequeño |
| Texto corto: "PARO DE EMERGENCIA" | Textos largos explicativos |
| Flecha ↓ al botón físico | Botones extra |
| Un solo botón: `Reconocer y cerrar` | `Cancelar`, `Ignorar` |
| Bloquea **acciones eléctricas** | Bloquea admin/nav/print/logs |
| Envía `plc_abort` + `hipot_abort` | Solo UI |
| No se cierra sin liberación física PLC | Auto-cerrar |

---

## 8. Dock — Hidden Gooey Nav

- **Oculto por defecto** (no visible al arrancar)
- Aparece **solo al tocar/click** en pantalla
- macOS magnification (iconos crecen al hover)
- Animación líquida ("gooey") entre iconos
- Fondo líquido translúcido
- Tooltips en hover
- Iconos: Manual, Historial, Reimprimir, Ajustes, (más si aplica)
- Se oculta solo tras timeout (3–5s sin interacción)

---

## 9. Notificaciones — Bell + Log Popup

- Campana esquina superior derecha con contador
- Click campana → popup con últimas notificaciones
- Banner superior baja al evento (fecha/hora), se oculta solo
- Touch banner → abre popup Logs completo
- E-stop notification **queda fija** en panel campana

---

## 10. Manual — Ventana Nueva Full-Screen

**Incluye**:
- Consola Hipot grande (voltaje, mA, tiempo, PASS/FAIL)
- Selector discreto receta + voltaje
- Botón `Probar impresión` junto a voltaje
- Grid dispositivos desde receta (tarjetas hold 1.5s, relleno líquido)
- Números grandes por dispositivo
- PLC/Hipot/Print abajo

**NO Incluye** (eliminar de `ManualScreen.tsx`):
- `LiveHardwarePanel`
- `AppVariableMap`
- Mapeo detallado
- Tarjetas superiores duplicadas
- Secciones admin (PLC tags, mapping, labels)

---

## 11. Comandos Verificación Obligatoria

```bash
# Antes de cualquier commit/PR
cd tauri && npm run build

# Build final .exe
cd tauri && npm run tauri build

# Verificar resoluciones
# 1. 1280×800 (producción)
# 2. 800×600 (tablet fallback)
# 3. Touch targets ≥44px
# 4. prefers-reduced-motion (desactivar animaciones en OS)
```

---

## 12. Archivos que NO Tocar Sin Aprobación

| Archivo | Motivo |
|---------|--------|
| `tauri/src/hooks/useDevices.tsx` | Único poller dispositivos — romperlo rompe todo |
| `tauri/src-tauri/src/runtime.rs` | Aborto compartido, E-stop, flag ciclo — seguridad |
| `tauri/src-tauri/src/pc_engine.rs` | Secuencia eléctrica, calibración, voltaje — núcleo |
| `tauri/src-tauri/src/hipot/mod.rs` | Protocolo serial 3865, abort/RESET — hardware |
| `tauri/src-tauri/src/plc/mod.rs` | DB100, bits, S7 — puente PLC |
| `tauri/src-tauri/src/main.rs` | Tauri invoke signatures — contrato frontend/backend |
| `tauri/src/components/DeviceBackdrop.tsx` | Fondos críticos — transiciones, estados |

---

## 13. Git / Commits

- **Conventional Commits**: `feat:`, `fix:`, `refactor:`, `style:`, `docs:`, `test:`, `chore:`
- **Scope**: `[STATION]`, `[MANUAL]`, `[ADMIN]`, `[BOOT]`, `[ESTOP]`, `[DOCK]`, `[BACKDROP]`, `[BELL]`
- **Ejemplo**: `feat[STATION]: full-bleed Home/Test/Result con DeviceBackdrop`

---

## 14. Bitácora y Decisiones

Actualizar **siempre** tras cambios significativos:

- `_orchestrator/bitacora/cambios.md` — Fecha, archivos, qué cambió, tests, commit
- `_orchestrator/bitacora/decisiones.md` — Decisión, alternativas, trade-off, por qué

---

## 15. Skills Recomendados por Tarea

| Tarea | Skill |
|-------|-------|
| Diseñar/pulir UI | `impeccable`, `unslop`, `apple-design` |
| Explorar problema nuevo | `brainstorming` |
| Plan multi-paso | `writing-plans` |
| Ejecutar plan | `executing-plans` |
| Debug sistemático | `systematic-debugging` |
| Test-first | `test-driven-development` |
| Verificar antes de cerrar | `verification-before-completion` |
| Multi-agente paralelo | `dispatching-parallel-agents`, `pmaofog` |
| Documentar en vault | `obsidian-save`, `obsidian-log`, `obsidian-decide` |

---

## 16. Contacto / Escalación

- **Bloqueo técnico**: Crear issue en GitHub con label `blocked`
- **Decisión arquitectura**: Documentar en `bitacora/decisiones.md` + notificar coordinator
- **Seguridad/E-stop**: Parar inmediatamente, no hacer commit, escalar a lead
- **Credenciales expuestas**: Rotar inmediato, no commitear, notificar security

---

## 17. Referencias Rápidas

| Doc | Qué Contiene |
|-----|--------------|
| `_orchestrator/proyectos/HiPotApp.md` | Ficha completa proyecto (LEER PRIMERO) |
| `docs/ui-demo.html` | **Referencia visual principal — abrir en browser** |
| `docs/REDESIGN-PLAN.md` | Plan detallado fases 0–6 |
| `docs/ARCHITECTURE.md` | Capas, flujos críticos, reglas seguridad |
| `docs/FLUJO-AUTOMATICO-V2.md` | Flujo automático v2 paso a paso |
| `docs/UI-SCREENS.md` | Mapa pantallas con IDs oficiales |
| `docs/HERO-ASSETS.md` | Specs assets full-bleed |
| `docs/05-ui-touch.md` | Specs touch 10.1" 1280×800 |
| `docs/07-admin.md` | Admin tabs, import/export, seguridad |
| `docs/AUTOMATIC-MODE.md` | Modo automático referencia |

---

**Fin de instrucciones**. Cualquier duda → leer ficha proyecto + ui-demo.html + consultar coordinator.