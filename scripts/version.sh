#!/usr/bin/env bash
# Prints Anchor's version, which is the core package's.
set -euo pipefail

manifest="$(dirname "$0")/../packages/core/package.blood"
version="$(sed -nE 's/^    version: "([0-9]+\.[0-9]+\.[0-9]+[^"]*)"$/\1/p' "$manifest")"
if [[ -z "$version" ]]; then
  echo "No version in $manifest" >&2
  exit 1
fi
echo "$version"
