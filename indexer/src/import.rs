// Reads playlists from YouTube, Spotify and Deezer links, and matches song names on YouTube Music.
use super::{client_version, collect, search, song, Fail, SONGS, VIDEOS};
use reqwest::blocking::Client;
use serde_json::{json, Value};
use std::sync::Mutex;

// The signed-in session (Cookie and Authorization headers), held in memory for one import.
pub static ACCOUNT: Mutex<Option<(String, String)>> = Mutex::new(None);

fn find<'a>(value: &'a Value, key: &str) -> Option<&'a Value> {
    match value {
        Value::Object(map) => map.get(key).or_else(|| map.values().find_map(|child| find(child, key))),
        Value::Array(list) => list.iter().find_map(|child| find(child, key)),
        _ => None,
    }
}

fn id_after(link: &str, marker: &str) -> Option<String> {
    let id: String = link.split_once(marker)?.1.chars().take_while(|c| c.is_ascii_alphanumeric() || "-_".contains(*c)).collect();
    (!id.is_empty()).then_some(id)
}

fn youtube(http: &Client, id: &str, account: Option<&(String, String)>) -> Result<Value, Fail> {
    let context = json!({ "client": { "clientName": "WEB_REMIX", "clientVersion": client_version(), "hl": "en" } });
    let ask = |body: Value| -> Result<Value, Fail> {
        let mut request = http.post("https://music.youtube.com/youtubei/v1/browse?prettyPrint=false")
            .header("Origin", "https://music.youtube.com")
            .header("Cookie", account.map_or("SOCS=CAI", |a| a.0.as_str()));
        if let Some((_, authorization)) = account {
            request = request.header("Authorization", authorization.as_str()).header("X-Goog-AuthUser", "0");
        }
        Ok(request
            .json(&body)
            .send()?.error_for_status()?.json()?)
    };
    let mut reply = ask(json!({ "context": context, "browseId": format!("VL{id}") }))?;
    let name = find(&reply, "musicResponsiveHeaderRenderer")
        .and_then(|h| h["title"]["runs"][0]["text"].as_str())
        .unwrap_or("YouTube playlist")
        .to_string();
    let mut songs = Vec::new();
    // Long playlists arrive in pages of about 100 songs.
    for _ in 0..50 {
        let Some(list) = find(&reply, "musicPlaylistShelfRenderer").or_else(|| find(&reply, "appendContinuationItemsAction")) else { break };
        let mut rows = Vec::new();
        collect(list, &mut rows);
        songs.extend(rows.into_iter().filter_map(song));
        let Some(token) = find(list, "continuationCommand").and_then(|c| c["token"].as_str()) else { break };
        let next = json!({ "context": context, "continuation": token });
        reply = ask(next)?;
    }
    if songs.is_empty() { return Err("No songs found. Is the playlist public or unlisted?".into()); }
    Ok(json!({ "name": name, "songs": songs }))
}

fn deezer(http: &Client, id: &str) -> Result<Value, Fail> {
    let reply: Value = http.get(format!("https://api.deezer.com/playlist/{id}")).send()?.error_for_status()?.json()?;
    let titles: Vec<String> = reply["tracks"]["data"].as_array().ok_or("Deezer did not share that playlist. Is it public?")?
        .iter()
        .map(|t| format!("{} - {}", t["artist"]["name"].as_str().unwrap_or(""), t["title"].as_str().unwrap_or("")))
        .collect();
    Ok(json!({ "name": reply["title"], "titles": titles }))
}

// Spotify's embeddable player page lists up to about 100 songs without signing in.
fn spotify(http: &Client, id: &str) -> Result<Value, Fail> {
    let page = http.get(format!("https://open.spotify.com/embed/playlist/{id}")).send()?.error_for_status()?.text()?;
    let data = page.split_once("id=\"__NEXT_DATA__\" type=\"application/json\">")
        .and_then(|(_, rest)| rest.split_once("</script>"))
        .ok_or("Spotify did not share that playlist. Is it public?")?.0;
    let data: Value = serde_json::from_str(data)?;
    let entity = find(&data, "entity").ok_or("Spotify's page has changed")?;
    let titles: Vec<String> = entity["trackList"].as_array().ok_or("Spotify's page has changed")?
        .iter()
        .map(|t| format!("{} - {}", t["subtitle"].as_str().unwrap_or(""), t["title"].as_str().unwrap_or("")))
        .collect();
    Ok(json!({ "name": entity["name"], "titles": titles }))
}

