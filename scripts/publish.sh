#!/usr/bin/env bash
# Publishes each package to npm, `spectrail` last, because it needs the others.
# It skips a version that is on npm already, so a rerun repairs a partial release.
set -euo pipefail
cd "$(dirname "$0")/.."
errors=$(mktemp)

# on_npm <name> <version>: true when npm has this version. `npm view` fails with E404
# for a missing one. Another failure, such as a network error, stops the release.
on_npm() {
  local found
  if found=$(npm view "$1@$2" version 2>"$errors"); then
    [ "$found" = "$2" ] && return 0
    [ -z "$found" ] && return 1
  elif grep -q 'code E404' "$errors"; then
    return 1
  fi
  echo "Cannot find out if $1@$2 is on npm: $found" >&2
  cat "$errors" >&2
  exit 1
}

for dir in packages/{core,kanban,pen,reader,vocabulary,spectrail}; do
  name=$(node -p "require('./$dir/package.json').name")
  version=$(node -p "require('./$dir/package.json').version")
  if on_npm "$name" "$version"; then
    echo "$name@$version is on npm already"
  else
    npm publish --workspace "$dir" --provenance --access public
  fi
done
