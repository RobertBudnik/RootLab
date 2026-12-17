# Architecture

How RootLab is built: which parts it has, how it sets up the machines, how it stores data, and how it checks that the tasks can be solved. The screens are described in the [screen guide](SCREENS.md).

## In short

RootLab is an [Electron](https://www.electronjs.org) app without an interface framework: plain HTML, CSS and JavaScript. The virtual machines are run by [Lima](https://lima-vm.io) on the virtualization built into macOS (`vz`). The course content, the accounts and the progress are all local.

```mermaid
flowchart LR
  subgraph Window["Window (renderer, sandbox)"]
    APP["app.js<br/>screens"]
    PANE["labpane.js<br/>lab panel, xterm.js"]
  end
  PRE["preload.js<br/>window.lab"]
  subgraph Main["Main process (Node.js)"]
    IPC["ipc.js"]
    STORE["store.js<br/>accounts, XP"]
    ORCH["orchestrator.js<br/>machines"]
    REM["reminder.js"]
    PTY["node-pty"]
  end
  subgraph Lima["Lima (vz)"]
    ATT["pa-lab-attacker<br/>Debian + Kali"]
    TGT["pa-lab-target<br/>Ubuntu, vulnerable services"]
    SOC["pa-lab-soc<br/>Ubuntu, logs and evidence"]
  end
  APP --> PRE
  PANE --> PRE
  PRE -->|IPC| IPC
  IPC --> STORE
  IPC --> ORCH
  IPC --> PTY
  REM --> STORE
  ORCH -->|limactl| Lima
  PTY -->|limactl shell| ATT
  ATT --> TGT
  ATT --> SOC
  TGT -->|rsyslog| SOC
```

## Repository structure

| Path | What it contains |
|---|---|
| `main.js` | app start: the window, the menu, and the theme set before the first paint |
| `preload.js` | the `window.lab` bridge: the only functions the window can call |
| `src/index.html`, `src/style.css` | the window layout and styles (dark, light, high contrast) |
| `src/theme.js`, `src/icons.js`, `src/fonts/` | the theme attribute, one set of line icons, and the bundled Inter font |
| `src/app.js` | all screens: sign-in, Learn, path, room, leaderboard, profile, statistics, settings |
| `src/labpane.js` | the lab panel and the terminal with tabs |
| `src/i18n.js` | interface texts in Polish and English |
| `lab/ipc.js` | IPC channels, the terminal, the reminder, cleanup on exit |
| `lab/updater.js` | checking, downloading and installing a new version from GitHub |
| `lab/orchestrator.js` | the life cycle of the machines: Lima, base images, copies, the session, SOC |
| `lab/store.js` | local-first progress: answers, XP, the streak, statistics, notes, cached on disk and merged with the cloud |
| `lab/auth.js` | Supabase Auth over fetch: sign-up, email-code verify, sign-in, password reset, session refresh |
| `lab/cloud.js`, `lab/cloud-config.json`, `supabase/` | cloud progress, the global leaderboard, SQL migrations and the delete-account edge function |
| `lab/content.js` | room content: lessons, questions, answers, hints |
| `lab/map.js` | the roadmap: paths, modules, coming-soon rooms, the unlock threshold |
| `lab/badges.js`, `lab/placement.js` | badges and the Fundamentals test |
| `lab/settings.js`, `lab/reminder.js` | settings and the evening reminder |
| `lab/browser.js` | SSH tunnels to the target's websites |
| `lab/messages.js` | messages of the lab engine (logs and errors) |
| `lab/cli.js` | controlling the lab from a terminal |
| `lab/scenarios/poligon/` | definitions of the machines and everything that runs on them |
| `scripts/` | installing the app, preparing a Mac for development, publishing a release |
| `test/verify-rooms.js` | solves every task on a live lab |

Some names in the code are Polish because users' data depends on them. For example, `poligon` means “training range”, `postep.json` is the local progress cache, and `firma` is the target's company website.

## The window and Electron security

The window runs with `contextIsolation: true` and `sandbox: true`. It has no access to Node.js or to files. [`preload.js`](../preload.js) exposes a `window.lab` object with specific functions, and each of them calls one IPC channel. The main process blocks navigation in the window (`will-navigate`) and opens links in the system browser.

The answers to tasks never reach the window. `store.content()` sends the room content without the list of answers, and it sends a hint only after the user reveals it. The main process grades the answers.

### IPC channels

| Group | Channels |
|---|---|
| Account | `user:get`, `user:register`, `user:login`, `user:logout`, `user:password`, `user:delete`, `user:onboarded` |
| Learning | `user:answer`, `user:hint`, `user:note`, `user:activity`, `user:leaderboard`, `user:global` |
| Fundamentals test | `placement:get`, `placement:submit` |
| Progress backup | `user:export`, `user:import` |
| Lab | `lab:state`, `lab:preflight`, `lab:start`, `lab:soc`, `lab:extend`, `lab:repair`, `lab:destroy`, `lab:disk`, `lab:removeAll`, `lab:browser` |
| Terminal | `term:open`, `term:input`, `term:resize`, `term:close`, `term:menu`, `clip:read`, `clip:write` |
| App | `settings:set`, `app:update`, `app:updateDownload`, `app:updateRestart`, `app:open` |

The main process sends these events to the window: `lab:change`, `lab:log`, `term:data`, `term:exit` and `app:updateProgress`.

## The lab

### Three machines

| Machine | System | Role |
|---|---|---|
| `attacker` | Debian 13 ARM64 with Kali packages (`kali-tools-top10`, nmap, hydra, sqlmap, gobuster, john, smbclient) | the learner's terminal |
| `target` | Ubuntu ARM64 | the target: FTP (vsftpd), SSH, SMTP and POP3, DNS, Samba, a company website, DVWA in Docker, services with flags, accounts for privilege escalation |
| `soc` | Ubuntu ARM64 | the analyst's server: rsyslog that collects the target's logs, case logs, evidence, and the tools `regula` (detection rules), `ioc` and `raport` (report) |

Every machine is described by a Lima YAML file in [`lab/scenarios/poligon/`](../lab/scenarios/poligon/). The target's services are installed by [`setup.sh`](../lab/scenarios/poligon/setup.sh), and the SOC server by [`soc-setup.sh`](../lab/scenarios/poligon/soc-setup.sh). The `soc-*.py` scripts generate the logs, the copy of the server, the traffic recording and the suspicious files for the SOC cases. They use a fixed random seed, so every learner gets the same evidence and the same answers.

### Base images and copies

```mermaid
sequenceDiagram
  participant U as Learner
  participant O as orchestrator.js
  participant L as limactl
  U->>O: Start lab
  O->>O: preflight (Apple Silicon, macOS 13.5+, 8 GB RAM, 20 GB disk)
  alt Lima is missing
    O->>O: download Lima and check SHA-256
  end
  loop target, attacker
    alt the fingerprint of the base is different
      O->>L: start pa-base-ROLE (cloud-init, provisioning)
      O->>L: stop, save the fingerprint to .ready
    end
    O->>L: clone pa-base-ROLE → pa-lab-ROLE
    O->>L: start pa-lab-ROLE
  end
  O->>L: shell attacker: curl to the target (do the services answer?)
  O->>L: copy raport-testu to the attacker machine
  O->>L: copy the nmap hint to the target
  O-->>U: lab ready, target address, session time
```

- **Base images** (`pa-base-*`) are built once. Provisioning installs the packages and services, and then the machine is stopped. After the build the app saves a **fingerprint** of the base: a SHA-256 hash of the YAML file and all files it includes. If any of them changes in a new version of the app, that one base is built again.
- **Copies** (`pa-lab-*`) are made from the base images with `limactl clone` in a few seconds. The learner works on them. “End and remove” deletes only the copies.
- **The session** lasts 1, 2 or 4 hours and can be extended. Its end time is saved in `session.json`. After the app restarts, `recover()` continues the countdown, or removes the copies if the time is up.
- **The SOC server** is added on demand (`enableSoc()`), when the learner first enters a room that needs it.
- **Course tools** on the attacker machine (e.g. `raport-testu`, which checks the penetration test report) are copied at every lab start instead of being part of the base. This way a new tool does not force a rebuild of an image with several GB of Kali tools.
- **The nmap hint** on the target and the SOC server is also copied at every start. These machines do not have nmap, so `/usr/local/bin/nmap` only says that you scan from the attacker machine (where `sudo` does not ask for a password). A function in `/etc/profile.d` does the same for `sudo nmap`, instead of asking for the password of an account that the learner does not know. Other uses of `sudo` work as usual.
- On Macs with less than 12 GB of RAM the copies get less memory.

The app touches only instances named `pa-base-*` and `pa-lab-*` that have the parameter `paOwner: pentest-academy`. If an instance has such a name but not this mark, the app leaves it alone and reports an error.

### Network and isolation

```mermaid
flowchart TB
  MAC["Your Mac"] -. "SSH tunnel (127.0.0.1)" .-> TGT
  subgraph NET["user-v2: 192.168.104.0/24"]
    ATT["attacker"] --> TGT["target"]
    ATT --> SOC["soc"]
    TGT -->|logs| SOC
  end
  NET -. "blocked by the firewall" .-> INT["Internet and home network"]
```

- Lima's `user-v2` network connects the machines with each other. There is no bridge to Wi-Fi and no port forwarding, so the machines are not visible from the local network.
- On every machine the `pa-firewall` service (nftables) lets traffic out only to the lab subnet and blocks the Lima gateway. The rule works from the second start of a machine, which means in the copies. While a base is being built, internet is needed to install packages. This is why `apt` does not work in a running lab and all packages have to be part of the base.
- The app makes the target's websites (`8000` and `80`) available through an SSH tunnel on `127.0.0.1` ([`lab/browser.js`](../lab/browser.js)). If a port is taken, it picks another one. You can see the address when you point at the button.

## Course content

### A room

The rooms are in [`lab/content.js`](../lab/content.js). The function `room(id, title, level, minutes, sections)` creates a room. A section is a title, a lesson in HTML and a list of tasks. A task is `[id, question, answer or list of answers, hint]`. The content itself is in Polish:

```js
room('nmap', 'Nmap: skanowanie portów', 2, 20, [
  ['Co tu działa', `<p>The lesson in HTML. Show the syntax of a command, but not the ready solution.</p>`, [
    ['sn', 'Która opcja nmap wykrywa żywe hosty bez skanowania portów?', '-sn', 'A hint without a ready command.'],
  ]],
]),
```

- New tasks can also be objects: `{ id, story, question, answer, hints, why }`. The story comes before the question, `hints` has three steps (direction, tool, almost there), and `why` is shown after the task is solved. Text in backticks is shown as code.
- The task identifier is `room.task` and must be unique within a room.
- Answers are compared without looking at letter case or spaces at the ends.
- Level 1, 2 or 3 gives 10, 20 or 30 XP per task. A single hint cuts the reward in half. With three hints the first is free, the second leaves 75% of the XP and the third 50%.
- You can use `{IP}` and `{SOC}` in the content: the window replaces them with the addresses of the running lab.
- Wrap a room on the SOC server in the function `soc(...)`. The room then shows a button that starts the server.
- The content is bilingual. Every text field (room and section titles, lessons, stories, questions, hints, `why`) may be either a plain string or a `{ pl, en }` object. `store.content(lang)` resolves each field to the chosen language and falls back to Polish when English is missing. Answers stay language-independent and include both-language variants for word answers, e.g. `['zgody', 'permission']`. The check `tresc.dwujezyczna-pelna` in `test/healthcheck.js` fails if any room is not fully translated.

### The roadmap

[`lab/map.js`](../lab/map.js) arranges the rooms into paths and modules. A room can belong to several paths. The function `soon(id, title_pl, title_en)` creates a room that is shown as “Coming soon”. The career paths require 80% of the Fundamentals tasks (`UNLOCK_SHARE`) or a passed test.

### How to add a room

1. Add the room in `lab/content.js` in the right group.
2. Add its identifier to a module in `lab/map.js` (or use it to replace a `soon(...)` entry).
3. If the room needs a service or a file on a machine, add it in `lab/scenarios/poligon/`. Remember that a change in a file included in a base will rebuild that base for everyone after the update. Packages can be installed only while a base is being built, because running machines have no internet.
4. Add the solutions of the tasks to `SOLVE` in `test/verify-rooms.js` and run the test with the lab running.

Lima treats included files as Go templates, so do not use double curly brackets in the files in `lab/scenarios/poligon/`.

## User data

Everything is in `~/Library/Application Support/pentest-academy-lab/`:

| File | Content |
|---|---|
| `postep.json` | local cache of the signed-in user's progress: solved tasks with XP and time, hints, notes, activity, level, and a `queued` flag for changes not yet pushed |
| `sesja.json` | the cached Supabase session (refresh token and user id) that lets the app open offline |
| `settings.json` | settings (only values from the allowed list) |
| `session.json` | the end time of the lab session and the addresses of the machines |
| `pa-base-*.ready` | fingerprints of the base images that were built |
| `lima/` | Lima downloaded by the app, if the system did not have it |

`postep.json` and `sesja.json` are saved atomically (a temporary file, then a rename) with `600` permissions. There are no local passwords: Supabase Auth hashes and checks them on the server. The progress backup from Settings is a JSON file with progress only, no account data.

The Lima machines are in `~/.lima/pa-*`.

### Cloud: accounts, progress and the leaderboard

Accounts and progress live in Supabase. The address and the public (anon/publishable) key of the project are in [`lab/cloud-config.json`](../lab/cloud-config.json). This key is meant to be public: Row Level Security decides what it can do. Never put the `service_role` key or an `sb_secret_` key there. For tests you can point at another project with `ROOTLAB_SUPABASE_URL` and `ROOTLAB_SUPABASE_KEY`.

The SQL lives in [`supabase/migrations/`](../supabase/migrations). `profiles` holds the unique public nick (the e-mail stays in `auth.users`), `progress` holds each user's private learning data (owner-only RLS), and `ranking` is the public leaderboard summary (nick, XP, tasks, streak) that everyone can read but only the owner can write. A trigger creates these rows when a user signs up. The scores are sent by the client and are not checked on the server.

The app is **local-first**: progress is read and written locally (`postep.json`) and synced to the cloud in the background. On reconnect the client pulls the remote row and merges it with the local one deterministically — solved tasks are a union (higher XP wins), hints take the max count, notes are last-write-wins by timestamp (a deletion is a tombstone), activity takes the max seconds per day, and `skipped`/`onboarded` combine. Deleting an account goes through the [`delete-account`](../supabase/functions/delete-account) edge function, the only place the `service_role` key is used — on the server, never in the client.

## Tests

Two layers. [`test/healthcheck.js`](../test/healthcheck.js) is a fast, offline system of named correctness checks ("endpoints"): i18n (both languages have the same keys, English has no Polish), room content (unique ids, answers present, hint shape, no answer leaked in a hint), the roadmap (every room is on the map and exists), badges, the Fundamentals test grading, accounts (register/login, scrypt, XP, staged hints, progress backup), settings whitelist, the update version compare, and lab ownership and fingerprints. It needs neither the lab nor Electron and runs in a second:

```bash
npm test
```

Each check prints `OK` or `BŁĄD`, with a final count, and the command exits non-zero on any failure, so it fits a pre-push hook or CI.

For every task [`test/verify-rooms.js`](../test/verify-rooms.js) has a command that solves it on a live lab from the attacker machine. The script runs all commands in one `limactl shell` session and checks that the result contains one of the accepted answers. A new task without a solution is also an error.

```bash
node lab/cli.js start
```

```bash
node lab/cli.js soc
```

```bash
node test/verify-rooms.js
```

An argument limits the test to tasks with a given prefix, e.g. `node test/verify-rooms.js raport.`

## Building and releases

The installer is built with [electron-builder](https://www.electron.build):

```bash
npm run dist
```

The files from `lab/scenarios/` are unpacked outside the `app.asar` archive (`asarUnpack`), because `limactl` reads them directly from the disk. The same is true for `node-pty`, which has a native module.

Releases are on GitHub as `.dmg` and `.zip` files for `arm64` (`npm run release` uploads both). `lab/updater.js` takes care of updates:

1. At the start and every 6 hours the app asks the GitHub API for the latest release and compares the version numbers.
2. If the app is installed in a writable folder (not in a `.dmg` image and not in a hidden App Translocation copy), the bar has an “Update” button. Otherwise it opens the release page.
3. “Update” downloads `RootLab-<version>-arm64-mac.zip`, compares its SHA-256 with the `digest` field from GitHub, unpacks it (`ditto`), and checks the identifier, version and signature (`codesign --verify`) of the new app.
4. When the app closes, a separate process waits until RootLab is gone and replaces `RootLab.app`. If something fails, it brings the old version back. If the user clicked “Restart”, it opens the new version.

The app is not signed with an Apple certificate. macOS asks for permission (“Open Anyway”) only for files with a quarantine mark, which is added by the browser. Files downloaded by the app itself, and by `curl` in `scripts/install.sh`, do not have this mark. This is why updating and installing from Terminal do not need permission in System Settings.

For tests you can replace the source of releases with the `ROOTLAB_RELEASES_URL` variable (e.g. a local server with a JSON file in the GitHub API format). The .zip file must then come from the same address.
