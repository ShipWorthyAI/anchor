#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd -P)"
target_dir="$repo_root/target"
source_app="$target_dir/release/bundle/macos/anchor.app"
install_dir="${ANCHOR_INSTALL_DIR:-/Applications}"
installed_app="$install_dir/anchor.app"

require_stopped() {
  if pgrep -x 'anchor-desktop|anchor-server' >/dev/null; then
    echo "Quit Anchor (including any development instance) before installing." >&2
    exit 1
  fi
}

require_stopped
cd "$repo_root"
# Keep both the build and cleanup confined to this checkout.
CARGO_TARGET_DIR="$target_dir" bun run build --filter=anchor-desktop
codesign --verify --deep --strict "$source_app"

# Stage on the destination filesystem so replacement uses renames. Keep the
# previous app until the installed copy passes signature verification.
staging="$(mktemp -d "$install_dir/.anchor-install.XXXXXX")"
committed=false
replaced=false
cleanup() {
  local status=$?
  if [[ "$committed" == false ]]; then
    if [[ "$replaced" == true ]]; then
      rm -rf "$installed_app"
    fi
    if [[ -e "$staging/previous.app" || -L "$staging/previous.app" ]]; then
      if ! mv "$staging/previous.app" "$installed_app"; then
        echo "Could not restore the previous app; it remains at $staging/previous.app" >&2
        return 1
      fi
    fi
  fi
  rm -rf "$staging"
  return "$status"
}
trap cleanup EXIT

ditto "$source_app" "$staging/anchor.app"
codesign --verify --deep --strict "$staging/anchor.app"
require_stopped
if [[ -e "$installed_app" || -L "$installed_app" ]]; then
  mv "$installed_app" "$staging/previous.app"
fi
mv "$staging/anchor.app" "$installed_app"
replaced=true
codesign --verify --deep --strict "$installed_app"
committed=true

# Only discard build artifacts after a successful, verified installation.
cargo clean --target-dir "$target_dir"
echo "Installed $installed_app and removed the Rust build cache."
