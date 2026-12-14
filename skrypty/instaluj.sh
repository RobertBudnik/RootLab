#!/bin/bash
# Instaluje albo aktualizuje RootLab w folderze Aplikacje prosto z najnowszego wydania na GitHubie:
#   curl -fsSL https://raw.githubusercontent.com/RobertBudnik/try_hack_me_for_beginners/main/skrypty/instaluj.sh | bash
# Plik pobrany przez curl nie dostaje znacznika kwarantanny (robi to tylko przeglądarka),
# więc RootLab uruchamia się bez „Otwórz mimo to” w Ustawieniach systemowych.
set -euo pipefail

REPO=RobertBudnik/try_hack_me_for_beginners
DEST=/Applications/RootLab.app
krok() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
stop() { printf '\n\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

# Całość w funkcji: przy "curl | bash" nic się nie wykona, dopóki skrypt nie przyjdzie w całości.
main() {
[ "$(uname -s)" = Darwin ] || stop "RootLab działa na macOS."
[ "$(uname -m)" = arm64 ] || stop "RootLab wymaga Maca z Apple Silicon (M1 lub nowszego)."

krok "Najnowsze wydanie na GitHubie"
release=$(curl -fsSL -H 'Accept: application/vnd.github+json' "https://api.github.com/repos/$REPO/releases/latest") ||
  stop "Nie udało się połączyć z GitHubem. Sprawdź internet."
# JSON czyta JavaScript wbudowany w macOS (osascript), bez doinstalowywania jq.
read -r version url sum < <(osascript -l JavaScript - "$release" <<'JS'
function run(argv) {
  const r = JSON.parse(argv[0]);
  const v = String(r.tag_name).replace(/^v/, '');
  const z = (r.assets || []).find((a) => a.name === `RootLab-${v}-arm64-mac.zip`);
  return z && /^sha256:[0-9a-f]{64}$/.test(z.digest || '') ? `${v} ${z.browser_download_url} ${z.digest.slice(7)}` : '';
}
JS
) || true
[ -n "${url:-}" ] || stop "Najnowsze wydanie nie ma pliku .zip z aplikacją. Pobierz .dmg ze strony https://github.com/$REPO/releases/latest"
case "$url" in "https://github.com/$REPO/releases/download/"*) ;; *) stop "Nieoczekiwany adres pliku: $url" ;; esac
echo "    RootLab $version"

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

krok "Pobieranie"
curl -fL --progress-bar -o "$TMP/RootLab.zip" "$url"
[ "$(shasum -a 256 "$TMP/RootLab.zip" | cut -d' ' -f1)" = "$sum" ] || stop "Suma kontrolna pobranego pliku się nie zgadza. Spróbuj jeszcze raz."
echo "    ✓ suma SHA-256 zgodna z GitHubem"
ditto -x -k "$TMP/RootLab.zip" "$TMP/app"
[ -d "$TMP/app/RootLab.app" ] || stop "W pobranym pliku nie ma RootLab.app."

krok "Instalacja w $DEST"
if pgrep -xq RootLab; then
  echo "    Zamykam działający RootLab."
  osascript -e 'tell application "RootLab" to quit' >/dev/null 2>&1 || true
  for _ in $(seq 1 600); do pgrep -xq RootLab || break; sleep 0.1; done
  pgrep -xq RootLab && stop "RootLab nadal działa. Zamknij go i uruchom ten skrypt jeszcze raz."
fi
SUDO=""
[ -w /Applications ] && { [ ! -e "$DEST" ] || [ -w "$DEST" ]; } || SUDO=sudo
[ -n "$SUDO" ] && echo "    Folder Aplikacje wymaga uprawnień administratora. Zapyta o hasło do Maca."
$SUDO rm -rf "$DEST"
$SUDO mv "$TMP/app/RootLab.app" "$DEST"
# Wersja zainstalowana wcześniej z .dmg z przeglądarki mogła zostawić znacznik kwarantanny.
$SUDO xattr -dr com.apple.quarantine "$DEST" 2>/dev/null || true
echo "    ✓ zainstalowane"

open "$DEST"
printf '\nGotowe. RootLab %s jest w Aplikacjach. Kolejne wersje zainstalujesz z samej aplikacji.\n' "$version"
}

main "$@"
