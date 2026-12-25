#!/usr/bin/env bash
# Packs target/release/anchor as target/release/anchor-darwin-arm64.tar.gz.
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd -P)"
release="$repo_root/target/release"

version="$("$repo_root/scripts/version.sh")"
built="$("$release/anchor" --version)"
if [[ "$built" != "$version" ]]; then
  echo "Expected version $version, but the built command says $built" >&2
  exit 1
fi

COPYFILE_DISABLE=1 tar -C "$release" -czf "$release/anchor-darwin-arm64.tar.gz" anchor
echo "Built $release/anchor-darwin-arm64.tar.gz"
