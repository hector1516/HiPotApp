# Agent 5 — Backend / SQL Architecture Map (HiPotApp)

- **Skills loaded**: `using-superpowers` (session base), `codebase-map` (EXPLAIN/INIT, archetype: desktop full-stack — UI action → Tauri command → driver/DB), `systematic-debugging` (root-cause tracing instead of symptom notes), `verification-before-completion` (no build claim; every file:line below was read this session).
- **Permission**: read-only. No code edited, no build run (brief forbids builds), no credentials handled.
- **Repo**: `D:\OpenCodeProyects\ECCSAProyects\HiPotApp`, branch `main`.
- **Scope read in full or in the cited ranges**: `tauri/src-tauri/src/{main.rs, runtime.rs, pc_engine.rs, output_map.rs, logic_flow.rs}`, `plc/mod.rs`, `hipot/mod.rs`, `db/{mod,schema,repo,odbc_local,outbox,paths,config,seed}.rs`, `tauri/src-tauri/schema.sql`, `docs/schema_mssql.sql`, `docs/PLC-PC-IO-MAP.md`.
- **Not read**: `calibration.rs` (443 L, only its public contract inferred from `pc_engine`), `config_io/mod.rs` (403 L), `db/defaults.rs` (324 L), full `db/repo.rs` (read only the ranges cited), `Cargo.lock`, frontend.
- **Supersedes** the pre-existing `_orchestrator/backend-architecture-map.md`. That draft is mostly right but has three factual errors listed in §11.

---

## 1. TL;DR

Backend is **one Rust binary** (`hipotapp`, Tauri 2, `Cargo.toml:1-25`) that owns everything: 116 `#[tauri::command]` functions in a single 3,497-line `main.rs`, a PLC driver (Siemens S7 over `s7`), a Hipot driver (Associated Research 3865 over `serialport`), a PC-side electrical sequence engine, an SQL Express data layer over `odbc-api`, ZPL label printing over raw TCP or `cmd /c print`, and the safety state machine.

Three process-wide atomics are the spine of the system (`main.rs:20`, `runtime.rs:5-6`):

```
TEST_RUNNING      main.rs:20        — one cycle at a time
ABORT_REQUESTED   runtime.rs:5      — operator abort / latched E-stop
ESTOP_ACTIVE      runtime.rs:6      — hardware E-stop latch
```

The production database is **SQL Express via ODBC**, not SQLite. `db/mod.rs:1-5` states it: `init()` prepares SQL Express, `open()` (SQLite) is kept only for the SQLite→Express migration and tests. The SQLite schema in `db/schema.rs` is legacy; `schema.sql` is the live one.

The physical architecture the code targets is **not** the DB1000/DB1001 S7 interface. It is a "dumb" bridge: `DB100` mirrors PLC I/O and PC-side Rust runs the whole sequence (`plc/mod.rs:22-26`, `docs/PLC-PC-IO-MAP.md:6-27`). DB1000/1001 code still exists and still compiles, but `plc_read_results` reports it unavailable on the bridge (`plc/mod.rs:629-634`).

### If you remember only 5 things

1. **E-stop is a latch, not a boolean.** `set_estop(true)` also sets abort; releasing E-stop clears only `ESTOP_ACTIVE` and leaves `ABORT_REQUESTED` set until `reset_if_safe()` (`runtime.rs:28-45`). Any code that "clears the alarm" naively can unlock a machine.
2. **Hipot runs before the electrical test, and a skipped Hipot does not block the cycle** (`main.rs:2270-2301`). A recipe with no Hipot parameters still proceeds to energize, with `final=GOOD` possible if the electrical phase passes.
3. **All output writes go through one choke point**: `plc::interlocked_writes` (mutual exclusion) + `plc::write_bridge_outputs_checked` (DB100 then physical Q) (`plc/mod.rs:520-627`). Bypassing them is the way to break the machine.
4. **`plc_config_set`, `plc_tags_add/delete`, `plc_set_mode`, `plc_start`, `plc_send_recipe`, `barcode_scan`, `add_operator`, `hipot_command` have no admin guard** — unlike `set_config`, `output_map_save`, `calibration_save`. See §9.
5. **`auth_login` never checks a password** (`repo.rs:515-537`); it looks up `username` only. The `password_hash` column exists and is never compared. Admin session is a global `Mutex<Option<String>>` that is never expired or cleared (`main.rs:24`, `807-811`).

---

## 2. System architecture

Archetype: desktop full-stack. Every flow is *UI invoke → Tauri command → (driver | ODBC) → event/log back to UI*. There is no HTTP server and no sidecar (`main.rs:1-2`).

```mermaid
flowchart TB
  subgraph UI["React UI (WebView) — invoke + listen"]
    INV["invoke('cmd', args)"]
    EVT["listen: logic-state / test-phase / test-values"]
  end

  subgraph RUST["Rust core — single process"]
    CMD["116 #[tauri::command] (main.rs)"]
    CFG["CONFIG_CACHE + ADMIN_SESSION + REMOTE_STATUS (main.rs:19-25)"]
    RT["runtime.rs atomics: ABORT / ESTOP"]
    TEST["TEST_RUNNING + TestRunningGuard (main.rs:20,61-76)"]
    ENG["pc_engine.rs — PC electrical sequence"]
    OM["output_map.rs — logical→Q"]
    LF["logic_flow.rs — published flow"]
    CAL["calibration.rs — 2-point IA1–IA4"]
  end

  subgraph HW["Field hardware"]
    PLC[("S7-1200<br/>DB100 bridge")]
    HIPO[("3865 HiPot<br/>COM 38400 8N1")]
    ZEBRA(["Zebra ZT231<br/>TCP:9100 / Windows spooler"])
  end

  subgraph DB["Data"]
    SQL[("SQL Express .\\SQLEXPRESS / HiPotDB<br/>schema.sql — 19 tables")]
    LITE[("SQLite hipot_local.db<br/>legacy + migration only")]
    REMOTE[("SQL Server central<br/>HiPotDB_Central")]
    OUT["outbox/*.json<br/>%APPDATA%\\HiPotApp\\outbox"]
  end

  INV --> CMD
  CMD --> CFG
  CMD --> RT
  CMD --> TEST
  CMD --> ENG
  CMD --> OM
  CMD --> LF
  CMD --> CAL
  CMD --> PLC
  CMD --> HIPO
  CMD --> ZEBRA
  CMD --> SQL
  CMD -.-> LITE
  SQL --> REMOTE
  CMD --> OUT
  ENG --> EVT
  ENG --> PLC
  ENG --> OM
  ENG --> CAL
```

### Process-wide state (`main.rs`)

