#!/usr/bin/env bash
# Takes the screenshots of the website from website/sample. Needs Google Chrome.
set -euo pipefail
cd "$(dirname "$0")/.."
chrome="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
port=5191
tmp=$(mktemp -d)
npx spectrail build --config website/sample/spectrail.config.mjs
python3 -m http.server "$port" --bind 127.0.0.1 -d website/sample/.spectrail/dist >/dev/null 2>&1 &
server=$!
trap 'kill "$server"; rm -rf "$tmp"' EXIT
sleep 1

# shot <name> <path> <width,height>
shot() {
  "$chrome" --headless=new --user-data-dir="$tmp/$1" --hide-scrollbars --force-device-scale-factor=2 \
    --window-size="$3" --virtual-time-budget=4000 --screenshot="website/public/shots/$1.png" \
    "http://127.0.0.1:$port$2" 2>/dev/null
}
shot board /board/ 1500,640
shot spec /specs/todo/items/ 1360,800
shot vocabulary /vocabulary/ 1360,800
