#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

tag=${1:?usage: pack-release.sh vX.Y.Z /absolute/new-output-dir}
out=${2:?usage: pack-release.sh vX.Y.Z /absolute/new-output-dir}
version=$(node -p 'require("./package.json").version')
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$tag" == "v$version" && "$out" == /* ]] || {
  echo "Release tag must match the stable package version; output path must be absolute." >&2
  exit 1
}
archive="otakuroom-canvas-renderer-$version.tgz"
mkdir -- "$out"
scratch=$(mktemp -d)
npm pack --ignore-scripts --pack-destination "$out"
npm pack --ignore-scripts --pack-destination "$scratch"
cmp "$out/$archive" "$scratch/$archive"
(cd "$out"; sha256sum "$archive" > "$archive.sha256"; sha256sum --check "$archive.sha256")
# Both the temp build and official release use the package's source-only whitelist.
tar -tzf "$out/$archive" | LC_ALL=C sort
