#!/bin/bash
# Builds RootLab (.dmg) and publishes a GitHub release: npm run release
# The version number comes from package.json, so raise it first and merge the changes into main.
set -euo pipefail
cd "$(dirname "$0")/.."

REPO=RobertBudnik/try_hack_me_for_beginners
step() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
stop() { printf '\n\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

{ command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; } || stop "First run: bash scripts/setup-mac.sh"
[ -d .git ] || stop "This is not a git repository (an unpacked ZIP?). Run: bash scripts/setup-mac.sh"
[ "$(git branch --show-current)" = main ] || stop "Releases are made from the main branch. Switch to it: git switch main"
[ -z "$(git status --porcelain)" ] || stop "You have uncommitted changes (see git status). Commit them or undo them."

step "Latest main from GitHub"
git pull --ff-only origin main
git fetch --tags --quiet origin
[ -z "$(git rev-list origin/main..HEAD)" ] || stop "You have commits that are not on GitHub. Push them first: git push"

V=$(node -p 'require("./package.json").version')
TAG="v$V"
if gh release view "$TAG" --repo "$REPO" >/dev/null 2>&1; then
  stop "Release $TAG already exists. Raise the version in package.json, merge it into main and try again."
fi

step "Dependencies"
npm ci

step "Building RootLab $V"
rm -rf dist
npm run dist
DMG="dist/RootLab-$V-arm64.dmg"
# The .zip is used by the in-app update and by scripts/install.sh.
ZIP="dist/RootLab-$V-arm64-mac.zip"
for f in "$DMG" "$ZIP"; do [ -f "$f" ] || stop "The file $f was not created."; done

step "Release notes"
PREV=$(gh release view --repo "$REPO" --json tagName --jq .tagName 2>/dev/null || true)
NOTES=$(mktemp)
trap 'rm -f "$NOTES"' EXIT
{
  echo "## What is new in $V${PREV:+ (since ${PREV#v})}"
  echo
  BASE=""
  if [ -n "$PREV" ] && git rev-parse --quiet --verify "refs/tags/$PREV" >/dev/null; then
    if git merge-base --is-ancestor "$PREV" HEAD; then BASE=$PREV; else
      # The history of main was rewritten in the past, so a tag may point to an old copy of a commit: search by title.
      subj=$(git log -1 --format=%s "$PREV")
      # awk reads to the end instead of using "exit": otherwise git log gets SIGPIPE and pipefail stops the script.
      BASE=$(git log --format='%H %s' HEAD | awk -v s="$subj" '!f && substr($0, 42) == s { print $1; f = 1 }')
    fi
  fi
  if [ -n "$BASE" ]; then
    git log --no-merges --format='- %s' "$BASE..HEAD"
  else
    git log --no-merges --max-count=10 --format='- %s'
  fi
  echo
  echo 'Do you already have RootLab? Update it from the app with the “Update” button at the top of the window.'
  echo
  echo 'Installation in Terminal, with no need to allow the app in System Settings:'
  echo
  echo '```bash'
  echo "curl -fsSL https://raw.githubusercontent.com/$REPO/main/scripts/install.sh | bash"
  echo '```'
  echo
  echo 'Or download the .dmg file below and drag RootLab to Applications. In that case, the first time go to: System Settings → Privacy & Security → “Open Anyway”.'
} > "$NOTES"
cat "$NOTES"

step "Publishing on GitHub"
gh release create "$TAG" "$DMG" "$ZIP" --repo "$REPO" --target main --title "RootLab $V" --notes-file "$NOTES"
echo
echo "Done: https://github.com/$REPO/releases/tag/$TAG"
echo "You can correct the release notes on that page (Edit)."
