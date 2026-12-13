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

// Liczba kolejnych dni z rozwiązanym zadaniem, licząc od dziś (albo od wczoraj).
function streak(u) {
  const days = new Set(Object.values(u.solved).map((s) => day(new Date(s.at))));
  const d = new Date();
  if (!days.has(day(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(day(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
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

  register(name, pass) {
    name = String(name).trim();
    if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(name)) throw new Error('Nick: 3-20 znaków (litery, cyfry, _ i -).');
    if (String(pass).length < 6) throw new Error('Hasło musi mieć co najmniej 6 znaków.');
    if (Object.keys(this.db.users).some((n) => n.toLowerCase() === name.toLowerCase())) throw new Error('Taki nick już istnieje.');
    const salt = crypto.randomBytes(16).toString('hex');
    this.db.users[name] = { name, salt, hash: crypto.scryptSync(String(pass), salt, 64).toString('hex'), createdAt: Date.now(), solved: {}, hints: {} };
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
    return {
      name: u.name, xp, level: Math.floor(Math.sqrt(xp / 50)) + 1, streak: streak(u),
      rank: RANKS.filter(([min]) => min <= xp).pop()[1],
      next: next ? { xp: next[0], rank: next[1] } : null,
      solved: Object.keys(u.solved).filter((id) => TASKS.has(id)), hints: Object.keys(u.hints),
    };
  }

  // Treść dla okna: bez odpowiedzi; podpowiedź dopiero po jej odsłonięciu.
  content() {
    const hints = this.user?.hints || {};
    return PATHS.map((p) => ({ ...p, rooms: p.rooms.map((r) => ({ ...r, tasks: r.tasks.map((t) => ({
      id: t.id, question: t.question, xp: TASK_XP[r.level], hint: hints[t.id] ? t.hint : null,
    })) })) }));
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

  leaderboard() {
    return Object.values(this.db.users)
      .map((u) => ({ name: u.name, xp: xpOf(u), solved: Object.keys(u.solved).length, streak: streak(u), me: u.name === this.db.current }))
      .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
  }

  // Do przyszłej strony z rankingiem: bez hasła i soli.
  exportData() {
    const u = this.user;
    return u && { format: 'pentest-academy-profil', version: 1, name: u.name, createdAt: u.createdAt, xp: xpOf(u), solved: u.solved, hints: Object.keys(u.hints) };
  }
}

module.exports = { Store, TASKS };