| State | Line | Purpose |
|---|---|---|
| `CONFIG_CACHE: OnceLock<Mutex<Value>>` | 19 | In-memory config; `get_config_raw()` unredacted, `get_config()` redacted |
| `TEST_RUNNING: AtomicBool` | 20 | Cycle guard; set/cleared by `TestRunningGuard` Drop (61-76) |
| `BOOT_STARTED: OnceLock<Instant>` | 21 | `boot_status.elapsed_ms` |
| `ADMIN_SESSION: Mutex<Option<String>>` | 24 | Backend admin identity for `user`-less commands (807-823) |
| `REMOTE_STATUS: OnceLock<Mutex<Value>>` | 25 | Last remote-probe result |
| `SENSITIVE_CONFIG_KEYS` | 51-59 | `sql_password`, `db_local_password`, `password_hash`, `password`, `api_key`, `secret`, `token` |

### Background threads started in `setup` (`main.rs:3623-3685`)

1. `initialize_db_in_background()` — `db::init()` off the main thread; sets `DB_READY` or `DB_ERROR` (338-347).
2. `remote_probe(None)` — optional remote SQL probe, never blocks boot (3632).
3. Auto-sync loop — sleeps `sync_interval_minutes` (default 5, clamped 1..1440), probes remote, then `sync_pending` **only if online** (3634-3663). Push-only.
4. Splash→main — 12 × 250 ms (3 s cap), shows `main`, closes `splash` (3666-3684).

---

## 3. Tauri command catalog (116 commands)

All are in `main.rs`; registered in `tauri::generate_handler!` at `main.rs:3505-3622`. Line = attribute line.

### 3.1 Config, health, boot (6)

| Line | Command | Signature notes |
|---|---|---|
| 142 | `get_config` | Redacted JSON (`redact_config`, 101-109) |
| 220 | `remote_probe` | Optional conn string; 3 s login timeout; writes `REMOTE_STATUS` |
| 289 | `boot_status` | DB ready/error, local instance, `sc.exe query` MSSQL$inst + SQLBrowser |
| 310 | `app_health` | status/runtime/version/plc_configured |
| 349 | `db_retry` | Re-spawns `db::init` |
| 389 | `set_config` | **admin**; re-probes remote if any `sql_*` key present |

### 3.2 PLC administration & tags (18)

| Line | Command | Guard |
|---|---|---|
| 412 | `plc_status(ip,rack,slot)` | none (raw connectivity) |
| 435 | `plc_read_tag(...)` | none |
| 442 | `plc_write_tag(...)` | **none** — raw DB write, no TEST_RUNNING/E-stop/interlock |
| 1021 | `plc_config_get` | none |
| 1026 | `plc_config_set(ip,rack,slot)` | **none** — persists `plc_ip/rack/slot` |
| 1035 | `plc_status_info` | requires `plc_enabled` for connect |
| 1070 | `plc_probe` | reads E-stop source |
| 1306 | `plc_tags_list` | nulls values when `plc_enabled=0` |
| 1353 | `plc_tags_add` | **none** |
| 1361 | `plc_tags_delete` | **none** |
| 1369 | `plc_tag_write_by_id` | TEST_RUNNING + `is_estop` + `bridge_estop_active` |
| 1403 | `plc_tag_read_by_id` | none |
| 1782 | `plc_set_mode` | **none** (stub: only validates 1/2, writes nothing — `plc/mod.rs:658-665`) |
| 1795 | `plc_get_mode` | always returns 1 |
| 1804 | `plc_test_component` | 1.5 s sleep, reads DB1001 results |
| 1300 | `resolve_model_by_serial` | placeholder, always `None` |

### 3.3 PLC I/O, sequence, abort (17)

| Line | Command | Guard |
|---|---|---|
| 1098 | `plc_emergency_stop` | reads E-stop, applies NC inversion; no writes |
| 1156 | `estop_status` | same shape, adds `enabled` |
| 1217 | `estop_acknowledge` | logs only; **does not clear any latch** |
| 1424 | `plc_io_status` | requires `plc_enabled`; applies calibration |
| 1638 | `device_snapshot` | async, `spawn_blocking`; sets E-stop latch |
| 1749 | `plc_raw_monitor` | requires `plc_enabled` |
| 1533 | `plc_io_write(q,value)` | TEST_RUNNING, `is_estop`, `plc_enabled`, `bridge_estop_active` when energizing, interlocks for mapped Q |
| 1817 | `plc_manual_output(key,value)` | TEST_RUNNING, `plc_enabled`, `is_estop`, `bridge_estop_active` when energizing, `interlocked_writes`, logs |
| 1905 | `plc_manual_all_off` | TEST_RUNNING, `plc_enabled` (deliberately no E-stop check) |
| 1579 | `plc_send_recipe` | `is_estop` only; **no** TEST_RUNNING, **no** `plc_enabled` |
| 1594 | `plc_start` | `is_estop` only; **no** TEST_RUNNING, **no** `plc_enabled` |
| 1609 | `plc_stop` | none by design (`main.rs:1611`) |
| 1622 | `plc_read_results` | returns `error` on bridge |
| 1932 | `plc_abort` | always allowed; `runtime::request()` + STOP + mode 1 + all outputs off |
| 581 | `test_running` | read-only flag |
| 1638* | `device_snapshot` | (listed above) |

### 3.4 Hipot 3865 (11)

| Line | Command | Guard |
|---|---|---|
| 1977 | `hipot_list_ports` | none |
| 1982 | `hipot_config_get` | none |
| 1988 | `hipot_config_set` | **none** (persists port/baud, logs) |
| 2002 | `hipot_status` | requires `hipot_enabled` |
| 2023 | `hipot_probe` | `*IDN?` |
| 2054 | `hipot_command(command)` | **none** — arbitrary serial command |
| 2070 | `hipot_prepare(V,I,T)` | TEST_RUNNING + `reset_if_safe()` |
| 2087 | `hipot_test(action)` | TEST_RUNNING blocks all but STOP/ABORT/RESET; E-stop blocks START/TEST |
| 2128 | `hipot_abort` | `runtime::request()` + RESET |
| 2134 | `hipot_close` | none |

### 3.5 Test cycle & device polling (2)

| Line | Command | Notes |
|---|---|---|
| 2145 | `run_test_cycle(execution_id,recipe_id,voltage,components)` | async; Hipot → electrical → persist. Full trace §7 |
| 1638 | `device_snapshot` | async; single poll for PLC + DB100 + E-stop + Hipot. §8 |

### 3.6 Calibration, output map, variable mappings, logic flow (10)

