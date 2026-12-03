// HiPotApp: aplicación Tauri 2 + núcleo Rust (PLC, Hipot, BD, impresión).
// Un solo ejecutable, sin sidecar Python ni puertos HTTP.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod calibration;
mod config_io;
mod db;
mod hipot;
mod logic_flow;
mod output_map;
mod pc_engine;
mod plc;
mod runtime;

use tauri::{Emitter, Manager};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};

static CONFIG_CACHE: OnceLock<Mutex<serde_json::Value>> = OnceLock::new();
static TEST_RUNNING: AtomicBool = AtomicBool::new(false);
static BOOT_STARTED: OnceLock<std::time::Instant> = OnceLock::new();
// Sesión admin en backend. Se abre con auth_login de un usuario admin y
// permite que los comandos que la UI llama sin `user` sigan protegidos.
static ADMIN_SESSION: Mutex<Option<String>> = Mutex::new(None);
static REMOTE_STATUS: OnceLock<Mutex<serde_json::Value>> = OnceLock::new();

fn remote_status_slot() -> &'static Mutex<serde_json::Value> {
    REMOTE_STATUS.get_or_init(|| {
        Mutex::new(serde_json::json!({
            "online": false,
            "state": "checking",
            "message": "Verificando servidor remoto",
            "checked_at": null
        }))
    })
}

fn set_remote_status(value: serde_json::Value) {
    if let Ok(mut guard) = remote_status_slot().lock() {
        *guard = value;
    }
}

fn remote_status() -> serde_json::Value {
    remote_status_slot()
        .lock()
        .map(|guard| guard.clone())
        .unwrap_or_else(|_| serde_json::json!({ "online": false, "state": "error" }))
}

const SENSITIVE_CONFIG_KEYS: &[&str] = &[
    "sql_password",
    "db_local_password",
    "password_hash",
    "password",
    "api_key",
    "secret",
    "token",
];

struct TestRunningGuard;

impl TestRunningGuard {
    fn new() -> Option<Self> {
        TEST_RUNNING
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .ok()
            .map(|_| Self)
    }
}

impl Drop for TestRunningGuard {
    fn drop(&mut self) {
        TEST_RUNNING.store(false, Ordering::SeqCst);
    }
}

fn default_config_json() -> serde_json::Value {
    let mut map = serde_json::Map::new();
    for (key, value) in db::seed::DEFAULT_CONFIGS {
        map.insert(
            (*key).to_string(),
            serde_json::Value::String((*value).to_string()),
        );
    }
    serde_json::Value::Object(map)
}

fn config_cache() -> &'static Mutex<serde_json::Value> {
    CONFIG_CACHE.get_or_init(|| Mutex::new(default_config_json()))
}

/// Configuración en memoria sin redactar. Solo para uso interno (sync, ODBC).
fn get_config_raw() -> serde_json::Value {
    config_cache()
        .lock()
        .map(|guard| guard.clone())
        .unwrap_or_else(|_| default_config_json())
}

fn redact_config(value: &mut serde_json::Value) {
    if let Some(obj) = value.as_object_mut() {
        for key in SENSITIVE_CONFIG_KEYS {
            if obj.contains_key(*key) {
                obj.insert((*key).to_string(), serde_json::json!(""));
            }
        }
    }
}

/// La UI ya no recibe `sql_password`. Si construye una cadena ODBC con
/// `Pwd=` vacío, el backend rellena la contraseña guardada.
fn inject_saved_sql_password(conn_str: &str) -> String {
    let cfg = get_config_raw();
    let pwd = cfg
        .get("sql_password")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    if pwd.is_empty() {
        return conn_str.to_string();
    }
    let lower = conn_str.to_ascii_lowercase();
    if let Some(pos) = lower.find("pwd=") {
        let start = pos + 4;
        let rest = &conn_str[start..];
        let end = rest.find(';').unwrap_or(rest.len());
        if rest[..end].trim().is_empty() {
            return format!("{}{}{}", &conn_str[..start], pwd, &rest[end..]);
        }
        return conn_str.to_string();
    }
    if lower.contains("uid=") {
        return format!("{};Pwd={};", conn_str.trim_end_matches(';'), pwd);
    }
    conn_str.to_string()
}

/// Configuración en memoria para el frontend. Nunca bloquea esperando SQL
/// Express y nunca expone contraseñas, hashes ni tokens.
#[tauri::command]
fn get_config() -> serde_json::Value {
    let mut value = get_config_raw();
    redact_config(&mut value);
    value
}

fn reload_config_from_db() {
    let value = db::repo::config_get_all();
    let non_empty = value
        .as_object()
        .map(|obj| !obj.is_empty())
        .unwrap_or(false);
    if non_empty {
        if let Ok(mut guard) = config_cache().lock() {
            *guard = value;
        }
    }
}

fn service_state(name: &str) -> serde_json::Value {
    let output = std::process::Command::new("sc.exe").args(["query", name]).output();
    match output {
        Ok(out) if out.status.success() => {
            let text = String::from_utf8_lossy(&out.stdout).to_uppercase();
            let state = if text.contains("START_PENDING") {
                "START_PENDING"
            } else if text.contains("STOP_PENDING") {
                "STOP_PENDING"
            } else if text.contains("CONTINUE_PENDING") {
                "CONTINUE_PENDING"
            } else if text.contains("PAUSE_PENDING") {
                "PAUSE_PENDING"
            } else if text.contains("RUNNING") {
                "RUNNING"
            } else if text.contains("PAUSED") {
                "PAUSED"
            } else if text.contains("STOPPED") {
                "STOPPED"
            } else {
                "UNKNOWN"
            };
            serde_json::json!({ "name": name, "state": state, "available": true })
        }
        _ => serde_json::json!({ "name": name, "state": "NOT_FOUND", "available": false }),
    }
}

fn sql_service_name() -> String {
    let cfg = db::odbc_local::config();
    let instance = cfg.server.split('\\').nth(1).unwrap_or("").trim();
    if instance.is_empty() || instance.eq_ignore_ascii_case("(local)") {
        "MSSQLSERVER".to_string()
    } else {
        format!("MSSQL${}", instance)
    }
}

fn remote_connection_string(config: &serde_json::Value) -> Option<String> {
    let server = config_text(config, "sql_server");
    if server.trim().is_empty() {
        return None;
    }
    let database = {
        let value = config_text(config, "sql_database");
        if value.trim().is_empty() { "HiPotDB_Central".to_string() } else { value }
    };
    let user = config_text(config, "sql_user");
    let password = config_text(config, "sql_password");
    let driver = "ODBC Driver 17 for SQL Server";
    let base = if user.trim().is_empty() {
        format!("Driver={{{}}};Server={};Database={};Trusted_Connection=yes;", driver, server, database)
    } else {
        format!("Driver={{{}}};Server={};Database={};Uid={};Pwd={};", driver, server, database, user, password)
    };
    Some(inject_saved_sql_password(&base))
}

#[tauri::command]
fn remote_probe(remote_conn_str: Option<String>) -> serde_json::Value {
    use odbc_api::{ConnectionOptions, Environment};
    let config = get_config();
    let saved_server = config_text(&config, "sql_server");
    let provided_conn_str = remote_conn_str.filter(|s| !s.trim().is_empty());
    if saved_server.trim().is_empty() && provided_conn_str.is_none() {
        let value = serde_json::json!({
            "online": false,
            "state": "disabled",
            "message": "Sin servidor remoto configurado; modo local",
            "server": "",
            "checked_at": chrono::Local::now().format("%H:%M:%S").to_string()
        });
        set_remote_status(value.clone());
        return value;
    }
    let server = if saved_server.trim().is_empty() {
        "(manual)".to_string()
    } else {
        saved_server
    };
    let conn_str = provided_conn_str
        .unwrap_or_else(|| remote_connection_string(&config).unwrap_or_default());
    if conn_str.trim().is_empty() {
        let value = serde_json::json!({
            "online": false,
            "state": "error",
            "message": "Cadena de conexión remota vacía",
            "server": server,
            "checked_at": chrono::Local::now().format("%H:%M:%S").to_string()
        });
        set_remote_status(value.clone());
        return value;
    }
    let result = (|| -> Result<(), String> {
        let env = Environment::new().map_err(|e| format!("ODBC: {}", e))?;
        let options = ConnectionOptions {
            login_timeout_sec: Some(3),
            ..Default::default()
        };
        let mut conn = env
            .connect_with_connection_string(&conn_str, options)
            .map_err(|e| format!("Conexión remota: {}", e))?;
        conn.execute("SELECT 1", (), None)
            .map_err(|e| format!("Consulta remota: {}", e))?;
        Ok(())
    })();
    let value = match result {
        Ok(()) => serde_json::json!({
            "online": true,
            "state": "online",
            "message": "Servidor remoto conectado",
            "server": server,
            "checked_at": chrono::Local::now().format("%H:%M:%S").to_string()
        }),
        Err(error) => serde_json::json!({
            "online": false,
            "state": "offline",
            "message": "Servidor remoto no disponible; modo local",
            "server": server,
            "error": error,
            "checked_at": chrono::Local::now().format("%H:%M:%S").to_string()
        }),
    };
    set_remote_status(value.clone());
    value
}

#[tauri::command]
fn boot_status() -> serde_json::Value {
    let started = BOOT_STARTED.get_or_init(std::time::Instant::now);
    let local = db::odbc_local::config();
    let service = sql_service_name();
    let db_ready = db::is_ready();
    let db_error = db::last_error();
    serde_json::json!({
        "elapsed_ms": started.elapsed().as_millis() as u64,
        "db_ready": db_ready,
        "db_initializing": !db_ready && db_error.is_none(),
        "db_error": db_error,
        "local_instance": local.server,
        "local_database": local.name,
        "sql_service": service_state(&service),
        "sql_browser": service_state("SQLBrowser"),
        "remote": remote_status(),
        "timestamp": chrono::Local::now().format("%H:%M:%S").to_string()
    })
}

#[tauri::command]
fn app_health() -> serde_json::Value {
    let db_ready = db::is_ready();
    let db_error = db::last_error();
    let cfg = get_config();
    let plc_ip = cfg
        .get("plc_ip")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    serde_json::json!({
        "status": if db_ready { "healthy" } else if db_error.is_some() { "error" } else { "starting" },
        "runtime": "rust",
        "database": db_ready,
        "database_engine": "SQL Express",
        "db_ready": db_ready,
        "db_initializing": !db_ready && db_error.is_none(),
        "db_error": db_error,
        "remote": remote_status(),
        "plc_configured": !plc_ip.is_empty(),
        "version": env!("CARGO_PKG_VERSION"),
        "timestamp": std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0),
    })
}

fn initialize_db_in_background() {
    std::thread::spawn(|| match db::init() {
        Ok(()) => {
            reload_config_from_db();
            db::set_ready(true);
        }
        Err(e) if e.contains("ya se está inicializando") => {}
        Err(e) => db::set_error(e),
    });
}

#[tauri::command]
fn db_retry() -> String {
    initialize_db_in_background();
    "retrying".to_string()
}

fn persist_config(values: serde_json::Value) -> String {
    // Un campo secreto vacío desde la UI significa "no cambiar": la UI ya no
    // recibe el valor real y no debe borrarlo al guardar otros campos.
    let mut values = values;
    if let Some(obj) = values.as_object_mut() {
        for key in SENSITIVE_CONFIG_KEYS {
            let empty = obj
                .get(*key)
                .and_then(|v| v.as_str())
                .map(|s| s.trim().is_empty())
                .unwrap_or(false);
            if empty {
                obj.remove(*key);
            }
        }
    }
    if values.as_object().map(|o| o.is_empty()).unwrap_or(true) {
        return "saved".to_string();
    }
    match db::repo::config_set(&values) {
        Ok(_) => {
            if let Ok(mut cache) = config_cache().lock() {
                if let (Some(dst), Some(src)) = (cache.as_object_mut(), values.as_object()) {
                    for (key, value) in src {
                        dst.insert(key.clone(), value.clone());
                    }
                }
            }
            "saved".to_string()
        }
        Err(e) => format!("error: {}", e),
    }
}

#[tauri::command]
fn set_config(values: serde_json::Value, user: Option<String>) -> String {
    if let Err(e) = require_admin_optional(user.as_deref()) {
        return format!("error: {}", e);
    }
    let remote_changed = values
        .as_object()
        .map(|obj| {
            obj.contains_key("sql_server")
                || obj.contains_key("sql_database")
                || obj.contains_key("sql_user")
                || obj.contains_key("sql_password")
        })
        .unwrap_or(false);
    let result = persist_config(values);
    if remote_changed {
        std::thread::spawn(|| {
            let _ = remote_probe(None);
        });
    }
    result
}

#[tauri::command]
fn plc_status(ip: String, rack: u16, slot: u16) -> bool {
    use std::net::IpAddr;
    use std::time::Duration;
    let addr: IpAddr = match ip.parse() {
        Ok(a) => a,
        Err(_) => return false,
    };
    let mut opts = s7::tcp::Options::new(addr, rack, slot, s7::transport::Connection::OP);
    opts.read_timeout = Duration::from_millis(1000);
    opts.write_timeout = Duration::from_millis(1000);
    let transport = match s7::tcp::Transport::connect(opts) {
        Ok(t) => t,
        Err(_) => return false,
    };
    let mut client = match s7::client::Client::new(transport) {
        Ok(c) => c,
        Err(_) => return false,
    };
    let mut buf = vec![0u8; 1];
    client.ab_read(0, 1, &mut buf).is_ok()
}

#[tauri::command]
fn plc_read_tag(ip: String, rack: u16, slot: u16, db: i32, offset: i32, data_type: String, bit: i32) -> Result<serde_json::Value, String> {
    let cfg = plc::PlcConfig { ip, rack, slot };
    let mut client = plc::connect(&cfg, 2000)?;
    plc::read_tag(&mut client, db, offset, &data_type, bit)
}

#[tauri::command]
fn plc_write_tag(ip: String, rack: u16, slot: u16, db: i32, offset: i32, data_type: String, value: serde_json::Value, bit: i32) -> Result<String, String> {
    let cfg = plc::PlcConfig { ip, rack, slot };
    let mut client = plc::connect(&cfg, 2000)?;
    plc::write_tag(&mut client, db, offset, &data_type, &value, bit)?;
    Ok("written".to_string())
}

#[tauri::command]
fn show_touch_keyboard() {
    #[cfg(target_os = "windows")]
    {
        let tabtip = "C:\\Program Files\\Common Files\\Microsoft Shared\\Ink\\TabTip.exe";
        let _ = std::process::Command::new(tabtip).spawn();
    }
}

fn is_safe_external_url(url: &str) -> bool {
    let url = url.trim();
    if !url.to_ascii_lowercase().starts_with("https://") {
        return false;
    }
    // Sin espacios, controles ni metacaracteres de shell/URL.
    !url.chars().any(|c| {
        c.is_whitespace()
            || c.is_control()
            || matches!(c, '"' | '\'' | '&' | '|' | '<' | '>' | '^' | '`' | '%')
    })
}

