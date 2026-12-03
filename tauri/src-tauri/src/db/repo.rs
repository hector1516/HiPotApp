//! Repositorios ODBC (SQL Express) para las entidades principales.
//!
//! La UI y los comandos Tauri llaman estas funciones. Toda la persistencia
//! pasa por `db::odbc_local`; `rusqlite` queda solo para la migración.

use crate::db::odbc_local::{
    execute, insert_id, query_json, query_one, sql_bool, sql_num, sql_opt, sql_opt_num, sql_text,
    with_connection, with_transaction,
};
use serde_json::{json, Map, Value};

// ---------------------------------------------------------------- configuración

pub fn config_get_all() -> Value {
    let rows = with_connection(|conn| {
        query_json(conn, "SELECT config_key, config_value FROM configurations")
    })
    .unwrap_or_default();
    let mut map = Map::new();
    for row in rows {
        if let (Some(key), Some(value)) = (
            row.get("config_key").and_then(|v| v.as_str()),
            row.get("config_value").and_then(|v| v.as_str()),
        ) {
            map.insert(key.to_string(), Value::String(value.to_string()));
        }
    }
    Value::Object(map)
}

pub fn config_set(values: &Value) -> Result<(), String> {
    let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
    with_transaction(|conn| {
        if let Some(obj) = values.as_object() {
            for (key, value) in obj {
                let text = value
                    .as_str()
                    .map(str::to_string)
                    .unwrap_or_else(|| value.to_string());
                let k = sql_text(key);
                let v = sql_text(&text);
                execute(
                    conn,
                    &format!(
                        "IF EXISTS (SELECT 1 FROM configurations WHERE config_key = {k}) \
                         UPDATE configurations SET config_value = {v}, updated_at = {now} WHERE config_key = {k} \
                         ELSE INSERT INTO configurations (config_key, config_value, updated_at) VALUES ({k}, {v}, {now})"
                    ),
                )?;
            }
        }
        Ok(())
    })
}

// ---------------------------------------------------------------- recetas

pub fn recipes_list() -> Value {
    let rows = with_connection(|conn| {
        query_json(
            conn,
            "SELECT id, name, model, [type], product, voltage_levels, is_active, \
             created_at, updated_at, modified_by, hipot_voltage, hipot_current_max, hipot_time FROM recipes ORDER BY id DESC",
        )
    })
    .unwrap_or_default();
    Value::Array(rows)
}

pub fn recipe_by_model(model: &str) -> Value {
    let result = with_connection(|conn| {
        let recipe = query_one(
            conn,
            &format!(
                "SELECT id, name, model, [type], product, voltage_levels, is_active, \
                 created_at, updated_at, modified_by, hipot_voltage, hipot_current_max, hipot_time FROM recipes WHERE model = {}",
                sql_text(model)
            ),
        )?;
        let mut recipe = match recipe {
            Some(r) => r,
            None => return Ok(Value::Null),
        };
        let rid = recipe.get("id").and_then(|v| v.as_i64()).unwrap_or(0);

        let comps = query_json(
            conn,
            &format!(
                "SELECT name, voltage, enabled, min_value, max_value, unit \
                 FROM recipe_components WHERE recipe_id = {} ORDER BY id",
                rid
            ),
        )?
        .into_iter()
        .map(|row| {
            json!({
                "name": row.get("name").cloned().unwrap_or(Value::Null),
                "voltage": row.get("voltage").cloned().unwrap_or(Value::Null),
                "enabled": row.get("enabled").cloned().unwrap_or(json!(true)),
                "min": row.get("min_value").cloned().unwrap_or(json!(0.0)),
                "max": row.get("max_value").cloned().unwrap_or(json!(0.0)),
                "unit": row.get("unit").cloned().unwrap_or(Value::Null),
            })
        })
        .collect::<Vec<_>>();

        let totals = query_json(
            conn,
            &format!(
                "SELECT voltage, min_total, max_total FROM recipe_totals \
                 WHERE recipe_id = {} ORDER BY id",
                rid
            ),
        )?
        .into_iter()
        .map(|row| {
            json!({
                "voltage": row.get("voltage").cloned().unwrap_or(Value::Null),
                "min": row.get("min_total").cloned().unwrap_or(json!(0.0)),
                "max": row.get("max_total").cloned().unwrap_or(json!(0.0)),
            })
        })
        .collect::<Vec<_>>();

        if let Some(obj) = recipe.as_object_mut() {
            obj.insert("components".to_string(), Value::Array(comps));
            obj.insert("totals".to_string(), Value::Array(totals));
        }
        Ok(recipe)
    });
    result.unwrap_or(Value::Null)
}

pub fn recipe_hipot_params(recipe_id: i64) -> Result<(f64, f64, f64), String> {
    with_connection(|conn| {
        let row = query_one(
            conn,
            &format!(
                "SELECT hipot_voltage, hipot_current_max, hipot_time FROM recipes WHERE id = {}",
                recipe_id
            ),
        )?
        .ok_or_else(|| "Receta no encontrada".to_string())?;
        Ok((
            row.get("hipot_voltage").and_then(|v| v.as_f64()).unwrap_or(0.0),
            row.get("hipot_current_max").and_then(|v| v.as_f64()).unwrap_or(0.0),
            row.get("hipot_time").and_then(|v| v.as_f64()).unwrap_or(0.0),
        ))
    })
}

pub fn recipe_create(
    name: &str,
    model: &str,
    type_: &str,
    product: Option<&str>,
    voltage_levels: &str,
    components: &Value,
    totals: &Value,
    modified_by: Option<&str>,
    hipot_voltage: Option<f64>,
    hipot_current_max: Option<f64>,
    hipot_time: Option<f64>,
) -> Result<i64, String> {
    let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
    with_transaction(|conn| {
        let id = insert_id(
            conn,
            &format!(
                "INSERT INTO recipes (name, model, [type], product, voltage_levels, is_active, \
                 created_at, updated_at, modified_by, hipot_voltage, hipot_current_max, hipot_time) \
                 VALUES ({}, {}, {}, {}, {}, 1, {}, {}, {}, {}, {}, {})",
                sql_text(name),
                sql_text(model),
                sql_text(type_),
                sql_opt(product),
                sql_text(voltage_levels),
                now,
                now,
                sql_opt(modified_by),
                sql_opt_num(hipot_voltage),
                sql_opt_num(hipot_current_max),
                sql_opt_num(hipot_time)
            ),
        )?;
        insert_components(conn, id, components)?;
        insert_totals(conn, id, totals)?;
        Ok(id)
    })
}

pub fn recipe_update(
    id: i64,
    name: &str,
    model: &str,
    type_: &str,
    product: Option<&str>,
    voltage_levels: &str,
    components: &Value,
    totals: &Value,
    modified_by: Option<&str>,
    hipot_voltage: Option<f64>,
    hipot_current_max: Option<f64>,
    hipot_time: Option<f64>,
) -> Result<(), String> {
    let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
    with_transaction(|conn| {
        let exists = query_one(
            conn,
            &format!("SELECT COUNT(*) AS n FROM recipes WHERE id = {}", id),
        )?
        .and_then(|row| row.get("n").and_then(|v| v.as_i64()))
        .unwrap_or(0);
        if exists == 0 {
            return Err("Receta no encontrada".to_string());
        }
        execute(
            conn,
            &format!(
                "UPDATE recipes SET name = {}, model = {}, [type] = {}, product = {}, \
                 voltage_levels = {}, updated_at = {}, modified_by = {}, \
                 hipot_voltage = {}, hipot_current_max = {}, hipot_time = {} WHERE id = {}",
                sql_text(name),
                sql_text(model),
                sql_text(type_),
                sql_opt(product),
                sql_text(voltage_levels),
                now,
                sql_opt(modified_by),
                sql_opt_num(hipot_voltage),
                sql_opt_num(hipot_current_max),
                sql_opt_num(hipot_time),
                id
            ),
        )?;
        execute(
            conn,
            &format!("DELETE FROM recipe_components WHERE recipe_id = {}", id),
        )?;
        execute(
            conn,
            &format!("DELETE FROM recipe_totals WHERE recipe_id = {}", id),
        )?;
        insert_components(conn, id, components)?;
        insert_totals(conn, id, totals)?;
        Ok(())
    })
}

