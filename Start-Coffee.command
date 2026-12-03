#!/bin/bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
case "$(uname -m)" in arm64) arch=arm64;; x86_64) arch=amd64;; *) echo "Unsupported Mac architecture"; exit 1;; esac
export PATH="/Applications/Docker.app/Contents/Resources/bin:/Library/Frameworks/Python.framework/Versions/Current/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
work="$(mktemp -d)"
cleanup() {
  if mountpoint="$(mount | awk -v p="$work/disk" '$3==p {print $3}')"; then
    if [ -n "$mountpoint" ]; then hdiutil detach "$work/disk" >/dev/null || true; fi
  fi
  rm -f "$work/python.pkg" "$work/docker.dmg"
  rmdir "$work/disk" "$work" 2>/dev/null || true
}
trap 'result=$?; cleanup; if [ "$result" -ne 0 ]; then echo "Startup failed. Press Enter to close."; read -r answer; fi' EXIT
if ! python3 -c 'import sys;sys.exit(sys.version_info<(3,10))' >/dev/null 2>&1; then
  curl -fLsS --retry 2 https://www.python.org/ftp/python/3.13.9/python-3.13.9-macos11.pkg -o "$work/python.pkg"
  pkgutil --check-signature "$work/python.pkg" | grep -F 'Python Software Foundation' >/dev/null
  spctl --assess --type install "$work/python.pkg"
  sudo installer -pkg "$work/python.pkg" -target /
fi
if ! command -v docker >/dev/null; then
  curl -fLsS --retry 2 "https://desktop.docker.com/mac/main/$arch/Docker.dmg" -o "$work/docker.dmg"
  mkdir "$work/disk";hdiutil attach "$work/docker.dmg" -readonly -nobrowse -mountpoint "$work/disk"
  spctl --assess --type execute "$work/disk/Docker.app"
  codesign --verify --deep --strict -R='anchor apple generic and certificate leaf[subject.OU] = "9BNSXJN65R"' "$work/disk/Docker.app"
  sudo "$work/disk/Docker.app/Contents/MacOS/install"
fi
if ! docker info >/dev/null 2>&1 && [ -d /Applications/Docker.app ]; then
  open -ga Docker
  for i in {1..90}; do if docker info >/dev/null 2>&1; then break; fi; sleep 2; done
fi
python3 -X utf8 scripts/repair-db.py --check-engine
python3 -X utf8 scripts/setup-environment.py --upgrade
python3 -X utf8 scripts/prepare-client.py
python3 -X utf8 scripts/repair-db.py --startup
python3 -X utf8 scripts/setup-environment.py --show
