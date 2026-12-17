'use strict';
// Local accounts and progress. One JSON file; passwords only as scrypt hashes.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { PATHS } = require('./content');
const { MAP, UNLOCK_SHARE } = require('./map');
const badges = require('./badges');

const TASK_XP = { 1: 10, 2: 20, 3: 30 };
// XP left after revealing hints. With three hints the first is free, the second takes a quarter, the third a half.
// A single hint takes a half. u.hints[id] is the number of revealed hints (true in accounts from before 1.17).
const shown = (u, task) => Math.min(Number(u?.hints?.[task.id] || 0), task.hints.length);
const xpAfter = (task, level, n) => Math.round(TASK_XP[level] * (task.hints.length === 1 ? [1, 0.5] : [1, 1, 0.75, 0.5])[n]);
const RANKS = [0, 100, 300, 600, 1000, 1400]; // XP thresholds; the names of the ranks are in the translations
const rankOf = (xp) => RANKS.filter((min) => min <= xp).length - 1;
const TASKS = new Map(PATHS.flatMap((p) => p.rooms.flatMap((r) => r.tasks.map((t) => [t.id, { ...t, room: r }]))));

const ROOMS = new Map(PATHS.flatMap((p) => p.rooms).map((r) => [r.id, r]));
const MAP_PATHS = MAP.map((p) => ({ id: p.id, rooms: p.modules.flatMap(([, items]) => items.filter((it) => typeof it === 'string')) }));
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const xpOf = (u) => Object.values(u.solved).reduce((sum, s) => sum + s.xp, 0);

const TIERS = ['zero', 'basic', 'adv'];
const hashPass = (pass, salt) => crypto.scryptSync(String(pass), salt, 64).toString('hex');
const checkPass = (u, pass) => crypto.timingSafeEqual(Buffer.from(hashPass(pass, u.salt), 'hex'), Buffer.from(u.hash, 'hex'));
const activeDays = (u) => new Set(Object.values(u.solved).map((s) => day(new Date(s.at))));

// Number of days with a solved task in the current streak. One missed day in 7 does not break it;
// today without a task does not count as missed yet.
function streak(u, now = new Date()) {
  const days = activeDays(u);
  const d = new Date(now);
  if (!days.has(day(d))) d.setDate(d.getDate() - 1);
  let n = 0, lastGap = -7;
  for (let i = 0; ; i++, d.setDate(d.getDate() - 1)) {
    if (days.has(day(d))) n++;
    else if (i - lastGap >= 7) lastGap = i;
    else return n;
  }
}

// The current week from Monday: which days were active.
function week(u, now = new Date()) {
  const days = activeDays(u);
  const d = new Date(now);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, () => { const on = days.has(day(d)); d.setDate(d.getDate() + 1); return on; });
}

const IDLE_MS = 5 * 60 * 1000; // a break longer than 5 minutes does not count as active time

// Statistics for the profile: active time, history, XP from 30 days, share of tasks without hints.
function stats(u, now = new Date()) {
  const time = u.activity?.days || {};
  const sum = (days) => days.reduce((s, d) => s + (time[d] || 0), 0);
  const lastDays = (n) => Array.from({ length: n }, (_, i) => { const d = new Date(now); d.setDate(d.getDate() - (n - 1 - i)); return day(d); });
  const solved = Object.entries(u.solved).filter(([id]) => TASKS.has(id));
  const xpByDay = {};
  for (const [, s] of solved) xpByDay[day(new Date(s.at))] = (xpByDay[day(new Date(s.at))] || 0) + s.xp;
  const full = solved.filter(([id, s]) => s.xp === TASK_XP[TASKS.get(id).room.level] && !u.hints?.[id]).length;
  return {
    time: { today: time[day(now)] || 0, week: sum(lastDays(7)), total: sum(Object.keys(time)) },
    chart: lastDays(30).map((d) => ({ day: d, xp: xpByDay[d] || 0 })),
    history: solved.sort((a, b) => b[1].at - a[1].at).slice(0, 50).map(([id, s]) => ({ id, room: TASKS.get(id).room.id, at: s.at, xp: s.xp })),
    noHint: { full, all: solved.length },
  };
}

const NOTE_MAX = 20000;