#[tauri::command]
fn open_external(url: String) -> Result<(), String> {
    if !is_safe_external_url(&url) {
        return Err("URL externa rechazada: solo se permite https:// sin metacaracteres".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        // Sin `cmd`: la URL se pasa como argumento directo al handler.
        std::process::Command::new("rundll32.exe")
            .args(["url.dll,FileProtocolHandler", url.trim()])
            .spawn()
            .map_err(|e| format!("No se pudo abrir la URL: {}", e))?;
    }
    Ok(())
}

// --- Calibración analógica ---

#[tauri::command]
fn calibration_get() -> serde_json::Value {
    let config = get_config();
    let cal = calibration::AnalogCalibration::from_config(&config);
    let mut out = cal.to_json();
    if let Some(obj) = out.as_object_mut() {
        let version = config
            .get("analog_calibration_version")
            .and_then(|v| v.as_str())
            .unwrap_or("0");
        obj.insert("version".to_string(), serde_json::json!(version));
        obj.insert(
            "updated_at".to_string(),
            serde_json::json!(config
                .get("analog_calibration_updated_at")
                .and_then(|v| v.as_str())
                .unwrap_or("")),
        );
        obj.insert(
            "updated_by".to_string(),
            serde_json::json!(config
                .get("analog_calibration_updated_by")
                .and_then(|v| v.as_str())
                .unwrap_or("")),
        );
        obj.insert(
            "all_valid".to_string(),
            serde_json::json!(cal.channels.iter().all(|ch| ch.is_valid())),
        );
    }
    out
}

#[tauri::command]
fn calibration_save(payload: serde_json::Value, user: String) -> String {
    if let Err(e) = require_admin(&user) {
        return format!("error: {}", e);
    }
    if TEST_RUNNING.load(Ordering::SeqCst) {
        return "error: No se puede calibrar con una secuencia en curso".to_string();
    }
    let cal = match calibration::AnalogCalibration::validate_payload(&payload) {
        Ok(cal) => cal,
        Err(e) => return format!("error: {}", e),
    };
    let config = get_config();
    let version = calibration::next_version(
        config
            .get("analog_calibration_version")
            .and_then(|v| v.as_str())
            .unwrap_or("0"),
    );
    let now = chrono::Local::now()
        .format("%Y-%m-%d %H:%M:%S")
        .to_string();
    let user = if user.trim().is_empty() {
        "ADMIN".to_string()
    } else {
        user.trim().to_string()
    };
    let stored = cal.storage_json();
    let result = persist_config(serde_json::json!({
        "analog_calibration": stored,
        "analog_calibration_version": version.to_string(),
        "analog_calibration_updated_at": now,
        "analog_calibration_updated_by": user,
    }));
    if result == "saved" {
        let calibrated = cal.channels.iter().filter(|ch| ch.is_valid()).count();
        let detail = format!(
            "Calibración analógica v{} guardada por {} ({} canales calibrados)",
            version, user, calibrated
        );
        let _ = db::repo::log_add(
            "INFO",
            "PLC",
            "calibration_save",
            Some(&detail),
            None,
            Some(&stored),
            None,
            None,
            true,
            None,
        );
    }
    result
}

// --- Mapa configurable de salidas ---

#[tauri::command]
fn test_running() -> bool {
    TEST_RUNNING.load(Ordering::SeqCst)
}

#[tauri::command]
fn output_map_get() -> serde_json::Value {
    let config = get_config();
    let map = output_map::OutputMap::from_config(&config);
    let mut out = map.to_json();
    if let Some(obj) = out.as_object_mut() {
        obj.insert(
            "version".to_string(),
            serde_json::json!(config
                .get("output_map_version")
                .and_then(|v| v.as_str())
                .unwrap_or("0")),
        );
        obj.insert(
            "updated_at".to_string(),
            serde_json::json!(config
                .get("output_map_updated_at")
                .and_then(|v| v.as_str())
                .unwrap_or("")),
        );
        obj.insert(
            "updated_by".to_string(),
            serde_json::json!(config
                .get("output_map_updated_by")
                .and_then(|v| v.as_str())
                .unwrap_or("")),
        );
        obj.insert("valid".to_string(), serde_json::json!(map.validate().is_ok()));
        obj.insert(
            "logical_outputs".to_string(),
            serde_json::json!(output_map::LOGICAL_OUTPUTS
                .iter()
                .map(|(key, label, default)| serde_json::json!({
                    "key": key, "label": label, "default": default
                }))
                .collect::<Vec<_>>()),
        );
    }
    out
}

#[tauri::command]
fn output_map_save(payload: serde_json::Value, user: String) -> String {
    if let Err(e) = require_admin(&user) {
        return format!("error: {}", e);
    }
    if TEST_RUNNING.load(Ordering::SeqCst) {
        return "error: No se puede editar el mapa con una secuencia en curso".to_string();
    }
    let map = match output_map::OutputMap::validate_payload(&payload) {
        Ok(map) => map,
        Err(e) => return format!("error: {}", e),
    };
    let config = get_config();
    let version = calibration::next_version(
        config
            .get("output_map_version")
            .and_then(|v| v.as_str())
            .unwrap_or("0"),
    );
    let now = chrono::Local::now()
        .format("%Y-%m-%d %H:%M:%S")
        .to_string();
    let user = if user.trim().is_empty() {
        "ADMIN".to_string()
    } else {
        user.trim().to_string()
    };
    let stored = map.storage_json();
    let result = persist_config(serde_json::json!({
        "output_map": stored,
        "output_map_version": version.to_string(),
        "output_map_updated_at": now,
        "output_map_updated_by": user,
    }));
    if result == "saved" {
        let detail = format!("Mapa de salidas v{} guardado por {}", version, user);
        let _ = db::repo::log_add(
            "INFO",
            "PLC",
            "output_map_save",
            Some(&detail),
            None,
            Some(&stored),
            None,
            None,
            true,
            None,
        );
    }
    result
}

// --- Mapeo de variables app <-> PLC/Hipot ---

#[tauri::command]
fn variable_mappings_get() -> serde_json::Value {
    db::repo::variable_mappings_list()
}

#[tauri::command]
fn variable_mappings_save(items: serde_json::Value, user: String) -> String {
    if let Err(e) = require_admin(&user) {
        return format!("error: {}", e);
    }
    if TEST_RUNNING.load(Ordering::SeqCst) {
        return "error: No se puede editar el mapeo con una secuencia en curso".to_string();
    }
    let actor = if user.trim().is_empty() {
        "ADMIN".to_string()
    } else {
        user.trim().to_string()
    };
    if let Err(e) = db::repo::variable_mappings_save(&items, &actor) {
        return format!("error: {}", e);
    }

    // Las salidas lógicas del PLC alimentan el mapa de salidas de la secuencia.
    let mut map = output_map::OutputMap::from_config(&get_config());
    let list = items.get("items").unwrap_or(&items);
    if let Some(list) = list.as_array() {
        for item in list {
            if item.get("source_type").and_then(|v| v.as_str()) != Some("PLC_Q") {
                continue;
            }
            let (Some(key), Some(address)) = (
                item.get("app_key").and_then(|v| v.as_str()),
                item.get("plc_address").and_then(|v| v.as_str()),
            ) else {
                continue;
            };
            let key = key.trim();
            if output_map::LOGICAL_OUTPUTS
                .iter()
                .any(|(known, _, _)| *known == key)
            {
                map.outputs
                    .insert(key.to_string(), address.trim().to_string());
            }
        }
    }

    let stored = map.storage_json();
    if let Err(e) = map.validate() {
        let detail = format!(
            "Mapeos guardados, pero el mapa de salidas no se actualizó: {}",
            e
        );
        let _ = db::repo::log_add(
            "WARN",
            "PLC",
            "variable_mappings_save",
            Some(&detail),
            None,
            Some(&stored),
            None,
            None,
            false,
            None,
        );
        return format!("warning: {}", detail);
    }

    let config = get_config();
    let version = calibration::next_version(
        config
            .get("output_map_version")
            .and_then(|v| v.as_str())
            .unwrap_or("0"),
    );
    let now = chrono::Local::now()
        .format("%Y-%m-%d %H:%M:%S")
        .to_string();
    let result = persist_config(serde_json::json!({
        "output_map": stored,
        "output_map_version": version.to_string(),
        "output_map_updated_at": now,
        "output_map_updated_by": actor,
    }));
    if result == "saved" {
        let detail = format!(
            "Mapeo de variables y mapa de salidas v{} guardados por {}",
            version, actor
        );
        let _ = db::repo::log_add(
            "INFO",
            "PLC",
            "variable_mappings_save",
            Some(&detail),
            None,
            Some(&stored),
            None,
            None,
            true,
            None,
        );
    }
    result
}

// --- Flujo de lógica restringido ---

fn require_admin(user: &str) -> Result<(), String> {
    if user.trim().eq_ignore_ascii_case("GODMODE") {
        return Ok(());
    }
    let role = db::repo::user_role(user)?;
    if role.eq_ignore_ascii_case("admin") {
        Ok(())
    } else {
        Err(format!("El usuario {} no tiene rol de administrador", user.trim()))
    }
}

fn admin_session() -> Option<String> {
    ADMIN_SESSION
        .lock()
        .ok()
        .and_then(|guard| guard.clone())
}

fn set_admin_session(user: &str) {
    if let Ok(mut guard) = ADMIN_SESSION.lock() {
        *guard = Some(user.trim().to_uppercase());
    }
}

/// Autorización para comandos que la UI puede llamar sin `user` (usa la
/// sesión admin abierta por `auth_login`). GODMODE sigue siendo bypass.
fn require_admin_optional(user: Option<&str>) -> Result<(), String> {
    if let Some(user) = user.filter(|u| !u.trim().is_empty()) {
        return require_admin(user);
    }
    if let Some(session) = admin_session() {
        return require_admin(&session);
    }
    Err("Se requiere usuario administrador (sesión no iniciada)".to_string())
}

fn config_text(config: &serde_json::Value, key: &str) -> String {
    config
        .get(key)
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string()
}

#[tauri::command]
fn logic_flow_get() -> serde_json::Value {
    let config = get_config();
    let draft = logic_flow::LogicFlow::from_config_key(&config, "logic_flow_draft");
    let published = logic_flow::LogicFlow::from_config(&config);
    serde_json::json!({
        "draft": draft.to_json(),
        "published": published.to_json(),
        "defaults": logic_flow::LogicFlow::defaults().to_json(),
        "draft_version": config_text(&config, "logic_flow_draft_version"),
        "published_version": config_text(&config, "logic_flow_published_version"),
        "draft_at": config_text(&config, "logic_flow_draft_at"),
        "draft_by": config_text(&config, "logic_flow_draft_by"),
        "published_at": config_text(&config, "logic_flow_published_at"),
        "published_by": config_text(&config, "logic_flow_published_by"),
        "previous_version": config_text(&config, "logic_flow_previous_version"),
        "previous_at": config_text(&config, "logic_flow_previous_at"),
        "previous_by": config_text(&config, "logic_flow_previous_by"),
        "test_running": TEST_RUNNING.load(Ordering::SeqCst),
    })
}

#[tauri::command]
fn logic_flow_save_draft(payload: serde_json::Value, user: String) -> String {
    if let Err(e) = require_admin(&user) {
        return format!("error: {}", e);
    }
    if TEST_RUNNING.load(Ordering::SeqCst) {
        return "error: No se puede editar la lógica con una secuencia en curso".to_string();
    }
    let flow = match logic_flow::LogicFlow::validate_payload(&payload) {
        Ok(flow) => flow,
        Err(e) => return format!("error: {}", e),
    };
    let config = get_config();
    let version = calibration::next_version(&config_text(&config, "logic_flow_draft_version"));
    let now = chrono::Local::now()
        .format("%Y-%m-%d %H:%M:%S")
        .to_string();
    let user = if user.trim().is_empty() {
        "ADMIN".to_string()
    } else {
        user.trim().to_string()
    };
    let stored = flow.storage_json();
    let result = persist_config(serde_json::json!({
        "logic_flow_draft": stored,
        "logic_flow_draft_version": version.to_string(),
        "logic_flow_draft_at": now,
        "logic_flow_draft_by": user,
    }));
    if result == "saved" {
        let _ = db::repo::log_add(
            "INFO",
            "PLC",
            "logic_flow_save_draft",
            Some(&format!("Borrador de lógica v{} guardado por {}", version, user)),
            None,
            Some(&stored),
            None,
            None,
            true,
            None,
        );
    }
    result
}

#[tauri::command]
fn logic_flow_publish(user: String) -> String {
    if let Err(e) = require_admin(&user) {
        return format!("error: {}", e);
    }
    if TEST_RUNNING.load(Ordering::SeqCst) {
        return "error: No se puede publicar lógica con una secuencia en curso".to_string();
    }
    let config = get_config();
    let draft = logic_flow::LogicFlow::from_config_key(&config, "logic_flow_draft");
    if let Err(e) = draft.validate() {
        return format!("error: {}", e);
    }
    let version = calibration::next_version(&config_text(&config, "logic_flow_published_version"));
    let now = chrono::Local::now()
        .format("%Y-%m-%d %H:%M:%S")
        .to_string();
    let user = if user.trim().is_empty() {
        "ADMIN".to_string()
    } else {
        user.trim().to_string()
    };
    let stored = draft.storage_json();
    let previous = config_text(&config, "logic_flow_published");
    let result = persist_config(serde_json::json!({
        "logic_flow_previous_published": previous,
        "logic_flow_previous_version": config_text(&config, "logic_flow_published_version"),
        "logic_flow_previous_at": config_text(&config, "logic_flow_published_at"),
        "logic_flow_previous_by": config_text(&config, "logic_flow_published_by"),
        "logic_flow_published": stored,
        "logic_flow_published_version": version.to_string(),
        "logic_flow_published_at": now,
        "logic_flow_published_by": user,
    }));
    if result == "saved" {
        let _ = db::repo::log_add(
            "INFO",
            "PLC",
            "logic_flow_publish",
            Some(&format!("Lógica v{} publicada por {}", version, user)),
            None,
            Some(&stored),
            None,
            None,
            true,
            None,
        );
    }
    result
}

#[tauri::command]
fn logic_flow_rollback(user: String) -> String {
    if let Err(e) = require_admin(&user) {
        return format!("error: {}", e);
    }
    if TEST_RUNNING.load(Ordering::SeqCst) {
        return "error: No se puede revertir lógica con una secuencia en curso".to_string();
    }
    let config = get_config();
    let previous_text = config_text(&config, "logic_flow_previous_published");
    if previous_text.trim().is_empty() {
        return "error: No hay una publicación anterior para revertir".to_string();
    }
    let previous = logic_flow::LogicFlow::from_config_key(&config, "logic_flow_previous_published");
    if let Err(e) = previous.validate() {
        return format!("error: La publicación anterior no es válida: {}", e);
    }
    let version = calibration::next_version(&config_text(&config, "logic_flow_published_version"));
    let now = chrono::Local::now()
        .format("%Y-%m-%d %H:%M:%S")
        .to_string();
    let user = if user.trim().is_empty() {
        "ADMIN".to_string()
    } else {
        user.trim().to_string()
    };
    let current = config_text(&config, "logic_flow_published");
    let stored = previous.storage_json();
    let result = persist_config(serde_json::json!({
        "logic_flow_previous_published": current,
        "logic_flow_previous_version": config_text(&config, "logic_flow_published_version"),
        "logic_flow_previous_at": config_text(&config, "logic_flow_published_at"),
        "logic_flow_previous_by": config_text(&config, "logic_flow_published_by"),
        "logic_flow_published": stored,
        "logic_flow_published_version": version.to_string(),
        "logic_flow_published_at": now,
        "logic_flow_published_by": user,
    }));
    if result == "saved" {
        let _ = db::repo::log_add(
            "INFO",
            "PLC",
            "logic_flow_rollback",
            Some(&format!("Lógica revertida a la publicación anterior por {}", user)),
            None,
            Some(&stored),
            None,
            None,
            true,
            None,
        );
    }
    result
}

// --- PLC admin / I/O / manual (Rust, producción) ---

fn config_flag(key: &str) -> bool {
    get_config()
        .get(key)
        .and_then(|v| v.as_str())
        .unwrap_or("0")
        == "1"
}

fn plc_cfg() -> plc::PlcConfig {
    plc::config_from(&get_config())
}

#[tauri::command]
fn plc_config_get() -> serde_json::Value {
    plc::config_to_json(&plc_cfg())
}

#[tauri::command]
fn plc_config_set(ip: String, rack: u16, slot: u16) -> String {
    persist_config(serde_json::json!({
        "plc_ip": ip,
        "plc_rack": rack.to_string(),
        "plc_slot": slot.to_string(),
    }))
}

#[tauri::command]
fn plc_status_info() -> serde_json::Value {
    let config = get_config();
    let cfg = plc::config_from(&config);
    let address = estop_address(&config);
    if !config_flag("plc_enabled") {
        return serde_json::json!({
            "connected": false, "enabled": false, "configured": false,
            "ip": cfg.ip, "rack": cfg.rack, "slot": cfg.slot,
            "estop_address": address,
            "error": "PLC no habilitado. Actívelo en Configuración → PLC."
        });
    }
    match plc::connect(&cfg, 1500) {
        Ok(mut client) => match read_estop_source(&mut client, &config) {
            Ok(raw) => serde_json::json!({
                "connected": true, "enabled": true, "configured": true, "read_ok": true,
                "ip": cfg.ip, "rack": cfg.rack, "slot": cfg.slot,
                "estop_address": address, "estop_raw": raw
            }),
            Err(e) => serde_json::json!({
                "connected": false, "enabled": true, "configured": true, "read_ok": false,
                "ip": cfg.ip, "rack": cfg.rack, "slot": cfg.slot,
                "estop_address": address,
                "error": format!("Conectó al PLC pero no pudo leer {}: {}", address, e)
            }),
        },
        Err(e) => serde_json::json!({
            "connected": false, "enabled": true, "configured": true, "read_ok": false,
            "ip": cfg.ip, "rack": cfg.rack, "slot": cfg.slot,
            "estop_address": address, "error": e
        }),
    }
}

#[tauri::command]
fn plc_probe() -> serde_json::Value {
    let config = get_config();
    let cfg = plc::config_from(&config);
    let enabled = config_flag("plc_enabled");
    let address = estop_address(&config);
    match plc::connect(&cfg, 1500) {
        Ok(mut client) => match read_estop_source(&mut client, &config) {
            Ok(raw) => serde_json::json!({
                "connected": true, "enabled": enabled, "read_ok": true,
                "ip": cfg.ip, "rack": cfg.rack, "slot": cfg.slot,
                "estop_address": address, "estop_raw": raw
            }),
            Err(e) => serde_json::json!({
                "connected": false, "enabled": enabled, "read_ok": false,
                "ip": cfg.ip, "rack": cfg.rack, "slot": cfg.slot,
                "estop_address": address,
                "error": format!("Conectó al PLC pero no pudo leer {}: {}", address, e)
            }),
        },
        Err(e) => serde_json::json!({
            "connected": false, "enabled": enabled, "read_ok": false,
            "ip": cfg.ip, "rack": cfg.rack, "slot": cfg.slot,
            "estop_address": address, "error": e
        }),
    }
}

#[tauri::command]
fn plc_emergency_stop() -> serde_json::Value {
    let config = get_config();
    let cfg = plc::config_from(&config);
    let address = estop_address(&config);
    let source = estop_source(&config);
    // Por defecto se asume NC (normalmente cerrado): true = sano, false = presionado.
    let nc = config
        .get("estop_nc")
        .and_then(|v| v.as_str())
        .unwrap_or("1")
        != "0";
    if !config_flag("plc_enabled") {
        return serde_json::json!({
            "active": false,
            "raw": null,
            "address": address,
            "source": source,
            "connected": false,
            "enabled": false,
            "inverted": nc,
            "error": "PLC no habilitado. Actívelo en Configuración → PLC."
        });
    }
    match plc::connect(&cfg, 800) {
        Ok(mut client) => match read_estop_source(&mut client, &config) {
            Ok(raw) => {
                let active = if nc { !raw } else { raw };
                serde_json::json!({
                    "active": active,
                    "raw": raw,
                    "address": address,
                    "source": source,
                    "connected": true,
                    "inverted": nc,
                })
            }
            Err(e) => serde_json::json!({
                "active": false,
                "raw": null,
                "address": address,
                "source": source,
                "connected": false,
                "inverted": nc,
                "error": format!("No se pudo leer {}: {}", address, e),
            }),
        },
        Err(e) => serde_json::json!({
            "active": false,
            "raw": null,
            "address": address,
            "source": source,
            "connected": false,
            "error": e,
        }),
    }
}

fn estop_source(config: &serde_json::Value) -> String {
    config
        .get("estop_source")
        .and_then(|v| v.as_str())
        .unwrap_or("DB")
        .to_uppercase()
}

fn estop_address(config: &serde_json::Value) -> String {
    if estop_source(config) == "DB" {
        let db = config
            .get("estop_db")
            .and_then(|v| v.as_str())
            .unwrap_or("100");
        let offset = config
            .get("estop_offset")
            .and_then(|v| v.as_str())
            .unwrap_or("0");
        let bit = config
            .get("estop_bit")
            .and_then(|v| v.as_str())
            .unwrap_or("0");
        format!("DB{}.DBX{}.{}", db, offset, bit)
    } else {
        config
            .get("estop_input")
            .and_then(|v| v.as_str())
            .unwrap_or("I0.0")
            .to_string()
    }
}

fn read_estop_source(
    client: &mut plc::PlcClient,
    config: &serde_json::Value,
) -> Result<bool, String> {
    if estop_source(config) == "DB" {
        let db = config
            .get("estop_db")
            .and_then(|v| v.as_str())
            .unwrap_or("100")
            .parse::<i32>()
            .map_err(|_| "estop_db inválido".to_string())?;
        let offset = config
            .get("estop_offset")
            .and_then(|v| v.as_str())
            .unwrap_or("0")
            .parse::<i32>()
            .map_err(|_| "estop_offset inválido".to_string())?;
        let bit = config
            .get("estop_bit")
            .and_then(|v| v.as_str())
            .unwrap_or("0")
            .parse::<i32>()
            .map_err(|_| "estop_bit inválido".to_string())?;
        let value = plc::read_tag(client, db, offset, "BOOL", bit)?;
        Ok(value.as_bool().unwrap_or(false))
    } else {
        let address = config
            .get("estop_input")
            .and_then(|v| v.as_str())
            .unwrap_or("I0.0");
        plc::read_i_checked(client, address)
    }
}

#[tauri::command]
fn resolve_model_by_serial(_serial: String) -> Option<String> {
    // Placeholder hasta tener acceso a la BD externa serial -> modelo.
    None
}

#[tauri::command]
fn plc_tags_list() -> serde_json::Value {
    if !db::is_ready() {
        return serde_json::json!([]);
    }
    let mut rows = db::repo::plc_tags_list();
    if !config_flag("plc_enabled") {
        if let Some(arr) = rows.as_array_mut() {
            for tag in arr {
                if let Some(obj) = tag.as_object_mut() {
                    obj.insert("value".to_string(), serde_json::json!(null));
                    obj.insert("online".to_string(), serde_json::json!(false));
                    obj.insert("error".to_string(), serde_json::json!("PLC no habilitado"));
                }
            }
        }
        return rows;
    }
    let cfg = plc_cfg();
    let (mut client, connect_error) = match plc::connect(&cfg, 1500) {
        Ok(c) => (Some(c), None),
        Err(e) => (None, Some(e)),
    };
    if let Some(arr) = rows.as_array_mut() {
        for tag in arr {
            let db_number = tag.get("db").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
            let offset = tag.get("offset").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
            let data_type = tag.get("type").and_then(|v| v.as_str()).unwrap_or("REAL");
            let bit = tag.get("bit").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
            let (value, online, error) = if let Some(c) = client.as_mut() {
                match plc::read_tag(c, db_number, offset, data_type, bit) {
                    Ok(v) => (v, true, None),
                    Err(e) => (serde_json::json!(null), false, Some(e)),
                }
            } else {
                (serde_json::json!(null), false, connect_error.clone())
            };
            if let Some(obj) = tag.as_object_mut() {
                obj.insert("value".to_string(), value);
                obj.insert("online".to_string(), serde_json::json!(online));
                obj.insert("error".to_string(), serde_json::json!(error));
            }
        }
    }
    rows
}

#[tauri::command]
fn plc_tags_add(name: String, db_number: i64, offset: i64, data_type: String, bit: i64) -> i64 {
    match db::repo::plc_tags_add(&name, db_number, offset, &data_type, bit) {
        Ok(id) => id,
        Err(e) => { eprintln!("[plc_tags_add] {}", e); -1 }
    }
}

#[tauri::command]
fn plc_tags_delete(id: i64) -> String {
    match db::repo::plc_tags_delete(id) {
        Ok(_) => "deleted".to_string(),
        Err(e) => format!("error: {}", e),
    }
}

#[tauri::command]
fn plc_tag_write_by_id(tag_id: i64, value: serde_json::Value) -> String {
    if TEST_RUNNING.load(Ordering::SeqCst) {
        return "error: no se puede escribir un tag con una secuencia en curso".to_string();
    }
    if runtime::is_estop() {
        return "error: paro de emergencia activo".to_string();
    }
    let tag = match db::repo::plc_tag_get(tag_id) {
        Ok(v) => v,
        Err(e) => return format!("error: {}", e),
    };
    let db_number = tag.get("db_number").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
    let offset = tag.get("offset").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
    let data_type = tag
        .get("data_type")
        .and_then(|v| v.as_str())
        .unwrap_or("REAL");
    let bit = tag.get("bit").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
    let cfg = plc_cfg();
    match plc::connect(&cfg, 1500) {
        Ok(mut c) => {
            if let Ok(true) = bridge_estop_active(&mut c, &get_config()) {
                return "error: paro de emergencia activo".to_string();
            }
            match plc::write_tag(&mut c, db_number, offset, data_type, &value, bit) {
                Ok(_) => "OK".to_string(),
                Err(e) => format!("error: {}", e),
            }
        }
        Err(e) => format!("error: {}", e),
    }
}

#[tauri::command]
fn plc_tag_read_by_id(tag_id: i64) -> serde_json::Value {
    let tag = match db::repo::plc_tag_get(tag_id) {
        Ok(v) => v,
        Err(_) => return serde_json::json!(null),
    };
    let db_number = tag.get("db_number").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
    let offset = tag.get("offset").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
    let data_type = tag
        .get("data_type")
        .and_then(|v| v.as_str())
        .unwrap_or("REAL");
    let bit = tag.get("bit").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
    let cfg = plc_cfg();
    match plc::connect(&cfg, 1500) {
        Ok(mut c) => plc::read_tag(&mut c, db_number, offset, data_type, bit)
            .unwrap_or(serde_json::json!(null)),
        Err(_) => serde_json::json!(null),
    }
}

#[tauri::command]
fn plc_io_status() -> serde_json::Value {
    let config = get_config();
    let cfg = plc::config_from(&config);
    let address = estop_address(&config);
    if !config_flag("plc_enabled") {
        let mut v = plc::empty_io();
        if let Some(obj) = v.as_object_mut() {
            obj.insert("connected".to_string(), serde_json::json!(false));
            obj.insert("enabled".to_string(), serde_json::json!(false));
            obj.insert("estop_address".to_string(), serde_json::json!(address));
            obj.insert("error".to_string(), serde_json::json!("PLC no habilitado. Actívelo en Configuración → PLC."));
        }
        return v;
    }
    match plc::connect(&cfg, 1500) {
        Ok(mut c) => {
            let read_test = read_estop_source(&mut c, &config);
            match plc::read_bridge(&mut c) {
                Ok(mut v) => {
                    let cal = calibration::AnalogCalibration::from_config(&config);
                    let raw_analog = v
                        .get("raw_analog")
                        .and_then(|a| a.as_array())
                        .cloned()
                        .unwrap_or_default();
                    let mut analog = serde_json::Map::new();
                    let mut calibrated = serde_json::Map::new();
                    for (i, name) in calibration::CHANNEL_NAMES.iter().enumerate() {
                        let valid = cal.get(name).map(|ch| ch.is_valid()).unwrap_or(false);
                        calibrated.insert((*name).to_string(), serde_json::json!(valid));
                        if let Some(raw) = raw_analog.get(i).and_then(|x| x.as_u64()) {
                            if let Some(value) = cal.to_eng(name, raw as u16) {
                                analog.insert((*name).to_string(), serde_json::json!(value));
                            }
                        }
                    }
                    if let Some(obj) = v.as_object_mut() {
                        obj.insert("analog".to_string(), serde_json::Value::Object(analog));
                        obj.insert(
                            "analog_calibrated".to_string(),
                            serde_json::Value::Object(calibrated),
                        );
                        obj.insert("enabled".to_string(), serde_json::json!(true));
                        obj.insert("read_ok".to_string(), serde_json::json!(read_test.is_ok()));
                        obj.insert("estop_address".to_string(), serde_json::json!(address));
                        obj.insert(
                            "estop_raw".to_string(),
                            serde_json::json!(read_test.as_ref().ok()),
                        );
                        obj.insert(
                            "estop_configured".to_string(),
                            serde_json::json!(read_test.as_ref().ok().copied()),
                        );
                        if let Err(e) = &read_test {
                            obj.insert(
                                "error".to_string(),
                                serde_json::json!(format!("Conectó pero no pudo leer {}: {}", address, e)),
                            );
                        }
                    }
                    v
                }
                Err(e) => {
                    let mut v = plc::empty_io();
                    if let Some(obj) = v.as_object_mut() {
                        obj.insert("connected".to_string(), serde_json::json!(false));
                        obj.insert("enabled".to_string(), serde_json::json!(true));
                        obj.insert("error".to_string(), serde_json::json!(e));
                        obj.insert("estop_address".to_string(), serde_json::json!(address));
                    }
                    v
                }
            }
        }
        Err(e) => {
            let mut v = plc::empty_io();
            if let Some(obj) = v.as_object_mut() {
                obj.insert("connected".to_string(), serde_json::json!(false));
                obj.insert("error".to_string(), serde_json::json!(e));
            }
            v
        }
    }
}

/// Salida lógica mapeada a `q`, si existe. Sirve para aplicar interlocks a
/// escrituras crudas por dirección Q.
fn logical_key_for_q(map: &output_map::OutputMap, q: &str) -> Option<&'static str> {
    output_map::LOGICAL_OUTPUTS.iter().find_map(|(key, _, _)| {
        map.q(key)
            .ok()
            .filter(|mapped| mapped.eq_ignore_ascii_case(q.trim()))
            .map(|_| *key)
    })
}

