//! Japanese lyrics in Latin letters, worked out on this PC. Kanji readings are a best guess.

/// Readings the converter gets wrong when a character stands on its own, as it often does in lyrics.
const ALONE: [(char, &str); 16] = [
    ('君', "きみ"), ('僕', "ぼく"), ('俺', "おれ"), ('月', "つき"), ('名', "な"), ('人', "ひと"), ('風', "かぜ"), ('空', "そら"),
    ('声', "こえ"), ('道', "みち"), ('花', "はな"), ('音', "おと"), ('街', "まち"), ('雨', "あめ"), ('星', "ほし"), ('日', "ひ"),
];

fn kanji(c: Option<&char>) -> bool {
    c.is_some_and(|c| ('\u{4e00}'..='\u{9fff}').contains(c) || *c == '々')
}

fn convert(line: &str) -> String {
    let chars: Vec<char> = line.replace("愛し", "あいし").replace("愛す", "あいす").chars().collect();
    let mut text = String::new();
    for (i, c) in chars.iter().enumerate() {
        // Only a whole word: not part of a compound (今月) or of a verb (空いた).
        let alone = !kanji(i.checked_sub(1).and_then(|p| chars.get(p)))
            && chars.get(i + 1).is_none_or(|next| "はがをのにでともへや 　、。！？!?…".contains(*next));
        match ALONE.iter().find(|a| alone && a.0 == *c) {
            // Spaces keep the word apart from the particle after it.
            Some(reading) => text.extend([" ", reading.1, " "]),
            None => text.push(*c),
        }
    }
    // Written "ha" and "he", but said "wa" and "e" when they are particles.
    kakasi::convert(&text).romaji.split_whitespace().map(|word| match word { "ha" => "wa", "he" => "e", other => other }).collect::<Vec<_>>().join(" ")
}

#[tauri::command]
pub async fn romanize(lines: Vec<String>) -> Vec<String> {
    lines.iter().take(2000).map(|line| convert(line)).collect()
}

#[cfg(test)]
mod tests {
    #[test]
    fn reads_common_lyrics() {
        use super::convert;
        for (japanese, romaji) in [("月が綺麗ですね", "tsuki ga kirei desune"), ("君の名は", "kimi no na wa"), ("月の音", "tsuki no oto"), ("夜の風", "yoru no kaze"), ("hello ♪", "hello ♪")] {
            assert_eq!(convert(japanese), romaji);
        }
        assert!(convert("愛してる").starts_with("aishi"));
        assert!(convert("今月").contains("getsu"));
    }
}
