# Infra/CI Map — HiPotApp

## Build Pipeline

```
┌─────────────────────────────────────────────────────────────────┐
│                    npm run build (frontend)                     │
│  tsc --noEmit  →  vite build  →  dist/                          │
│  • Type-check only (no emit)                                    │
│  • Vite bundles: main, splash, proxy chunks                     │
│  • Output: dist/index.html, dist/splash.html, dist/assets/      │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                  npm run tauri build (backend)                  │
│  tauri-build (build.rs) → cargo build --release                │
│  • Bundles frontend dist/ into Rust binary                     │
│  • NSIS installer (Spanish + English)                           │
│  • Updater artifacts (GitHub releases)                          │
└─────────────────────────────────────────────────────────────────┘
```

## Package.json Scripts & Dependencies

**Scripts:**
- `dev` — Vite dev server (port 1420)
- `build` — `tsc --noEmit && vite build`
- `preview` — Vite preview
- `tauri` — Tauri CLI wrapper

**Dependencies (prod):**
| Package | Version | Purpose |
|---------|---------|---------|
| @tauri-apps/api | 2.12.0 | Tauri JS bindings |
| @tauri-apps/plugin-updater | 2.14.0 | Auto-updater |
| @tauri-apps/plugin-process | 2.4.0 | Process management |
| framer-motion | ^11.0.0 | Animations |
| react / react-dom | ^18.3.1 | UI framework |
| react-konva | ^18.2.10 | Canvas (Konva) |
| konva | ^9.3.0 | Canvas engine |

**DevDependencies:**
| Package | Version |
|---------|---------|
| @tauri-apps/cli | 2.12.0 |
| @types/react | ^18.3.0 |
| @types/react-dom | ^18.3.0 |
| @vitejs/plugin-react | ^4.3.0 |
| typescript | ^5.5.0 |
| vite | ^5.4.0 |

## Cargo.toml (Rust Backend)

**Package:** `hipotapp` v1.4.8, edition 2021, rust-version 1.77.2

**Dependencies:**
| Crate | Version | Features | Purpose |
|-------|---------|----------|---------|
| tauri | 2 | — | Core Tauri |
| tauri-plugin-updater | 2 | — | Updater backend |
| tauri-plugin-process | 2 | — | Process backend |
| tauri-plugin-single-instance | 2 | — | Single instance lock |
| serde | 1 | derive | Serialization |
| serde_json | 1 | — | JSON |
| rusqlite | 0.32 | bundled | SQLite (embedded) |
| s7 | 0.1.9 | — | Siemens S7 PLC protocol |
| serialport | 4.3 | — | Serial COM port |
| odbc-api | 30.1 | — | ODBC database |
| chrono | 0.4 | — | DateTime |

**Features:**
- `default = ["custom-protocol"]`
- `custom-protocol = ["tauri/custom-protocol"]`

**Build deps:** `tauri-build = { version = "2", features = [] }`

## Tauri Config (tauri.conf.json)

**Product:** HiPotApp v1.4.8, identifier `com.hipot.app`

**Build:**
- `frontendDist: "../dist"`
- `devUrl: "http://localhost:1420"`
- `beforeDevCommand: "npm run dev"`
- `beforeBuildCommand: "npm run build"`

**Windows:**
| Label | Title | Size | Notes |
|-------|-------|------|-------|
| main | HiPot - Estación de Pruebas | 1280×800 (min 800×600) | centered, maximized, initially hidden |
| splash | HiPotApp | 520×560 | transparent, no decorations, alwaysOnTop, skipTaskbar |

**Security CSP:** Restricts sources to self, ipc, localhost WS/HTTP, asset/data URIs

**Bundle:**
- Targets: `nsis` (Windows installer)
- Installer: bilingual (Spanish/English), language selector, custom NSIS hooks (`installer-hooks.nsh`)
- Icons: 32×32, 128×128, 128×128@2x, .ico

**Updater:**
- Active: true
- Endpoint: `https://github.com/hector1516/HiPotApp/releases/latest/download/latest.json`
- Pubkey: configured (minisign)

## Vite Config

- React plugin only
- Port 1420 strict
- Watch ignores `src-tauri/target/**`
- Build target: `esnext`
- Dual entry: `index.html` (main) + `splash.html` (splash)

## TypeScript Config

- Target: ES2020, Module: ESNext
- Strict mode, isolatedModules, noEmit
- JSX: react-jsx
- Bundler module resolution

## Build Output Analysis (from `npm run build`)

```
dist/
├── index.html              0.52 kB  (gzip 0.33 kB)
├── splash.html             0.51 kB  (gzip 0.34 kB)
├── assets/
│   ├── main-CxyFsm7A.css   99.94 kB (gzip 19.16 kB)
│   ├── splash-eWzFLtHR.js   1.35 kB (gzip 0.72 kB)
│   ├── proxy-DGcZopun.js  254.37 kB (gzip 82.34 kB)
│   └── main-RAf4blnE.js   628.88 kB (gzip 172.13 kB)  ⚠️ >500 kB
```

**Warnings:**
1. **Main chunk >500 kB** — needs code-splitting (`manualChunks` or dynamic imports)
2. **Dynamic import conflicts** — `@tauri-apps/api/core.js` and plugins are both statically and dynamically imported, preventing optimal chunking

## CI/CD

**No GitHub Actions workflows found** (`.github/workflows/` empty)

Build is currently local-only. No automated CI pipeline.

## Tauri Packaging

- **Version:** Tauri 2.x (CLI 2.12.0, API 2.12.0)
- **Rust toolchain:** 1.77.2 (pinned in Cargo.toml)
- **Output:** NSIS installer (`.exe`) with bilingual support
- **Updater:** GitHub Releases endpoint, minisign verification
- **Splash screen:** Custom transparent window with `splash.html`
- **Single instance:** Enforced via plugin

## Optimization Opportunities

1. **Chunk splitting** — Configure `manualChunks` in `vite.config.ts` to split vendor (Tauri, React, Konva) from app code
2. **Dynamic imports** — Lazy-load heavy pages (AdminPanel, ManualScreen, DebugScreen)
3. **Remove duplicate imports** — Fix `@tauri-apps/api/core` static+dynamic import conflict
4. **Add CI workflow** — GitHub Actions for build, test, release automation
5. **Rust toolchain file** — Add `rust-toolchain.toml` for reproducible builds