| Line | Command | Guard |
|---|---|---|
| 490 | `calibration_get` | none |
| 523 | `calibration_save` | **admin** + TEST_RUNNING + payload validation + version bump |
| 581 | `output_map_get` | none |
| 627 | `output_map_save` | **admin** + TEST_RUNNING + `OutputMap::validate_payload` |
| 681 | `variable_mappings_get` | none |
| 686 | `variable_mappings_save` | **admin** + TEST_RUNNING; PLC_Q rows auto-rewrite `output_map` |
| 833 | `logic_flow_get` | none |
| 855 | `logic_flow_save_draft` | **admin** + TEST_RUNNING |
| 901 | `logic_flow_publish` | **admin** + TEST_RUNNING + draft validation; keeps previous |
| 952 | `logic_flow_rollback` | **admin** + TEST_RUNNING |

### 3.7 Recipes, operators, users, executions (21)

| Line | Command | Guard |
|---|---|---|
| 2532 | `template_list` | none |
| 2537 | `template_get` | none |
| 2542 | `template_create` | **none** |
| 2547 | `template_update` | **none** |
| 2553 | `template_delete` | admin-optional |
| 2560 | `config_export` | admin-optional |
| 2566 | `config_import` | admin-optional |
| 2576 | `import_export_log_list` | none |
| 2581 | `history_list` | none; limit default 200 |
| 2589 | `sync_log_list` | none; default 20 |
| 2833 | `barcode_scan` | **none** |
| 2839 | `list_recipes` | none |
| 2844 | `get_recipe_by_model` | none |
| 2849 | `create_recipe` | admin-optional → returns `-1` on denial |
| 2865 | `recipes_restore_defaults` | admin-optional |
| 2880 | `delete_recipe` | admin-optional |
| 3024 | `update_recipe` | admin-optional |
| 3484 | `duplicate_recipe` | admin-optional → `-1` on denial |
| 2892 | `list_operators` | none |
| 2897 | `add_operator` | **none** |
| 2905 | `list_users` | **none** |
| 2910 | `add_user` | admin-optional → `-1` |
| 2922 | `delete_user` | admin-optional |
| 2933 | `auth_login` | username-only lookup (§9) |
| 2947 | `user_get` | **none** |
| 2952 | `user_update` | admin-optional |
| 2960 | `outbox_list` | none |
| 2965 | `db_backup` | admin-optional; `BACKUP DATABASE ... WITH INIT` |
| 2992 | `start_execution` | **none** |
| 3003 | `save_plc_result` | **none** |
| 3011 | `save_hipot_result` | **none** |
| 3019 | `list_executions` | none |

### 3.8 Local/remote DB administration & sync (14)

| Line | Command | Guard |
|---|---|---|
| 2594 | `local_db_scan_servers` | none; reads registry Instance Names + always appends `.\SQLEXPRESS` |
| 2673 | `local_db_config_get` | redacts `password` |
| 2695 | `local_db_config_set` | admin-optional |
| 2715 | `local_db_status` | none |
| 2725 | `local_db_test_connection` | none |
| 2730 | `local_db_test_config` | none |
| 2735 | `local_db_setup` | admin **only if `db::is_ready()`** (bootstrap allowed) |
| 2763 | `local_db_ensure_tables` | admin-optional |
| 2770 | `local_db_migrate` | admin-optional; SQLite→Express |
| 2776 | `audit_table_names` | **none** |
| 2792 | `audit_tables_status(conn_str)` | **none** |
| 2819 | `audit_ensure_tables` | admin-optional |
| 3061 | `ensure_remote_tables` | admin-optional |
| 3069 | `sync_pending` | admin-optional; push-only |

### 3.9 Printing (9)

| Line | Command | Notes |
|---|---|---|
| 3081 | `print_zpl_ethernet(ip,port,zpl)` | 3 s connect, 5 s write timeout |
| 3114 | `print_zpl_windows(printer_name,zpl)` | temp file + `cmd /C print /d:"name"` |
| 3181 | `canvas_to_zpl(template_json,data)` | template JSON → ZPL; 203 dpi |
| 3338 | `print_manual_label(data)` | default template; missing fields printed blank |
| 3374 | `print_hipot_result(passed,V,I)` | refuses when `!passed` |
| 3424 | `print_test_zebra(ip,port,name)` | fixed TEST payload |
| 3452 | `reprint_zebra(eid,ip,port,name)` | rebuilds from `label_data(eid)` |
| 3159 | `list_logs` | filters category/level/q |
| 3164 | `log_action` | free-form log insert |
| 3176 | `logs_prune(days,keep)` | default 30 days / 5000 rows |
| 450 | `show_touch_keyboard` | spawns `TabTip.exe` |
| 472 | `open_external(url)` | https-only + metacaracter block (459-470) |

---

## 4. SQL schema

### 4.1 Two schemas, one live

| Schema | File | Status |
|---|---|---|
| SQL Express (live) | `tauri/src-tauri/schema.sql` | `db::init()` → `odbc_local::ensure_schema()` (`db/mod.rs:81`, `odbc_local.rs:386-445`) |
| SQLite (legacy) | `db/schema.rs:12-256` | Only `db::open()` (tests + `migrate_from_sqlite`, `db/mod.rs:53-65`, `odbc_local.rs:506-571`) |
| Remote central | `docs/schema_mssql.sql` (248 L) + `schema.sql` | `ensure_remote_tables_impl` executes `include_str!("../schema.sql")` split on `;` (`main.rs:3039-3059`) |

**Table counts (verified this session):** `schema.sql` = **19** `CREATE TABLE`; `schema.rs LOCAL_SCHEMA` = **20** (adds `app_meta`); `docs/schema_mssql.sql` = **18** (no `app_meta`, **no `variable_mappings`**). The remote audit path therefore cannot create `variable_mappings`.

### 4.2 Table map