pub fn recipe_delete(id: i64) -> Result<(), String> {
    with_transaction(|conn| {
        execute(
            conn,
            &format!("DELETE FROM recipe_components WHERE recipe_id = {}", id),
        )?;
        execute(
            conn,
            &format!("DELETE FROM recipe_totals WHERE recipe_id = {}", id),
        )?;
        execute(conn, &format!("DELETE FROM recipes WHERE id = {}", id))?;
        Ok(())
    })
}

pub fn recipe_duplicate(id: i64, new_model: &str) -> Result<i64, String> {
    let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
    with_transaction(|conn| {
        let original = query_one(
            conn,
            &format!(
                "SELECT name, [type], product, voltage_levels, modified_by, \
                 hipot_voltage, hipot_current_max, hipot_time \
                 FROM recipes WHERE id = {}",
                id
            ),
        )?
        .ok_or_else(|| "Receta no encontrada".to_string())?;

        let name = original
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("Receta");
        let new_name = format!("{} (copia)", name);
        let type_ = original.get("type").and_then(|v| v.as_str()).unwrap_or("current_consumption");
        let product = original.get("product").and_then(|v| v.as_str());
        let voltage = original.get("voltage_levels").and_then(|v| v.as_str()).unwrap_or("");
        let modified = original.get("modified_by").and_then(|v| v.as_str());
        let hipot_voltage = original.get("hipot_voltage").and_then(|v| v.as_f64());
        let hipot_current_max = original.get("hipot_current_max").and_then(|v| v.as_f64());
        let hipot_time = original.get("hipot_time").and_then(|v| v.as_f64());

        let new_id = insert_id(
            conn,
            &format!(
                "INSERT INTO recipes (name, model, [type], product, voltage_levels, is_active, \
                 created_at, updated_at, modified_by, hipot_voltage, hipot_current_max, hipot_time) \
                 VALUES ({}, {}, {}, {}, {}, 1, {}, {}, {}, {}, {}, {})",
                sql_text(&new_name),
                sql_text(new_model),
                sql_text(type_),
                sql_opt(product),
                sql_text(voltage),
                now,
                now,
                sql_opt(modified),
                sql_opt_num(hipot_voltage),
                sql_opt_num(hipot_current_max),
                sql_opt_num(hipot_time)
            ),
        )?;

        let comps = query_json(
            conn,
            &format!(
                "SELECT name, voltage, enabled, min_value, max_value, unit \
                 FROM recipe_components WHERE recipe_id = {}",
                id
            ),
        )?;
        for c in comps {
            execute(
                conn,
                &format!(
                    "INSERT INTO recipe_components (recipe_id, name, voltage, enabled, min_value, max_value, unit) \
                     VALUES ({}, {}, {}, {}, {}, {}, {})",
                    new_id,
                    sql_text(c.get("name").and_then(|v| v.as_str()).unwrap_or("")),
                    sql_text(c.get("voltage").and_then(|v| v.as_str()).unwrap_or("")),
                    sql_bool(c.get("enabled").and_then(|v| v.as_bool()).unwrap_or(true)),
                    sql_num(c.get("min_value").and_then(|v| v.as_f64()).unwrap_or(0.0)),
                    sql_num(c.get("max_value").and_then(|v| v.as_f64()).unwrap_or(0.0)),
                    sql_text(c.get("unit").and_then(|v| v.as_str()).unwrap_or("A"))
                ),
            )?;
        }

        let totals = query_json(
            conn,
            &format!(
                "SELECT voltage, min_total, max_total FROM recipe_totals WHERE recipe_id = {}",
                id
            ),
        )?;
        for t in totals {
            execute(
                conn,
                &format!(
                    "INSERT INTO recipe_totals (recipe_id, voltage, min_total, max_total) \
                     VALUES ({}, {}, {}, {})",
                    new_id,
                    sql_text(t.get("voltage").and_then(|v| v.as_str()).unwrap_or("")),
                    sql_num(t.get("min_total").and_then(|v| v.as_f64()).unwrap_or(0.0)),
                    sql_num(t.get("max_total").and_then(|v| v.as_f64()).unwrap_or(0.0))
                ),
            )?;
        }
        Ok(new_id)
    })
}

fn insert_components(conn: &mut odbc_api::Connection<'_>, recipe_id: i64, components: &Value) -> Result<(), String> {
    if let Some(arr) = components.as_array() {
        for c in arr {
            execute(
                conn,
                &format!(
                    "INSERT INTO recipe_components (recipe_id, name, voltage, enabled, min_value, max_value, unit) \
                     VALUES ({}, {}, {}, {}, {}, {}, {})",
                    recipe_id,
                    sql_text(c.get("name").and_then(|v| v.as_str()).unwrap_or("")),
                    sql_text(c.get("voltage").and_then(|v| v.as_str()).unwrap_or("")),
                    sql_bool(c.get("enabled").and_then(|v| v.as_bool()).unwrap_or(true)),
                    sql_num(c.get("min").and_then(|v| v.as_f64()).unwrap_or(0.0)),
                    sql_num(c.get("max").and_then(|v| v.as_f64()).unwrap_or(0.0)),
                    sql_text(c.get("unit").and_then(|v| v.as_str()).unwrap_or("A"))
                ),
            )?;
        }
    }
    Ok(())
}

fn insert_totals(conn: &mut odbc_api::Connection<'_>, recipe_id: i64, totals: &Value) -> Result<(), String> {
    if let Some(arr) = totals.as_array() {
        for t in arr {
            execute(
                conn,
                &format!(
                    "INSERT INTO recipe_totals (recipe_id, voltage, min_total, max_total) \
                     VALUES ({}, {}, {}, {})",
                    recipe_id,
                    sql_text(t.get("voltage").and_then(|v| v.as_str()).unwrap_or("")),
                    sql_num(t.get("min").and_then(|v| v.as_f64()).unwrap_or(0.0)),
                    sql_num(t.get("max").and_then(|v| v.as_f64()).unwrap_or(0.0))
                ),
            )?;
        }
    }
    Ok(())
}

// ---------------------------------------------------------------- operadores

pub fn operators_list() -> Value {
    let rows = with_connection(|conn| {
        query_json(
            conn,
            "SELECT id, name, employee_id, is_active, created_at FROM operators ORDER BY id DESC",
        )
    })
    .unwrap_or_default();
    Value::Array(rows)
}

pub fn operator_add(name: &str, employee_id: &str) -> Result<i64, String> {
    let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
    with_connection(|conn| {
        insert_id(
            conn,
            &format!(
                "INSERT INTO operators (name, employee_id, is_active, created_at) \
                 VALUES ({}, {}, 1, {})",
                sql_text(name),
                sql_text(employee_id),
                now
            ),
        )
    })
}

// ---------------------------------------------------------------- usuarios

pub fn users_list() -> Value {
    let rows = with_connection(|conn| {
        query_json(
            conn,
            "SELECT id, username, role, is_active, created_at FROM users ORDER BY id DESC",
        )
    })
    .unwrap_or_default();
    Value::Array(rows)
}

pub fn user_add(username: &str, password: &str, role: &str) -> Result<i64, String> {
    let role = role.trim().to_ascii_lowercase();
    if role != "admin" && role != "operator" {
        return Err("Rol inválido: solo se permite admin u operator".to_string());
    }
    let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
    with_connection(|conn| {
        insert_id(
            conn,
            &format!(
                "INSERT INTO users (username, password_hash, role, is_active, created_at) \
                 VALUES ({}, {}, {}, 1, {})",
                sql_text(&username.trim().to_uppercase()),
                sql_text(password),
                sql_text(&role),
                now
            ),
        )
    })
}

