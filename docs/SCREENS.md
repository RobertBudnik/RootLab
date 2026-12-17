# Screen guide

Every RootLab screen, one by one: what you see on it, how to use it and how it works inside. The screenshots show the interface after the redesign (version 1.16) and a demo account with a few weeks of learning. The interface is in English here, but the room content is in Polish.

Interface code: [`src/app.js`](../src/app.js) draws the screens, [`src/labpane.js`](../src/labpane.js) handles the lab panel and the terminal, and [`src/i18n.js`](../src/i18n.js) keeps the texts in Polish and English. The look is described in [`src/style.css`](../src/style.css): the colours are variables in `:root`, and the dark theme only changes these variables. The logo is in [`src/logo.svg`](../src/logo.svg) and the app icon in [`build/icon.svg`](../build/icon.svg). The icons are one set of line SVGs in [`src/icons.js`](../src/icons.js). The Inter font is bundled with the app, so nothing is loaded from the internet. The window has no access to the file system or to Node.js. It asks the main process to do every operation through the IPC channels described in the [architecture guide](ARCHITECTURE.md#ipc-channels).

**List of screens**

1. [Signing in and creating an account](#1-signing-in-and-creating-an-account)
2. [Tour](#2-tour)
3. [Learn: the roadmap](#3-learn-the-roadmap)
4. [Room search](#4-room-search)
5. [Path](#5-path)
6. [Locked path and the Fundamentals test](#6-locked-path-and-the-fundamentals-test)
7. [Room with a lab](#7-room-with-a-lab)
8. [Answers and hints](#8-answers-and-hints)
9. [SOC room](#9-soc-room)
10. [Leaderboard](#10-leaderboard)
11. [Profile](#11-profile)
12. [Settings](#12-settings)
13. [Light theme and the Polish version](#13-light-theme-and-the-polish-version)
14. [Keyboard shortcuts](#14-keyboard-shortcuts)

---

## 1. Signing in and creating an account

![The sign-in screen with a form and a list of paths](img/sign-in.png)

The first screen after you open the app. On the left there is a short description of RootLab and the four paths with the jobs they lead to. On the right there is a card with the form. The screenshot shows signing in; the link under the button switches to creating an account.

- **E-mail and password** (at least 10 characters, checked for strength). The account lives in the cloud (Supabase Auth), so progress follows you between computers and the leaderboard is shared.
- **Nickname** (when you create an account) is your public name on the leaderboard and must be unique. The e-mail stays private and is never shown to other players.
- **Email code.** A new account confirms the e-mail with a 6-digit code sent by Supabase; the same code flow resets a forgotten password.
- **Your level** (when you create an account) decides which path the app suggests first. “From zero” starts with the Fundamentals, and the higher levels lead to the career paths.
- You can change the interface language under the form.

**How it works.** The card is rendered by `renderAuth()` in `src/app.js` and drives the Supabase Auth channels in `lab/auth.js` (`auth:signup`, `auth:verify`, `auth:signin`, `auth:recover`, `auth:reset`, `auth:logout`). Passwords are only ever sent to Supabase, which hashes them; the client never stores a raw password. After the first sign-in the session (refresh token) is cached in `sesja.json`, so later launches open **offline** for that user. Progress is held locally and synced to the cloud in the background; the sign-in screen is shown only when there is no cached session yet.

## 2. Tour

![The tour on the first screen of a new account](img/tour.png)

A new account starts with four short cards: what RootLab is, how to start the lab, where to enter the answers and how to earn XP. You can skip it.

**How it works.** The function `tour()` in `app.js`. When the tour is closed, the channel `user:onboarded` saves in the account that it was seen, so it does not come back after the next sign-in.

## 3. Learn: the roadmap

![The Learn screen: the card that takes you back to a room, statistics and the roadmap](img/learn.png)

The main screen. On the left there is a fixed sidebar with the menu, the theme switch and your account. When the lab is running, it also shows “Lab running”. In a narrow window only the icons stay. In the middle, from the top:

- **The “Back to room” card** with the unfinished room you used last. If there is none, the card suggests the first unfinished room in an open path at your level.
- **A strip with four numbers:** rank, total XP, streak and the number of finished rooms.
- **Search** (described below).
- **The roadmap:** a tree. The Fundamentals are the trunk, and below them the map splits into three career paths. Every card is a module with its number of rooms and a ring that shows the progress. Click a card to open its path at that module, or the name of a branch to open the whole path. The modules of locked paths have a padlock, and the card in the middle has a button that starts the Fundamentals test. The “You are here” tag marks the module with the suggested room.

**How it works.** `showLearn()`, `tree()` and `nextRoom()` in `app.js`. The map of paths is in [`lab/map.js`](../lab/map.js): a path has modules, and a module has rooms or coming-soon entries marked with `soon()`. A room can belong to several paths (e.g. cryptography is in both Fundamentals and Forensics), but its progress is counted once.

## 4. Room search

![Search results for the word “hasl”](img/search.png)

The field above the map searches room titles, section names, task texts, path names and your notes. Letter case and Polish characters do not matter, so “hasl” finds “hasła” and “hasło” (the Polish word for “password”). More words make the results narrower.

The buttons next to it filter the list: all rooms, not finished, finished, or rooms with notes. They also work without a search word, for example as a list of everything you still have to do. While you search or filter, the map keeps its shape, but its cards are single rooms. Rooms from a locked path are grey and have a padlock.

**How it works.** `searchResults()` and `refreshSearch()` in `app.js`. The text is changed to lower case without diacritics (`normalize('NFKD')`). The results refresh only their own container, so the search field does not lose the cursor while you type.

## 5. Path

![The Junior Pentester path with modules and rooms](img/path.png)

You get here when you click a card or the name of a branch on the map. At the top you see the description, the job, the number of finished rooms and the XP earned in this path. Below are the modules with their rooms in order, and at the end a list of skills the path teaches. Every room shows its estimated time, and a room you have started also shows the number of finished tasks. Finished rooms have a blue mark. The next room is highlighted and has the “You are here” tag. Rooms on the SOC server have a SOC tag. Coming-soon rooms are grey.

**How it works.** `showPath()` in `app.js`. The content of the paths comes from the main process (`store.content()`) without the answers. The hint for a task reaches the window only after it is revealed, so you cannot find it in the developer tools.

## 6. Locked path and the Fundamentals test

| Locked path | Fundamentals test |
|---|---|
| ![The Junior Pentester path locked for a new account](img/path-locked.png) | ![The Fundamentals test: a single-choice question](img/placement-test.png) |

The career paths open after you finish 80% of the Fundamentals tasks. If you already know the basics, you can take a test instead: 8 questions about Linux, networking, HTTP and encoding, one per screen. You can go back to earlier questions, and the result appears at the end. Seven correct answers open all paths. The test gives no XP, so nobody can use it to climb the leaderboard.

**How it works.** `locked()` and `showPlacement()` in `app.js`, the questions and the grading in [`lab/placement.js`](../lab/placement.js). The window gets only the questions (`placement:get`) and sends only the chosen answers (`placement:submit`). The main process grades them and saves a passed test in the account (`store.skip`).

## 7. Room with a lab

![The Nmap room: tasks and notes on the left, the attacker machine terminal on the right](img/room-lab.png)

This is where you learn. The window has two parts.

**The room content is on the left.** The sections open like an accordion. Each one has a short lesson, an example of the command syntax (without the ready solution) and questions. Below them:

- **My notes:** a field that saves itself shortly after you stop typing and when you leave the room. It shows the time of the last save. The notes are searchable and are listed in your profile.
- **Room finished:** the XP you earned, the number of tasks and hints, and a button to the next room.

**The lab panel is on the right.** Before the start there is a “Start lab” button and a short instruction. After the start the panel shows:

- the target address and the time left in the session,
- buttons that open the target's websites in your browser (the company site and DVWA) through a tunnel on `127.0.0.1` (point at a button to see the address),
- “+1 h”, which extends the session, and “End and remove”, which deletes the copies of the machines (the base machines stay),
- the attacker machine terminal with tabs (⌘T), copy and paste (⌘C, ⌘V or the right-click menu), search (⌘F) and font size (⌘+, ⌘−, ⌘0).

If something goes wrong, the panel shows the exact error and two buttons: “Repair” starts the lab again, and “Rebuild” builds the machines from the beginning.

**How it works.** The content is drawn by `roomPane()` and `question()` in `app.js`, and the lab panel by `src/labpane.js`. The terminal is [xterm.js](https://xtermjs.org) in the window and [node-pty](https://github.com/microsoft/node-pty) in the main process, which runs `limactl shell` on the attacker machine. The data goes through the channels `term:open`, `term:input` and `term:data`. The channel `user:note` saves notes without drawing the page again, and `flushNote()` saves what is left every time you go to another screen.

## 8. Answers and hints

![A task with a wrong answer and a revealed hint](img/task-hint.png)

You type the answer in the field under the question. Letter case and spaces at the ends do not matter. A wrong answer shakes the card and shows “Not yet. Try again.”. A correct one adds XP with a short animation and closes the task.

Every task has a hint. Hints point you in the right direction, but they do not contain ready commands. Some tasks have one hint, which cuts the reward for that task in half. Others have three steps: the first is free, the second leaves 75% of the XP and the third 50%. The button says what the next hint costs. After you solve such a task, a short note explains why it matters. Tasks at level 1, 2 and 3 give 10, 20 and 30 XP.

**How it works.** The channel `user:answer` compares the answer in the main process with the list of accepted answers from `content.js`. The window never knows the correct answer. The text you typed and the error messages stay when the room is drawn again, for example when the state of the lab changes in the background.

## 9. SOC room

![A room about Linux logs with an SSH session on the SOC server](img/room-soc.png)

The rooms of the Defence / SOC path (and some Forensics rooms) need a third machine: the analyst's server. When you first enter such a room, it shows a “Start the SOC server” button. The lab panel then gets a second address, and in the terminal you sign in to the server over SSH as `analityk` (analyst).

On the server there are folders with material for the case: `sprawy` (cases: the logs), `dowody` (evidence: a copy of the server, a traffic recording, suspicious files), `reguly` (rules) and `raport` (report). There are also tools that grade your work: `regula` (detection rules), `ioc` (the list of indicators of compromise) and `raport` (the incident report). The penetration test report is checked by `raport-testu` on the attacker machine.

**How it works.** `socNote()` in `app.js` and `enableSoc()` in [`lab/orchestrator.js`](../lab/orchestrator.js). The first time, the SOC base machine is built (a few minutes). Later only its copy is made. The target sends its logs to the server with rsyslog, so in the room about central logs you can see your own attacks.

## 10. Leaderboard

![The leaderboard: a table of players with your own row highlighted](img/leaderboard.png)

A table of the players on this computer, sorted by XP. Your row is highlighted and has the “You” tag. The leaderboard shows five places around you, so you see your closest rivals even when there are many accounts. Under the table you can see how much XP you need to move up, and a “How to climb” panel.

You can also join the global leaderboard on this screen. It shows the top ten players and your own place.

**How it works.** `showRank()` in `app.js` and `leaderboard()` in [`lab/store.js`](../lab/store.js). The ranks start at 0, 100, 300, 600, 1000 and 1400 XP: Newcomer, Adept, Scout, Junior Pentester, Pentester, Range Master. The global leaderboard is in [`lab/cloud.js`](../lab/cloud.js).

## 11. Profile

| Profile and badges | My notes | Statistics |
|---|---|---|
| ![Profile: the header and badges](img/profile.png) | ![Profile: the list of badges and notes](img/profile-notes.png) | ![Statistics: a 7-day XP chart, active time, paths and history](img/statistics.png) |

The profile collects everything about your account:

- **Header:** nickname, rank, number of tasks, the strip with four numbers and the progress to the next rank.
- **Badges:** 16 badges, for example for the first flag, rooms without hints, a 7-day and a 30-day streak, a task solved at night, and finishing each path. The ones you do not have yet are grey and say how to get them.
- **Streak:** the days of this week when you were learning. One day off per week does not break the streak.
- **My notes:** all notes, the newest first. Click one to open its room.
- **Statistics** have their own screen, opened with the button next to your nickname: XP charts for 7 and 30 days, active time (today, 7 days, total), the share of tasks solved without hints, the progress in every path and the task history.

**How it works.** `showProfile()`, `badgesPanel()`, `notesList()` and `showStats()` in `app.js`, the badges in [`lab/badges.js`](../lab/badges.js). Active time is based on what you do: typing in the terminal and sending answers. Breaks longer than 5 minutes are skipped.

## 12. Settings

![Settings: language, theme, text size, contrast, reminder, session, terminal font](img/settings.png)

- **Language:** Polish or English (the room content stays in Polish).
- **Theme:** light, dark or auto, which means the same as the system.
- **Text size:** 100, 115 or 130%. **High contrast:** a black background (or white in the light theme), clear borders and stronger colours.
- **Streak reminder:** a macOS notification at 19:00, 20:00 or 21:00 if you have a streak and have not solved a task that day. It tells you whether the streak will end at midnight or survive on your day off. It works while RootLab is running, also with the window closed.
- **Lab session length:** 1, 2 or 4 hours. After this time the lab cleans up by itself.
- **Terminal font size:** from 11 to 20 px.
- **Disk space:** how much space the machines take, and a button that removes all of them (also the base machines).
- **Account:** changing the password, saving and loading a progress backup (a JSON file without the password), signing out and deleting the account. Loading a backup adds tasks and notes and removes nothing.

**How it works.** The settings are in `settings.json`, and [`lab/settings.js`](../lab/settings.js) accepts only values from the allowed list. The reminder is [`lab/reminder.js`](../lab/reminder.js): it checks the state every 5 minutes and shows at most one notification a day.

## 13. Light theme and the Polish version

| Light theme | Interface in Polish |
|---|---|
| ![The Learn screen in the light theme](img/light-theme.png) | ![The Learn screen in Polish](img/polish.png) |

The button at the bottom of the sidebar changes the theme at once and saves your choice. You can choose “Auto” in Settings. The lab terminal is dark in both themes.

**How it works.** The main process sets `nativeTheme.themeSource`, and [`src/theme.js`](../src/theme.js) copies the result to the `data-theme` attribute, which the CSS uses. Thanks to this, the window has the right background from the start and does not flash when it opens.

## 14. Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `/` or ⌘K | go to search |
| Esc | clear the search, then go back: from a room to its path, from a path to the map |
| ⌘1, ⌘2, ⌘3, ⌘4 | Learn, Leaderboard, Profile, Settings |
| ⌘T (in the terminal) | new terminal tab |
| ⌘C, ⌘V (in the terminal) | copy and paste |
| ⌘F (in the terminal) | search in the terminal |
| ⌘+, ⌘−, ⌘0 (in the terminal) | larger, smaller and default font |

When you type in the terminal or in a text field, the app shortcuts do not catch the keys.
