// Interface: sign-in, paths, rooms, leaderboard, profile, settings. The main process keeps the content and progress.
(() => {
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let profile = null, paths = [], unlockShare = 0.8, currentPath = null, settings = { lang: 'pl', theme: 'system', sessionHours: 2 }, version = '';
let badgeDefs = [];
let view = 'learn', roomId = null, ip = null, socIp = null, socBusy = false;
// Auth screen state: which step, the email/tier being signed up with, the stored email address.
// authOpen: the sign-in screen is shown. A guest has a profile and can still open it.
let authOpen = true, stage = 'login', authMode = 'login', authTier = 'basic', authEmail = '', email = '';
let filter = { q: '', mode: 'all' };
let openSections = new Set();
let theoryOpen = new Set();
window.T = () => I18N[settings.lang] || I18N.pl;
const t = () => window.T();
const errorText = (code) => t().errors[code] || code;

// A room can be in several paths: a list without duplicates.
const rooms = () => [...new Map(paths.flatMap((p) => p.rooms).map((r) => [r.id, r])).values()];
const pathOf = (id) => (currentPath?.rooms.some((r) => r.id === id) ? currentPath : paths.find((p) => p.rooms.some((r) => r.id === id)));
const solved = (id) => profile.solved.includes(id);
const done = (tasks) => tasks.filter((x) => solved(x.id)).length;
const pct = (n, all) => (all ? Math.round((n / all) * 100) : 0);
const bar = (n, all) => `<div class="bar"><i data-w="${pct(n, all)}"></i></div>`;
// The width of the bar is set from JS.
// A path is locked until a certain part of the tasks in the required path is done.
const PATH_ICON = { podstawy: 'puzzle', pentester: 'swords', soc: 'shield', forensics: 'magnifier' };
const pathIcon = (p) => PATH_ICON[p?.id] || 'compass';
// Badges have identifiers in lab/badges.js; here they get a line icon.
const BADGE_ICON = { flaga: 'flag', pokoj: 'door', piec: 'checkmark', dziesiec: 'trophy', czysto: 'compass', seria7: 'clock', seria30: 'clock', xp500: 'star', xp1000: 'star',
  test: 'checkmark', sowa: 'moon', soc: 'shield', 'sciezka-podstawy': 'puzzle', 'sciezka-pentester': 'swords', 'sciezka-soc': 'shield', 'sciezka-forensics': 'magnifier' };
const badgeIcon = (id) => BADGE_ICON[id] || 'flag';
const roomDone = (r) => done(r.tasks) === r.tasks.length;
const mark = (n, state = '', size = '') => `<span class="mark ${state} ${size}">${state === 'ok' ? icon('checkmark', size ? 14 : 16) : n}</span>`;
const backLink = (label) => `<button class="link" id="back">${icon('arrow-left', 12)}${label}</button>`;
const head = (title, sub, extra = '') => `<div class="head"><div class="grow"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${extra}</div>`;

const locked = (p) => {
  const req = p.requires && paths.find((y) => y.id === p.requires);
  if (!req || profile.skipped?.includes(req.id)) return null;
  const tasks = req.rooms.flatMap((r) => r.tasks);
  return done(tasks) / Math.max(1, tasks.length) < unlockShare ? req : null;
};
const paint = () => $$('.bar i[data-w]').forEach((i) => { i.style.width = `${i.dataset.w}%`; });

// A small window in the corner: a new badge.
function badgeToast(id) {
  const b = badgeDefs.find((d) => d.id === id);
  if (!b) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span class="iconwrap tint">${icon(badgeIcon(id), 20)}</span><span class="ltext"><span class="caps">${t().newBadge}</span><span class="t">${esc(b.name)}</span><span class="d">${esc(b.desc)}</span></span>`;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('out'), 4200);
  setTimeout(() => el.remove(), 4800);
}

// List of badges: earned ones first.
function badgesPanel() {
  const x = t(), got = new Set(profile.badges);
  const list = [...badgeDefs].sort((a, b) => got.has(b.id) - got.has(a.id));
  return `<section class="group"><div class="between"><h2>${x.badgesTitle}</h2><span class="mut small">${got.size} / ${badgeDefs.length}</span></div>
    <div class="rows">${list.map((b) => { const on = got.has(b.id); return `<div class="line ${on ? '' : 'off'}">
      <span class="iconwrap ${on ? 'tint' : 'dim'}">${icon(badgeIcon(b.id), 20)}</span>
      <span class="ltext"><span class="t">${esc(b.name)}</span><span class="d">${esc(b.desc)}</span></span>
      <span class="side">${on ? x.badgeGot : x.badgeLocked}</span></div>`; }).join('')}</div></section>`;
}

function apply(data) {
  const before = profile && data.profile && profile.name === data.profile.name ? profile.badges : null;
  profile = data.profile; paths = data.paths;
  if (data.badgeDefs) badgeDefs = data.badgeDefs;
  if (before) profile?.badges.filter((id) => !before.includes(id)).forEach((id, i) => setTimeout(() => badgeToast(id), i * 900));
  if (data.unlockShare) unlockShare = data.unlockShare;
  if (currentPath) currentPath = paths.find((p) => p.id === currentPath.id) || null;
  if (data.email !== undefined) email = data.email || '';
  if (data.settings) {
    settings = data.settings;
    LabPane.setFont(settings.termFont);
    lab.zoom(settings.textScale / 100);
    document.documentElement.dataset.contrast = settings.contrast ? 'on' : '';
  }
  if (data.version) version = data.version;
}

// Texts of the elements that are fixed in index.html.
function statics() {
  const x = t();
  document.documentElement.lang = settings.lang;
  $$('[data-t]').forEach((el) => { el.textContent = x[el.dataset.t]; });
  $('#ppreview').innerHTML = paths.map((p) => `<div class="pp"><span class="iconwrap">${icon(pathIcon(p), 18)}</span><span><b>${esc(p.title)}</b>
    <span class="mut small">${p.career ? esc(x.careers[p.career]) : x.rooms(p.rooms.length)}</span></span></div>`).join('');
  const all = rooms().flatMap((r) => r.tasks);
  $('#counts').textContent = x.counts(paths.length, all.length);
  $$('#side nav button').forEach((b) => { b.querySelector('.navtext').textContent = b.title = x.nav[b.dataset.view]; });
  if (authOpen) renderAuth();
  LabPane.render();
}

function shell() {
  $('#auth').hidden = !authOpen;
  $('#app').hidden = authOpen;
  if (authOpen) { LabPane.show(false); return; }
  themeIcon();
  $('#cinitial').textContent = profile.name[0].toUpperCase();
  $('#cname').textContent = profile.name;
  $('#cmeta').textContent = t().chipMeta(profile.xp, profile.streak);
  $('#avatar').title = t().nav.profile;
  const tab = view === 'path' || view === 'room' ? 'learn' : view === 'stats' ? 'profile' : view;
  $$('#side nav button').forEach((b) => { b.classList.toggle('on', b.dataset.view === tab); if (b.dataset.view === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  // A room and the test use the whole window, without the sidebar.
  $('#side').hidden = view === 'room' || view === 'placement';
  $('#page').classList.toggle('full', view === 'placement');
  $('#page').hidden = view === 'room';
  $('#room').hidden = view !== 'room';
  paint();
}

// Drawing a screen again removes the focused element, and the keyboard would start from the top of the window.
// This remembers what had the focus; the returned function gives it back and tells if it worked.
const FOCUS_KEYS = ['section', 'theory', 'room', 'path', 'module', 'mode', 'set', 'val', 'port'];
function keepFocus(root) {
  const el = document.activeElement;
  if (!el || !root.contains(el)) return null;
  const card = el.closest('[data-task]'), keys = FOCUS_KEYS.filter((k) => el.dataset[k] !== undefined && !(k === 'val' && el.matches('.switch'))); // a switch changes its value
  const sel = el.id ? `#${CSS.escape(el.id)}` : keys.map((k) => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join('');
  const inCard = el.matches('.hintbtn') ? '.hintbtn' : 'input';
  return () => {
    const box = card && root.querySelector(`[data-task="${CSS.escape(card.dataset.task)}"]`);
    const next = sel ? root.querySelector(sel) : box && (box.querySelector(inCard) || box.querySelector('input') || box.querySelector('.good'));
    next?.focus({ preventScroll: true });
    return !!next && document.activeElement === next;
  };
}
// Moves the focus to a heading, so that a screen reader reads the new screen and Tab goes on from there.
function focusText(el) {
  if (!el) return;
  el.tabIndex = -1;
  el.focus({ preventScroll: true });
}

// Grows with every screen change, so that a late server answer can tell that the user has gone elsewhere.
let nav = 0;
function page(name, html) {
  flushNote(); nav++;
  const inside = $('#page').contains(document.activeElement) || $('#room').contains(document.activeElement);
  const back = view === name ? keepFocus($('#page')) : null;
  view = name;
  $('#page').innerHTML = name === 'placement' ? html : `<div class="screen s-${name}">${html}</div>`;
  $('#page').scrollTop = 0;
  $$('#page [data-room]').forEach((b) => { b.onclick = () => openRoom(b.dataset.room); });
  $$('#page [data-path]').forEach((b) => { b.onclick = () => showPath(b.dataset.path); });
  LabPane.show(false); shell();
  if (inside && !back?.()) focusText($('#page h1'));
}

const note = () => '';

// The room used last, or if there is none, the first unfinished one in the open paths at the player's level.
function nextRoom() {
  const unfinished = (r) => done(r.tasks) < r.tasks.length;
  const last = rooms().find((r) => r.tasks.some((x) => x.id === profile.last));
  if (last && unfinished(last)) return last;
  const open = paths.filter((p) => !locked(p));
  return open.filter((p) => p.tier === profile.tier).flatMap((p) => p.rooms).find(unfinished) || open.flatMap((p) => p.rooms).find(unfinished);
}

// The roadmap is a tree: the Fundamentals are the trunk and the career paths are the branches. Its nodes are
// modules, or single rooms when the user searches or filters. A module gets its icon from its first room.
const MODULE_ICON = { linux: 'terminal', siec: 'network', http: 'globe', krypto: 'key', nmap: 'magnifier', msf: 'puzzle', john: 'lock', sudo: 'stairs', raport: 'note',
  'logi-linux': 'note', 'wykryj-skan': 'alert', ruch: 'network', incydent: 'shield', ssrf: 'globe', 'os-czasu': 'clock' };
function ring(n, all) {
  const p = pct(n, all);
  return `<span class="ring"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16"/>${p ? `<circle class="on" cx="18" cy="18" r="16" pathLength="100" stroke-dasharray="${p} 100"/>` : ''}</svg>${p === 100 ? icon('checkmark', 14) : `<span>${p}%</span>`}</span>`;
}
function node({ attr, ico, title, meta, n, all, here, off, soon }) {
  const x = t(), inner = `<span class="nicon">${icon(ico, 22)}</span><span class="ntext"><span class="t">${esc(title)}</span><span class="d">${meta}</span></span>${soon ? '' : ring(n, all)}`;
  return `<li class="${here ? 'here' : ''}">${here ? `<span class="heretab">${x.youAreHere}</span>` : ''}${soon ? `<div class="node off">${inner}</div>` : `<button class="node ${off ? 'off' : ''}" ${attr}>${inner}</button>`}</li>`;
}
function moduleNodes(p, next, here) {
  const x = t(), lock = locked(p);
  return p.modules.map((m, i) => {
    const real = m.rooms.filter((r) => !r.soon), soon = m.rooms.length - real.length;
    return node({ attr: `data-path="${p.id}" data-module="${i}"`, ico: lock ? 'lock' : MODULE_ICON[m.rooms[0].id] || pathIcon(p), title: m.title, soon: !real.length, off: lock,
      meta: !real.length ? x.soonTag : `${x.rooms(real.length)}${soon ? ` · ${x.soonCount(soon)}` : ''}`,
      n: done(real.flatMap((r) => r.tasks)), all: real.flatMap((r) => r.tasks).length, here: here === p && real.some((r) => r.id === next.id) });
  });
}
function roomNodes(p, list) {
  const x = t(), lock = locked(p);
  return list.filter((r) => pathOf(r.id) === p).map((r) => node({ attr: `data-room="${r.id}" ${lock ? 'disabled' : ''}`, off: lock, title: r.title, n: done(r.tasks), all: r.tasks.length,
    ico: lock ? 'lock' : MODULE_ICON[p.modules.find((m) => m.rooms.some((y) => y.id === r.id)).rooms[0].id] || pathIcon(p), meta: `${done(r.tasks)}/${r.tasks.length} ${x.tasksWord} · ${r.minutes} min` }));
}
function tree(nodesOf, full) {
  const x = t(), stage = (title, desc, extra = '') => `<div class="stage"><h3>${esc(title)}</h3><p>${esc(desc)}</p>${extra}</div>`;
  const list = (items) => `<ul class="nodes">${items.join('')}</ul>`;
  const parts = paths.map((p) => ({ p, items: nodesOf(p) })).filter((y) => y.items.length);
  const trunk = parts.filter((y) => !y.p.requires), branches = parts.filter((y) => y.p.requires);
  const lock = branches.map((y) => locked(y.p)).find(Boolean);
  const pick = full ? `${stage(x.pickTitle, lock ? x.lockedBy(Math.round(unlockShare * 100), lock.title) : x.pickDesc, lock ? `<button class="btn mid" id="treetest">${x.testStart}</button>` : '')}` : '';
  return `<div class="tree ${full ? '' : 'rooms'}"><div class="trunk">${trunk.map((y) => stage(y.p.title, y.p.desc) + list(y.items)).join('')}${branches.length ? pick : ''}</div>
    ${branches.length ? `<div class="branches ${trunk.length || full ? '' : 'free'}" style="--n:${branches.length}">${branches.map((y) => `<section class="branch">
      <button class="bhead" data-path="${y.p.id}"><span class="t">${esc(y.p.title)}</span><span class="d">${x.career}: ${esc(x.careers[y.p.career])}</span></button>${list(y.items)}</section>`).join('')}</div>` : ''}</div>`;
}

// A strip with four numbers: rank, XP, streak, finished rooms.
function quickStats() {
  const x = t(), all = rooms();
  return `<div class="strip">
    <div><span class="caps">${x.rankWord}</span><b>${esc(x.ranks[profile.rank])}</b></div>
    <div><span class="caps">XP</span><b class="xptext">${profile.xp}</b></div>
    <div><span class="caps">${x.streakWord}</span><b>${x.days(profile.streak)}</b></div>
    <div><span class="caps">${x.roomsWord}</span><b>${all.filter(roomDone).length} / ${all.length}</b></div></div>`;
}

// Search without Polish characters and letter case: “łamanie” finds “lamanie”.
const fold = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
const roomText = (r) => fold([r.title, ...r.sections.map((s) => s.title), ...r.tasks.map((q) => `${q.story} ${q.question}`), pathOf(r.id)?.title || '', profile.notes?.[r.id]?.text || ''].join(' '));

function searchResults() {
  const x = t(), q = fold(filter.q.trim());
  const list = rooms().filter((r) => {
    const n = done(r.tasks), all = r.tasks.length;
    if (filter.mode === 'todo' && n === all) return false;
    if (filter.mode === 'done' && n < all) return false;
    if (filter.mode === 'notes' && !profile.notes?.[r.id]) return false;
    return !q || q.split(/\s+/).every((w) => roomText(r).includes(w));
  });
  return list.length ? tree((p) => roomNodes(p, list), false) : `<p class="mut">${x.searchNone}</p>`;
}

// Results are refreshed without drawing the page again, so that the search field does not lose the cursor.
function refreshSearch() {
  const active = filter.q.trim() || filter.mode !== 'all', next = nextRoom();
  const open = next && paths.filter((p) => !locked(p) && p.rooms.some((r) => r.id === next.id));
  const here = next && (open.find((p) => p.tier === profile.tier) || open[0]);
  $('#roadmap').innerHTML = active ? searchResults() : tree((p) => moduleNodes(p, next, here), true);
  $$('#roadmap [data-room]').forEach((b) => { b.onclick = () => openRoom(b.dataset.room); });
  $$('#roadmap [data-path]').forEach((b) => { b.onclick = () => showPath(b.dataset.path, b.dataset.module); });
  if ($('#treetest')) $('#treetest').onclick = () => showPlacement(paths.find((p) => locked(p)).id);
  $$('[data-mode]').forEach((b) => { b.classList.toggle('on', b.dataset.mode === filter.mode); b.setAttribute('aria-pressed', b.dataset.mode === filter.mode); });
  paint();
}

let labCard = false; // the learn screen shows the card about the lab download
function showLearn() {
  labCard = LabPane.waiting(); // before page(): it draws the lab panel, which calls onState below
  currentPath = null;
  const x = t(), next = nextRoom();
  page('learn', `${head(x.nav.learn, x.learnSub)}
    ${next ? (() => {
      const np = pathOf(next.id), d = done(next.tasks);
      return `<div class="banner"><div><div class="caps">${d ? x.resume : x.startRoom}</div><h2>${esc(next.title)}</h2>
        <div class="small">${x.roomOf(np.rooms.findIndex((r) => r.id === next.id) + 1, np.rooms.length)} · ${esc(np.title)}</div></div>
        <button class="btn" data-room="${next.id}">${d ? x.continue : x.go}${icon('arrow-right', 14)}</button></div>`;
    })() : `<div class="card">${x.allDone}</div>`}
    ${profile.reviewDue ? `<div class="card labcard reviewcard"><div class="grow"><h3>${x.review.due(profile.reviewDue)}</h3><p class="mut small">${x.review.sub}</p></div>
      <button class="ghost" id="review">${x.review.start}</button></div>` : ''}
    ${labCard ? `<div class="card labcard"><div class="grow"><h3>${x.lab.firstTitle}</h3><p class="mut small">${x.lab.firstShort}</p></div><button class="btn" id="labprepare">${x.lab.prepare}</button></div>` : ''}
    <div class="searchrow"><div class="search">${icon('magnifier', 16)}<input class="fi" id="search" type="search" aria-label="${x.searchPh}" placeholder="${x.searchPh}" value="${esc(filter.q)}" autocomplete="off" spellcheck="false"></div>
      <div class="pills">${['all', 'todo', 'done', 'notes'].map((m) => `<button type="button" class="pill" data-mode="${m}">${x.modes[m]}</button>`).join('')}</div></div>
    <section class="group"><h2>${x.roadmap}</h2>${note()}<div id="roadmap"></div></section>
    ${quickStats()}
    <p class="mut small">${x.keysHint}</p>`);
  if (labCard) $('#labprepare').onclick = () => LabPane.prepare();
  const rb = $('#review'); if (rb) rb.onclick = showReview;
  $('#search').oninput = (e) => { filter.q = e.target.value; refreshSearch(); };
  $$('[data-mode]').forEach((b) => { b.onclick = () => { filter.mode = b.dataset.mode; refreshSearch(); }; });
  refreshSearch();
}

function showPath(id, module) {
  const x = t(), p = paths.find((y) => y.id === id), lock = locked(p);
  currentPath = p;
  const tasks = p.rooms.flatMap((r) => r.tasks), n = done(tasks);
  let num = 0;
  const upNext = lock ? null : p.rooms.find((r) => !roomDone(r));
  const xp = tasks.reduce((s, q) => s + (profile.solvedXp?.[q.id] || 0), 0);
  const fin = p.rooms.filter(roomDone).length;
  page('path', `${backLink(x.roadmap)}
    ${head(esc(p.title), `${esc(p.desc)}${p.career ? ` ${x.career}: ${x.careers[p.career]}.` : ''}`)}
    <div class="card pathsum"><div><span class="caps">${x.progressWord}</span><b>${fin} / ${x.rooms(p.rooms.length)}</b></div>${bar(n, tasks.length)}
      <div class="right"><span class="caps">${x.pathXp}</span><b class="xptext">${xp}</b></div></div>
    ${lock ? `<div class="card lockbox"><span class="iconwrap">${icon('lock', 20)}</span><p>${esc(x.lockedBy(Math.round(unlockShare * 100), lock.title))} ${esc(x.testOffer)}</p><button class="btn" id="placement">${x.testStart}</button></div>` : ''}
    ${p.modules.map((m, i) => {
      const mt = m.rooms.filter((r) => !r.soon).flatMap((r) => r.tasks);
      return `<section class="group" id="module${i}"><div class="grouphead up"><span>${esc(m.title)}</span><span class="sp"></span>${mt.length ? `<span>${done(mt)}/${mt.length}</span>` : ''}</div>
      <div class="rows">${m.rooms.map((r) => {
        num++;
        if (r.soon) return `<div class="line roomline off">${mark(num)}<span class="ltext"><span class="t">${esc(r.title)}</span></span><span class="mins">${x.soonTag}</span></div>`;
        const ok = roomDone(r), nx = upNext && r.id === upNext.id, d = done(r.tasks);
        return `<button class="line roomline ${nx ? 'on' : ok ? '' : 'off'}" data-room="${r.id}" ${lock ? 'disabled' : ''}>
          ${mark(num, ok ? 'ok' : nx ? 'now' : '')}
          <span class="ltext"><span class="t">${esc(r.title)}${r.machine === 'soc' ? '<span class="tag quiet">SOC</span>' : ''}</span></span>
          ${nx ? `<span class="tag">${x.youAreHere}</span>` : ''}${d && !ok ? `<span class="mins">${d}/${r.tasks.length} ${x.tasksWord}</span>` : ''}
          <span class="mins">${icon('clock', 14)}${r.minutes} min</span></button>`;
      }).join('')}</div></section>`;
    }).join('')}
    <div class="card"><h3>${x.skillsTitle}</h3><ul class="skills">${p.skills.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div>`);
  if (Number(module) > 0) $(`#module${module}`).scrollIntoView();
  $('#back').onclick = showLearn;
  if ($('#placement')) $('#placement').onclick = () => showPlacement(p.id);
}

// The Fundamentals test: one question per screen, the main process grades everything after the last one.
// A started test is lost when the user leaves it, so ask first.
let testStarted = false;
const mayLeave = () => view !== 'placement' || !testStarted || confirm(t().testLeave);
async function showPlacement(backTo) {
  const x = t(), qs = await lab.placement(), answers = {};
  let i = 0;
  const frame = (body) => {
    page('placement', `<div class="testtop"><div class="logo"><i></i><span>RootLab</span></div><button class="link" id="back">${x.testQuit}</button></div><div class="test">${body}</div>`);
    $('#back').onclick = () => { if (mayLeave()) showPath(backTo); };
  };
  const submit = async () => {
    const res = await lab.placementSubmit(answers);
    testStarted = false;
    apply(res);
    frame(`<h1>${res.passed ? x.testDone : x.testNotYet}</h1><p>${esc(res.passed ? x.testPassed(res.score, res.total) : x.testFailed(res.score, res.total, res.pass))}</p>
      <div>${res.passed ? `<button class="btn" id="pgo">${x.continue}</button>` : `<button class="btn" id="pagain">${x.testAgain}</button>`}</div>`);
    if ($('#pgo')) $('#pgo').onclick = () => showPath(backTo);
    if ($('#pagain')) $('#pagain').onclick = () => showPlacement(backTo);
  };
  testStarted = false;
  const step = () => {
    const q = qs[i], last = i === qs.length - 1;
    frame(`<div><span class="caps accent">${x.testTitle} · ${x.questionOf(i + 1, qs.length)}</span>${bar(i + 1, qs.length)}</div>
      <h1 id="qtitle">${esc(q.text)}</h1>${i === 0 ? `<p class="mut">${x.testIntro}</p>` : ''}
      <form id="ptest" class="test"><div class="opts" role="radiogroup" aria-labelledby="qtitle">${q.options.map((o, n) => `<label class="opt"><input type="radio" name="q" value="${esc(o)}" ${answers[q.i] === o ? 'checked' : ''}><span class="mark">${'ABCDEFGH'[n]}</span><span>${esc(o)}</span></label>`).join('')}</div>
      <div class="testnav">${i ? `<button type="button" class="ghost" id="qprev">${x.prevQ}</button>` : '<span></span>'}<button class="btn" id="qnext">${last ? x.check : x.tourNext}</button></div></form>`);
    $('#qnext').disabled = !(q.i in answers);
    focusText($('#qtitle'));
    $$('#ptest input').forEach((r) => { r.onchange = () => { answers[q.i] = r.value; testStarted = true; $('#qnext').disabled = false; }; });
    if ($('#qprev')) $('#qprev').onclick = () => { i--; step(); };
    $('#ptest').onsubmit = (e) => { e.preventDefault(); if (last) { $('#qnext').disabled = true; submit(); } else { i++; step(); } };
  };
  step();
}

// `text` in stories, questions and hints is shown as code. The text is already escaped.
const code = (s) => s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/&lt;(\/?(?:b|code))&gt;/g, '<$1>');
function question(q, n, fill) {
  const x = t(), ok = solved(q.id);
  return `<div class="q ${ok ? 'solved' : ''}" data-task="${q.id}">
    ${q.story ? `<p class="story">${code(fill(esc(q.story)))}</p>` : ''}
    <div class="qtext" id="qt-${q.id}">${n}. ${code(fill(esc(q.question)))} <span class="mut small">${ok ? profile.solvedXp[q.id] : q.xp} XP</span></div>
    ${ok ? `<div class="good" tabindex="-1">${icon('checkmark', 14)}${x.solved}</div>${q.why ? `<div class="why"><b>${x.whyTitle}</b> ${code(fill(esc(q.why)))}</div>` : ''}` : `<form><input class="fi" aria-labelledby="qt-${q.id}" aria-describedby="${[`qe-${q.id}`, ...q.hints.map((_, i) => `qh-${q.id}-${i}`)].join(' ')}" placeholder="${x.yourAnswer}" autocomplete="off" spellcheck="false">
      <button class="btn">${x.check}</button>${q.hintCount === 1 && q.nextXp !== null ? `<button type="button" class="ghost hintbtn" title="${x.hintTitle}">${x.hint}</button>` : ''}</form><div class="err" id="qe-${q.id}" role="alert"></div>
    ${q.hints.map((h, i) => `<div class="hint" id="qh-${q.id}-${i}">${q.hintCount > 1 ? `<b>${x.hintNames[i]}</b>` : ''}${code(fill(esc(h)))}</div>`).join('')}
    ${q.hintCount > 1 && q.nextXp !== null ? `<button type="button" class="link hintbtn">${x.hintMore(q.hints.length + 1, q.hintCount, q.nextXp === q.xp ? null : q.nextXp)}</button>` : ''}`}
  </div>`;
}

// Daily review: a few solved tasks that are due. The answers are checked in the main process.
async function showReview() {
  const x = t().review, { items } = await lab.review();
  let i = 0, right = 0;
  const finish = () => {
    page('review', `${head(x.title, '')}<div class="card">${esc(items.length ? x.done(right, items.length) : x.none)}</div>
      <p><button class="btn" id="rback">${x.back}</button></p>`);
    $('#rback').onclick = showLearn;
  };
  const ask = (shown) => {
    if (i >= items.length) return finish();
    const q = items[i];
    page('review', `${head(x.title, x.progress(i + 1, items.length))}<div class="q" data-task="${q.id}">
      <p class="story mut small">${esc(q.room)}</p><div class="qtext" id="rq">${code(esc(q.question))}</div>
      ${shown ? `<div class="${shown.ok ? 'good' : 'err'}" id="rres">${shown.ok ? `${icon('checkmark', 14)}${x.right}` : `${x.answerWas} ${code(esc(shown.answer))}`}</div>
        ${shown.why ? `<div class="why"><b>${t().whyTitle}</b> ${code(esc(shown.why))}</div>` : ''}<p><button class="btn" id="rnext" aria-describedby="rres">${x.next}</button></p>`
      : q.options ? `<div class="opts">${q.options.map((o, n) => `<button type="button" class="opt" data-o="${n}"><span class="mark">${n + 1}</span><span>${code(esc(o))}</span></button>`).join('')}</div>
        <p><button type="button" class="ghost" id="rshow">${x.show}</button> <span class="mut small">${x.keys(q.options.length)}</span></p>`
      : `<form><input class="fi" aria-labelledby="rq" aria-describedby="rerr" placeholder="${t().yourAnswer}" autocomplete="off" spellcheck="false"><button class="btn">${t().check}</button>
        <button type="button" class="ghost" id="rshow">${x.show}</button></form><div class="err" id="rerr" role="alert"></div>`}</div>`);
    const card = $('#page .q');
    if (shown) { const n = $('#rnext'); n.onclick = () => { i++; ask(); }; n.focus(); return; }
    $('#rshow').onclick = async () => { const res = await lab.reviewShow(q.id); apply(res); ask({ ok: false, answer: res.answer, why: res.why }); };
    if (q.options) {
      focusText($('#rq'));
      // A wrong pick is a miss: the right answer is shown and the question comes back tomorrow.
      $$('#page .opt').forEach((b) => {
        b.onclick = async () => {
          $$('#page .opt').forEach((y) => { y.disabled = true; }); // one answer, also with fast key presses
          const res = await lab.reviewAnswer(q.id, q.options[b.dataset.o]);
          apply(res);
          if (res.ok) right++;
          ask(res.ok ? { ok: true, why: res.why } : { ok: false, answer: res.answer, why: res.why });
        };
      });
      return;
    }
    const input = card.querySelector('input'); input.focus();
    card.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const res = await lab.reviewAnswer(q.id, input.value);
      if (!res.ok) {
        card.querySelector('.err').textContent = t().wrong;
        card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
        return;
      }
      apply(res); right++; ask({ ok: true, why: res.why });
    };
  };
  ask();
}

