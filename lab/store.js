'use strict';
// Konta lokalne i postępy. Jeden plik JSON; hasła tylko jako scrypt.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { PATHS } = require('./content');

const TASK_XP = { 1: 10, 2: 20, 3: 30 };
const RANKS = [[0, 'Nowicjusz'], [100, 'Adept'], [300, 'Zwiadowca'], [600, 'Junior Pentester'], [1000, 'Pentester'], [1400, 'Mistrz poligonu']];
const TASKS = new Map(PATHS.flatMap((p) => p.rooms.flatMap((r) => r.tasks.map((t) => [t.id, { ...t, room: r }]))));

const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const xpOf = (u) => Object.values(u.solved).reduce((sum, s) => sum + s.xp, 0);

const TIERS = ['zero', 'basic', 'adv'];
const activeDays = (u) => new Set(Object.values(u.solved).map((s) => day(new Date(s.at))));

// Liczba dni z rozwiązanym zadaniem w bieżącej serii. Jeden opuszczony dzień na 7 jej nie przerywa;
// dzisiejszy dzień bez zadania jeszcze się nie liczy jako opuszczony.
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

// Bieżący tydzień od poniedziałku: które dni były aktywne.
function week(u, now = new Date()) {
  const days = activeDays(u);
  const d = new Date(now);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, () => { const on = days.has(day(d)); d.setDate(d.getDate() + 1); return on; });
}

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
    if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(name)) throw new Error('Nick: 3-20 znaków (litery, cyfry, _ i -).');
    if (String(pass).length < 6) throw new Error('Hasło musi mieć co najmniej 6 znaków.');
    if (Object.keys(this.db.users).some((n) => n.toLowerCase() === name.toLowerCase())) throw new Error('Taki nick już istnieje.');
    const salt = crypto.randomBytes(16).toString('hex');
    this.db.users[name] = { name, salt, hash: crypto.scryptSync(String(pass), salt, 64).toString('hex'), createdAt: Date.now(), tier: TIERS.includes(tier) ? tier : 'zero', solved: {}, hints: {} };
    this.db.current = name;
    this.save();
  }

  login(name, pass) {
    const u = Object.values(this.db.users).find((x) => x.name.toLowerCase() === String(name).trim().toLowerCase());
    if (!u || !crypto.timingSafeEqual(crypto.scryptSync(String(pass), u.salt, 64), Buffer.from(u.hash, 'hex'))) {
      throw new Error('Zły nick lub hasło.');
    }
    this.db.current = u.name;
    this.save();
  }

  logout() { this.db.current = null; this.save(); }

  profile() {
    const u = this.user;
    if (!u) return null;
    const xp = xpOf(u);
    const next = RANKS.find(([min]) => min > xp);
    const current = RANKS.filter(([min]) => min <= xp).pop();
    return {
      name: u.name, xp, streak: streak(u), week: week(u), tier: u.tier || 'zero',
      rank: current[1], rankXp: current[0],
      next: next ? { xp: next[0], rank: next[1] } : null,
      solved: Object.keys(u.solved).filter((id) => TASKS.has(id)), hints: Object.keys(u.hints),
      last: Object.entries(u.solved).filter(([id]) => TASKS.has(id)).sort((a, b) => b[1].at - a[1].at)[0]?.[0] || null,
    };
  }

  // Treść dla okna: bez odpowiedzi; podpowiedź dopiero po jej odsłonięciu.
  content() {
    const hints = this.user?.hints || {};
    const open = (r) => (t) => ({ id: t.id, question: t.question, xp: TASK_XP[r.level], hint: hints[t.id] ? t.hint : null });
    return PATHS.map((p) => ({ ...p, rooms: p.rooms.map((r) => ({
      ...r, tasks: r.tasks.map(open(r)), sections: r.sections.map((s) => ({ ...s, tasks: s.tasks.map(open(r)) })),
    })) }));
  }

  hint(id) {
    if (!this.user || !TASKS.has(id)) return;
    this.user.hints[id] = true;
    this.save();
  }

  answer(id, text) {
    const u = this.user;
    const task = TASKS.get(id);
    if (!u || !task) return { ok: false };
    const given = String(text).trim().toLowerCase();
    if (!task.answers.some((a) => a.trim().toLowerCase() === given)) return { ok: false };
    if (u.solved[id]) return { ok: true, xp: 0 };
    const full = TASK_XP[task.room.level];
    const xp = u.hints[id] ? full / 2 : full;
    u.solved[id] = { xp, at: Date.now() };
    this.save();
    return { ok: true, xp };
  }

  // Zalogowany gracz i po dwóch nad nim i pod nim.
  leaderboard() {
    const rows = Object.values(this.db.users)
      .map((u) => ({ name: u.name, xp: xpOf(u), me: u.name === this.db.current }))
      .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name))
      .map((r, i) => ({ ...r, pos: i + 1, rank: RANKS.filter(([min]) => min <= r.xp).pop()[1] }));
    const mine = Math.max(0, rows.findIndex((r) => r.me));
    const from = Math.max(0, Math.min(mine - 2, rows.length - 5));
    return rows.slice(from, from + 5);
  }

  // Do przyszłej strony z rankingiem: bez hasła i soli.
  exportData() {
    const u = this.user;
    return u && { format: 'pentest-academy-profil', version: 1, name: u.name, createdAt: u.createdAt, xp: xpOf(u), solved: u.solved, hints: Object.keys(u.hints) };
  }
}

module.exports = { Store, TASKS, streak };
