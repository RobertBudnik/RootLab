'use strict';
// System testów poprawności RootLab. Każdy "endpoint" to nazwany test jednej części aplikacji.
// Uruchom: node test/healthcheck.js [prefiks]   (prefiks zawęża do wybranych testów)
// Nie wymaga labu ani Electrona. Kod i komendy po angielsku, opisy po polsku.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const only = process.argv[2] || '';
const checks = [];
const endpoint = (name, fn) => checks.push({ name, fn });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rootlab-hc-'));

// Atrapa Electrona, żeby dało się wczytać updater bez okna.
const realResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...a) { return req === 'electron' ? 'electron-stub' : realResolve.call(this, req, ...a); };
require.cache['electron-stub'] = { id: 'electron-stub', exports: { app: { getVersion: () => '1.16.0', getPath: () => os.tmpdir(), getAppPath: () => process.cwd(), on: () => {}, relaunch: () => {}, exit: () => {}, quit: () => {} } }, loaded: true };

const { PATHS } = require('../lab/content');
const { MAP, UNLOCK_SHARE } = require('../lab/map');
const { Progress, TASKS, mergeData } = require('../lab/store');
const { Settings } = require('../lab/settings');
const placement = require('../lab/placement');
const badges = require('../lab/badges');
const { Lab } = require('../lab/orchestrator');
const { newer } = require('../lab/updater');

global.window = {};
(0, eval)(fs.readFileSync(path.join(__dirname, '..', 'src', 'i18n.js'), 'utf8'));
const I18N = global.window.I18N;

const rooms = PATHS.flatMap((p) => p.rooms);
const tasks = rooms.flatMap((r) => r.tasks);
const V = (x, l) => (x && typeof x === 'object' && !Array.isArray(x) && ('pl' in x || 'en' in x) ? (x[l] || x.pl) : x);
const LANGS = ['pl', 'en'];
const fold = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? flat(v, p + k + '.') : [[p + k, v]]));

// ---- i18n ----
endpoint('i18n.klucze-zgodne', () => {
  const pl = flat(I18N.pl).map(([k]) => k).sort();
  const en = flat(I18N.en).map(([k]) => k).sort();
  assert.deepStrictEqual(pl, en, 'inne klucze w pl i en');
});
endpoint('i18n.angielski-bez-polskiego', () => {
  for (const [k, v] of flat(I18N.en)) {
    const s = Array.isArray(v) ? v.flat(9).join(' ') : typeof v === 'function' ? '' : String(v);
    assert(!/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/.test(s), `en.${k} ma polskie znaki: ${s}`);
  }
});
endpoint('i18n.niepuste', () => {
  for (const lang of ['pl', 'en']) for (const [k, v] of flat(I18N[lang])) {
    const vals = Array.isArray(v) ? v.flat(9) : [typeof v === 'function' ? v('a', 1, 2, 3) : v];
    for (const x of vals) assert(typeof x === 'string' && x.trim(), `${lang}.${k} puste`);
  }
});

// ---- treść pokoi ----
endpoint('tresc.id-unikalne', () => {
  const seen = new Set();
  for (const t of tasks) { assert(!seen.has(t.id), `powtórzony id zadania: ${t.id}`); seen.add(t.id); }
});
endpoint('tresc.odpowiedzi', () => {
  for (const t of tasks) {
    assert(Array.isArray(t.answers) && t.answers.length, `${t.id}: brak odpowiedzi`);
    for (const a of t.answers) assert(typeof a === 'string' && a.trim(), `${t.id}: pusta odpowiedź`);
  }
});
endpoint('tresc.podpowiedzi', () => {
  for (const t of tasks) {
    assert([1, 3].includes(t.hints.length), `${t.id}: ${t.hints.length} podpowiedzi (ma być 1 albo 3)`);
    for (const h of t.hints) for (const l of LANGS) assert(V(h, l) && V(h, l).trim().length > 3, `${t.id}: pusta podpowiedź (${l})`);
    if (t.hints.length === 3) { assert(t.story && V(t.story, 'pl').trim(), `${t.id}: brak historii`); assert(t.why && V(t.why, 'pl').trim(), `${t.id}: brak "dlaczego"`); }
  }
});
endpoint('tresc.bez-wycieku-odpowiedzi', () => {
  const skip = new Set(['tak', 'nie', 'no', 'yes']);
  for (const t of tasks) for (const l of LANGS) {
    const where = t.hints.map((h) => fold(V(h, l))).join(' ');
    for (const a of t.answers) {
      const n = fold(a);
      if (n.length < 3 || skip.has(n) || /^\d+$/.test(n)) continue;
      assert(!where.includes(n), `${t.id} (${l}): podpowiedź zdradza odpowiedź "${a}"`);
    }
  }
});
endpoint('tresc.poziom-i-xp', () => {
  for (const r of rooms) assert([1, 2, 3].includes(r.level), `${r.id}: zły poziom ${r.level}`);
});
endpoint('tresc.bez-osieroconych-zmiennych', () => {
  const ok = new Set(['IP', 'SOC']);
  for (const r of rooms) for (const s of r.sections) {
    const txt = LANGS.map((l) => V(s.text, l) + ' ' + s.tasks.map((t) => LANGS.map((ll) => (V(t.story, ll) || '') + V(t.question, ll) + t.hints.map((h) => V(h, ll)).join(' ')).join(' ')).join(' ')).join(' ');
    for (const m of txt.matchAll(/\{([A-Z]+)\}/g))
      assert(ok.has(m[1]), `${r.id}: nieznana zmienna {${m[1]}}`);
  }
});

// ---- dwujęzyczność ----
endpoint('tresc.dwujezyczna-pelna', () => {
  const bi = (x) => x && typeof x === 'object' && !Array.isArray(x) && 'pl' in x && 'en' in x && String(x.en).trim();
  const miss = [];
  for (const r of rooms) {
    if (!bi(r.title)) miss.push(`${r.id}: tytuł`);
    for (const [si, s] of r.sections.entries()) {
      if (!bi(s.title)) miss.push(`${r.id}/s${si}: tytuł sekcji`);
      if (!bi(s.text)) miss.push(`${r.id}/s${si}: teoria`);
      for (const t of s.tasks) {
        if (!bi(t.question)) miss.push(`${t.id}: pytanie`);
        if (t.story && typeof t.story === 'object' && !bi(t.story)) miss.push(`${t.id}: historia`);
        if (t.why && typeof t.why === 'object' && !bi(t.why)) miss.push(`${t.id}: dlaczego`);
        for (const [hi, h] of t.hints.entries()) if (!bi(h)) miss.push(`${t.id}: podpowiedź ${hi + 1}`);
      }
    }
  }
  assert(miss.length === 0, `bez angielskiego: ${miss.length} (${miss.slice(0, 5).join('; ')})`);
});

// ---- mapa drogi ----
endpoint('mapa.pokoje-istnieja', () => {
  const have = new Set(rooms.map((r) => r.id));
  for (const p of MAP) for (const [, items] of p.modules) for (const it of items) {
    const id = typeof it === 'string' ? it : it.id;
    if (typeof it === 'string') assert(have.has(id), `mapa wskazuje nieistniejący pokój: ${id}`);
  }
});
endpoint('mapa.pokoje-uzyte', () => {
  const inMap = new Set(MAP.flatMap((p) => p.modules.flatMap(([, i]) => i.filter((x) => typeof x === 'string'))));
  for (const r of rooms) assert(inMap.has(r.id), `pokój nie jest w mapie: ${r.id}`);
});
endpoint('mapa.zaleznosci', () => {
  const ids = new Set(MAP.map((p) => p.id));
  for (const p of MAP) {
    assert(['zero', 'basic', 'adv'].includes(p.tier), `${p.id}: zły tier ${p.tier}`);
    if (p.requires) assert(ids.has(p.requires), `${p.id}: requires wskazuje nieistniejącą ścieżkę ${p.requires}`);
  }
  assert(UNLOCK_SHARE > 0 && UNLOCK_SHARE <= 1, 'zły UNLOCK_SHARE');
});

// ---- odznaki ----
endpoint('odznaki.definicje', () => {
  for (const b of badges.list('pl')) assert(b.id && b.name && b.desc, `odznaka bez nazwy: ${b.id}`);
  for (const b of badges.list('en')) assert(b.name && b.desc, `odznaka bez tłumaczenia: ${b.id}`);
});

