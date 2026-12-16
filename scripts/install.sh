#!/bin/bash
# Installs or updates RootLab in the Applications folder from the latest GitHub release:
#   curl -fsSL https://raw.githubusercontent.com/RobertBudnik/try_hack_me_for_beginners/main/scripts/install.sh | bash
# A file downloaded with curl does not get the quarantine mark (only browsers add it),
# so RootLab opens without “Open Anyway” in System Settings.
set -euo pipefail

REPO=RobertBudnik/try_hack_me_for_beginners
DEST=/Applications/RootLab.app
step() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
stop() { printf '\n\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

# Everything is in a function: with "curl | bash" nothing runs until the whole script has arrived.
main() {
[ "$(uname -s)" = Darwin ] || stop "RootLab runs on macOS."
[ "$(uname -m)" = arm64 ] || stop "RootLab needs a Mac with Apple Silicon (M1 or newer)."

step "Latest release on GitHub"
release=$(curl -fsSL -H 'Accept: application/vnd.github+json' "https://api.github.com/repos/$REPO/releases/latest") ||
  stop "Could not connect to GitHub. Check your internet connection."
# The JSON is read by the JavaScript built into macOS (osascript), so jq is not needed.
read -r version url sum < <(osascript -l JavaScript - "$release" <<'JS'
function run(argv) {
  const r = JSON.parse(argv[0]);
  const v = String(r.tag_name).replace(/^v/, '');
  const z = (r.assets || []).find((a) => a.name === `RootLab-${v}-arm64-mac.zip`);
  return z && /^sha256:[0-9a-f]{64}$/.test(z.digest || '') ? `${v} ${z.browser_download_url} ${z.digest.slice(7)}` : '';
}
JS
) || true
[ -n "${url:-}" ] || stop "The latest release has no .zip file with the app. Download the .dmg from https://github.com/$REPO/releases/latest"
case "$url" in "https://github.com/$REPO/releases/download/"*) ;; *) stop "Unexpected file address: $url" ;; esac
echo "    RootLab $version"

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

step "Downloading"
curl -fL --progress-bar -o "$TMP/RootLab.zip" "$url"
[ "$(shasum -a 256 "$TMP/RootLab.zip" | cut -d' ' -f1)" = "$sum" ] || stop "The checksum of the downloaded file does not match. Try again."
echo "    ✓ SHA-256 checksum matches GitHub"
ditto -x -k "$TMP/RootLab.zip" "$TMP/app"
[ -d "$TMP/app/RootLab.app" ] || stop "The downloaded file does not contain RootLab.app."

step "Installing to $DEST"
if pgrep -xq RootLab; then
  echo "    Closing RootLab, which is running."
  osascript -e 'tell application "RootLab" to quit' >/dev/null 2>&1 || true
  for _ in $(seq 1 600); do pgrep -xq RootLab || break; sleep 0.1; done
  pgrep -xq RootLab && stop "RootLab is still running. Close it and run this script again."
fi
SUDO=""
[ -w /Applications ] && { [ ! -e "$DEST" ] || [ -w "$DEST" ]; } || SUDO=sudo
[ -n "$SUDO" ] && echo "    The Applications folder needs administrator rights. You will be asked for your Mac password."
$SUDO rm -rf "$DEST"
$SUDO mv "$TMP/app/RootLab.app" "$DEST"
# A version installed earlier from a .dmg downloaded with a browser may have left the quarantine mark.
$SUDO xattr -dr com.apple.quarantine "$DEST" 2>/dev/null || true
echo "    ✓ installed"

open "$DEST"
printf '\nDone. RootLab %s is in Applications. You can install the next versions from the app itself.\n' "$version"
}

main "$@"
