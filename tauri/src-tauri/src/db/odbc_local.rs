//! Capa local SQL Express (ODBC).
//!
//! Objetivo de la Fase 7: que la BD local deje de ser SQLite y pase a SQL
//! Express. Este módulo implementa la infraestructura y la migración; los
//! comandos se irán moviendo aquí en 7B/7C.

use odbc_api::handles::DataType;
use odbc_api::{Connection, ConnectionOptions, Cursor, Environment, ResultSetMetadata};
use serde_json::{json, Map, Value};

#[derive(Clone, Debug)]
pub struct LocalConfig {
    pub use_sqlite: bool,
    pub server: String,
    pub name: String,
    pub user: String,
    pub password: String,
}

pub const DEFAULT_DB_SERVER: &str = ".\\SQLEXPRESS";
pub const DEFAULT_DB_NAME: &str = "HiPotDB";

/// Configuración inicial sin credenciales SQL hardcodeadas.
///
/// `user` vacío significa Windows Auth (`Trusted_Connection=yes`). Para usar
/// autenticación SQL hay que escribir usuario y contraseña en
/// Sistema → Base de datos local.
pub fn default_config_value() -> Value {
    json!({
        "use_sqlite": "0",
        "server": DEFAULT_DB_SERVER,
        "name": DEFAULT_DB_NAME,
        "user": "",
        "password": "",
        "auth_defaults_version": "3",
    })
}

/// Crea el archivo de configuración si no existe. No inyecta credenciales SQL:
/// las cuentas existentes conservan su configuración y las nuevas usan Windows
/// Auth hasta que el operador configure credenciales.
pub fn ensure_default_config_file() {
    let path = crate::db::paths::db_config_path();
    if !path.exists() {
        let text = serde_json::to_string_pretty(&default_config_value())
            .unwrap_or_else(|_| "{}".to_string());
        let _ = std::fs::write(path, text);
        return;
    }
    let Ok(text) = std::fs::read_to_string(&path) else {
        return;
    };
    let Ok(mut value) = serde_json::from_str::<Value>(&text) else {
        return;
    };
    let Some(obj) = value.as_object_mut() else {
        return;
    };
    let marker = obj
        .get("auth_defaults_version")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if marker != "3" {
        if !obj.contains_key("server") {
            obj.insert("server".to_string(), json!(DEFAULT_DB_SERVER));
        }
        if !obj.contains_key("name") {
            obj.insert("name".to_string(), json!(DEFAULT_DB_NAME));
        }
        obj.insert("use_sqlite".to_string(), json!("0"));
        obj.insert("auth_defaults_version".to_string(), json!("3"));
        if let Ok(text) = serde_json::to_string_pretty(&value) {
            let _ = std::fs::write(path, text);
        }
    }
}

pub fn config_from_value(value: &Value) -> LocalConfig {
    let get = |key: &str, default: &str| {
        value
            .get(key)
            .and_then(|v| v.as_str())
            .unwrap_or(default)
            .to_string()
    };
    LocalConfig {
        use_sqlite: get("use_sqlite", "0") == "1",
        server: get("server", DEFAULT_DB_SERVER),
        name: get("name", DEFAULT_DB_NAME),
        user: get("user", ""),
        password: get("password", ""),
    }
}

/// Valida la autenticación antes de intentar abrir ODBC. Evita intentos
/// silenciosos con contraseña vacía y da un error accionable.
pub fn validate_auth(cfg: &LocalConfig) -> Result<(), String> {
    if !cfg.user.trim().is_empty() && cfg.password.is_empty() {
        return Err(format!(
            "Falta la contraseña SQL para el usuario '{}'. Configúrela en Sistema → Base de datos local o use Windows Auth (usuario vacío).",
            cfg.user.trim()
        ));
    }
    Ok(())
}