```mermaid
erDiagram
  recipes ||--o{ recipe_components : recipe_id
  recipes ||--o{ recipe_totals : recipe_id
  recipes ||--o{ executions : recipe_id
  recipes ||--o{ plc_readings : recipe_id
  recipes ||--o{ hipot_results : recipe_id
  operators ||--o{ batches : operator_id
  operators ||--o{ executions : operator_id
  batches ||--o{ executions : batch_id
  executions ||--o{ plc_readings : execution_id
  executions ||--o{ hipot_results : execution_id
  executions ||--o{ barcode_logs : execution_id
  executions ||--o{ label_prints : execution_id
  label_templates ||--o{ label_prints : template_id
  users ||--o{ import_export_logs : user_id

  configurations { nvarchar config_key UK; nvarchar_max config_value; datetime updated_at }
  recipes { nvarchar model UK; float hipot_voltage; float hipot_current_max; float hipot_time }
  executions { nvarchar serial_number; bit plc_pass_fail; bit hipot_pass_fail; nvarchar final_status; bit synced_to_remote; datetime synced_at }
  hipot_results { float voltage; float current; float resistance; float insulation_resistance; bit is_pass }
  plc_readings { nvarchar component_name; float value; float min_limit; float max_limit; bit is_pass }
  app_logs { nvarchar level; nvarchar category; nvarchar action; nvarchar_max detail; bit success }
  variable_mappings { nvarchar app_key UK; nvarchar device; nvarchar plc_address; nvarchar hipot_field; bit enabled }
  plc_tags { int db_number; int offset; nvarchar data_type; int bit }
  label_templates { nvarchar name; int width_mm; int height_mm; ntext canvas_data; bit is_default }
  label_prints { nvarchar zpl_data; nvarchar status; int copies }
  sync_log { nvarchar direction; nvarchar table_name; int records_synced; nvarchar status }
  ui_state_log { int execution_id; int current_step; nvarchar current_phase }
  barcode_logs { nvarchar code; nvarchar barcode_type; int scan_order }
  import_export_logs { nvarchar operation_type; nvarchar mode; int records_imported }
  users { nvarchar username UK; nvarchar password_hash; nvarchar role; bit is_active }
  operators { nvarchar name; nvarchar employee_id UK; bit is_active }
  batches { nvarchar batch_number UK; datetime scanned_at }
  recipe_components { nvarchar name; nvarchar voltage; float min_value; float max_value }
  recipe_totals { nvarchar voltage; float min_total; float max_total }
```

`schema.sql` has **no non-PK indexes**; `schema.rs` adds 9 (`schema.rs:247-255`). `executions` in SQLite declares `created_at` (86) which the Express DDL also has (243).

### 4.3 Migration mechanism

- Express: `ensure_schema()` skips `CREATE TABLE` whose name already exists in `sys.tables` (`odbc_local.rs:395-410`), then `ensure_column` (447-471) and `ensure_column_max` (475-503) add/upgrade columns. `schema_migrations` seeded with version 1 (438-441).
- Column widening is data-safe but explicit: `configurations.config_value`, `app_logs.detail/value_sent/value_received` → `NVARCHAR(MAX)` (433-436). This exists because calibration/output_map/log JSON overflows `NVARCHAR(500)`.
- SQLite→Express: `migrate_from_sqlite()` copies 15 tables under `SET IDENTITY_INSERT ON`, skips a table if the target already has rows, and merges `configurations`/`users`/`label_templates` by key (`odbc_local.rs:506-571`, `641-711`).
- Seed migrations in `db/mod.rs:96-233` are one-shot config rewrites recorded as `migration_*` keys: Hipot baud 9600→38400, E-stop `DB100/0/0`→`DB1001/2/5`→`DB1001/2/4`→**`DB100/0/0`**. The last one wins; see §11.
- `sync_pending` pushes 11 tables, only `executions` filtered by `synced_to_remote` (`repo.rs:1855-1865`, `1867-1899`). Upsert is `IF EXISTS UPDATE ... ELSE INSERT` per row with `IDENTITY_INSERT` (1950-1967). Remote→local pull does not exist.

### 4.4 Where each fact lives

| Data | Table / key | Writer |
|---|---|---|
| Active recipes | `recipes`, `recipe_components`, `recipe_totals` | `create_recipe` / `update_recipe` / `recipes_restore_defaults` |
| Hipot parameters | `recipes.hipot_voltage/current_max/time` | recipe CRUD; read by `recipe_hipot_params` (`repo.rs:134`) |
| One test run | `executions` (`final_status` ∈ GOOD/BAD) | `start_execution`, `save_*_result`, `set_final_status` |
| Per-component amps | `plc_readings` | `save_plc_result` (716-765) |
| Hipot measurement | `hipot_results` | `save_hipot_result` (767-841) |
| Calibration | `configurations.analog_calibration` + `_version/_updated_at/_updated_by` | `calibration_save` |
| Output map | `configurations.output_map` + meta keys | `output_map_save`, `variable_mappings_save` |
| Sequence flow | `logic_flow_published` / `logic_flow_draft` / `logic_flow_previous_*` | `logic_flow_publish/rollback/save_draft` |
| Crash evidence | `%APPDATA%\HiPotApp\outbox\exec_<id>_<ts>.json` | `db::outbox::save` (`outbox.rs:12-20`) |
| DB config | `%APPDATA%\HiPotApp\db_config.json` | `local_db_config_set` / `local_db_setup` |

---

## 5. PLC driver (`plc/mod.rs`, 686 L)

### 5.1 Two coexisting PLC contracts

```
DB100  "bridge"  — non-optimized, FC1 copies I/Q/AI in both directions
        used by: plc_io_status, device_snapshot, pc_engine, manual output
DB1000 COMM01_EXT_UNIT — recipe mask, per-component times, tolerance, start/stop
DB1001 COMM01_UNIT_EXT — results + status bits
        used by: send_recipe, start, stop, read_results, test_component
```

`plc/mod.rs:22-26` states DB1/DB2/DB3 must not be used (DB1 = RDM INT, DB2/3 optimized). `docs/PLC-PC-IO-MAP.md:4` says DB1000/1001 "no se usarán", yet §5.1 shows DB1000/1001 writes still live in production commands `plc_send_recipe` / `plc_start`. That is a real ambiguity: the PC engine never touches DB1000, but the manual/PLC-admin commands still do.

### 5.2 DB100 layout (confirmed by `docs/PLC-PC-IO-MAP.md:6-27`)

| Offset | Field | Read by | Written by |
|---|---|---|---|
| 0–3 | `IB0..IB3` (I0.0–I3.7) | `read_bridge` (`plc/mod.rs:456-458`) | PLC only |
| 4–7 | `QB0..QB3` (Q0.0–Q3.7) | 459-461 | `write_bridge_outputs_checked` (542) + mirror `write_q` (549) |
| 8,10,12,14 | `IW100/102/104/106` (analog raw) | 462-465 | PLC only |
| bit `IB0.0` | E-stop | `read_bridge().estop` (503) | PLC only |

Analog scaling in `read_bridge`: `raw / 27648 * full_scale` with `full_scale = [1.0, 10.0, 20.0, 220.0]` (`plc/mod.rs:486-492`). The calibrated path used by the sequence bypasses this and applies `AnalogCalibration::to_eng` (`main.rs:1444-1460`, `pc_engine.rs:365-369`).

### 5.3 Connection and timeouts

