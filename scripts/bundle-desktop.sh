#!/usr/bin/env bash
# Packages target/release/anchor-desktop as Anchor.app and, unless told not to, a DMG.
#
# Environment, all optional:
#   APPLE_SIGNING_IDENTITY   Developer ID identity. Without it the app is signed ad hoc, which only
#                            this Mac accepts.
#   APPLE_API_KEY, APPLE_API_ISSUER, APPLE_API_KEY_PATH
#                            App Store Connect key. With all three, and an identity, the app is
#                            notarized and stapled before it goes into the DMG.
set -euo pipefail

make_dmg=true
case "$#:${1:-}" in
  0:) ;;
  1:--app-only) make_dmg=false ;;
  *)
    echo "Usage: scripts/bundle-desktop.sh [--app-only]" >&2
    exit 2
    ;;
esac

repo_root="$(cd "$(dirname "$0")/.." && pwd -P)"
desktop="$repo_root/apps/desktop"
release="$repo_root/target/release"
app="$release/bundle/macos/Anchor.app"
version="$("$repo_root/scripts/version.sh")"
dmg="$release/bundle/dmg/Anchor_${version}_aarch64.dmg"
identity="${APPLE_SIGNING_IDENTITY:-}"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

assemble_app() {
  rm -rf "$app"
  mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
  cp "$release/anchor-desktop" "$app/Contents/MacOS/"
  cp "$desktop/assets/icons/icon.icns" "$desktop/assets/icons/menubar.png" "$app/Contents/Resources/"
  cp "$desktop/macos/Info.plist" "$app/Contents/"
  plutil -insert CFBundleShortVersionString -string "$version" "$app/Contents/Info.plist"
  plutil -insert CFBundleVersion -string "$version" "$app/Contents/Info.plist"
  # codesign refuses files with Finder attributes.
  xattr -cr "$app"
}

# The executable is the only code in the bundle, and signing the bundle signs it too.
sign_app() {
  local entitlements="$desktop/macos/entitlements.plist"
  if [[ -z "$identity" ]]; then
    echo "APPLE_SIGNING_IDENTITY is not set: signing the app ad hoc"
    codesign --force --entitlements "$entitlements" --sign - "$app"
    return
  fi
  codesign --force --options runtime --timestamp --entitlements "$entitlements" --sign "$identity" "$app"
}

notarize_app() {
  if [[ -z "$identity" || -z "${APPLE_API_KEY:-}" || -z "${APPLE_API_ISSUER:-}" || -z "${APPLE_API_KEY_PATH:-}" ]]; then
    echo "No signing identity or App Store Connect key: not notarizing the app"
    return
  fi
  ditto -c -k --keepParent "$app" "$work/Anchor.zip"
  xcrun notarytool submit "$work/Anchor.zip" \
    --key "$APPLE_API_KEY_PATH" \
    --key-id "$APPLE_API_KEY" \
    --issuer "$APPLE_API_ISSUER" \
    --wait
  # Fails if Apple rejected the app: there is no ticket to staple.
  xcrun stapler staple "$app"
}

build_dmg() {
  rm -rf "$(dirname "$dmg")"
  mkdir -p "$work/dmg" "$(dirname "$dmg")"
  ditto "$app" "$work/dmg/Anchor.app"
  ln -s /Applications "$work/dmg/Applications"
  # On CI runners, hdiutil can find its own scratch volume busy.
  local attempt
  for attempt in 1 2 3; do
    if hdiutil create -volname Anchor -srcfolder "$work/dmg" -fs HFS+ -format UDZO -ov "$dmg"; then
      break
    elif [[ "$attempt" -eq 3 ]]; then
      return 1
    fi
    sleep 5
  done
  if [[ -n "$identity" ]]; then
    codesign --force --timestamp --sign "$identity" "$dmg"
  fi
}

assemble_app
sign_app
notarize_app
echo "Built $app"
if [[ "$make_dmg" == true ]]; then
  build_dmg
  echo "Built $dmg"
fi