// SOC rooms need a third machine: a button, and the first time also information about the build.
function socNote(r) {
  if (r.machine !== 'soc') return '';
  const x = t();
  if (!ip) return `<div class="card socnote"><p>${x.socNeedLab}</p></div>`;
  if (socIp) return `<div class="card socnote"><p>${x.socOn} <code>${esc(socIp)}</code></p></div>`;
  if (socBusy) return `<div class="card socnote"><p>${x.socBuilding}</p></div>`;
  return `<div class="card socnote"><p>${x.socIntro}</p><button class="btn" id="socstart">${x.socStart}</button></div>`;
}

// Notes: saved shortly after the last key press, and at once when leaving the room.
let notePending = null, noteTimer = null;
async function flushNote() {
  clearTimeout(noteTimer);
  const job = notePending;
  notePending = null;
  if (!job) return;
  const res = await lab.note(job.room, job.text);
  if (res?.error) { if ($('#notestate')) $('#notestate').textContent = t().noteError; return; }
  profile.notes ||= {};
  if (job.text.trim()) profile.notes[job.room] = { text: job.text, at: Date.now() }; else delete profile.notes[job.room];
  const st = $('#notestate');
  if (st && roomId === job.room) st.textContent = t().noteSaved(new Date().toLocaleTimeString(settings.lang, { hour: '2-digit', minute: '2-digit' }));
}
function notesPanel(r) {
  const x = t(), n = profile.notes?.[r.id];
  return `<section class="card notes"><div class="between"><b>${icon('note', 16)}${x.notesTitle}</b><span class="mut small" id="notestate">${n ? x.noteSaved(new Date(n.at).toLocaleString(settings.lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) : x.notesEmpty}</span></div>
    <textarea class="fi" id="notetext" aria-label="${esc(x.notesTitle)}" spellcheck="false" maxlength="20000" placeholder="${esc(x.notesPh)}">${esc(n?.text || '')}</textarea></section>`;
}

