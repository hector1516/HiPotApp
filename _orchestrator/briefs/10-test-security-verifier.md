# Agent 10: Test/Security Verifier
- **Model**: `opencode-go/grok-4.7`
- **Permission**: read-only
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`
- **Branch**: `main`
- **Context Pack**: `_orchestrator/templates/context-pack.md`

## Skills (load before first action)
- **Base**: `using-superpowers`, `verification-before-completion`
- **Role**: `test-driven-development`, `systematic-debugging`, `requesting-code-review`, `receiving-code-review`
- Name the skills you loaded at the top of your report.

## Task
Run tests, verify security, and confirm no regressions.

## Responsibilities
1. **Frontend tests**:
   - `cd tauri && npm run build` (TypeScript + Vite)
   - Check for TypeScript errors
   - Check for unused imports/variables
   - Verify no `any` types in critical paths

2. **Backend tests**:
   - `cd tauri/src-tauri && cargo test`
   - `cd tauri/src-tauri && cargo check`
   - Check for unsafe blocks
   - Verify no hardcoded secrets

3. **Security audit**:
   - Scan for hardcoded credentials
   - Verify `contras.txt` not committed
   - Check Tauri commands validate inputs
   - Verify `plc_abort` / `hipot_abort` unconditional
   - Verify `TEST_RUNNING` guard on all manual writes
   - Check `plc_abort` / `hipot_abort` don't check `TEST_RUNNING`
   - Verify E-stop backend logic
   - Check `contras.txt` not in repo

4. **Integration tests**:
   - `npm run tauri build` produces `.exe`
   - Verify `.exe` runs without console errors
   - Test E-stop: activate → electrical blocked, admin works
   - Test Boot: Thought Line completes
   - Test backgrounds: change by device/state
   - Test dock: hidden until touch
   - Test E-stop: blocks electrical, allows admin/nav/print
   - Test `prefers-reduced-motion`

5. **Regression check**:
   - Compare current behavior to pre-redesign
   - Verify all Tauri commands still work
   - Verify PLC/Hipot/Printer flows intact
   - Verify `device_snapshot` polling works

## Files in Scope
- All frontend and backend code
- `tauri/src-tauri/**`
- `tauri/src/**`
- `.github/workflows/build.yml`

## Forbidden Actions
- No code edits
- No credential handling

## Test/Build Command
```bash
cd tauri && npm run build
cd tauri/src-tauri && cargo test
cd tauri && npm run tauri build
```

## Expected Output
- Test report (pass/fail per suite)
- Security audit report
- Regression report
- Build artifact verification

## Acceptance Criteria
- All tests pass
- No security issues
- No regressions
- `npm run tauri build` produces working `.exe`
- All safety guards intact