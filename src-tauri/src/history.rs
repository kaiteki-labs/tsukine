//! What was played, kept only on this PC.
use serde::{Deserialize, Serialize};
use std::{fs, io::Write, path::{Path, PathBuf}, time::{SystemTime, UNIX_EPOCH}};
use tauri::{AppHandle, Emitter, Manager};

const KEEP: usize = 500;

#[derive(Serialize, Deserialize)]
pub struct Entry { at: u64, title: String, artist: String, url: String }

fn file(data: &Path) -> PathBuf {
    data.join("config/history.jsonl")
}

fn read(data: &Path) -> Vec<Entry> {
    fs::read_to_string(file(data)).unwrap_or_default().lines().filter_map(|l| serde_json::from_str(l).ok()).collect()
}

pub fn add(data: &Path, title: &str, artist: &str, url: &str) {
    let at = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let entry = Entry { at, title: title.into(), artist: artist.into(), url: url.into() };
    let _ = fs::create_dir_all(data.join("config"));
    let (Ok(line), Ok(mut log)) = (serde_json::to_string(&entry), fs::OpenOptions::new().create(true).append(true).open(file(data))) else { return };
    let _ = writeln!(log, "{line}");
    // Trim now and then, not on every song.
    let all = read(data);
    if all.len() > KEEP + 100 {
        let kept: String = all[all.len() - KEEP..].iter().filter_map(|e| serde_json::to_string(e).ok()).map(|l| l + "\n").collect();
        let _ = fs::write(file(data), kept);
    }
}

#[tauri::command]
pub fn history(app: AppHandle) -> Result<Vec<Entry>, String> {
    let mut all = read(&crate::data_dir(&app)?);
    all.reverse();
    Ok(all)
}

#[tauri::command]
pub fn clear_history(app: AppHandle) -> Result<(), String> {
    match fs::remove_file(file(&crate::data_dir(&app)?)) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

/// Plays a history entry again, on the service it came from.
#[tauri::command]
pub async fn play_again(app: AppHandle, url: String) -> Result<(), String> {
    let service = if url.starts_with("https://music.youtube.com/") {
        "ytmusic"
    } else if url.starts_with("https://open.spotify.com/") {
        "spotify"
    } else if url.starts_with("https://www.deezer.com/") {
        "deezer"
    } else {
        return Err("This song has no link".into());
    };
    let script = format!("location.href = {}", serde_json::to_string(&url).map_err(|e| e.to_string())?);
    app.emit_to("main", "menu", service).map_err(|e| e.to_string())?;
    // The player may still be starting if this service hasn't been opened yet.
    std::thread::spawn(move || {
        for _ in 0..50 {
            std::thread::sleep(std::time::Duration::from_millis(200));
            if let Some(web) = app.get_webview(service) {
                let _ = web.eval(&script);
                return;
            }
        }
    });
    Ok(())
}