pub fn config_value() -> Value {
    let path = crate::db::paths::db_config_path();
    std::fs::read_to_string(&path)
        .ok()
        .and_then(|text| serde_json::from_str::<Value>(&text).ok())
        .unwrap_or_else(default_config_value)
}

pub fn config() -> LocalConfig {
    config_from_value(&config_value())
}

impl LocalConfig {
    fn connection_string_to(&self, database: &str) -> String {
        let driver = "ODBC Driver 17 for SQL Server";
        if self.user.is_empty() {
            format!(
                "Driver={{{}}};Server={};Database={};Trusted_Connection=yes;TrustServerCertificate=yes;",
                driver, self.server, database
            )
        } else {
            format!(
                "Driver={{{}}};Server={};Database={};Uid={};Pwd={};TrustServerCertificate=yes;",
                driver, self.server, database, self.user, self.password
            )
        }
    }

    pub fn connection_string(&self) -> String {
        self.connection_string_to(&self.name)
    }

    pub fn master_connection_string(&self) -> String {
        self.connection_string_to("master")
    }
}

fn try_connect(conn_str: &str) -> Result<(), String> {
    let env = Environment::new().map_err(|e| format!("Error ODBC: {}", e))?;
    let options = ConnectionOptions {
        login_timeout_sec: Some(3),
        packet_size: None,
    };
    env.connect_with_connection_string(conn_str, options)
        .map(|_| ())
        .map_err(|e| format!("{}", e))
}

/// Prueba el login y la base indicada por un JSON de configuración.
pub fn test_target_config(value: &Value) -> Result<String, String> {
    let cfg = config_from_value(value);
    if cfg.use_sqlite {
        return Err("Use SQL Express; SQLite ya no se usa en producción.".to_string());
    }
    validate_auth(&cfg)?;
    try_connect(&cfg.connection_string()).map(|_| "OK".to_string())
}

/// Prueba el login. Si la BD no existe pero el login a master funciona,
/// devuelve un mensaje indicando que se puede crear.
pub fn test_config(value: &Value) -> Result<String, String> {
    let cfg = config_from_value(value);
    if cfg.use_sqlite {
        return Err("Use SQL Express; SQLite ya no se usa en producción.".to_string());
    }
    validate_auth(&cfg)?;
    match try_connect(&cfg.connection_string()) {
        Ok(_) => Ok("OK".to_string()),
        Err(target_error) => match try_connect(&cfg.master_connection_string()) {
            Ok(_) => Ok(format!(
                "Login correcto, pero no se pudo abrir '{}'. Marque “Crear base de datos si no existe”. Detalle: {}",
                cfg.name, target_error
            )),
            Err(master_error) => Err(format!(
                "Login falló. Detalle: {}",
                master_error
            )),
        },
    }
}

/// Crea la base de datos (si no existe) usando la conexión a master.
pub fn ensure_database(value: &Value) -> Result<String, String> {
    let cfg = config_from_value(value);
    if cfg.name.is_empty()
        || !cfg
            .name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
    {
        return Err("Nombre de base de datos inválido".to_string());
    }
    validate_auth(&cfg)?;
    let env = Environment::new().map_err(|e| format!("Error ODBC: {}", e))?;
    let options = ConnectionOptions {
        login_timeout_sec: Some(3),
        packet_size: None,
    };
    let mut conn = env
        .connect_with_connection_string(&cfg.master_connection_string(), options)
        .map_err(|e| format!("No se pudo conectar a master: {}", e))?;
    let sql = format!(
        "IF DB_ID(N'{}') IS NULL CREATE DATABASE [{}]",
        cfg.name.replace('\'', "''"),
        cfg.name
    );
    conn.execute(&sql, (), Some(30))
        .map_err(|e| format!("No se pudo crear la base '{}': {}", cfg.name, e))?;
    Ok(format!("Base '{}' disponible", cfg.name))
}