// ---- test z Podstaw ----
endpoint('test-poziomujacy.ocena', () => {
  const n = placement.questions('pl').length;
  const good = {}, bad = {};
  const src = require('../lab/placement');
  // odtwarzamy poprawne odpowiedzi z pierwszej opcji każdego pytania
  const correct = {};
  const raw = fs.readFileSync(path.join(__dirname, '..', 'lab', 'placement.js'), 'utf8');
  const QUESTIONS = new Function(raw.match(/const QUESTIONS = \[[\s\S]*?\n\];/)[0] + ';return QUESTIONS')();
  QUESTIONS.forEach((q, i) => { correct[i] = q.pl[1]; bad[i] = q.pl[2]; });
  const g1 = src.grade(correct, 'pl');
  assert(g1.passed && g1.score === g1.total, 'wszystkie dobre: powinno zdać');
  const g0 = src.grade(bad, 'pl');
  assert(!g0.passed, 'wszystkie złe: nie powinno zdać');
  assert(src.PASS <= g1.total && src.PASS > g1.total / 2, 'zły próg zdania');
});
endpoint('test-poziomujacy.nie-zdradza', () => {
  const raw = fs.readFileSync(path.join(__dirname, '..', 'lab', 'placement.js'), 'utf8');
  const QUESTIONS = new Function(raw.match(/const QUESTIONS = \[[\s\S]*?\n\];/)[0] + ';return QUESTIONS')();
  const qs = placement.questions('pl');
  qs.forEach((q, i) => {
    assert(!('correct' in q) && !('answer' in q), 'pytanie nie może zawierać poprawnej odpowiedzi');
    assert.deepStrictEqual([...q.options].sort(), QUESTIONS[i].pl.slice(1).sort(), `inne opcje w pytaniu ${i}`);
  });
});

