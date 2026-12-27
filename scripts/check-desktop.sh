#!/usr/bin/env bash
# Checks what `mise run build` made: the app and its DMG, that the app starts, that the `anchor` command
# works, that apps are found for their icons, and that the app lists the saved anchors in its menu,
# opens its window and quits.
#
# Needs a Mac with someone logged in and no other copy of Anchor running. Both run with a temporary
# home, so your anchors stay as they are.
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd -P)"
release="$repo_root/target/release"
app="$release/bundle/macos/Anchor.app"
version="$("$repo_root/scripts/version.sh")"

work="$(mktemp -d)"
home="$work/home"
saved="$home/.anchor/anchors"
pid=""
cleanup() {
  if [[ -n "$pid" ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  rm -rf "$work"
}
trap cleanup EXIT

fail() {
  echo "$1" >&2
  for file in "$work"/*.out "$work/seen" "$work"/*/.anchor/logs/restore.jsonl; do
    if [[ -f "$file" ]]; then
      echo "--- $(basename "$file")" >&2
      cat "$file" >&2
    fi
  done
  echo "--- The displays, as Anchor reads them" >&2
  local script
  script="$(sed -n '/^pub const MONITORS: /,/"#$/p' "$repo_root/packages/core/src/script.blood" | sed '1s/^.*r#"//; $s/"#$//')"
  HOME="$home" osascript -l JavaScript -e "$script" >&2 || echo "osascript failed with status $?." >&2
  if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
    echo "--- What the app is doing" >&2
    sample "$pid" 1 -file "$work/sample.txt" >/dev/null 2>&1 || true
    sed -n '/^Call graph:/,/^Total number/p' "$work/sample.txt" 2>/dev/null | cut -c1-160 | head -150 >&2 || true
  fi
  exit 1
}

wait_for() {
  local text="$1" file="$2"
  for _ in $(seq 1 120); do
    if grep -qF -- "$text" "$file" 2>/dev/null; then
      return
    fi
    sleep 0.5
  done
  fail "No \"$text\" in $(basename "$file") after a minute."
}

echo "== The app and its DMG"
plutil -lint "$app/Contents/Info.plist"
if [[ "$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")" != "$version" ]]; then
  fail "The app's version isn't $version."
fi
codesign --verify --deep --strict --verbose=2 "$app"
minimum="$(plutil -extract LSMinimumSystemVersion raw "$app/Contents/Info.plist")"
for program in "$app/Contents/MacOS/anchor-desktop" "$release/anchor"; do
  if [[ "$(lipo -archs "$program")" != "arm64" ]]; then
    fail "Expected arm64: $(lipo -info "$program")"
  fi
  if ! grep -qw "minos $minimum" <<<"$(vtool -show-build "$program")"; then
    fail "Expected a program for macOS $minimum or later: $(vtool -show-build "$program")"
  fi
done
hdiutil verify "$release/bundle/dmg/Anchor_${version}_aarch64.dmg"

# One anchor for the displays of this Mac, one for others, and a file that isn't an anchor.
mkdir -p "$saved"
osascript -l JavaScript - "$saved" <<'JXA'
ObjC.import("AppKit");
function run([folder]) {
  const screens = $.NSScreen.screens;
  const here = [];
  for (let i = 0; i < screens.count; i++) {
    const screen = screens.objectAtIndex(i);
    const { origin, size } = screen.frame;
    here.push({
      height: size.height,
      id: String(ObjC.unwrap(screen.deviceDescription.objectForKey("NSScreenNumber"))),
      isPrimary: i === 0,
      name: ObjC.unwrap(screen.localizedName),
      scaleFactor: screen.backingScaleFactor,
      width: size.width,
      x: origin.x,
      y: origin.y,
    });
  }
  const elsewhere = [{ ...here[0], id: "other", name: "Projector", width: 1024, height: 768 }];
  const window = {
    appName: "Notes",
    height: 600,
    id: "1",
    isMaximized: false,
    isMinimized: false,
    isVisible: true,
    title: "Shopping",
    width: 800,
    x: 100,
    y: 100,
  };
  for (const [name, monitors] of [["Here", here], ["Elsewhere", elsewhere]]) {
    const windows = [{ ...window, monitorId: monitors[0].id }];
    const anchor = { monitors, name, timestamp: "2026-01-02T03:04:05.000Z", windows };
    const path = `${folder}/${name.toLowerCase()}.json`;
    $(JSON.stringify(anchor)).writeToFileAtomicallyEncodingError(path, true, $.NSUTF8StringEncoding, null);
  }
}
JXA
echo '{"name": "Bro' >"$saved/broken.json"
cat "$saved/here.json"
echo

echo "== The app as it was built"
HOME="$home" "$app/Contents/MacOS/anchor-desktop" >"$work/app.out" 2>&1 &
pid=$!
wait_for "Skipping invalid anchor file: $saved/broken.json" "$work/app.out"
sleep 5
kill -0 "$pid" || fail "The app didn't keep running."
kill "$pid"
wait "$pid" || true
pid=""

echo "== The command"
# It removes an anchor, so it gets its own copy of them.
cli_home="$work/cli-home"
cli_saved="$cli_home/.anchor/anchors"
cp -R "$home" "$cli_home"
mkdir "$work/cli"
tar -C "$work/cli" -xzf "$release/anchor-darwin-arm64.tar.gz"
# Runs `anchor` and checks its exit code, and that it prints a text.
anchor() {
  local code="$1" text="$2" status=0
  shift 2
  echo "anchor $*"
  HOME="$cli_home" "$work/cli/anchor" "$@" >"$work/anchor.out" 2>&1 </dev/null || status=$?
  if [[ "$status" != "$code" ]] || ! grep -qF -- "$text" "$work/anchor.out"; then
    fail "Expected exit code $code and \"$text\", got $status."
  fi
}

anchor 0 "$version" --version
anchor 0 "Usage: anchor [options] [command]" --help
anchor 1 "error: unknown command 'nonsense'" nonsense
anchor 0 "Here" list
if grep -q "Elsewhere" "$work/anchor.out"; then
  fail "The list has an anchor for other displays."
fi
anchor 0 "Elsewhere" list --all
anchor 0 "Skipping invalid anchor file: $cli_saved/broken.json" list --all
anchor 0 "Shopping" list Here
anchor 1 "Anchor 'Nowhere' not found" list Nowhere
anchor 0 "✅ Anchor removed: Elsewhere" remove --force Elsewhere
if [[ -e "$cli_saved/elsewhere.json" ]]; then
  fail "The removed anchor is still there."
fi

if HOME="$cli_home" "$work/cli/anchor" permissions --check; then
  echo "This Mac lets Anchor control other apps, so windows can be read and moved."
  open "$cli_home"
  sleep 3
  anchor 0 "Finder" save Now
  if [[ "$(stat -f %Lp "$cli_saved/now.json")" != "600" ]]; then
    fail "Others can read the saved anchor."
  fi
  anchor 0 "✅ Anchor restored: Now" restore Now
else
  echo "This Mac doesn't let Anchor control other apps, so no window was read or moved."
  anchor 1 "Permissions are NOT granted." permissions --check
  anchor 1 "Unable to save layout without permissions." save Now
  anchor 1 "Cannot restore anchor without permissions." restore Here
fi

echo "== Finding apps, for their icons"
xcrun clang -x objective-c -std=c23 -fobjc-arc -Wall -Werror -mmacosx-version-min="$minimum" -framework AppKit \
  -I "$repo_root/apps/desktop/src/native" -o "$work/apps" "$repo_root/apps/desktop/src/native/apps.m" - <<'C'
#include <stdio.h>
#include "apps.h"
static uint8_t found[8 << 20];
int main(void) {
    int64_t len = anchor_desktop_apps(found, sizeof found);
    if (len <= 0 || len > (int64_t)sizeof found) return 1;
    return fwrite(found, 1, (size_t)len, stdout) == (size_t)len ? 0 : 1;
}
C
time "$work/apps" >"$work/apps.json" || fail "No apps found."
jq -r '"\(length) apps"' "$work/apps.json"
for name in Finder Notes Safari Terminal; do
  path="$(jq -r --arg name "$name" 'map(select(.names | index($name)))[0].path // ""' "$work/apps.json")"
  if [[ ! -d "$path" ]]; then
    fail "$name wasn't found."
  fi
  echo "$name is at $path"
done

echo "== The app's menu and window"
# macOS loads other code only into an app that isn't signed with entitlements or a hardened runtime.
ditto "$app" "$work/Anchor.app"
codesign --force --sign - "$work/Anchor.app"
xcrun clang -dynamiclib -std=c23 -fobjc-arc -Wall -Werror -mmacosx-version-min="$minimum" -framework AppKit \
  -o "$work/probe.dylib" "$repo_root/scripts/check-desktop-probe.m"
HOME="$home" PROBE="$work" DYLD_INSERT_LIBRARIES="$work/probe.dylib" \
  "$work/Anchor.app/Contents/MacOS/anchor-desktop" >"$work/probed-app.out" 2>&1 &
pid=$!
pick() {
  printf '%s' "$1" >"$work/pick.new"
  mv "$work/pick.new" "$work/pick"
}

wait_for "menu: Here" "$work/seen"
expected=$'icon\nmenu: Anchors\nmenu: Here\nmenu: Save...\nmenu: Settings\nmenu: Quit'
if [[ "$(<"$work/seen")" != "$expected" ]]; then
  fail "Expected the icon, a menu with one anchor, and no window or Dock icon."
fi
pick "Settings"
wait_for "window: Anchor" "$work/seen"
sleep 2
if grep -qx "dock" "$work/seen"; then
  fail "The window gave the app a Dock icon."
fi
kill -0 "$pid" || fail "The app didn't keep running with its window open."
# Only for people to look at. macOS can refuse it.
mkdir -p "$repo_root/target/previews"
screencapture -x "$repo_root/target/previews/screen.png" || true
pick "Quit"
wait "$pid" || fail "The app quit with status $?."
pid=""

echo "== Everything works"
