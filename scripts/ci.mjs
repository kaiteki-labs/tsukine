// Used by the release workflow: "check" before building, "json" to write the update feed.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const { version, plugins } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const tag = process.env.GITHUB_REF_NAME;
const stop = why => { console.error(why); process.exit(1); };
if (tag !== `v${version}`) stop(`Tag ${tag} doesn't match version ${version} in tauri.conf.json`);
if (!plugins.updater.pubkey) stop("No updater public key. Run  npm run setup-updater  and commit.");

if (process.argv[2] === "json") {
  const folder = "src-tauri/target/release/bundle/nsis";
  const installer = readdirSync(folder).find(f => f.includes(version) && f.endsWith("-setup.exe")) ?? stop("No installer built");
  writeFileSync("latest.json", JSON.stringify({
    version,
    pub_date: new Date().toISOString(),
    platforms: {
      "windows-x86_64": {
        signature: readFileSync(`${folder}/${installer}.sig`, "utf8"),
        url: `https://github.com/${process.env.GITHUB_REPOSITORY}/releases/download/${tag}/${encodeURIComponent(installer)}`,
      },
    },
  }, null, 2));
}
