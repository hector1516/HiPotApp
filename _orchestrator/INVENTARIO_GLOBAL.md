# Inventario Global de Infraestructura

## HiPotApp — UI Redesign to Demo Style

> **Última actualización**: 2026-12-09 (verificado contra código)
> **Versión**: 1.4.8 · **Identificador Tauri**: `com.hipot.app`

### Repositorio
- **Path**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`
- **Branch**: `main`
- **Remote**: `https://github.com/hector1516/HiPotApp` (privado)

### Stack tecnológico (verificado en `Cargo.toml` / `package.json`)

| Capa | Tecnología | Versión |
|------|------------|---------|
| Desktop Runtime | Tauri | 2.x (`@tauri-apps/api` 2.12.0) |
| UI Framework | React | 18.3.1 |
| Lenguaje UI | TypeScript | 5.5 |
| Animación | Framer Motion | 11.x |
| Canvas | Konva + react-konva | 9.3 / 18.2.10 |
| Build | Vite + `tsc --noEmit` | 5.4 |
| Package Manager | npm | 10.x |
| Backend | Rust (edition 2021, `rust-version` 1.77.2) | — |
| DB local | `rusqlite` (bundled) | 0.32 |
| PLC | crate `s7` | 0.1.9 |
| Hipot | crate `serialport` | 4.3 |
| SQL remoto | `odbc-api` | 30.1 |
| Plugins Tauri | updater, process, single-instance | 2.x |
| Empaquetado | NSIS | `bundle.targets: ["nsis"]` |

> **No presentes**: Vitest, Playwright, ESLint, zustand, sqlx, Tailwind.
> Docs `01-arquitectura.md`, `04-base-datos.md` y `06-comunicaciones.md` describen
> el diseño original FastAPI + Python (legacy). Gana el código.

### Estructura de directorios clave
```
HiPotApp/
├── _orchestrator/           # Documentación de proyecto (este vault)
│   ├── agentes/            # Instrucciones de desarrollo
│   ├── bitacora/           # Cambios y decisiones
│   ├── briefs/             # Agent briefs
│   ├── inventarios/        # Inventarios (docs-map)
│   ├── notas/diario/       # Daily notes
│   ├── outputs/            # Informes de agentes
│   ├── proyectos/          # Project overviews
│   └── templates/          # Context pack, agent brief template
├── .github/workflows/
│   └── build.yml           # Build & Release (tags v*)
├── docs/
│   └── ui-demo.html        # Referencia visual (97 KB)
├── tauri/
│   ├── public/backdrops/   # 11 assets (PNG/GIF, ~45 MB)
│   ├── src/
│   │   ├── pages/          # Home, Test, Result, Manual, Admin, Hipot,
│   │   │                   # Live, Logic, Debug + CSS de rediseño
│   │   ├── components/     # 40+ componentes (dock, backdrop, boot, E-stop…)
│   │   ├── hooks/          # useDevices, useUpdater
│   │   ├── config/         # autoSteps
│   │   ├── hardware/       # statusModels
│   │   ├── types/          # svg-raw.d.ts
│   │   ├── styles.css      # Global tokens
│   │   ├── device-backdrop.css
│   │   ├── debug.css
│   │   ├── App.tsx         # Shell
│   │   └── main.tsx        # Entry
│   ├── src-tauri/          # Rust backend (main.rs, schema.sql, Cargo.toml)
│   │   ├── capabilities/
│   │   ├── icons/
│   │   └── tauri.conf.json
│   ├── package.json
│   └── vite.config.ts
```

### Assets visuales (`tauri/public/backdrops/`)

