//! Motor de secuencia eléctrica en la PC sobre el PLC puente DB100.
//!
//! El PLC solo copia E/S. Toda la secuencia, rangos, tiempos y evaluación
//! se ejecutan aquí. Las analógicas usan la calibración de dos puntos y las
//! salidas se resuelven contra el mapa configurable de salidas.

use crate::calibration::{AnalogCalibration, CHANNEL_NAMES};
use crate::logic_flow::{ComponentStep, LogicFlow};
use crate::output_map::OutputMap;
use crate::plc::{self, PlcClient};
use crate::runtime;
use serde_json::{json, Value};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

/// Ciclo de supervisión de la PC: el paro y las condiciones se revisan cada
/// 100 ms durante las esperas de la secuencia.
pub const CONTROL_PERIOD_MS: u64 = 100;

#[derive(Clone, Debug)]
pub struct SequenceOptions {
    pub voltage: f64,
    pub test_time: f64,
    pub estop_nc: bool,
    pub calibration: AnalogCalibration,
    pub output_map: OutputMap,
    pub logic: LogicFlow,
}

#[derive(Clone, Debug)]
pub struct SequenceResult {
    pub pass: bool,
    pub values: Value,
    pub readings: Value,
    pub errors: Vec<String>,
}

struct ComponentResult {
    name: String,
    value: f64,
    raw: u16,
    min: f64,
    max: f64,
    pass: bool,
    range: &'static str,
}

fn component_output(name: &str) -> Option<&'static str> {
    match name {
        "FAN" => Some("FAN"),
        "DOOR" => Some("DOOR"),
        "FRAME" => Some("FRAME"),
        "DRAIN" => Some("DRAIN"),
        "DEFROST" => Some("HEATERS"),
        "LIGHT" => Some("LIGHT"),
        _ => None,
    }
}

fn component_time_seconds(step: &ComponentStep, logic: &LogicFlow, recipe_time: f64) -> f64 {
    if step.test_time_ms > 0 {
        step.test_time_ms as f64 / 1000.0
    } else if logic.default_test_time_ms > 0 {
        logic.default_test_time_ms as f64 / 1000.0
    } else if recipe_time > 0.0 {
        recipe_time
    } else {
        10.0
    }
}

fn voltage_in_tolerance(measured: f64, expected: f64, tolerance_pct: f64) -> bool {
    let tolerance = tolerance_pct / 100.0;
    measured >= expected * (1.0 - tolerance) && measured <= expected * (1.0 + tolerance)
}

fn range_for(max_current: f64) -> (&'static str, &'static str, f64) {
    if max_current <= 1.0 {
        ("A", "RANGE_1A", 1.0)
    } else if max_current <= 10.0 {
        ("B", "RANGE_10A", 10.0)
    } else {
        ("C", "RANGE_20A", 20.0)
    }
}

fn required_channels(components: &Value) -> Vec<&'static str> {
    let mut needed = [false; 4];
    needed[3] = true; // IA4: voltaje de línea.
    if let Some(arr) = components.as_array() {
        for comp in arr {
            if !comp.get("enabled").and_then(|v| v.as_bool()).unwrap_or(true) {
                continue;
            }
            let max = comp.get("max").and_then(|v| v.as_f64()).unwrap_or(0.0);
            match range_for(max).0 {
                "A" => needed[0] = true,
                "B" => needed[1] = true,
                _ => needed[2] = true,
            }
        }
    }
    CHANNEL_NAMES
        .iter()
        .enumerate()
        .filter_map(|(i, name)| if needed[i] { Some(*name) } else { None })
        .collect()
}

fn missing_calibrations(cal: &AnalogCalibration, components: &Value) -> Vec<String> {
    required_channels(components)
        .into_iter()
        .filter(|name| {
            !cal.get(name)
                .map(|ch| ch.is_valid())
                .unwrap_or(false)
        })
        .map(str::to_string)
        .collect()
}

fn output_off_all(client: &mut PlcClient, map: &OutputMap) -> Result<(), String> {
    let mut addresses = map.all_addresses();
    addresses.extend(OutputMap::defaults().all_addresses());
    addresses.sort();
    addresses.dedup();
    let values: Vec<(&str, bool)> = addresses.iter().map(|q| (q.as_str(), false)).collect();
    plc::write_bridge_outputs(client, &values)
}

