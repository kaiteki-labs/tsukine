//! Ten-band equalizer settings. The filtering itself happens in the page (plugins.js).
use serde::{Deserialize, Serialize};
use std::{fs, path::Path};
use tauri::{AppHandle, Manager};

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Equalizer { enabled: bool, gains: [f32; 10] }

fn load(data: &Path) -> Equalizer {
    fs::read_to_string(data.join("config/equalizer.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

/// What the page gets: ten gains in decibels, or null when switched off.
pub fn page_value(data: &Path) -> String {
    let eq = load(data);
    if !eq.enabled { return "null".into() }
    serde_json::to_string(&eq.gains).unwrap_or_else(|_| "null".into())
}

#[tauri::command]
pub fn get_equalizer(app: AppHandle) -> Result<Equalizer, String> {
    Ok(load(&crate::data_dir(&app)?))
}

#[tauri::command]
pub fn set_equalizer(app: AppHandle, mut equalizer: Equalizer) -> Result<(), String> {
    for gain in &mut equalizer.gains {
        *gain = if gain.is_finite() { gain.clamp(-12.0, 12.0) } else { 0.0 };
    }
    let data = crate::data_dir(&app)?;
    fs::create_dir_all(data.join("config")).map_err(|e| e.to_string())?;
    let json = serde_json::to_string(&equalizer).map_err(|e| e.to_string())?;
    fs::write(data.join("config/equalizer.json"), json).map_err(|e| e.to_string())?;
    if let Some(web) = app.get_webview("ytmusic") {
        web.eval(&format!("window.tskEq?.({})", page_value(&data))).map_err(|e| e.to_string())?;
    }
    Ok(())
}