/// Abre una conexión local, ejecuta la operación y la cierra.
pub fn with_connection<T>(
    f: impl FnOnce(&mut Connection<'_>) -> Result<T, String>,
) -> Result<T, String> {
    let cfg = config();
    if cfg.use_sqlite {
        return Err(
            "La BD local está configurada como SQLite. Cambia a SQL Express en Sistema → Base de datos local."
                .to_string(),
        );
    }
    validate_auth(&cfg)?;
    let env = Environment::new().map_err(|e| format!("Error ODBC: {}", e))?;
    let options = ConnectionOptions {
        login_timeout_sec: Some(3),
        packet_size: None,
    };
    let mut conn = env
        .connect_with_connection_string(&cfg.connection_string(), options)
        .map_err(|e| format!("No se pudo conectar a SQL Express: {}", e))?;
    f(&mut conn)
}

pub fn test_connection() -> Result<String, String> {
    with_connection(|conn| {
        query_one(conn, "SELECT 1 AS ok")?;
        Ok("OK".to_string())
    })
}

pub fn execute(conn: &mut Connection<'_>, sql: &str) -> Result<(), String> {
    conn.execute(sql, (), Some(10)).map_err(|e| e.to_string())?;
    Ok(())
}

/// Ejecuta una consulta y devuelve filas como objetos JSON.
pub fn query_json(conn: &mut Connection<'_>, sql: &str) -> Result<Vec<Value>, String> {
    let mut cursor = match conn.execute(sql, (), Some(10)).map_err(|e| e.to_string())? {
        Some(cursor) => cursor,
        None => return Ok(Vec::new()),
    };

    let cols = cursor.num_result_cols().map_err(|e| e.to_string())?;
    if cols <= 0 {
        return Ok(Vec::new());
    }

    let mut names = Vec::new();
    let mut types = Vec::new();
    for i in 1..=cols as u16 {
        names.push(cursor.col_name(i).map_err(|e| e.to_string())?);
        types.push(cursor.col_data_type(i).map_err(|e| e.to_string())?);
    }

    let mut rows = Vec::new();
    while let Some(mut row) = cursor.next_row().map_err(|e| e.to_string())? {
        let mut obj = Map::new();
        for i in 1..=cols as u16 {
            let mut buf: Vec<u16> = Vec::new();
            let present = row
                .get_wide_text(i, &mut buf)
                .map_err(|e| e.to_string())?;
            let value = if present {
                value_from_text(&types[(i - 1) as usize], String::from_utf16_lossy(&buf))
            } else {
                Value::Null
            };
            obj.insert(names[(i - 1) as usize].clone(), value);
        }
        rows.push(Value::Object(obj));
    }
    Ok(rows)
}

pub fn query_one(conn: &mut Connection<'_>, sql: &str) -> Result<Option<Value>, String> {
    Ok(query_json(conn, sql)?.into_iter().next())
}

pub fn last_id(conn: &mut Connection<'_>, table: &str) -> Result<i64, String> {
    let rows = query_json(conn, &format!("SELECT MAX(id) AS id FROM [{}]", table))?;
    Ok(rows
        .first()
        .and_then(|row| row.get("id"))
        .and_then(|v| v.as_i64())
        .unwrap_or(0))
}

/// Inserta y devuelve el ID generado en la misma sentencia.
///
/// Usa `OUTPUT INSERTED.id` cuando el INSERT tiene `VALUES`, que es el caso de
/// todos los llamadores. Si no, ejecuta el INSERT y `SCOPE_IDENTITY()` en el
/// mismo batch. Un ID 0 se trata como error: nunca se propaga un id inválido.
pub fn insert_id(conn: &mut Connection<'_>, sql: &str) -> Result<i64, String> {
    let trimmed = sql.trim().trim_end_matches(';').trim_end();
    let upper = trimmed.to_uppercase();
    let batch = if upper.contains("OUTPUT INSERTED") {
        trimmed.to_string()
    } else if let Some(idx) = upper.find(" VALUES ") {
        format!(
            "{} OUTPUT INSERTED.id{}",
            &trimmed[..idx],
            &trimmed[idx..]
        )
    } else {
        format!("{}; SELECT CAST(SCOPE_IDENTITY() AS BIGINT) AS id", trimmed)
    };
    let rows = query_json(conn, &batch)?;
    let id = rows
        .first()
        .and_then(|row| row.get("id"))
        .and_then(|v| v.as_i64())
        .ok_or_else(|| "No se pudo obtener el id generado por el INSERT".to_string())?;
    if id == 0 {
        return Err("El INSERT devolvió id 0; se cancela para evitar referencias inválidas".to_string());
    }
    Ok(id)
}

/// Ejecuta varias sentencias en una transacción con `XACT_ABORT ON`.
pub fn with_transaction<T>(
    f: impl FnOnce(&mut Connection<'_>) -> Result<T, String>,
) -> Result<T, String> {
    with_connection(|conn| {
        execute(conn, "SET XACT_ABORT ON")?;
        execute(conn, "BEGIN TRANSACTION")?;
        match f(conn) {
            Ok(value) => {
                execute(conn, "COMMIT TRANSACTION")?;
                Ok(value)
            }
            Err(e) => {
                let _ = execute(conn, "ROLLBACK TRANSACTION");
                Err(e)
            }
        }
    })
}

/// Literal SQL seguro para texto/NVARCHAR.
pub fn sql_text(value: &str) -> String {
    format!("N'{}'", value.replace('\'', "''"))
}

pub fn sql_opt(value: Option<&str>) -> String {
    value.map(sql_text).unwrap_or_else(|| "NULL".to_string())
}

pub fn sql_bool(value: bool) -> &'static str {
    if value {
        "1"
    } else {
        "0"
    }
}

pub fn sql_num(value: f64) -> String {
    if value.is_finite() {
        value.to_string()
    } else {
        "NULL".to_string()
    }
}

pub fn sql_opt_num(value: Option<f64>) -> String {
    value.map(sql_num).unwrap_or_else(|| "NULL".to_string())
}

/// Crea las tablas que falten usando `schema.sql` como fuente.
pub fn ensure_schema() -> Result<usize, String> {
    with_connection(|conn| {
        let schema = include_str!("../../schema.sql");
        let mut created = 0usize;
        for stmt in schema.split(';') {
            let stmt = stmt.trim();
            if stmt.is_empty() {
                continue;
            }
            if let Some(table) = create_table_name(stmt) {
                let exists = query_one(
                    conn,
                    &format!(
                        "SELECT COUNT(*) AS n FROM sys.tables WHERE name = '{}'",
                        table.replace('\'', "''")
                    ),
                )?
                .and_then(|row| row.get("n").and_then(|v| v.as_i64()))
                .unwrap_or(0)
                    > 0;
                if exists {
                    continue;
                }
                execute(conn, stmt)?;
                created += 1;
            } else {
                // No silenciar errores de migración: si un statement del
                // esquema falla, el arranque debe reportarlo.
                execute(conn, stmt)?;
            }
        }

        // Columnas añadidas después de la primera versión del esquema.
        ensure_column(conn, "recipes", "modified_by", "NVARCHAR(50)")?;
        ensure_column(conn, "recipes", "hipot_voltage", "FLOAT")?;
        ensure_column(conn, "recipes", "hipot_current_max", "FLOAT")?;
        ensure_column(conn, "recipes", "hipot_time", "FLOAT")?;
        ensure_column(conn, "executions", "synced_at", "DATETIME")?;
        ensure_column(conn, "plc_readings", "timestamp", "DATETIME")?;
        ensure_column(conn, "hipot_results", "timestamp", "DATETIME")?;
        ensure_column(conn, "configurations", "updated_at", "DATETIME")?;
        ensure_column(conn, "app_logs", "user_id", "INTEGER")?;
        ensure_column(conn, "app_logs", "detail", "NVARCHAR(MAX)")?;
        ensure_column(conn, "app_logs", "value_sent", "NVARCHAR(MAX)")?;
        ensure_column(conn, "app_logs", "value_received", "NVARCHAR(MAX)")?;
        // Calibración/output_map y logs guardan JSON/texto que supera
        // NVARCHAR(500). Solo se altera si la columna aún no es MAX.
        ensure_column_max(conn, "configurations", "config_value", "NVARCHAR(MAX) NOT NULL")?;
        ensure_column_max(conn, "app_logs", "detail", "NVARCHAR(MAX) NULL")?;
        ensure_column_max(conn, "app_logs", "value_sent", "NVARCHAR(MAX) NULL")?;
        ensure_column_max(conn, "app_logs", "value_received", "NVARCHAR(MAX) NULL")?;

        execute(conn, "IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'schema_migrations') \
            CREATE TABLE schema_migrations (version INT NOT NULL PRIMARY KEY, applied_at DATETIME NOT NULL)")?;
        execute(conn, "IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE version = 1) \
            INSERT INTO schema_migrations (version, applied_at) VALUES (1, GETDATE())")?;

        Ok(created)
    })
}

fn ensure_column(
    conn: &mut Connection<'_>,
    table: &str,
    column: &str,
    ddl: &str,
) -> Result<(), String> {
    let exists = query_one(
        conn,
        &format!(
            "SELECT COUNT(*) AS n FROM sys.columns \
             WHERE object_id = OBJECT_ID({}) AND name = {}",
            sql_text(table),
            sql_text(column)
        ),
    )?
    .and_then(|row| row.get("n").and_then(|v| v.as_i64()))
    .unwrap_or(0);
    if exists == 0 {
        execute(
            conn,
            &format!("ALTER TABLE [{}] ADD [{}] {}", table, column, ddl),
        )?;
    }
    Ok(())
}

/// Cambia una columna a NVARCHAR(MAX) solo si todavía no lo es.
/// `max_length = -1` es MAX en SQL Server; `NTEXT` reporta 16.
fn ensure_column_max(
    conn: &mut Connection<'_>,
    table: &str,
    column: &str,
    ddl: &str,
) -> Result<(), String> {
    let max_length = query_one(
        conn,
        &format!(
            "SELECT max_length FROM sys.columns \
             WHERE object_id = OBJECT_ID({}) AND name = {}",
            sql_text(table),
            sql_text(column)
        ),
    )?
    .and_then(|row| row.get("max_length").and_then(|v| v.as_i64()));
    match max_length {
        Some(-1) => Ok(()),
        Some(_) => execute(
            conn,
            &format!(
                "ALTER TABLE [{}] ALTER COLUMN [{}] {}",
                table, column, ddl
            ),
        ),
        // La columna no existe: ensure_column la crea antes de esta llamada.
        None => Ok(()),
    }
}

/// Migra una vez los datos de `hipot_local.db` (SQLite) a SQL Express.
pub fn migrate_from_sqlite() -> Result<Value, String> {
    let sqlite_path = crate::db::paths::db_path();
    if !sqlite_path.exists() {
        return Err(format!(
            "No existe la BD SQLite: {}",
            sqlite_path.display()
        ));
    }
    let src = rusqlite::Connection::open(&sqlite_path).map_err(|e| e.to_string())?;

    let tables = [
        "recipes",
        "recipe_components",
        "recipe_totals",
        "operators",
        "batches",
        "executions",
        "plc_readings",
        "hipot_results",
        "barcode_logs",
        "sync_log",
        "app_logs",
        "ui_state_log",
        "label_prints",
        "plc_tags",
        "import_export_logs",
    ];

    let report = with_connection(|conn| {
        let mut report = Map::new();
        for table in tables {
            let migrated = migrate_table(&src, conn, table)?;
            report.insert(table.to_string(), json!(migrated));
        }
        // Estas tres tablas ya tienen datos seed; se fusionan por clave.
        let config_source = if sqlite_table_exists(&src, "configurations") {
            "configurations"
        } else {
            "configuration"
        };
        let configs = merge_by_key(&src, conn, config_source, "configurations", "config_key")?;
        let users = merge_by_key(&src, conn, "users", "users", "username")?;
        let templates =
            merge_by_key(&src, conn, "label_templates", "label_templates", "name")?;
        report.insert("configurations".to_string(), json!(configs));
        report.insert("users".to_string(), json!(users));
        report.insert("label_templates".to_string(), json!(templates));
        Ok(Value::Object(report))
    })?;

    // Marcar migración en la configuración de SQL Express.
    let _ = with_connection(|conn| {
        let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        execute(
            conn,
            &format!(
                "IF NOT EXISTS (SELECT 1 FROM configurations WHERE config_key = 'sqlite_migrated_at') \
                 INSERT INTO configurations (config_key, config_value, updated_at) \
                 VALUES ('sqlite_migrated_at', '{}', '{}')",
                now, now
            ),
        )
    });

    Ok(report)
}

/// Merge de tablas con clave única (configuraciones, usuarios, plantillas).
fn merge_by_key(
    src: &rusqlite::Connection,
    target: &mut Connection<'_>,
    source_table: &str,
    target_table: &str,
    key_column: &str,
) -> Result<i64, String> {
    if !sqlite_table_exists(src, source_table) {
        return Ok(0);
    }
    let columns = sqlite_columns(src, source_table)?;
    if columns.is_empty() {
        return Ok(0);
    }
    let mut stmt = src
        .prepare(&format!("SELECT * FROM [{}]", source_table))
        .map_err(|e| e.to_string())?;
    let mut rows = stmt.query([]).map_err(|e| e.to_string())?;
    let mut count = 0i64;
    while let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let mut values = Vec::new();
        let mut key_value = String::new();
        for (i, column) in columns.iter().enumerate() {
            let value = row.get_ref(i).map_err(|e| e.to_string())?;
            if column == key_column {
                key_value = match value {
                    rusqlite::types::ValueRef::Text(bytes) => {
                        String::from_utf8_lossy(bytes).to_string()
                    }
                    other => format!("{:?}", other),
                };
            }
            values.push(sql_literal(value));
        }
        if key_value.is_empty() {
            continue;
        }
        let exists = query_one(
            target,
            &format!(
                "SELECT COUNT(*) AS n FROM [{}] WHERE [{}] = {}",
                target_table,
                key_column,
                sql_literal(rusqlite::types::ValueRef::Text(key_value.as_bytes()))
            ),
        )?
        .and_then(|row| row.get("n").and_then(|v| v.as_i64()))
        .unwrap_or(0);
        if exists > 0 {
            continue;
        }
        let sql = format!(
            "INSERT INTO [{}] ({}) VALUES ({})",
            target_table,
            columns
                .iter()
                .map(|c| format!("[{}]", c))
                .collect::<Vec<_>>()
                .join(", "),
            values.join(", ")
        );
        execute(target, &sql)?;
        count += 1;
    }
    Ok(count)
}

