//! Capa de datos local.
//!
//! `init()` prepara **SQL Express** (esquema + seed) y es lo que usa la app en
//! producción. `open()` (SQLite) se conserva únicamente para la migración
//! `SQLite -> SQL Express` y para tests.

pub mod config;
pub mod defaults;
pub mod odbc_local;
pub mod outbox;
pub mod paths;
pub mod repo;
pub mod schema;
pub mod seed;

use rusqlite::Connection;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};

static DB_READY: AtomicBool = AtomicBool::new(false);
static DB_INITIALIZING: AtomicBool = AtomicBool::new(false);
static DB_ERROR: OnceLock<Mutex<Option<String>>> = OnceLock::new();

fn error_slot() -> &'static Mutex<Option<String>> {
    DB_ERROR.get_or_init(|| Mutex::new(None))
}

pub fn is_ready() -> bool {
    DB_READY.load(Ordering::SeqCst)
}

pub fn last_error() -> Option<String> {
    error_slot().lock().ok().and_then(|guard| guard.clone())
}

pub fn set_ready(ready: bool) {
    DB_READY.store(ready, Ordering::SeqCst);
    if ready {
        if let Ok(mut guard) = error_slot().lock() {
            *guard = None;
        }
    }
}

pub fn set_error(error: String) {
    eprintln!("[db] {}", error);
    if let Ok(mut guard) = error_slot().lock() {
        *guard = Some(error);
    }
    DB_READY.store(false, Ordering::SeqCst);
}

/// Abre la BD local con el esquema garantizado.
pub fn open() -> rusqlite::Result<Connection> {
    let conn = Connection::open(paths::db_path())?;
    // WAL mejora la concurrencia entre el hilo de UI y el de sync.
    let _ = conn.execute_batch(
        "PRAGMA journal_mode=WAL;\
         PRAGMA synchronous=NORMAL;\
         PRAGMA foreign_keys=ON;\
         PRAGMA busy_timeout=5000;",
    );
    schema::ensure_schema(&conn);
    Ok(conn)
}

/// Inicialización de arranque: esquema SQL Express + valores por defecto.
/// Debe ejecutarse fuera del hilo principal: puede tardar si SQL Express no está listo.
pub fn init() -> Result<(), String> {
    if DB_INITIALIZING
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Err("La base de datos ya se está inicializando".to_string());
    }
    let result = (|| -> Result<(), String> {
        let config = odbc_local::config_value();
        if let Err(e) = odbc_local::ensure_database(&config) {
            eprintln!("[db] no se pudo asegurar HiPotDB: {}", e);
        }
        odbc_local::ensure_schema()?;
        seed_express()?;
        defaults::seed_express()?;
        repo::variable_mappings_seed()?;
        let _ = repo::logs_prune(30, 5000);
        Ok(())
    })();
    DB_INITIALIZING.store(false, Ordering::SeqCst);
    result
}