pub fn user_delete(id: i64) -> Result<(), String> {
    with_transaction(|conn| {
        let current = query_one(
            conn,
            &format!("SELECT role, is_active FROM users WHERE id = {}", id),
        )?
        .ok_or_else(|| "Usuario no encontrado".to_string())?;
        let role = current.get("role").and_then(|v| v.as_str()).unwrap_or("");
        let active = current.get("is_active").and_then(|v| v.as_bool()).unwrap_or(false);
        if role == "admin" && active {
            let admins = query_one(
                conn,
                "SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND is_active = 1",
            )?
            .and_then(|row| row.get("n").and_then(|v| v.as_i64()))
            .unwrap_or(0);
            if admins <= 1 {
                return Err("No se puede borrar el último admin activo".to_string());
            }
        }
        execute(conn, &format!("DELETE FROM users WHERE id = {}", id))?;
        Ok(())
    })
}

pub fn user_role(username: &str) -> Result<String, String> {
    let uname = username.trim().to_uppercase();
    if uname.is_empty() {
        return Err("Usuario requerido".to_string());
    }
    with_connection(|conn| {
        let user = query_one(
            conn,
            &format!(
                "SELECT role, is_active FROM users WHERE username = {}",
                sql_text(&uname)
            ),
        )?
        .ok_or_else(|| format!("Usuario no encontrado: {}", uname))?;
        if !user.get("is_active").and_then(|v| v.as_bool()).unwrap_or(false) {
            return Err(format!("Usuario inactivo: {}", uname));
        }
        Ok(user
            .get("role")
            .and_then(|v| v.as_str())
            .unwrap_or("operator")
            .to_string())
    })
}

pub fn auth_login(username: &str) -> Result<Value, String> {
    let uname = username.trim().to_uppercase();
    if uname.is_empty() {
        return Err("Gafete/usuario requerido".to_string());
    }
    with_connection(|conn| {
        let user = query_one(
            conn,
            &format!(
                "SELECT username, role, is_active FROM users WHERE username = {}",
                sql_text(&uname)
            ),
        )?
        .ok_or_else(|| format!("Gafete no encontrado: {}", uname))?;
        if !user.get("is_active").and_then(|v| v.as_bool()).unwrap_or(false) {
            return Err(format!("Usuario inactivo: {}", uname));
        }
        Ok(json!({
            "username": user.get("username").cloned().unwrap_or(Value::Null),
            "role": user.get("role").cloned().unwrap_or(Value::Null),
        }))
    })
}

pub fn user_get(uid: i64) -> Result<Value, String> {
    with_connection(|conn| {
        let user = query_one(
            conn,
            &format!(
                "SELECT id, username, role, is_active, created_at FROM users WHERE id = {}",
                uid
            ),
        )?
        .ok_or_else(|| "Usuario no encontrado".to_string())?;
        let role = user.get("role").and_then(|v| v.as_str()).unwrap_or("operator");
        let permissions = if role == "admin" {
            vec![
                "Todo lo de operator",
                "Configurar recetas (altas/bajas/cambios)",
                "Gestionar usuarios y permisos",
                "PLC/Hipot/BD, etiquetas, logs, import/export",
                "Ajustar espera de resultado e impresión",
            ]
        } else {
            vec![
                "Ejecutar pruebas (Modelo/Serie/Batch)",
                "Ver resultado BUENO/MALO",
                "Usar modo manual (sin password)",
                "Reimprimir/Log en principal",
            ]
        };
        let mut out = user;
        if let Some(obj) = out.as_object_mut() {
            obj.insert("permissions".to_string(), json!(permissions));
        }
        Ok(out)
    })
}

pub fn user_update(
    uid: i64,
    username: Option<&str>,
    role: Option<&str>,
    is_active: Option<bool>,
) -> Result<(), String> {
    with_transaction(|conn| {
        let current = query_one(
            conn,
            &format!(
                "SELECT username, role, is_active FROM users WHERE id = {}",
                uid
            ),
        )?
        .ok_or_else(|| "Usuario no encontrado".to_string())?;
        let cur_username = current
            .get("username")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let cur_role = current
            .get("role")
            .and_then(|v| v.as_str())
            .unwrap_or("operator")
            .to_string();
        let cur_active = current
            .get("is_active")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);

        let new_username = username
            .map(|s| s.trim().to_uppercase())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| cur_username.clone());
        let new_role = match role {
            Some(r) if r == "admin" || r == "operator" => r.to_string(),
            Some(_) => return Err("Rol inválido: solo se permite admin u operator".to_string()),
            None => cur_role.clone(),
        };
        let new_active = is_active.unwrap_or(cur_active);

        if new_username != cur_username {
            let exists = query_one(
                conn,
                &format!(
                    "SELECT COUNT(*) AS n FROM users WHERE username = {} AND id <> {}",
                    sql_text(&new_username),
                    uid
                ),
            )?
            .and_then(|row| row.get("n").and_then(|v| v.as_i64()))
            .unwrap_or(0);
            if exists > 0 {
                return Err("Usuario ya existe".to_string());
            }
        }

        let admins = query_one(
            conn,
            "SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND is_active = 1",
        )?
        .and_then(|row| row.get("n").and_then(|v| v.as_i64()))
        .unwrap_or(0);
        if cur_role == "admin"
            && cur_active
            && (new_role != "admin" || !new_active)
            && admins <= 1
        {
            return Err("Debe quedar al menos un admin activo".to_string());
        }

        execute(
            conn,
            &format!(
                "UPDATE users SET username = {}, role = {}, is_active = {} WHERE id = {}",
                sql_text(&new_username),
                sql_text(&new_role),
                sql_bool(new_active),
                uid
            ),
        )?;
        Ok(())
    })
}

// ---------------------------------------------------------------- ejecuciones

pub fn execution_start(
    recipe_id: i64,
    operator_id: Option<i64>,
    batch: Option<&str>,
    serial_number: Option<&str>,
) -> Result<i64, String> {
    let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
    with_transaction(|conn| {
        let mut batch_id: Option<i64> = None;
        if let Some(batch) = batch {
            let bn = batch.trim().to_uppercase();
            if !bn.is_empty() {
                let existing = query_one(
                    conn,
                    &format!("SELECT id FROM batches WHERE batch_number = {}", sql_text(&bn)),
                )?;
                batch_id = if let Some(row) = existing {
                    row.get("id").and_then(|v| v.as_i64())
                } else {
                    Some(insert_id(
                        conn,
                        &format!(
                            "INSERT INTO batches (batch_number, operator_id, scanned_at) \
                             VALUES ({}, {}, {})",
                            sql_text(&bn),
                            operator_id.map(|v| v.to_string()).unwrap_or_else(|| "NULL".to_string()),
                            now
                        ),
                    )?)
                };
            }
        }

        let serial = serial_number
            .map(|s| sql_text(&s.trim().to_uppercase()))
            .unwrap_or_else(|| "NULL".to_string());
        let batch_sql = batch_id
            .map(|v| v.to_string())
            .unwrap_or_else(|| "NULL".to_string());
        let operator_sql = operator_id
            .map(|v| v.to_string())
            .unwrap_or_else(|| "NULL".to_string());

        insert_id(
            conn,
            &format!(
                "INSERT INTO executions \
                 (recipe_id, operator_id, batch_id, serial_number, plc_start_time, created_at) \
                 VALUES ({}, {}, {}, {}, {}, {})",
                recipe_id, operator_sql, batch_sql, serial, now, now
            ),
        )
    })
}

