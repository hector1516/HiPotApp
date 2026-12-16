# Agent 6: Infra/CI Scout
- **Model**: `opencode-go/qwen3.8-max`
- **Permission**: read-only
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`
- **Branch**: `main`
- **Context Pack**: `_orchestrator/templates/context-pack.md`

## Skills (load before first action)
- **Base**: `using-superpowers`, `verification-before-completion`
- **Role**: `codebase-map`, `systematic-debugging`
- Name the skills you loaded at the top of your report.

## Task
Survey infrastructure, build pipeline, CI/CD, and Tauri packaging.

## Responsibilities
1. Document `tauri/package.json` scripts and dependencies
3. Document `tauri/src-tauri/Cargo.toml` features and dependencies
4. Analyze `.github/workflows/build.yml` pipeline
5. Document Tauri config (`tauri.conf.json` if exists)
6. Document build commands and output artifacts
7. Identify chunk size warnings and optimization opportunities
8. Document Tauri version and Rust toolchain
9. Produce infra/CI map

## Files in Scope
- `tauri/package.json`
- `tauri/package-lock.json`
- `tauri/vite.config.ts`
- `tauri/tsconfig.json`
- `tauri/src-tauri/Cargo.toml`
- `tauri/src-tauri/tauri.conf.json`
- `.github/workflows/build.yml`
- `tauri/src-tauri/build.rs` (if exists)

## Forbidden Actions
- No code edits
- No builds
- No credential handling

## Test/Build Command
```bash
cd tauri && npm run build 2>&1 | tail -20
```

## Expected Output
- Infra/CI map (markdown)
- Build pipeline diagram
- Dependency inventory
- Chunk size analysis
- Tauri packaging notes

## Acceptance Criteria
- Build pipeline documented
- All dependencies inventoried
- Chunk size warning analyzed
- Tauri packaging understood