/// Verifica el paro leyendo el PLC puente. Devuelve `true` si está activo.
fn bridge_estop_active(client: &mut plc::PlcClient, config: &serde_json::Value) -> Result<bool, String> {
    let nc = config
        .get("estop_nc")
        .and_then(|v| v.as_str())
        .unwrap_or("1")
        != "0";
    let bridge = plc::read_bridge(client)?;
    let raw = bridge.get("estop").and_then(|v| v.as_bool()).unwrap_or(false);
    Ok(if nc { !raw } else { raw })
}

#[tauri::command]
fn plc_io_write(q: String, value: bool) -> String {
    if TEST_RUNNING.load(Ordering::SeqCst) {
        return "error: no se puede escribir una salida con una secuencia en curso".to_string();
    }
    if runtime::is_estop() {
        return "error: paro de emergencia activo".to_string();
    }
    if !config_flag("plc_enabled") {
        return "error: PLC no habilitado".to_string();
    }
    let config = get_config();
    let map = output_map::OutputMap::from_config(&config);
    let logical = logical_key_for_q(&map, &q);
    let cfg = plc::config_from(&config);
    match plc::connect(&cfg, 1500) {
        Ok(mut c) => {
            if value {
                match bridge_estop_active(&mut c, &config) {
                    Ok(true) => {
                        return "error: paro de emergencia activo; salida no energizada".to_string()
                    }
                    Ok(false) => {}
                    Err(e) => return format!("error: no se pudo verificar el paro: {}", e),
                }
            }
            let result = match logical {
                Some(key) => plc::interlocked_writes(&map, &[(key, value)]).and_then(|writes| {
                    let refs: Vec<(&str, bool)> = writes
                        .iter()
                        .map(|(addr, state)| (addr.as_str(), *state))
                        .collect();
                    plc::write_bridge_outputs_checked(&mut c, &refs)
                }),
                None => plc::write_bridge_outputs_checked(&mut c, &[(q.as_str(), value)]),
            };
            match result {
                Ok(warnings) if warnings.is_empty() => "OK".to_string(),
                Ok(warnings) => format!("OK (warning: {})", warnings.join(" | ")),
                Err(e) => format!("error: {}", e),
            }
        }
        Err(e) => format!("error: {}", e),
    }
}