pub fn save_plc_result(execution_id: i64, passed: bool, readings: &Value) -> Result<(), String> {
    let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
    with_transaction(|conn| {
        let recipe_id = query_one(
            conn,
            &format!(
                "SELECT recipe_id FROM executions WHERE id = {}",
                execution_id
            ),
        )?
        .and_then(|row| row.get("recipe_id").and_then(|v| v.as_i64()))
        .unwrap_or(0);

        execute(
            conn,
            &format!(
                "UPDATE executions SET plc_end_time = {}, plc_pass_fail = {}, plc_duration = 0 \
                 WHERE id = {}",
                now,
                sql_bool(passed),
                execution_id
            ),
        )?;

        if let Some(arr) = readings.as_array() {
            for r in arr {
                execute(
                    conn,
                    &format!(
                        "INSERT INTO plc_readings \
                         (execution_id, recipe_id, component_name, voltage, tag_name, value, \
                          min_limit, max_limit, is_pass, timestamp) \
                         VALUES ({}, {}, {}, {}, {}, {}, {}, {}, {}, {})",
                        execution_id,
                        recipe_id,
                        sql_text(r.get("component").and_then(|v| v.as_str()).unwrap_or("")),
                        sql_text(r.get("voltage").and_then(|v| v.as_str()).unwrap_or("")),
                        sql_text(r.get("tag").and_then(|v| v.as_str()).unwrap_or("")),
                        sql_num(r.get("value").and_then(|v| v.as_f64()).unwrap_or(0.0)),
                        sql_num(r.get("min").and_then(|v| v.as_f64()).unwrap_or(0.0)),
                        sql_num(r.get("max").and_then(|v| v.as_f64()).unwrap_or(0.0)),
                        sql_bool(r.get("pass").and_then(|v| v.as_bool()).unwrap_or(false)),
                        now
                    ),
                )?;
            }
        }
        Ok(())
    })
}

pub fn save_hipot_result(execution_id: i64, body: &Value) -> Result<String, String> {
    let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
    with_transaction(|conn| {
        let execution = query_one(
            conn,
            &format!(
                "SELECT recipe_id, plc_pass_fail FROM executions WHERE id = {}",
                execution_id
            ),
        )?
        .ok_or_else(|| "Ejecución no encontrada".to_string())?;
        let recipe_id = execution
            .get("recipe_id")
            .and_then(|v| v.as_i64())
            .unwrap_or(0);
        let plc_pass = execution.get("plc_pass_fail").and_then(|v| v.as_bool());
        let hipot_pass = body.get("pass").and_then(|v| v.as_bool()).unwrap_or(false);
        let duration = body.get("duration").and_then(|v| v.as_f64()).unwrap_or(0.0);

        let final_status = plc_pass.map(|p| if p && hipot_pass { "GOOD" } else { "BAD" });

        if let Some(status) = final_status {
            execute(
                conn,
                &format!(
                    "UPDATE executions SET hipot_start_time = {}, hipot_end_time = {}, \
                     hipot_pass_fail = {}, hipot_duration = {}, final_status = {}, total_duration = {} \
                     WHERE id = {}",
                    now,
                    now,
                    sql_bool(hipot_pass),
                    sql_num(duration),
                    sql_text(status),
                    sql_num(duration),
                    execution_id
                ),
            )?;
        } else {
            execute(
                conn,
                &format!(
                    "UPDATE executions SET hipot_start_time = {}, hipot_end_time = {}, \
                     hipot_pass_fail = {}, hipot_duration = {}, total_duration = {} WHERE id = {}",
                    now,
                    now,
                    sql_bool(hipot_pass),
                    sql_num(duration),
                    sql_num(duration),
                    execution_id
                ),
            )?;
        }

        execute(
            conn,
            &format!(
                "INSERT INTO hipot_results \
                 (execution_id, recipe_id, voltage, [current], resistance, insulation_resistance, \
                  test_duration, is_pass, timestamp) \
                 VALUES ({}, {}, {}, {}, {}, {}, {}, {}, {})",
                execution_id,
                recipe_id,
                sql_opt(body.get("voltage").and_then(|v| v.as_f64()).map(|v| v.to_string()).as_deref()),
                sql_opt(body.get("current").and_then(|v| v.as_f64()).map(|v| v.to_string()).as_deref()),
                sql_opt(body.get("resistance").and_then(|v| v.as_f64()).map(|v| v.to_string()).as_deref()),
                sql_opt(body.get("insulation").and_then(|v| v.as_f64()).map(|v| v.to_string()).as_deref()),
                sql_num(duration),
                sql_bool(hipot_pass),
                now
            ),
        )?;

        Ok(final_status.unwrap_or("PENDING").to_string())
    })
}

pub fn set_final_status(execution_id: i64, status: &str) -> Result<(), String> {
    with_connection(|conn| {
        execute(
            conn,
            &format!(
                "UPDATE executions SET final_status = {} WHERE id = {}",
                sql_text(status),
                execution_id
            ),
        )
    })
}

pub fn set_total_duration(execution_id: i64, duration: f64) -> Result<(), String> {
    with_connection(|conn| {
        execute(
            conn,
            &format!(
                "UPDATE executions SET total_duration = {} WHERE id = {}",
                sql_num(duration),
                execution_id
            ),
        )
    })
}

pub fn executions_list(limit: i64) -> Value {
    let rows = with_connection(|conn| {
        query_json(
            conn,
            &format!(
                "SELECT TOP ({}) id, recipe_id, serial_number, plc_pass_fail, hipot_pass_fail, \
                 final_status, created_at FROM executions ORDER BY id DESC",
                limit.clamp(1, 5000)
            ),
        )
    })
    .unwrap_or_default();
    let mapped = rows
        .into_iter()
        .map(|row| {
            json!({
                "id": row.get("id").cloned().unwrap_or(Value::Null),
                "recipe_id": row.get("recipe_id").cloned().unwrap_or(Value::Null),
                "serial": row.get("serial_number").cloned().unwrap_or(Value::Null),
                "plc": row.get("plc_pass_fail").cloned().unwrap_or(Value::Null),
                "hipot": row.get("hipot_pass_fail").cloned().unwrap_or(Value::Null),
                "final": row.get("final_status").cloned().unwrap_or(Value::Null),
                "created": row.get("created_at").cloned().unwrap_or(Value::Null),
            })
        })
        .collect::<Vec<_>>();
    Value::Array(mapped)
}

// ---------------------------------------------------------------- logs

pub fn log_add(
    level: &str,
    category: &str,
    action: &str,
    detail: Option<&str>,
    execution_id: Option<i64>,
    value_sent: Option<&str>,
    value_received: Option<&str>,
    duration_ms: Option<i64>,
    success: bool,
    error_message: Option<&str>,
) -> Result<i64, String> {
    let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
    with_connection(|conn| {
        insert_id(
            conn,
            &format!(
                "INSERT INTO app_logs \
                 (timestamp, level, category, action, detail, execution_id, value_sent, \
                  value_received, duration_ms, success, error_message) \
                 VALUES ({}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {})",
                now,
                sql_text(level),
                sql_text(category),
                sql_text(action),
                sql_opt(detail),
                execution_id.map(|v| v.to_string()).unwrap_or_else(|| "NULL".to_string()),
                sql_opt(value_sent),
                sql_opt(value_received),
                duration_ms.map(|v| v.to_string()).unwrap_or_else(|| "NULL".to_string()),
                sql_bool(success),
                sql_opt(error_message)
            ),
        )
    })
}

pub fn logs_list(category: Option<&str>, level: Option<&str>, q: Option<&str>, limit: i64) -> Value {
    let mut where_sql = String::from("WHERE 1 = 1");
    if let Some(c) = category.filter(|s| !s.is_empty()) {
        where_sql.push_str(&format!(" AND category = {}", sql_text(c)));
    }
    if let Some(l) = level.filter(|s| !s.is_empty()) {
        where_sql.push_str(&format!(" AND level = {}", sql_text(l)));
    }
    if let Some(qq) = q.filter(|s| !s.is_empty()) {
        where_sql.push_str(&format!(" AND detail LIKE {}", sql_text(&format!("%{}%", qq))));
    }
    let rows = with_connection(|conn| {
        query_json(
            conn,
            &format!(
                "SELECT TOP ({}) id, timestamp AS ts, level, category AS cat, action, detail, \
                 execution_id, value_sent, value_received, duration_ms, CAST(success AS INT) AS success, \
                 error_message FROM app_logs {} ORDER BY id DESC",
                limit.clamp(1, 1000),
                where_sql
            ),
        )
    })
    .unwrap_or_default();
    Value::Array(rows)
}

