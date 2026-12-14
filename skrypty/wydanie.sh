#!/bin/bash
# Buduje RootLab (.dmg) i publikuje wydanie na GitHubie: npm run wydanie
# Numer wersji bierze z package.json, więc najpierw podnieś go i scal zmiany do main.
set -euo pipefail
cd "$(dirname "$0")/.."

REPO=RobertBudnik/try_hack_me_for_beginners
krok() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
stop() { printf '\n\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

{ command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; } || stop "Najpierw uruchom: bash skrypty/przygotuj-maca.sh"
[ -d .git ] || stop "To nie jest repozytorium git (rozpakowany ZIP?). Uruchom: bash skrypty/przygotuj-maca.sh"
[ "$(git branch --show-current)" = main ] || stop "Wydanie robi się z gałęzi main. Przełącz się: git switch main"
[ -z "$(git status --porcelain)" ] || stop "Masz niezapisane zmiany (pokaże je git status). Zapisz je w commicie albo cofnij."

krok "Najnowszy main z GitHuba"
git pull --ff-only origin main
git fetch --tags --quiet origin
[ -z "$(git rev-list origin/main..HEAD)" ] || stop "Masz commity, których nie ma na GitHubie. Najpierw je wypchnij: git push"

V=$(node -p 'require("./package.json").version')
TAG="v$V"
if gh release view "$TAG" --repo "$REPO" >/dev/null 2>&1; then
  stop "Wydanie $TAG już jest. Podnieś wersję w package.json, scal do main i spróbuj jeszcze raz."
fi

krok "Zależności"
npm ci

krok "Budowanie RootLab $V"
rm -rf dist
npm run dist
DMG="dist/RootLab-$V-arm64.dmg"
# Z .zip korzysta aktualizacja w aplikacji i skrypty/instaluj.sh.
ZIP="dist/RootLab-$V-arm64-mac.zip"
for f in "$DMG" "$ZIP"; do [ -f "$f" ] || stop "Nie powstał plik $f."; done

krok "Opis wydania"
PREV=$(gh release view --repo "$REPO" --json tagName --jq .tagName 2>/dev/null || true)
NOTES=$(mktemp)
trap 'rm -f "$NOTES"' EXIT
{
  echo "## Co nowego w $V${PREV:+ (od ${PREV#v})}"
  echo
  BASE=""
  if [ -n "$PREV" ] && git rev-parse --quiet --verify "refs/tags/$PREV" >/dev/null; then
    if git merge-base --is-ancestor "$PREV" HEAD; then BASE=$PREV; else
      # Historia main bywała przepisywana, więc tag może wskazywać starą kopię commita: szukaj po tytule.
      subj=$(git log -1 --format=%s "$PREV")
      # awk czyta do końca zamiast "exit": inaczej git log dostaje SIGPIPE i pipefail przerywa skrypt.
      BASE=$(git log --format='%H %s' HEAD | awk -v s="$subj" '!f && substr($0, 42) == s { print $1; f = 1 }')
    fi
  fi
  if [ -n "$BASE" ]; then
    git log --no-merges --format='- %s' "$BASE..HEAD"
  else
    git log --no-merges --max-count=10 --format='- %s'
  fi
  echo
  echo 'Masz już RootLab? Zaktualizujesz go z samej aplikacji, przyciskiem „Zaktualizuj” u góry okna.'
  echo
  echo 'Instalacja bez zezwalania w Ustawieniach systemowych, w Terminalu:'
  echo
  echo '```bash'
  echo "curl -fsSL https://raw.githubusercontent.com/$REPO/main/skrypty/instaluj.sh | bash"
  echo '```'
  echo
  echo 'Albo pobierz plik .dmg niżej i przeciągnij RootLab do Aplikacji. Wtedy za pierwszym razem: Ustawienia systemowe → Prywatność i ochrona → „Otwórz mimo to”.'
} > "$NOTES"
cat "$NOTES"

krok "Publikacja na GitHubie"
gh release create "$TAG" "$DMG" "$ZIP" --repo "$REPO" --target main --title "RootLab $V" --notes-file "$NOTES"
echo
echo "Gotowe: https://github.com/$REPO/releases/tag/$TAG"
echo "Opis wydania możesz poprawić na tej stronie (Edit)."