function roomPane() {
  const x = t(), r = rooms().find((y) => y.id === roomId), p = pathOf(roomId);
  const fill = (s) => s.replaceAll('{IP}', ip || x.targetPlaceholder).replaceAll('{SOC}', socIp || x.socPlaceholder);
  // Keep the typed text and messages when the room is drawn again.
  const typed = {}, errors = {};
  $$('#roompane [data-task]').forEach((c) => {
    const input = c.querySelector('input');
    if (input) { typed[c.dataset.task] = input.value; errors[c.dataset.task] = c.querySelector('.err').textContent; }
  });
  const scroll = $('#roomtasks').scrollTop, back = keepFocus($('#roomtasks'));
  const ta = $('#notetext'), keep = ta && ta.dataset.room === roomId
    ? { text: ta.value, focus: document.activeElement === ta, a: ta.selectionStart, b: ta.selectionEnd, state: $('#notestate').textContent } : null;

  const cur = r.sections.findIndex((s) => done(s.tasks) < s.tasks.length), total = r.sections.length;
  $('#roomhead').innerHTML = `<button class="link" id="back">${icon('arrow-left', 12)}${x.roadmap}</button>
    <div class="caps mut">${esc(p.title)} · ${x.roomWord} ${p.rooms.findIndex((y) => y.id === r.id) + 1}</div>
    <h1>${esc(r.title)}</h1>
    <div class="roomprog">${bar(done(r.tasks), r.tasks.length)}<span>${cur < 0 ? x.done(100) : x.taskOf(cur + 1, total)}</span></div>`;

  let n = 0;
  $('#roompane').innerHTML = note() + socNote(r) + `<div class="rows">${r.sections.map((s, i) => {
    const all = done(s.tasks) === s.tasks.length, open = openSections.has(i), now = i === cur;
    const body = s.tasks.map((q) => question(q, ++n, fill)).join('');
    return `<section class="acc ${open ? 'open' : ''} ${now ? 'now' : all ? '' : 'todo'}"><button class="acchead" data-section="${i}" aria-expanded="${open}">
      ${mark(i + 1, all ? 'ok' : now ? 'now' : '', 's')}<span class="ltext"><span class="t">${esc(s.title)}</span><span class="d">${all ? x.taskDone : `${done(s.tasks)}/${s.tasks.length} ${x.tasksWord}`}</span></span>${icon(open ? 'chevron-up' : 'chevron-down', 16)}</button>
      <div class="accbody" ${open ? '' : 'hidden'}><div class="learnbox ${theoryOpen.has(i) ? 'open' : ''}"><button type="button" class="learnhead" data-theory="${i}" aria-expanded="${theoryOpen.has(i)}">${icon('note', 16)}<span>${x.theoryTitle}</span><span class="sp"></span>${icon(theoryOpen.has(i) ? 'chevron-up' : 'chevron-down', 16)}</button><div class="theory" ${theoryOpen.has(i) ? '' : 'hidden'}>${fill(s.text)}</div></div>${body}</div></section>`;
  }).join('')}</div>` + notesPanel(r) + (done(r.tasks) === r.tasks.length ? finished(r) : '');
  const note$ = $('#notetext');
  note$.dataset.room = roomId;
  if (keep) {
    note$.value = keep.text; $('#notestate').textContent = keep.state;
    if (keep.focus) { note$.focus({ preventScroll: true }); note$.setSelectionRange(keep.a, keep.b); }
  }
  note$.oninput = () => {
    notePending = { room: note$.dataset.room, text: note$.value };
    $('#notestate').textContent = t().noteTyping;
    clearTimeout(noteTimer); noteTimer = setTimeout(flushNote, 700);
  };
  note$.onblur = flushNote;
  if ($('#socstart')) $('#socstart').onclick = () => { socBusy = true; roomPane(); lab.soc().then(() => LabPane.refresh()); };
  $('#roomtasks').scrollTop = scroll;

  // The hidden page keeps its own #back and comes first in the document, so look inside the room header.
  $('#roomhead #back').onclick = () => showPath(p.id);
  if ($('#backpath2')) $('#backpath2').onclick = () => showPath(p.id);
  const nextBtn = $('#nextroom');
  if (nextBtn) nextBtn.onclick = () => openRoom(nextBtn.dataset.next);
  $$('#roompane [data-section]').forEach((b) => { b.onclick = () => {
    const i = Number(b.dataset.section);
    if (openSections.has(i)) openSections.delete(i); else openSections = new Set([i]);
    roomPane(); paint();
  }; });
  $$('#roompane [data-theory]').forEach((b) => { b.onclick = () => {
    const i = Number(b.dataset.theory);
    if (!theoryOpen.delete(i)) theoryOpen.add(i);
    roomPane(); paint();
  }; });
  $$('#roompane [data-task]').forEach((card) => {
    const id = card.dataset.task, form = card.querySelector('form');
    if (!form) return;
    form.querySelector('input').value = typed[id] || '';
    card.querySelector('.err').textContent = errors[id] || '';
    form.onsubmit = async (e) => {
      e.preventDefault();
      const res = await lab.answer(id, form.querySelector('input').value);
      if (!res.ok) {
        card.querySelector('.err').textContent = t().wrong;
        card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
        return;
      }
      const gained = res.profile.xp - profile.xp;
      apply(res); roomPane(); shell();
      const box = $(`#roompane [data-task="${id}"]`);
      if (box && gained > 0) {
        const f = document.createElement('span'); f.className = 'xpfloat'; f.textContent = `+${gained} XP`; box.appendChild(f);
        setTimeout(() => f.remove(), 1600);
      }
    };
    const hb = card.querySelector('.hintbtn');
    if (hb) hb.onclick = async () => { apply(await lab.hint(id)); roomPane(); paint(); };
  });
  if (document.activeElement !== note$) back?.();
  paint();
}

