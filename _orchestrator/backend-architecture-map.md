# Backend Architecture Map — HiPotApp

## Overview

Single Rust binary (Tauri 2 + Rust backend). No sidecars, no HTTP ports. All backend logic lives in `tauri/src-tauri/src/`.

---

## Tauri Commands Catalog (from `main.rs`)

### Config & Health
| Command | Purpose |
|---------|---------|
| `get_config` | Returns redacted in-memory config (no passwords) |
| `set_config` | Persists config, requires admin, triggers remote probe if remote keys changed |
| `app_health` | DB ready, PLC configured, version, remote status |
| `boot_status` | Boot elapsed, local SQL service, SQL Browser, remote status |
| `remote_probe` | Tests remote SQL Server ODBC connection |
| `db_retry` | Re-triggers background DB init |

### Auth & Admin
| Command | Purpose |
|---------|---------|
| `auth_login` | Validates user, opens backend admin session if admin role |
| `list_users` / `add_user` / `delete_user` / `user_get` / `user_update` | User management (admin) |
| `list_operators` / `add_operator` | Operator management |
| `require_admin` / `require_admin_optional` | Internal guards (GODMODE bypass) |

### PLC (S7-1200 via `s7` crate)
| Command | Purpose |
|---------|---------|
| `plc_status` | Quick TCP connectivity check |
| `plc_status_info` | Full status + E-stop read |
| `plc_probe` | Connect + read E-stop source |
| `plc_emergency_stop` | Read E-stop bit (NC/NO configurable) |
| `plc_config_get` / `plc_config_set` | IP/rack/slot config |
| `plc_read_tag` / `plc_write_tag` | Generic tag R/W by DB/offset/type/bit |
| `plc_tags_list` / `plc_tags_add` / `plc_tags_delete` | Tag registry (DB) |
| `plc_tag_read_by_id` / `plc_tag_write_by_id` | Tag R/W by registry ID (safety guards) |
| `plc_io_status` | Full bridge read (inputs, outputs, analog, calibrated) |
| `plc_raw_monitor` | Raw DB100 dump |
| `plc_io_write` | Write Q address with interlocks & E-stop check |
| `plc_manual_output` | Write logical output (key→Q map) with interlocks |
| `plc_manual_all_off` | Turn off all mapped outputs (blocked if TEST_RUNNING) |
| `plc_send_recipe` | Write recipe mask + times + tolerance to DB1000 |
| `plc_start` / `plc_stop` | Pulse START/STOP bits in DB1000 |
| `plc_read_results` | Read results from DB1001 |
| `plc_set_mode` / `plc_get_mode` | Mode register (stub) |
| `plc_test_component` | Single-component test via PLC |
| `plc_abort` | Emergency abort: stops PLC, sets mode=1, kills all outputs |

### Hipot 3865 (Serial/USB via `serialport` crate)
| Command | Purpose |
|---------|---------|
| `hipot_list_ports` | Available COM ports |
| `hipot_config_get` / `hipot_config_set` | Port + baud |
| `hipot_status` / `hipot_probe` | Connection check + *IDN? |
| `hipot_command` | Raw SCPI command |
| `hipot_prepare` | Create temp file, write ADD ACW step, select step 1 |
| `hipot_test` | HIGH-LEVEL: START/STOP/STATUS/TD?/RESET/PROBE |
| `hipot_abort` | Runtime abort + RESET |
| `hipot_close` | Close serial port |

### Test Cycle (Production)
| Command | Purpose |
|---------|---------|
| `run_test_cycle` | **Main entry**: Hipot → (if pass) Electrical sequence → save results |
| `device_snapshot` | **Polling endpoint** (async): PLC + Hipot + E-stop + test_running + raw DB100 |
| `test_running` | Atomic TEST_RUNNING flag |

### Calibration (Analog 2-point per channel IA1–IA4)
| Command | Purpose |
|---------|---------|
| `calibration_get` | Current calibration + version/meta |
| `calibration_save` | Validate + persist (blocked if TEST_RUNNING) |

