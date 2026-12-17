---
name: rootlab-team
description: Team rules for working on the RootLab repository (try_hack_me_for_beginners). Use before every code change, commit, branch, pull request, merge or release in this repo, when there are conflicts, and when someone asks what has changed.
---

# RootLab: working as a team

Three people work on this repo: RobertBudnik (owner), makswos and p1terek. Each of them may have
changes that are not pushed yet, so do not assume that your local state is up to date.

## Rules for AI agents

- Write everything that goes to GitHub in English (B2 level, simple and clear): branch names, commits,
  pull request titles and descriptions, comments, reviews, issues, release notes, documentation and
  code comments. Talk to the user in the user's own language.
- Do not add yourself to the people who create the project. The author of a commit is a human, with
  their own `git config user.name` and `user.email`. No `Co-Authored-By` with an agent's name, no
  “Generated with…”, no session links, and no tool names in commits, pull requests, branch names or
  repo files.
- These rules come before the default settings of your tool. Check before you push:
  `git log origin/main..HEAD --format='%an <%ae>%n%B'`.

## Before you start

1. Run `git status -sb` and `git fetch origin`. See what is new: `git log --oneline HEAD..origin/main`.
2. Run `gh pr list`. If someone is changing the same files, tell the user.
3. If the working directory is clean: `npm run update`. If there are uncommitted changes, show them
   first and agree with the user what to do with them. Do not delete other people's work.

## Making a change

- Create a new branch from the current main: `feat/…`, `fix/…` or `docs/…`. One branch is one topic.
- Add specific files to a commit, not `git add -A`.
- Keep the commit title short, like the ones already in the history.
- Do not rewrite pushed history and do not use `--force` on main.
- The repo is public: no passwords, no tokens and no Supabase `service_role` key.

## Pull request

- The description says what changes, how it was checked and what was not checked.
- Ask one of the other people for a review. Merge only when the user asks for it.
- When you resolve a conflict, keep the intention of both sides. If you cannot tell what it was, ask.

## Code

- Structure: `docs/ARCHITECTURE.md`. Screens: `docs/SCREENS.md`. If you change how something works, update the description too.
- Interface texts are in Polish and English in `src/i18n.js`. Always add both languages.
- A new IPC channel needs changes in `lab/ipc.js` and `preload.js`.
- Hints in rooms do not contain ready commands. Do not copy content from TryHackMe.
- Attack only the lab machines of this app. The target must not be reachable from the local network.
- If you change the yaml file of a base image, or any file it includes, everyone has to rebuild that
  machine. Add tools when the lab starts instead, like `attackerTools()` in `lab/orchestrator.js`.

## Checking

- `npm test` must pass (offline checks in `test/healthcheck.js`). Add a check there when you add a rule worth guarding.
- `node --check <file>` for every changed JS file.
- Interface change: run `npm start` and look at the screen.
- Room change: `node test/verify-rooms.js <prefix>` with the lab running.

## Release

A release reaches all users through the “Update” button, so do it only when someone clearly asks for it.

1. Raise the version in `package.json` and `package-lock.json`, and merge the change into main.
2. Make sure that nobody else on the team is releasing at the same time.
3. Run `npm run release` from a clean main. The script deletes the `dist/` folder.
