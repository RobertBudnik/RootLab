#!/bin/bash
# One-time setup of a Mac for working on RootLab: tools, signing in to GitHub,
# the git repository and the dependencies. Run it from the project folder:
#   bash scripts/setup-mac.sh
# You can run it many times: it installs only what is missing.
set -euo pipefail
cd "$(dirname "$0")/.."

REPO=RobertBudnik/try_hack_me_for_beginners
step() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
ok() { printf '    ✓ %s\n' "$*"; }
stop() { printf '\n\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(uname -s)" = Darwin ] || stop "This script is for macOS."
[ "$(uname -m)" = arm64 ] || stop "RootLab is built on a Mac with Apple Silicon (M1 or newer)."

step "Xcode tools (compiler and git)"
if xcode-select -p >/dev/null 2>&1; then ok "found"; else
  xcode-select --install || true
  stop "The window that installs the Xcode tools has opened. Finish the installation and run this script again."
fi

step "Homebrew"
if ! command -v brew >/dev/null 2>&1 && [ -x /opt/homebrew/bin/brew ]; then eval "$(/opt/homebrew/bin/brew shellenv)"; fi
if command -v brew >/dev/null 2>&1; then ok "found"; else
  echo "    Installing Homebrew. You will be asked for your Mac password."
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  eval "$(/opt/homebrew/bin/brew shellenv)"
fi
# So that brew, node and gh also work in every new Terminal window.
if ! grep -q 'brew shellenv' "$HOME/.zprofile" 2>/dev/null; then
  # shellcheck disable=SC2016 # it should expand only in a new Terminal window
  echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> "$HOME/.zprofile"
fi

step "Node.js 22.12 or newer"
node_ok() {
  command -v node >/dev/null 2>&1 &&
    node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 12) ? 0 : 1)'
}
if ! node_ok; then brew install node; fi
node_ok || stop "Node $(node -v 2>/dev/null) is too old, and the one from Homebrew is not first in PATH. Remove the older Node installation or switch the version (e.g. nvm use 22)."
ok "node $(node -v)"

step "GitHub CLI (gh)"
command -v gh >/dev/null 2>&1 || brew install gh
if gh auth status >/dev/null 2>&1; then ok "signed in"; else
  echo "    Sign in to GitHub in the browser window that opens."
  gh auth login --hostname github.com --git-protocol https --web
fi
gh auth setup-git >/dev/null
ok "git uses the gh sign-in"

step "Git repository"
if [ -d .git ]; then ok "found ($(pwd))"; else
  # A folder from an unpacked ZIP has no history, so you cannot pull changes or make a release in it.
  dest="$HOME/try_hack_me_for_beginners"
  [ -e "$dest" ] && stop "This folder is an unpacked ZIP, and $dest already exists. Go there (cd $dest) and run the script again."
  gh repo clone "$REPO" "$dest"
  cd "$dest"
  ok "cloned to $dest. Work in that folder from now on. You can delete the ZIP."
fi

step "Commit author"
if [ -n "$(git config --global user.name || true)" ] && [ -n "$(git config --global user.email || true)" ]; then
  ok "$(git config --global user.name) <$(git config --global user.email)>"
else
  read -r -p "    Name for commits: " name
  read -r -p "    E-mail for commits: " email
  git config --global user.name "$name"
  git config --global user.email "$email"
  ok "$name <$email>"
fi

step "Project dependencies"
npm ci
ok "installed"

cat <<EOF

Done. In the folder $(pwd):
  npm start         runs RootLab from source
  npm run update    downloads the latest changes from GitHub
  npm run release   builds the .dmg and publishes a GitHub release
EOF