/// Rota logs: elimina los más antiguos por fecha y conserva solo los últimos N.
pub fn logs_prune(days: i64, keep: i64) -> Result<Value, String> {
    with_connection(|conn| {
        let cutoff = (chrono::Local::now() - chrono::Duration::days(days.max(1)))
            .format("%Y-%m-%d %H:%M:%S")
            .to_string();
        execute(
            conn,
            &format!("DELETE FROM app_logs WHERE timestamp < {}", sql_text(&cutoff)),
        )?;
        execute(
            conn,
            &format!(
                "DELETE FROM app_logs WHERE id NOT IN \
                 (SELECT TOP ({}) id FROM app_logs ORDER BY id DESC)",
                keep.clamp(100, 1_000_000)
            ),
        )?;
        let remaining = query_one(conn, "SELECT COUNT(*) AS n FROM app_logs")?
            .and_then(|row| row.get("n").and_then(|v| v.as_i64()))
            .unwrap_or(0);
        Ok(json!({ "status": "ok", "remaining": remaining }))
    })
}

// ---------------------------------------------------------------- plantillas

pub fn templates_list() -> Value {
    let rows = with_connection(|conn| {
        query_json(
            conn,
            "SELECT id, name, width_mm AS w, height_mm AS h, is_default \
             FROM label_templates ORDER BY id",
        )
    })
    .unwrap_or_default();
    Value::Array(rows)
}

/// Canvas de la plantilla marcada como default. Las impresiones de prueba
/// usan esta plantilla, no una copia fija del código.
pub fn template_default_canvas() -> Option<String> {
    let row = with_connection(|conn| {
        query_one(
            conn,
            "SELECT canvas_data FROM label_templates WHERE is_default = 1 ORDER BY id LIMIT 1",
        )
    })
    .ok()
    .flatten();
    row.and_then(|value| {
        value
            .get("canvas_data")
            .and_then(|v| v.as_str())
            .map(str::to_string)
    })
}

pub fn template_get(tid: i64) -> Result<Value, String> {
    with_connection(|conn| {
        query_one(
            conn,
            &format!(
                "SELECT id, name, width_mm, height_mm, canvas_data, is_default \
                 FROM label_templates WHERE id = {}",
                tid
            ),
        )?
        .ok_or_else(|| "Plantilla no encontrada".to_string())
    })
}

pub fn template_create(
    name: &str,
    width_mm: i64,
    height_mm: i64,
    canvas_data: &str,
    is_default: bool,
) -> Result<i64, String> {
    let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
    with_transaction(|conn| {
        if is_default {
            execute(conn, "UPDATE label_templates SET is_default = 0")?;
        }
        insert_id(
            conn,
            &format!(
                "INSERT INTO label_templates \
                 (name, width_mm, height_mm, canvas_data, is_default, created_at, updated_at) \
                 VALUES ({}, {}, {}, {}, {}, {}, {})",
                sql_text(name),
                width_mm,
                height_mm,
                sql_text(canvas_data),
                sql_bool(is_default),
                now,
                now
            ),
        )
    })
}

pub fn template_update(
    tid: i64,
    name: &str,
    width_mm: i64,
    height_mm: i64,
    canvas_data: &str,
    is_default: bool,
) -> Result<(), String> {
    let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
    with_transaction(|conn| {
        if is_default {
            execute(
                conn,
                &format!(
                    "UPDATE label_templates SET is_default = 0 WHERE id <> {}",
                    tid
                ),
            )?;
        }
        execute(
            conn,
            &format!(
                "UPDATE label_templates SET name = {}, width_mm = {}, height_mm = {}, \
                 canvas_data = {}, is_default = {}, updated_at = {} WHERE id = {}",
                sql_text(name),
                width_mm,
                height_mm,
                sql_text(canvas_data),
                sql_bool(is_default),
                now,
                tid
            ),
        )?;
        Ok(())
    })
}

pub fn template_delete(tid: i64) -> Result<(), String> {
    with_connection(|conn| {
        execute(
            conn,
            &format!("DELETE FROM label_templates WHERE id = {}", tid),
        )
    })
}

// ---------------------------------------------------------------- tags PLC

pub fn plc_tags_list() -> Value {
    let rows = with_connection(|conn| {
        query_json(
            conn,
            "SELECT id, name, db_number, [offset], data_type, bit, description, unit \
             FROM plc_tags ORDER BY id",
        )
    })
    .unwrap_or_default();
    let mapped = rows
        .into_iter()
        .map(|row| {
            json!({
                "id": row.get("id").cloned().unwrap_or(Value::Null),
                "name": row.get("name").cloned().unwrap_or(Value::Null),
                "db": row.get("db_number").cloned().unwrap_or(Value::Null),
                "offset": row.get("offset").cloned().unwrap_or(Value::Null),
                "type": row.get("data_type").cloned().unwrap_or(Value::Null),
                "bit": row.get("bit").cloned().unwrap_or(Value::Null),
                "description": row.get("description").cloned().unwrap_or(Value::Null),
                "unit": row.get("unit").cloned().unwrap_or(Value::Null),
                "value": Value::Null,
            })
        })
        .collect::<Vec<_>>();
    Value::Array(mapped)
}

pub fn plc_tags_add(
    name: &str,
    db_number: i64,
    offset: i64,
    data_type: &str,
    bit: i64,
) -> Result<i64, String> {
    with_connection(|conn| {
        insert_id(
            conn,
            &format!(
                "INSERT INTO plc_tags (name, db_number, [offset], data_type, bit) \
                 VALUES ({}, {}, {}, {}, {})",
                sql_text(&name.trim().to_uppercase()),
                db_number,
                offset,
                sql_text(&data_type.trim().to_uppercase()),
                bit
            ),
        )
    })
}

pub fn plc_tags_delete(id: i64) -> Result<(), String> {
    with_connection(|conn| execute(conn, &format!("DELETE FROM plc_tags WHERE id = {}", id)))
}

pub fn plc_tag_get(id: i64) -> Result<Value, String> {
    with_connection(|conn| {
        query_one(
            conn,
            &format!(
                "SELECT id, name, db_number, [offset], data_type, bit FROM plc_tags WHERE id = {}",
                id
            ),
        )?
        .ok_or_else(|| "Tag no encontrado".to_string())
    })
}

// ---------------------------------------------------------------- mapeo app <-> PLC/Hipot

struct VariableMappingSeed {
    app_key: &'static str,
    device: &'static str,
    label: &'static str,
    description: &'static str,
    source_type: &'static str,
    plc_address: Option<&'static str>,
    data_type: Option<&'static str>,
    hipot_field: Option<&'static str>,
    direction: &'static str,
    unit: Option<&'static str>,
}

