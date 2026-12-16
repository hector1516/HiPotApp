# Agent 1: Coordinator
- **Model**: `opencode-go/qwen4-max`
- **Permission**: read-only (no code edits)
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`
- **Branch**: `main`
- **Context Pack**: `_orchestrator/templates/context-pack.md`

## Skills (load before first action)
- **Base**: `using-superpowers`, `verification-before-completion`
- **Role**: `pmaofog`, `dispatching-parallel-agents`, `subagent-driven-development`, `writing-plans`, `executing-plans`, `obsidian-log`, `obsidian-decide`, `obsidian-project`, `obsidian-daily`, `obsidian-save`
- `pmaofog` is Mandatory before dispatch: it defines the tier, model roster, writer limit and writeback gate. Loading it is a precondition, not a review step.
- Name the skills you loaded at the top of your report.

## Task
Orchestrate the full UI redesign to demo style. Manage all agents, integrate results, resolve conflicts, run final verification, and write Obsidian documentation.

## Responsibilities
1. Dispatch all 10 agents with their briefs
2. Monitor agent progress and handle failures
3. Integrate agent outputs (resolve conflicts)
4. Run final verification (build, visual check)
5. Write Obsidian documentation:
   - `_orchestrator/bitacora/cambios.md`
   - `_orchestrator/bitacora/decisiones.md`
   - `_orchestrator/proyectos/HiPotApp.md`
   - `_orchestrator/notas/diario/2026-12-09.md`
6. Read back Obsidian notes to confirm writeback

## Files in Scope
All (coordination only)

## Forbidden Actions
- No direct code edits
- No commits/pushes
- No credential handling

## Test/Build Command
```bash
cd tauri && npm run build
```

## Expected Output
- Integration report with merged changes
- Final verification status
- Obsidian documentation written and read back

## Acceptance Criteria
- All 10 agents completed
- `npm run build` passes
- `npm run tauri build` produces `.exe`
- Obsidian docs written and verified