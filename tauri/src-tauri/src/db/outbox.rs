//! Copia local de cada ciclo para que un fallo de SQL Express no borre evidencia.

use serde_json::Value;
use std::path::PathBuf;

pub fn dir() -> PathBuf {
    let path = crate::db::paths::app_dir().join("outbox");
    let _ = std::fs::create_dir_all(&path);
    path
}

pub fn save(execution_id: i64, payload: &Value) -> Result<PathBuf, String> {
    let stamp = chrono::Local::now().format("%Y%m%d_%H%M%S_%3f");
    let path = dir().join(format!("exec_{}_{}.json", execution_id, stamp));
    let tmp = path.with_extension("json.tmp");
    let text = serde_json::to_string_pretty(payload).map_err(|e| e.to_string())?;
    std::fs::write(&tmp, text).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    Ok(path)
}

pub fn list() -> Value {
    let mut rows = Vec::new();
    if let Ok(entries) = std::fs::read_dir(dir()) {
        for entry in entries.flatten() {
            if entry.path().extension().and_then(|e| e.to_str()) == Some("json") {
                if let Ok(meta) = entry.metadata() {
                    rows.push(serde_json::json!({
                        "name": entry.file_name().to_string_lossy(),
                        "bytes": meta.len(),
                        "modified": meta.modified().ok()
                            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                            .map(|d| d.as_secs()),
                    }));
                }
            }
        }
    }
    rows.sort_by(|a, b| b["modified"].as_u64().cmp(&a["modified"].as_u64()));
    Value::Array(rows)
}
