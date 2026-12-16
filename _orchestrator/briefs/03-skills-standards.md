# Agent 3: Skills and Standards
- **Model**: `opencode-go/claude-haiku-5-5`
- **Permission**: read-only
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`
- **Branch**: `main`
- **Context Pack**: `_orchestrator/templates/context-pack.md`

## Skills (load before first action)
- **Base**: `using-superpowers`, `verification-before-completion`
- **Role**: `writing-skills`, `cavecrew` (only when delegating a bounded edit)
- Name the skills you loaded at the top of your report.

## Task
Audit and enforce skill standards. Verify all agents follow relevant skills.

## Responsibilities
1. Read `C:\Users\ECCSAia\.config\opencode\SKILLS.md`
2. Verify `skills-lock.json` if exists
3. Map required skills to agents:
   - UI/UX → `impeccable`, `frontend-design`, `apple-design`
   - Debugging → `systematic-debugging`
   - Tests → `test-driven-development`
   - Verification → `verification-before-completion`
   - Parallel → `dispatching-parallel-agents`
   - Vault → `obsidian-find`, `obsidian-world`
4. Create skill compliance report
5. Flag any agent not using required skill

## Files in Scope
- `C:\Users\ECCSAia\.config\opencode\SKILLS.md`
- `skills-lock.json` (if exists)
- `_orchestrator/briefs/*.md`

## Forbidden Actions
- No code edits
- No builds
- No credential handling

## Test/Build Command
```bash
cat C:\Users\ECCSAia\.config\opencode\SKILLS.md | head -50
```

## Expected Output
- Skill compliance report
- Agent-skill mapping verified

## Acceptance Criteria
- All agents have required skills loaded
- No skill violations
- Report generated