#[tauri::command]
fn plc_send_recipe(voltage: f64, components: serde_json::Value) -> String {
    let cfg = plc_cfg();
    match plc::connect(&cfg, 1500) {
        Ok(mut c) => match plc::send_recipe(&mut c, voltage, &components, 10.0) {
            Ok(_) => "OK".to_string(),
            Err(e) => format!("error: {}", e),
        },
        Err(e) => format!("error: {}", e),
    }
}

#[tauri::command]
fn plc_start() -> String {
    let cfg = plc_cfg();
    match plc::connect(&cfg, 1500) {
        Ok(mut c) => match plc::start(&mut c) {
            Ok(_) => "OK".to_string(),
            Err(e) => format!("error: {}", e),
        },
        Err(e) => format!("error: {}", e),
    }
}

#[tauri::command]
fn plc_stop() -> String {
    let cfg = plc_cfg();
    match plc::connect(&cfg, 1500) {
        Ok(mut c) => match plc::stop(&mut c) {
            Ok(_) => "OK".to_string(),
            Err(e) => format!("error: {}", e),
        },
        Err(e) => format!("error: {}", e),
    }
}

#[tauri::command]
fn plc_read_results() -> serde_json::Value {
    let cfg = plc_cfg();
    match plc::connect(&cfg, 1500) {
        Ok(mut c) => plc::read_results(&mut c),
        Err(e) => {
            let mut v = plc::empty_results();
            if let Some(obj) = v.as_object_mut() {
                obj.insert("error".to_string(), serde_json::json!(e));
            }
            v
        }
    }
}

/// Una sola consulta para toda la app: PLC, DB100, paro y Hipot.
#[tauri::command]
async fn device_snapshot() -> serde_json::Value {
    match tauri::async_runtime::spawn_blocking(device_snapshot_blocking).await {
        Ok(value) => value,
        Err(e) => serde_json::json!({
            "plc": { "connected": false, "error": format!("Snapshot: {}", e) },
            "raw": null,
            "hipot": { "connected": false },
            "hipot_live": {},
            "estop": { "active": false, "connected": false, "enabled": false, "raw": null, "inverted": true, "address": "DB100.DBX0.0" },
            "test_running": TEST_RUNNING.load(Ordering::SeqCst),
            "timestamp": "",
        }),
    }
}

fn device_snapshot_blocking() -> serde_json::Value {
    let config = get_config();
    let plc = plc_io_status();
    let raw_estop = plc.get("estop_configured").and_then(|v| v.as_bool());
    let nc = config
        .get("estop_nc")
        .and_then(|v| v.as_str())
        .unwrap_or("1")
        != "0";
    let plc_enabled = plc
        .get("enabled")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let estop_active = if !plc_enabled {
        false
    } else {
        match raw_estop {
            Some(raw) => if nc { !raw } else { raw },
            None => false,
        }
    };
    // Mantiene el latch en ambos sentidos: al liberar el paro se limpia el
    // E-stop, pero el aborto residual solo lo limpia un nuevo ciclo.
    runtime::set_estop(estop_active);
    let estop = serde_json::json!({
        "active": estop_active,
        "connected": plc.get("connected").cloned().unwrap_or(serde_json::json!(false)),
        "enabled": plc.get("enabled").cloned().unwrap_or(serde_json::json!(false)),
        "raw": raw_estop,
        "inverted": nc,
        "address": plc.get("estop_address").cloned().unwrap_or(serde_json::json!("DB100.DBX0.0")),
    });
    let running = TEST_RUNNING.load(Ordering::SeqCst);
    let hipot_cfg = hipot::config_from(&config);
    let hipot_enabled = config_flag("hipot_enabled");
    let hipot_res = if !running && hipot_enabled {
        hipot_test("STATUS".to_string())
    } else {
        serde_json::json!({})
    };
    let hipot_live = if running {
        // Telemetría real del último TD? durante la prueba.
        hipot::last_td()
    } else {
        hipot_res
            .get("parsed")
            .cloned()
            .unwrap_or_else(|| serde_json::json!({}))
    };
    let hipot_connected = hipot_enabled
        && (running || (hipot_res.get("error").is_none() && !hipot_live.as_object().map(|o| o.is_empty()).unwrap_or(true)));
    let hipot = serde_json::json!({
        "connected": hipot_connected,
        "enabled": hipot_enabled,
        "busy": running,
        "port": hipot_cfg.port,
        "baud": hipot_cfg.baud,
        "ports": hipot::list_ports(),
    });
    let raw = serde_json::json!({
        "DB100": {
            "IB0": plc["raw_inputs"][0],
            "IB1": plc["raw_inputs"][1],
            "IB2": plc["raw_inputs"][2],
            "IB3": plc["raw_inputs"][3],
            "QB0": plc["raw_outputs"][0],
            "QB1": plc["raw_outputs"][1],
            "QB2": plc["raw_outputs"][2],
            "QB3": plc["raw_outputs"][3],
            "IW100": plc["raw_analog"][0],
            "IW102": plc["raw_analog"][1],
            "IW104": plc["raw_analog"][2],
            "IW106": plc["raw_analog"][3],
            "estop": raw_estop,
        }
    });
    let plc_connected = plc
        .get("connected")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    serde_json::json!({
        "plc": plc,
        "raw": raw,
        "hipot": hipot,
        "hipot_live": hipot_live,
        "estop": estop,
        "test_running": running,
        "timestamp": if plc_connected {
            chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string()
        } else {
            String::new()
        },
    })
}

#[tauri::command]
fn plc_raw_monitor() -> serde_json::Value {
    if !config_flag("plc_enabled") {
        return serde_json::json!({
            "error": "PLC no habilitado. Actívelo en Configuración → PLC."
        });
    }
    let cfg = plc_cfg();
    match plc::connect(&cfg, 1500) {
        Ok(mut c) => match plc::read_bridge(&mut c) {
            Ok(v) => serde_json::json!({
                "DB100": {
                    "IB0": v["raw_inputs"][0],
                    "IB1": v["raw_inputs"][1],
                    "IB2": v["raw_inputs"][2],
                    "IB3": v["raw_inputs"][3],
                    "QB0": v["raw_outputs"][0],
                    "QB1": v["raw_outputs"][1],
                    "QB2": v["raw_outputs"][2],
                    "QB3": v["raw_outputs"][3],
                    "IW100": v["raw_analog"][0],
                    "IW102": v["raw_analog"][1],
                    "IW104": v["raw_analog"][2],
                    "IW106": v["raw_analog"][3],
                    "estop": v["estop"]
                }
            }),
            Err(e) => serde_json::json!({ "error": e }),
        },
        Err(e) => serde_json::json!({ "error": e }),
    }
}

#[tauri::command]
fn plc_set_mode(mode: i64) -> serde_json::Value {
    let cfg = plc_cfg();
    match plc::connect(&cfg, 1500) {
        Ok(mut c) => {
            let ok = plc::set_mode(&mut c, mode as i32).is_ok();
            let current = plc::get_mode(&mut c).unwrap_or(1);
            serde_json::json!({ "mode": current, "ok": ok })
        }
        Err(e) => serde_json::json!({ "mode": 1, "ok": false, "error": e }),
    }
}

#[tauri::command]
fn plc_get_mode() -> serde_json::Value {
    let cfg = plc_cfg();
    match plc::connect(&cfg, 1500) {
        Ok(mut c) => serde_json::json!({ "mode": plc::get_mode(&mut c).unwrap_or(1) }),
        Err(e) => serde_json::json!({ "mode": 1, "error": e }),
    }
}

#[tauri::command]
fn plc_test_component(component: String, voltage: f64) -> serde_json::Value {
    let name = component.trim().to_uppercase();
    let cfg = plc_cfg();
    match plc::connect(&cfg, 2000) {
        Ok(mut c) => match plc::test_component(&mut c, &name, voltage) {
            Ok(v) => v,
            Err(e) => serde_json::json!({ "component": name, "value": 0.0, "error": e }),
        },
        Err(e) => serde_json::json!({ "component": name, "value": 0.0, "error": e }),
    }
}

#[tauri::command]
fn plc_manual_output(key: String, value: bool) -> serde_json::Value {
    if TEST_RUNNING.load(Ordering::SeqCst) {
        return serde_json::json!({ "error": "No se puede activar una salida con una secuencia en curso" });
    }
    let config = get_config();
    if !config_flag("plc_enabled") {
        return serde_json::json!({ "error": "PLC no habilitado" });
    }
    if runtime::is_estop() {
        return serde_json::json!({ "error": "Paro de emergencia activo; salida no energizada" });
    }
    let map = output_map::OutputMap::from_config(&config);
    let q = match map.q(&key) {
        Ok(q) => q.to_string(),
        Err(e) => return serde_json::json!({ "error": e }),
    };
    let writes = match plc::interlocked_writes(&map, &[(key.as_str(), value)]) {
        Ok(writes) => writes,
        Err(e) => return serde_json::json!({ "error": e }),
    };
    let cfg = plc::config_from(&config);
    match plc::connect(&cfg, 1500) {
        Ok(mut c) => {
            if value {
                match bridge_estop_active(&mut c, &config) {
                    Ok(true) => {
                        return serde_json::json!({ "error": "Paro de emergencia activo; salida no energizada" });
                    }
                    Ok(false) => {}
                    Err(e) => {
                        return serde_json::json!({ "error": format!("No se pudo verificar el paro: {}", e) });
                    }
                }
            }
            let refs: Vec<(&str, bool)> = writes
                .iter()
                .map(|(addr, state)| (addr.as_str(), *state))
                .collect();
            match plc::write_bridge_outputs_checked(&mut c, &refs) {
                Ok(warnings) => {
                    let detail = if warnings.is_empty() {
                        format!("{} ({}) = {}", key, q, value)
                    } else {
                        format!("{} ({}) = {} · {}", key, q, value, warnings.join(" | "))
                    };
                    let _ = db::repo::log_add(
                        "INFO", "PLC", "manual_output",
                        Some(&detail),
                        None, None, None, None, warnings.is_empty(), None,
                    );
                    let mut response = serde_json::json!({ "ok": true, "key": key, "q": q, "value": value });
                    if !warnings.is_empty() {
                        if let Some(obj) = response.as_object_mut() {
                            obj.insert(
                                "warning".to_string(),
                                serde_json::json!(warnings.join(" | ")),
                            );
                        }
                    }
                    response
                }
                Err(e) => serde_json::json!({ "error": format!("{}: {}", q, e) }),
            }
        }
        Err(e) => serde_json::json!({ "error": e }),
    }
}

/// Apagado seguro sin pasar por el guard de TEST_RUNNING. Uso interno del
/// ciclo automático: debe poder apagar al final aunque la secuencia siga marcada.
fn all_outputs_off_impl() -> Result<usize, String> {
    let config = get_config();
    if !config_flag("plc_enabled") {
        return Ok(0);
    }
    let map = output_map::OutputMap::from_config(&config);
    let mut addresses = map.all_addresses();
    addresses.extend(output_map::OutputMap::defaults().all_addresses());
    addresses.sort();
    addresses.dedup();
    let cfg = plc::config_from(&config);
    let mut client = plc::connect(&cfg, 1500)?;
    let values: Vec<(&str, bool)> = addresses.iter().map(|q| (q.as_str(), false)).collect();
    plc::write_bridge_outputs(&mut client, &values)?;
    Ok(addresses.len())
}

#[tauri::command]
fn plc_manual_all_off() -> serde_json::Value {
    if TEST_RUNNING.load(Ordering::SeqCst) {
        return serde_json::json!({ "error": "No se puede apagar manualmente con una secuencia en curso" });
    }
    let config = get_config();
    if !config_flag("plc_enabled") {
        return serde_json::json!({ "error": "PLC no habilitado" });
    }
    let map = output_map::OutputMap::from_config(&config);
    let mut addresses = map.all_addresses();
    addresses.extend(output_map::OutputMap::defaults().all_addresses());
    addresses.sort();
    addresses.dedup();
    let cfg = plc::config_from(&config);
    match plc::connect(&cfg, 1500) {
        Ok(mut c) => {
            let values: Vec<(&str, bool)> = addresses.iter().map(|q| (q.as_str(), false)).collect();
            match plc::write_bridge_outputs(&mut c, &values) {
                Ok(_) => serde_json::json!({ "ok": true, "count": addresses.len() }),
                Err(e) => serde_json::json!({ "error": e }),
            }
        }
        Err(e) => serde_json::json!({ "error": e }),
    }
}

