# Agent 9: Visual Verifier
- **Model**: `opencode-go/gemini-4-argon`
- **Permission**: read-only (screenshots only)
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`
- **Branch**: `main`
- **Context Pack**: `_orchestrator/templates/context-pack.md`

## Skills (load before first action)
- **Base**: `using-superpowers`, `verification-before-completion`
- **Role**: `apple-design`, `impeccable`
- Name the skills you loaded at the top of your report.

## Task
Visually verify the implemented UI matches the demo reference.

## Responsibilities
1. Start dev server: `cd tauri && npm run dev -- --host 127.0.0.1`
2. Take screenshots at 1280×800 and 800×600:
   - Home (idle)
   - Test (PLC running)
   - Test (Hipot running)
   - Result (PASS)
   - Result (FAIL)
   - Manual (idle)
   - Manual (testing device)
   - Manual (Hipot panel)
   - Admin (Branched Menu)
   - Admin (sub-tabs)
   - Boot (Thought Line start)
   - Boot (Thought Line complete)
   - E-stop (full-screen `IMG_1610.png`)
   - E-stop (recognized)
   - Dock (hidden)
   - Dock (touch revealed)
   - Dock (magnification)
   - NotificationBell (counter)
   - NotificationBell (log popup)
   - DebugScreen (all sections)
   - `prefers-reduced-motion` on/off
   - 1280×800 and 800×600 viewports
2. Compare each to `docs/ui-demo.html` reference
3. Document mismatches with file:line references
4. Verify `prefers-reduced-motion` disables animations
5. Verify touch targets ≥44px
6. Verify dock hidden until touch
7. Verify E-stop blocks electrical but allows admin/nav/print
5. Verify backgrounds change correctly
6. Verify E-stop full-screen `IMG_1610.png`
6. Verify Boot Thought Line folds to summary

## Files in Scope
- `docs/ui-demo.html` (reference)
- All implemented frontend files
- `docs/screens/` (output)

## Forbidden Actions
- No code edits
- No builds
- No credential handling

## Test/Build Command
```bash
cd tauri && npm run dev -- --host 127.0.0.1 &
# Wait for server, then take screenshots
```

## Expected Output
- Visual verification report (markdown)
- Screenshots in `docs/screens/`
- Mismatch list with severity
- Pass/fail per viewport

## Acceptance Criteria
- All screenshots captured
- No critical mismatches
- `prefers-reduced-motion` works
- Touch targets ≥44px
- E-stop behavior correct
- Backgrounds change correctly