### Output Map (Logical→Q configurable)
| Command | Purpose |
|---------|---------|
| `output_map_get` | Current map + version + logical output catalog |
| `output_map_save` | Validate + persist (blocked if TEST_RUNNING) |

### Variable Mappings (App↔PLC/Hipot)
| Command | Purpose |
|---------|---------|
| `variable_mappings_get` / `variable_mappings_save` | Registry + auto-sync to output_map for PLC_Q sources |

### Logic Flow (Restricted editor)
| Command | Purpose |
|---------|---------|
| `logic_flow_get` | Draft + published + defaults + meta |
| `logic_flow_save_draft` | Validate + persist draft (blocked if TEST_RUNNING) |
| `logic_flow_publish` | Validate draft → publish (blocked if TEST_RUNNING) |
| `logic_flow_rollback` | Restore previous published (blocked if TEST_RUNNING) |

### Recipes & Executions
| Command | Purpose |
|---------|---------|
| `list_recipes` / `get_recipe_by_model` / `create_recipe` / `update_recipe` / `delete_recipe` / `duplicate_recipe` / `recipes_restore_defaults` | Recipe CRUD (admin) |
| `start_execution` | Creates execution row, returns ID |
| `save_plc_result` / `save_hipot_result` | Persist phase results |
| `list_executions` | History list |
| `history_list` | Filtered history (model, serial, date range) |
| `outbox_list` | Unsynced executions for remote sync |

### Local DB (SQLite → SQL Express migration path)
| Command | Purpose |
|---------|---------|
| `local_db_config_get` / `local_db_config_set` / `local_db_status` | Config file management |
| `local_db_test_connection` / `local_db_test_config` | Connection tests |
| `local_db_setup` | Bootstrap (create DB, test, save config) |
| `local_db_ensure_tables` / `local_db_migrate` | Schema + SQLite→SQL migration |
| `audit_table_names` / `audit_tables_status` / `audit_ensure_tables` / `ensure_remote_tables` | Remote schema mgmt |
| `sync_pending` / `sync_log_list` | Push local→remote, log |

### Printing (ZPL)
| Command | Purpose |
|---------|---------|
| `print_zpl_ethernet` / `print_zpl_windows` | Raw ZPL to TCP:9100 or Windows print |
| `print_manual_label` | Canvas template → ZPL → print |
| `print_hipot_result` | Fixed Hipot PASS label |
| `print_test_zebra` / `reprint_zebra` | Test / reprint by execution ID |
| `canvas_to_zpl` | Template JSON + data → ZPL string |
| `template_list` / `template_get` / `template_create` / `template_update` / `template_delete` | Label templates |

### Logs & Misc
| Command | Purpose |
|---------|---------|
| `list_logs` / `log_action` / `logs_prune` | App logs |
| `config_export` / `config_import` / `import_export_log_list` | Config backup/restore |
| `barcode_scan` | Log barcode scan |
| `show_touch_keyboard` | Launch TabTip.exe (Windows) |
| `open_external` | Safe https:// URL opener |
| `resolve_model_by_serial` | Placeholder for external lookup |

---

## SQL Schema

### Local (SQLite) — `db/schema.rs:LOCAL_SCHEMA`
18 tables, key ones:
- **configurations** — key/value config (includes JSON blobs for calibration, output_map, logic_flow)
- **recipes** + **recipe_components** + **recipe_totals** — test recipes
- **operators** / **batches** — operator & batch tracking
- **executions** — test runs with PLC/Hipot results, final_status (GOOD/BAD), sync flags
- **plc_readings** — per-component measurements per execution
- **hipot_results** — Hipot phase results per execution
- **users** — auth (username, password_hash, role)
- **plc_tags** — tag registry for Manual screen
- **variable_mappings** — app_key ↔ device/address mapping
- **label_templates** / **label_prints** — ZPL templates & print log
- **app_logs** / **sync_log** / **ui_state_log** — audit
- **import_export_logs** / **app_meta** — config migration

### Remote (SQL Server) — `docs/schema_mssql.sql`
Same 18 tables, T-SQL syntax with IDENTITY, FOREIGN KEYS, proper types (NVARCHAR, DATETIME, BIT, FLOAT). Used for central reporting & sync.

