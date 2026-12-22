# RootLab

A macOS app for learning penetration testing and SOC work from zero. Every room has a short lesson and tasks, and you find the answers on real virtual machines that the app sets up on your own Mac. There is no subscription. You can start without an account; with a free account your progress is saved in the cloud. The interface is in Polish and English. The room content is in Polish for now.

![A room with a running lab: tasks on the left, the attacker machine terminal on the right](docs/img/room-lab.png)

## What is inside

- **41 rooms and 207 tasks** in four paths: Fundamentals, Junior Pentester, Defence / SOC, and Web and forensics.
- **A lab on your Mac.** An attacker machine with Kali tools, a target with services that are vulnerable on purpose, and a SOC server with logs. They run in a private network that your home network cannot see.
- **The SOC path is one case.** You investigate a break-in on the web01 server: first the logs, then a traffic recording and data sent out through DNS, and finally a list of indicators of compromise and a report.
- **Tools that check your work.** Detection rules, the IOC list, the incident report and the penetration test report are graded on the lab machines. The tool tells you what is missing, but it does not give you the answer.
- **Progress like in a game.** XP, six ranks, a daily streak with an evening reminder, 16 badges, a global leaderboard that you can leave, and a test that lets you skip the Fundamentals.
- **Comfort.** Room search, notes in every room, keyboard shortcuts, light and dark themes, larger text and high contrast.

| Roadmap | SOC room | Profile |
|---|---|---|
| ![The Learn screen with the roadmap](docs/img/learn.png) | ![A SOC room with an SSH session on the analyst server](docs/img/room-soc.png) | ![A profile with badges](docs/img/profile.png) |

Every screen with screenshots: **[screen guide](docs/SCREENS.md)**.
How it works inside: **[architecture](docs/ARCHITECTURE.md)**.

## Requirements

- a Mac with Apple Silicon (M1 or newer) and macOS 13.5 or newer
- at least 8 GB of RAM (16 GB is more comfortable)
- about 20 GB of free disk space, and internet for the first start; after that the lab works offline

The app checks these conditions itself and tells you what is missing.

## Installation

The easiest way is one command in Terminal. It downloads the latest release from GitHub, checks its SHA-256 checksum, installs RootLab in Applications and opens it:

```bash
curl -fsSL https://raw.githubusercontent.com/RobertBudnik/try_hack_me_for_beginners/main/scripts/install.sh | bash
```

RootLab installed this way opens at once, with no need to visit System Settings. The app is not signed with an Apple certificate, but macOS asks for permission only when a file was downloaded with a browser.

You can also download the `.dmg` file from the [latest release](https://github.com/RobertBudnik/try_hack_me_for_beginners/releases/latest) and drag RootLab to Applications. In that case you have to allow the app the first time: System Settings → Privacy & Security → “Open Anyway”.

When you click **Download and prepare**, RootLab downloads [Lima](https://lima-vm.io) and builds the base machines in the background. It does not download them before that. Depending on your connection, this takes from about 15 minutes to an hour. You can already read the rooms during that time. Later the lab starts in less than 20 seconds.

## Updates

RootLab checks GitHub when it starts and then every 6 hours. When there is a newer version, a bar with an “Update” button appears at the top of the window. The app then downloads the new version and compares its SHA-256 checksum with the one from GitHub. After you click “Restart”, it replaces itself and opens again. If you do not click, the update is installed the next time you close the app. You do not have to allow anything in System Settings.

If you run the app from the `.dmg` image or from a folder that is not writable, the button opens the release page instead. You can then install the new version with the command from the Installation section.

## From source

One command prepares your Mac. It installs what is missing (Xcode tools, Homebrew, Node.js 22.12+, GitHub CLI), signs you in to GitHub, clones the repository if you only have an unpacked ZIP, and installs the dependencies:

```bash
bash scripts/setup-mac.sh
```

Then, in the repository folder:

| Command | What it does |
|---|---|
| `npm start` | runs RootLab from source |
| `npm run update` | downloads the latest changes from GitHub and the dependencies |
| `npm run release` | builds the `.dmg` and publishes a GitHub release with the version from `package.json` |
| `npm run dist` | only builds the `.dmg` into the `dist/` folder |

You can also control the lab without the app window:

```bash
node lab/cli.js preflight
```

Available commands: `preflight`, `start`, `status`, `extend`, `soc`, `destroy`.

## Security

- The machines run in Lima's `user-v2` network, without a bridge to Wi-Fi and without port forwarding. They are not visible from the local network.
- A firewall on every machine lets traffic out only to the lab subnet, so you cannot attack anything on the internet from the lab. You have `sudo` on the attacker machine, so this block protects you from mistakes, not from someone who wants to get around it.
- The target's websites (the company site and DVWA) open in your normal browser through an SSH tunnel on `127.0.0.1`. While the lab is running, every program on this Mac can connect to them.
- In guest mode your progress stays on your Mac. It moves to your account when you create one or sign in.
- Accounts are in our Supabase project. It stores your email, nickname, solved tasks, used hints, activity times and room notes, so that you can sign in on another Mac. Only you can read your progress and notes through the app's API. The password goes only to Supabase Auth, which stores a hash; the app keeps a sign-in token on your Mac.
- Other players see your nickname, XP, number of tasks and streak on the leaderboard. You can turn this off in Settings → Account, which deletes your entry. Your nickname stays reserved for your account.
- You can delete the account with all its data in Settings.

Attack only the machines of this lab, or systems whose owner has given you written permission.

## For content authors

- Rooms and tasks: [`lab/content.js`](lab/content.js), the map of paths: [`lab/map.js`](lab/map.js).
- Machines and their services: [`lab/scenarios/poligon/`](lab/scenarios/poligon/).
- `npm test` runs offline correctness checks (`test/healthcheck.js`): texts, room content, accounts, settings and more.
- With the lab running, `npm run sprawdz-lab` (`test/verify-rooms.js`) solves every task on the live machines and checks that the answer is correct.

The details, including how to add a room, are in the [architecture guide](docs/ARCHITECTURE.md#how-to-add-a-room).

The app used to be called Pentest Academy. Accounts and machines from that version still work. The first version, which had simulations instead of machines, has the tag `symulacje-v1`.

## License

GPL-3.0 or later, full text in the [LICENSE](LICENSE) file. You may use, change and share the code, but modified versions must be shared under the same license.