fn seed_express() -> Result<(), String> {
    use crate::db::seed::{DEFAULT_CONFIGS, DEFAULT_TEMPLATE_JSON};
    use odbc_local::{execute, query_one, sql_bool, sql_text, with_transaction};

    with_transaction(|conn| {
        let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());

        // Migración única: el 3865 usa 38400 baud (manual, Apéndice D).
        let baud_migrated = query_one(
            conn,
            "SELECT COUNT(*) AS n FROM configurations WHERE config_key = 'migration_hipot_baud_38400'",
        )?
        .and_then(|row| row.get("n").and_then(|v| v.as_i64()))
        .unwrap_or(0);
        if baud_migrated == 0 {
            execute(
                conn,
                &format!(
                    "UPDATE configurations SET config_value = '38400', updated_at = {now} \
                     WHERE config_key = 'hipot_baud' AND config_value = '9600'",
                    now = now
                ),
            )?;
            execute(
                conn,
                &format!(
                    "INSERT INTO configurations (config_key, config_value, updated_at) \
                     VALUES ('migration_hipot_baud_38400', '1', {now})",
                    now = now
                ),
            )?;
        }

        // Migración única: el paro de la app pasa de DB100/0/0 a DB1001/2/5.
        let estop_migrated = query_one(
            conn,
            "SELECT COUNT(*) AS n FROM configurations WHERE config_key = 'migration_estop_db1001_2_5'",
        )?
        .and_then(|row| row.get("n").and_then(|v| v.as_i64()))
        .unwrap_or(0);
        if estop_migrated == 0 {
            execute(
                conn,
                &format!(
                    "UPDATE configurations SET config_value = '1001', updated_at = {now} \
                     WHERE config_key = 'estop_db' AND config_value = '100'",
                    now = now
                ),
            )?;
            execute(
                conn,
                &format!(
                    "UPDATE configurations SET config_value = '2', updated_at = {now} \
                     WHERE config_key = 'estop_offset' AND config_value = '0'",
                    now = now
                ),
            )?;
            execute(
                conn,
                &format!(
                    "UPDATE configurations SET config_value = '5', updated_at = {now} \
                     WHERE config_key = 'estop_bit' AND config_value = '0'",
                    now = now
                ),
            )?;
            execute(
                conn,
                &format!(
                    "INSERT INTO configurations (config_key, config_value, updated_at) \
                     VALUES ('migration_estop_db1001_2_5', '1', {now})",
                    now = now
                ),
            )?;
        }

        // Migración única: el paro real está en DB1001.DBX2.4, no 2.5.
        let estop_bit_migrated = query_one(
            conn,
            "SELECT COUNT(*) AS n FROM configurations WHERE config_key = 'migration_estop_bit_2_4'",
        )?
        .and_then(|row| row.get("n").and_then(|v| v.as_i64()))
        .unwrap_or(0);
        if estop_bit_migrated == 0 {
            execute(
                conn,
                &format!(
                    "UPDATE configurations SET config_value = '4', updated_at = {now} \
                     WHERE config_key = 'estop_bit' AND config_value = '5'",
                    now = now
                ),
            )?;
            execute(
                conn,
                &format!(
                    "INSERT INTO configurations (config_key, config_value, updated_at) \
                     VALUES ('migration_estop_bit_2_4', '1', {now})",
                    now = now
                ),
            )?;
        }

        // Migración única: el paro pasa a DB100.IB0.0 (PLC puente).
        let bridge_estop_migrated = query_one(
            conn,
            "SELECT COUNT(*) AS n FROM configurations WHERE config_key = 'migration_estop_bridge_db100'",
        )?
        .and_then(|row| row.get("n").and_then(|v| v.as_i64()))
        .unwrap_or(0);
        if bridge_estop_migrated == 0 {
            execute(
                conn,
                &format!(
                    "UPDATE configurations SET config_value = '100', updated_at = {now} \
                     WHERE config_key = 'estop_db' AND config_value = '1001'",
                    now = now
                ),
            )?;
            execute(
                conn,
                &format!(
                    "UPDATE configurations SET config_value = '0', updated_at = {now} \
                     WHERE config_key = 'estop_offset' AND config_value = '2'",
                    now = now
                ),
            )?;
            execute(
                conn,
                &format!(
                    "UPDATE configurations SET config_value = '0', updated_at = {now} \
                     WHERE config_key = 'estop_bit' AND config_value IN ('4', '5')",
                    now = now
                ),
            )?;
            execute(
                conn,
                &format!(
                    "INSERT INTO configurations (config_key, config_value, updated_at) \
                     VALUES ('migration_estop_bridge_db100', '1', {now})",
                    now = now
                ),
            )?;
        }

        for (key, value) in DEFAULT_CONFIGS {
            execute(
                conn,
                &format!(
                    "IF NOT EXISTS (SELECT 1 FROM configurations WHERE config_key = {k}) \
                     INSERT INTO configurations (config_key, config_value, updated_at) \
                     VALUES ({k}, {v}, {now})",
                    k = sql_text(key),
                    v = sql_text(value),
                    now = now
                ),
            )?;
        }

        execute(
            conn,
            &format!(
                "IF NOT EXISTS (SELECT 1 FROM users WHERE username = 'ADMIN') \
                 INSERT INTO users (username, password_hash, role, is_active, created_at) \
                 VALUES ('ADMIN', '', 'admin', 1, {})",
                now
            ),
        )?;

        let templates = query_one(conn, "SELECT COUNT(*) AS n FROM label_templates")?
            .and_then(|row| row.get("n").and_then(|v| v.as_i64()))
            .unwrap_or(0);
        if templates == 0 {
            execute(
                conn,
                &format!(
                    "INSERT INTO label_templates \
                     (name, width_mm, height_mm, canvas_data, is_default, created_at, updated_at) \
                     VALUES ('Predeterminada 100x60', 100, 60, {}, {}, {}, {})",
                    sql_text(DEFAULT_TEMPLATE_JSON),
                    sql_bool(true),
                    now,
                    now
                ),
            )?;
        }
        Ok(())
    })
}
