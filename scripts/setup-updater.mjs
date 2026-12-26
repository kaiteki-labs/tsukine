// Run once: creates your signing key on this PC and puts the public half in tauri.conf.json.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const folder = join(homedir(), ".tauri"), key = join(folder, "tsukine.key");
mkdirSync(folder, { recursive: true });
if (!existsSync(key)) {
  const cli = join("node_modules", "@tauri-apps", "cli", "tauri.js");
  const made = spawnSync(process.execPath, [cli, "signer", "generate", "-w", key, ...process.argv.slice(2)], { stdio: "inherit" });
  if (made.status !== 0) process.exit(made.status ?? 1);
}
const config = "src-tauri/tauri.conf.json", json = JSON.parse(readFileSync(config, "utf8"));
json.plugins.updater.pubkey = readFileSync(`${key}.pub`, "utf8").trim();
writeFileSync(config, JSON.stringify(json, null, 2) + "\n");
console.log(`
Public key saved in ${config}.
Now add your PRIVATE key to GitHub: Settings > Secrets and variables > Actions > New repository secret
  TAURI_SIGNING_PRIVATE_KEY           the contents of ${key}
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD  your password (skip if you left it empty)
Back that file up and never commit or share it. Without it, installed copies can't be updated.`);
