# Agent Brief Template

## Agent {N}: {Role}
- **Model**: {model}
- **Permission**: {read-only | write}
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`
- **Branch**: `main`
- **Context Pack**: `_orchestrator/templates/context-pack.md`

## Skills (load before first action)
- **Base (every agent)**: `using-superpowers`, `verification-before-completion`
- **Role**: {skills}
- Load each skill with the `skill` tool before your first substantive action. Name the skills you loaded at the top of your report.
- If a listed skill is not installed, report it as a blocker. Do not substitute a skill that was not assigned.

## Global standards
- Prefix shell commands with `rtk` when supported (`rtk git status`, `rtk npm test`).
- No commits, no pushes, no secrets, no credential handling unless the brief says otherwise.
- Keep code, paths, numbers and error strings verbatim in every report.

## Task
{Task description}

## Files in Scope
{List of files}

## Forbidden Actions
- {List}

## Test/Build Command
```bash
cd tauri && npm run build
```

## Expected Output
{Format}

## Acceptance Criteria
{Criteria}