fn migrate_table(
    src: &rusqlite::Connection,
    target: &mut Connection<'_>,
    table: &str,
) -> Result<i64, String> {
    migrate_table_named(src, target, table, table)
}

fn migrate_table_named(
    src: &rusqlite::Connection,
    target: &mut Connection<'_>,
    source_table: &str,
    target_table: &str,
) -> Result<i64, String> {
    if !sqlite_table_exists(src, source_table) {
        return Ok(0);
    }

    // Si ya hay datos en destino, no volver a migrar esa tabla.
    let existing = query_one(
        target,
        &format!("SELECT COUNT(*) AS n FROM [{}]", target_table),
    )?
    .and_then(|row| row.get("n").and_then(|v| v.as_i64()))
    .unwrap_or(0);
    if existing > 0 {
        return Ok(0);
    }

    let columns = sqlite_columns(src, source_table)?;
    if columns.is_empty() {
        return Ok(0);
    }

    let mut stmt = src
        .prepare(&format!("SELECT * FROM [{}]", source_table))
        .map_err(|e| e.to_string())?;
    let mut rows = stmt.query([]).map_err(|e| e.to_string())?;

    execute(
        target,
        &format!("SET IDENTITY_INSERT [{}] ON", target_table),
    )?;

    let mut count = 0i64;
    while let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let mut values = Vec::new();
        for i in 0..columns.len() {
            let value = row.get_ref(i).map_err(|e| e.to_string())?;
            values.push(sql_literal(value));
        }
        let sql = format!(
            "INSERT INTO [{}] ({}) VALUES ({})",
            target_table,
            columns
                .iter()
                .map(|c| format!("[{}]", c))
                .collect::<Vec<_>>()
                .join(", "),
            values.join(", ")
        );
        execute(target, &sql)?;
        count += 1;
    }

    execute(
        target,
        &format!("SET IDENTITY_INSERT [{}] OFF", target_table),
    )?;
    Ok(count)
}