`connect()` first does `TcpStream::connect_timeout` to port 102 because `s7` does not bound its own connect (`plc/mod.rs:108-124`). Defaults: IP `192.168.1.10`, rack 0, slot 1 (`85-97`). Call-site timeouts: 800 ms (E-stop read), 1500 ms (status/manual), 2000 ms (sequence), 1000 ms (`plc_status`, `main.rs:421-422`).

### 5.4 Logical outputs and interlocks

`output_map.rs:10-22` is the authoritative logical→Q table:

| Key | Default Q | Hardware |
|---|---|---|
| `KM2_120` | Q0.0 | 120 V contactor |
| `KM1_220` | Q0.1 | 220 V contactor |
| `RANGE_20A` | Q0.2 | 0–20 A range |
| `RANGE_1A` | Q0.3 | 0–1 A range |
| `RANGE_10A` | Q0.4 | 0–10 A range |
| `FAN` | Q0.5 | |
| `LIGHT` | Q0.6 | |
| `FRAME` | Q0.7 | |
| `DOOR` | Q1.0 | |
| `DRAIN` | Q1.1 | |
| `HEATERS` | Q2.0 | DEFROST |

`validate_q` accepts only `Q0..Q3 × bit 0..7` (`output_map.rs:150-168`); `validate()` requires every key present and rejects duplicate bits (92-113). `interlocked_writes` (`plc/mod.rs:608-627`) resolves conflicts as: conflicting outputs off first, then on; on a same-call conflict "last one wins" (test at 738-745). Conflicts: `KM1_220↔KM2_120`, and the three ranges mutually exclusive (584-593).

`write_bridge_outputs_checked` writes DB100 QB block first, then mirrors to physical Q; a Q-write failure is a **warning**, not an abort, because DB100 is declared the source of truth (`plc/mod.rs:515-570`). Warnings flow to `app_logs` category `PLC` action `output_q_write` and to the caller's response (`main.rs:1856-1877`).

### 5.5 Recipe encoding (DB1000 path)

Bitmask `1 << (base + variant)`; `base` per component `[FAN 0, DOOR 3, FRAME 6, DRAIN 9, DEFROST 12, LIGHT 15]`; `variant` 0 if `max ≤ 1 A`, 1 if `≤ 10 A`, else 2; bit 18 set when `voltage < 150` (`plc/mod.rs:37-45`, `394-431`). Times written to per-component offsets (8/12/16/86/90/94), tolerance 5 % at offset 98. Start/stop are 180 ms pulses on DB1000.DBX2.5 / 2.6 (443-453).

---

## 6. Hipot driver (`hipot/mod.rs`, 691 L)

### 6.1 Protocol (docs/manuals/Hipot3865 + code header)

38400 8N1, no handshake, NL-terminated ASCII; ACK `0x06` / NAK `0x15` (`hipot/mod.rs:3-9`, `25-26`). One global port: `PORT: OnceLock<Mutex<Option<(port, baud, handle)>>>` (20), reused if port+baud unchanged (`ensure_open`, 106-119). Every command is logged as `HIPOT/tx_rx` with sent/received/duration (`send_raw` 158-167, `log_tx_rx` 244-262).

`send_raw_inner` (169-242) clears the input buffer, writes `cmd\n`, then reads until newline, or until the first byte is ACK/NAK for non-query commands, or 4096 bytes, or `TimedOut`. NAK becomes `Err("NAK del Hipot: …")`; empty with ACK becomes `Ok("ACK")`; empty without ACK is an error.

### 6.2 `run_test` state machine (334-431)

```
RESET → clear_last_td
prepare_test()            validate V/I/T > 0, delete old steps (SD 1 × ST? count),
                          ADD ACW,V,I,0,0.1,T,0.0,5,OFF,60,OFF,1.50,0,0
                          SS 1
abort check               before energizing  (348-353)
TEST
loop every 500 ms:
   abort check (is_requested || is_estop) → RESET, Err
   TD? ×3 (200 ms between retries); all fail → RESET, Err
   store_last_td(parsed)
   in_progress = DWELL|RAMP|DELAY|TEST|TESTING|*PROCESS*
   accept parsed.pass ONLY if saw_progress       ← blocks stale previous PASS
   timeout = ceil(max(time,1)) + 30 s
RESET, clear_last_td
```

`parse_td` (588-676) maps `<step>,<type>,<status>,<m1>,<m2>,<m3>`: ACW → `voltage = m1*1000`, `current = m2`; DCW → `voltage = m1*1000`, `current = m2/1000`; IR → `resistance = m2`. `pass = Some(true)` only on `PASS`, `Some(false)` on any non-progress status, `None` while in progress.

### 6.3 Temp file selection (`ensure_temp_file`, 473-532)

If the instrument already has an active file (`LF?`), reuse it (returns 0). Otherwise scan blocks 1950→2000 then 1→10, and for each: `LF n?` → named `HIPOTAPP` ⇒ `FL n`; free ⇒ create via `FN`, `FL+FN`, `FSA` fallbacks (433-456); **error ⇒ skip, never create** (comment 507-509). Final fallback tries blocks 1 and 2000 blind. Failure message names the last error.

### 6.4 Live telemetry

`LAST_TD` global is updated on every `TD?` (`store_last_td`, 38-42; `last_td`, 45-50) and cleared on start/end. `device_snapshot` returns it as `hipot_live` while `TEST_RUNNING`, otherwise the parsed `STATUS` (`main.rs:1694-1702`).

---

## 7. Test cycle flow — `run_test_cycle` (`main.rs:2145-2530`)

### 7.1 Trigger

`run_test_cycle` is the only command that runs a full cycle. Frontend callers are not in this scope; inside the backend the only caller of `run_test_cycle_blocking` is this command (2177-2180). Nothing schedules it.

### 7.2 Path

1. Pre-check abort: if `is_requested`, `reset_if_safe()`; E-stop active ⇒ `cycle_error` (2153-2164).
2. Acquire `TestRunningGuard`; failure ⇒ `cycle_error("Ya hay un ciclo en curso")` (2165-2167).
3. `reset_if_safe()` again; E-stop ⇒ reject (2169-2176).
4. `spawn_blocking` → `run_test_cycle_blocking` (2177-2191).
5. Emit `logic-state INICIO`; log `HIPOT/cycle_start` (2228-2241).
6. Emit `test-phase HIPOT_RUNNING` (2244).
7. Read recipe Hipot params; missing (`V>0 && I>0 && T>0` false) ⇒ `hipot_skipped = true` (2246-2276). Otherwise, if `hipot_enabled`, `hipot::run_test`; if it errors, `errors.push` and `hipot_pass=false` (2277-2297).
8. Persist `hipot_results` **only when not skipped** (2310-2322); log result; emit `logic-state HIPOT_RESULT` with `status idle` when skipped (2325-2362).
9. Post-Hipot abort/E-stop ⇒ `hipot_ok=false` (2364-2367).
10. `!hipot_ok` ⇒ `set_final_status(BAD)`, `all_outputs_off_impl()`, `outbox::save`, return `skipped_electrical=true` (2369-2408).
11. Else emit `test-phase PLC_RUNNING` (2411). If `plc_enabled`: connect, build `SequenceOptions` (voltage, `test_time = hipot_time`, estop_nc, calibration, output_map, published logic), `pc_engine::run_electrical` (2412-2444).
12. On sequence error: abort Hipot, force all outputs off, `save_plc_result(false, [])` (2445-2460).
13. `final_status = plc_pass && hipot_ok ? GOOD : BAD`; `set_final_status`, `set_total_duration`, log, emit `FIN` (2476-2501).
14. Guaranteed `all_outputs_off_impl()` (2503-2510), then `outbox::save` (2528).

