# _orchestrator Index

## Project: HiPotApp UI Redesign to Demo Style

> Vault de proyecto. Última revisión: 2026-12-09 (verificado contra código).
> Si un doc contradice `tauri/`, gana el código.

### Core Documents
- [[proyectos/HiPotApp]] — Ficha: arquitectura, stack real, estado, criterios
- [[inventarios/docs-map]] — Mapa y vigencia de todos los docs de `docs/`
- [[agentes/instrucciones_desarrollo]] — Reglas de desarrollo, invariantes, comandos
- [[INVENTARIO_GLOBAL]] — Infraestructura real: stack, deps, CI, assets
- [[bitacora/cambios]] — Change log con fechas, archivos, tests, commits
- [[bitacora/decisiones]] — Decisiones de diseño y trade-offs
- [[notas/diario/2026-12-09]] — Resumen diario 2026-12-09
- [[outputs/infra-ci-map]] — Mapa de infraestructura y CI

### Agent Briefs (in briefs/)
- 01-coordinator.md
- 02-obsidian-context.md
- 03-skills-standards.md
- 04-frontend-scout.md
- 05-backend-sql-scout.md
- 06-infra-ci-scout.md
- 07-frontend-implementer.md
- 08-backend-implementer.md
- 09-visual-verifier.md
- 10-test-security-verifier.md
- 11-obsidian-documenter.md

### Agent Roles (in agentes/)
- [[agentes/instrucciones_desarrollo]] — Instrucciones permanentes de desarrollo

### Templates (in templates/)
- [[templates/context-pack]] — Contexto compartido, constraints, criterios
- [[templates/agent-brief]] — Plantilla de brief

### Inventarios (in inventarios/)
- [[inventarios/docs-map]] — Qué contiene y qué vigencia tiene cada doc
- [[INVENTARIO_GLOBAL]] — Stack, deps, CI, assets

### Notas
- [[notas/diario/2026-12-09]] — Resumen diario

### Outputs
- [[outputs/infra-ci-map]] — Infraestructura y CI
- [[backend-architecture-map]] — Mapa de arquitectura del backend Rust

### Otros
- [[skill-compliance-report]] — Reporte de cumplimiento de skills

### Quick reference
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`
- **App**: `tauri/` · **Backend**: `tauri/src-tauri/` (Rust)
- **Referencia visual**: `docs/ui-demo.html`
- **Verificación**: `cd tauri && npm run build`
- **Verdad del stack**: `tauri/package.json` + `tauri/src-tauri/Cargo.toml`