/// Variables confirmadas de la app. El orden define el `id` de siembra.
const VARIABLE_MAPPINGS: &[VariableMappingSeed] = &[
    VariableMappingSeed {
        app_key: "KM2_120",
        device: "PLC",
        label: "KM2 · 120 V",
        description: "Contactor KM2 para la prueba a 120 V",
        source_type: "PLC_Q",
        plc_address: Some("Q0.0"),
        data_type: Some("BOOL"),
        hipot_field: None,
        direction: "WRITE",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "KM1_220",
        device: "PLC",
        label: "KM1 · 220 V",
        description: "Contactor KM1 para la prueba a 220 V",
        source_type: "PLC_Q",
        plc_address: Some("Q0.1"),
        data_type: Some("BOOL"),
        hipot_field: None,
        direction: "WRITE",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "RANGE_20A",
        device: "PLC",
        label: "Rango 0–20 A",
        description: "Selección de rango de corriente 0–20 A",
        source_type: "PLC_Q",
        plc_address: Some("Q0.2"),
        data_type: Some("BOOL"),
        hipot_field: None,
        direction: "WRITE",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "RANGE_1A",
        device: "PLC",
        label: "Rango 0–1 A",
        description: "Selección de rango de corriente 0–1 A",
        source_type: "PLC_Q",
        plc_address: Some("Q0.3"),
        data_type: Some("BOOL"),
        hipot_field: None,
        direction: "WRITE",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "RANGE_10A",
        device: "PLC",
        label: "Rango 0–10 A",
        description: "Selección de rango de corriente 0–10 A",
        source_type: "PLC_Q",
        plc_address: Some("Q0.4"),
        data_type: Some("BOOL"),
        hipot_field: None,
        direction: "WRITE",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "FAN",
        device: "PLC",
        label: "Ventilador",
        description: "Salida del ventilador",
        source_type: "PLC_Q",
        plc_address: Some("Q0.5"),
        data_type: Some("BOOL"),
        hipot_field: None,
        direction: "WRITE",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "LIGHT",
        device: "PLC",
        label: "Luz",
        description: "Salida de iluminación",
        source_type: "PLC_Q",
        plc_address: Some("Q0.6"),
        data_type: Some("BOOL"),
        hipot_field: None,
        direction: "WRITE",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "FRAME",
        device: "PLC",
        label: "Chasis (FRAME)",
        description: "Salida de chasis",
        source_type: "PLC_Q",
        plc_address: Some("Q0.7"),
        data_type: Some("BOOL"),
        hipot_field: None,
        direction: "WRITE",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "DOOR",
        device: "PLC",
        label: "Puerta (DOOR)",
        description: "Salida de puerta",
        source_type: "PLC_Q",
        plc_address: Some("Q1.0"),
        data_type: Some("BOOL"),
        hipot_field: None,
        direction: "WRITE",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "DRAIN",
        device: "PLC",
        label: "Drenaje (DRAIN)",
        description: "Salida de drenaje",
        source_type: "PLC_Q",
        plc_address: Some("Q1.1"),
        data_type: Some("BOOL"),
        hipot_field: None,
        direction: "WRITE",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "HEATERS",
        device: "PLC",
        label: "Calefactores / deshielo",
        description: "Salida de calefactores y deshielo",
        source_type: "PLC_Q",
        plc_address: Some("Q2.0"),
        data_type: Some("BOOL"),
        hipot_field: None,
        direction: "WRITE",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "ESTOP",
        device: "PLC",
        label: "Paro de emergencia",
        description: "Entrada del paro de emergencia",
        source_type: "PLC_I",
        plc_address: Some("I0.0"),
        data_type: Some("BOOL"),
        hipot_field: None,
        direction: "READ",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "KM1_FEEDBACK",
        device: "PLC",
        label: "Retroalimentación KM1",
        description: "Confirmación del contactor KM1",
        source_type: "PLC_I",
        plc_address: Some("I0.1"),
        data_type: Some("BOOL"),
        hipot_field: None,
        direction: "READ",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "KM2_FEEDBACK",
        device: "PLC",
        label: "Retroalimentación KM2",
        description: "Confirmación del contactor KM2",
        source_type: "PLC_I",
        plc_address: Some("I0.2"),
        data_type: Some("BOOL"),
        hipot_field: None,
        direction: "READ",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "IA1",
        device: "PLC",
        label: "IA1 · corriente",
        description: "Entrada analógica IA1 en DB100.DBW8",
        source_type: "PLC_AI",
        plc_address: Some("DB100.DBW8"),
        data_type: Some("INT"),
        hipot_field: None,
        direction: "READ",
        unit: Some("A"),
    },
    VariableMappingSeed {
        app_key: "IA2",
        device: "PLC",
        label: "IA2 · corriente",
        description: "Entrada analógica IA2 en DB100.DBW10",
        source_type: "PLC_AI",
        plc_address: Some("DB100.DBW10"),
        data_type: Some("INT"),
        hipot_field: None,
        direction: "READ",
        unit: Some("A"),
    },
    VariableMappingSeed {
        app_key: "IA3",
        device: "PLC",
        label: "IA3 · corriente",
        description: "Entrada analógica IA3 en DB100.DBW12",
        source_type: "PLC_AI",
        plc_address: Some("DB100.DBW12"),
        data_type: Some("INT"),
        hipot_field: None,
        direction: "READ",
        unit: Some("A"),
    },
    VariableMappingSeed {
        app_key: "IA4",
        device: "PLC",
        label: "IA4 · voltaje",
        description: "Entrada analógica IA4 en DB100.DBW14",
        source_type: "PLC_AI",
        plc_address: Some("DB100.DBW14"),
        data_type: Some("INT"),
        hipot_field: None,
        direction: "READ",
        unit: Some("V"),
    },
    VariableMappingSeed {
        app_key: "HIPOT_CONNECTED",
        device: "HIPOT",
        label: "Hipot conectado",
        description: "Indica si el Hipot está conectado",
        source_type: "HIPOT_FIELD",
        plc_address: None,
        data_type: None,
        hipot_field: Some("connected"),
        direction: "READ",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "HIPOT_PORT",
        device: "HIPOT",
        label: "Puerto Hipot",
        description: "Puerto serie configurado para el Hipot",
        source_type: "CONFIG",
        plc_address: None,
        data_type: None,
        hipot_field: Some("port"),
        direction: "READ",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "HIPOT_BAUD",
        device: "HIPOT",
        label: "Baudios Hipot",
        description: "Velocidad serie configurada para el Hipot",
        source_type: "CONFIG",
        plc_address: None,
        data_type: None,
        hipot_field: Some("baud"),
        direction: "READ",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "HIPOT_STATUS",
        device: "HIPOT",
        label: "Estado Hipot",
        description: "Estado reportado por el Hipot",
        source_type: "HIPOT_FIELD",
        plc_address: None,
        data_type: None,
        hipot_field: Some("status"),
        direction: "READ",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "HIPOT_TYPE",
        device: "HIPOT",
        label: "Tipo de prueba",
        description: "Tipo de prueba en curso en el Hipot",
        source_type: "HIPOT_FIELD",
        plc_address: None,
        data_type: None,
        hipot_field: Some("test_type"),
        direction: "READ",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "HIPOT_STEP",
        device: "HIPOT",
        label: "Paso de prueba",
        description: "Paso actual de la prueba del Hipot",
        source_type: "HIPOT_FIELD",
        plc_address: None,
        data_type: None,
        hipot_field: Some("step"),
        direction: "READ",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "HIPOT_VOLTAGE",
        device: "HIPOT",
        label: "Voltaje Hipot",
        description: "Voltaje aplicado por el Hipot",
        source_type: "HIPOT_FIELD",
        plc_address: None,
        data_type: None,
        hipot_field: Some("voltage"),
        direction: "READ",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "HIPOT_CURRENT",
        device: "HIPOT",
        label: "Corriente Hipot",
        description: "Corriente medida por el Hipot",
        source_type: "HIPOT_FIELD",
        plc_address: None,
        data_type: None,
        hipot_field: Some("current"),
        direction: "READ",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "HIPOT_DURATION",
        device: "HIPOT",
        label: "Duración Hipot",
        description: "Duración de la prueba del Hipot",
        source_type: "HIPOT_FIELD",
        plc_address: None,
        data_type: None,
        hipot_field: Some("duration"),
        direction: "READ",
        unit: None,
    },
    VariableMappingSeed {
        app_key: "HIPOT_PASS",
        device: "HIPOT",
        label: "Resultado PASS",
        description: "Resultado de la prueba del Hipot",
        source_type: "HIPOT_FIELD",
        plc_address: None,
        data_type: None,
        hipot_field: Some("pass"),
        direction: "READ",
        unit: None,
    },
];

