use reqwest::blocking::Client;
use serde_json::{json, Value};
use std::{collections::HashMap, error::Error, fs, sync::{Arc, Mutex}, thread};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tiny_http::{Header, Request, Response, Server};

#[path = "import.rs"]
pub mod import;

const INDEX: &str = "index.json";
const SEARCH_URL: &str = "https://music.youtube.com/youtubei/v1/search?prettyPrint=false";
// YouTube Music's search filters. Fan remixes are usually videos, not official songs.
const SONGS: &str = "EgWKAQIIAWoMEA4QChADEAQQCRAF";
const VIDEOS: &str = "EgWKAQIQAWoMEA4QChADEAQQCRAF";
const CACHE_FOR: Duration = Duration::from_secs(600);

type Fail = Box<dyn Error + Send + Sync>;

#[derive(Default)]
struct State {
    index: Vec<Value>,
    cache: HashMap<String, (Instant, Vec<Value>)>,
}

// YouTube Music's web client is versioned by date: 1.YYYYMMDD.01.00
fn client_version() -> String {
    let days = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() / 86400).unwrap_or(0) as i64;
    let z = days + 719468;
    let era = z / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("1.{y}{m:02}{d:02}.01.00")
}

// Finds every song row wherever it sits, so layout changes around the rows do no harm.
fn collect<'a>(value: &'a Value, rows: &mut Vec<&'a Value>) {
    match value {
        Value::Object(map) => for (key, child) in map {
            if key == "musicResponsiveListItemRenderer" { rows.push(child) } else { collect(child, rows) }
        },
        Value::Array(list) => list.iter().for_each(|child| collect(child, rows)),
        _ => {}
    }
}

fn text(row: &Value, column: usize) -> String {
    row["flexColumns"][column]["musicResponsiveListItemFlexColumnRenderer"]["text"]["runs"]
        .as_array()
        .map(|runs| runs.iter().filter_map(|run| run["text"].as_str()).collect::<String>())
        .unwrap_or_default()
}

// A row that cannot be read is skipped instead of failing the whole search.
fn song(row: &Value) -> Option<Value> {
    let id = row["playlistItemData"]["videoId"].as_str().or_else(|| {
        row["overlay"]["musicItemThumbnailOverlayRenderer"]["content"]["musicPlayButtonRenderer"]
            ["playNavigationEndpoint"]["watchEndpoint"]["videoId"].as_str()
    })?;
    let title = text(row, 0);
    if title.is_empty() { return None; }
    // The second line reads "Artist • Album • 3:45".
    let details = text(row, 1);
    let parts: Vec<&str> = details.split(" • ").collect();
    let duration = parts.iter().rev()
        .find(|p| p.contains(':') && p.chars().all(|c| c.is_ascii_digit() || c == ':'))
        .copied()
        .or_else(|| row["fixedColumns"][0]["musicResponsiveListItemFixedColumnRenderer"]["text"]["runs"][0]["text"].as_str())
        .unwrap_or("");
    Some(json!({
        "video_id": id, "title": title, "artist": parts[0], "duration": duration,
        "thumbnails": row["thumbnail"]["musicThumbnailRenderer"]["thumbnail"]["thumbnails"],
    }))
}

fn search(http: &Client, query: &str, filter: &str) -> Result<Vec<Value>, Fail> {
    let body = json!({
        "context": { "client": { "clientName": "WEB_REMIX", "clientVersion": client_version(), "hl": "en" } },
        "query": query,
        "params": filter,
    });
    let reply: Value = http.post(SEARCH_URL)
        .header("Origin", "https://music.youtube.com")
        .header("Cookie", "SOCS=CAI")
        .json(&body)
        .send()?.error_for_status()?.json()?;
    if reply["contents"].is_null() { return Err("YouTube sent an unexpected reply".into()); }
    let mut rows = Vec::new();
    collect(&reply, &mut rows);
    Ok(rows.into_iter().filter_map(song).collect())
}

// Asks for songs and videos at the same time, then puts the titles matching most query words first.
fn search_all(http: &Client, query: &str) -> Result<Vec<Value>, Fail> {
    let (songs, videos) = thread::scope(|scope| {
        let videos = scope.spawn(|| search(http, query, VIDEOS));
        (search(http, query, SONGS), videos.join().expect("search thread"))
    });
    let (songs, videos) = match (songs, videos) {
        (Err(e), Err(_)) => return Err(e),
        (songs, videos) => (songs.unwrap_or_default(), videos.unwrap_or_default()),
    };
    let mut merged: Vec<Value> = Vec::new();
    for i in 0..songs.len().max(videos.len()) {
        for found in [songs.get(i), videos.get(i)].into_iter().flatten() {
            if merged.iter().all(|m| m["video_id"] != found["video_id"]) { merged.push(found.clone()); }
        }
    }
    let words: Vec<&str> = query.split_whitespace().filter(|w| w.len() > 2).collect();
    merged.sort_by_cached_key(|s| {
        let name = format!("{} {}", s["title"], s["artist"]).to_lowercase();
        std::cmp::Reverse(words.iter().filter(|w| name.contains(**w)).count())
    });
    Ok(merged)
}

