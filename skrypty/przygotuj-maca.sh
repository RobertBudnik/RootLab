#!/bin/bash
# Jednorazowe przygotowanie Maca do pracy nad RootLab: narzędzia, logowanie do GitHuba,
# repozytorium git i zależności. Uruchom z folderu projektu:
#   bash skrypty/przygotuj-maca.sh
# Można uruchamiać wiele razy: instaluje tylko to, czego brakuje.
set -euo pipefail
cd "$(dirname "$0")/.."

REPO=RobertBudnik/try_hack_me_for_beginners
krok() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
ok() { printf '    ✓ %s\n' "$*"; }
stop() { printf '\n\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(uname -s)" = Darwin ] || stop "Ten skrypt jest dla macOS."
[ "$(uname -m)" = arm64 ] || stop "RootLab buduje się na Macu z Apple Silicon (M1 lub nowszym)."

krok "Narzędzia Xcode (kompilator i git)"
if xcode-select -p >/dev/null 2>&1; then ok "są"; else
  xcode-select --install || true
  stop "Otworzyło się okno instalacji narzędzi Xcode. Dokończ instalację i uruchom ten skrypt jeszcze raz."
fi

krok "Homebrew"
if ! command -v brew >/dev/null 2>&1 && [ -x /opt/homebrew/bin/brew ]; then eval "$(/opt/homebrew/bin/brew shellenv)"; fi
if command -v brew >/dev/null 2>&1; then ok "jest"; else
  echo "    Instaluję Homebrew. Zapyta o hasło do Maca."
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  eval "$(/opt/homebrew/bin/brew shellenv)"
fi
# Żeby brew, node i gh działały też w każdym nowym oknie Terminala.
if ! grep -q 'brew shellenv' "$HOME/.zprofile" 2>/dev/null; then
  # shellcheck disable=SC2016 # ma się rozwinąć dopiero w nowym oknie Terminala
  echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> "$HOME/.zprofile"
fi

krok "Node.js 22.12 lub nowszy"
node_ok() {
  command -v node >/dev/null 2>&1 &&
    node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 12) ? 0 : 1)'
}
if ! node_ok; then brew install node; fi
node_ok || stop "Node $(node -v 2>/dev/null) jest za stary, a ten z Homebrew nie jest pierwszy w PATH. Usuń starszą instalację Node albo przełącz wersję (np. nvm use 22)."
ok "node $(node -v)"

krok "GitHub CLI (gh)"
command -v gh >/dev/null 2>&1 || brew install gh
if gh auth status >/dev/null 2>&1; then ok "zalogowany"; else
  echo "    Zaloguj się do GitHuba w przeglądarce, która się otworzy."
  gh auth login --hostname github.com --git-protocol https --web
fi
gh auth setup-git >/dev/null
ok "git używa logowania z gh"

krok "Repozytorium git"
if [ -d .git ]; then ok "jest ($(pwd))"; else
  # Folder z rozpakowanego ZIP-a nie ma historii, więc nie da się w nim pobierać zmian ani wydawać.
  dest="$HOME/try_hack_me_for_beginners"
  [ -e "$dest" ] && stop "Ten folder to rozpakowany ZIP, a $dest już istnieje. Przejdź tam (cd $dest) i uruchom skrypt jeszcze raz."
  gh repo clone "$REPO" "$dest"
  cd "$dest"
  ok "pobrane do $dest. Od teraz pracuj w tym folderze, a ZIP-a możesz usunąć."
fi

krok "Podpis commitów"
if [ -n "$(git config --global user.name || true)" ] && [ -n "$(git config --global user.email || true)" ]; then
  ok "$(git config --global user.name) <$(git config --global user.email)>"
else
  read -r -p "    Imię i nazwisko do commitów: " name
  read -r -p "    E-mail do commitów: " email
  git config --global user.name "$name"
  git config --global user.email "$email"
  ok "$name <$email>"
fi

krok "Zależności projektu"
npm ci
ok "zainstalowane"

cat <<EOF

Gotowe. W folderze $(pwd):
  npm start            uruchamia RootLab ze źródeł
  npm run aktualizuj   pobiera najnowsze zmiany z GitHuba
  npm run wydanie      buduje .dmg i publikuje wydanie na GitHubie
EOF