// End of a room: earned XP, hints and one clear button to go on.
function finished(r) {
  const x = t(), all = rooms(), p = pathOf(r.id);
  const inPath = p.rooms.slice(p.rooms.findIndex((y) => y.id === r.id) + 1).find((y) => done(y.tasks) < y.tasks.length);
  const next = inPath || all.find((y) => done(y.tasks) < y.tasks.length && !locked(pathOf(y.id)));
  const xp = r.tasks.reduce((s, q) => s + (profile.solvedXp?.[q.id] || 0), 0);
  const hints = r.tasks.filter((q) => profile.hints.includes(q.id)).length;
  return `<div class="card finished"><div class="grow"><h2>${x.roomFinished}</h2>
      <div class="fstats"><span><b class="xptext">+${xp} XP</b> ${x.earned}</span><span><b>${r.tasks.length}</b> ${x.tasksWord}</span><span><b>${hints}</b> ${x.hintsWord}</span></div></div>
    ${next ? `<button class="btn" id="nextroom" data-next="${next.id}">${esc(x.next(next.title))}${icon('arrow-right', 14)}</button>` : `<button class="btn" id="backpath2">${x.paths}</button>`}</div>`;
}

function openRoom(id) {
  flushNote(); nav++;
  view = 'room'; roomId = id;
  const r = rooms().find((y) => y.id === id);
  const first = r.sections.findIndex((s) => done(s.tasks) < s.tasks.length);
  openSections = new Set([Math.max(0, first)]);
  theoryOpen = new Set(r.sections.map((_, i) => i));
  $('#roompane').innerHTML = '';
  shell(); roomPane();
  focusText($('#roomhead h1'));
  $('#roomtasks').scrollTop = 0;
  LabPane.show(true, id);
}