fn lookup(http: &Client, state: &Mutex<State>, query: &str) -> (u16, Value) {
    let key = query.trim().to_lowercase();
    if let Some((when, songs)) = state.lock().unwrap().cache.get(&key) {
        if when.elapsed() < CACHE_FOR { return (200, json!(songs)); }
    }
    let found = search_all(http, &key).or_else(|_| {
        thread::sleep(Duration::from_millis(400));
        search_all(http, &key)
    });
    match found {
        Ok(songs) => {
            let mut state = state.lock().unwrap();
            state.index.retain(|old| songs.iter().all(|new| new["video_id"] != old["video_id"]));
            state.index.splice(0..0, songs.iter().cloned());
            state.index.truncate(1000);
            if let Err(e) = fs::write(INDEX, json!(state.index).to_string()) { eprintln!("Index not saved: {e}"); }
            state.cache.insert(key, (Instant::now(), songs.clone()));
            (200, json!(songs))
        }
        Err(e) => {
            eprintln!("Search failed: {e:?}");
            (502, json!({ "error": e.to_string().chars().take(160).collect::<String>() }))
        }
    }
}

// The desktop app serves its own page, built into the program.
fn asset(path: &str) -> Option<(&'static str, &'static str)> {
    Some(match path {
        "/" => (include_str!("../../index.html"), "text/html; charset=utf-8"),
        "/app.js" => (include_str!("../../public/app.js"), "text/javascript"),
        "/ytm.js" => (include_str!("../../public/ytm.js"), "text/javascript"),
        "/extras.js" => (include_str!("../../public/extras.js"), "text/javascript"),
        "/cursor.js" => (include_str!("../../public/cursor.js"), "text/javascript"),
        "/settings.js" => (include_str!("../../public/settings.js"), "text/javascript"),
        "/import.js" => (include_str!("../../public/import.js"), "text/javascript"),
        "/update.js" => (include_str!("../../public/update.js"), "text/javascript"),
        "/CHANGELOG.md" => (include_str!("../../CHANGELOG.md"), "text/plain; charset=utf-8"),
        "/src/styles.css" => (include_str!("../../src/styles.css"), "text/css"),
        _ => return None,
    })
}

fn handle(request: Request, http: &Client, state: &Mutex<State>) {
    if let Some((text, kind)) = asset(request.url()) {
        let header = Header::from_bytes("Content-Type", kind).expect("static header");
        let _ = request.respond(Response::from_string(text).with_header(header));
        return;
    }
    let (status, body) = match request.url().split_once("?q=") {
        Some(("/api/search", q)) => lookup(http, state, &urlencoding::decode(q).unwrap_or_default()),
        Some(("/api/import", q)) => import::playlist(http, &urlencoding::decode(q).unwrap_or_default()),
        Some(("/api/library", q)) => import::library(http, &urlencoding::decode(q).unwrap_or_default()),
        Some(("/api/match", q)) => import::matched(http, &urlencoding::decode(q).unwrap_or_default()),
        None if request.url() == "/api/liked" => import::liked(http),
        None if request.url() == "/api/index" => (200, json!(state.lock().unwrap().index)),
        _ => (404, json!({ "error": "Not found" })),
    };
    let header = Header::from_bytes("Content-Type", "application/json").expect("static header");
    let _ = request.respond(Response::from_string(body.to_string()).with_status_code(status).with_header(header));
}

fn main() -> Result<(), Fail> {
    serve(Server::http("127.0.0.1:4174")?)
}

pub fn serve(server: Server) -> Result<(), Fail> {
    let http = Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36")
        .timeout(Duration::from_secs(8))
        .build()?;
    let index: Vec<Value> = fs::read(INDEX).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    let state = Arc::new(Mutex::new(State { index, ..Default::default() }));
    println!("Indexer ready on http://127.0.0.1:4174");
    // One thread per request, so a slow search does not hold up the others.
    for request in server.incoming_requests() {
        let (http, state) = (http.clone(), state.clone());
        thread::spawn(move || handle(request, &http, &state));
    }
    Ok(())
}