---

## PLC Driver (`plc/mod.rs`)

### Connection
- `PlcConfig { ip, rack, slot }` from config
- `connect()` — TCP pre-check (200ms) → S7 transport → Client
- Timeouts configurable per call

### DB100 Bridge (PLC "dumb" I/O mirror)
| Area | Offset | Size | Contents |
|------|--------|------|----------|
| IB0–IB3 | 0–3 | 4 bytes | Digital inputs (I0.0–I3.7) |
| QB0–QB3 | 4–7 | 4 bytes | Digital outputs (Q0.0–Q3.7) |
| IW100–IW106 | 8–14 | 4 words | Analog IA1–IA4 (raw 0–27648) |

- `read_bridge()` → full snapshot (inputs, outputs, analog scaled, raw, estop bit)
- `write_bridge_outputs()` / `write_bridge_outputs_checked()` — batch write QB0–QB3 + mirror to physical Q
- E-stop at `IB0.0` (configurable source: DB or direct I)

### DB1000/DB1001 (Real PLC Program)
- **DB1000 (COMM01_EXT_UNIT)**: Recipe mask (REAL bitmask), start/stop bits, tolerance, per-component times
- **DB1001 (COMM01_UNIT_EXT)**: Results (REAL per component), status bits (measuring, finished, error)

### Recipe Mask Encoding
- 6 components × 3 ranges = 18 bits base
- Bit 18 = 110VAC selector
- Range encoding: variant 0 (≤1A), 1 (≤10A), 2 (>10A)

### Interlocks (`interlocked_writes`)
- KM1_220 ↔ KM2_120 mutually exclusive
- RANGE_1A / RANGE_10A / RANGE_20A mutually exclusive
- Conflicts resolved: off first, then on; last request wins

### Tag R/W
- Generic `read_tag` / `write_tag` by DB, offset, type (BOOL/BYTE/WORD/INT/REAL), bit
- Registry in `plc_tags` table for Manual screen

---

## Hipot Driver (`hipot/mod.rs`)

### Protocol (Associated Research 3865)
- 38400 8N1, NL-terminated ASCII
- ACK (0x06) / NAK (0x15) handshake
- Commands: `*IDN?`, `TD?`, `RD n?`, `LF?`, `ST?`, `TEST`, `RESET`, `ADD ACW,...`, `SD n`, `SS n`, `FN n,name`, `FL n`, `FSA n,name`

### State Machine
- Single global port (`PORT` OnceLock<Mutex<Option<OpenPort>>>)
- `ensure_open()` — reuses if same port/baud
- `command()` — send → read until NL or ACK/NAK → parse
- `test_action()` — high-level: START/TEST, STOP/ABORT/RESET, STATUS/TD/MEASURE/RESULT, PROBE/IDN

### Test Execution (`run_test`)
1. RESET, clear telemetry
2. `prepare_test()` — clear steps, ADD ACW with V/I/T, SS 1
3. Pre-energize abort/E-stop check
4. `TEST` command
5. Poll `TD?` every 500ms (max 3 retries)
6. Parse status: DWELL/RAMP/DELAY/TEST/TESTING = in progress
7. PASS/FAIL only accepted **after** saw progress (prevents stale result)
8. Timeout = test_time + 30s
9. Final RESET, clear telemetry

### Live Telemetry
- `LAST_TD` OnceLock<Mutex<Value>> updated on each `TD?` during test
- `device_snapshot` returns `hipot_live` = last TD while TEST_RUNNING

### Temp File Management
- Searches memory blocks 1950→2000 then 1→10 for free slot
- Creates `HIPOTAPP` file via FN/FL/FSA fallback chain
- Handles new units that reject LF? but accept create

---

## Safety Logic (`runtime.rs`, `main.rs`, `pc_engine.rs`)

### Atomic Flags
```rust
static TEST_RUNNING: AtomicBool = AtomicBool::new(false);  // Cycle guard
static ABORT_REQUESTED: AtomicBool = AtomicBool::new(false);  // Operator abort
static ESTOP_ACTIVE: AtomicBool = AtomicBool::new(false);  // E-stop latch
```

