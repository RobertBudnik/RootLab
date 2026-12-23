'use strict';
// Per-user learning progress. Local-first: the signed-in user's progress is held in
// memory and cached on disk (postep.json), so the app opens and works OFFLINE after the
// first sign-in. Changes are made locally and queued; the IPC layer pushes them to the
// cloud (Supabase, Row Level Security per user) and reconciles on reconnect.
//
// There are no local accounts or passwords here any more: sign-in lives in auth.js,
// the cloud row in cloud.js. All the XP / streak / statistics / content logic is kept
// and works on one in-memory user object.
const fs = require('fs');
const path = require('path');
const { PATHS } = require('./content');
const { BANK } = require('./review-bank');
const { MAP, UNLOCK_SHARE } = require('./map');
const badges = require('./badges');

const TASK_XP = { 1: 10, 2: 20, 3: 30 };
// XP left after revealing hints. With three hints the first is free, the second takes a quarter, the third a half.
// A single hint takes a half. u.hints[id] is the number of revealed hints.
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
const activeDays = (u) => new Set(Object.values(u.solved).map((s) => day(new Date(s.at))));
// Live notes only (a deletion is kept as a tombstone { at, del } for cross-device merge).
const liveNotes = (notes) => Object.fromEntries(Object.entries(notes || {}).filter(([id, n]) => ROOMS.has(id) && n && !n.del && typeof n.text === 'string'));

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
const empty = () => ({ solved: {}, hints: {}, notes: {}, activity: { last: 0, days: {} }, skipped: [], reviews: {} });