// Streak: the current week day by day.
function weekCard() {
  const x = t();
  return `<div class="card"><div class="between"><h3>${x.streak(x.days(profile.streak))}</h3></div>
    <div class="week">${x.weekDays.map((d, i) => `<span class="${profile.week[i] ? 'on' : ''}">${d}</span>`).join('')}</div>
    <span class="mut small">${x.dayOff}</span></div>`;
}

// The leaderboard table; the player's row is highlighted.
function board(rows) {
  const x = t();
  return `<div class="rows"><div class="rank th caps"><span>#</span><span>${x.userWord}</span><span>${x.rankWord}</span><span>XP</span></div>
    ${rows.map((u) => `${u.gap ? '<div class="rankgap">⋯</div>' : ''}<div class="rank ${u.me ? 'on' : ''}"><span class="pos ${u.pos <= 3 ? 'top' : ''}">${u.pos}</span>
      <span class="name">${esc(u.name)}${u.me ? `<span class="tag">${x.youWord}</span>` : ''}</span><span class="r">${esc(x.ranks[u.rank])}</span><b>${u.xp}</b></div>`).join('')}</div>`;
}

// The message under the table: how much is missing to the person above.
function gapMsg(rows) {
  const x = t(), mine = rows.findIndex((u) => u.me), above = rows[mine - 1];
  if (mine < 0) return '';
  const gap = above ? above.xp - rows[mine].xp : 0;
  return above ? esc(gap ? x.rankGap(above.pos, above.name, gap) : x.rankTie(above.name)) : x.rankLead;
}

// The global leaderboard: the signed-in player and everyone else, by XP. Needs a
// connection (it shows other players); offline it says so and offers a retry.
async function showRank() {
  const x = t();
  let at = nav;
  const slow = setTimeout(() => { if (at === nav && profile) { page('rank', `${head(x.rankTitle, x.loading)}`); at = nav; } }, 200);
  const { global: g } = await lab.leaderboard();
  clearTimeout(slow);
  if (at !== nav || !profile) return;
  const tips = `<div class="card"><h3>${x.climbTitle}</h3><ul class="tips">${x.climbTips.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>`;

  if (g.guest) {
    page('rank', `${head(x.rankTitle, x.rankSub)}<div class="card"><p>${x.guestRank}</p><button class="btn" id="rankaccount">${x.auth.createAccount}</button></div>${tips}`);
    $('#rankaccount').onclick = openAccount;
    return;
  }
  if (!g.configured) { page('rank', `${head(x.rankTitle, x.rankSub)}<p class="mut">${x.globalErr('cloudOff')}</p>${tips}`); return; }
  if (g.error) {
    const msg = g.error === 'offline' ? x.globalOfflineRank : x.globalErr(g.error);
    page('rank', `${head(x.rankTitle, x.rankSub)}<div class="card"><p>${esc(msg)}</p><button class="btn" id="rankretry">${x.auth.retry}</button></div>${tips}`);
    $('#rankretry').onclick = () => showRank();
    return;
  }
  const inTop = g.rows.some((u) => u.me);
  const rows = inTop || !g.me ? g.rows : [...g.rows, { ...g.me, gap: true }];
  const share = g.me && g.total ? Math.max(1, Math.ceil((g.me.pos / g.total) * 100)) : null;
  const where = !g.joined ? x.globalOut : !g.me ? x.globalSyncing : inTop ? x.globalTop10(g.me.pos, g.total) : x.globalWhere(g.me.pos, g.total, share);
  page('rank', `${head(x.rankTitle, x.globalSub(g.total))}${board(rows)}
    <p>${esc(where)}${g.joined && inTop ? ` ${gapMsg(rows)}` : ''}</p>${g.joined ? '' : `<p><button class="btn" id="rankjoin">${x.globalJoin}</button></p>`}${tips}`);
  if ($('#rankjoin')) $('#rankjoin').onclick = async () => { $('#rankjoin').disabled = true; apply(await lab.setSettings({ ranking: true })); showRank(); };
}

// Statistics: XP from 7 and 30 days, active time, progress in the paths and history.
function showStats() {
  const x = t(), s = profile.stats, week = s.chart.slice(-7), top = Math.max(10, ...week.map((d) => d.xp)), max = Math.max(10, ...s.chart.map((d) => d.xp));
  const weekday = (d) => x.weekDays[(new Date(`${d}T12:00`).getDay() + 6) % 7];
  const bars = s.chart.map((d, i) => {
    const h = Math.round((d.xp / max) * 76);
    return `<rect x="${i * 10 + 1}" y="${78 - Math.max(h, 2)}" width="8" height="${Math.max(h, 2)}" class="${d.xp ? 'on' : ''}"><title>${d.day}: ${d.xp} XP</title></rect>`;
  }).join('');
  const task = (id) => rooms().flatMap((r) => r.tasks).find((q) => q.id === id);
  const date = (at) => new Date(at).toLocaleDateString(settings.lang, { day: 'numeric', month: 'short' });
  const tile = (label, value) => `<div><span class="caps">${label}</span><b>${value}</b></div>`;
  page('stats', `${backLink(x.nav.profile)}${head(x.stats, x.statsSub)}
    <div class="card"><span class="caps">${x.xpWeek}</span><div class="bignum">${week.reduce((n, d) => n + d.xp, 0)}</div>
      <div class="chart7" role="img" aria-label="${x.xpWeek}">${week.map((d, i) => `<div class="${i === 6 ? 'today' : ''}" title="${d.day}: ${d.xp} XP"><i style="height:${Math.round((d.xp / top) * 152)}px"></i>${weekday(d.day)}</div>`).join('')}</div></div>
    <section class="group"><h2>${x.activeTime}</h2>
      <div class="strip">${tile(x.today, x.dur(s.time.today))}${tile(x.last7, x.dur(s.time.week))}${tile(x.total, x.dur(s.time.total))}${tile(x.noHint, `${s.noHint.all ? pct(s.noHint.full, s.noHint.all) : 0}%`)}</div>
      <p class="mut small">${x.idleNote} ${x.noHint}: ${x.noHintOf(s.noHint.full, s.noHint.all)}.</p></section>
    <div class="two"><div class="card"><h3>${x.paths}</h3>${paths.map((p) => {
      const tasks = p.rooms.flatMap((r) => r.tasks), n = done(tasks);
      return `<div class="cat"><div class="between"><span>${esc(p.title)}</span><span class="mut small">${pct(n, tasks.length)}%</span></div>${bar(n, tasks.length)}</div>`;
    }).join('')}<h3 style="margin-top:28px">${x.xp30}</h3><svg class="chart30" viewBox="0 0 300 78" preserveAspectRatio="none" role="img" aria-label="${x.xp30}">${bars}</svg></div>
    <div class="card"><h3>${x.history}</h3>${s.history.length ? s.history.slice(0, 12).map((h) => {
      const r = rooms().find((y) => y.id === h.room);
      return `<button class="hist" data-room="${h.room}"><span class="grow"><b>${esc(r.title)}</b><br><span class="mut small">${esc(task(h.id)?.question || '')}</span></span><span class="mut small">+${h.xp} XP · ${date(h.at)}</span></button>`;
    }).join('') : `<p class="mut">${x.noHistory}</p>`}</div></div>`);
  $('#back').onclick = showProfile;
}

