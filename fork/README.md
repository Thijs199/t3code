# This fork

The official T3 Code desktop app, on its nightly updates, with one change to its web UI. When you
open a thread, it reads the answers you have not seen aloud and highlights each word as it is
spoken. Speech plays at your own reading speed. Turn both on in **Settings → Voice → Read aloud**.

The fork changes only the web frontend. The desktop app loads it as a custom frontend
(docs/user/custom-frontends.md) and keeps updating itself from the official nightly channel.

## How it stays current

`read-aloud` is the product branch: upstream release tags plus this fork's commits. Each time the
desktop app starts a backend, the `t3code-fork-frontend` user service runs `update-frontend.sh`.
The script merges `origin/read-aloud` into the upstream tag of the installed version, builds
`apps/web`, and swaps the build into `~/.local/share/t3code-fork/frontend`. The window then
reloads.

If the merge conflicts or the build fails, the script builds the plain release instead and sends
a desktop notification. To fix it, merge the new tag into `read-aloud`, resolve the conflicts, and
push. The next run picks up the fix.

## Setup

1. Run `fork/install.sh`. It installs the script and its units, and builds the frontend once
   (about a minute; the first run also installs dependencies).
2. In the desktop app, open **View → Use Custom Frontend…** (tap Alt to show the menu), paste
   `~/.local/share/t3code-fork/frontend` as a full path, and choose **Trust and Use**.

**View → Restore Bundled Frontend** switches back at any time.