/// Direcciones que se apagan antes de medir un dispositivo: todas menos los
/// contactores de voltaje, que deben seguir energizados para alimentar la
/// unidad bajo prueba.
fn device_addresses_to_off(map: &OutputMap) -> Vec<String> {
    let mut keep: Vec<String> = Vec::new();
    for key in ["KM1_220", "KM2_120"] {
        if let Ok(q) = map.q(key) {
            keep.push(q.to_string());
        }
    }
    let mut addresses = map.all_addresses();
    addresses.extend(OutputMap::defaults().all_addresses());
    addresses.retain(|q| !keep.iter().any(|k| k == q));
    addresses.sort();
    addresses.dedup();
    addresses
}

/// Apaga todas las salidas de dispositivos y rangos antes de medir.
///
/// El contactor de voltaje queda intacto: sin él la unidad bajo prueba se
/// quedaría sin alimentación y la medición no sería válida.
fn output_off_devices(client: &mut PlcClient, map: &OutputMap) -> Result<(), String> {
    let addresses = device_addresses_to_off(map);
    if addresses.is_empty() {
        return Ok(());
    }
    let values: Vec<(&str, bool)> = addresses.iter().map(|q| (q.as_str(), false)).collect();
    plc::write_bridge_outputs(client, &values)
}

/// Registra un fallo de seguridad sin interrumpir la secuencia. Se usa cuando
/// ya no hay nada que recuperar (por ejemplo el apagado final).
fn log_safety_error(step: &str, error: &str) {
    eprintln!("[pc_engine] {}: {}", step, error);
    let _ = crate::db::repo::log_add(
        "WARN",
        "PLC",
        "sequence_outputs",
        Some(&format!("{}: {}", step, error)),
        None,
        None,
        None,
        None,
        false,
        Some(error),
    );
}

/// Registra los avisos de escritura Q: DB100 quedó escrito pero la salida
/// física no aceptó el cambio.
fn log_write_warnings(step: &str, warnings: Vec<String>) {
    for warning in warnings {
        eprintln!("[pc_engine] {}: {}", step, warning);
        let _ = crate::db::repo::log_add(
            "WARN",
            "PLC",
            "sequence_outputs",
            Some(&format!("{}: {}", step, warning)),
            None,
            None,
            None,
            None,
            false,
            Some(&warning),
        );
    }
}

/// Aborto del operador o paro activo. Se consulta después de cada espera y
/// justo antes de energizar cualquier componente.
fn check_abort(client: &mut PlcClient, nc: bool) -> Result<(), String> {
    if runtime::is_estop() {
        return Err("Paro de emergencia activo".to_string());
    }
    if runtime::is_requested() {
        return Err("Prueba abortada por el operador".to_string());
    }
    if estop_active(client, nc)? {
        runtime::set_estop(true);
        return Err("Paro de emergencia activo".to_string());
    }
    Ok(())
}

fn emit_logic(app: &AppHandle, step: &str, label: &str, status: &str, extra: Value) {
    let mut payload = json!({
        "step": step,
        "label": label,
        "status": status,
    });
    if let (Some(dst), Some(src)) = (payload.as_object_mut(), extra.as_object()) {
        for (key, value) in src {
            dst.insert(key.clone(), value.clone());
        }
    }
    let _ = app.emit("logic-state", payload);
}

fn read_bridge(client: &mut PlcClient) -> Result<Value, String> {
    plc::read_bridge(client)
}

fn estop_active(client: &mut PlcClient, nc: bool) -> Result<bool, String> {
    let v = read_bridge(client)?;
    let raw = v.get("estop").and_then(|x| x.as_bool()).unwrap_or(false);
    Ok(if nc { !raw } else { raw })
}

fn sleep_with_estop(client: &mut PlcClient, total: Duration, nc: bool) -> Result<(), String> {
    let start = Instant::now();
    while start.elapsed() < total {
        if runtime::is_requested() {
            return Err("Prueba abortada por el operador".to_string());
        }
        if estop_active(client, nc)? {
            runtime::set_estop(true);
            return Err("Paro de emergencia activo".to_string());
        }
        let remaining = total.saturating_sub(start.elapsed());
        std::thread::sleep(remaining.min(Duration::from_millis(CONTROL_PERIOD_MS)));
    }
    Ok(())
}

fn read_analog(client: &mut PlcClient, channel: &str) -> Result<u16, String> {
    let v = read_bridge(client)?;
    v.get("raw_analog")
        .and_then(|a| a.as_array())
        .and_then(|a| match channel {
            "IA1" => a.first(),
            "IA2" => a.get(1),
            "IA3" => a.get(2),
            "IA4" => a.get(3),
            _ => None,
        })
        .and_then(|x| x.as_u64())
        .map(|x| x as u16)
        .ok_or_else(|| format!("No se pudo leer {}", channel))
}