// All notes of the account, the newest first; a click opens the room.
function notesList() {
  const x = t(), list = Object.entries(profile.notes || {}).map(([id, n]) => [rooms().find((r) => r.id === id), n]).filter(([r]) => r).sort((a, b) => b[1].at - a[1].at);
  if (!list.length) return '';
  return `<section class="group"><h2>${x.notesTitle}</h2><div class="rows">${list.map(([r, n]) => `<button class="line" data-room="${r.id}">
    <span class="iconwrap">${icon('note', 20)}</span><span class="ltext"><span class="t">${esc(r.title)}</span><span class="d snip">${esc(n.text.trim().split('\n')[0].slice(0, 140))}</span></span>
    <span class="side">${new Date(n.at).toLocaleDateString(settings.lang, { day: 'numeric', month: 'short' })}</span></button>`).join('')}</div></section>`;
}

function showProfile() {
  const x = t(), span = profile.next ? profile.next.xp - profile.rankXp : 1, into = profile.next ? profile.xp - profile.rankXp : 1;
  page('profile', `<div class="head"><span class="avatar big">${esc(profile.name[0].toUpperCase())}</span><div class="grow"><h1>${esc(profile.name)}</h1>
      <p>${esc(x.ranks[profile.rank])} · ${x.solvedCount(profile.solved.length)}</p></div><button class="ghost" id="gostats">${icon('chart', 16)}${x.stats}</button></div>
    ${quickStats()}
    <div class="card"><div class="between"><h3>${profile.next ? x.toRankShort(x.ranks[profile.next.rank]) : x.topRank}</h3>${profile.next ? `<span class="mut small">${profile.xp} / ${profile.next.xp} XP</span>` : ''}</div>${bar(into, span)}</div>
    ${weekCard()}${badgesPanel()}${notesList()}`);
  $('#gostats').onclick = showStats;
}

async function showSettings() {
  const x = t(), scroll = view === 'settings' ? $('#page').scrollTop : 0;
  const choice = (key, options) => `<div class="seg">${options.map(([v, l]) => `<button type="button" data-set="${key}" data-val="${v}" class="${settings[key] === v ? 'on' : ''}" aria-pressed="${settings[key] === v}">${esc(l)}</button>`).join('')}</div>`;
  const row = (title, desc, control, more = '') => `<div class="setting"><span class="ltext"><span class="t">${title}</span><span class="d">${desc}</span></span>${control}${more}</div>`;
  const group = (title, rows) => `<section class="group"><div class="grouphead up">${title}</div><div class="rows">${rows}</div></section>`;
  const backup = row(x.backup, x.backupNote, `<span class="acts"><button class="ghost mid" id="export">${x.exportBtn}</button><button class="ghost mid" id="import">${x.importBtn}</button></span>`, '<span class="small" id="perr" role="status"></span>');
  page('settings', `${head(x.settings, x.settingsSub)}
    ${group(x.general,
      row(x.language, x.languageHint, choice('lang', [['pl', 'Polski'], ['en', 'English']]))
      + row(x.theme, x.themeHint, choice('theme', ['light', 'dark', 'system'].map((k) => [k, x.themes[k]])))
      + row(x.textSize, x.textSizeHint, choice('textScale', [100, 115, 130].map((n) => [n, `${n}%`])))
      + row(x.contrast, x.contrastHint, `<button type="button" class="switch ${settings.contrast ? 'on' : ''}" role="switch" aria-checked="${settings.contrast}" aria-label="${x.contrast}" data-set="contrast" data-val="${!settings.contrast}"></button>`)
      + row(x.reminder, x.reminderHint, choice('reminder', [[0, x.reminderOff], ...[19, 20, 21].map((h) => [h, `${h}:00`])])))}
    ${group(x.labGroup,
      row(x.session, x.sessionHint, choice('sessionHours', [1, 2, 4].map((h) => [h, x.hours(h)])))
      + row(x.termFont, x.termFontHint, choice('termFont', [11, 13, 15, 17, 20].map((n) => [n, `${n} px`])))
      + row(x.disk, `<span id="disk">${x.diskCounting}</span>`, `<button class="ghost mid" id="removeall">${x.removeAll}</button>`))}
    ${group(x.account, profile.guest
      ? row(x.guestTitle, x.guestDesc, `<button class="btn" id="mkaccount">${x.auth.createAccount}</button>`)
      + backup
      + row(x.guestEnd, x.guestEndDesc, `<button class="ghost mid" id="logout">${icon('logout', 16)}${x.guestEnd}</button>`)
      : row(x.auth.email, esc(email || '—'), '')
      + row(x.nick, esc(profile.name), '')
      + row(x.rankSetting, x.globalJoinText, `<button type="button" class="switch ${settings.ranking ? 'on' : ''}" role="switch" aria-checked="${settings.ranking}" aria-label="${x.rankSetting}" data-set="ranking" data-val="${!settings.ranking}"></button>`)
      + row(x.password, x.cloudAccount, `<button class="ghost mid" id="openpass">${x.changePass}</button>`,
        `<form id="passform" class="inline" hidden>${passInput('oldpass', 'current-password', x.oldPass)}
          ${passInput('newpass', 'new-password', x.auth.passHint, x.newPass)}<button class="btn">${x.changePass}</button></form><span class="small" id="passerr" role="status"></span>`)
      + row(x.syncLabel, syncDesc(), `<button class="ghost mid" id="syncnow">${x.syncNow}</button>`)
      + backup
      + row(x.sessionWord, x.signedIn, `<button class="ghost mid" id="logout">${icon('logout', 16)}${x.logout}</button>`))}
    <div class="foot">${profile.guest ? '' : `<button class="link" id="opendel">${x.deleteAccount}</button>
      <form id="delform" class="inline" hidden>${passInput('delpass', 'current-password', x.password)}<button class="ghost" style="color:var(--danger)">${x.deleteAccount}</button></form>
      <span class="err" id="delerr" role="alert"></span>`}<span class="mut small">${esc(x.version(version))}</span></div>`);
  $('#page').scrollTop = scroll;
  $$('[data-set]').forEach((b) => { b.onclick = async () => {
    const raw = b.dataset.val;
    const val = raw === 'true' || raw === 'false' ? raw === 'true' : /^\d+$/.test(raw) ? Number(raw) : raw;
    apply(await lab.setSettings({ [b.dataset.set]: val }));
    statics(); showSettings();
  }; });
  const unfold = (btn, form, field) => { $(btn).onclick = () => { $(form).hidden = !$(form).hidden; if (!$(form).hidden) $(field).focus(); }; };
  if (!profile.guest) unfold('#openpass', '#passform', '#oldpass');
  if (!profile.guest) unfold('#opendel', '#delform', '#delpass');
  const said = (res, good) => { const e = $('#perr'); e.className = `small ${res.error ? 'err' : 'good'}`; e.textContent = res.error ? errorText(res.error) : good; };
  $('#export').onclick = async () => { const res = await lab.exportProfile(); if (res && $('#perr')) said(res, t().exported(res.file)); };
  $('#import').onclick = async () => {
    const res = await lab.importProfile();
    if (!res) return; // cancelled
    if (!res.error) { apply(res); showSettings(); }
    if ($('#perr')) said(res, t().imported);
  };
  if (profile.guest) $('#mkaccount').onclick = openAccount;
  else $('#syncnow').onclick = async () => { const r = await lab.sync(); setSync(r && r.sync ? r.sync : 'synced'); if (view === 'settings') showSettings(); };
  $('#logout').onclick = async () => { if (!confirm(profile.guest ? t().guestEndConfirm : t().logoutConfirm)) return; applyBoot(await lab.logout()); };
  $('#removeall').onclick = async () => {
    if (!confirm(t().removeAllConfirm)) return;
    await lab.removeAll(); showSettings();
  };
  if (!profile.guest) $('#passform').onsubmit = async (e) => {
    e.preventDefault();
    const res = await lab.changePassword($('#oldpass').value, $('#newpass').value);
    $('#passerr').className = res.error ? 'err' : 'good';
    $('#passerr').textContent = res.error ? errorText(res.error) : t().saved;
    if (!res.error) { $('#oldpass').value = ''; $('#newpass').value = ''; }
  };
  if (!profile.guest) $('#delform').onsubmit = async (e) => {
    e.preventDefault();
    if (!confirm(t().deleteConfirm)) return;
    const res = await lab.deleteAccount($('#delpass').value);
    if (res.error) { $('#delerr').textContent = errorText(res.error); return; }
    applyBoot(res);
  };
  const gb = await lab.disk();
  if (view === 'settings') $('#disk').textContent = gb > 0.05 ? x.diskUsed(gb.toLocaleString(settings.lang, { maximumFractionDigits: 1 })) : x.diskNone;
}

