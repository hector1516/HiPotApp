# Agent 5: Backend/SQL Scout
- **Model**: `opencode-go/deepseek-v4-pro`
- **Permission**: read-only
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`
- **Branch**: `main`
- **Context Pack**: `_orchestrator/templates/context-pack.md`

## Skills (load before first action)
- **Base**: `using-superpowers`, `verification-before-completion`
- **Role**: `codebase-map`, `systematic-debugging`
- Name the skills you loaded at the top of your report.

## Task
Survey all backend Rust code. Map Tauri commands, SQL schema, PLC/Hipot/Printer drivers, and safety logic.

## Responsibilities
1. Map all `#[tauri::command]` functions in `tauri/src-tauri/src/main.rs`
2. Document SQL schema (`tauri/src-tauri/src/db/schema.rs`, `docs/schema_mssql.sql`)
3. Map PLC driver (`tauri/src-tauri/src/plc/mod.rs`)
4. Map Hipot driver (`tauri/src-tauri/src/hipot/mod.rs`)
5. Map Printer driver (`tauri/src-tauri/src/main.rs` print functions)
6. Document `TEST_RUNNING` guard, `plc_abort`, `hipot_abort`, `plc_manual_all_off`
7. Map `device_snapshot` polling and `test-values`/`test-phase` events
8. Document `plc_manual_output`, `plc_io_write`, `plc_write_tag` safety guards
8. Identify E-stop backend logic (`runtime::is_estop`, `bridge_estop_active`)
9. Produce backend architecture map

## Files in Scope
- `tauri/src-tauri/src/main.rs`
- `tauri/src-tauri/src/plc/mod.rs`
- `tauri/src-tauri/src/hipot/mod.rs`
- `tauri/src-tauri/src/db/**`
- `tauri/src-tauri/src/output_map.rs`
- `tauri/src-tauri/src/pc_engine.rs`
- `tauri/src-tauri/src/runtime.rs`
- `docs/PLC-PC-IO-MAP.md`
- `docs/schema_mssql.sql`

## Forbidden Actions
- No code edits
- No builds
- No credential handling

## Test/Build Command
```bash
cd tauri/src-tauri && cargo check
```

## Expected Output
- Backend architecture map (markdown)
- Tauri command catalog
- SQL schema diagram
- Safety guard inventory
- E-stop backend logic flow

## Acceptance Criteria
- All Tauri commands mapped
- SQL schema documented
- PLC/Hipot/Printer drivers mapped
- All safety guards identified
- E-stop logic traced