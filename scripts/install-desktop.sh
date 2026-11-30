#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd -P)"
target_dir="$repo_root/target"
source_app="$target_dir/release/bundle/macos/Anchor.app"
install_dir="${ANCHOR_INSTALL_DIR:-/Applications}"
install_dir="${install_dir%/}"
if [[ -z "$install_dir" ]]; then
  install_dir="/"
fi
installed_app="$install_dir/Anchor.app"

require_stopped() {
  if pgrep -x 'anchor-desktop|anchor-server' >/dev/null; then
    echo "Quit Anchor (including any development instance) before installing." >&2
    exit 1
  fi
}

verify_signature() {
  local app_path="$1"
  if [[ "$verify_codesign" == true ]]; then
    codesign --verify --deep --strict "$app_path"
  fi
}

require_stopped
cd "$repo_root"
# Keep both the build and cleanup confined to this checkout.
CARGO_TARGET_DIR="$target_dir" bun run build --filter=anchor-desktop
if [[ ! -d "$source_app" ]]; then
  echo "Expected built app bundle at $source_app" >&2
  exit 1
fi

verify_codesign=true
if [[ -z "${APPLE_SIGNING_IDENTITY:-}" && ! -d "$source_app/Contents/_CodeSignature" ]]; then
  verify_codesign=false
  echo "Note: $source_app is unsigned (APPLE_SIGNING_IDENTITY is not set); skipping codesign verification." >&2
fi
verify_signature "$source_app"

# Stage on the destination filesystem so replacement uses renames. Keep any
# previous app (including a legacy lowercase anchor.app) until the installed
# copy passes verification.
staging="$(mktemp -d "$install_dir/.anchor-install.XXXXXX")"
mkdir -p "$staging/previous"
committed=false
replaced=false
backed_up_names=()
cleanup() {
  local status=$?
  local restore_failed=false
  if [[ "$committed" == false ]]; then
    if [[ "$replaced" == true ]]; then
      rm -rf "$installed_app"
    fi
    if [[ ${#backed_up_names[@]} -gt 0 ]]; then
      local name
      for name in "${backed_up_names[@]}"; do
        if [[ -e "$staging/previous/$name" || -L "$staging/previous/$name" ]]; then
          if ! mv "$staging/previous/$name" "$install_dir/$name"; then
            echo "Could not restore the previous app; it remains at $staging/previous/$name" >&2
            restore_failed=true
          fi
        fi
      done
    fi
  fi
  if [[ "$restore_failed" == true ]]; then
    return 1
  fi
  rm -rf "$staging"
  return "$status"
}
trap cleanup EXIT

ditto "$source_app" "$staging/Anchor.app"
verify_signature "$staging/Anchor.app"
require_stopped

# Back up any existing Anchor.app or legacy case-variant anchor.app before
# swapping so case-insensitive APFS updates the directory casing cleanly and
# case-sensitive filesystems do not leave a stale anchor.app behind.
while IFS= read -r -d '' existing_app; do
  name="$(basename "$existing_app")"
  mv "$existing_app" "$staging/previous/$name"
  backed_up_names+=("$name")
done < <(find -H "$install_dir" -maxdepth 1 -mindepth 1 \( -name 'Anchor.app' -o -name 'anchor.app' \) -print0)

if [[ -e "$installed_app" || -L "$installed_app" ]]; then
  mv "$installed_app" "$staging/previous/Anchor.app"
  backed_up_names+=("Anchor.app")
fi

mv "$staging/Anchor.app" "$installed_app"
replaced=true
verify_signature "$installed_app"
committed=true

# Only discard build artifacts after a successful, verified installation.
cargo clean --target-dir "$target_dir"
echo "Installed $installed_app and removed the Rust build cache."