// The tour at the first sign-in of a new account.
function tour() {
  let i = 0;
  const step = () => {
    const x = t(), [title, text] = x.tour[i], last = i === x.tour.length - 1;
    $('#tourtitle').textContent = title;
    $('#tourtext').textContent = text;
    $('#tourdots').innerHTML = x.tour.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('');
    $('#tournext').textContent = last ? x.tourEnd : x.tourNext;
    $('#tourskip').textContent = x.tourSkip;
    $('#tourskip').hidden = last;
  };
  const close = async () => { $('#tour').hidden = true; $('#app').inert = false; focusText($('#page h1')); apply(await lab.onboarded()); };
  $('#tournext').onclick = () => { if (i === t().tour.length - 1) close(); else { i++; step(); } };
  $('#tourskip').onclick = close;
  step();
  $('#tour').hidden = false;
  $('#app').inert = true; // Tab stays in the tour
  $('#tournext').focus();
}

function enter() {
  filter = { q: '', mode: 'all' }; roomId = null;
  showLearn(); LabPane.refresh();
  if (!profile.onboarded) tour();
}

// The new version bar. An installed app downloads it by itself and is replaced after a
// restart; from source or from a .dmg image the button opens the release page on GitHub.
let updating = null; // the version that is being downloaded now
async function checkUpdate() {
  if (updating) return;
  const u = await lab.checkUpdate();
  if (!u) return;
  const bar = (text, label, onclick) => {
    $('#updatetext').textContent = text;
    $('#updatebtn').hidden = !label;
    if (label) { $('#updatebtn').textContent = label; $('#updatebtn').onclick = onclick; }
    $('#update').hidden = false;
  };
  const manual = (text) => bar(text, t().download, () => lab.openRelease(u.url));
  const ready = () => bar(t().updateReady(u.version), t().restart, () => lab.restartUpdate());
  if (u.ready) return ready();
  if (!u.install) return manual(t().update(u.version));
  bar(t().update(u.version), t().updateNow, async () => {
    updating = u.version;
    bar(t().updating(u.version, 0));
    const r = await lab.downloadUpdate();
    updating = null;
    if (r.error) manual(t().updateFail); else ready();
  });
}
lab.onUpdateProgress((pct) => { if (updating) $('#updatetext').textContent = t().updating(updating, pct); });
setInterval(checkUpdate, 6 * 60 * 60 * 1000); // a new release also without restarting the app

const VIEWS = { learn: showLearn, rank: showRank, profile: showProfile, settings: showSettings };

// Keyboard shortcuts. The terminal and text fields get the keys themselves, except Esc in search.
document.addEventListener('keydown', (e) => {
  if (authOpen || !profile || !$('#tour').hidden) return;
  const el = document.activeElement;
  if (el?.closest?.('.xterm, #lab')) return;
  const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  if (e.metaKey && !e.shiftKey && !e.altKey && /^[1-4]$/.test(e.key)) {
    e.preventDefault(); if (mayLeave()) VIEWS[['learn', 'rank', 'profile', 'settings'][e.key - 1]](); return;
  }
  if (view === 'review' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && /^[1-9]$/.test(e.key)) {
    const b = $(`#page .opt[data-o="${e.key - 1}"]`);
    if (b) { e.preventDefault(); b.click(); }
    return;
  }
  if ((e.key === '/' && !typing) || (e.metaKey && e.key.toLowerCase() === 'k')) {
    e.preventDefault();
    if (!mayLeave()) return;
    if (view !== 'learn') showLearn();
    $('#search').focus(); $('#search').select(); return;
  }
  if (e.key !== 'Escape') return;
  if (el?.id === 'search' && filter.q) { filter.q = ''; el.value = ''; refreshSearch(); return; }
  if (view === 'placement') { if (mayLeave()) showLearn(); return; }
  if (typing) { el.blur(); return; }
  if (view === 'room') { const p = pathOf(roomId); if (p) showPath(p.id); else showLearn(); }
  else if (view === 'stats') showProfile();
  else if (view === 'path' || view === 'review') showLearn();
});
$$('#side nav button').forEach((b) => { b.onclick = () => VIEWS[b.dataset.view](); });
$('#avatar').onclick = showProfile;
// Quick theme change: switches to the opposite of what is visible. “Auto” stays in the settings.
const dark = matchMedia('(prefers-color-scheme: dark)');
const themeIcon = () => {
  const b = $('#themebtn');
  const label = dark.matches ? t().toLight : t().toDark;
  b.innerHTML = `${icon(dark.matches ? 'sun' : 'moon', 18)}<span class="navtext">${label}</span>`;
  b.title = b.ariaLabel = label;
};
dark.addEventListener('change', themeIcon);
$('#themebtn').onclick = async () => {
  apply(await lab.setSettings({ theme: dark.matches ? 'light' : 'dark' }));
  if (view === 'settings') showSettings();
};
$('#labbadge').onclick = () => openRoom(roomId || nextRoom()?.id || rooms()[0].id);
// ---- Cloud sign-in screen (Supabase Auth: email + 6-digit email code) ----
let syncState = 'idle';
function setSync(s) {
  syncState = s || 'idle';
  const el = $('#syncitem');
  if (!el) return;
  if (!profile || syncState === 'idle') { el.hidden = true; return; }
  const a = t().auth;
  const label = { syncing: a.syncSyncing, synced: a.syncSynced, offline: a.syncOffline, error: a.syncError }[syncState] || '';
  el.hidden = false;
  el.dataset.sync = syncState;
  el.querySelector('.navtext').textContent = label;
  el.title = label;
}

const syncDesc = () => {
  const a = t().auth;
  return { syncing: a.syncSyncing, synced: a.syncSynced, offline: a.syncOffline, error: a.syncError }[syncState] || a.syncSynced;
};

function enterApp(res) {
  apply(res); stage = 'app'; authOpen = false;
  statics(); enter(); LabPane.refresh(); checkUpdate();
  setSync(profile.guest ? 'idle' : res.sync || 'synced');
}
// From the guest mode to the sign-up screen; the progress goes to the account after signing in.
function openAccount() { flushNote(); authOpen = true; authMode = 'register'; authEmail = ''; shell(); renderAuth(); }
function applyBoot(res) {
  apply(res); stage = res.stage;
  if (stage === 'app') return enterApp(res);
  authOpen = true;
  authMode = stage === 'offline' ? 'offline' : stage === 'unconfigured' ? 'unconfigured' : 'login';
  shell(); statics(); LabPane.refresh(); checkUpdate();
}

const strengthHtml = (pw) => {
  const a = t().auth, s = window.Pass ? window.Pass.score(pw, { email: authEmail }) : 0;
  return `<div class="pwmeter" data-s="${s}"><span></span></div><span class="small mut">${pw ? a.strength[s] : a.passHint}</span>`;
};

// A password field with a button that shows the text.
const passInput = (id, auto, ph = '', label = ph) => `<span class="passbox"><input class="fi" id="${id}" type="password" autocomplete="${auto}" placeholder="${ph}" ${label ? `aria-label="${label}"` : ''} spellcheck="false" required><button type="button" class="eye" data-eye="${id}" aria-pressed="false" aria-controls="${id}">${t().showPass}</button></span>`;
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-eye]');
  if (!b) return;
  const f = $(`#${b.dataset.eye}`), show = f.type === 'password';
  f.type = show ? 'text' : 'password';
  b.textContent = show ? t().hidePass : t().showPass;
  b.setAttribute('aria-pressed', show);
  f.focus();
});