| Archivo | Tamaño | Uso |
|---------|--------|-----|
| IMG_1590.png | 688 KB | Idle background |
| IMG_1601.gif | 5.0 MB | FAN |
| IMG_1602.gif | 4.6 MB | DOOR |
| IMG_1603.gif | 4.6 MB | FRAME |
| IMG_1604.gif | 4.8 MB | DRAIN |
| IMG_1605.gif | 4.7 MB | DEFROST |
| IMG_1606.gif | 4.3 MB | LIGHT |
| IMG_1607.gif | 4.9 MB | Hipot |
| IMG_1608.gif | 5.3 MB | FAIL |
| IMG_1609.gif | 5.3 MB | PASS |
| IMG_1610.png | 1.0 MB | E-stop background |
| **Total** | **~45 MB** | |

> Rutas canónicas: `tauri/src/components/DeviceBackdrop.tsx`.
> E-stop es **PNG**, no GIF.

### Comandos de build/test
```bash
cd tauri && npm run dev            # Vite dev server (localhost:1420)
cd tauri && npm run build          # tsc --noEmit && vite build
cd tauri && npm run tauri build    # Rust compile + bundle NSIS (.exe)
cd tauri && npm run tauri dev      # Dev mode con hot reload
```

> No hay scripts `lint` ni `test`. La verificación mínima es `npm run build`.

### CI/CD (GitHub Actions)
- **Workflow**: `.github/workflows/build.yml` ("Build & Release")
- **Triggers**: push de tags `v*`, `workflow_dispatch` con tag
- **Runner**: `windows-latest`
- **Jobs**: test (npm ci + npm build) → build Rust → release NSIS
- **Release**: `.exe` NSIS + artefactos de updater en GitHub Releases
- **Updater endpoint**: `releases/latest/download/latest.json`

### Dependencias frontend (`tauri/package.json`)
```json
{
  "dependencies": {
    "@tauri-apps/api": "2.12.0",
    "@tauri-apps/plugin-updater": "2.14.0",
    "@tauri-apps/plugin-process": "2.4.0",
    "framer-motion": "^11.0.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-konva": "^18.2.10",
    "konva": "^9.3.0"
  },
  "devDependencies": {
    "@tauri-apps/cli": "2.12.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.0",
    "typescript": "^5.5.0",
    "vite": "^5.4.0"
  }
}
```

### Dependencias Rust (`tauri/src-tauri/Cargo.toml`)
```toml
[package]
name = "hipotapp"
version = "1.4.8"
edition = "2021"
rust-version = "1.77.2"

[dependencies]
tauri = { version = "2", features = [] }
tauri-plugin-updater = "2"
tauri-plugin-process = "2"
tauri-plugin-single-instance = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
rusqlite = { version = "0.32", features = ["bundled"] }
s7 = "0.1.9"
serialport = "4.3"
odbc-api = "30.1"
chrono = "0.4"
```

### Puertos y configuración
- **Dev server**: `http://localhost:1420` (Vite, `devUrl`)
- **Frontend build**: `tauri/dist` (`frontendDist`)
- **SQLite local**: gestionado por `rusqlite` (esquema en `src-tauri/schema.sql`)
- **Ventanas**: `main` 1280x800 (min 800x600, maximizada) + `splash` 520x560 sin decoración
- **CSP**: `default-src 'self'`, `img-src 'self' asset: http://asset.localhost data:`
- **Bundle**: NSIS (`installMode: "both"`, idiomas Spanish/English)

### Configuración de entorno
- Sin `.env` versionado. No commitear credenciales, `contras.txt` ni tokens.
- El PAT de GitHub vive en variable de entorno local (`GIT_TOKEN`), fuera del repo.
- SQL Server: autenticación Windows por defecto.

### Vault (_orchestrator)
- Índice: `_orchestrator/index.md`
- Ficha: `_orchestrator/proyectos/HiPotApp.md`
- Mapa de docs: `_orchestrator/inventarios/docs-map.md`
- Instrucciones de desarrollo: `_orchestrator/agentes/instrucciones_desarrollo.md`
- Bitácora: `_orchestrator/bitacora/cambios.md`, `decisiones.md`
- Context pack: `_orchestrator/templates/context-pack.md`

### Última actualización
**2026-12-09** — Inventario corregido contra código real: stack Rust-only, CI
`build.yml` por tags, assets reales, E-stop PNG.