#[tauri::command]
fn plc_abort() -> String {
    runtime::request();
    let config = get_config();
    let map = output_map::OutputMap::from_config(&config);
    let mut addresses = map.all_addresses();
    addresses.extend(output_map::OutputMap::defaults().all_addresses());
    addresses.sort();
    addresses.dedup();

    let cfg = plc::config_from(&config);
    match plc::connect(&cfg, 1500) {
        Ok(mut c) => {
            if let Err(e) = plc::stop(&mut c) {
                let _ = db::repo::log_add(
                    "WARN", "PLC", "abort_stop", Some("STOP del PLC falló durante el aborto"),
                    None, None, None, None, false, Some(&e),
                );
            }
            let _ = plc::set_mode(&mut c, 1);
            let values: Vec<(&str, bool)> = addresses.iter().map(|q| (q.as_str(), false)).collect();
            let first_error = plc::write_bridge_outputs(&mut c, &values).err();
            let _ = db::repo::log_add(
                "WARN",
                "PLC",
                "abort_outputs",
                Some("Aborto solicitado; salidas DB100 apagadas"),
                None,
                None,
                None,
                None,
                first_error.is_none(),
                first_error.as_deref(),
            );
            match first_error {
                Some(e) => format!("error: {}", e),
                None => "OK".to_string(),
            }
        }
        Err(e) => format!("error: {}", e),
    }
}

// --- Hipot 3865 (Rust) ---

#[tauri::command]
fn hipot_list_ports() -> Vec<String> {
    hipot::list_ports()
}

#[tauri::command]
fn hipot_config_get() -> serde_json::Value {
    let cfg = hipot::config_from(&get_config());
    hipot::config_to_json(&cfg)
}

#[tauri::command]
fn hipot_config_set(port: String, baud: u32) -> String {
    let result = persist_config(serde_json::json!({
        "hipot_port": port,
        "hipot_baud": baud.to_string(),
    }));
    let _ = db::repo::log_add(
        "INFO", "HIPOT", "config",
        Some(&format!("Puerto {} @ {} baudios", port, baud)),
        None, None, None, None, result.starts_with("saved"), None,
    );
    result
}

#[tauri::command]
fn hipot_status() -> serde_json::Value {
    let cfg = hipot::config_from(&get_config());
    let ports = hipot::list_ports();
    if !config_flag("hipot_enabled") {
        return serde_json::json!({
            "connected": false, "enabled": false, "port": cfg.port, "baud": cfg.baud,
            "ports": ports, "error": "Hipot no habilitado. Actívelo en Configuración → Hipot."
        });
    }
    match hipot::check_connection(&cfg) {
        Ok(_) => serde_json::json!({
            "connected": true, "port": cfg.port, "baud": cfg.baud, "ports": ports
        }),
        Err(e) => serde_json::json!({
            "connected": false, "port": cfg.port, "baud": cfg.baud,
            "ports": ports, "error": e
        }),
    }
}

#[tauri::command]
fn hipot_probe() -> serde_json::Value {
    let cfg = hipot::config_from(&get_config());
    let ports = hipot::list_ports();
    match hipot::command(&cfg, "*IDN?") {
        Ok(value) => {
            let response = value
                .get("response")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            serde_json::json!({
                "connected": true,
                "responding": !response.is_empty() && response != "ACK",
                "port": cfg.port,
                "baud": cfg.baud,
                "ports": ports,
                "idn": response,
                "parsed": value.get("parsed").cloned().unwrap_or_else(|| serde_json::json!({})),
            })
        }
        Err(e) => serde_json::json!({
            "connected": false,
            "responding": false,
            "port": cfg.port,
            "baud": cfg.baud,
            "ports": ports,
            "error": e,
        }),
    }
}

#[tauri::command]
fn hipot_command(command: String) -> serde_json::Value {
    let cfg = hipot::config_from(&get_config());
    match hipot::command(&cfg, &command) {
        Ok(mut value) => {
            if let Some(obj) = value.as_object_mut() {
                obj.insert("command".to_string(), serde_json::json!(command));
            }
            value
        }
        Err(e) => serde_json::json!({
            "response": "", "parsed": {}, "error": e, "command": command
        }),
    }
}

#[tauri::command]
fn hipot_prepare(voltage: f64, current_max: f64, time: f64) -> serde_json::Value {
    if TEST_RUNNING.load(Ordering::SeqCst) {
        return serde_json::json!({ "ok": false, "error": "Hipot: hay una prueba en curso" });
    }
    // Un aborto anterior no debe impedir preparar el siguiente paso; un paro
    // de emergencia sí.
    if !runtime::reset_if_safe() {
        return serde_json::json!({ "ok": false, "error": "Hipot: paro de emergencia activo" });
    }
    let cfg = hipot::config_from(&get_config());
    match hipot::prepare_test(&cfg, voltage, current_max, time) {
        Ok(value) => serde_json::json!({ "ok": true, "detail": value }),
        Err(e) => serde_json::json!({ "ok": false, "error": e }),
    }
}

#[tauri::command]
fn hipot_test(action: String) -> serde_json::Value {
    let upper = action.trim().to_uppercase();
    // RESET/STOP siempre se permiten: son la salida segura.
    let is_stop = matches!(upper.as_str(), "STOP" | "ABORT" | "RESET");
    if TEST_RUNNING.load(Ordering::SeqCst) && !is_stop {
        return serde_json::json!({
            "response": "", "parsed": {}, "error": "Hipot: hay una prueba en curso", "action": action
        });
    }
    if matches!(upper.as_str(), "START" | "TEST") && runtime::is_estop() {
        return serde_json::json!({
            "response": "", "parsed": {}, "error": "Hipot: paro de emergencia activo", "action": action
        });
    }
    let cfg = hipot::config_from(&get_config());
    match hipot::test_action(&cfg, &action) {
        Ok(value) => value,
        Err(e) => {
            // Un Hipot nuevo sin archivo/prueba puede rechazar TD? con NAK.
            // Solo se usa *IDN? como conexión/IDLE si no hay prueba activa:
            // un NAK durante una prueba nunca se oculta.
            let running = TEST_RUNNING.load(Ordering::SeqCst);
            if !running && matches!(upper.as_str(), "STATUS" | "TD" | "MEASURE" | "RESULT") {
                if let Ok(probe) = hipot::test_action(&cfg, "PROBE") {
                    let mut value = probe;
                    if let Some(obj) = value.as_object_mut() {
                        obj.insert("parsed".to_string(), serde_json::json!({ "status": "IDLE" }));
                        obj.insert("note".to_string(), serde_json::json!("Sin prueba activa"));
                        obj.insert("action".to_string(), serde_json::json!(action));
                    }
                    return value;
                }
            }
            serde_json::json!({
                "response": "", "parsed": {}, "error": e, "action": action
            })
        }
    }
}

#[tauri::command]
fn hipot_abort() -> serde_json::Value {
    runtime::request();
    hipot_test("RESET".to_string())
}

#[tauri::command]
fn hipot_close() -> String {
    hipot::close();
    let _ = db::repo::log_add(
        "INFO", "HIPOT", "close", Some("Puerto Hipot cerrado"),
        None, None, None, None, true, None,
    );
    "closed".to_string()
}

/// Ciclo real de producción: PLC -> Hipot -> guardar resultados.
#[tauri::command]
async fn run_test_cycle(
    app: tauri::AppHandle,
    execution_id: i64,
    recipe_id: i64,
    voltage: f64,
    components: serde_json::Value,
) -> serde_json::Value {
    if runtime::is_requested() {
        // Un aborto de un ciclo anterior no debe bloquear el siguiente. Con un
        // E-stop todavía activo no se arranca.
        if !runtime::reset_if_safe() {
            return cycle_error(
                execution_id,
                recipe_id,
                voltage,
                "Paro de emergencia activo; ciclo rechazado",
            );
        }
    }
    let Some(guard) = TestRunningGuard::new() else {
        return cycle_error(execution_id, recipe_id, voltage, "Ya hay un ciclo en curso");
    };
    // Limpia solo el aborto: el latch de paro lo controla el snapshot.
    if !runtime::reset_if_safe() {
        return cycle_error(
            execution_id,
            recipe_id,
            voltage,
            "Paro de emergencia activo; ciclo rechazado",
        );
    }
    match tauri::async_runtime::spawn_blocking(move || {
        let _running = guard;
        run_test_cycle_blocking(app, execution_id, recipe_id, voltage, components)
    })
    .await
    {
        Ok(value) => value,
        Err(e) => cycle_error(
            execution_id,
            recipe_id,
            voltage,
            &format!("Motor de secuencia terminó inesperadamente: {}", e),
        ),
    }
}

fn cycle_error(execution_id: i64, recipe_id: i64, voltage: f64, message: &str) -> serde_json::Value {
    let result = serde_json::json!({
        "execution_id": execution_id,
        "recipe_id": recipe_id,
        "voltage": voltage,
        "plc": false,
        "hipot": false,
        "final": "BAD",
        "values": {},
        "plc_results": {},
        "hipot_data": {},
        "duration": 0.0,
        "errors": [message],
        "skipped_electrical": true,
    });
    let _ = db::outbox::save(execution_id, &result);
    let _ = db::repo::set_final_status(execution_id, "BAD");
    result
}

fn run_test_cycle_blocking(
    app: tauri::AppHandle,
    execution_id: i64,
    recipe_id: i64,
    voltage: f64,
    components: serde_json::Value,
) -> serde_json::Value {
    let started = std::time::Instant::now();
    let mut errors: Vec<String> = Vec::new();
    let mut hipot_parsed = serde_json::json!({});
    let mut hipot_pass = false;
    let mut plc_pass = false;
    let mut plc_values = serde_json::json!({});
    let mut plc_component_values = serde_json::json!({});

    let _ = app.emit(
        "logic-state",
        serde_json::json!({
            "step": "INICIO",
            "label": "Inicio de ciclo",
            "status": "running",
        }),
    );

    let _ = db::repo::log_add(
        "INFO", "HIPOT", "cycle_start",
        Some(&format!("Inicio Hipot · exec #{} · receta #{}", execution_id, recipe_id)),
        Some(execution_id), None, None, None, true, None,
    );

    // --- Hipot primero: detecta cortos antes de energizar la prueba eléctrica ---
    let _ = app.emit("test-phase", "HIPOT_RUNNING");
    let hipot_cfg = hipot::config_from(&get_config());
    let (hipot_voltage, hipot_current, hipot_time) =
        db::repo::recipe_hipot_params(recipe_id).unwrap_or((0.0, 0.0, 0.0));
    let _ = app.emit(
        "logic-state",
        serde_json::json!({
            "step": "HIPOT",
            "label": "Prueba Hipot",
            "status": "running",
            "duration_ms": (hipot_time.max(0.0) * 1000.0) as u64,
            "voltage": hipot_voltage,
            "current": hipot_current,
        }),
    );
    let _ = db::repo::log_add(
        "INFO", "HIPOT", "recipe_params",
        Some(&format!(
            "Receta #{} · V={} · I={} · T={}",
            recipe_id, hipot_voltage, hipot_current, hipot_time
        )),
        Some(execution_id), None, None, None, true, None,
    );

    let mut hipot_skipped = false;
    let mut hipot_note = String::new();
    let hipot_configured = hipot_voltage > 0.0 && hipot_current > 0.0 && hipot_time > 0.0;
    if !hipot_configured {
        // Sin parámetros no hay prueba Hipot. Se registra como omitido, nunca
        // como PASS: la fila hipot_results queda con is_pass=false y el ciclo
        // sigue a la prueba eléctrica.
        hipot_skipped = true;
        hipot_note = "Hipot omitido: la receta no tiene voltaje/corriente/tiempo Hipot.".to_string();
    } else if config_flag("hipot_enabled") {
    match hipot::run_test(&hipot_cfg, hipot_voltage, hipot_current, hipot_time) {
        Ok(v) => {
            hipot_parsed = v
                .get("result")
                .cloned()
                .unwrap_or_else(|| serde_json::json!({}));
            hipot_pass = hipot_parsed
                .get("pass")
                .and_then(|p| p.as_bool())
                .unwrap_or(false);
        }
        Err(e) => {
            errors.push(format!("Hipot: {}", e));
            hipot_pass = false;
        }
    }
    } else {
        errors.push("Hipot no habilitado. Actívelo en Configuración → Hipot.".to_string());
        hipot_pass = false;
    }

    // Hipot omitido no es PASS. `hipot_pass` sigue siendo el resultado real
    // de la prueba; `hipot_ok` decide si el ciclo puede continuar.
    let mut hipot_ok = hipot_pass || hipot_skipped;
    let hipot_record_pass = hipot_pass && !hipot_skipped;
    let hipot_duration = hipot_parsed
        .get("duration")
        .and_then(|v| v.as_f64())
        .unwrap_or_else(|| started.elapsed().as_secs_f64());
    // Hipot omitido no es PASS: no se inserta una fila hipot_results con un
    // valor inventado. El estado queda en `hipot_skipped`, `hipot_note` y el
    // log; el resultado final lo fija `set_final_status` más abajo.
    if !hipot_skipped {
        let _ = save_hipot_result(
            execution_id,
            serde_json::json!({
                "pass": hipot_record_pass,
                "voltage": hipot_parsed.get("voltage"),
                "current": hipot_parsed.get("current"),
                "resistance": hipot_parsed.get("resistance"),
                "insulation": hipot_parsed.get("insulation"),
                "duration": hipot_duration,
            }),
        );
    }

    let parsed_text = hipot_parsed.to_string();
    let hipot_label = if hipot_skipped {
        "SKIP"
    } else if hipot_pass {
        "PASS"
    } else {
        "FAIL"
    };
    let _ = db::repo::log_add(
        if hipot_pass { "INFO" } else if hipot_skipped { "WARN" } else { "ERROR" },
        "HIPOT",
        "result",
        Some(&format!(
            "Hipot {} · V={} I={} R={}",
            hipot_label,
            hipot_parsed.get("voltage").and_then(|v| v.as_f64()).unwrap_or(0.0),
            hipot_parsed.get("current").and_then(|v| v.as_f64()).unwrap_or(0.0),
            hipot_parsed.get("resistance").and_then(|v| v.as_f64()).unwrap_or(0.0),
        )),
        Some(execution_id),
        None,
        Some(parsed_text.as_str()),
        Some(hipot_duration as i64 * 1000),
        hipot_pass,
        None,
    );

    let _ = app.emit(
        "logic-state",
        serde_json::json!({
            "step": "HIPOT_RESULT",
            "label": "Resultado Hipot",
            // Omitido se muestra como pendiente: no es PASS ni fallo.
            "status": if hipot_skipped { "idle" } else if hipot_pass { "ok" } else { "fail" },
            "pass": hipot_pass,
            "skipped": hipot_skipped,
            "message": if hipot_skipped { hipot_note.as_str() } else if hipot_pass { "" } else { "Hipot no aprobado" },
        }),
    );

    if (runtime::is_requested() || runtime::is_estop()) && hipot_ok {
        hipot_ok = false;
        errors.push("Ciclo abortado por el operador o paro de emergencia".to_string());
    }

    if !hipot_ok {
        let _ = app.emit(
            "logic-state",
            serde_json::json!({
                "step": "FIN",
                "label": "Ciclo terminado",
                "status": "fail",
                "pass": false,
                "message": "Hipot no aprobado o ciclo abortado; no se energiza la prueba eléctrica",
            }),
        );
        let _ = db::repo::set_final_status(execution_id, "BAD");
        // Aunque el ciclo se detenga antes de la fase eléctrica, no debe quedar
        // ninguna salida energizada de una prueba anterior.
        if let Err(e) = all_outputs_off_impl() {
            let _ = db::repo::log_add(
                "WARN", "PLC", "cycle_off",
                Some("No se pudieron apagar todas las salidas al terminar Hipot"),
                Some(execution_id), None, None, None, false, Some(&e),
            );
        }
        let duration = started.elapsed().as_secs_f64();
        let result = serde_json::json!({
            "execution_id": execution_id,
            "recipe_id": recipe_id,
            "voltage": voltage,
            "plc": false,
            "hipot": hipot_pass,
            "hipot_skipped": hipot_skipped,
            "final": "BAD",
            "values": {},
            "plc_results": {},
            "hipot_data": hipot_parsed,
            "duration": duration,
            "errors": errors,
            "skipped_electrical": true,
        });
        let _ = db::outbox::save(execution_id, &result);
        return result;
    }

    // --- Prueba eléctrica (solo si Hipot pasó) ---
    let _ = app.emit("test-phase", "PLC_RUNNING");
    if config_flag("plc_enabled") {
        let cfg = plc_cfg();
        match plc::connect(&cfg, 2000) {
            Ok(mut client) => {
                let config = get_config();
                let estop_nc = config
                    .get("estop_nc")
                    .and_then(|v| v.as_str())
                    .unwrap_or("1")
                    != "0";
                let output_map = output_map::OutputMap::from_config(&config);
                let opts = pc_engine::SequenceOptions {
                    voltage,
                    test_time: hipot_time,
                    estop_nc,
                    calibration: calibration::AnalogCalibration::from_config(&config),
                    output_map: output_map.clone(),
                    logic: logic_flow::LogicFlow::from_config(&config),
                };
                match pc_engine::run_electrical(&app, &mut client, &components, &opts) {
                    Ok(result) => {
                        plc_pass = result.pass;
                        plc_component_values = result.values;
                        plc_values = serde_json::json!({
                            "pass": result.pass,
                            "bridge": true,
                            "readings": result.readings,
                        });
                        if !result.errors.is_empty() {
                            errors.extend(result.errors.clone());
                        }
                        let _ = save_plc_result(execution_id, plc_pass, result.readings);
                    }
                    Err(e) => {
                        errors.push(format!("Secuencia PC: {}", e));
                        let _ = hipot_test("RESET".to_string());
                        let mut addresses = output_map.all_addresses();
                        addresses.extend(output_map::OutputMap::defaults().all_addresses());
                        addresses.sort();
                        addresses.dedup();
                        let values: Vec<(&str, bool)> = addresses
                            .iter()
                            .map(|q| (q.as_str(), false))
                            .collect();
                        if let Err(e) = plc::write_bridge_outputs(&mut client, &values) {
                            errors.push(format!("Apagado de salidas tras aborto: {}", e));
                        }
                        let _ = save_plc_result(execution_id, false, serde_json::json!([]));
                    }
                }
            }
            Err(e) => {
                errors.push(format!("PLC no conectado: {}", e));
                let _ = save_plc_result(execution_id, false, serde_json::json!([]));
            }
        }
    } else {
        errors.push("PLC no habilitado. Actívelo en Configuración → PLC.".to_string());
        let _ = save_plc_result(execution_id, false, serde_json::json!([]));
    }

    // Hipot omitido no bloquea el resultado eléctrico, pero tampoco se marca
    // como PASS: `final` solo es GOOD con eléctrica PASS y Hipot PASS u
    // omitido explícitamente (`hipot_skipped`).
    let final_status = if plc_pass && hipot_ok { "GOOD" } else { "BAD" };
    let _ = db::repo::set_final_status(execution_id, final_status);
    let duration = started.elapsed().as_secs_f64();
    let _ = db::repo::set_total_duration(execution_id, duration);
    let _ = db::repo::log_add(
        "INFO", "HIPOT", "cycle_end",
        Some(&format!("Resultado final {}", final_status)),
        Some(execution_id), None, None, Some(duration as i64 * 1000),
        final_status == "GOOD", None,
    );

    let fin_message = if hipot_note.is_empty() {
        errors.join(" | ")
    } else {
        format!("{} | {}", hipot_note, errors.join(" | "))
    };
    let _ = app.emit(
        "logic-state",
        serde_json::json!({
            "step": "FIN",
            "label": "Ciclo terminado",
            "status": if final_status == "GOOD" { "ok" } else { "fail" },
            "pass": final_status == "GOOD",
            "message": fin_message,
        }),
    );

    // Garantía final: salidas apagadas en éxito, fallo, aborto o timeout.
    if let Err(e) = all_outputs_off_impl() {
        let _ = db::repo::log_add(
            "WARN", "PLC", "cycle_off",
            Some("No se pudieron apagar todas las salidas al terminar el ciclo"),
            Some(execution_id), None, None, None, false, Some(&e),
        );
    }

    let result = serde_json::json!({
        "execution_id": execution_id,
        "recipe_id": recipe_id,
        "voltage": voltage,
        "plc": plc_pass,
        "hipot": hipot_pass,
        "hipot_skipped": hipot_skipped,
        "hipot_note": hipot_note,
        "final": final_status,
        "values": plc_component_values,
        "plc_results": plc_values,
        "hipot_data": hipot_parsed,
        "duration": duration,
        "errors": errors,
        "skipped_electrical": false,
    });
    let _ = db::outbox::save(execution_id, &result);
    result
}