function renderAuth() {
  const a = t().auth, x = t();
  const langs = `<div class="langs">${[['pl', 'Polski'], ['en', 'English']].map(([k, l]) => `<button type="button" class="${settings.lang === k ? 'on' : ''}" data-al="${k}">${l}</button>`).join('<span aria-hidden="true">·</span>')}</div>`;
  const err = '<div class="err" id="aerr" role="alert"></div>';
  const guest = profile && !profile.guest ? '' : `<button type="button" class="ghost" id="aguest">${profile ? a.guestBack : a.guest}</button>${profile ? '' : `<span class="mut small">${a.guestSub}</span>`}`;
  const carry = profile?.guest ? `<p class="mut">${a.guestCarry}</p>` : '';
  const emailField = `<div class="field"><label for="aemail">${a.email}</label><input class="fi" id="aemail" type="email" autocomplete="username" spellcheck="false" required value="${esc(authEmail)}"></div>`;
  const codeField = `<div class="field"><label for="acode">${a.code}</label><input class="fi code" id="acode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" required></div>`;
  const resendRow = `<div class="authrow"><button type="button" class="link" id="aresend">${a.resend}</button><button type="button" class="link" id="aback">${a.back}</button></div>`;
  let body;
  if (authMode === 'offline' || authMode === 'unconfigured') {
    const off = authMode === 'offline';
    body = `<h2>${off ? a.offlineTitle : a.unconfiguredTitle}</h2><p class="mut">${esc(off ? a.offlineSub : a.unconfigured)}</p>
      ${off ? `<button class="btn" id="aretry">${a.retry}</button>` : guest}${langs}`;
  } else if (authMode === 'login') {
    body = `<form id="authform"><h2>${a.loginTitle}</h2><p class="mut">${a.loginSub}</p>${carry}
      ${emailField}
      <div class="field"><label for="apass">${a.password}</label>${passInput('apass', 'current-password')}</div>
      <button type="button" class="link small" id="aforgot">${a.forgot}</button>${err}
      <button class="btn" type="submit">${a.signIn}</button>
      <button type="button" class="link" id="aswitch">${a.noAccount}</button>${guest}${langs}</form>`;
  } else if (authMode === 'register') {
    body = `<form id="authform"><h2>${a.registerTitle}</h2><p class="mut">${a.registerSub}</p>${carry}
      ${emailField}
      <div class="field"><label for="anick">${a.nick}</label><input class="fi" id="anick" autocomplete="off" spellcheck="false" maxlength="20" required></div>
      <div class="field"><label for="apass">${a.password}</label>${passInput('apass', 'new-password')}<div class="pwrap">${strengthHtml('')}</div></div>
      <div class="field"><span class="label">${a.yourLevel}</span><div class="seg wide">${['zero', 'basic', 'adv'].map((k) => `<button type="button" data-tier="${k}" class="${authTier === k ? 'on' : ''}" aria-pressed="${authTier === k}">${esc(x.tierPick[k])}</button>`).join('')}</div></div>
      ${err}<button class="btn" type="submit">${a.createAccount}</button>
      <button type="button" class="link" id="aswitch">${a.haveAccount}</button>${guest}${langs}</form>`;
  } else if (authMode === 'verify') {
    body = `<form id="authform"><h2>${a.verifyTitle}</h2><p class="mut">${esc(a.verifySub(authEmail))}</p>
      ${codeField}${err}<button class="btn" type="submit">${a.verifyBtn}</button>${resendRow}${langs}</form>`;
  } else if (authMode === 'forgot') {
    body = `<form id="authform"><h2>${a.forgotTitle}</h2><p class="mut">${a.forgotSub}</p>
      ${emailField}${err}<button class="btn" type="submit">${a.sendCode}</button>
      <button type="button" class="link" id="aback">${a.back}</button>${langs}</form>`;
  } else { // reset
    body = `<form id="authform"><h2>${a.resetTitle}</h2><p class="mut">${esc(a.resetSub(authEmail))}</p>
      ${codeField}
      <div class="field"><label for="apass">${a.newPassword}</label>${passInput('apass', 'new-password')}<div class="pwrap">${strengthHtml('')}</div></div>
      ${err}<button class="btn" type="submit">${a.resetBtn}</button>${resendRow}${langs}</form>`;
  }
  $('#authcard').innerHTML = body;
  wireAuth();
}

function wireAuth() {
  const a = t().auth;
  $$('[data-al]').forEach((b) => { b.onclick = async () => { apply(await lab.setSettings({ lang: b.dataset.al })); statics(); }; });
  if ($('#aretry')) $('#aretry').onclick = async () => { $('#aretry').disabled = true; applyBoot(await lab.boot()); };
  if ($('#aguest')) $('#aguest').onclick = async () => {
    if (profile?.guest) { authOpen = false; statics(); showSettings(); return; }
    $('#aguest').disabled = true;
    applyBoot(await lab.guest());
  };
  if ($('#aswitch')) $('#aswitch').onclick = () => { authMode = authMode === 'login' ? 'register' : 'login'; renderAuth(); };
  if ($('#aforgot')) $('#aforgot').onclick = () => { authEmail = ($('#aemail')?.value || authEmail).trim(); authMode = 'forgot'; renderAuth(); };
  if ($('#aback')) $('#aback').onclick = () => { authMode = 'login'; renderAuth(); };
  $$('[data-tier]').forEach((b) => { b.onclick = () => { authTier = b.dataset.tier; $$('[data-tier]').forEach((y) => y.classList.toggle('on', y === b)); }; });
  const pw = $('#apass');
  if (pw && (authMode === 'register' || authMode === 'reset')) pw.oninput = () => { const w = $('.pwrap'); if (w) w.innerHTML = strengthHtml(pw.value); };
  const show = (msg, good) => { const e = $('#aerr'); if (e) { e.className = good ? 'good' : 'err'; e.textContent = good ? msg : errorText(msg); } };
  if ($('#aresend')) $('#aresend').onclick = async () => {
    $('#aresend').disabled = true;
    const r = await lab.resendCode(authEmail);
    $('#aresend').disabled = false;
    show(r && r.error ? r.error : a.resent, !(r && r.error));
  };
  const form = $('#authform');
  if (!form) return;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const em = () => ($('#aemail')?.value || '').trim();
    const btn = form.querySelector('button[type=submit]');
    if (btn) btn.disabled = true;
    try {
      if (authMode === 'login') {
        authEmail = em();
        const r = await lab.signIn(authEmail, $('#apass').value);
        if (r.verify) { authMode = 'verify'; renderAuth(); show(a.verifyNeeded, true); return; }
        if (r.error) return show(r.error);
        return enterApp(r);
      }
      if (authMode === 'register') {
        authEmail = em();
        const r = await lab.signUp(authEmail, $('#apass').value, $('#anick').value.trim(), authTier);
        if (r.verify) { authMode = 'verify'; renderAuth(); show(a.codeSent, true); return; }
        if (r.created) { authMode = 'login'; renderAuth(); show(a.createdOffline, true); return; }
        if (r.error) return show(r.error);
        return enterApp(r);
      }
      if (authMode === 'verify') {
        const r = await lab.verifyEmail(authEmail, $('#acode').value.trim());
        if (r.error) return show(r.error);
        return enterApp(r);
      }
      if (authMode === 'forgot') {
        authEmail = em();
        const r = await lab.recover(authEmail);
        if (r && r.error) return show(r.error);
        authMode = 'reset'; renderAuth(); show(a.codeSent, true); return;
      }
      if (authMode === 'reset') {
        const r = await lab.resetPassword(authEmail, $('#acode').value.trim(), $('#apass').value);
        if (r.error) return show(r.error);
        return enterApp(r);
      }
    } finally { if (btn) btn.disabled = false; }
  };
}
$('#syncitem').onclick = async () => { if (syncState === 'syncing') return; setSync('syncing'); const r = await lab.sync(); setSync(r && r.sync ? r.sync : 'synced'); };
lab.onSync((s) => setSync(s));
// Draws the same screen again with new data: the scroll position and the cursor in the search field stay.
function redraw(show) {
  const top = $('#page').scrollTop, s = $('#search');
  const cursor = s && document.activeElement === s ? [s.selectionStart, s.selectionEnd] : null;
  show();
  $('#page').scrollTop = top;
  if (cursor) { $('#search').focus({ preventScroll: true }); $('#search').setSelectionRange(...cursor); }
}
lab.onRefresh((data) => {
  if (!profile || !data) return;
  apply(data);
  if (view === 'learn') redraw(showLearn);
  else if (view === 'path' && currentPath) redraw(() => showPath(currentPath.id));
  else if (view === 'profile') redraw(showProfile);
  else if (view === 'stats') redraw(showStats);
});
LabPane.onState((st) => {
  if (view === 'learn' && profile && !authOpen && LabPane.waiting() !== labCard) redraw(showLearn);
  $('#labbadge').hidden = st.phase === 'idle' || (st.preparing && st.phase !== 'building');
  $('#labbadge .navtext').textContent = $('#labbadge').title = st.phase === 'running' ? t().labRunning : t().labPreparing;
  const next = st.phase === 'running' ? st.session.targetIp : null;
  const nextSoc = st.phase === 'running' ? st.session.socIp || null : null;
  if (next !== ip || nextSoc !== socIp || !!st.socBusy !== socBusy) {
    ip = next; socIp = nextSoc; socBusy = !!st.socBusy;
    if (view === 'room' && profile) roomPane();
  }
});

lab.boot().then(applyBoot);
})();