/// Ejecuta la secuencia eléctrica. El Hipot ya debe haber pasado.
pub fn run_electrical(
    app: &AppHandle,
    client: &mut PlcClient,
    components: &Value,
    opts: &SequenceOptions,
) -> Result<SequenceResult, String> {
    let result = run_electrical_inner(app, client, components, opts);
    // Salida segura garantizada en éxito, error, aborto o timeout.
    if let Err(e) = output_off_all(client, &opts.output_map) {
        log_safety_error("apagado final", &e);
    }
    result
}

fn run_electrical_inner(
    app: &AppHandle,
    client: &mut PlcClient,
    components: &Value,
    opts: &SequenceOptions,
) -> Result<SequenceResult, String> {
    if runtime::is_requested() {
        return Err("Prueba abortada por el operador".to_string());
    }
    let mut errors: Vec<String> = Vec::new();
    let mut component_results: Vec<ComponentResult> = Vec::new();

    emit_logic(app, "PREPARACION", "Preparar salidas", "running", json!({}));
    if let Err(e) = opts.output_map.validate() {
        emit_logic(
            app,
            "PREPARACION",
            "Preparar salidas",
            "fail",
            json!({ "message": format!("Mapa de salidas inválido: {}", e) }),
        );
        return Err(format!("Mapa de salidas inválido: {}", e));
    }
    if let Err(e) = opts.logic.validate() {
        emit_logic(
            app,
            "PREPARACION",
            "Preparar salidas",
            "fail",
            json!({ "message": format!("Flujo de lógica inválido: {}", e) }),
        );
        return Err(format!("Flujo de lógica inválido: {}", e));
    }

    output_off_all(client, &opts.output_map)
        .map_err(|e| format!("No se pudieron apagar las salidas al iniciar: {}", e))?;
    if estop_active(client, opts.estop_nc)? {
        runtime::set_estop(true);
        if let Err(e) = output_off_all(client, &opts.output_map) {
            log_safety_error("apagado por paro", &e);
        }
        emit_logic(
            app,
            "PARO",
            "Verificar paro",
            "fail",
            json!({ "message": "Paro de emergencia activo" }),
        );
        return Err("Paro de emergencia activo antes de iniciar la secuencia".to_string());
    }
    emit_logic(app, "PARO", "Verificar paro", "ok", json!({}));

    let missing = missing_calibrations(&opts.calibration, components);
    if !missing.is_empty() {
        emit_logic(
            app,
            "CALIBRACION",
            "Verificar calibración",
            "fail",
            json!({ "missing": missing }),
        );
        return Err(format!(
            "Canales sin calibrar: {}. Configure Configuración → Calibración antes de iniciar.",
            missing.join(", ")
        ));
    }
    emit_logic(app, "CALIBRACION", "Verificar calibración", "ok", json!({}));

    // Selección de voltaje. El PLC antiguo usaba KM2=120 y KM1=220.
    let use_120 = opts.voltage < 150.0;
    let km2 = opts.output_map.q("KM2_120")?;
    let km1 = opts.output_map.q("KM1_220")?;
    check_abort(client, opts.estop_nc)?;
    let voltage_writes = plc::interlocked_writes(
        &opts.output_map,
        &[("KM2_120", use_120), ("KM1_220", !use_120)],
    )
    .map_err(|e| format!("Interlock de voltaje: {}", e))?;
    let voltage_refs: Vec<(&str, bool)> = voltage_writes
        .iter()
        .map(|(q, value)| (q.as_str(), *value))
        .collect();
    log_write_warnings(
        "seleccionar voltaje",
        plc::write_bridge_outputs_checked(client, &voltage_refs)?,
    );
    let expected_voltage = opts.voltage;
    emit_logic(
        app,
        "VOLTAJE",
        "Seleccionar voltaje",
        "ok",
        json!({
            "expected": expected_voltage,
            "outputs": [if use_120 { km2 } else { km1 }],
        }),
    );

    // Estabilización de voltaje: valor publicado por el editor de lógica.
    let stabilize_ms = opts.logic.stabilize_ms;
    emit_logic(
        app,
        "ESTABILIZAR",
        "Estabilizar voltaje",
        "running",
        json!({ "duration_ms": stabilize_ms }),
    );
    sleep_with_estop(client, Duration::from_millis(stabilize_ms), opts.estop_nc)?;
    check_abort(client, opts.estop_nc)?;
    let v_raw = read_analog(client, "IA4")?;
    let measured_voltage = opts
        .calibration
        .to_eng("IA4", v_raw)
        .ok_or_else(|| "Canal IA4 sin calibración válida".to_string())?;
    let voltage_ok = voltage_in_tolerance(
        measured_voltage,
        expected_voltage,
        opts.logic.voltage_tolerance_pct,
    );
    emit_logic(
        app,
        "MEDIR_VOLTAJE",
        "Medir voltaje",
        if voltage_ok { "ok" } else { "fail" },
        json!({
            "value": measured_voltage,
            "expected": expected_voltage,
            "raw": v_raw,
            "pass": voltage_ok,
        }),
    );

    if !voltage_ok {
        let message = format!(
            "Voltaje fuera de rango: {:.1} V (esperado {:.0} V)",
            measured_voltage, expected_voltage
        );
        if let Err(e) = plc::write_bridge_outputs(client, &[(km2, false), (km1, false)]) {
            log_safety_error("apagar voltaje fuera de rango", &e);
        }
        emit_logic(
            app,
            "APAGAR",
            "Apagar salidas",
            "ok",
            json!({ "outputs": [] }),
        );
        emit_logic(
            app,
            "RESULTADO",
            "Resultado de la secuencia",
            "fail",
            json!({
                "pass": false,
                "voltage": measured_voltage,
                "expected": expected_voltage,
                "voltage_ok": false,
                "message": message,
            }),
        );
        return Ok(SequenceResult {
            pass: false,
            values: json!({}),
            readings: json!({
                "voltage": measured_voltage,
                "expected_voltage": expected_voltage,
                "voltage_ok": false,
                "components": [],
            }),
            errors: vec![message],
        });
    }

    let recipe_components = components.as_array().cloned().unwrap_or_default();
    for step in &opts.logic.components {
        if !step.enabled {
            continue;
        }
        let Some(comp) = recipe_components.iter().find(|comp| {
            comp.get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .eq_ignore_ascii_case(&step.name)
        }) else {
            continue;
        };
        if !comp.get("enabled").and_then(|v| v.as_bool()).unwrap_or(true) {
            continue;
        }
        let name = step.name.clone();
        let Some(output_key) = component_output(&name) else {
            errors.push(format!("Componente sin salida configurada: {}", name));
            continue;
        };
        let min = comp.get("min").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let max = comp.get("max").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let (range, range_key, _full_scale) = range_for(max);
        let range_output = opts.output_map.q(range_key)?;
        let output_q = opts.output_map.q(output_key)?;
        let channel = match range {
            "A" => "IA1",
            "B" => "IA2",
            _ => "IA3",
        };

        emit_logic(
            app,
            "COMPONENTE",
            "Seleccionar componente",
            "running",
            json!({
                "component": name,
                "max": max,
                "range": range,
                "channel": channel,
            }),
        );

        // Nunca energizar después de un aborto o un paro.
        if let Err(e) = check_abort(client, opts.estop_nc) {
            if let Err(off) = output_off_all(client, &opts.output_map) {
                log_safety_error("apagado tras aborto", &off);
            }
            emit_logic(
                app,
                "PARO",
                "Verificar paro",
                "fail",
                json!({ "message": e, "component": name }),
            );
            return Err(e);
        }

        // Antes de medir cualquier dispositivo: apagar todas las salidas de
        // dispositivos y rangos. Si no se puede confirmar el apagado, no se
        // energiza nada.
        if let Err(e) = output_off_devices(client, &opts.output_map) {
            log_safety_error("apagado previo a la medicion", &e);
            emit_logic(
                app,
                "PARO",
                "Verificar paro",
                "fail",
                json!({ "message": e, "component": name }),
            );
            return Err(format!(
                "No se pudieron apagar las salidas antes de medir {}: {}",
                name, e
            ));
        }

        // Enciende primero el rango y luego la carga; el interlock apaga los
        // rangos contrarios antes de escribir.
        let on_writes = plc::interlocked_writes(
            &opts.output_map,
            &[(range_key, true), (output_key, true)],
        )
        .map_err(|e| format!("Interlock de salidas: {}", e))?;
        let on_refs: Vec<(&str, bool)> = on_writes
            .iter()
            .map(|(q, value)| (q.as_str(), *value))
            .collect();
        log_write_warnings(
            "energizar componente",
            plc::write_bridge_outputs_checked(client, &on_refs)?,
        );
        emit_logic(
            app,
            "ENERGIZAR",
            "Energizar componente",
            "running",
            json!({
                "component": name,
                "range": range,
                "outputs": [range_output, output_q],
            }),
        );

        let test_time = component_time_seconds(step, &opts.logic, opts.test_time);
        emit_logic(
            app,
            "MIDIENDO",
            "Midiendo corriente",
            "running",
            json!({
                "component": name,
                "channel": channel,
                "duration_ms": (test_time * 1000.0) as u64,
            }),
        );
        sleep_with_estop(client, Duration::from_secs_f64(test_time), opts.estop_nc)?;
        // Revisa aborto/paro después de cada espera.
        check_abort(client, opts.estop_nc)?;

        let raw = read_analog(client, channel)?;
        let value = opts
            .calibration
            .to_eng(channel, raw)
            .ok_or_else(|| format!("Canal {} sin calibración válida", channel))?;
        let pass = value >= min && value <= max;
        let mut snapshot = serde_json::Map::new();
        snapshot.insert(name.clone(), json!(value));
        snapshot.insert("active_component".to_string(), json!(name));
        let _ = app.emit("test-values", Value::Object(snapshot));
        emit_logic(
            app,
            "EVALUAR",
            "Evaluar corriente",
            if pass { "ok" } else { "fail" },
            json!({
                "component": name,
                "channel": channel,
                "value": value,
                "raw": raw,
                "min": min,
                "max": max,
                "pass": pass,
            }),
        );

        // Apaga primero la carga y luego el rango.
        let off_writes = plc::interlocked_writes(
            &opts.output_map,
            &[(output_key, false), (range_key, false)],
        )
        .map_err(|e| format!("Interlock de salidas: {}", e))?;
        let off_refs: Vec<(&str, bool)> = off_writes
            .iter()
            .map(|(q, value)| (q.as_str(), *value))
            .collect();
        log_write_warnings(
            "apagar componente",
            plc::write_bridge_outputs_checked(client, &off_refs)?,
        );
        component_results.push(ComponentResult {
            name: name.clone(),
            value,
            raw,
            min,
            max,
            pass,
            range,
        });
        if !pass && opts.logic.stop_on_fail {
            errors.push(format!("{} fuera de rango; secuencia detenida", name));
            break;
        }
    }

    let km_off = plc::interlocked_writes(
        &opts.output_map,
        &[("KM2_120", false), ("KM1_220", false)],
    )
    .map_err(|e| format!("Interlock de voltaje: {}", e))?;
    let km_off_refs: Vec<(&str, bool)> = km_off
        .iter()
        .map(|(q, value)| (q.as_str(), *value))
        .collect();
    log_write_warnings(
        "apagar voltaje",
        plc::write_bridge_outputs_checked(client, &km_off_refs)?,
    );
    emit_logic(
        app,
        "APAGAR",
        "Apagar salidas",
        "ok",
        json!({ "outputs": [] }),
    );

    let mut values = serde_json::Map::new();
    let mut readings = Vec::new();
    for r in &component_results {
        values.insert(r.name.clone(), json!(r.value));
        readings.push(json!({
            "component": r.name,
            "tag": r.name,
            "value": r.value,
            "raw": r.raw,
            "min": r.min,
            "max": r.max,
            "range": r.range,
            "calibrated": true,
            "pass": r.pass,
        }));
    }
    let all_ok = !component_results.is_empty() && component_results.iter().all(|r| r.pass);
    if component_results.is_empty() {
        errors.push("No hay componentes habilitados en la receta".to_string());
    }
    let pass = all_ok && errors.is_empty();
    emit_logic(
        app,
        "RESULTADO",
        "Resultado de la secuencia",
        if pass { "ok" } else { "fail" },
        json!({
            "pass": pass,
            "voltage": measured_voltage,
            "expected": expected_voltage,
            "voltage_ok": voltage_ok,
            "message": errors.join(" | "),
        }),
    );
    Ok(SequenceResult {
        pass,
        values: Value::Object(values),
        readings: json!({
            "voltage": measured_voltage,
            "expected_voltage": expected_voltage,
            "voltage_ok": voltage_ok,
            "components": readings,
        }),
        errors,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::calibration::AnalogCalibration;

    fn components() -> Value {
        json!([
            { "name": "FAN", "enabled": true, "max": 10.0 },
            { "name": "DOOR", "enabled": false, "max": 20.0 },
            { "name": "FRAME", "enabled": true, "max": 0.8 }
        ])
    }

    fn calibrated(channels: Value) -> AnalogCalibration {
        AnalogCalibration::validate_payload(&json!({ "channels": channels })).unwrap()
    }

    #[test]
    fn component_time_precedence() {
        let mut flow = LogicFlow::defaults();
        flow.default_test_time_ms = 5000;
        let step = flow.components[0].clone();
        assert!((component_time_seconds(&step, &flow, 10.0) - 5.0).abs() < 1e-9);

        let mut specific = step.clone();
        specific.test_time_ms = 3000;
        assert!((component_time_seconds(&specific, &flow, 10.0) - 3.0).abs() < 1e-9);

        flow.default_test_time_ms = 0;
        assert!((component_time_seconds(&step, &flow, 10.0) - 10.0).abs() < 1e-9);
        assert!((component_time_seconds(&step, &flow, 0.0) - 10.0).abs() < 1e-9);
    }

    #[test]
    fn voltage_tolerance_uses_configured_percent() {
        assert!(voltage_in_tolerance(120.0, 120.0, 5.0));
        assert!(voltage_in_tolerance(126.0, 120.0, 5.0));
        assert!(!voltage_in_tolerance(127.0, 120.0, 5.0));
        assert!(!voltage_in_tolerance(0.0, 220.0, 5.0));
        assert!(voltage_in_tolerance(210.0, 220.0, 5.0));
        assert!(!voltage_in_tolerance(208.0, 220.0, 5.0));
        assert!(voltage_in_tolerance(126.0, 120.0, 7.0));
    }

    #[test]
    fn selects_ranges_by_max_current() {
        assert_eq!(range_for(1.0), ("A", "RANGE_1A", 1.0));
        assert_eq!(range_for(0.8), ("A", "RANGE_1A", 1.0));
        assert_eq!(range_for(10.0), ("B", "RANGE_10A", 10.0));
        assert_eq!(range_for(20.0), ("C", "RANGE_20A", 20.0));
        assert_eq!(range_for(25.0), ("C", "RANGE_20A", 20.0));
    }

    #[test]
    fn apagado_previo_deja_intacto_el_contactor_de_voltaje() {
        let map = OutputMap::defaults();
        let addresses = device_addresses_to_off(&map);

        // El contactor de voltaje alimenta la unidad bajo prueba: no se apaga.
        assert!(!addresses.iter().any(|q| q == "Q0.0" || q == "Q0.1"));

        // Todas las demás salidas (rangos y cargas) sí se apagan.
        assert!(addresses.iter().any(|q| q == "Q0.2"));
        assert!(addresses.iter().any(|q| q == "Q0.3"));
        assert!(addresses.iter().any(|q| q == "Q0.4"));
        assert!(addresses.iter().any(|q| q == "Q0.5"));
        assert!(addresses.iter().any(|q| q == "Q2.0"));

        // Todas las direcciones a apagar son del mapa configurado.
        let mapped = map.all_addresses();
        for q in &addresses {
            assert!(mapped.contains(q), "dirección fuera del mapa: {}", q);
        }
    }

    #[test]
    fn maps_components_to_logical_outputs() {
        assert_eq!(component_output("FAN"), Some("FAN"));
        assert_eq!(component_output("DEFROST"), Some("HEATERS"));
        assert_eq!(component_output("LIGHT"), Some("LIGHT"));
        assert_eq!(component_output("UNKNOWN"), None);
    }

    #[test]
    fn requires_voltage_and_only_enabled_component_channels() {
        assert_eq!(required_channels(&components()), vec!["IA1", "IA2", "IA4"]);
    }

    #[test]
    fn reports_missing_calibrations_in_channel_order() {
        let missing = missing_calibrations(&AnalogCalibration::defaults(), &components());
        assert_eq!(missing, vec!["IA1", "IA2", "IA4"]);
    }

    #[test]
    fn does_not_report_calibrated_channels_as_missing() {
        let cal = calibrated(json!({
            "IA1": { "enabled": true, "raw_low": 0.0, "eng_low": 0.0, "raw_high": 27648.0, "eng_high": 1.0, "low_set": true, "high_set": true },
            "IA4": { "enabled": true, "raw_low": 0.0, "eng_low": 0.0, "raw_high": 27648.0, "eng_high": 220.0, "low_set": true, "high_set": true }
        }));
        assert_eq!(missing_calibrations(&cal, &components()), vec!["IA2"]);
    }
}