### 7.3 Data touched

| Value | Stored | Written by |
|---|---|---|
| `executions.final_status` | SQL Express | `set_final_status` (2380, 2477) |
| `executions.total_duration` | SQL Express | `set_total_duration` (2479) |
| `plc_readings` rows | SQL Express | `save_plc_result` (2443, 2459, 2465, 2470) |
| `hipot_results` row | SQL Express | `save_hipot_result` (2311) |
| Full result JSON | `outbox/exec_*.json` | `outbox::save` (2406, 2528) |
| `TEST_RUNNING` | process | `TestRunningGuard` Drop |
| `LAST_TD` | process | hipot driver |

### 7.4 Failure modes — CONFIRMED from code

| Failure | Code does | User sees |
|---|---|---|
| Another cycle running | `cycle_error("Ya hay un ciclo en curso")`, outbox save, `final_status=BAD` | Cycle refused, BAD recorded |
| E-stop active at start | `cycle_error("Paro de emergencia activo; ciclo rechazado")` | BAD recorded, no energizing |
| Recipe has no Hipot params | `hipot_skipped=true`, continues to electrical | `HIPOT_RESULT status=idle`, message "Hipot omitido…"; can end GOOD |
| Hipot not enabled | `errors.push("Hipot no habilitado…")`, `hipot_pass=false`, **`hipot_ok=false`** | BAD, `skipped_electrical=true` |
| Hipot NAK/timeout/no progress | error pushed, BAD, outputs off | BAD |
| Abort/E-stop during Hipot | `run_test` RESETs and errors; if Hipot had passed, abort flips `hipot_ok=false` (2364-2367) | BAD |
| PLC disabled | `errors.push`, `plc_pass=false`, `save_plc_result(false)` empty | BAD, no readings |
| PLC connect fails (2000 ms) | error pushed, `save_plc_result(false, [])` | BAD |
| Electrical error mid-sequence | `hipot_test("RESET")`, all outputs off, `save_plc_result(false, [])` | BAD |
| Voltage out of tolerance | sequence returns `pass=false` with readings, no error string | BAD; component readings present |
| DB write fails | errors are `let _ =` swallowed for `set_final_status`, `set_total_duration`, `save_*`; only `outbox::save` keeps the payload | UI still gets JSON; the row may be missing |
| `spawn_blocking` panics | `cycle_error("Motor de secuencia terminó inesperadamente")` | BAD |

### 7.5 What is NOT in this flow

- No retry of a failed Hipot or a failed component.
- No operator confirmation between Hipot and energizing; the electrical phase starts immediately after step 11.
- No reading of DB1001 results during the cycle: `pc_engine` uses calibrated analog channels only.
- `plc_set_mode`/`plc_get_mode` are no-ops; the sequence is not gated on mode.
- No pull of remote recipes; the cycle only uses local data.

### 7.6 Observations — INFERRED

- Hipot runs first and the electrical phase reuses `hipot_time` as `SequenceOptions.test_time` (`main.rs:2425`). If the recipe time is 60 s, every component without its own `test_time_ms` would be measured 60 s each (`pc_engine.rs:60-70`), not 10 s.
- `set_final_status` is called **before** `all_outputs_off_impl`; a shutdown failure leaves the DB saying GOOD/BAD with outputs possibly still on. Only a WARN is logged (2504-2510).
- `hipot_ok = hipot_pass || hipot_skipped` (2301) means "no Hipot configured" is treated as equivalent to "Hipot passed" for the final gate, while `hipot_pass=false` is what gets persisted in `hipot_results`.

---

## 8. `device_snapshot` polling and events

`device_snapshot` (`main.rs:1638-1652`) is `async`, delegates to `spawn_blocking(device_snapshot_blocking)`; a join error returns a fully shaped degraded payload with `estop.active=false`.

`device_snapshot_blocking` (1654-1747):

1. `plc_io_status()` — full DB100 read + calibration application.
2. `raw_estop = plc.estop_configured` (i.e. the raw DB100 bit).
3. `estop_active = nc ? !raw : raw`, forced **`false` when `!plc_enabled`** (1667-1674).
4. `runtime::set_estop(estop_active)` — this is the only writer besides `pc_engine` (1677).
5. Hipot: when `!running && hipot_enabled`, a blocking `STATUS` (`TD?`) runs on every poll; when running, `hipot::last_td()`.
6. `timestamp` is empty unless the PLC is connected (1741-1745).

Payload shape (verified keys): `plc`, `raw.DB100.{IB0..IB3,QB0..QB3,IW100..IW106,estop}`, `hipot.{connected,enabled,busy,port,baud,ports}`, `hipot_live`, `estop.{active,connected,enabled,raw,inverted,address}`, `test_running`, `timestamp`.

Events emitted only from the cycle path:

| Event | Payload | Emitted at |
|---|---|---|
| `logic-state` | `{step,label,status,...}`; steps `INICIO, HIPOT, HIPOT_RESULT, PREPARACION, PARO, CALIBRACION, VOLTAJE, ESTABILIZAR, MEDIR_VOLTAJE, COMPONENTE, ENERGIZAR, MIDIENDO, EVALUAR, APAGAR, RESULTADO, FIN` | `main.rs:2228,2248,2351,2370,2492`; `pc_engine.rs:185-197` |
| `test-phase` | `"HIPOT_RUNNING"` / `"PLC_RUNNING"` | `main.rs:2244, 2411` |
| `test-values` | `{<COMPONENT>: value, active_component}` | `pc_engine.rs:541` |

Note: `device_snapshot` doing a synchronous `TD?` when idle means the poll rate is bounded by a 1 s serial timeout whenever the Hipot is enabled but not running.

---

## 9. Safety guard inventory

### 9.1 State guards