#[tauri::command]
fn template_list() -> serde_json::Value {
    db::repo::templates_list()
}

#[tauri::command]
fn template_get(tid: i64) -> Result<serde_json::Value, String> {
    db::repo::template_get(tid)
}

#[tauri::command]
fn template_create(name: String, width_mm: i64, height_mm: i64, canvas_data: String, is_default: bool) -> Result<i64, String> {
    db::repo::template_create(&name, width_mm, height_mm, &canvas_data, is_default)
}

#[tauri::command]
fn template_update(tid: i64, name: String, width_mm: i64, height_mm: i64, canvas_data: String, is_default: bool) -> Result<String, String> {
    db::repo::template_update(tid, &name, width_mm, height_mm, &canvas_data, is_default)?;
    Ok("saved".to_string())
}

#[tauri::command]
fn template_delete(tid: i64, user: Option<String>) -> Result<String, String> {
    require_admin_optional(user.as_deref())?;
    db::repo::template_delete(tid)?;
    Ok("deleted".to_string())
}

#[tauri::command]
fn config_export(user: Option<String>) -> Result<String, String> {
    require_admin_optional(user.as_deref())?;
    config_io::export()
}

#[tauri::command]
fn config_import(
    data: String,
    mode: String,
    user: Option<String>,
) -> Result<serde_json::Value, String> {
    require_admin_optional(user.as_deref())?;
    config_io::import(&data, &mode)
}

#[tauri::command]
fn import_export_log_list(limit: i64) -> serde_json::Value {
    db::repo::import_export_log_list(limit)
}

#[tauri::command]
fn history_list(model: Option<String>, serial: Option<String>, start: Option<String>, end: Option<String>, limit: Option<i64>) -> serde_json::Value {
    db::repo::history_list(
        model.as_deref(), serial.as_deref(), start.as_deref(), end.as_deref(),
        limit.unwrap_or(200),
    )
}

#[tauri::command]
fn sync_log_list(limit: Option<i64>) -> serde_json::Value {
    db::repo::sync_log_list(limit.unwrap_or(20))
}

#[tauri::command]
fn local_db_scan_servers() -> serde_json::Value {
    let mut servers: Vec<String> = Vec::new();
    for key in [
        r"HKLM\SOFTWARE\Microsoft\Microsoft SQL Server\Instance Names\SQL",
        r"HKLM\SOFTWARE\WOW6432Node\Microsoft\Microsoft SQL Server\Instance Names\SQL",
    ] {
        if let Ok(output) = std::process::Command::new("reg")
            .args(["query", key])
            .output()
        {
            let text = String::from_utf8_lossy(&output.stdout);
            for line in text.lines() {
                let line = line.trim();
                if line.is_empty() || line.starts_with("HKEY") {
                    continue;
                }
                if let Some(name) = line.split_whitespace().next() {
                    let server = if name.eq_ignore_ascii_case("MSSQLSERVER") {
                        ".".to_string()
                    } else {
                        format!(".\\{}", name)
                    };
                    if !servers.iter().any(|s| s.eq_ignore_ascii_case(&server)) {
                        servers.push(server);
                    }
                }
            }
        }
    }
    if !servers.iter().any(|s| s.eq_ignore_ascii_case(".\\SQLEXPRESS")) {
        servers.push(".\\SQLEXPRESS".to_string());
    }
    servers.sort_by(|a, b| a.to_lowercase().cmp(&b.to_lowercase()));
    serde_json::json!({
        "servers": servers,
        "default": ".\\SQLEXPRESS",
    })
}

fn redact_local_db_config(value: &mut serde_json::Value) {
    if let Some(obj) = value.as_object_mut() {
        if obj.contains_key("password") {
            obj.insert("password".to_string(), serde_json::json!(""));
        }
    }
}

fn existing_local_db_password() -> String {
    let path = db::paths::db_config_path();
    std::fs::read_to_string(&path)
        .ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .and_then(|value| {
            value
                .get("password")
                .and_then(|v| v.as_str())
                .map(str::to_string)
        })
        .unwrap_or_default()
}

/// Si la UI envía `password` vacío conserva la contraseña guardada.
fn merge_local_db_password(config: &mut serde_json::Value) {
    let empty = config
        .get("password")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().is_empty())
        .unwrap_or(true);
    if empty {
        let existing = existing_local_db_password();
        if !existing.is_empty() {
            if let Some(obj) = config.as_object_mut() {
                obj.insert("password".to_string(), serde_json::json!(existing));
            }
        }
    }
}

#[tauri::command]
fn local_db_config_get() -> serde_json::Value {
    let path = db::paths::db_config_path();
    if let Ok(text) = std::fs::read_to_string(&path) {
        if let Ok(mut value) = serde_json::from_str::<serde_json::Value>(&text) {
            if let Some(obj) = value.as_object_mut() {
                obj.insert("use_sqlite".to_string(), serde_json::json!("0"));
            }
            redact_local_db_config(&mut value);
            return value;
        }
    }
    serde_json::json!({
        "use_sqlite": "0",
        "server": db::odbc_local::DEFAULT_DB_SERVER,
        "name": db::odbc_local::DEFAULT_DB_NAME,
        "user": "",
        "password": "",
        "auth_defaults_version": "3",
    })
}

#[tauri::command]
fn local_db_config_set(
    config: serde_json::Value,
    user: Option<String>,
) -> Result<String, String> {
    require_admin_optional(user.as_deref())?;
    let path = db::paths::db_config_path();
    let mut config = config;
    merge_local_db_password(&mut config);
    if let Some(obj) = config.as_object_mut() {
        obj.insert(
            "auth_defaults_version".to_string(),
            serde_json::json!("3"),
        );
    }
    let text = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
    std::fs::write(&path, text).map_err(|e| e.to_string())?;
    Ok("saved".to_string())
}

#[tauri::command]
fn local_db_status() -> serde_json::Value {
    let cfg = db::odbc_local::config();
    serde_json::json!({
        "use_sqlite": cfg.use_sqlite,
        "server": cfg.server,
        "name": cfg.name,
    })
}

#[tauri::command]
fn local_db_test_connection() -> Result<String, String> {
    db::odbc_local::test_connection()
}

#[tauri::command]
fn local_db_test_config(config: serde_json::Value) -> Result<String, String> {
    db::odbc_local::test_config(&config)
}

#[tauri::command]
fn local_db_setup(
    config: serde_json::Value,
    create_database: bool,
    user: Option<String>,
) -> Result<String, String> {
    // Bootstrap permitido si la BD aún no está lista; si ya funciona, exige admin.
    if db::is_ready() {
        require_admin_optional(user.as_deref())?;
    }
    let mut config = config;
    merge_local_db_password(&mut config);
    if let Some(obj) = config.as_object_mut() {
        obj.insert(
            "auth_defaults_version".to_string(),
            serde_json::json!("3"),
        );
    }
    if create_database {
        db::odbc_local::ensure_database(&config)?;
    }
    db::odbc_local::test_target_config(&config)?;
    let path = db::paths::db_config_path();
    let text = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
    std::fs::write(&path, text).map_err(|e| e.to_string())?;
    Ok("saved".to_string())
}

#[tauri::command]
fn local_db_ensure_tables(user: Option<String>) -> Result<serde_json::Value, String> {
    require_admin_optional(user.as_deref())?;
    let created = db::odbc_local::ensure_schema()?;
    Ok(serde_json::json!({ "status": "ok", "created": created }))
}

#[tauri::command]
fn local_db_migrate(user: Option<String>) -> Result<serde_json::Value, String> {
    require_admin_optional(user.as_deref())?;
    db::odbc_local::migrate_from_sqlite()
}

#[tauri::command]
fn audit_table_names() -> serde_json::Value {
    let rows = db::odbc_local::with_connection(|conn| {
        db::odbc_local::query_json(
            conn,
            "SELECT name FROM sys.tables WHERE name <> 'sysdiagrams' ORDER BY name",
        )
    })
    .unwrap_or_default();
    let tables = rows
        .iter()
        .filter_map(|row| row.get("name").and_then(|v| v.as_str()).map(str::to_string))
        .collect::<Vec<_>>();
    serde_json::json!({ "tables": tables })
}

#[tauri::command]
fn audit_tables_status(conn_str: String) -> serde_json::Value {
    use odbc_api::Environment;
    let conn_str = inject_saved_sql_password(&conn_str);
    let env = match Environment::new() {
        Ok(e) => e,
        Err(e) => {
            return serde_json::json!({
                "connected": false, "table_exists": false, "error": e.to_string()
            })
        }
    };
    let conn = match env.connect_with_connection_string(
        &conn_str,
        odbc_api::ConnectionOptions::default(),
    ) {
        Ok(c) => c,
        Err(e) => {
            return serde_json::json!({
                "connected": false, "table_exists": false, "error": e.to_string()
            })
        }
    };
    let table_exists = conn.execute("SELECT 1 FROM executions", (), None).is_ok();
    serde_json::json!({ "connected": true, "table_exists": table_exists })
}

#[tauri::command]
fn audit_ensure_tables(
    conn_str: String,
    user: Option<String>,
) -> Result<serde_json::Value, String> {
    require_admin_optional(user.as_deref())?;
    let result = ensure_remote_tables_impl(&conn_str);
    if result.starts_with("OK") {
        Ok(serde_json::json!({ "exists": true, "detail": result }))
    } else {
        Err(result)
    }
}

#[tauri::command]
fn barcode_scan(code: String, barcode_type: String, scan_order: i64, execution_id: Option<i64>) -> Result<serde_json::Value, String> {
    db::repo::barcode_scan(&code, &barcode_type, scan_order, execution_id)
}

// --- Recipes (SQLite) ---
#[tauri::command]
fn list_recipes() -> serde_json::Value {
    db::repo::recipes_list()
}

#[tauri::command]
fn get_recipe_by_model(model: String) -> serde_json::Value {
    db::repo::recipe_by_model(&model)
}

