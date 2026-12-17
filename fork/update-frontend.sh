#!/usr/bin/env bash
# Keeps this fork's web frontend matched to the T3 Code desktop app that is installed, so the app
# itself keeps taking official nightly updates. Run by t3code-fork-frontend.service whenever the
# desktop's backend starts. It merges the fork branch into the upstream release tag of the
# installed version, builds apps/web, and swaps the build into the custom frontend folder.
# When the merge conflicts or the build fails, it builds the plain release instead, so the window
# never runs a frontend older than its backend, and says so in a desktop notification.
set -euo pipefail

REPO="${T3CODE_FORK_REPO:-$HOME/Documents/personal_projects/t3code}"
BRANCH="${T3CODE_FORK_BRANCH:-origin/read-aloud}"
STATE_DIR="${T3CODE_FORK_STATE:-$HOME/.local/share/t3code-fork}"
WORKTREE="$STATE_DIR/worktree"
FRONTEND="$STATE_DIR/frontend"
RUNTIME_JSON="${T3CODE_RUNTIME_JSON:-$HOME/.t3/userdata/server-runtime.json}"
BUILT_STAMP="$STATE_DIR/built-version"
FORCE="${1:-}"

notify() {
  echo "$1: $2"
  command -v notify-send >/dev/null && notify-send --app-name="T3 Code fork" "$1" "$2" || true
}

version="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["serverVersion"])' "$RUNTIME_JSON")"
tag="v$version"
git -C "$REPO" fetch --quiet origin
want="$version $(git -C "$REPO" rev-parse "$BRANCH" 2>/dev/null || echo none)"
if [[ "$FORCE" != "--force" && -f "$FRONTEND/index.html" && "$(cat "$BUILT_STAMP" 2>/dev/null)" == "$want" ]]; then
  echo "Frontend already built for $want"
  exit 0
fi

git -C "$REPO" fetch --quiet upstream "refs/tags/$tag:refs/tags/$tag" || {
  notify "T3 Code fork not updated" "No upstream tag $tag: the installed app may be a local or preview build. Keeping the previous frontend."
  exit 1
}

if [[ ! -d "$WORKTREE" ]]; then
  git -C "$REPO" worktree add --quiet --detach "$WORKTREE" "$tag"
fi
cd "$WORKTREE"
git merge --abort >/dev/null 2>&1 || true
git checkout --quiet --force --detach "$tag"
git clean --quiet -fdx -e node_modules -e '**/node_modules'

mode="fork"
if ! git -c user.name="T3 Code fork updater" -c user.email="fork-updater@localhost" \
  merge --quiet --no-edit "$BRANCH" >/dev/null; then
  git merge --abort
  mode="stock"
fi

build() {
  # Vite+ provides the Node and pnpm versions the checkout pins.
  # shellcheck disable=SC1091
  . "$HOME/.config/vite-plus/env"
  local node pnpm
  node="$(python3 -c 'import json; print(json.load(open("package.json"))["engines"]["node"])')"
  pnpm="$(python3 -c 'import json; print(json.load(open("package.json"))["packageManager"])')"
  vp env exec --node "$node" --package-manager "$pnpm" -- bash -c 'vp i --frozen-lockfile && cd apps/web && vp build'
}

if ! build; then
  if [[ "$mode" == "stock" ]]; then
    notify "T3 Code fork not updated" "Building $tag failed. Keeping the previous frontend; see journalctl --user -u t3code-fork-frontend."
    exit 1
  fi
  git checkout --quiet --force --detach "$tag"
  mode="stock"
  build || {
    notify "T3 Code fork not updated" "Building $tag failed. Keeping the previous frontend; see journalctl --user -u t3code-fork-frontend."
    exit 1
  }
fi

# The desktop app reloads when index.html changes, so it is written last.
mkdir -p "$FRONTEND"
rsync -a --delete --exclude index.html apps/web/dist/ "$FRONTEND/"
cp apps/web/dist/index.html "$FRONTEND/.index.html.new"
mv -f "$FRONTEND/.index.html.new" "$FRONTEND/index.html"
echo "$want" >"$BUILT_STAMP"

if [[ "$mode" == "fork" ]]; then
  echo "Built the fork for $tag"
else
  notify "T3 Code fork paused" "The fork's changes do not merge cleanly into $tag, so the plain $tag frontend is running. Ask an agent to merge $tag into the fork branch (docs/user/custom-frontends.md)."
fi
