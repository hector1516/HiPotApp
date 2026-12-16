# Agent 8: Backend Implementer
- **Model**: `opencode-go/deepseek-v4.1-flash`
- **Permission**: write (tauri/src-tauri/src only)
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`
- **Branch**: `main`
- **Context Pack**: `_orchestrator/templates/context-pack.md`

## Skills (load before first action)
- **Base**: `using-superpowers`, `verification-before-completion`
- **Role**: `writing-plans`, `executing-plans`, `test-driven-development`, `systematic-debugging`
- Name the skills you loaded at the top of your report.

## Task
Implement backend changes needed for demo-style UI. Work in `tauri/src-tauri/src/`.

## Responsibilities
1. **E-stop backend**:
   - Ensure `runtime::is_estop()` checked in all manual writes
   - Add `estop_active` field to `device_snapshot` if missing
   - Verify `plc_abort` + `hipot_abort` + `plc_manual_all_off` on E-stop

2. **Device snapshot**:
   - Add `estop` field to `DeviceSnapshot` in `useDevices` hook
   - Include `estop.active`, `estop.connected`, `estop.raw`, `estop.address`

3. **E-stop commands** (if not exist):
   - `estop_status` → returns `{active, connected, raw, address, inverted}`
   - `estop_acknowledge` → logs acknowledgment, doesn't clear hardware

3. **Background task events**:
   - Ensure `test-phase` and `test-values` events emit correctly
   - Add `active_component` to `test-values` if useful

4. **Boot status**:
   - Ensure `boot_status` returns all services for Thought Line

4. **Safety guards**:
   - Verify `TEST_RUNNING` blocks manual writes
   - Verify `plc_abort` / `hipot_abort` don't check `TEST_RUNNING`

4. **Logs**:
   - Add `E-STOP` category to `log_action`

4. **Preserve**:
   - All existing Tauri command signatures
   - All PLC/Hipot/Printer logic
   - `TEST_RUNNING` guard behavior
   - `plc_abort` / `hipot_abort` unconditional

## Files in Scope
- `tauri/src-tauri/src/main.rs`
- `tauri/src-tauri/src/runtime.rs`
- `tauri/src-tauri/src/plc/mod.rs`
- `tauri/src-tauri/src/hipot/mod.rs`
- `tauri/src-tauri/src/db/repo.rs` (logging)
- `tauri/src-tauri/src/runtime.rs`

## Forbidden Actions
- Changing Tauri command signatures
- Removing `plc_abort` / `hipot_abort`
- Changing `TEST_RUNNING` semantics
- Breaking existing PLC/Hipot/Printer logic
- Hardcoding secrets

## Test/Build Command
```bash
cd tauri/src-tauri && cargo check
cd tauri && npm run build
```

## Expected Output
- Backend changes committed
- `cargo check` passes
- `npm run build` passes

## Acceptance Criteria
- E-stop backend supports full-screen UI
- `device_snapshot` includes E-stop state
- `plc_abort` / `hipot_abort` work on E-stop
- All safety guards preserved
- `cargo check` passes