/// Inserta los mapeos faltantes por `app_key`. Nunca sobrescribe ediciones.
pub fn variable_mappings_seed() -> Result<(), String> {
    with_transaction(|conn| {
        for m in VARIABLE_MAPPINGS {
            execute(
                conn,
                &format!(
                    "IF NOT EXISTS (SELECT 1 FROM variable_mappings WHERE app_key = {key}) \
                     INSERT INTO variable_mappings \
                     (app_key, device, label, description, required, source_type, plc_address, \
                      data_type, hipot_field, direction, unit, enabled) \
                     VALUES ({key}, {device}, {label}, {description}, 1, {source_type}, \
                             {plc_address}, {data_type}, {hipot_field}, {direction}, {unit}, 1)",
                    key = sql_text(m.app_key),
                    device = sql_text(m.device),
                    label = sql_text(m.label),
                    description = sql_text(m.description),
                    source_type = sql_text(m.source_type),
                    plc_address = sql_opt(m.plc_address),
                    data_type = sql_opt(m.data_type),
                    hipot_field = sql_opt(m.hipot_field),
                    direction = sql_text(m.direction),
                    unit = sql_opt(m.unit),
                ),
            )?;
        }
        Ok(())
    })
}

pub fn variable_mappings_list() -> Value {
    let rows = with_connection(|conn| {
        query_json(
            conn,
            "SELECT id, app_key, device, label, description, required, source_type, \
             plc_address, data_type, hipot_field, direction, unit, enabled, updated_at, updated_by \
             FROM variable_mappings ORDER BY id",
        )
    })
    .unwrap_or_default();
    Value::Array(rows)
}

/// Actualiza los mapeos existentes por `app_key`. Los campos ausentes en un
/// elemento conservan el valor guardado.
pub fn variable_mappings_save(items: &Value, user: &str) -> Result<(), String> {
    let items = items
        .get("items")
        .unwrap_or(items)
        .as_array()
        .ok_or_else(|| "Los mapeos deben ser un arreglo".to_string())?;
    if items.is_empty() {
        return Ok(());
    }
    let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
    let actor = user.trim();
    let actor = if actor.is_empty() { "ADMIN" } else { actor };
    let actor = sql_text(actor);

    with_transaction(|conn| {
        for item in items {
            let app_key = item
                .get("app_key")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|v| !v.is_empty())
                .ok_or_else(|| "Cada mapeo necesita app_key".to_string())?;
            let existing = query_one(
                conn,
                &format!(
                    "SELECT * FROM variable_mappings WHERE app_key = {}",
                    sql_text(app_key)
                ),
            )?
            .ok_or_else(|| format!("Mapeo desconocido: {}", app_key))?;

            let text_of = |field: &str| -> String {
                match item.get(field) {
                    Some(value) => value.as_str().unwrap_or("").trim().to_string(),
                    None => existing
                        .get(field)
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .trim()
                        .to_string(),
                }
            };
            let opt = |value: String| if value.is_empty() { None } else { Some(value) };
            let flag = |field: &str, default: bool| -> bool {
                match item.get(field) {
                    Some(value) => value
                        .as_bool()
                        .or_else(|| value.as_i64().map(|n| n != 0))
                        .unwrap_or(default),
                    None => existing
                        .get(field)
                        .and_then(|v| v.as_bool())
                        .unwrap_or(default),
                }
            };

            let device = text_of("device");
            let device = if device.is_empty() {
                existing
                    .get("device")
                    .and_then(|v| v.as_str())
                    .unwrap_or("PLC")
                    .to_string()
            } else {
                device
            };
            let plc_address = opt(text_of("plc_address"));
            let data_type = opt(text_of("data_type"));
            let hipot_field = opt(text_of("hipot_field"));
            let unit = opt(text_of("unit"));

            execute(
                conn,
                &format!(
                    "UPDATE variable_mappings SET device = {device}, label = {label}, \
                     description = {description}, required = {required}, source_type = {source_type}, \
                     plc_address = {plc_address}, data_type = {data_type}, hipot_field = {hipot_field}, \
                     direction = {direction}, unit = {unit}, enabled = {enabled}, \
                     updated_at = {now}, updated_by = {actor} WHERE app_key = {key}",
                    device = sql_text(&device),
                    label = sql_opt(opt(text_of("label")).as_deref()),
                    description = sql_opt(opt(text_of("description")).as_deref()),
                    required = sql_bool(flag("required", true)),
                    source_type = sql_opt(opt(text_of("source_type")).as_deref()),
                    plc_address = sql_opt(plc_address.as_deref()),
                    data_type = sql_opt(data_type.as_deref()),
                    hipot_field = sql_opt(hipot_field.as_deref()),
                    direction = sql_opt(opt(text_of("direction")).as_deref()),
                    unit = sql_opt(unit.as_deref()),
                    enabled = sql_bool(flag("enabled", true)),
                    now = now,
                    actor = actor,
                    key = sql_text(app_key),
                ),
            )?;
        }
        Ok(())
    })
}

// ---------------------------------------------------------------- barcode

pub fn barcode_scan(
    code: &str,
    barcode_type: &str,
    scan_order: i64,
    execution_id: Option<i64>,
) -> Result<Value, String> {
    let normalized = code.trim().to_uppercase();
    if normalized.is_empty() {
        return Err("Código vacío".to_string());
    }
    let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
    with_connection(|conn| {
        execute(
            conn,
            &format!(
                "INSERT INTO barcode_logs (code, barcode_type, scan_order, execution_id, scanned_at) \
                 VALUES ({}, {}, {}, {}, {})",
                sql_text(&normalized),
                sql_text(barcode_type),
                scan_order,
                execution_id.map(|v| v.to_string()).unwrap_or_else(|| "NULL".to_string()),
                now
            ),
        )
    })?;
    let _ = log_add(
        "INFO",
        "BARCODE",
        &format!("scan_{}", barcode_type),
        Some(&format!("Crudo: '{}' -> Normalizado: '{}'", code, normalized)),
        execution_id,
        None,
        Some(&normalized),
        None,
        true,
        None,
    );
    Ok(json!({
        "status": "scanned",
        "raw": code,
        "code": normalized,
        "barcode_type": barcode_type,
        "scan_order": scan_order,
    }))
}

// ---------------------------------------------------------------- historial

pub fn history_list(
    model: Option<&str>,
    serial: Option<&str>,
    start: Option<&str>,
    end: Option<&str>,
    limit: i64,
) -> Value {
    let mut where_sql = String::from("WHERE 1 = 1");
    if let Some(s) = serial.filter(|s| !s.trim().is_empty()) {
        where_sql.push_str(&format!(
            " AND e.serial_number LIKE {}",
            sql_text(&format!("%{}%", s.trim().to_uppercase()))
        ));
    }
    if let Some(m) = model.filter(|s| !s.trim().is_empty()) {
        where_sql.push_str(&format!(
            " AND r.model LIKE {}",
            sql_text(&format!("%{}%", m.trim().to_uppercase()))
        ));
    }
    if let Some(s) = start.filter(|s| !s.trim().is_empty()) {
        where_sql.push_str(&format!(" AND e.created_at >= {}", sql_text(s)));
    }
    if let Some(e) = end.filter(|s| !s.trim().is_empty()) {
        if let Ok(day) = chrono::NaiveDate::parse_from_str(e, "%Y-%m-%d") {
            if let Some(next) = day.succ_opt() {
                where_sql.push_str(&format!(
                    " AND e.created_at < {}",
                    sql_text(&next.format("%Y-%m-%d").to_string())
                ));
            }
        }
    }
    let rows = with_connection(|conn| {
        query_json(
            conn,
            &format!(
                "SELECT TOP ({}) e.id, e.recipe_id, COALESCE(r.model, '-') AS recipe_model, \
                 COALESCE(e.serial_number, '-') AS serial, COALESCE(b.batch_number, '-') AS batch, \
                 e.plc_pass_fail AS plc, e.hipot_pass_fail AS hipot, \
                 COALESCE(e.final_status, '-') AS final, e.created_at AS created, \
                 e.total_duration \
                 FROM executions e \
                 LEFT JOIN recipes r ON r.id = e.recipe_id \
                 LEFT JOIN batches b ON b.id = e.batch_id \
                 {} ORDER BY e.id DESC",
                limit.clamp(1, 5000),
                where_sql
            ),
        )
    })
    .unwrap_or_default();
    let good = rows
        .iter()
        .filter(|r| r.get("final").and_then(|v| v.as_str()) == Some("GOOD"))
        .count();
    let bad = rows
        .iter()
        .filter(|r| r.get("final").and_then(|v| v.as_str()) == Some("BAD"))
        .count();
    json!({ "rows": rows, "total": rows.len(), "good": good, "bad": bad })
}

