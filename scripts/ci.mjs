// Used by the release workflow: "check" before building, "json" to write the update feed.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const { version, plugins } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const tag = process.env.GITHUB_REF_NAME;
const stop = why => { console.error(why); process.exit(1); };
if (tag !== `v${version}`) stop(`Tag ${tag} doesn't match version ${version} in tauri.conf.json`);
if (!plugins.updater.pubkey) stop("No updater public key. Run  npm run setup-updater  and commit.");

// The release page shows this version's section of the changelog.
const notes = readFileSync("CHANGELOG.md", "utf8").replace(/\r/g, "").split(/^## /m)
  .find(s => s.startsWith(`${version}\n`))?.slice(version.length).trim();
if (!notes) stop(`Add a "## ${version}" section to CHANGELOG.md`);
writeFileSync("notes.md", notes + "\n");

if (process.argv[2] === "json") {
  const files = readdirSync("out");
  const entry = end => {
    const name = files.find(f => f.endsWith(end)) ?? stop(`No ${end} file built`);
    return {
      signature: readFileSync(`out/${name}.sig`, "utf8"),
      url: `https://github.com/${process.env.GITHUB_REPOSITORY}/releases/download/${tag}/${encodeURIComponent(name)}`,
    };
  };
  const mac = files.some(f => f.endsWith(".app.tar.gz")) && entry(".app.tar.gz");
  writeFileSync("latest.json", JSON.stringify({
    version,
    pub_date: new Date().toISOString(),
    platforms: { "windows-x86_64": entry("-setup.exe"), "linux-x86_64": entry(".AppImage"), ...(mac && { "darwin-aarch64": mac, "darwin-x86_64": mac }) },
  }, null, 2));
}
