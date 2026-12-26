//! uBlock Origin Lite, downloaded from its author's releases (GPL-3, so it isn't bundled).
use sha2::{Digest, Sha256};
use std::{fs, io::Cursor, path::Path, time::Duration};

const LATEST: &str = "https://api.github.com/repos/uBlockOrigin/uBOL-home/releases/latest";

pub fn installed(data: &Path) -> bool {
    data.join("extensions/ubol/manifest.json").is_file()
}

/// Missing, or old enough that its filter rules should be refreshed.
pub fn stale(data: &Path) -> bool {
    let age = fs::metadata(data.join("extensions/ubol/manifest.json")).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok());
    age.is_none_or(|a| a > Duration::from_secs(7 * 24 * 3600))
}

pub async fn install(data: &Path) -> Result<(), String> {
    let fail = |e: reqwest::Error| format!("Could not download uBlock Origin Lite: {}", e.without_url());
    let http = reqwest::Client::builder().user_agent("Tsukine").timeout(Duration::from_secs(60)).build().map_err(fail)?;
    let get = |url: String| {
        let request = http.get(url);
        async move { request.send().await.and_then(|r| r.error_for_status()).map_err(fail)?.bytes().await.map_err(fail) }
    };
    let release: serde_json::Value = serde_json::from_slice(&get(LATEST.into()).await?).map_err(|e| e.to_string())?;
    let asset = release["assets"].as_array().into_iter().flatten()
        .find(|a| a["name"].as_str().is_some_and(|n| n.ends_with(".chromium.zip")))
        .ok_or("The uBlock Origin Lite release has no Chromium package")?;
    let url = asset["browser_download_url"].as_str()
        .filter(|u| u.starts_with("https://github.com/uBlockOrigin/uBOL-home/"))
        .ok_or("Unexpected download address")?;
    let zip = get(url.into()).await?;
    if let Some(expected) = asset["digest"].as_str().and_then(|d| d.strip_prefix("sha256:")) {
        let actual: String = Sha256::digest(&zip).iter().map(|b| format!("{b:02x}")).collect();
        if actual != expected {
            return Err("The uBlock Origin Lite download didn’t match its checksum".into());
        }
    }
    let data = data.to_path_buf();
    tauri::async_runtime::spawn_blocking(move || {
        // Unpack aside first, so an interrupted run never leaves half an extension.
        let (temp, target) = (data.join("extensions.tmp"), data.join("extensions"));
        let _ = fs::remove_dir_all(&temp);
        zip::ZipArchive::new(Cursor::new(zip)).and_then(|mut z| z.extract(temp.join("ubol"))).map_err(|e| e.to_string())?;
        let _ = fs::remove_dir_all(&target);
        fs::rename(&temp, &target).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    #[test]
    #[ignore = "downloads from GitHub"]
    fn installs_from_the_latest_release() {
        let dir = std::env::temp_dir().join("tsukine-ubol-test");
        tauri::async_runtime::block_on(super::install(&dir)).unwrap();
        assert!(super::installed(&dir) && !super::stale(&dir));
    }
}