#[tauri::command]
fn create_recipe(name: String, model: String, type_: String, product: Option<String>, voltage_levels: String, components: serde_json::Value, totals: serde_json::Value, modified_by: Option<String>, hipot_voltage: Option<f64>, hipot_current_max: Option<f64>, hipot_time: Option<f64>, user: Option<String>) -> i64 {
    if let Err(e) = require_admin_optional(user.as_deref()) {
        eprintln!("[create_recipe] {}", e);
        return -1;
    }
    match db::repo::recipe_create(
        &name, &model, &type_, product.as_deref(), &voltage_levels,
        &components, &totals, modified_by.as_deref(),
        hipot_voltage, hipot_current_max, hipot_time,
    ) {
        Ok(id) => id,
        Err(e) => { eprintln!("[recipe_create] {}", e); -1 }
    }
}

#[tauri::command]
fn recipes_restore_defaults(user: Option<String>) -> serde_json::Value {
    if let Err(e) = require_admin_optional(user.as_deref()) {
        return serde_json::json!({ "ok": false, "error": e });
    }
    match db::defaults::restore_default_recipes() {
        Ok(v) => serde_json::json!({
            "ok": true,
            "inserted": v.get("inserted").cloned().unwrap_or(serde_json::json!(0)),
            "updated": v.get("updated").cloned().unwrap_or(serde_json::json!(0)),
        }),
        Err(e) => serde_json::json!({ "ok": false, "error": e }),
    }
}

#[tauri::command]
fn delete_recipe(id: i64, user: Option<String>) -> String {
    if let Err(e) = require_admin_optional(user.as_deref()) {
        return format!("error: {}", e);
    }
    match db::repo::recipe_delete(id) {
        Ok(_) => "deleted".to_string(),
        Err(e) => format!("error: {}", e),
    }
}

// --- Operators & Users (SQLite) ---
#[tauri::command]
fn list_operators() -> serde_json::Value {
    db::repo::operators_list()
}

#[tauri::command]
fn add_operator(name: String, employee_id: String) -> i64 {
    match db::repo::operator_add(&name, &employee_id) {
        Ok(id) => id,
        Err(e) => { eprintln!("[add_operator] {}", e); -1 }
    }
}

#[tauri::command]
fn list_users() -> serde_json::Value {
    db::repo::users_list()
}

#[tauri::command]
fn add_user(username: String, password: String, role: String, user: Option<String>) -> i64 {
    if let Err(e) = require_admin_optional(user.as_deref()) {
        eprintln!("[add_user] {}", e);
        return -1;
    }
    match db::repo::user_add(&username, &password, &role) {
        Ok(id) => id,
        Err(e) => { eprintln!("[add_user] {}", e); -1 }
    }
}

#[tauri::command]
fn delete_user(id: i64, user: Option<String>) -> String {
    if let Err(e) = require_admin_optional(user.as_deref()) {
        return format!("error: {}", e);
    }
    match db::repo::user_delete(id) {
        Ok(_) => "deleted".to_string(),
        Err(e) => format!("error: {}", e),
    }
}

#[tauri::command]
fn auth_login(username: String) -> Result<serde_json::Value, String> {
    let result = db::repo::auth_login(&username)?;
    if result
        .get("role")
        .and_then(|v| v.as_str())
        .map(|r| r.eq_ignore_ascii_case("admin"))
        .unwrap_or(false)
    {
        set_admin_session(&username);
    }
    Ok(result)
}

#[tauri::command]
fn user_get(uid: i64) -> Result<serde_json::Value, String> {
    db::repo::user_get(uid)
}

#[tauri::command]
fn user_update(uid: i64, username: Option<String>, role: Option<String>, is_active: Option<bool>, user: Option<String>) -> Result<String, String> {
    require_admin_optional(user.as_deref())?;
    db::repo::user_update(uid, username.as_deref(), role.as_deref(), is_active)?;
    Ok("updated".to_string())
}

// --- Executions (SQLite) ---
#[tauri::command]
fn outbox_list() -> serde_json::Value {
    db::outbox::list()
}

#[tauri::command]
fn db_backup(user: Option<String>) -> String {
    if let Err(e) = require_admin_optional(user.as_deref()) {
        return format!("error: {}", e);
    }
    let cfg = db::odbc_local::config();
    if cfg.use_sqlite {
        return "error: la BD local está en SQLite".to_string();
    }
    let dir = db::paths::app_dir().join("backups");
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join(format!(
        "HiPotDB_{}.bak",
        chrono::Local::now().format("%Y%m%d_%H%M%S")
    ));
    let path_sql = path.to_string_lossy().replace('\'', "''");
    let db_name = cfg.name.replace(']', "]]");
    let sql = format!(
        "BACKUP DATABASE [{}] TO DISK = N'{}' WITH INIT",
        db_name, path_sql
    );
    match db::odbc_local::with_connection(|conn| db::odbc_local::execute(conn, &sql)) {
        Ok(_) => path.display().to_string(),
        Err(e) => format!("error: {}", e),
    }
}

#[tauri::command]
fn start_execution(
    recipe_id: i64,
    operator_id: Option<i64>,
    batch: Option<String>,
    serial_number: Option<String>,
) -> Result<i64, String> {
    db::repo::execution_start(recipe_id, operator_id, batch.as_deref(), serial_number.as_deref())
        .map_err(|e| format!("No se pudo registrar la ejecución: {}", e))
}

#[tauri::command]
fn save_plc_result(eid: i64, passed: bool, readings: serde_json::Value) -> String {
    match db::repo::save_plc_result(eid, passed, &readings) {
        Ok(_) => "saved".to_string(),
        Err(e) => format!("error: {}", e),
    }
}

#[tauri::command]
fn save_hipot_result(eid: i64, body: serde_json::Value) -> String {
    match db::repo::save_hipot_result(eid, &body) {
        Ok(status) => status,
        Err(e) => format!("error: {}", e),
    }
}

#[tauri::command]
fn list_executions(limit: i64) -> serde_json::Value {
    db::repo::executions_list(limit)
}

#[tauri::command]
fn update_recipe(id: i64, name: String, model: String, type_: String, product: Option<String>, voltage_levels: String, components: serde_json::Value, totals: serde_json::Value, modified_by: Option<String>, hipot_voltage: Option<f64>, hipot_current_max: Option<f64>, hipot_time: Option<f64>, user: Option<String>) -> String {
    if let Err(e) = require_admin_optional(user.as_deref()) {
        return format!("error: {}", e);
    }
    match db::repo::recipe_update(
        id, &name, &model, &type_, product.as_deref(), &voltage_levels,
        &components, &totals, modified_by.as_deref(),
        hipot_voltage, hipot_current_max, hipot_time,
    ) {
        Ok(_) => "updated".to_string(),
        Err(e) => format!("error: {}", e),
    }
}

fn ensure_remote_tables_impl(conn_str: &str) -> String {
    use odbc_api::Environment;
    let conn_str = inject_saved_sql_password(conn_str);
    let result = (|| -> Result<String, String> {
        let env = Environment::new().map_err(|e| format!("Error creando entorno ODBC: {}", e))?;
        let conn = env.connect_with_connection_string(&conn_str, odbc_api::ConnectionOptions::default())
            .map_err(|e| format!("Error de conexion: {}", e))?;
        let schema = include_str!("../schema.sql");
        let mut count = 0;
        for stmt in schema.split(';') {
            let stmt = stmt.trim();
            if stmt.is_empty() { continue; }
            conn.execute(stmt, (), None).map_err(|e| format!("Error en statement #{}: {}", count + 1, e))?;
            count += 1;
        }
        drop(conn);
        drop(env);
        Ok(format!("OK: {} statements ejecutados", count))
    })();
    result.unwrap_or_else(|e| e)
}

#[tauri::command]
fn ensure_remote_tables(conn_str: String, user: Option<String>) -> String {
    if let Err(e) = require_admin_optional(user.as_deref()) {
        return format!("error: {}", e);
    }
    ensure_remote_tables_impl(&conn_str)
}

#[tauri::command]
fn sync_pending(remote_conn_str: String, user: Option<String>) -> String {
    if let Err(e) = require_admin_optional(user.as_deref()) {
        return format!("error: {}", e);
    }
    let remote_conn_str = inject_saved_sql_password(&remote_conn_str);
    match db::repo::sync_pending(&remote_conn_str) {
        Ok(report) => format!("OK: {}", report),
        Err(e) => format!("error: {}", e),
    }
}

#[tauri::command]
fn print_zpl_ethernet(ip: String, port: u16, zpl: String) -> String {
    use std::io::Write;
    use std::net::{TcpStream, ToSocketAddrs};
    use std::time::Duration;

    let host = ip.trim();
    if host.is_empty() {
        return "Error: IP de impresora vacía".to_string();
    }
    if port == 0 {
        return "Error: puerto de impresora inválido".to_string();
    }
    let address = match format!("{}:{}", host, port).to_socket_addrs() {
        Ok(mut addrs) => match addrs.next() {
            Some(addr) => addr,
            None => return format!("Error: no se pudo resolver {}:{}", host, port),
        },
        Err(e) => return format!("Error resolving {}:{}: {}", host, port, e),
    };
    // Sin timeout, una IP equivocada bloquea el comando durante muchos segundos.
    match TcpStream::connect_timeout(&address, Duration::from_secs(3)) {
        Ok(mut stream) => {
            stream.set_write_timeout(Some(Duration::from_secs(5))).ok();
            match stream.write_all(zpl.as_bytes()) {
                Ok(_) => "OK".to_string(),
                Err(e) => format!("Error enviando ZPL a {}:{}: {}", host, port, e),
            }
        }
        Err(e) => format!("Error conectando a {}:{}: {}", host, port, e),
    }
}

