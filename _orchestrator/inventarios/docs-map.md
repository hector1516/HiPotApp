# Mapa de Documentos — `docs/`

> **Última actualización**: 2026-12-09
> **Fuente de verdad del código**: `tauri/` (Tauri 2 + React 18 + Rust).
> Varios documentos de `docs/` describen el diseño **original** (FastAPI + Python +
> SQLAlchemy). El código actual es **Rust-only** (`rusqlite`, `s7`, `serialport`,
> `odbc-api`). Ver `docs/PLAN-MIGRACION-RUST-COMPLETA.md`.

---

## 1. Documentos maestros

| Doc | Contenido | Vigencia |
|-----|-----------|----------|
| `00-README.md` | Documento maestro: qué es la app, índice de docs, fuentes locales, nota de seguridad (PAT fuera del repo) | Mixta: índice vigente, stack original |
| `01-arquitectura.md` | Stack, diagrama de capas, flujo de datos, seguridad, auto-update, requisitos | **Legacy** (FastAPI/Python) |
| `02-flujo-operador.md` | Flujo paso a paso, estados y colores, secuencia de escaneos, errores, tiempos | Vigente |
| `03-hardware.md` | Panel PC 10.1", PLC S7-1200, Hipot 3865, barcode, direccionamiento PLC | Vigente |
| `04-base-datos.md` | Arquitectura dual local/remoto, tablas, configuración, sincronización | Vigente (esquema), ORM legacy |
| `05-ui-touch.md` | Especificaciones 1280x800, reglas touch, layouts, estados, componentes, tema | Vigente |
| `06-comunicaciones.md` | Protocolos: PLC snap7, Hipot RS-232, barcode HID, SQL, sincronización, tiempos | Vigente (protocolos), librerías legacy |
| `07-admin.md` | Ventana admin: acceso, pestañas, layout, import/export, seguridad | Vigente (rediseño Branched Menu lo reemplaza visualmente) |
| `08-logging-debug.md` | Niveles de log, categorías, formato, uso por módulo, tabla de logs | Vigente |
| `09-impresora-zebra.md` | Zebra ZT231: USB, ZPL II, etiqueta, editor drag & drop, reimpresión | Vigente |
| `10-auto-update.md` | NSIS, GitHub Releases, updater Tauri, keys, workflow, changelog, TODO seguridad | Vigente |

## 2. Arquitectura y flujo (docs sueltos)

| Doc | Contenido |
|-----|-----------|
| `ARCHITECTURE.md` | Vista condensada: capas, flujos críticos, reglas de seguridad, estado de dispositivos, persistencia, limitaciones v1.4.0 |
| `AUTOMATIC-MODE.md` | Modo automático: flujo, rutas de fallo, lo que no se debe romper |
| `FLUJO-AUTOMATICO-V2.md` | Flujo v2: pasos, reglas, parámetros Hipot por receta, recetas de fábrica, PLC precargado, paro de emergencia, modo manual |
| `PLAN-MIGRACION-RUST-COMPLETA.md` | **Migración completa a Rust en un `.exe`**: arquitectura final, inventario real, hallazgos P0, roadmap por fases, mapa de archivos, pruebas, riesgos |
| `REDESIGN-PLAN.md` | Plan de rediseño UI: dirección, navegación, sistema visual, fases, decisiones confirmadas y pendientes |
| `UI-SCREENS.md` | Mapa de pantallas con IDs |
| `DEBUG-CODES.md` | Códigos de la pantalla Debug (pruebas de hardware) |

## 3. PLC

| Doc | Contenido |
|-----|-----------|
| `PLC-PC-IO-MAP.md` | DB100, salidas/entradas digitales y analógicas, lógica de software, calibración, mapa configurable, editor de lógica |
| `PLC-S7-1200-PUT-GET.md` | Diagnóstico "conecta pero no lee": PUT/GET habilitado, DBs de paro, DB1000/DB1001, direcciones leídas |
| `PLC-WATCHDOG.md` | Propuesta de watchdog: riesgo, extensión DB100, lógica OB1/FC, lado PC, criterios de aceptación |

## 4. Assets y referencias visuales

| Doc | Contenido |
|-----|-----------|
| `HERO-ASSETS.md` | Regla del hero full-bleed: estados, tamaño/formato, composición, animación, transiciones, overlay, nombres |
| `ui-demo.html` | **Referencia visual principal** (97 KB): STATION, Manual, Admin, Boot, E-stop, Debug, fondos |
| `ui-preview.html` | Preview visual conceptual |
| `ui-review.html` | Revisión pantalla por pantalla |

## 5. SQL

| Doc | Contenido |
|-----|-----------|
| `schema_mssql.sql` | Esquema SQL Server (remoto) |
| `SQL-EXPRESS-18456.md` | Resolución error 18456 de SQL Express (login fallido) |

---

## 6. Cómo usar este mapa

1. Antes de tocar UI: `REDESIGN-PLAN.md` + `ui-demo.html` + `HERO-ASSETS.md`.
2. Antes de tocar hardware: `03-hardware.md` + `PLC-PC-IO-MAP.md` + `06-comunicaciones.md`.
3. Antes de tocar persistencia: `04-base-datos.md` + `schema_mssql.sql` + `08-logging-debug.md`.
4. Antes de tocar build/release: `10-auto-update.md` + `PLAN-MIGRACION-RUST-COMPLETA.md`.
5. Si un doc contradice `tauri/src-tauri/Cargo.toml` o `tauri/package.json`, **gana el código**.
