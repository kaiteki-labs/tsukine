use discord_rich_presence::{activity::{Activity, ActivityType, Assets, Button, Timestamps}, DiscordIpc, DiscordIpcClient};
use serde::{Deserialize, Serialize};
use std::sync::{mpsc, Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

/// Put your Discord application ID here before releasing, so users need no setup. It is not a secret.
const DEFAULT_CLIENT_ID: &str = "1585420044857376810";

#[derive(Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings { pub enabled: bool, pub client_id: String, pub button: bool, pub show_paused: bool }
impl Default for Settings {
    fn default() -> Self { Self { enabled: false, client_id: String::new(), button: true, show_paused: false } }
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Track { #[serde(default)] volume: f64, playing: bool, pub title: String, pub artist: String, album: String, art: String, pub url: String, position: i64, duration: i64 }

enum Msg { Configure(Settings), Title(String) }

pub struct Presence { tx: Mutex<mpsc::Sender<Msg>>, status: Arc<Mutex<&'static str>>, now: Mutex<Option<(Track, std::time::Instant)>> }

impl Presence {
    pub fn start() -> Self {
        let (tx, rx) = mpsc::channel();
        let status = Arc::new(Mutex::new("Off"));
        let shared = status.clone();
        std::thread::spawn(move || worker(rx, shared));
        Self { tx: Mutex::new(tx), status, now: Mutex::new(None) }
    }
    pub fn configure(&self, s: Settings) { self.send(Msg::Configure(s)) }
    /// Returns the track when a different song starts.
    pub fn title(&self, title: String) -> Option<Track> {
        let mut changed = None;
        if let (Some(track), Ok(mut now)) = (report(&title), self.now.lock()) {
            if track.playing && now.as_ref().is_none_or(|(old, _)| old.title != track.title) {
                changed = Some(track.clone());
            }
            *now = Some((track, std::time::Instant::now()));
        }
        self.send(Msg::Title(title));
        changed
    }
    /// The current track, with its position advanced since the last report.
    pub fn now_playing(&self) -> Option<Track> {
        let (mut track, at) = self.now.lock().ok()?.clone()?;
        if track.playing { track.position += at.elapsed().as_secs() as i64; }
        Some(track)
    }
    pub fn status(&self) -> String { self.status.lock().map(|s| s.to_string()).unwrap_or_default() }
    fn send(&self, m: Msg) {
        if let Ok(tx) = self.tx.lock() { let _ = tx.send(m); }
    }
}

/// Reads the report written by frame.js; other page titles are never shared.
/// The prefix must be printable: Chromium turns control characters in titles into spaces.
fn report(title: &str) -> Option<Track> {
    serde_json::from_str(title.strip_prefix("tsk:")?).ok()
}

/// Whether a page title is a track report, and if so whether it is playing.
pub fn is_playing(title: &str) -> Option<bool> {
    report(title).map(|t| t.playing)
}

/// Discord accepts 2 to 128 characters.
fn clip(s: &str) -> String {
    let mut out: String = s.chars().take(128).collect();
    if out.chars().count() < 2 { out.push_str(" \u{200b}"); }
    out
}

fn activity<'a>(t: &'a Track, s: &Settings, title: &'a str, artist: &'a str, album: &'a str, start: i64) -> Activity<'a> {
    let mut a = Activity::new().activity_type(ActivityType::Listening).details(title).state(artist);
    if t.art.starts_with("https://") && t.art.len() <= 256 {
        let mut assets = Assets::new().large_image(&t.art);
        if !t.album.is_empty() { assets = assets.large_text(album); }
        a = a.assets(assets);
    }
    // A progress bar only makes sense while the song is moving.
    if t.playing && t.duration > 0 { a = a.timestamps(Timestamps::new().start(start).end(start + t.duration)); }
    if s.button && t.url.starts_with("https://") && t.url.len() <= 512 {
        a = a.buttons(vec![Button::new(if t.url.starts_with("https://open.spotify.com") { "Listen on Spotify" } else if t.url.starts_with("https://www.deezer.com") { "Listen on Deezer" } else { "Listen on YouTube Music" }, &t.url)]);
    }
    a
}

fn worker(rx: mpsc::Receiver<Msg>, status: Arc<Mutex<&'static str>>) {
    let set = |text| if let Ok(mut s) = status.lock() { *s = text };
    let mut settings = Settings::default();
    let mut client: Option<DiscordIpcClient> = None;
    let mut track: Option<Track> = None;
    let mut sent: Option<(String, bool, i64)> = None; // what Discord currently shows
    for msg in rx {
        match msg {
            Msg::Configure(s) => {
                if let Some(mut c) = client.take() { let _ = c.clear_activity(); let _ = c.close(); }
                settings = s;
                sent = None;
            }
            Msg::Title(title) => match report(&title) { Some(t) => track = Some(t), None => continue },
        }
        let id = if settings.client_id.is_empty() { DEFAULT_CLIENT_ID } else { &settings.client_id };
        if !settings.enabled { set("Off"); continue; }
        if id.is_empty() { set("Enter an application ID"); continue; }
        if client.is_none() {
            let mut c = DiscordIpcClient::new(id);
            if c.connect().is_err() { set("Discord not found, retrying while music plays"); continue; }
            client = Some(c);
            sent = None;
        }
        set("Connected to Discord");
        let (Some(c), Some(t)) = (client.as_mut(), track.as_ref()) else { continue };
        let now = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0);
        let start = now - t.position;
        let visible = t.playing || settings.show_paused;
        let key = format!("{}\u{1f}{}\u{1f}{}", t.title, t.artist, t.art);
        // Only update on a new song, pause or seek.
        if sent.as_ref().is_some_and(|(k, p, s)| *k == key && *p == t.playing && (!t.playing || (s - start).abs() < 4)) { continue; }
        let (title, artist, album) = (clip(&t.title), clip(&t.artist), clip(&t.album));
        let result = if visible { c.set_activity(activity(t, &settings, &title, &artist, &album, start)) } else { c.clear_activity() };
        if result.is_err() {
            client = None;
            set("Lost connection to Discord");
        } else {
            sent = Some((key, t.playing, start));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{clip, report};
    #[test]
    fn only_reports_are_shared() {
        let t = report("tsk:{\"playing\":true,\"title\":\"Song\",\"artist\":\"A\",\"album\":\"\",\"art\":\"\",\"url\":\"\",\"position\":3,\"duration\":200}").unwrap();
        assert_eq!((t.title.as_str(), t.duration), ("Song", 200));
        assert!(report("Home | YouTube Music").is_none());
        assert_eq!(clip("A").chars().count(), 3);
    }
}