// ---- postępy (lokalny cache + chmura) ----
function withProgress(fn) {
  const dir = tmp();
  try { const p = new Progress(dir); p.load({ id: 'u1', nick: 'ola' }, null); return fn(p, dir); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
endpoint('postep.odpowiedz-i-xp', () => withProgress((s) => {
  const t = tasks.find((x) => TASKS.get(x.id).room.level === 1) || tasks[0];
  assert.strictEqual(s.answer(t.id, 'zupełnie-zła-odpowiedź').ok, false, 'zła odpowiedź: ok=false');
  const r = s.answer(t.id, t.answers[0]);
  assert(r.ok && r.xp > 0, 'dobra odpowiedź powinna dać XP');
  assert.strictEqual(s.answer(t.id, t.answers[0]).xp, 0, 'drugie rozwiązanie: 0 XP');
}));
endpoint('tresc.lata-sqli-zgodna-z-plikami', () => {
  const dir = path.join(__dirname, '..', 'lab', 'scenarios', 'poligon');
  const shop = fs.readFileSync(path.join(dir, 'sklep-kursanta.py'), 'utf8');
  const select = shop.split('\n').map((l, i) => [l, i + 1]).filter(([l]) => l.includes('SELECT'));
  assert.strictEqual(select.length, 1, 'sklep-kursanta.py: dokładnie jedno SELECT');
  assert.deepStrictEqual(TASKS.get('lata-sqli.gdzie').answers, [String(select[0][1])], 'numer linii z SELECT zgadza się z odpowiedzią');
  assert(shop.includes(TASKS.get('lata-sqli.atak').answers[0]), 'flaga ataku jest w kopii sklepu');
  assert(fs.readFileSync(path.join(dir, 'lata-testu.py'), 'utf8').includes(TASKS.get('lata-sqli.lata').answers[0]), 'flaga łaty jest w lata-testu');
  // The new files are copied at every start. If a template included them, the base fingerprint would change and force a rebuild.
  for (const role of ['attacker', 'target', 'soc']) {
    const yaml = fs.readFileSync(path.join(dir, `${role}.yaml`), 'utf8');
    for (const f of ['sklep-kursanta.py', 'sklep-start.sh', 'lata-testu.py']) assert(!yaml.includes(f), `${role}.yaml nie może wskazywać ${f}`);
  }
});
endpoint('postep.powtorki-lista', () => {
  const { REVIEW_IDS } = require('../lab/content');
  for (const id of REVIEW_IDS) assert(TASKS.has(id), `${id}: powtórka wskazuje na nieistniejące zadanie`);
  for (const id of REVIEW_IDS) assert(!TASKS.get(id).answers.some((a) => /^PA\{/i.test(a)), `${id}: flaga z labu nie może być powtórką`);
  assert(REVIEW_IDS.size >= 20, 'powtórek powinno być dość na codzienną sesję');
});
endpoint('postep.powtorki', () => withProgress((s) => {
  const flag = (x) => x.answers.some((a) => /^PA\{/i.test(a));
  const t = tasks.find((x) => TASKS.get(x.id).review), f = tasks.find(flag), other = tasks.find((x) => TASKS.get(x.id).review && x.id !== t.id);
  assert.strictEqual(s.reviewAnswer(tasks.find((x) => !TASKS.get(x.id).review && !flag(x)).id, 'x').ok, false, 'zadanie z labu nie ma powtórki');
  assert.strictEqual(s.review('pl').due, 0, 'bez rozwiązanych zadań nie ma powtórek');
  s.answer(t.id, t.answers[0]); s.answer(f.id, f.answers[0]);
  assert.strictEqual(s.review('pl').due, 0, 'świeżo rozwiązane zadanie jeszcze nie wraca');
  for (const id of [t.id, f.id]) s.user.solved[id].at -= 2 * 86400000;
  const r = s.review('pl');
  assert.deepStrictEqual(r.items.map((i) => i.id), [t.id], 'wraca zadanie z wiedzą, flaga z labu nie');
  assert(!('answers' in r.items[0]) && !('answer' in r.items[0]), 'powtórka nie może zawierać odpowiedzi');
  assert.strictEqual(s.profile().reviewDue, 1, 'profil liczy powtórki');
  assert.strictEqual(s.reviewAnswer(t.id, 'zupełnie-zła-odpowiedź').ok, false, 'zła odpowiedź: ok=false');
  assert.strictEqual(s.review('pl').due, 1, 'zła odpowiedź niczego nie zmienia');
  assert.strictEqual(s.reviewAnswer(other.id, other.answers[0]).ok, false, 'nierozwiązane zadanie nie ma powtórki');
  assert.strictEqual(s.reviewAnswer(f.id, f.answers[0]).ok, false, 'flaga z labu nie ma powtórki');
  assert.strictEqual(s.reviewAnswer(t.id, t.answers[0]).box, 1, 'dobra odpowiedź: pierwsze pudełko');
  assert.strictEqual(s.review('pl').due, 0, 'po dobrej odpowiedzi zadanie znika na dziś');
  s.user.reviews[t.id].due = 0;
  assert.strictEqual(s.reviewAnswer(t.id, t.answers[0]).box, 2, 'druga dobra odpowiedź: drugie pudełko');
  assert(Math.abs(s.user.reviews[t.id].due - Date.now() - 3 * 86400000) < 60000, 'drugie pudełko: za 3 dni');
  s.user.reviews[t.id].due = 0;
  const shown = s.reviewShow(t.id);
  assert.strictEqual(shown.answer, t.answers[0], 'pokazanie odpowiedzi zadania, które jest rozwiązane');
  assert.strictEqual(s.user.reviews[t.id].box, 0, 'pokazanie odpowiedzi cofa do pierwszego pudełka');
  assert.strictEqual(s.reviewShow(other.id).ok, false, 'nie pokazuje odpowiedzi nierozwiązanego zadania');
  const m = mergeData({ reviews: { a: { box: 1, due: 1, at: 1 } } }, { reviews: { a: { box: 2, due: 2, at: 2 }, b: { box: 1, due: 1, at: 1 } } });
  assert.strictEqual(m.reviews.a.box, 2, 'scalanie: nowszy wpis wygrywa');
  assert(m.reviews.b, 'scalanie: wpis z drugiej strony zostaje');
}));
endpoint('bezpieczenstwo.token-szyfrowany', () => {
  const { Auth } = require('../lab/auth');
  const dir = tmp();
  const safe = { isEncryptionAvailable: () => true, encryptString: (t) => Buffer.from(`x:${t}`).reverse(), decryptString: (b) => Buffer.from(b).reverse().toString().slice(2) };
  const a = new Auth({ url: 'https://x.example', key: 'k'.repeat(30), dir, safe });
  a._store({ access_token: 'acc', refresh_token: 'sekretny-refresh', expires_in: 3600, user: { id: 'u1', email: 'a@b.c' } });
  const raw = fs.readFileSync(path.join(dir, 'sesja.json'), 'utf8');
  assert(!raw.includes('sekretny-refresh'), 'token nie leży jawnie na dysku');
  assert.strictEqual(new Auth({ url: 'https://x.example', key: 'k'.repeat(30), dir, safe }).saved.refresh, 'sekretny-refresh', 'odczyt po odszyfrowaniu');
  assert.strictEqual(new Auth({ url: 'https://x.example', key: 'k'.repeat(30), dir }).saved, null, 'bez klucza systemowego szyfrowany token = brak sesji');
  fs.writeFileSync(path.join(dir, 'sesja.json'), JSON.stringify({ refresh: 'stary', id: 'u1' }));
  assert.strictEqual(new Auth({ url: 'https://x.example', key: 'k'.repeat(30), dir, safe }).saved.refresh, 'stary', 'stary plik jawny nadal działa');
});
endpoint('auth.rejestracja-bez-kodu', async () => {
  const { Auth } = require('../lab/auth');
  const reply = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
  const make = (routes) => new Auth({ url: 'https://x.example', key: 'k'.repeat(30), dir: tmp(), fetchImpl: async (u) => routes(u) });
  const session = { access_token: 'a', refresh_token: 'r', expires_in: 3600, user: { id: 'u1', email: 'a@b.c', user_metadata: { nick: 'ala' } } };
  // Potwierdzanie wyłączone: rejestracja od razu daje sesję.
  assert.strictEqual((await make(() => reply(200, session)).signUp('a@b.c', 'x', 'ala', 'zero')).user.id, 'u1');
  // Rejestracja bez sesji, ale logowanie działa (potwierdzanie wyłączone po stronie serwera).
  const off = make((u) => (u.includes('/signup') ? reply(200, { id: 'u1' }) : reply(200, session)));
  assert.strictEqual((await off.signUp('a@b.c', 'x', 'ala', 'zero')).user.id, 'u1');
  // Potwierdzanie włączone: serwer odmawia logowania, więc zostaje ekran z kodem.
  const on = make((u) => (u.includes('/signup') ? reply(200, { id: 'u1' }) : reply(400, { error_code: 'email_not_confirmed', msg: 'Email not confirmed' })));
  assert.deepStrictEqual(await on.signUp('a@b.c', 'x', 'ala', 'zero'), { verify: true });
  // Inny błąd nie jest ukrywany.
  const bad = make((u) => (u.includes('/signup') ? reply(200, { id: 'u1' }) : reply(400, { error_code: 'invalid_credentials', msg: 'Invalid login' })));
  await assert.rejects(() => bad.signUp('a@b.c', 'x', 'ala', 'zero'), /Invalid login/);
});
endpoint('auth.rejestracja-zerwane-polaczenie', async () => {
  const { Auth } = require('../lab/auth');
  const a = new Auth({ url: 'https://x.example', key: 'k'.repeat(30), dir: tmp(), fetchImpl: async (u) => {
    if (u.includes('/signup')) return { ok: true, status: 200, text: async () => '{"id":"u1"}' };
    throw new Error('brak sieci');
  } });
  assert.deepStrictEqual(await a.signUp('a@b.c', 'x', 'ala', 'zero'), { created: true }, 'konto istnieje, więc bez ekranu z kodem');
});
endpoint('chmura.kolumny-w-migracjach', () => {
  // Pole bez kolumny w bazie psuje cały zapis postępów i logowanie.
  const dir = path.join(__dirname, '..', 'supabase', 'migrations');
  const sql = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  withProgress((s) => { for (const k of Object.keys(s.snapshot())) assert(new RegExp(`^\\s*(add column if not exists )?${k}\\s+(jsonb|text|boolean)`, 'm').test(sql), `kolumna ${k} nie istnieje w migracjach`); });
});
endpoint('chmura.zapis-bez-kolumny-reviews', async () => {
  const { Cloud } = require('../lab/cloud');
  const bodies = [], c = new Cloud();
  c.call = async (_m, _r, { body }) => { bodies.push(body); if ('reviews' in body) throw new Error("Could not find the 'reviews' column of 'progress' in the schema cache"); };
  await c.saveProgress('t', 'u1', { solved: { a: 1 }, reviews: { b: 1 } });
  assert.strictEqual(bodies.length, 2); assert(!('reviews' in bodies[1])); assert.deepStrictEqual(bodies[1].solved, { a: 1 });
  await c.saveProgress('t', 'u1', { solved: {}, reviews: {} });
  assert.strictEqual(bodies.length, 3, 'kolejny zapis od razu bez kolumny');
  c.call = async () => { throw new Error('inny błąd'); };
  await assert.rejects(() => c.saveProgress('t', 'u1', {}), /inny błąd/);
});
endpoint('repo.jedna-nazwa', () => {
  // The updater and the installer accept files only from this address, so one old name stops the updates.
  const read = (f) => require('fs').readFileSync(require('path').join(__dirname, '..', f), 'utf8');
  const names = ['lab/updater.js', 'scripts/install.sh', 'scripts/setup-mac.sh', 'scripts/release.sh'].map((f) => read(f).match(/REPO ?= ?'?([\w.-]+\/[\w.-]+)/)[1]);
  assert.deepStrictEqual([...new Set(names)], ['RobertBudnik/RootLab']);
  assert(read('README.md').includes(`raw.githubusercontent.com/${names[0]}/main/scripts/install.sh`));
});
endpoint('aktualizacja.nowa-nazwa-repo', () => {
  // Zmiana nazwy repo nie może odebrać przycisku „Zaktualizuj”, a obcy adres nie może przejść.
  const { releaseFile } = require('../lab/updater');
  const file = 'releases/download/v9.9.9/RootLab-9.9.9-arm64-mac.zip';
  for (const repo of ['RootLab', 'try_hack_me_for_beginners', 'inna-nazwa.2']) assert(releaseFile(`https://github.com/RobertBudnik/${repo}/${file}`), repo);
  for (const bad of [`https://github.com/ktos/RootLab/${file}`, `http://github.com/RobertBudnik/RootLab/${file}`, `https://github.com.zlo.pl/RobertBudnik/RootLab/${file}`,
    `https://githubXcom/RobertBudnik/RootLab/${file}`, `https://github.com/RobertBudnik/../ktos/${file}`, `https://github.com/RobertBudnik/RootLab/releases/download/../../../ktos/x.zip`,
    'https://github.com/RobertBudnik/RootLab/archive/main.zip', `https://github.com/RobertBudnik/RootLab/releases/download/%2e%2e/%2E%2E/%2e%2e/%2e%2e/ktos/x/${file}`, `https://zlo.pl/?https://github.com/RobertBudnik/RootLab/${file}`]) assert(!releaseFile(bad), bad);
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'lab', 'updater.js'), 'utf8');
  assert(src.includes('api.github.com/repositories/${REPO_ID}/'), 'wydania szukane po numerze repo, nie po nazwie');
});
endpoint('aktualizacja.ponawianie', async () => {
  // Ponowienie pyta GitHuba o świeże dane, a licznik porażek zeruje się po sukcesie i przy nowym sprawdzeniu.
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  const code = src.slice(src.indexOf('let updateFails = 0;'), src.indexOf('lab.onUpdateProgress('));
  const els = {}, results = [];
  let checks = 0, version = '9.0.0';
  const lab = {
    checkUpdate: async () => { checks++; return { version, url: 'x', install: true, ready: false }; },
    downloadUpdate: async () => (results.shift() ? { version } : { error: 'x' }),
  };
  const checkUpdate = new Function('lab', 't', '$', `${code}; return checkUpdate;`)(lab, () => I18N.pl, (id) => (els[id] ||= {}));
  const click = () => els['#updatebtn'].onclick(), label = () => els['#updatebtn'].textContent;
  await checkUpdate(); await click();
  assert.strictEqual(label(), I18N.pl.tryAgain); assert.strictEqual(checks, 1);
  version = '9.0.1'; results.push(true); await click();
  assert.strictEqual(checks, 2, 'ponowienie sprawdza wydanie jeszcze raz');
  assert.strictEqual(els['#updatetext'].textContent, I18N.pl.updateReady('9.0.1'));
  for (let round = 0; round < 2; round++) {
    await checkUpdate();
    await click(); assert.strictEqual(label(), I18N.pl.tryAgain, `runda ${round}`);
    await click(); assert.strictEqual(label(), I18N.pl.tryAgain, `runda ${round}`);
    await click(); assert.strictEqual(label(), I18N.pl.download, 'strona GitHuba dopiero po trzeciej porażce');
  }
});
endpoint('teksty.bez-martwych', () => {
  const fs = require('fs'), path = require('path'), vm = require('vm');
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
  const code = ['app.js', 'labpane.js', 'index.html'].map(read).join('\n');
  // Both languages are plain objects in i18n.js; keys of `errors` come from the main process, so they are skipped.
  const box = { window: {} };
  vm.createContext(box);
  const name = read('i18n.js').match(/(\w+)\s*=\s*\{\s*pl: \{/)[1];
  const texts = vm.runInContext(`${read('i18n.js')}\n;(typeof ${name} === 'undefined' ? window.${name} : ${name})`, box);
  assert.deepStrictEqual(Object.keys(texts.pl).sort(), Object.keys(texts.en).sort(), 'PL i EN mają te same klucze');
  const dead = Object.keys(texts.pl).filter((k) => !new RegExp(`\\b${k}\\b`).test(code));
  assert(!dead.length, `nieużywane teksty: ${dead.join(', ')}`);
});
endpoint('odpowiedzi.wyrozumiale-sprawdzanie', () => {
  const { sameAnswer: same, TASKS } = require('../lab/store');
  for (const [g, a] of [['  PORT 22 ', '22'], ['22/tcp', '22'], ['1 056', '1056'], ['22.', '22'], ['–sn', '-sn'], ['"KowalskiWeb/1.3"', 'KowalskiWeb/1.3'], ['/backup/', '/backup'],
    ['/var/log/zdalne', '/var/log/zdalne/'], ['slabe  haslo', 'słabe hasło'], ['`Zima2025!`', 'Zima2025!'], ['PA{abc_ def}', 'PA{abc_def}'], ['zarzad', 'zarząd'], ['10.20.30.40.', '10.20.30.40']]) assert(same(g, a), `${g} = ${a}`);
  for (const [g, a] of [['', '0'], ['.', '0'], ['/', '/backup'], ['221', '22'], ['2 2', '22'], ['22 23', '22'], ['Zima2025', 'Zima2025!'], ['PA{abcdef}', 'PA{abc_def}'], ['backup', '/backup'], ['sn', '-sn'], ['10.20.30.4', '10.20.30.40']]) assert(!same(g, a), `${g} ≠ ${a}`);
  for (const t of TASKS.values()) for (const a of t.answers) assert(same(a, a), `${t.id}: ${a}`);
});
endpoint('postep.gosc-przechodzi-na-konto', () => {
  const s = new Progress(tmp());
  s.loadGuest(); assert(s.guest);
  const [a, b] = rooms[0].tasks;
  s.answer(a.id, [a.answers].flat()[0]); s.note(rooms[0].id, 'notatka');
  assert(new Progress(path.dirname(s.file)).guest, 'gość przetrwał restart');
  s.merge({ id: 'u1', nick: 'ola' }, { solved: { [b.id]: { xp: 10, at: 1 } }, tier: 'adv' });
  assert(!s.guest); assert.strictEqual(s.user.id, 'u1'); assert.strictEqual(s.user.name, 'ola');
  assert(s.user.solved[a.id] && s.user.solved[b.id], 'postępy gościa i konta razem');
  assert.strictEqual(s.user.tier, 'adv'); assert(s.queued, 'połączone postępy czekają na wysłanie');
  s.merge({ id: 'u2', nick: 'jan' }, null);
  assert.deepStrictEqual(s.user.solved, {}, 'postępy jednego konta nie przechodzą na drugie');
});
endpoint('lab.zgoda-na-pobieranie', async () => {
  assert.strictEqual(new Settings(tmp(), 'pl').data.labDownload, false, 'bez zgody nic się nie pobiera');
  const ipc = fs.readFileSync(path.join(__dirname, '..', 'lab', 'ipc.js'), 'utf8');
  assert(/if \(settings\.data\.labDownload && /.test(ipc), 'budowa w tle tylko po zgodzie');
  const l = new Lab({ dataDir: tmp(), scenarioDir: path.join(__dirname, '..', 'lab', 'scenarios', 'poligon') });
  const steps = []; l.on('change', () => { if (l.step && steps[steps.length - 1] !== l.step.key) steps.push(l.step.key); });
  l.preflight = async () => ({ ok: true, built: false, limactl: null });
  l.limaBin = () => '/x'; l.find = async () => null; l.remove = async () => {}; l.template = async () => 'x';
  l.limactl = async () => ({ code: 0, stdout: '' }); l.shell = async () => ({ code: 0, stdout: '' });
  l.installLima = async () => { l.setStep('lima'); };
  await l.prepare();
  const pane = fs.readFileSync(path.join(__dirname, '..', 'src', 'labpane.js'), 'utf8').match(/STEPS = \[([^\]]+)\]/)[1].match(/\w+/g);
  assert.deepStrictEqual(steps, pane, 'panel pokazuje kroki w kolejności budowy'); assert.strictEqual(l.step, null, 'po budowie nie ma kroku');
});
endpoint('lab.ostrzezenia-przed-koncem', async () => {
  const l = new Lab({ dataDir: tmp(), scenarioDir: path.join(__dirname, '..', 'lab', 'scenarios', 'poligon') });
  const warns = []; let destroyed = 0;
  l.on('warn', (m) => warns.push(m)); l.destroy = async () => { destroyed++; };
  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const MIN = 60000;
  l.phase = 'running';
  l.arm(Date.now() + 60 * MIN); assert.strictEqual(l.warnTimers.length, 2, 'godzina: dwa ostrzeżenia');
  l.arm(Date.now() + 10 * MIN + 30); await wait(80);
  assert.deepStrictEqual(warns, [10], 'ostrzeżenie na 10 minut przed końcem');
  l.arm(Date.now() + 5 * MIN); await wait(20);
  assert.deepStrictEqual(warns, [10, 5], 'mało czasu od razu: ostrzeżenie teraz');
  // Mac spał dłużej niż sesja: lab dostaje 10 minut, zamiast zniknąć.
  l.writeSession({ expiresAt: Date.now() - 30 * MIN }); l.arm(Date.now() - 30 * MIN); await wait(40);
  assert.strictEqual(destroyed, 0, 'po uśpieniu lab nie znika od razu');
  assert(l.readSession().expiresAt > Date.now() + 9 * MIN);
  l.arm(Date.now() + 20); await wait(60);
  assert.strictEqual(destroyed, 1, 'zwykły koniec czasu sprząta');
  clearTimeout(l.timer); l.warnTimers.forEach(clearTimeout);
});
endpoint('ustawienia.ranking', () => {
  const st = new Settings(tmp(), 'pl');
  assert.strictEqual(st.data.ranking, true); st.set({ ranking: false }); assert.strictEqual(st.data.ranking, false);
  const ipc = fs.readFileSync(path.join(__dirname, '..', 'lab', 'ipc.js'), 'utf8');
  assert(/if \(settings\.data\.ranking\) await cloud\.pushRanking[\s\S]{0,120}else await cloud\.leaveRanking/.test(ipc), 'wyłączony udział usuwa wpis');
});
endpoint('bezpieczenstwo.konfiguracja-okna', () => {
  const root = path.join(__dirname, '..');
  const csp = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8').match(/Content-Security-Policy" content="([^"]+)"/)[1];
  for (const d of ["default-src 'self'", "base-uri 'none'", "form-action 'none'", "object-src 'none'", "frame-src 'none'"]) assert(csp.includes(d), `CSP bez: ${d}`);
  assert(!/script-src[^;]*unsafe/.test(csp) && !/default-src[^;]*unsafe/.test(csp), 'CSP nie wpuszcza skryptów inline');
  const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  assert(/protocol === 'https:'/.test(main), 'linki zewnętrzne tylko https');
  assert(/setPermissionRequestHandler/.test(main), 'okno odmawia uprawnień');
  const ipc = fs.readFileSync(path.join(root, 'lab', 'ipc.js'), 'utf8');
  assert.strictEqual((ipc.match(/ipcMain\.(handle|on)\(/g) || []).length, 2, 'wszystkie kanały idą przez handle()/on() ze sprawdzeniem nadawcy');
  for (const f of ['app.js', 'labpane.js']) assert(fs.readFileSync(path.join(root, 'src', f), 'utf8').includes("\"'\": '&#39;'"), `${f}: esc zamienia apostrof`);
});
endpoint('bezpieczenstwo.baza-i-funkcja', () => {
  const root = path.join(__dirname, '..', 'supabase');
  const sql = fs.readdirSync(path.join(root, 'migrations')).map((f) => fs.readFileSync(path.join(root, 'migrations', f), 'utf8')).join('\n');
  assert(/profiles_nick_check[\s\S]*between 3 and 20/.test(sql), 'nick w bazie 3-20 znaków');
  assert(/trigger ranking_take_nick/.test(sql), 'nick w rankingu zawsze z profilu');
  const fn = fs.readFileSync(path.join(root, 'functions', 'delete-account', 'index.ts'), 'utf8');
  assert(/signInWithPassword/.test(fn) && /bad_password/.test(fn), 'funkcja sprawdza hasło po stronie serwera');
  assert(!/Allow-Origin/.test(fn), 'funkcja bez CORS *');
});
endpoint('tresc.bank-powtorek', () => {
  const { BANK } = require('../lab/review-bank');
  const rooms = new Set(PATHS.flatMap((p) => p.rooms.map((r) => r.id)));
  const seen = new Set();
  assert(BANK.length >= 40, 'bank powinien mieć co najmniej 40 pytań');
  for (const b of BANK) {
    assert(!seen.has(b.id), `${b.id}: powtórzone id`); seen.add(b.id);
    assert(rooms.has(b.room), `${b.id}: pokój ${b.room} nie istnieje`);
    for (const lang of ['pl', 'en']) {
      assert(b.q[lang] && b.ok[lang] && b.why[lang], `${b.id} (${lang}): brak tekstu`);
      assert.strictEqual(b.bad[lang].length, 3, `${b.id} (${lang}): potrzeba trzech złych odpowiedzi`);
      assert.strictEqual(new Set([b.ok[lang], ...b.bad[lang]].map((x) => x.toLowerCase())).size, 4, `${b.id} (${lang}): powtórzona opcja`);
    }
  }
});
endpoint('postep.powtorki-wybor', () => withProgress((s) => {
  const { BANK } = require('../lab/review-bank');
  const room = PATHS.flatMap((p) => p.rooms).find((r) => r.id === 'ftp'), b = BANK.find((x) => x.room === 'ftp');
  const find = () => s.review('pl').items.find((i) => i.id === b.id);
  room.tasks.slice(0, -1).forEach((t) => s.answer(t.id, [t.answers].flat()[0]));
  assert.strictEqual(s.reviewAnswer(b.id, b.ok.pl).ok, false, 'pytanie z nieukończonego pokoju nie ma powtórki');
  s.answer(room.tasks.at(-1).id, [room.tasks.at(-1).answers].flat()[0]);
  for (const t of room.tasks) s.user.solved[t.id].at -= 2 * 86400000;
  const item = find();
  assert(item, 'po ukończeniu pokoju pytanie wraca po dniu');
  assert.strictEqual(item.options.length, 4, 'cztery opcje');
  assert(item.options.includes(b.ok.pl), 'wśród opcji jest dobra odpowiedź');
  assert(!('ok' in item) && !('answer' in item) && !('why' in item), 'pytanie nie wskazuje dobrej odpowiedzi');
  const miss = s.reviewAnswer(b.id, b.bad.pl[0]);
  assert(!miss.ok && miss.miss && miss.answer === b.ok.pl, 'zły wybór to pudło i pokazuje dobrą odpowiedź');
  assert.strictEqual(s.user.reviews[b.id].box, 0, 'pudło cofa do pierwszego pudełka');
  assert(!find(), 'po pudle pytanie wraca dopiero jutro');
  s.user.reviews[b.id].due = 0;
  assert.strictEqual(s.reviewAnswer(b.id, b.ok.en).box, 1, 'dobra odpowiedź (też po angielsku): pierwsze pudełko');
  s.user.reviews[b.id].due = 0;
  assert.strictEqual(s.reviewShow(b.id).answer, b.ok.pl, 'pokazanie odpowiedzi');
  assert.strictEqual(s.reviewAnswer('b.nieistnieje', 'x').ok, false, 'nieznane pytanie');
  assert(s.profile().reviewDue >= 0, 'profil liczy powtórki');
}));
endpoint('postep.podpowiedzi-obnizaja-xp', () => withProgress((s) => {
  const q = tasks.find((x) => x.hints.length === 3);
  const full = { 1: 10, 2: 20, 3: 30 }[TASKS.get(q.id).room.level];
  s.hint(q.id); s.hint(q.id);
  const r = s.answer(q.id, q.answers[0]);
  assert.strictEqual(r.xp, Math.round(full * 0.75), `po 2 z 3 podpowiedzi ma być 75% (${Math.round(full * 0.75)}), jest ${r.xp}`);
  // Revealing every hint floors the reward at half. Verified from the XP ladder, not from a content shape:
  // a three-hint task ([1, 1, 0.75, 0.5]) taken to the end, and a one-hint task ([1, 0.5]) if any ever exists.
  const q3 = tasks.find((x) => x.hints.length === 3 && !s.user.solved[x.id]);
  s.hint(q3.id); s.hint(q3.id); s.hint(q3.id);
  assert.strictEqual(s.answer(q3.id, q3.answers[0]).xp, { 1: 10, 2: 20, 3: 30 }[TASKS.get(q3.id).room.level] / 2, 'trzy z trzech podpowiedzi: połowa XP');
  const q1 = tasks.find((x) => x.hints.length === 1 && !s.user.solved[x.id]);
  if (q1) { s.hint(q1.id); assert.strictEqual(s.answer(q1.id, q1.answers[0]).xp, { 1: 10, 2: 20, 3: 30 }[TASKS.get(q1.id).room.level] / 2, 'jedna podpowiedź: połowa XP'); }
}));
endpoint('postep.cache-na-dysku', () => withProgress((s, dir) => {
  const t = tasks[0];
  s.answer(t.id, t.answers[0]);
  assert(s.queued, 'lokalna zmiana powinna oznaczyć queued (do wysłania)');
  // Nowy obiekt wczytuje ten sam plik: postęp przetrwał restart i działa offline.
  const again = new Progress(dir);
  assert(again.hasCache && again.user.solved[t.id], 'postęp nie przetrwał w cache na dysku');
}));
endpoint('postep.kopia-postepow', () => withProgress((s) => {
  const q = tasks.find((x) => x.hints.length === 3);
  s.hint(q.id); s.hint(q.id); s.hint(q.id);
  const xp = s.answer(q.id, q.answers[0]).xp;
  const dump = s.exportData();
  assert(dump && dump.solved[q.id], 'eksport bez rozwiązanego zadania');
  s.load({ id: 'u2', nick: 'druga' }, null); // inne konto, czysty start
  assert(!s.user.solved[q.id], 'nowe konto powinno zaczynać bez postępów');
  s.importData(JSON.parse(JSON.stringify(dump)));
  assert.strictEqual(s.user.solved[q.id].xp, xp, 'import nie zachował obniżonego XP');
  assert.throws(() => s.importData({ format: 'nope' }), 'zły plik kopii powinien odrzucić');
}));
endpoint('postep.scalanie-deterministyczne', () => {
  const local = { solved: { a: { xp: 10, at: 2 } }, hints: { a: 1 }, notes: { r1: { text: 'nowa', at: 200 } }, activity: { last: 50, days: { d1: 30 } }, skipped: ['podstawy'], tier: 'basic', onboarded: false };
  const remote = { solved: { a: { xp: 20, at: 1 }, b: { xp: 5, at: 3 } }, hints: { a: 3 }, notes: { r1: { text: 'stara', at: 100 } }, activity: { last: 10, days: { d1: 10, d2: 7 } }, skipped: ['sieci'], tier: 'zero', onboarded: true };
  const m = mergeData(local, remote);
  assert.strictEqual(m.solved.a.xp, 20, 'solved: wygrywa wyższy XP');
  assert(m.solved.b, 'solved: suma zadań z obu stron');
  assert.strictEqual(m.hints.a, 3, 'hints: większa liczba');
  assert.strictEqual(m.notes.r1.text, 'nowa', 'notes: nowszy wpis (po at) wygrywa');
  assert.strictEqual(m.activity.days.d1, 30, 'activity: więcej sekund na dzień');
  assert.strictEqual(m.activity.days.d2, 7, 'activity: dni z obu stron');
  assert.deepStrictEqual([...m.skipped].sort(), ['podstawy', 'sieci'], 'skipped: suma');
  assert.strictEqual(m.tier, 'basic', 'tier: ustawiony lokalnie bije domyślny zero');
  assert.strictEqual(m.onboarded, true, 'onboarded: prawda, jeśli po którejś stronie');
});

// ---- ustawienia ----
endpoint('ustawienia.whitelist', () => {
  const dir = tmp();
  try {
    const st = new Settings(dir, 'pl');
    st.set({ theme: 'dark', termFont: 17 });
    assert.strictEqual(st.data.theme, 'dark'); assert.strictEqual(st.data.termFont, 17);
    st.set({ theme: 'różowy', textScale: 999, lang: 'de' });
    assert.strictEqual(st.data.theme, 'dark', 'zła wartość nie powinna nadpisać'); assert.strictEqual(st.data.textScale, 100);
    const re = new Settings(dir, 'pl');
    assert.strictEqual(re.data.theme, 'dark', 'ustawienia nie przetrwały zapisu');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---- aktualizacja ----
endpoint('aktualizacja.porownanie-wersji', () => {
  assert(newer('1.16.0', '1.15.0')); assert(newer('1.16.1', '1.16.0')); assert(newer('2.0.0', '1.99.0'));
  assert(!newer('1.16.0', '1.16.0')); assert(!newer('1.15.0', '1.16.0')); assert(!newer('1.9.0', '1.10.0'));
  assert(newer('1.10.0', '1.9.0'), '1.10.0 ma być nowsze niż 1.9.0');
});

// ---- laboratorium ----
endpoint('lab.wlasnosc-instancji', () => {
  const l = new Lab({ dataDir: tmp(), scenarioDir: path.join(__dirname, '..', 'lab', 'scenarios', 'poligon') });
  assert(l.isOwned({ name: 'pa-lab-attacker', config: { param: { paOwner: 'pentest-academy' } } }), 'własna instancja nierozpoznana');
  assert(!l.isOwned({ name: 'pa-lab-attacker', config: { param: {} } }), 'obca instancja o naszej nazwie uznana za własną');
  assert(!l.isOwned({ name: 'moje-vm', config: { param: { paOwner: 'pentest-academy' } } }), 'obca nazwa uznana za własną');
});
endpoint('lab.odcisk-bazy', () => {
  const l = new Lab({ dataDir: tmp(), scenarioDir: path.join(__dirname, '..', 'lab', 'scenarios', 'poligon') });
  const a = l.fingerprint('target'); const b = l.fingerprint('target');
  assert(a && a === b, 'odcisk bazy niestabilny');
  assert(a !== l.fingerprint('soc'), 'różne bazy mają ten sam odcisk');
});

// ---- IPC: okno <-> proces główny ----
endpoint('ipc.akcje-uzytkownika', () => {
  // Osobny katalog domowy, żeby test nie dotknął prawdziwych postępów.
  const home = process.env.HOME;
  process.env.HOME = tmp();
  try {
    const dir = path.join(process.env.HOME, 'Library', 'Application Support', 'pentest-academy-lab');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'postep.json'), JSON.stringify({ id: 'test', nick: 'test', data: {} }));
    const calls = {};
    const add = (name, fn) => { calls[name] = fn; };
    Object.assign(require.cache['electron-stub'].exports, { ipcMain: { handle: add, on: add }, nativeTheme: {}, powerMonitor: { on: () => {} }, BrowserWindow: { getAllWindows: () => [] } });
    require.cache['electron-stub'].exports.app.getLocale = () => 'pl';
    require('../lab/ipc')();
    const frame = { url: require('url').pathToFileURL(path.join(__dirname, '..', 'src', 'index.html')).href + '#x' };
    const ev = { sender: { mainFrame: frame }, senderFrame: frame };
    const other = { url: 'file:///tmp/obca.html' };
    assert.throws(() => calls['user:get']({ sender: { mainFrame: other }, senderFrame: other }), /untrusted-sender/, 'obca strona nie wywoła kanału');
    assert.throws(() => calls['user:get']({ sender: { mainFrame: frame }, senderFrame: { url: frame.url } }), /untrusted-sender/, 'ramka podrzędna nie wywoła kanału');
    const task = rooms[0].tasks[0];
    calls['user:hint'](ev, task.id);
    calls['user:answer'](ev, task.id, [task.answers].flat()[0]);
    calls['user:onboarded'](ev);
    assert.deepStrictEqual(calls['user:note'](ev, rooms[0].id, 'x'), { ok: true });
    calls['placement:submit'](ev, {});
    assert.strictEqual(calls['auth:guest'](ev).stage, 'login', 'tryb gościa nie nadpisuje postępów konta');
    assert.strictEqual(calls['user:get'](ev).profile.name, 'test');
  } finally { process.env.HOME = home; }
});

// ---- usterki z przeglądu całej aplikacji ----
const { Auth, Offline } = require('../lab/auth');
// Atrapa serwera: odpowiedź dla każdej ścieżki to [status, treść], funkcja albo Error (brak sieci).
const server = (routes) => async (url, { body } = {}) => {
  const key = Object.keys(routes).find((k) => url.includes(k));
  const r = typeof routes[key] === 'function' ? routes[key](body && JSON.parse(body)) : routes[key];
  if (!r || r instanceof Error) throw r || new Error(`brak trasy: ${url}`);
  return { ok: r[0] < 400, status: r[0], text: async () => (typeof r[1] === 'string' ? r[1] : JSON.stringify(r[1])) };
};
const signed = (over = {}) => ({ access_token: 'a', refresh_token: 'r2', expires_in: 3600, user: { id: 'u1', email: 'x@example.com' }, ...over });
const newAuth = (routes) => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'sesja.json'), JSON.stringify({ refresh: 'r1', id: 'u1' }));
  return new Auth({ dir, url: 'https://serwer.test', key: 'k'.repeat(30), fetchImpl: server(routes) });
};
endpoint('konto.odrzucona-sesja', async () => {
  const route = 'grant_type=refresh_token';
  let a = newAuth({ [route]: [400, { error_code: 'refresh_token_not_found', msg: 'x' }] });
  await assert.rejects(() => a.token(), /noSession/);
  assert(!a.saved && !fs.existsSync(a.file), 'odrzucony token znika');
  // Te odpowiedzi nie mówią nic o tokenie, więc nie wolno wylogować.
  for (const r of [[429, { error_code: 'over_request_rate_limit', msg: 'x' }], [403, '<html>proxy</html>'], [401, { message: 'Invalid API key' }], [200, '<html>Wi-Fi</html>'], [502, ''], new Error('sieć')]) {
    a = newAuth({ [route]: r });
    await assert.rejects(() => a.token());
    await assert.rejects(() => a.restore(), Offline);
    assert(a.saved && fs.existsSync(a.file), `token zostaje po ${r[0] || r.message}`);
  }
});
endpoint('konto.reset-hasla', async () => {
  let codes = 0, put = [422, { error_code: 'same_password', msg: 'x' }];
  const a = newAuth({ '/auth/v1/verify': () => (++codes === 1 ? [200, signed()] : [403, { error_code: 'otp_expired', msg: 'x' }]), '/auth/v1/user': () => put });
  await assert.rejects(() => a.resetPassword('x@example.com', '123456', 'stare'), (e) => e.code === 'same_password');
  assert(!a.session && a.saved.refresh === 'r1', 'przed zmianą hasła nikt nie jest zalogowany');
  put = new Error('sieć');
  await assert.rejects(() => a.resetPassword('x@example.com', '123456', 'nowe'), Offline);
  put = [422, { error_code: 'same_password', msg: 'x' }]; // poprzednia zmiana jednak się udała
  assert.strictEqual((await a.resetPassword('x@example.com', '123456', 'nowe')).user.id, 'u1');
  assert.strictEqual(codes, 1, 'kod działa tylko raz, więc jest sprawdzany raz');
});
endpoint('konto.haslo-przy-limicie-prob', async () => {
  const a = newAuth({ 'grant_type=refresh_token': [200, signed()], 'grant_type=password': [429, { error_code: 'over_request_rate_limit', msg: 'rate limit' }] });
  await assert.rejects(() => a.verifyPassword('x'), /rate limit/, 'limit prób to nie złe hasło, a e-mail jest też po starcie offline');
});
endpoint('postep.pelna-kopia', () => withProgress((s) => {
  const q = tasks.find((x) => x.hints.length === 3), id = [...require('../lab/content').REVIEW_IDS][0], now = Date.now();
  s.hint(q.id); s.hint(q.id); s.skip('podstawy');
  s.user.reviews[id] = { box: 3, due: now + 1000, at: now - 1000 };
  s.user.activity = { last: now, days: { '2026-01-02': 120 } };
  s.note(rooms[0].id, 'z kopii');
  const dump = JSON.parse(JSON.stringify(s.exportData()));
  s.load({ id: 'u2', nick: 'druga' }, null);
  s.note(rooms[0].id, 'x'); s.note(rooms[0].id, ''); // usunięta notatka zostawia ślad
  const gone = s.user.notes[rooms[0].id].at;
  s.importData(dump);
  assert.strictEqual(s.user.hints[q.id], 2); assert.deepStrictEqual(s.user.skipped, ['podstawy']);
  assert.strictEqual(s.user.reviews[id].box, 3); assert.strictEqual(s.user.activity.days['2026-01-02'], 120);
  assert(s.user.notes[rooms[0].id].text === 'z kopii' && s.user.notes[rooms[0].id].at > gone, 'notatka nie zniknie przy synchronizacji');
  // Stary plik i plik z bzdurami.
  s.load({ id: 'u3', nick: 'trzecia' }, null);
  s.importData({ format: dump.format, solved: {}, hints: [q.id], skipped: ['obca'], reviews: { [id]: { box: 99, due: 1, at: 1 }, zla: { box: 1, due: 1, at: 1 } }, activity: { days: { zly: 5, '2026-01-03': 1e9 } } });
  assert.strictEqual(s.user.hints[q.id], 1); assert.deepStrictEqual(s.user.skipped, []); assert.deepStrictEqual(s.user.reviews, {});
  assert.deepStrictEqual(s.user.activity.days, { '2026-01-03': 86400 });
}));
endpoint('postep.pelny-dysk', () => withProgress((s) => {
  const seen = [], write = s._write;
  s.onSave = (f) => seen.push(f);
  s._write = () => { throw new Error('ENOSPC'); };
  const t = tasks[0];
  assert(s.answer(t.id, t.answers[0]).ok, 'odpowiedź działa mimo pełnego dysku'); s.save();
  assert(s.saveFailed && s.user.solved[t.id]);
  s._write = write; s.save();
  assert.deepStrictEqual(seen, [true, false], 'okno wie o błędzie i o jego końcu');
}));
endpoint('postep.inne-konto-na-tym-macu', () => withProgress((s) => {
  const t = tasks[0];
  s.load({ id: 'u1', nick: 'ola' }, null);
  s.answer(t.id, t.answers[0]);
  s.merge({ id: 'u2', nick: 'jan' }, null);
  assert(!s.user.solved[t.id], 'cudze postępy nie przechodzą');
  s.queued = false;
  s.merge({ id: 'u1', nick: 'ola' }, null);
  assert(s.user.solved[t.id] && s.queued, 'niewysłane postępy wracają do właściciela');
  assert(!fs.existsSync(s._asideFile('u1')), 'odłożony plik znika');
}));
const newLab = () => new Lab({ dataDir: tmp(), scenarioDir: path.join(__dirname, '..', 'lab', 'scenarios', 'poligon') });
const vm = (name, status) => ({ name, status, config: { param: { paOwner: 'pentest-academy' } } });
endpoint('lab.nieudany-start-zatrzymuje-maszyny', async () => {
  const l = newLab(), stopped = [];
  l.limaBin = () => '/x'; l.baseReady = (r) => r === 'target';
  l.list = async () => [vm('pa-lab-target', 'Running'), vm('pa-lab-attacker', 'Stopped'), vm('pa-base-attacker', 'Running'), vm('pa-base-target', 'Running'), { name: 'pa-lab-soc', status: 'Running', config: {} }, vm('moja', 'Running')];
  l.limactl = async (a) => { stopped.push(a.at(-1)); assert.deepStrictEqual(a.slice(0, 2), ['stop', '--force']); return { code: 0 }; };
  l.doStart = async () => { throw new Error('zepsute'); };
  await assert.rejects(() => l.start(), /zepsute/);
  assert.deepStrictEqual(stopped, ['pa-lab-target', 'pa-base-attacker'], 'tylko własne, niegotowe i włączone');
  assert.strictEqual(l.error, 'zepsute'); assert.strictEqual(l.phase, 'idle');
});
endpoint('lab.bez-limy-mozna-zamknac', async () => {
  const l = newLab(); l.limaBin = () => null;
  l.writeSession({ expiresAt: Date.now() + 1000 });
  await l.destroy(); assert.strictEqual(l.readSession(), null);
  l.writeSession({ expiresAt: 1 }); await l.recover(); assert.strictEqual(l.readSession(), null);
  // Gdy Lima jest, błąd usuwania nie może zniknąć.
  l.limaBin = () => '/x'; l.remove = async () => { throw new Error('nie usunięto'); };
  l.writeSession({ expiresAt: 1 });
  await assert.rejects(() => l.destroy(), /nie usunięto/); assert(l.readSession(), 'ślad po maszynach zostaje');
});
endpoint('lab.stary-blad-soc-znika', async () => {
  const l = newLab(); l.phase = 'running'; l.error = 'stary'; let seen = 'x';
  l.once('change', () => { seen = l.error; }); l.doSoc = async () => {};
  await l.enableSoc(); assert.strictEqual(seen, null);
  assert(/st\.phase !== 'running' \|\| confirm\(L\(\)\.repairConfirm\)/.test(fs.readFileSync(path.join(__dirname, '..', 'src', 'labpane.js'), 'utf8')), 'naprawa działającego labu pyta');
});
endpoint('lab.wersja-limy', () => {
  const { limaFits } = require('../lab/orchestrator'), dir = tmp();
  const fake = (name, text, code = 0) => { const f = path.join(dir, name); fs.writeFileSync(f, `#!/bin/sh\necho '${text}'\nexit ${code}\n`, { mode: 0o755 }); return f; };
  assert(limaFits(fake('a', 'limactl version 2.3.1'))); assert(limaFits(fake('b', 'limactl version HEAD-abc')));
  assert(!limaFits(fake('c', 'limactl version 1.2.1'))); assert(!limaFits(fake('d', 'zepsuta', 1))); assert(!limaFits(path.join(dir, 'brak')));
  const slow = path.join(dir, 'wolna'); fs.writeFileSync(slow, '#!/bin/sh\nexec sleep 7\n', { mode: 0o755 });
  assert(limaFits(slow), 'wolna odpowiedź to nie zła Lima');
});
endpoint('lab.proxy-dla-obrazow', async () => {
  const keep = [process.env.HTTPS_PROXY, process.env.https_proxy]; delete process.env.HTTPS_PROXY; delete process.env.https_proxy;
  try {
    const l = newLab(), env = (s) => { l.resolveProxy = async () => s; return l.proxyEnv('https://x.test'); };
    assert.deepStrictEqual(await env('DIRECT'), {});
    assert.strictEqual((await env('PROXY p.test:3128; DIRECT')).HTTPS_PROXY, 'http://p.test:3128');
    assert.strictEqual((await env('SOCKS5 p.test:1080')).HTTPS_PROXY, 'socks5://p.test:1080');
  } finally { ['HTTPS_PROXY', 'https_proxy'].forEach((k, i) => { if (keep[i] !== undefined) process.env[k] = keep[i]; }); }
});
endpoint('aktualizacja.podmiana', () => {
  if (process.platform !== 'darwin') return;
  const { SWAP } = require('../lab/updater'), { spawnSync } = require('child_process');
  const bundle = (dir, text) => {
    fs.mkdirSync(path.join(dir, 'Contents', 'MacOS'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'Contents', 'Info.plist'), '<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleExecutable</key><string>x</string><key>CFBundleIdentifier</key><string>x.test</string></dict></plist>');
    fs.mkdirSync(path.join(dir, 'Contents', 'Resources'));
    fs.writeFileSync(path.join(dir, 'Contents', 'Resources', 'v'), text);
    fs.copyFileSync('/usr/bin/true', path.join(dir, 'Contents', 'MacOS', 'x'));
    assert.strictEqual(spawnSync('/usr/bin/codesign', ['--force', '--sign', '-', dir]).status, 0, 'podpis testowy');
  };
  for (const broken of [false, true, 'otwarta']) {
    const root = tmp(), app = path.join(root, 'Moja App.app'), dir = path.join(root, 'up'), next = path.join(dir, 'app', 'RootLab.app');
    bundle(app, 'stara'); bundle(next, 'nowa');
    if (broken === true) fs.rmSync(path.join(next, 'Contents', 'Resources', 'v')); // system usunął plik
    // Ktoś otworzył starą wersję, zanim doszło do podmiany.
    const open = broken === 'otwarta' && require('child_process').spawn('/bin/sleep', ['30'], { argv0: path.join(app, 'Contents', 'MacOS', 'x') });
    spawnSync('/bin/bash', ['-c', SWAP, 'x', '99999999', app, next, dir, '0']);
    if (open) open.kill();
    assert.strictEqual(fs.readFileSync(path.join(app, 'Contents', 'Resources', 'v'), 'utf8'), broken ? 'stara' : 'nowa');
    assert(!fs.existsSync(dir), 'folder aktualizacji posprzątany');
  }
});
endpoint('aplikacja.jedna-instancja-i-proxy', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert(/requestSingleInstanceLock/.test(read('main.js')) && /whenReady\(\)\.then\(\(\) => \{\s*if \(!first\) return;/.test(read('main.js')), 'druga kopia nic nie uruchamia');
  for (const f of ['lab/updater.js', 'lab/ipc.js', 'lab/orchestrator.js']) assert(!/await fetch\(/.test(read(f)), `${f}: sieć przez net.fetch, które zna proxy`);
});
endpoint('bezpieczenstwo.mniej-danych-publicznych', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261223120000_less_public_data.sql'), 'utf8');
  assert(/grant select \(id, nick\) on public\.profiles to anon, authenticated/.test(sql));
  assert(/revoke select on public\.ranking from anon;/.test(sql), 'zalogowani potrzebują updated_at do zapisu');
});
endpoint('ipc.wylogowanie-bez-internetu', async () => {
  const home = process.env.HOME;
  process.env.HOME = tmp();
  try {
    const dir = path.join(process.env.HOME, 'Library', 'Application Support', 'pentest-academy-lab'), t = tasks[0];
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'postep.json'), JSON.stringify({ id: 'u1', nick: 'ola', data: {} }));
    fs.writeFileSync(path.join(dir, 'sesja.json'), JSON.stringify({ refresh: 'r1', id: 'u1' }));
    const calls = {}, sent = [], add = (name, fn) => { calls[name] = fn; };
    let reply = new Error('sieć');
    Object.assign(require.cache['electron-stub'].exports, { ipcMain: { handle: add, on: add }, nativeTheme: {}, powerMonitor: { on: () => {} }, net: { fetch: async (...a) => server({ '/auth/': () => reply })(...a) },
      BrowserWindow: { getAllWindows: () => [{ webContents: { send: (c, d) => sent.push([c, d]) } }] } });
    delete require.cache[require.resolve('../lab/ipc')]; // wczytany wcześniej trzyma starą atrapę
    require('../lab/ipc')();
    const frame = { url: require('url').pathToFileURL(path.join(__dirname, '..', 'src', 'index.html')).href };
    const ev = { sender: { mainFrame: frame }, senderFrame: frame }, file = path.join(dir, 'postep.json');
    calls['user:answer'](ev, t.id, t.answers[0]);
    assert.deepStrictEqual(await calls['auth:logout'](ev), { unsynced: true });
    assert(fs.existsSync(file), 'niewysłane postępy zostają');
    // Serwer kończy sesję: okno dostaje ekran logowania, postępy zostają.
    reply = [400, { error_code: 'refresh_token_not_found', msg: 'x' }];
    await calls['auth:sync'](ev); await calls['auth:sync'](ev);
    const expired = sent.filter(([c]) => c === 'auth:expired');
    assert.strictEqual(expired.length, 1, 'ekran logowania pokazuje się raz'); assert.strictEqual(expired[0][1].stage, 'login');
    assert(fs.existsSync(file));
    assert.strictEqual((await calls['auth:logout'](ev, true)).stage, 'login');
    assert(!fs.existsSync(file), 'po potwierdzeniu wylogowanie czyści');
  } finally { process.env.HOME = home; }
});
// Okno i serwer kont w atrapach. `cloud` odpowiada na zapytania o konto i o postępy.
const accountIpc = async (saved, cloud, fn) => {
  const home = process.env.HOME;
  process.env.HOME = tmp();
  try {
    const dir = path.join(process.env.HOME, 'Library', 'Application Support', 'pentest-academy-lab');
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, data] of Object.entries(saved)) fs.writeFileSync(path.join(dir, name), JSON.stringify(data));
    const calls = {}, sent = [], add = (name, f) => { calls[name] = f; };
    Object.assign(require.cache['electron-stub'].exports, { ipcMain: { handle: add, on: add }, nativeTheme: {}, powerMonitor: { on: () => {} }, net: { fetch: server(cloud) },
      BrowserWindow: { getAllWindows: () => [{ webContents: { send: (c, d) => sent.push([c, d]) } }] } });
    delete require.cache[require.resolve('../lab/ipc')];
    require('../lab/ipc')();
    const frame = { url: require('url').pathToFileURL(path.join(__dirname, '..', 'src', 'index.html')).href };
    await fn(calls, { sender: { mainFrame: frame }, senderFrame: frame }, sent);
  } finally { process.env.HOME = home; }
};
endpoint('ipc.email-po-starcie', () => accountIpc(
  { 'postep.json': { id: 'u1', nick: 'ola', data: {} }, 'sesja.json': { refresh: 'r1', id: 'u1' } },
  { '/auth/': [200, signed()], '/rest/': [200, []] },
  async (calls, ev, sent) => {
    assert.strictEqual((await calls['auth:boot'](ev)).email, null, 'okno otwiera się przed odpowiedzią chmury');
    await calls['auth:sync'](ev);
    const fresh = sent.filter(([c]) => c === 'user:refresh');
    assert.strictEqual(fresh.length, 1, 'adres trafia do okna raz'); assert.strictEqual(fresh[0][1].email, 'x@example.com');
  }));
endpoint('ipc.konto-bez-kodu', () => {
  const ids = {};
  const open = ({ email }) => [200, signed({ user: { id: ids[email] ||= `u${Object.keys(ids).length + 1}`, email, user_metadata: { nick: email.split('@')[0] } } })];
  return accountIpc({}, { '/auth/v1/signup': open, 'grant_type=password': open, '/auth/': [200, {}], '/rest/': [200, []] }, async (calls, ev) => {
    const t = tasks[0], pass = 'Zielony-Rower-48!';
    let r = await calls['auth:signup'](ev, 'ola@example.com', pass, 'ola', 'basic');
    assert.strictEqual(r.stage, 'app', 'po rejestracji od razu aplikacja, bez kodu'); assert.strictEqual(r.email, 'ola@example.com');
    calls['user:answer'](ev, t.id, t.answers[0]);
    assert(calls['user:get'](ev).profile.xp > 0);
    await calls['auth:logout'](ev, true);
    r = await calls['auth:signup'](ev, 'jan@example.com', pass, 'jan', 'basic');
    assert.strictEqual(r.stage, 'app'); assert.strictEqual(r.profile.name, 'jan'); assert.strictEqual(r.profile.xp, 0, 'każde konto ma własne postępy');
    await calls['auth:logout'](ev, true);
    r = await calls['auth:signin'](ev, 'ola@example.com', pass);
    assert.strictEqual(r.stage, 'app'); assert.strictEqual(r.profile.name, 'ola');
  });
});

// ---- runner ----
const run = checks.filter((c) => c.name.startsWith(only));
let failed = 0;
console.log(`RootLab: ${run.length} testów poprawności\n`);
(async () => {
  for (const c of run) {
    try { await c.fn(); console.log(`  OK   ${c.name}`); }
    catch (e) { failed++; console.log(`  BŁĄD ${c.name}\n       ${e.message}`); }
  }
  console.log(`\n${run.length - failed}/${run.length} przeszło`);
  process.exit(failed ? 1 : 0);
})();
