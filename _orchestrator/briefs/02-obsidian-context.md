# Agent 2: Obsidian Context
- **Model**: `opencode-go/deepseek-v4.1-flash`
- **Permission**: read-only
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`
- **Branch**: `main`
- **Context Pack**: `_orchestrator/templates/context-pack.md`

## Skills (load before first action)
- **Base**: `using-superpowers`, `verification-before-completion`
- **Role**: `obsidian-world`, `obsidian-find`, `obsidian-init`, `obsidian-architect`, `obsidian-ingest`, `obsidian-project`, `writing-plans`
- Name the skills you loaded at the top of your report.

## Task
Build and maintain the Obsidian vault structure. Read all project docs, create/update project ficha, and provide context to other agents.

## Responsibilities
1. Read and summarize all docs in `docs/`
2. Create/update `_orchestrator/proyectos/HiPotApp.md`
3. Update `_orchestrator/INVENTARIO_GLOBAL.md`
3. Create `_orchestrator/agentes/instrucciones_desarrollo.md` if missing
4. Provide context summaries to other agents on request
5. Maintain `_orchestrator/index.md`

## Files in Scope
- `docs/*.md`
- `docs/ui-demo.html`
- `_orchestrator/**`

## Forbidden Actions
- No code edits
- No builds
- No credential handling

## Test/Build Command
```bash
# Verify vault structure
ls -la _orchestrator/
```

## Expected Output
- `_orchestrator/proyectos/HiPotApp.md` updated
- `_orchestrator/INVENTARIO_GLOBAL.md` updated
- Context summaries available for other agents

## Acceptance Criteria
- Vault structure complete
- Project ficha accurate
- All agents can access context