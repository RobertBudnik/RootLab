# PLAN: local VM labs in Pentest Academy (macOS)

This is the original plan of the project, written for work done locally on the owner's Mac (the folder of this repository).
The app texts were planned in Polish, with English names of tools (nmap, grep...).

## Current state (2026-12-13)
- The whole app is based on a live lab: `lab/content.js` (5 paths, 19 rooms, 55 tasks), local accounts and a leaderboard (`lab/store.js`), and one target called “poligon” (`lab/scenarios/poligon`). The simulations were removed (tag `symulacje-v1`).
- Next: signing the .dmg, an online leaderboard (answers checked on the server side), XSS and Burp (VNC desktop).

## State before the rebuild (historical)
- An Electron app (`main.js`, `src/`): 25 modules (a lesson + a simulated lab + a quiz), a CTF mode (14 tasks with a virtual shell in `src/vsh.js`, flags checked with SHA-256), progress in localStorage.
- The icon is in `build/`. Building: `npm install && npm start`, `npm run dist` (dmg + zip).
- All labs at that time were SIMULATIONS in memory (regular expressions for commands), without real machines.

## Goal
A “launch pad” for beginners. After the course the user knows Linux, networking, the web and 6 basic tools (Nmap, Burp, Gobuster, Hydra, SQLMap, Metasploit), so it is easy to move on to TryHackMe (Pre Security, Jr Pen Tester) and Hack The Box (Starting Point). The model is TryHackMe, but EVERYTHING RUNS LOCALLY.
The app sets up the virtual machines itself: an attacker machine (similar to Kali) and one target. It gives tasks and flags, and cleans up at the end.

## Owner's decisions (approved)
- Hardware: MacBook Air, **Apple Silicon**, **16 GB RAM**. Only ARM64 guests (VirtualBox is out: on Apple Silicon it runs only ARM and is hard to control).
- VM engine: **Lima** (by default vmType `vz`, Apple Virtualization.framework, macOS 13.5+). The app installs it (Homebrew or a binary) and controls it with `limactl`.
- Attacker machine: **Debian ARM64 (cloud-init) + a metapackage of Kali tools** (official Kali in Lima was not confirmed; it may be tested later).
- Access to the attacker machine: an **SSH terminal in the app** (xterm.js + node-pty) by default, and a **graphical desktop (VNC)** turned on with a button when a task needs it.
- Lab: **2 machines** (the attacker and one target, Ubuntu ARM64). A private, isolated network, with NO bridge to Wi-Fi.
- **Self-destruct:** at the end, delete the working copies and keep the base images (so that the next start is fast).
- **A 2-hour timer** that can be extended; when the time is up, the lab cleans up automatically.
- **No Windows target** (licenses, and no legal automatic source of ARM images). Windows/AD stays simulated.
- Texts: Polish with English terms.
- Only Macs with Apple Silicon (owner's decision, 2026-12-13): no Intel Macs and no Windows version.

## Map of scenarios (Kali/Debian attacks an Ubuntu target)
| Stage | Target (Ubuntu ARM64) | Teaches |
|---|---|---|
| Foundations | SSH, FTP, Telnet, SMB | ssh, ftp, smbclient (similar to Meow/Fawn/Dancing) |
| Networking | several open ports | nmap -sn / -p- / -sV, tcpdump/Wireshark |
| Linux | permission mistakes | enumeration, find, sudo -l, SUID, cron |
| Web | DVWA / Juice Shop (Docker in the VM) | Burp, gobuster, sqlmap, XSS, cookies |
| Passwords | a service with a weak password | hydra, john/hashcat on your own hash |
| CTF | a chain: scan, web, password, flag | the whole process up to the report |

Networking, Linux, cryptography and hashing also stay as lessons and simulations.

## Architecture (to do)
1. **Scenario format** (YAML/JSON): machines (image, RAM/CPU, cloud-init), tasks, questions, flags (hash), hints, limits.
2. **An orchestrator in the Electron main process** (`src/lab/` or `lab/`): checks RAM/disk/architecture, installs Lima, downloads images (checked with SHA-256, from official sources), creates instances marked with the app's label, and handles the state (start/stop/status), the timer and the cleanup (only its own instances).
3. **The lab window** in the UI: tasks next to it, an SSH terminal, the target address, an “Extend” button and an “End and remove” button.
4. **Moving the modules** to real scenarios (the table above).
5. Security: an isolated network and never a bridge; machines that are vulnerable on purpose must not be reachable from the LAN; cleanup when the app closes and after a crash.

## Stages
1. Prototype: Lima + Ubuntu ARM64 with DVWA (cloud-init) + the attacker machine; start and full cleanup from the app.
2. The scenario engine, tasks and flags in the app, and the timer.
3. The lab window (SSH terminal, optional VNC).
4. Moving the existing modules to scenarios.
5. Later: a signed and notarized .dmg installer.

## To check in the prototype on a real Mac
- whether cloud-init and Docker work in ARM64 images in Lima (vz),
- whether two Lima instances can see each other in a private network (e.g. `vzNAT`/user-v2) without being open to the LAN,
- the time of the first and the next start, and RAM/disk use,
- whether the Kali metapackage on Debian gives the full set of tools (nmap, hydra, sqlmap, gobuster, john),
- whether the official Kali ARM64 image can be used (optional).

## Notes
- The plan was first written without access to a Mac and without running any VM. At that time nothing from the map above had been started on real machines.
- All exploits and attacks are only for this app's own lab machines.