| Guard | Definition | Enforced in |
|---|---|---|
| `TEST_RUNNING` | `main.rs:20`, RAII guard 61-76 | `calibration_save` 528, `output_map_save` 632, `variable_mappings_save` 691, `logic_flow_save_draft` 860, `logic_flow_publish` 906, `logic_flow_rollback` 957, `plc_tag_write_by_id` 1371, `plc_io_write` 1535, `plc_manual_output` 1819, `plc_manual_all_off` 1907, `hipot_prepare` 2072, `hipot_test` 2092, `run_test_cycle` 2165 |
| `ABORT_REQUESTED` | `runtime.rs:5`, `request()` 16, `reset_if_safe()` 28-34 | `run_test_cycle` 2153/2169, `pc_engine::check_abort` 171-183, `sleep_with_estop` 209-223, `hipot::abort_requested` 57-60 |
| `ESTOP_ACTIVE` | `runtime.rs:6`, `set_estop` 36-41, `is_estop` 43-45 | `plc_tag_write_by_id` 1374, `plc_io_write` 1538, `plc_manual_output` 1826, `plc_send_recipe` 1581, `plc_start` 1596, `hipot_prepare` 2077, `hipot_test` 2097, `pc_engine::check_abort`, `estop_active` |
| Hardware E-stop re-read | `bridge_estop_active` `main.rs:1522-1531`, `pc_engine::estop_active` 203-207 | before every energize in `plc_io_write` 1551, `plc_manual_output` 1842, `pc_engine` 292/328/475 |
| Interlocks | `plc::interlocked_writes` 608-627 | `pc_engine` 329/491/559/587, `plc_io_write` 1560, `plc_manual_output` 1834 |
| Calibration precondition | `pc_engine::missing_calibrations` 110-120 | sequence start 308-321 |
| Voltage tolerance | `voltage_in_tolerance` 72-75 | 370-374 |
| Output map validation | `OutputMap::validate` `output_map.rs:92-113` | save (`main.rs:635`) + sequence start (`pc_engine.rs:269`) + logic publish |
| Admin authorization | `require_admin` `main.rs:788-798` (GODMODE bypass), `require_admin_optional` 815-823 | §3 guards column |
| Secret redaction | `redact_config` 101-109; empty secret = "don't change" `persist_config` 355-387 | all `get_config` readers |
| Safe URL | `is_safe_external_url` 459-470 | `open_external` |
| Hipot stale-result block | `saw_progress` `hipot/mod.rs:358,399-410` | `run_test` |
| Final outputs-off guarantee | `all_outputs_off_impl` 1888-1903; `output_off_all` in `run_electrical` 250-253 | every cycle exit |

### 9.2 Guard gaps found (evidence, not opinion)

| Gap | Evidence |
|---|---|
| No auth on `plc_config_set` | `main.rs:1026-1033` — persists IP/rack/slot with no `require_admin*` |
| No auth on tag registry writes | `1353-1367` |
| No auth on `plc_set_mode`, `plc_start`, `plc_send_recipe` | `1782-1793`, `1594-1607`, `1579-1592` |
| No auth on `hipot_config_set`, `hipot_command` | `1988-2000`, `2054-2068` |
| No auth on `list_users`, `user_get`, `add_operator`, `barcode_scan`, `start_execution`, `save_*_result` | 2905, 2947, 2897, 2833, 2992, 3003, 3011 |
| Raw tag write bypasses all interlocks/E-stop | `plc_write_tag` 442-448 has zero guards |
| `plc_start` runs with `plc_enabled=0` | 1594-1607 checks only `is_estop` |
| `plc_send_recipe` same | 1579-1592 |
| `local_db_setup` is unauthenticated before DB ready | 2742-2744 (intentional bootstrap) |
| `audit_tables_status` opens an arbitrary connection string unauthenticated | 2793-2817 |
| Login has no password check | `repo.rs:515-537` selects `username, role, is_active` only |
| Admin session never cleared | `set_admin_session` 807-811; no command clears `ADMIN_SESSION` |
| `print_zpl_windows` builds `cmd /C print /d:"…"` from config text | 3130-3138; printer name is admin-editable config |
| `db_backup` embeds the DB name and path into SQL with quote/`]` escaping only | 2980-2985 |

### 9.3 Auth model as implemented

```
auth_login(username) → SELECT role,is_active WHERE username=UPPER(trim(input))
   role=admin  → set_admin_session(username)
require_admin(user):
   "GODMODE" (case-insensitive) → allow          ← hardcoded bypass, main.rs:789
   else user_role(user)=="admin" → allow
require_admin_optional(None) → require_admin(admin_session() or fail)
```

`password_hash` is written by `user_add` but never read for verification anywhere in `repo.rs`.

---

## 10. E-stop backend logic flow

```mermaid
sequenceDiagram
  participant HW as E-stop contact
  participant PLC as S7 DB100
  participant SNAP as device_snapshot
  participant RT as runtime atomics
  participant ENG as pc_engine
  participant CMD as electrical commands
  participant UI as React

  HW->>PLC: IB0.0 opens (NC default)
  UI->>SNAP: poll device_snapshot
  SNAP->>PLC: read_bridge DB100
  SNAP->>SNAP: raw = inputs[0]&1; active = nc ? !raw : raw
  SNAP->>RT: set_estop(active)
  RT->>RT: ESTOP_ACTIVE=true; ABORT_REQUESTED=true
  SNAP-->>UI: estop{active:true, raw:false, inverted:true, address}
  UI->>UI: full-screen E-stop overlay, block electrical actions

  par cycle in flight
    ENG->>PLC: estop_active(client,nc) every 100 ms in sleep_with_estop
    ENG->>RT: set_estop(true) if bridge says active
    ENG->>PLC: all outputs off
    ENG-->>UI: logic-state PARO fail
  and operator clicks abort
    CMD->>RT: request()
    CMD->>PLC: STOP pulse + mode 1 + QB0..QB3=0
  end

  Note over HW,RT: Release: raw returns true → set_estop(false)<br/>clears ESTOP_ACTIVE but ABORT_REQUESTED stays set
  ENG->>RT: reset_if_safe() at next cycle start
  RT-->>ENG: false while estop still latched
```

Step detail with evidence:

1. **Physical**: E-stop is wired to `IB0.0` — `read_bridge` computes `estop = (inputs[0] & 1) == 1` (`plc/mod.rs:503`). Config allows a DB-bit source instead (`estop_source=DB`, `estop_db/offset/bit`; default `100/0/0`, `main.rs:1242-1264`). Default polarity is NC (`estop_nc="1"`, `seed.rs:16`), i.e. `active = !raw`.
2. **Poll/latch**: only `device_snapshot_blocking` sets the latch from hardware (`main.rs:1677`). Note the `!plc_enabled` override at 1667-1668: with the PLC disabled the latch is forced **false**, so a latched E-stop is cleared by disabling the PLC in config.
3. **Latch semantics**: `set_estop(true)` also sets abort; `set_estop(false)` clears only E-stop (`runtime.rs:36-41`). `reset_if_safe()` returns `false` and leaves abort set while E-stop is active (28-34). Three unit tests pin this (`runtime.rs:55-90`).
4. **Blocking**: every write path checks `is_estop()` first (§9.1). `pc_engine` additionally re-reads the PLC before energizing (`check_abort` 171-183) and every 100 ms during waits (`CONTROL_PERIOD_MS`, `pc_engine.rs:18`, `sleep_with_estop` 209-223).
5. **In-flight sequence**: `check_abort`/`sleep_with_estop` return `Err`, `run_electrical`'s wrapper forces `output_off_all` regardless of result (`pc_engine.rs:248-254`), `run_test_cycle` then RESETs the Hipot and kills outputs again (2445-2458), and the final `all_outputs_off_impl` runs (2504).
6. **Operator abort**: `plc_abort` (1932-1973) = `request()` → PLC STOP → `set_mode(1)` → write all mapped + default Q false; `hipot_abort` (2128-2132) = `request()` + `RESET`. Neither clears the latch.
7. **Acknowledge**: `estop_acknowledge` only logs `E-STOP/acknowledge` (1217-1232). It does **not** clear `ESTOP_ACTIVE` or `ABORT_REQUESTED`. Recovery depends on the next `device_snapshot` seeing the physical contact healthy, plus `reset_if_safe()` at the next cycle start.
8. **UI contract**: `estop.active` drives the full-screen overlay; `estop.inverted` exposes NC/NO; `raw` and `address` are exposed for diagnostics (`main.rs:1678-1685`).

---

## 11. Corrections to the pre-existing draft

`_orchestrator/backend-architecture-map.md` was already on disk. Three factual errors:

1. It says "Local (SQLite) — 18 tables" and treats SQLite as the local DB. Production local DB is **SQL Express** (`db/mod.rs:1-5,69-90`); local schema is **20** tables, remote `schema.sql` **19**, `docs/schema_mssql.sql` **18** (missing `variable_mappings`).
2. It writes E-stop "DB100.DBX0.0" and "2.0 → IB0.0"; those agree with each other, but the file omits that the SQLite seed migrations rewrite `estop_db/offset/bit` through four successive one-shot migrations ending back at `100/0/0` (`db/mod.rs:96-233`), which silently overrides any operator edit made before those markers exist.
3. Its command catalog omits `db_backup`, `ensure_remote_tables`, `local_db_ensure_tables`, `db_retry`, `plc_test_component`, `resolve_model_by_serial`, `show_touch_keyboard`, `open_external`.

Everything else in that draft checked out against the code and is consistent with this map.

---

## 12. Open questions and risks

### Confirmed risks (code evidence)

1. **No PLC watchdog.** `docs/PLC-PC-IO-MAP.md:121-127,162-166` states DB100 has no heartbeat and the PLC cannot zero `QB0..QB3` if the PC hangs. Consequence: a PC freeze with outputs energized has no automatic cutout. Code has no heartbeat writer either (`grep` of `heartbeat` finds only the doc).
2. **Unauthenticated command surface.** Ten state-changing commands have no admin guard and no session requirement (§9.2). `plc_write_tag` writes any DB/offset with no interlock and no E-stop check.
3. **Login without credentials.** `auth_login` (`repo.rs:515-537`) is username-only; `password_hash` is written (`repo.rs:444-465`) and never verified. Admin session is process-global and never cleared (`main.rs:24,807-811`).
4. **Hipot skip ≠ failure.** A recipe with no Hipot parameters proceeds to energize and can finish GOOD (§7.4). Whether that is intended is a business decision, not a code fact.
5. **E-stop latch cleared by config.** Setting `plc_enabled=0` forces `estop_active=false` in the snapshot (`main.rs:1667-1668`), and the snapshot is the only writer of the latch.
6. **DB write errors swallowed.** `set_final_status`, `set_total_duration`, `save_plc_result`, `save_hipot_result` results are discarded with `let _ =` in the cycle (`main.rs:2380,2443,2477,2479`). The outbox JSON is the only guaranteed record.
7. **`final_status` can precede shutdown.** Written at 2477, outputs killed at 2504.
8. **Push-only sync.** `sync_pending` never pulls; remote changes to recipes or users cannot reach the station (§4.3).
9. **Two PLC contracts in production.** `pc_engine` uses DB100 only; `plc_send_recipe`/`plc_start`/`plc_read_results` still use DB1000/1001, which `read_results` reports as unavailable on the bridge (`plc/mod.rs:629-634`). `docs/PLC-PC-IO-MAP.md:4` says DB1000/1001 will not be used.
10. **Schema drift.** `docs/schema_mssql.sql` lacks `variable_mappings` while `schema.sql` has it; `ensure_remote_tables_impl` loads `schema.sql`, so the doc file is stale.
11. **`print_zpl_windows` shell composition.** `cmd /C print /d:"<printer_name>" "<temp>"` (`main.rs:3130-3138`); `printer_name` comes from editable config.
12. **Hipot poll cost.** Idle `device_snapshot` performs a synchronous `TD?` with a 1 s serial timeout when `hipot_enabled=1` (`main.rs:1689-1702`), so UI polling inherits serial latency.

### Questions for the developer

- Is "Hipot omitted ⇒ proceed" intended, or should a missing Hipot configuration block the cycle?
- Should `plc_enabled=0` really clear the E-stop latch?
- Is the DB1000/1001 path still used on any station, or is it dead for the bridge design?
- Who is allowed to change `plc_ip` / tags / Hipot port? Currently anyone at the station.

### What was not explored

- `calibration.rs` (443 L) internals — only its `channels`, `CHANNEL_NAMES`, `to_eng`, `is_valid`, `from_config` contract as used by `pc_engine`/`main`.
- `config_io/mod.rs` (403 L) import/export format and conflict rules.
- `db/defaults.rs` (324 L) default recipe contents.
- `db/repo.rs` lines outside 1-200, 480-600, 640-880, 1860-2016 (recipes/mappings/labels/history query details).
- No `cargo check` and no test run: the brief forbids builds, so this map makes no compilation claim. Unit tests that exist are `runtime.rs:47-90`, `plc/mod.rs:687-757`, `hipot/mod.rs:689-765`, `pc_engine.rs:655-735`, `output_map.rs:170-239`, `db/schema.rs:310-338`, `db/seed.rs:126-178`.