### Guards
| Check | Where | Blocks |
|-------|-------|--------|
| `TEST_RUNNING` | Calibration save, output_map save, variable_mappings save, logic_flow save/publish/rollback, plc_tag_write_by_id, plc_io_write, plc_manual_output, plc_manual_all_off, hipot_prepare, hipot_test (non-STOP), run_test_cycle | Any config change or manual output during cycle |
| `runtime::is_requested()` | plc_abort, hipot_abort, run_test_cycle (pre-check), pc_engine (per-step) | Operator abort |
| `runtime::is_estop()` | plc_tag_write_by_id, plc_io_write, plc_manual_output, hipot_prepare, hipot_test (START), run_test_cycle, pc_engine (per-step) | E-stop active |
| `bridge_estop_active()` | plc_io_write, plc_manual_output (when value=true) | PLC-reported E-stop |

### E-stop Flow
1. **Hardware**: Physical E-stop → PLC input I0.0 (or DB bit) — NC default
2. **Snapshot** (`device_snapshot_blocking`): Reads PLC bridge → computes `estop_active` (respects NC/NO) → `runtime::set_estop(active)`
3. **Latch**: `set_estop(true)` also sets `ABORT_REQUESTED=true`
4. **Guards**: All electrical commands check `is_estop()` first
5. **Release**: `set_estop(false)` clears latch but **leaves abort set** → requires explicit `reset_if_safe()` (called by next cycle start)
6. **UI**: Frontend polls `device_snapshot` → shows full-screen E-stop overlay

### `plc_abort` Sequence
1. `runtime::request()` — sets abort flag
2. `plc::stop()` — pulse STOP bit
3. `plc::set_mode(1)` — auto mode
4. `write_bridge_outputs(all=false)` — kill all QB0–QB3
5. Logs abort event

### `plc_manual_all_off` vs `all_outputs_off_impl`
- `plc_manual_all_off` — **blocked if TEST_RUNNING** (UI manual)
- `all_outputs_off_impl` — **no TEST_RUNNING check** (internal safe shutdown at cycle end, abort, voltage fail)

### pc_engine Sequence Guards
- `check_abort()` before every energize + after every sleep
- `sleep_with_estop()` — polls E-stop every 100ms during waits
- `output_off_all()` in `run_electrical` drop (guaranteed cleanup)

---

## Device Snapshot Polling (`device_snapshot`)

**Async command** → spawns blocking work → returns unified JSON:

```json
{
  "plc": { full plc_io_status },
  "raw": { "DB100": { "IB0":..., "IB1":..., "IB2":..., "IB3":..., "QB0":..., "QB1":..., "QB2":..., "QB3":..., "IW100":..., "IW102":..., "IW104":..., "IW106":..., "estop": bool } },
  "hipot": { "connected": bool, "enabled": bool, "busy": bool, "port": "", "baud": 38400, "ports": [] },
  "hipot_live": { last TD parsed during test, else {} },
  "estop": { "active": bool, "connected": bool, "enabled": bool, "raw": bool, "inverted": bool, "address": "DB100.DBX0.0" },
  "test_running": bool,
  "timestamp": "YYYY-MM-DD HH:MM:SS" (only if PLC connected)
}
```

**Frontend events emitted during cycle:**
- `logic-state` — step, label, status, extra data (from `pc_engine::emit_logic`)
- `test-phase` — "HIPOT_RUNNING" | "PLC_RUNNING"
- `test-values` — per-component current value during measurement

---

## Printer Driver (in `main.rs`)

### `print_zpl_ethernet(ip, port, zpl)`
- TCP connect with 3s timeout, 5s write timeout
- Raw ZPL bytes to port 9100

### `print_zpl_windows(printer_name, zpl)`
- Write ZPL to `%TEMP%\hipot_print.zpl`
- `cmd /C print /d:"<name>" "<path>"` (quoted for spaces)
- Windows only