#[tauri::command]
fn print_zpl_windows(printer_name: String, zpl: String) -> String {
    use std::fs;
    use std::process::Command;
    // Write ZPL to temp file
    let temp = std::env::temp_dir().join("hipot_print.zpl");
    if fs::write(&temp, &zpl).is_err() {
        return "Error escribiendo archivo temporal".to_string();
    }
    #[cfg(target_os = "windows")]
    {
        let name = printer_name.trim();
        if name.is_empty() {
            let _ = fs::remove_file(&temp);
            return "Error: nombre de impresora Windows vacío".to_string();
        }
        let path_str = temp.to_string_lossy().to_string();
        // El nombre puede tener espacios ("Zebra ZT231"). Sin comillas, print
        // interpreta "ZT231" como archivo y falla silenciosamente.
        let command = format!("print /d:\"{}\" \"{}\"", name, path_str);
        use std::os::windows::process::CommandExt;
        let mut cmd = Command::new("cmd");
        cmd.arg("/C");
        cmd.raw_arg(&command);
        let result = cmd.output();
        let _ = fs::remove_file(&temp);
        match result {
            Ok(o) if o.status.success() => "OK".to_string(),
            Ok(o) => {
                let stdout = String::from_utf8_lossy(&o.stdout).trim().to_string();
                let stderr = String::from_utf8_lossy(&o.stderr).trim().to_string();
                let detail = if !stderr.is_empty() { stderr } else if !stdout.is_empty() { stdout } else { "sin detalle".to_string() };
                format!("Error de impresión Windows (código {}): {}", o.status.code().unwrap_or(-1), detail)
            }
            Err(e) => format!("Error ejecutando print: {}", e),
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = temp;
        "No soportado en esta plataforma".to_string()
    }
}

// --- Logs (SQLite) ---
#[tauri::command]
fn list_logs(category: Option<String>, level: Option<String>, q: Option<String>, limit: i64) -> serde_json::Value {
    db::repo::logs_list(category.as_deref(), level.as_deref(), q.as_deref(), limit)
}

#[tauri::command]
fn log_action(level: String, category: String, action: String, detail: Option<String>, execution_id: Option<i64>, value_sent: Option<String>, value_received: Option<String>, duration_ms: Option<i64>, success: Option<bool>, error_message: Option<String>) -> i64 {
    match db::repo::log_add(
        &level, &category, &action, detail.as_deref(), execution_id,
        value_sent.as_deref(), value_received.as_deref(), duration_ms,
        success.unwrap_or(true), error_message.as_deref(),
    ) {
        Ok(id) => id,
        Err(e) => { eprintln!("[log_action] {}", e); -1 }
    }
}

#[tauri::command]
fn logs_prune(days: Option<i64>, keep: Option<i64>) -> Result<serde_json::Value, String> {
    db::repo::logs_prune(days.unwrap_or(30), keep.unwrap_or(5000))
}

#[tauri::command]
fn canvas_to_zpl(template_json: String, data: serde_json::Value) -> String {
    let t: serde_json::Value = match serde_json::from_str(&template_json) {
        Ok(v) => v,
        Err(_) => return "^XA^XZ".to_string(),
    };
    let mm_to_dots = 203.0 / 25.4;
    let w = (t["label"]["width_mm"].as_f64().unwrap_or(100.0) * mm_to_dots) as i32;
    let h = (t["label"]["height_mm"].as_f64().unwrap_or(60.0) * mm_to_dots) as i32;
    let mut zpl = format!("^XA\n^PW{}\n^LL{}\n\n", w, h);

    let replace = |text: &str| -> String {
        let mut s = text.to_string();
        let reps = [
            ("{modelo}", data.get("model").and_then(|v| v.as_str()).unwrap_or("")),
            ("{serie}", data.get("serial_number").and_then(|v| v.as_str()).unwrap_or("")),
            ("{batch}", data.get("batch_number").and_then(|v| v.as_str()).unwrap_or("")),
            ("{operador}", data.get("operator_name").and_then(|v| v.as_str()).unwrap_or("")),
            ("{fecha}", data.get("date").and_then(|v| v.as_str()).unwrap_or("")),
            ("{hora}", data.get("time").and_then(|v| v.as_str()).unwrap_or("")),
            ("{duracion}", data.get("duration").and_then(|v| v.as_str()).unwrap_or("")),
            ("{estado}", data.get("final_status").and_then(|v| v.as_str()).unwrap_or("")),
            ("{voltaje}", data.get("voltage").and_then(|v| v.as_str()).unwrap_or("")),
            ("{fan}", data.get("fan_value").and_then(|v| v.as_str()).unwrap_or("")),
            ("{door}", data.get("door_value").and_then(|v| v.as_str()).unwrap_or("")),
            ("{frame}", data.get("frame_value").and_then(|v| v.as_str()).unwrap_or("")),
            ("{drain}", data.get("drain_value").and_then(|v| v.as_str()).unwrap_or("")),
            ("{defrost}", data.get("defrost_value").and_then(|v| v.as_str()).unwrap_or("")),
            ("{light}", data.get("light_value").and_then(|v| v.as_str()).unwrap_or("")),
            ("{total}", data.get("total_value").and_then(|v| v.as_str()).unwrap_or("")),
            ("{plc_status}", data.get("plc_pass").and_then(|v| v.as_str()).unwrap_or("")),
            ("{hipot_status}", data.get("hipot_pass").and_then(|v| v.as_str()).unwrap_or("")),
        ];
        for (k, v) in reps {
            s = s.replace(k, v);
        }
        s
    };

    for obj in t.get("objects").and_then(|v| v.as_array()).unwrap_or(&vec![]) {
        let x = (obj.get("x").and_then(|v| v.as_f64()).unwrap_or(0.0) * mm_to_dots / 10.0) as i32;
        let y = (obj.get("y").and_then(|v| v.as_f64()).unwrap_or(0.0) * mm_to_dots / 10.0) as i32;
        let typ = obj.get("type").and_then(|v| v.as_str()).unwrap_or("");
        match typ {
            "text" => {
                let txt = replace(obj.get("content").and_then(|v| v.as_str()).unwrap_or(""));
                let size = obj.get("font_size").and_then(|v| v.as_i64()).unwrap_or(24) as i32;
                zpl.push_str(&format!("^FO{},{}^A0N,{},{}^FD{}^FS\n", x, y, size, size, txt));
            }
            "barcode" => {
                let data = replace(obj.get("data_source").and_then(|v| v.as_str()).unwrap_or(""));
                let hh = obj.get("height").and_then(|v| v.as_i64()).unwrap_or(80) as i32;
                zpl.push_str(&format!("^FO{},{}^BY3^BCN,{},Y,N,N^FD{}^FS\n", x, y, hh, data));
            }
            "qrcode" => {
                let data = replace(obj.get("data_source").and_then(|v| v.as_str()).unwrap_or(""));
                zpl.push_str(&format!("^FO{},{}^BQ2,3,N,N^FD{}^FS\n", x, y, data));
            }
            "line" => {
                let x2 = (obj.get("x2").and_then(|v| v.as_f64()).unwrap_or(obj.get("x").and_then(|v| v.as_f64()).unwrap_or(0.0) + 100.0) * mm_to_dots / 10.0) as i32;
                let th = obj.get("thickness").and_then(|v| v.as_i64()).unwrap_or(2) as i32;
                zpl.push_str(&format!("^FO{},{}^GB{},{},{}^FS\n", x, y, (x2 - x).max(1), th, th));
            }
            "rect" => {
                let w = (obj.get("w").and_then(|v| v.as_f64()).unwrap_or(100.0) * mm_to_dots / 10.0) as i32;
                let h = (obj.get("h").and_then(|v| v.as_f64()).unwrap_or(40.0) * mm_to_dots / 10.0) as i32;
                let th = obj.get("thickness").and_then(|v| v.as_i64()).unwrap_or(2) as i32;
                zpl.push_str(&format!("^FO{},{}^GB{},{},{}^FS\n", x, y, w.max(1), h.max(1), th));
            }
            _ => {}
        }
    }
    format!("{}\n^XZ", zpl)
}


fn label_placeholders(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut current = String::new();
    let mut inside = false;
    for ch in text.chars() {
        if ch == '{' {
            inside = true;
            current.clear();
        } else if ch == '}' && inside {
            if !current.trim().is_empty() {
                out.push(current.trim().to_string());
            }
            inside = false;
            current.clear();
        } else if inside {
            current.push(ch);
        }
    }
    out
}

fn label_data_key(placeholder: &str) -> &str {
    match placeholder {
        "modelo" => "model",
        "serie" => "serial_number",
        "batch" => "batch_number",
        "estado" => "final_status",
        "fecha" => "date",
        "hora" => "time",
        "operador" => "operator_name",
        "duracion" => "duration",
        "voltaje" => "voltage",
        "fan" => "fan_value",
        "door" => "door_value",
        "frame" => "frame_value",
        "drain" => "drain_value",
        "defrost" => "defrost_value",
        "light" => "light_value",
        "total" => "total_value",
        "plc_status" => "plc_pass",
        "hipot_status" => "hipot_pass",
        _ => placeholder,
    }
}

fn label_value_present(data: &serde_json::Value, key: &str) -> bool {
    match data.get(key) {
        Some(serde_json::Value::String(value)) => !value.trim().is_empty(),
        Some(serde_json::Value::Number(_)) | Some(serde_json::Value::Bool(_)) => true,
        _ => false,
    }
}

fn missing_label_fields(template_json: &str, data: &serde_json::Value) -> Vec<String> {
    let Ok(template) = serde_json::from_str::<serde_json::Value>(template_json) else {
        return vec!["plantilla inválida".to_string()];
    };
    let mut missing = Vec::new();
    let Some(objects) = template.get("objects").and_then(|v| v.as_array()) else {
        return missing;
    };
    for obj in objects {
        for key in ["content", "data_source"] {
            if let Some(text) = obj.get(key).and_then(|v| v.as_str()) {
                for placeholder in label_placeholders(text) {
                    let data_key = label_data_key(&placeholder);
                    if !label_value_present(data, data_key) && !missing.contains(&placeholder) {
                        missing.push(placeholder);
                    }
                }
            }
        }
    }
    missing
}

fn default_label_template() -> String {
    db::repo::template_default_canvas()
        .unwrap_or_else(|| db::seed::DEFAULT_TEMPLATE_JSON.to_string())
}

#[tauri::command]
fn print_manual_label(data: serde_json::Value) -> Result<serde_json::Value, String> {
    let template = default_label_template();
    // Los campos ausentes se imprimen en blanco; no bloquean la etiqueta.
    let missing = missing_label_fields(&template, &data);
    let zpl = canvas_to_zpl(template, data);
    let config = get_config();
    let ip = config_text(&config, "printer_ip");
    let port = config_text(&config, "printer_port")
        .parse::<u16>()
        .unwrap_or(9100);
    let name = config_text(&config, "printer_name");
    let result = if !ip.trim().is_empty() {
        print_zpl_ethernet(ip, port, zpl)
    } else {
        print_zpl_windows(name, zpl)
    };
    let _ = db::repo::log_add(
        if result == "OK" { "INFO" } else { "ERROR" },
        "PRINT",
        "manual_label",
        Some("Etiqueta de prueba manual"),
        None,
        None,
        None,
        None,
        result == "OK",
        if result == "OK" { None } else { Some(&result) },
    );
    if result == "OK" {
        Ok(serde_json::json!({ "ok": true, "missing": missing }))
    } else {
        Err(result)
    }
}

#[tauri::command]
fn print_hipot_result(passed: bool, voltage: f64, current: f64) -> Result<serde_json::Value, String> {
    if !passed {
        return Err("No se imprime etiqueta de Hipot si el resultado no es PASS".to_string());
    }
    let status = "PASS";
    let now = chrono::Local::now();
    let zpl = format!(
        "^XA\n^PW812\n^LL406\n\
         ^FO40,30^A0N,36,36^FD HIPOT TEST ^FS\n\
         ^FO40,80^A0N,84,84^FD {status}^FS\n\
         ^FO40,190^A0N,54,54^FD {voltage:.1} V^FS\n\
         ^FO40,260^A0N,54,54^FD {current:.3} mA^FS\n\
         ^FO40,340^A0N,26,26^FD {date}^FS\n\
         ^XZ",
        status = status,
        voltage = voltage,
        current = current,
        date = now.format("%Y-%m-%d %H:%M:%S"),
    );
    let config = get_config();
    let ip = config_text(&config, "printer_ip");
    let port = config_text(&config, "printer_port")
        .parse::<u16>()
        .unwrap_or(9100);
    let name = config_text(&config, "printer_name");
    let result = if !ip.trim().is_empty() {
        print_zpl_ethernet(ip, port, zpl)
    } else {
        print_zpl_windows(if name.trim().is_empty() { "Zebra ZT231".to_string() } else { name }, zpl)
    };
    let _ = db::repo::log_add(
        if result == "OK" { "INFO" } else { "ERROR" },
        "PRINT",
        "hipot_result",
        Some(&format!("Hipot PASS · {:.1} V · {:.3} mA", voltage, current)),
        None,
        None,
        None,
        None,
        result == "OK",
        if result == "OK" { None } else { Some(&result) },
    );
    if result == "OK" {
        Ok(serde_json::json!({ "ok": true }))
    } else {
        Err(result)
    }
}

#[tauri::command]
fn print_test_zebra(printer_ip: String, printer_port: u16, printer_name: String) -> String {
    let data = serde_json::json!({
        "model": "TEST", "serial_number": "12345", "batch_number": "B001",
        "final_status": "GOOD", "date": "", "time": ""
    });
    let zpl = canvas_to_zpl(default_label_template(), data);
    let target = if !printer_ip.trim().is_empty() {
        format!("{}:{}", printer_ip.trim(), printer_port)
    } else {
        format!("Windows:{}", printer_name.trim())
    };
    let result = if !printer_ip.trim().is_empty() {
        print_zpl_ethernet(printer_ip, printer_port, zpl)
    } else {
        print_zpl_windows(printer_name, zpl)
    };
    let _ = db::repo::log_add(
        if result == "OK" { "INFO" } else { "ERROR" },
        "PRINT",
        "test_zebra",
        Some(&format!("Prueba de impresión {}", target)),
        None, None, None, None, result == "OK",
        if result == "OK" { None } else { Some(&result) },
    );
    result
}

#[tauri::command]
fn reprint_zebra(eid: i64, printer_ip: String, printer_port: u16, printer_name: String) -> String {
    let row = db::repo::label_data(eid);
    if row.is_null() {
        return "error: execution not found".to_string();
    }
    let serial = row
        .get("serial_number")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let status = row
        .get("final_status")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let model = row.get("model").and_then(|v| v.as_str()).unwrap_or("");
    let batch = row.get("batch").and_then(|v| v.as_str()).unwrap_or("");
    let created = row.get("created_at").and_then(|v| v.as_str()).unwrap_or("");
    let data = serde_json::json!({
        "model": model, "serial_number": serial,
        "batch_number": batch, "final_status": status,
        "date": created, "time": ""
    });
    let zpl = canvas_to_zpl(default_label_template(), data);
    if !printer_ip.is_empty() {
        print_zpl_ethernet(printer_ip, printer_port, zpl)
    } else {
        print_zpl_windows(printer_name, zpl)
    }
}

#[tauri::command]
fn duplicate_recipe(id: i64, new_model: String, user: Option<String>) -> i64 {
    if let Err(e) = require_admin_optional(user.as_deref()) {
        eprintln!("[duplicate_recipe] {}", e);
        return -1;
    }
    match db::repo::recipe_duplicate(id, &new_model) {
        Ok(id) => id,
        Err(e) => { eprintln!("[duplicate_recipe] {}", e); -1 }
    }
}
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .invoke_handler(tauri::generate_handler![
            open_external,
            get_config,
            set_config,
            app_health,
            boot_status,
            remote_probe,
            db_retry,
            show_touch_keyboard,
            plc_status,
            plc_status_info,
            plc_probe,
            plc_emergency_stop,
            resolve_model_by_serial,
            plc_config_get,
            plc_config_set,
            plc_tags_list,
            plc_tags_add,
            plc_tags_delete,
            plc_tag_write_by_id,
            plc_tag_read_by_id,
            plc_io_status,
            device_snapshot,
            plc_io_write,
            plc_manual_output,
            plc_manual_all_off,
            plc_send_recipe,
            plc_start,
            plc_stop,
            plc_read_results,
            plc_raw_monitor,
            calibration_get,
            calibration_save,
            output_map_get,
            output_map_save,
            variable_mappings_get,
            variable_mappings_save,
            logic_flow_get,
            logic_flow_save_draft,
            logic_flow_publish,
            logic_flow_rollback,
            test_running,
            plc_set_mode,
            plc_get_mode,
            plc_test_component,
            plc_abort,
            hipot_list_ports,
            hipot_config_get,
            hipot_config_set,
            hipot_status,
            hipot_probe,
            hipot_prepare,
            hipot_command,
            hipot_test,
            hipot_abort,
            hipot_close,
            plc_read_tag,
            plc_write_tag,
            list_recipes,
            get_recipe_by_model,
            create_recipe,
            update_recipe,
            delete_recipe,
            duplicate_recipe,
            recipes_restore_defaults,
            list_operators,
            add_operator,
            list_users,
            add_user,
            delete_user,
            auth_login,
            user_get,
            user_update,
            start_execution,
            outbox_list,
            db_backup,
            run_test_cycle,
            save_plc_result,
            save_hipot_result,
            list_executions,
            list_logs,
            log_action,
            logs_prune,
            template_list,
            template_get,
            template_create,
            template_update,
            template_delete,
            config_export,
            config_import,
            import_export_log_list,
            barcode_scan,
            history_list,
            sync_log_list,
            local_db_config_get,
            local_db_scan_servers,
            local_db_config_set,
            local_db_status,
            local_db_test_connection,
            local_db_test_config,
            local_db_setup,
            local_db_ensure_tables,
            local_db_migrate,
            audit_table_names,
            audit_tables_status,
            audit_ensure_tables,
            ensure_remote_tables,
            sync_pending,
            print_zpl_ethernet,
            print_zpl_windows,
            print_manual_label,
            print_hipot_result,
            print_test_zebra,
            reprint_zebra,
            canvas_to_zpl
        ])
        .setup(|app| {
            let _ = BOOT_STARTED.set(std::time::Instant::now());
            // Credenciales/instancia local por defecto y migración de Windows auth vacía.
            db::odbc_local::ensure_default_config_file();
            // La BD se inicializa en segundo plano. Nunca bloquea el hilo principal
            // ni el splash: si SQL Express tarda o no está, la UI sigue respondiendo.
            initialize_db_in_background();
            // El servidor remoto es opcional: se prueba en segundo plano y nunca
            // bloquea ni impide usar la app en modo local.
            std::thread::spawn(|| { let _ = remote_probe(None); });
            // Auto-sync loop: intervalo configurable (sync_interval_minutes)
            std::thread::spawn(move || {
                loop {
                    let cfg = get_config_raw();
                    let minutes = cfg
                        .get("sync_interval_minutes")
                        .and_then(|v| v.as_str())
                        .and_then(|s| s.parse::<u64>().ok())
                        .unwrap_or(5)
                        .clamp(1, 1440);
                    std::thread::sleep(std::time::Duration::from_secs(minutes * 60));
                    let probe = remote_probe(None);
                    if probe.get("online").and_then(|v| v.as_bool()) != Some(true) {
                        continue;
                    }
                    let server = cfg.get("sql_server").and_then(|v| v.as_str()).unwrap_or("");
                    if !server.is_empty() {
                        let db_name = cfg.get("sql_database").and_then(|v| v.as_str()).unwrap_or("HiPotDB_Central");
                        let user = cfg.get("sql_user").and_then(|v| v.as_str()).unwrap_or("");
                        let pwd = cfg.get("sql_password").and_then(|v| v.as_str()).unwrap_or("");
                        let driver = "ODBC Driver 17 for SQL Server";
                        let conn_str = if user.is_empty() {
                            format!("Driver={{{}}};Server={};Database={};Trusted_Connection=yes;", driver, server, db_name)
                        } else {
                            format!("Driver={{{}}};Server={};Database={};Uid={};Pwd={};", driver, server, db_name, user, pwd)
                        };
                        let conn_str = inject_saved_sql_password(&conn_str);
                        let _ = db::repo::sync_pending(&conn_str);
                    }
                }
            });

            // Splash -> main: temporizado en Rust para que nunca se atore.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                let mut shown = false;
                for _ in 0..12 {
                    std::thread::sleep(std::time::Duration::from_millis(250));
                    if let Some(main) = handle.get_webview_window("main") {
                        let _ = main.show();
                        let _ = main.set_focus();
                        shown = true;
                        break;
                    }
                }
                if !shown {
                    eprintln!("[hipot] no se encontró la ventana principal tras 3s");
                }
                if let Some(splash) = handle.get_webview_window("splash") {
                    let _ = splash.close();
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running HiPotApp");
}
