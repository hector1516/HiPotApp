# Agent 4: Frontend Scout
- **Model**: `opencode-go/glm-5.3-flash`
- **Permission**: read-only
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`
- **Branch**: `main`
- **Context Pack**: `_orchestrator/templates/context-pack.md`

## Skills (load before first action)
- **Base**: `using-superpowers`, `verification-before-completion`
- **Role**: `codebase-map`, `systematic-debugging`
- Name the skills you loaded at the top of your report.

## Task
Survey all frontend code. Map components, styles, routing, state, and hooks. Identify what needs to change for demo-style UI.

## Responsibilities
1. Map all React components in `tauri/src/`
2. Document CSS architecture (`styles.css`, `station-redesign.css`, `device-backdrop.css`, `debug.css`, `manual-redesign.css`, `admin-branched.css`, `boot-thought.css`)
3. Map routing in `App.tsx` (views, state, transitions)
4. Document `useDevices` hook and `device_snapshot` polling
5. List all Tauri invokes used by frontend
6. Identify `manual-panel` / `admin-panel` keyboard dependencies
6. Map `BootGate`, `EmergencyStopOverlay`, `DeviceBackdrop`, `AppDock`, `NotificationBell`
7. Document `AnimatePresence` transitions and `framer-motion` usage
8. Produce frontend architecture map

## Files in Scope
- `tauri/src/**/*.tsx`
- `tauri/src/**/*.css`
- `tauri/src/hooks/**`
- `tauri/src/components/**`
- `tauri/src/pages/**`

## Forbidden Actions
- No code edits
- No builds
- No credential handling

## Test/Build Command
```bash
# Verify mapping completeness
grep -r "export function" tauri/src/pages/ | wc -l
```

## Expected Output
- Frontend architecture map (markdown)
- Component inventory
- CSS token map
- Routing/state diagram
- Hook/invoke catalog

## Acceptance Criteria
- All components mapped
- All CSS files documented
- All Tauri invokes listed
- Keyboard dependencies identified
- No missing files