fn sqlite_table_exists(conn: &rusqlite::Connection, table: &str) -> bool {
    conn.query_row(
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name=?1",
        [table],
        |row| row.get::<_, i64>(0),
    )
    .unwrap_or(0)
        > 0
}

fn sqlite_columns(conn: &rusqlite::Connection, table: &str) -> Result<Vec<String>, String> {
    let mut stmt = conn
        .prepare(&format!("PRAGMA table_info([{}])", table))
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| e.to_string())?;
    Ok(rows.flatten().collect())
}

fn sql_literal(value: rusqlite::types::ValueRef<'_>) -> String {
    match value {
        rusqlite::types::ValueRef::Null => "NULL".to_string(),
        rusqlite::types::ValueRef::Integer(v) => v.to_string(),
        rusqlite::types::ValueRef::Real(v) => {
            if v.is_finite() {
                v.to_string()
            } else {
                "NULL".to_string()
            }
        }
        rusqlite::types::ValueRef::Text(bytes) => {
            let s = String::from_utf8_lossy(bytes);
            format!("N'{}'", s.replace('\'', "''"))
        }
        rusqlite::types::ValueRef::Blob(bytes) => {
            let hex: String = bytes.iter().map(|b| format!("{:02X}", b)).collect();
            format!("0x{}", hex)
        }
    }
}

fn create_table_name(stmt: &str) -> Option<String> {
    let upper = stmt.to_uppercase();
    let idx = upper.find("CREATE TABLE")?;
    let rest = stmt[idx + "CREATE TABLE".len()..].trim();
    let name = rest
        .split(|c: char| c.is_whitespace() || c == '(')
        .next()?
        .trim();
    if name.is_empty() {
        None
    } else {
        Some(name.to_string())
    }
}

fn value_from_text(data_type: &DataType, text: String) -> Value {
    match data_type {
        DataType::Integer
        | DataType::SmallInt
        | DataType::BigInt
        | DataType::TinyInt => text
            .parse::<i64>()
            .map(Value::from)
            .unwrap_or(Value::String(text)),
        DataType::Real
        | DataType::Double
        | DataType::Float { .. }
        | DataType::Numeric { .. }
        | DataType::Decimal { .. } => text
            .parse::<f64>()
            .ok()
            .and_then(serde_json::Number::from_f64)
            .map(Value::Number)
            .unwrap_or(Value::String(text)),
        DataType::Bit => Value::Bool(!(text == "0" || text.eq_ignore_ascii_case("false"))),
        _ => Value::String(text),
    }
}