fn read(http: &Client, link: &str) -> Result<Value, Fail> {
    // Deezer's share button gives a short link that redirects to the playlist.
    let link = if link.starts_with("https://link.deezer.com/") { http.get(link).send()?.url().to_string() } else { link.to_string() };
    if link.contains("youtu") {
        if let Some(id) = id_after(&link, "list=") { let account = ACCOUNT.lock().unwrap().clone(); return youtube(http, &id, account.as_ref()); }
    }
    if link.contains("deezer.com") {
        if let Some(id) = id_after(&link, "playlist/") { return deezer(http, &id); }
    }
    if link.contains("spotify.com") {
        if let Some(id) = id_after(&link, "playlist/") { return spotify(http, &id); }
    }
    Err("That is not a YouTube, Spotify or Deezer playlist link.".into())
}

// "LM" is the Liked Music playlist, which only its owner can read.
pub fn liked(http: &Client) -> (u16, Value) {
    let Some(account) = ACCOUNT.lock().unwrap().clone() else { return (401, json!({ "error": "sign in first" })) };
    match youtube(http, "LM", Some(&account)) {
        Ok(found) => (200, found),
        Err(e) => (502, json!({ "error": e.to_string().chars().take(160).collect::<String>() })),
    }
}

pub fn playlist(http: &Client, link: &str) -> (u16, Value) {
    match read(http, link) {
        Ok(found) => (200, found),
        Err(e) => (502, json!({ "error": e.to_string().chars().take(160).collect::<String>() })),
    }
}

// The best match for one song name. It is not added to the search index.
pub fn matched(http: &Client, query: &str) -> (u16, Value) {
    let found = search(http, query, SONGS)
        .and_then(|songs| if songs.is_empty() { search(http, query, VIDEOS) } else { Ok(songs) });
    match found {
        Ok(songs) => (200, songs.into_iter().next().unwrap_or(Value::Null)),
        Err(e) => (502, json!({ "error": e.to_string() })),
    }
}

fn post(http: &Client, path: &str, account: &(String, String), body: &Value) -> Result<Value, Fail> {
    Ok(http.post(format!("https://music.youtube.com/youtubei/v1/{path}"))
        .header("Origin", "https://music.youtube.com")
        .header("Cookie", account.0.as_str())
        .header("Authorization", account.1.as_str())
        .header("X-Goog-AuthUser", "0")
        .json(body).send()?.error_for_status()?.json()?)
}

fn context() -> Value {
    json!({ "client": { "clientName": "WEB_REMIX", "clientVersion": client_version(), "hl": "en" } })
}

pub fn rate(http: &Client, account: &(String, String), id: &str, like: bool) -> bool {
    let path = if like { "like/like" } else { "like/removelike" };
    post(http, path, account, &json!({ "context": context(), "target": { "videoId": id } })).is_ok()
}

fn all<'a>(value: &'a Value, key: &str, out: &mut Vec<&'a Value>) {
    match value {
        Value::Object(map) => for (name, child) in map {
            if name == key { out.push(child) } else { all(child, key, out) }
        },
        Value::Array(list) => list.iter().for_each(|child| all(child, key, out)),
        _ => {}
    }
}

// Every playlist in the signed-in YouTube library, or in a public Deezer profile.
fn playlists(http: &Client, source: &str) -> Result<Vec<Value>, Fail> {
    let mut out = Vec::new();
    if source == "youtube" {
        let account = ACCOUNT.lock().unwrap().clone().ok_or("sign in first")?;
        let mut path = "browse?prettyPrint=false".to_string();
        let body = json!({ "context": context(), "browseId": "FEmusic_liked_playlists" });
        for _ in 0..8 {
            let reply = post(http, &path, &account, &body)?;
            let mut cards = Vec::new();
            all(&reply, "musicTwoRowItemRenderer", &mut cards);
            for card in cards {
                let Some(id) = card["navigationEndpoint"]["browseEndpoint"]["browseId"].as_str().and_then(|b| b.strip_prefix("VL")) else { continue };
                if id != "LM" {
                    out.push(json!({ "name": card["title"]["runs"][0]["text"], "link": format!("https://music.youtube.com/playlist?list={id}") }));
                }
            }
            let Some(next) = find(&reply, "nextContinuationData").and_then(|n| n["continuation"].as_str()) else { break };
            path = format!("browse?prettyPrint=false&ctoken={next}&continuation={next}");
        }
    } else {
        let link = if source.starts_with("https://link.deezer.com/") { http.get(source).send()?.url().to_string() } else { source.to_string() };
        let id = id_after(&link, "profile/").ok_or("that is not a Deezer profile link")?;
        let reply: Value = http.get(format!("https://api.deezer.com/user/{id}/playlists?limit=100")).send()?.error_for_status()?.json()?;
        for p in reply["data"].as_array().ok_or("Deezer did not share that profile")? {
            out.push(json!({ "name": p["title"], "link": p["link"] }));
        }
    }
    Ok(out)
}

pub fn library(http: &Client, source: &str) -> (u16, Value) {
    match playlists(http, source) {
        Ok(found) => (200, json!(found)),
        Err(e) => (502, json!({ "error": e.to_string().chars().take(160).collect::<String>() })),
    }
}