### High-level
- `print_manual_label(data)` — canvas template → ZPL → auto-select ethernet/Windows
- `print_hipot_result(passed, voltage, current)` — fixed PASS label (only if passed)
- `print_test_zebra` / `reprint_zebra` — test & reprint
- All log to `app_logs` (PRINT category)

---

## Config & Secrets

### In-Memory Cache (`CONFIG_CACHE`)
- Seeded from `db::seed::DEFAULT_CONFIGS`
- Loaded from SQLite `configurations` table on DB ready
- `get_config()` → redacted (SENSITIVE_CONFIG_KEYS: sql_password, db_local_password, password_hash, password, api_key, secret, token → empty string)
- `get_config_raw()` → internal use (ODBC, sync) with real secrets
- `inject_saved_sql_password(conn_str)` — fills `Pwd=` in ODBC string if empty

### Persistence
- `persist_config()` — writes to SQLite, updates cache
- Empty secret from UI = "don't change" (removed from payload before save)

---

## Background Tasks (main.rs `setup`)

1. **DB init** — background thread, sets ready/error
2. **Remote probe** — background, updates `REMOTE_STATUS`
3. **Auto-sync loop** — every `sync_interval_minutes` (default 5, 1–1440):
   - `remote_probe()` → if online → `sync_pending()` to remote SQL
4. **Splash→Main** — 3s timeout, shows main window, closes splash

---

## Key Invariants

| Invariant | Enforced By |
|-----------|-------------|
| Only one test cycle at a time | `TEST_RUNNING` atomic + `TestRunningGuard` (Drop clears) |
| No config changes during cycle | `TEST_RUNNING` check in all save commands |
| No outputs energized during E-stop | `runtime::is_estop()` + `bridge_estop_active()` in all write paths |
| All outputs off at cycle end (success/fail/abort) | `output_off_all()` in `run_electrical` drop + `all_outputs_off_impl()` in `run_test_cycle` |
| Hipot PASS required before electrical | `run_test_cycle` logic: Hipot fail/skip → skip electrical, final=BAD |
| Calibration required for used channels | `pc_engine::missing_calibrations()` check before sequence |
| Voltage tolerance enforced | `voltage_in_tolerance()` with configured % |
| Interlocks prevent hardware damage | `plc::interlocked_writes()` on every output change |
| Stale Hipot result cannot pass | `run_test` requires `saw_progress` before accepting PASS/FAIL |

---

## File Map

```
tauri/src-tauri/src/
├── main.rs              # All Tauri commands, state, background tasks
├── runtime.rs           # ABORT_REQUESTED, ESTOP_ACTIVE, TEST_RUNNING guards
├── plc/
│   └── mod.rs           # S7 driver, DB100 bridge, DB1000/1001, interlocks
├── hipot/
│   └── mod.rs           # Serial driver, 3865 protocol, test execution
├── pc_engine.rs         # Electrical sequence engine (PC-side)
├── output_map.rs        # Logical→Q configurable map + validation
├── logic_flow.rs        # Restricted flow editor (times, order, tolerance)
├── calibration.rs       # 2-point analog calibration (IA1–IA4)
├── db/
│   ├── schema.rs        # SQLite schema + migrations
│   ├── repo.rs          # All SQL queries (not read but referenced)
│   ├── odbc_local.rs    # SQL Express ODBC
│   ├── outbox.rs        # Sync queue
│   └── ...
└── config_io.rs         # Export/import config JSON
```

---

## Open Questions / Risks

1. **PLC Watchdog** — `PLC-PC-IO-MAP.md` notes missing heartbeat/watchdog in DB100. PC hang could leave outputs energized.
2. **E-stop Release** — Releasing E-stop leaves `ABORT_REQUESTED=true`; next cycle must call `reset_if_safe()`. Verify UI flow.
3. **Hipot New Unit** — Temp file creation has complex fallback; test on factory-new 3865.
4. **SQL Migration** — `local_db_migrate` moves SQLite→SQL Express; verify data integrity.
5. **Remote Sync** — Auto-sync only pushes; no pull. Conflict resolution?
6. **Calibration Persistence** — Stored as JSON string in `configurations.config_value`; versioning via separate keys.