// Reviews (Leitner boxes): a solved task comes back after 1, 3, 7, 14 and then every 30 days. Reviews give no XP.
const DAY_MS = 86400000;
const REVIEW_DAYS = [1, 3, 7, 14, 30];
const REVIEW_BATCH = 5;
// A task can be reviewed when it is listed in REVIEW_IDS (content.js) and its answer is not a flag found on a lab machine.
const reviewable = (t) => t.review === true && !t.answers.some((a) => /^PA\{/i.test(a));
const BANK_BY_ID = new Map(BANK.map((b) => [b.id, b]));
// When the learner finished the room (the last task solved), or null while it is not finished.
const roomDoneAt = (u, roomId) => {
  const r = ROOMS.get(roomId);
  return r && r.tasks.every((t) => u.solved[t.id]) ? Math.max(...r.tasks.map((t) => u.solved[t.id].at)) : null;
};
// Reviews that are due, the longest overdue first: solved review tasks, and bank questions of finished rooms.
// Anything never reviewed is due a day after it was solved or the room was finished.
const reviewDue = (u, now = Date.now()) => {
  const all = Object.entries(u.solved).filter(([id]) => TASKS.has(id) && reviewable(TASKS.get(id))).map(([id, s]) => [id, s.at]);
  for (const b of BANK) { const at = roomDoneAt(u, b.room); if (at !== null) all.push([b.id, at]); }
  return all.map(([id, at]) => [id, u.reviews?.[id]?.due ?? at + DAY_MS]).filter(([, due]) => due <= now).sort((a, b) => a[1] - b[1]).map(([id]) => id);
};
// Moves an item to the next box after a right answer, or back to the first one after a miss.
const schedule = (u, id, right, now = Date.now()) => {
  const box = right ? Math.min((u.reviews?.[id]?.box || 0) + 1, REVIEW_DAYS.length) : 0;
  u.reviews ||= {};
  u.reviews[id] = { box, due: now + REVIEW_DAYS[Math.max(box, 1) - 1] * DAY_MS, at: now };
  return box;
};
const shuffle = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const GUEST = 'guest'; // the id of someone who learns without an account
const pick = (lang, v) => (v && typeof v === 'object' && !Array.isArray(v) && ('pl' in v || 'en' in v) ? (v[lang] || v.pl) : v);

// Compares an answer the way a teacher would: the content counts, not the way it was typed. Ignored are
// letter case, Polish accents, extra spaces, quotes around the answer, a full stop at the end, a slash at the
// end of a path, and the dashes and quotes that macOS changes on its own.
const plain = (v) => {
  const s = String(v).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ł/g, 'l')
    .replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/—/g, '--').replace(/[‐‑‒–−]/g, '-').replace(/\s+/g, ' ').trim();
  const bare = s.replace(/^(["'`])(.*)\1$/, '$2').trim().replace(/(.)[.,;]+$/, '$1').trim();
  return bare.replace(/(.)\/$/, '$1');
};
function sameAnswer(given, answer) {
  const g = plain(given), a = plain(answer);
  if (!g) return false;
  if (g === a) return true;
  // A number: “1 056”, “port 22” and “22/tcp” (as nmap prints it) are fine too.
  if (/^\d+$/.test(a)) return (/^\d{1,3}(?: \d{3})+$/.test(g) ? g.replace(/ /g, '') : g.replace(/^port /, '').replace(/\/tcp$/, '')) === a;
  return /^pa\{/.test(a) && g.replace(/ /g, '') === a; // a flag copied with a space or a line break
}

// Deterministic, non-destructive merge of a remote snapshot into a local one.
// Rules (also stated in the PR): solved = union, higher XP per task wins; hints = max
// count per task; notes = last write wins by timestamp (a deletion tombstone counts);
// activity = max seconds per day; skipped = union; onboarded = either; tier = local
// unless it is still the default and remote is set.
function mergeData(local, remote) {
  const a = { ...empty(), ...local }, b = { ...empty(), ...remote };
  const solved = { ...b.solved };
  for (const [id, s] of Object.entries(a.solved || {})) {
    if (!solved[id] || (s?.xp || 0) > (solved[id].xp || 0)) solved[id] = s;
  }
  const hints = { ...b.hints };
  for (const [id, n] of Object.entries(a.hints || {})) hints[id] = Math.max(Number(n) || 0, Number(hints[id]) || 0);
  const notes = { ...b.notes };
  for (const [id, n] of Object.entries(a.notes || {})) {
    if (!notes[id] || (n?.at || 0) >= (notes[id].at || 0)) notes[id] = n;
  }
  const days = { ...(b.activity?.days || {}) };
  for (const [d, sec] of Object.entries(a.activity?.days || {})) days[d] = Math.max(Number(sec) || 0, Number(days[d]) || 0);
  const activity = { last: Math.max(a.activity?.last || 0, b.activity?.last || 0), days };
  const reviews = { ...b.reviews };
  for (const [id, r] of Object.entries(a.reviews || {})) {
    if (!reviews[id] || (r?.at || 0) >= (reviews[id].at || 0)) reviews[id] = r;
  }
  const skipped = [...new Set([...(a.skipped || []), ...(b.skipped || [])])];
  const tier = TIERS.includes(a.tier) && a.tier !== 'zero' ? a.tier : (TIERS.includes(b.tier) ? b.tier : a.tier || 'zero');
  return { solved, hints, notes, activity, skipped, reviews, tier, onboarded: !!(a.onboarded || b.onboarded) };
}

// One signed-in user's progress, in memory and cached on disk. Mutating methods write
// the cache and set `queued` (local changes not yet pushed) and `dirty` (push needed).
class Progress {
  constructor(dir) {
    this.file = path.join(dir, 'postep.json');
    this.user = null;
    this.updatedAt = 0;
    this.queued = false;
    this.dirty = false;
    this.saveFailed = false; // the last write to the disk did not work
    this.onSave = () => {};  // called when saveFailed changes
    try {
      const c = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (c && c.id && c.nick) this._set(c.id, c.nick, c.data || {}, c.updatedAt || 0, !!c.queued);
    } catch { /* no cache yet */ }
  }

  _set(id, nick, data, updatedAt, queued) {
    const d = { ...empty(), ...data };
    this.user = {
      id, name: nick,
      tier: TIERS.includes(d.tier) ? d.tier : 'zero',
      onboarded: !!d.onboarded,
      solved: d.solved && typeof d.solved === 'object' ? d.solved : {},
      hints: d.hints && typeof d.hints === 'object' ? d.hints : {},
      notes: d.notes && typeof d.notes === 'object' ? d.notes : {},
      activity: { last: Number(d.activity?.last) || 0, days: { ...d.activity?.days } },
      skipped: Array.isArray(d.skipped) ? d.skipped : [],
      reviews: d.reviews && typeof d.reviews === 'object' ? d.reviews : {},
    };
    this.updatedAt = updatedAt || 0;
    this.queued = !!queued;
  }

  get guest() { return this.user?.id === GUEST; }
  loadGuest() { this.load({ id: GUEST, nick: GUEST }, null); }

  get hasCache() { return !!this.user; }
  get cachedUser() { return this.user ? { id: this.user.id, nick: this.user.name } : null; }

  // Never throws: the progress stays in memory and can still go to the cloud, and the window
  // shows a warning until a write works again.
  save() {
    if (!this.user) return;
    let failed = false;
    try { this._write(); } catch { failed = true; }
    if (failed !== this.saveFailed) { this.saveFailed = failed; this.onSave(failed); }
  }

  _write() {
    const c = { id: this.user.id, nick: this.user.name, updatedAt: this.updatedAt, queued: this.queued, data: this.snapshot() };
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(c), { mode: 0o600 });
    fs.renameSync(`${this.file}.tmp`, this.file);
  }

  // A local change happened: stamp it, queue a cloud push, cache to disk.
  _touch() { this.updatedAt = Date.now(); this.queued = true; this.dirty = true; this.save(); }

  // Another account signs in while this one still has changes that the cloud did not get: they are
  // put aside in a separate file and merged when this account signs in again.
  _asideFile(id) { return path.join(path.dirname(this.file), `postep-${String(id).replace(/[^\w-]/g, '')}.json`); }
  _putAside(nextId) {
    if (!this.user || this.guest || !this.queued || this.user.id === nextId) return;
    try { fs.writeFileSync(this._asideFile(this.user.id), JSON.stringify(this.snapshot()), { mode: 0o600 }); } catch { /* a full disk */ }
  }
  _takeBack() {
    const file = this._asideFile(this.user.id);
    let data;
    try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return; }
    const u = this.user;
    this._set(u.id, u.name, mergeData(this.snapshot(), data), 0, false);
    this._touch();
    if (!this.saveFailed) fs.rmSync(file, { force: true });
  }

  // Load a user from auth ({ id, nick }) and a cloud progress row (null = fresh account).
  // Used on the first sign-in with an account the cache does not already hold.
  load(authUser, row) {
    this._putAside(authUser.id);
    this._set(authUser.id, authUser.nick, row || {}, row?.updated_at ? Date.parse(row.updated_at) || 0 : 0, false);
    this.dirty = false;
    this.save();
    if (!this.guest) this._takeBack();
  }

  // Reconcile a cloud row into the in-memory user (same account). Marks the result as
  // queued so the merged state is pushed back up.
  merge(authUser, row) {
    if (!this.user || (this.user.id !== authUser.id && !this.guest)) return this.load(authUser, row);
    // A guest who signs in takes the progress along to the account.
    const merged = mergeData(this.snapshot(), row || {});
    this.user = { id: authUser.id, name: authUser.nick || this.user.name, ...merged };
    this.updatedAt = Date.now();
    this.queued = true;
    this.dirty = true;
    this.save();
  }

  clear() {
    this.user = null; this.updatedAt = 0; this.queued = false; this.dirty = false;
    if (this.saveFailed) { this.saveFailed = false; this.onSave(false); }
    try { fs.unlinkSync(this.file); } catch { /* none */ }
  }

  // The blob stored in the cloud progress row (keeps note tombstones for cross-device delete).
  snapshot() {
    const u = this.user;
    if (!u) return null;
    return { solved: u.solved, hints: u.hints, notes: u.notes, activity: u.activity, skipped: u.skipped, reviews: u.reviews, tier: u.tier, onboarded: !!u.onboarded };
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
    // Notes from the backup are used only where the account has no live note yet.
    u.notes ||= {};
    for (const [id, n] of Object.entries(data.notes && typeof data.notes === 'object' ? data.notes : {})) {
      if (ROOMS.has(id) && !(u.notes[id] && !u.notes[id].del) && typeof n?.text === 'string' && n.text.trim()) {
        // Newer than the mark of a removed note, or the next sync would remove the restored one.
        u.notes[id] = { text: n.text.slice(0, NOTE_MAX), at: Math.max(Number.isFinite(n.at) ? Math.min(n.at, Date.now()) : Date.now(), (u.notes[id]?.at || 0) + 1) };
      }
    }
    this._importRest(data);
    this._touch();
  }

  // The parts of a backup besides tasks and notes. Older files have the hints as a list of ids and none of the rest.
  _importRest(data) {
    const u = this.user, now = Date.now(), object = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v) : []);
    const hints = Array.isArray(data.hints) ? data.hints.map((id) => [id, 1]) : object(data.hints);
    for (const [id, n] of hints) {
      const max = TASKS.get(id)?.hints.length;
      if (max && Number.isInteger(n) && n > 0) u.hints[id] = Math.max(Number(u.hints[id]) || 0, Math.min(n, max));
    }
    if (Array.isArray(data.skipped)) u.skipped = [...new Set([...u.skipped, ...data.skipped.filter((id) => MAP.some((p) => p.id === id))])];
    for (const [id, r] of object(data.reviews)) {
      const known = BANK_BY_ID.has(id) || (TASKS.has(id) && reviewable(TASKS.get(id)));
      if (!known || !Number.isInteger(r?.box) || r.box < 0 || r.box > REVIEW_DAYS.length || !Number.isFinite(r.due) || !Number.isFinite(r.at)) continue;
      const at = Math.min(r.at, now);
      if (at > (u.reviews[id]?.at || 0)) u.reviews[id] = { box: r.box, due: Math.min(r.due, now + REVIEW_DAYS.at(-1) * DAY_MS), at };
    }
    for (const [d, sec] of object(data.activity?.days)) {
      if (/^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(sec) && sec > 0) u.activity.days[d] = Math.max(u.activity.days[d] || 0, Math.min(Math.round(sec), DAY_MS / 1000));
    }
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
    this._touch();
  }

  // A passed Fundamentals test: the path counts as done when checking locks.
  skip(pathId) {
    const u = this.user;
    if (!u) return;
    u.skipped = [...new Set([...(u.skipped || []), pathId])];
    this._touch();
  }

  onboarded() { if (this.user) { this.user.onboarded = true; this._touch(); } }

  // The learner's own notes in a room. An empty text removes the note (kept as a tombstone).
  note(roomId, text) {
    const u = this.user;
    if (!u || !ROOMS.has(roomId)) throw new Error('badRoom');
    const t = String(text ?? '').slice(0, NOTE_MAX);
    u.notes ||= {};
    if (t.trim()) u.notes[roomId] = { text: t, at: Date.now() };
    else u.notes[roomId] = { at: Date.now(), del: true };
    this._touch();
  }

  profile() {
    const u = this.user;
    if (!u) return null;
    const xp = xpOf(u);
    const next = RANKS.findIndex((min) => min > xp);
    return {
      name: u.name, xp, streak: streak(u), week: week(u), tier: u.tier || 'zero',
      rank: rankOf(xp), rankXp: RANKS[rankOf(xp)], rankSteps: RANKS, onboarded: !!u.onboarded, stats: stats(u), skipped: u.skipped || [],
      notes: liveNotes(u.notes), reviewDue: reviewDue(u).length,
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
    this._touch();
  }

  answer(id, text) {
    const u = this.user;
    const task = TASKS.get(id);
    if (!u || !task) return { ok: false };
    if (!task.answers.some((a) => sameAnswer(text, a))) return { ok: false };
    if (u.solved[id]) return { ok: true, xp: 0 };
    const xp = xpAfter(task, task.room.level, shown(u, task));
    u.solved[id] = { xp, at: Date.now() };
    this.activity(); // stamps, queues and caches
    return { ok: true, xp };
  }

  // Today's review: up to REVIEW_BATCH solved tasks that are due, without answers.
  review(lang = 'pl') {
    const u = this.user;
    const ids = u ? reviewDue(u) : [];
    return { due: ids.length, items: ids.slice(0, REVIEW_BATCH).map((id) => {
      const b = BANK_BY_ID.get(id);
      if (b) return { id, room: pick(lang, ROOMS.get(b.room).title), question: pick(lang, b.q), options: shuffle([pick(lang, b.ok), ...pick(lang, b.bad)]) };
      const t = TASKS.get(id);
      return { id, room: pick(lang, t.room.title), question: pick(lang, t.question) };
    }) };
  }

  // A review answer. A typed task: a wrong answer changes nothing, a right one moves it to the next box.
  // A bank question (a choice): a wrong pick is a miss, it shows the right answer and goes back to the first box.
  reviewAnswer(id, text, lang = 'pl') {
    const u = this.user, b = BANK_BY_ID.get(id);
    if (b) {
      if (!u || roomDoneAt(u, b.room) === null) return { ok: false };
      const right = [b.ok.pl, b.ok.en].includes(String(text));
      const box = schedule(u, id, right);
      this.activity();
      return right ? { ok: true, box, why: pick(lang, b.why) } : { ok: false, miss: true, answer: pick(lang, b.ok), why: pick(lang, b.why) };
    }
    const task = TASKS.get(id);
    if (!u || !task || !u.solved[id] || !reviewable(task)) return { ok: false };
    if (!task.answers.some((a) => sameAnswer(text, a))) return { ok: false };
    const box = schedule(u, id, true);
    this.activity();
    return { ok: true, box, why: pick(lang, task.why) };
  }

  // “I don't remember”: shows the answer of a task that is already solved and sends it back to the first box.
  reviewShow(id, lang = 'pl') {
    const u = this.user, b = BANK_BY_ID.get(id);
    if (b) {
      if (!u || roomDoneAt(u, b.room) === null) return { ok: false };
      schedule(u, id, false);
      this.activity();
      return { ok: true, answer: pick(lang, b.ok), why: pick(lang, b.why) };
    }
    const task = TASKS.get(id);
    if (!u || !task || !u.solved[id] || !reviewable(task)) return { ok: false };
    schedule(u, id, false);
    this.activity();
    return { ok: true, answer: task.answers[0], why: pick(lang, task.why) };
  }

  // The public leaderboard summary for this user: nick, XP, number of tasks and streak.
  globalRow() {
    const u = this.user;
    return u && { nick: u.name, xp: xpOf(u), zadania: Object.keys(u.solved).filter((id) => TASKS.has(id)).length, seria: streak(u) };
  }

  // A progress backup the learner can save to a file: no account data, just progress.
  exportData() {
    const u = this.user;
    return u && { format: 'pentest-academy-profil', version: 1, name: u.name, xp: xpOf(u), solved: u.solved, hints: u.hints, notes: liveNotes(u.notes), skipped: u.skipped, reviews: u.reviews, activity: u.activity };
  }
}

module.exports = { Progress, TASKS, streak, stats, day, activeDays, rankOf, mergeData, sameAnswer };