// ---------------------------------------------------------------- sync / import-export

pub fn sync_log_list(limit: i64) -> Value {
    let rows = with_connection(|conn| {
        query_json(
            conn,
            &format!(
                "SELECT TOP ({}) id, direction AS dir, table_name AS [table], \
                 records_synced AS n, status, error_message AS err \
                 FROM sync_log ORDER BY id DESC",
                limit.clamp(1, 500)
            ),
        )
    })
    .unwrap_or_default();
    Value::Array(rows)
}

pub fn import_export_log_list(limit: i64) -> Value {
    let rows = with_connection(|conn| {
        query_json(
            conn,
            &format!(
                "SELECT TOP ({}) id, operation_type AS op, mode, data_summary AS summary, \
                 status, performed_at AS at FROM import_export_logs ORDER BY id DESC",
                limit.clamp(1, 500)
            ),
        )
    })
    .unwrap_or_default();
    Value::Array(rows)
}

pub fn label_data(eid: i64) -> Value {
    let row = with_connection(|conn| {
        query_one(
            conn,
            &format!(
                "SELECT e.serial_number, e.final_status, COALESCE(r.model, '') AS model, \
                 COALESCE(b.batch_number, '') AS batch, e.created_at \
                 FROM executions e \
                 LEFT JOIN recipes r ON r.id = e.recipe_id \
                 LEFT JOIN batches b ON b.id = e.batch_id \
                 WHERE e.id = {}",
                eid
            ),
        )
    })
    .unwrap_or(None)
    .unwrap_or(Value::Null);
    row
}

// ---------------------------------------------------------------- sync local -> remoto

// `users`, `configurations` y `label_templates` no se sincronizan: no tienen
// una estrategia de conflicto segura (credenciales, secretos y plantillas
// locales se pisarían entre estaciones). Sincronizar solo datos operativos.
const SYNC_TABLES: &[(&str, bool)] = &[
    ("recipes", false),
    ("recipe_components", false),
    ("recipe_totals", false),
    ("operators", false),
    ("batches", false),
    ("executions", true),
    ("plc_readings", false),
    ("hipot_results", false),
    ("barcode_logs", false),
    ("label_prints", false),
    ("plc_tags", false),
];

pub fn sync_pending(remote_conn_str: &str) -> Result<Value, String> {
    use odbc_api::{ConnectionOptions, Environment};

    let local_cfg = crate::db::odbc_local::config();
    if local_cfg.use_sqlite {
        return Err("La BD local está en SQLite; configura SQL Express para sincronizar.".to_string());
    }

    let env = Environment::new().map_err(|e| format!("ODBC: {}", e))?;
    let mut local = env
        .connect_with_connection_string(&local_cfg.connection_string(), ConnectionOptions::default())
        .map_err(|e| format!("Conexión local SQL Express: {}", e))?;
    let mut remote = env
        .connect_with_connection_string(remote_conn_str, ConnectionOptions::default())
        .map_err(|e| format!("Conexión remota: {}", e))?;

    let mut report = Map::new();
    for (table, pending_only) in SYNC_TABLES {
        let started = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        match sync_table(&mut local, &mut remote, table, *pending_only) {
            Ok(count) => {
                report.insert((*table).to_string(), json!(count));
                let _ = log_sync(&mut local, table, count, "success", None, &started);
            }
            Err(e) => {
                report.insert((*table).to_string(), json!({ "error": e }));
                let _ = log_sync(&mut local, table, 0, "error", Some(&e), &started);
            }
        }
    }

    Ok(json!({ "status": "ok", "tables": report }))
}

fn sync_table(
    local: &mut odbc_api::Connection<'_>,
    remote: &mut odbc_api::Connection<'_>,
    table: &str,
    pending_only: bool,
) -> Result<i64, String> {
    let filter = if pending_only {
        " WHERE synced_to_remote = 0 OR synced_to_remote IS NULL"
    } else {
        ""
    };
    let rows = query_json(local, &format!("SELECT * FROM [{}]{}", table, filter))?;
    if rows.is_empty() {
        return Ok(0);
    }
    // Solo marcar como sincronizadas las filas incluidas en este SELECT. Las
    // que se inserten mientras corre el sync quedan pendientes para la próxima.
    let max_synced_id = rows
        .iter()
        .filter_map(|row| row.get("id").and_then(|v| v.as_i64()))
        .max()
        .unwrap_or(0);

    execute(remote, &format!("SET IDENTITY_INSERT [{}] ON", table))?;
    let mut count = 0i64;
    for row in &rows {
        let id = row.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
        let Some(obj) = row.as_object() else {
            continue;
        };
        let columns = obj
            .keys()
            .map(|k| format!("[{}]", k))
            .collect::<Vec<_>>()
            .join(", ");
        let values = obj
            .values()
            .map(json_to_sql)
            .collect::<Vec<_>>()
            .join(", ");
        let updates = obj
            .iter()
            .filter(|(key, _)| key.as_str() != "id")
            .map(|(key, value)| format!("[{}] = {}", key, json_to_sql(value)))
            .collect::<Vec<_>>()
            .join(", ");
        if columns.is_empty() {
            continue;
        }
        let sql = if updates.is_empty() {
            format!(
                "IF NOT EXISTS (SELECT 1 FROM [{}] WHERE id = {}) \
                 INSERT INTO [{}] ({}) VALUES ({})",
                table, id, table, columns, values
            )
        } else {
            format!(
                "IF EXISTS (SELECT 1 FROM [{}] WHERE id = {}) \
                 UPDATE [{}] SET {} WHERE id = {} \
                 ELSE INSERT INTO [{}] ({}) VALUES ({})",
                table, id, table, updates, id, table, columns, values
            )
        };
        execute(remote, &sql)?;
        count += 1;
    }
    execute(remote, &format!("SET IDENTITY_INSERT [{}] OFF", table))?;

    if pending_only {
        let now = sql_text(&chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
        execute(
            local,
            &format!(
                "UPDATE [{}] SET synced_to_remote = 1, synced_at = {} \
                 WHERE id <= {} AND (synced_to_remote = 0 OR synced_to_remote IS NULL)",
                table, now, max_synced_id
            ),
        )?;
    }
    Ok(count)
}

fn log_sync(
    local: &mut odbc_api::Connection<'_>,
    table: &str,
    count: i64,
    status: &str,
    error: Option<&str>,
    started: &str,
) -> Result<(), String> {
    let completed = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    execute(
        local,
        &format!(
            "INSERT INTO sync_log \
             (direction, table_name, records_synced, status, error_message, started_at, completed_at) \
             VALUES ('local_to_remote', {}, {}, {}, {}, {}, {})",
            sql_text(table),
            count,
            sql_text(status),
            sql_opt(error),
            sql_text(started),
            sql_text(&completed)
        ),
    )
}

fn json_to_sql(value: &Value) -> String {
    match value {
        Value::Null => "NULL".to_string(),
        Value::Bool(b) => sql_bool(*b).to_string(),
        Value::Number(n) => n.to_string(),
        Value::String(s) => sql_text(s),
        other => sql_text(&other.to_string()),
    }
}
