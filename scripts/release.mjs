// npm run release 0.8.0  -> sets the version, commits, tags and pushes.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const version = process.argv[2];
const stop = why => { console.error(why); process.exit(1); };
if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) stop("Usage: npm run release 0.8.0");
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
if (git("tag", "--list", `v${version}`)) stop(`v${version} already exists`);
const config = "src-tauri/tauri.conf.json", cargo = "src-tauri/Cargo.toml";
if (!JSON.parse(readFileSync(config, "utf8")).plugins.updater.pubkey) stop("Run  npm run setup-updater  first.");
if (!readFileSync("CHANGELOG.md", "utf8").replace(/\r/g, "").includes(`\n## ${version}\n`)) stop(`First write what changed under "## ${version}" in CHANGELOG.md`);
writeFileSync(config, readFileSync(config, "utf8").replace(/("version":\s*)"[^"]+"/, `$1"${version}"`));
writeFileSync(cargo, readFileSync(cargo, "utf8").replace(/^version = "[^"]+"/m, `version = "${version}"`));
const pkg = "packaging/arch/PKGBUILD";
writeFileSync(pkg, readFileSync(pkg, "utf8").replace(/^pkgver=.*$/m, `pkgver=${version}`));
git("add", "-A");
if (git("status", "--porcelain")) git("commit", "-m", `Tsukine ${version}`);
git("tag", `v${version}`);
// --atomic: if the branch is rejected, the tag isn't pushed either.
try {
  git("push", "--atomic", "origin", "HEAD", `v${version}`);
} catch {
  git("tag", "-d", `v${version}`);
  stop("Push failed. Run  git pull --rebase  and release again.");
}
console.log(`Pushed v${version}. Watch the build under Actions on GitHub.`);
