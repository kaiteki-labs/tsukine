#!/bin/sh
# Builds Tsukine on Linux or macOS. On Windows, use build.bat.
set -e
cd "$(dirname "$0")"
# AppImage bundling can fail on Arch, so build only the program there.
[ -f /etc/arch-release ] && set -- --no-bundle "$@"
npm ci
npm run tauri build -- "$@"