class Store {
  constructor(dir) {
    this.file = path.join(dir, 'konta.json');
    try { this.db = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch (e) {
      if (e.code !== 'ENOENT') fs.copyFileSync(this.file, `${this.file}.uszkodzony`);
      this.db = { current: null, users: {} };
    }
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.db), { mode: 0o600 });
    fs.renameSync(`${this.file}.tmp`, this.file);
  }

  get user() { return this.db.current && Object.hasOwn(this.db.users, this.db.current) ? this.db.users[this.db.current] : null; }

  register(name, pass, tier) {
    name = String(name).trim();
    if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(name)) throw new Error('nickFormat');
    if (String(pass).length < 6) throw new Error('passShort');
    if (Object.keys(this.db.users).some((n) => n.toLowerCase() === name.toLowerCase())) throw new Error('nickTaken');
    const salt = crypto.randomBytes(16).toString('hex');
    this.db.users[name] = { name, salt, hash: hashPass(pass, salt), createdAt: Date.now(), tier: TIERS.includes(tier) ? tier : 'zero', solved: {}, hints: {} };
    this.db.current = name;
    this.save();
  }

  login(name, pass) {
    const u = Object.values(this.db.users).find((x) => x.name.toLowerCase() === String(name).trim().toLowerCase());
    if (!u || !checkPass(u, pass)) throw new Error('badLogin');
    this.db.current = u.name;
    this.save();
  }

  logout() { this.db.current = null; this.save(); }

  changePassword(oldPass, newPass) {
    const u = this.user;
    if (!u || !checkPass(u, oldPass)) throw new Error('badPass');
    if (String(newPass).length < 6) throw new Error('passShort');
    u.salt = crypto.randomBytes(16).toString('hex');
    u.hash = hashPass(newPass, u.salt);
    this.save();
  }

  deleteAccount(pass) {
    const u = this.user;
    if (!u || !checkPass(u, pass)) throw new Error('badPass');
    delete this.db.users[u.name];
    this.db.current = null;
    this.save();
  }

  // Loads a progress backup into the signed-in account; removes nothing.
  importData(data) {
    const u = this.user;
    if (!u || data?.format !== 'pentest-academy-profil' || typeof data.solved !== 'object' || !data.solved) throw new Error('badBackup');
    for (const [id, s] of Object.entries(data.solved)) {
      const task = TASKS.get(id), full = task && TASK_XP[task.room.level];
      if (!full || u.solved[id] || !Number.isFinite(s?.at)) continue;
      const allowed = task.hints.map((_, i) => xpAfter(task, task.room.level, i + 1));
      u.solved[id] = { xp: allowed.includes(s.xp) ? s.xp : full, at: Math.min(s.at, Date.now()) };
    }
    // Notes from the backup are used only where the account has none yet.
    u.notes ||= {};
    for (const [id, n] of Object.entries(data.notes && typeof data.notes === 'object' ? data.notes : {})) {
      if (ROOMS.has(id) && !u.notes[id] && typeof n?.text === 'string' && n.text.trim()) u.notes[id] = { text: n.text.slice(0, NOTE_MAX), at: Number.isFinite(n.at) ? n.at : Date.now() };
    }
    this.save();
  }

  // A trace of activity (typing in the terminal, an answer). Counts gaps shorter than 5 minutes.
  activity(now = Date.now()) {
    const u = this.user;
    if (!u) return;
    u.activity ||= { last: 0, days: {} };
    const gap = now - u.activity.last;
    if (gap > 0 && gap < IDLE_MS) {
      const key = day(new Date(now));
      u.activity.days[key] = (u.activity.days[key] || 0) + Math.round(gap / 1000);
    }
    u.activity.last = now;
    this.save();
  }

  // A passed Fundamentals test: the path counts as done when checking locks.
  skip(pathId) {
    const u = this.user;
    if (!u) return;
    u.skipped = [...new Set([...(u.skipped || []), pathId])];
    this.save();
  }

  onboarded() { if (this.user) { this.user.onboarded = true; this.save(); } }

  // The learner's own notes in a room. An empty text removes the note.
  note(roomId, text) {
    const u = this.user;
    if (!u || !ROOMS.has(roomId)) throw new Error('badRoom');
    const t = String(text ?? '').slice(0, NOTE_MAX);
    u.notes ||= {};
    if (t.trim()) u.notes[roomId] = { text: t, at: Date.now() };
    else delete u.notes[roomId];
    this.save();
  }

  profile() {
    const u = this.user;
    if (!u) return null;
    const xp = xpOf(u);
    const next = RANKS.findIndex((min) => min > xp);
    return {
      name: u.name, xp, streak: streak(u), week: week(u), tier: u.tier || 'zero',
      rank: rankOf(xp), rankXp: RANKS[rankOf(xp)], onboarded: !!u.onboarded, stats: stats(u), skipped: u.skipped || [],
      notes: Object.fromEntries(Object.entries(u.notes || {}).filter(([id]) => ROOMS.has(id))),
      badges: badges.earned(u, { rooms: ROOMS, paths: MAP_PATHS, streak: streak(u), xp }),
      next: next > 0 ? { xp: RANKS[next], rank: next } : null,
      solved: Object.keys(u.solved).filter((id) => TASKS.has(id)),
      solvedXp: Object.fromEntries(Object.entries(u.solved).filter(([id]) => TASKS.has(id)).map(([id, s]) => [id, s.xp])), hints: Object.keys(u.hints),
      last: Object.entries(u.solved).filter(([id]) => TASKS.has(id)).sort((a, b) => b[1].at - a[1].at)[0]?.[0] || null,
    };
  }

  // Content for the window: without answers; a hint only after it is revealed, the explanation only after the task is solved.
  // Paths from the roadmap; rooms from content.js, coming-soon entries as { soon: true }.
  content(lang = 'pl') {
    const u = this.user;
    // xp is what the task gives now; nextXp is what it will give after one more hint (null when there are no more).
    // Picks a language from a string or a { pl, en } object; falls back to Polish.
    const txt = (v) => (v && typeof v === 'object' && !Array.isArray(v) && ('pl' in v || 'en' in v) ? (v[lang] || v.pl) : v);
    const open = (r) => (t) => {
      const n = shown(u, t);
      return { id: t.id, story: txt(t.story), question: txt(t.question), xp: xpAfter(t, r.level, n), hints: t.hints.slice(0, n).map(txt), hintCount: t.hints.length,
        nextXp: n < t.hints.length ? xpAfter(t, r.level, n + 1) : null, why: u?.solved[t.id] ? txt(t.why) : '' };
    };
    const ROOMS = new Map(PATHS.flatMap((p) => p.rooms).map((r) => [r.id, r]));
    const room = (r) => ({ ...r, title: txt(r.title), tasks: r.tasks.map(open(r)), sections: r.sections.map((s) => ({ ...s, title: txt(s.title), text: txt(s.text), tasks: s.tasks.map(open(r)) })) });
    const tr = (o) => o[lang] || o.pl;
    return MAP.map((p) => {
      const modules = p.modules.map(([title, items]) => ({
        title: tr(title),
        rooms: items.map((it) => (typeof it === 'string' ? room(ROOMS.get(it)) : { id: it.id, title: tr(it.soon), soon: true })),
      }));
      const rooms = [...new Map(modules.flatMap((m) => m.rooms).filter((r) => !r.soon).map((r) => [r.id, r])).values()];
      return { id: p.id, tier: p.tier, career: p.career, requires: p.requires, title: tr(p.title), desc: tr(p.desc), skills: tr(p.skills), modules, rooms };
    });
  }

  hint(id) {
    if (!this.user || !TASKS.has(id) || this.user.solved[id]) return;
    this.user.hints[id] = Math.min(shown(this.user, TASKS.get(id)) + 1, TASKS.get(id).hints.length);
    this.save();
  }

  answer(id, text) {
    const u = this.user;
    const task = TASKS.get(id);
    if (!u || !task) return { ok: false };
    const given = String(text).trim().toLowerCase();
    if (!task.answers.some((a) => a.trim().toLowerCase() === given)) return { ok: false };
    if (u.solved[id]) return { ok: true, xp: 0 };
    const xp = xpAfter(task, task.room.level, shown(u, task));
    u.solved[id] = { xp, at: Date.now() };
    this.activity();
    return { ok: true, xp };
  }

  // The signed-in player with two players above and two below.
  leaderboard() {
    const rows = Object.values(this.db.users)
      .map((u) => ({ name: u.name, xp: xpOf(u), me: u.name === this.db.current }))
      .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name))
      .map((r, i) => ({ ...r, pos: i + 1, rank: rankOf(r.xp) }));
    const mine = Math.max(0, rows.findIndex((r) => r.me));
    const from = Math.max(0, Math.min(mine - 2, rows.length - 5));
    return rows.slice(from, from + 5);
  }

  // Global leaderboard: whether the account joined, its anonymous identity in Supabase and the data to send.
  get cloud() { return this.user?.cloud || null; }
  setCloud(c, u = this.user) {
    if (!u) return;
    if (c) u.cloud = { joined: !!c.joined, id: c.id || null, refresh: c.refresh || null };
    else delete u.cloud;
    this.save();
  }
  globalRow() {
    const u = this.user;
    return u && { nick: u.name, xp: xpOf(u), zadania: Object.keys(u.solved).filter((id) => TASKS.has(id)).length, seria: streak(u) };
  }

  // For a future leaderboard website: without the password and the salt.
  exportData() {
    const u = this.user;
    return u && { format: 'pentest-academy-profil', version: 1, name: u.name, createdAt: u.createdAt, xp: xpOf(u), solved: u.solved, hints: Object.keys(u.hints), notes: u.notes || {} };
  }
}

module.exports = { Store, TASKS, streak, stats, day, activeDays, rankOf };
