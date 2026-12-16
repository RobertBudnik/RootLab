// Interfejs: logowanie, ścieżki, pokoje, ranking, profil, ustawienia. Treść i postępy trzyma proces główny.
(() => {
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let profile = null, paths = [], unlockShare = 0.8, currentPath = null, settings = { lang: 'pl', theme: 'system', sessionHours: 2 }, version = '';
let badgeDefs = [];
let view = 'learn', roomId = null, ip = null, socIp = null, socBusy = false, registering = true, tier = 'basic';
let filter = { q: '', mode: 'all' };
let openSections = new Set();
window.T = () => I18N[settings.lang] || I18N.pl;
const t = () => window.T();
const errorText = (code) => t().errors[code] || code;

// Pokój może być w kilku ścieżkach: lista bez powtórzeń.
const rooms = () => [...new Map(paths.flatMap((p) => p.rooms).map((r) => [r.id, r])).values()];
const pathOf = (id) => (currentPath?.rooms.some((r) => r.id === id) ? currentPath : paths.find((p) => p.rooms.some((r) => r.id === id)));
const solved = (id) => profile.solved.includes(id);
const done = (tasks) => tasks.filter((x) => solved(x.id)).length;
const pct = (n, all) => (all ? Math.round((n / all) * 100) : 0);
const bar = (n, all) => `<div class="bar"><i data-w="${pct(n, all)}"></i></div>`;
// Szerokość paska ustawiana z JS.
// Ścieżka zablokowana, dopóki nie ma określonej części zadań ze ścieżki wymaganej.
// Kolor i ikona każdej ścieżki: łatwiej się odnaleźć na mapie i w pokoju.
const LOOK = { podstawy: ['#a3ea2a', '🧱'], pentester: ['#ff6b6b', '⚔️'], soc: ['#4cc9f0', '🛡️'], forensics: ['#b794f6', '🔍'] };
const look = (p) => LOOK[p?.id] || ['#a3ea2a', '📘'];
const pc = (p) => `style="--pc:${look(p)[0]}"`;

const locked = (p) => {
  const req = p.requires && paths.find((y) => y.id === p.requires);
  if (!req || profile.skipped?.includes(req.id)) return null;
  const tasks = req.rooms.flatMap((r) => r.tasks);
  return done(tasks) / Math.max(1, tasks.length) < unlockShare ? req : null;
};
const paint = () => $$('.bar i[data-w]').forEach((i) => { i.style.width = `${i.dataset.w}%`; });

// Okienko w rogu: nowa odznaka.
function badgeToast(id) {
  const b = badgeDefs.find((d) => d.id === id);
  if (!b) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span class="ticon">${b.icon}</span><span><span class="small mut">${t().newBadge}</span><b>${esc(b.name)}</b><span class="small">${esc(b.desc)}</span></span>`;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('out'), 4200);
  setTimeout(() => el.remove(), 4800);
}

function badgesPanel() {
  const x = t(), got = new Set(profile.badges);
  return `<div class="panel badges"><div class="modhead"><h2>${x.badgesTitle}</h2><span class="sp"></span><span class="mut small">${got.size}/${badgeDefs.length}</span></div>
    <div class="bgrid">${badgeDefs.map((b) => `<div class="badge ${got.has(b.id) ? 'on' : ''}" title="${esc(b.desc)}">
      <span class="bicon">${got.has(b.id) ? b.icon : '🔒'}</span><b>${esc(b.name)}</b><span class="mut small">${esc(b.desc)}</span></div>`).join('')}</div></div>`;
}

function apply(data) {
  const before = profile && data.profile && profile.name === data.profile.name ? profile.badges : null;
  profile = data.profile; paths = data.paths;
  if (data.badgeDefs) badgeDefs = data.badgeDefs;
  if (before) profile?.badges.filter((id) => !before.includes(id)).forEach((id, i) => setTimeout(() => badgeToast(id), i * 900));
  if (data.unlockShare) unlockShare = data.unlockShare;
  if (currentPath) currentPath = paths.find((p) => p.id === currentPath.id) || null;
  if (data.settings) {
    settings = data.settings;
    LabPane.setFont(settings.termFont);
    lab.zoom(settings.textScale / 100);
    document.documentElement.dataset.contrast = settings.contrast ? 'on' : '';
  }
  if (data.version) version = data.version;
}

// Napisy elementów zapisanych na stałe w index.html.
function statics() {
  const x = t();
  document.documentElement.lang = settings.lang;
  $$('[data-t]').forEach((el) => { el.textContent = x[el.dataset.t]; });
  $('#apass').placeholder = x.passHint;
  $('#perks').innerHTML = x.perks.map((p) => `<li>${esc(p)}</li>`).join('');
  $('#ppreview').innerHTML = paths.map((p) => `<span class="pp" ${pc(p)}><span class="picon">${look(p)[1]}</span><span><b>${esc(p.title)}</b>
    <span class="mut small">${p.career ? esc(x.careers[p.career]) : x.rooms(p.rooms.length)}</span></span></span>`).join('');
  const all = rooms().flatMap((r) => r.tasks);
  $('#counts').textContent = x.counts(paths.length, all.length);
  $$('[data-tier]').forEach((b) => { b.textContent = x.tierPick[b.dataset.tier]; });
  $$('[data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === settings.lang));
  $$('#top nav button').forEach((b) => { b.textContent = x.nav[b.dataset.view]; });
  $('#atitle').textContent = registering ? x.register : x.login;
  $('#asubmit').textContent = registering ? x.startLearning : x.signIn;
  $('#aswitch').textContent = registering ? x.haveAccount : x.noAccount;
  $('#atier').hidden = !registering;
  LabPane.render();
}

function shell() {
  $('#auth').hidden = !!profile;
  $('#app').hidden = !profile;
  if (!profile) { LabPane.show(false); return; }
  themeIcon();
  $('#cstreak').textContent = `🔥 ${t().days(profile.streak)}`;
  $('#cxp').textContent = `⭐ ${profile.xp} XP`;
  $('#avatar').textContent = profile.name[0].toUpperCase();
  const tab = view === 'path' || view === 'room' ? 'learn' : view;
  $$('#top nav button').forEach((b) => b.classList.toggle('on', b.dataset.view === tab));
  $('#page').hidden = view === 'room';
  $('#room').hidden = view !== 'room';
  paint();
}

function page(name, html) {
  flushNote();
  view = name;
  $('#page').innerHTML = html;
  $('#page').scrollTop = 0;
  $$('#page [data-room]').forEach((b) => { b.onclick = () => openRoom(b.dataset.room); });
  $$('#page [data-path]').forEach((b) => { b.onclick = () => showPath(b.dataset.path); });
  LabPane.show(false); shell();
}

const note = () => (settings.lang === 'pl' ? '' : `<p class="mut small">${esc(t().polishOnly)}</p>`);

// Pokój ostatnio ruszany, a gdy go brak, pierwszy niedokończony w otwartych ścieżkach na poziomie gracza.
function nextRoom() {
  const unfinished = (r) => done(r.tasks) < r.tasks.length;
  const last = rooms().find((r) => r.tasks.some((x) => x.id === profile.last));
  if (last && unfinished(last)) return last;
  const open = paths.filter((p) => !locked(p));
  return open.filter((p) => p.tier === profile.tier).flatMap((p) => p.rooms).find(unfinished) || open.flatMap((p) => p.rooms).find(unfinished);
}

// Węzeł mapy drogi: ścieżka z zawodem, postępem, blokadą i znacznikiem „tu jesteś”.
function pathNode(p, here) {
  const x = t(), tasks = p.rooms.flatMap((r) => r.tasks), n = done(tasks), lock = locked(p);
  const soon = p.modules.flatMap((m) => m.rooms).filter((r) => r.soon).length;
  return `<button class="pathcard node ${lock ? 'locked' : ''} ${here ? 'here' : ''}" data-path="${p.id}" ${pc(p)}>
    <span class="top"><span class="picon">${look(p)[1]}</span><span class="chip tint">${x.tiers[p.tier]}</span>${here ? `<span class="chip hereflag">📍 ${x.youAreHere}</span>` : ''}<span class="sp"></span>
      <span class="mut small">${x.rooms(p.rooms.length)}${soon ? ` · ${x.soonCount(soon)}` : ''}</span></span>
    ${p.career ? `<span class="career">${x.career}: <b>${x.careers[p.career]}</b></span>` : ''}
    <b class="ptitle">${esc(p.title)}</b><span class="mut">${esc(p.desc)}</span><span class="sp"></span>
    ${lock ? `<span class="lockline"><span class="chip">🔒 ${esc(x.lockShort(lock.title))}</span><span class="small mut">${x.lockOrTest}</span></span>`
      : `<span class="small ${n === tasks.length ? 'accent' : 'mut'}">${n === tasks.length ? x.pathDone : n ? x.pathActive : x.pathNew} · ${pct(n, tasks.length)}%</span>`}${bar(n, tasks.length)}</button>`;
}

// Cztery kafelki pod „następnym krokiem”: ranga, XP do kolejnej, seria, ukończone pokoje.
function quickStats() {
  const x = t(), all = rooms(), fin = all.filter((r) => done(r.tasks) === r.tasks.length).length;
  const toNext = profile.next ? profile.next.xp - profile.xp : 0;
  return `<div class="qstats">
    <div><span class="qi">🎖️</span><span><b>${esc(x.ranks[profile.rank])}</b><span class="mut small">${profile.next ? x.toRank(x.ranks[profile.next.rank], toNext) : x.maxRank}</span></span></div>
    <div><span class="qi">⭐</span><span><b class="xptext">${profile.xp} XP</b><span class="mut small">${x.xpTotal}</span></span></div>
    <div><span class="qi">🔥</span><span><b class="seriatext">${x.days(profile.streak)}</b><span class="mut small">${x.streakLabel}</span></span></div>
    <div><span class="qi">🏁</span><span><b>${fin}/${all.length}</b><span class="mut small">${x.roomsDone}</span></span></div></div>`;
}

// Szukanie bez polskich znaków i wielkości liter: „łamanie” znajdzie „lamanie”.
const fold = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
const roomText = (r) => fold([r.title, ...r.sections.map((s) => s.title), ...r.tasks.map((q) => q.question), pathOf(r.id)?.title || '', profile.notes?.[r.id]?.text || ''].join(' '));

function searchResults() {
  const x = t(), q = fold(filter.q.trim());
  const list = rooms().filter((r) => {
    const n = done(r.tasks), all = r.tasks.length;
    if (filter.mode === 'todo' && n === all) return false;
    if (filter.mode === 'done' && n < all) return false;
    if (filter.mode === 'notes' && !profile.notes?.[r.id]) return false;
    return !q || q.split(/\s+/).every((w) => roomText(r).includes(w));
  });
  if (!list.length) return `<p class="mut">${x.searchNone}</p>`;
  return `<div class="list">${list.map((r) => {
    const p = pathOf(r.id), lock = locked(p), n = done(r.tasks), ok = n === r.tasks.length;
    return `<button class="roomrow" data-room="${r.id}" ${lock ? 'disabled' : ''} ${pc(p)}>
      <span class="num ${ok ? 'ok' : ''}">${ok ? '✓' : look(p)[1]}</span>
      <span class="grow"><b>${esc(r.title)}${r.machine === 'soc' ? ' <span class="chip">🛡️ SOC</span>' : ''}</b>
        <span class="mut small">${esc(p.title)} · ${x.roomMeta(r.minutes, n, r.tasks.length)}${lock ? ` · 🔒 ${esc(x.lockShort(lock.title))}` : ''}</span></span>
      <span class="progress">${bar(n, r.tasks.length)}</span></button>`;
  }).join('')}</div>`;
}

// Wyniki odświeżane bez przerysowania strony, żeby pole wyszukiwania nie traciło kursora.
function refreshSearch() {
  const active = filter.q.trim() || filter.mode !== 'all';
  $('#results').innerHTML = active ? searchResults() : '';
  $('#results').hidden = !active;
  $('#roadmapblock').hidden = !!active;
  $$('#results [data-room]').forEach((b) => { b.onclick = () => openRoom(b.dataset.room); });
  $$('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === filter.mode));
  paint();
}

function showLearn() {
  currentPath = null;
  const x = t(), next = nextRoom();
  const here = next && (paths.filter((p) => !locked(p) && p.rooms.some((r) => r.id === next.id)).find((p) => p.tier === profile.tier) || paths.find((p) => !locked(p) && p.rooms.some((r) => r.id === next.id)));
  const [root, ...branches] = paths;
  page('learn', `
    ${next ? (() => {
      const np = pathOf(next.id), d = done(next.tasks);
      return `<div class="panel resume hero" ${pc(np)}><span class="bigicon">${look(np)[1]}</span><div>
        <div class="tinttext small strong">${d ? x.resume : x.startRoom} · ${esc(np.title)}</div>
        <h2>${esc(next.title)}</h2><span class="mut small">${x.roomMeta(next.minutes, d, next.tasks.length)}</span>${bar(d, next.tasks.length)}</div>
        <button class="btn big" data-room="${next.id}">${d ? x.continue : x.go} →</button></div>`;
    })() : `<div class="panel">${x.allDone}</div>`}
    ${quickStats()}
    <div class="searchbar"><input class="fi" id="search" type="search" placeholder="${x.searchPh}" value="${esc(filter.q)}" autocomplete="off" spellcheck="false">
      <div class="seg">${['all', 'todo', 'done', 'notes'].map((m) => `<button type="button" data-mode="${m}">${x.modes[m]}</button>`).join('')}</div></div>
    <p class="mut small keyhint">${x.keysHint}</p>
    <div id="results" hidden></div>
    <div id="roadmapblock"><div class="listhead"><h1>${x.roadmap}</h1></div><p class="mut">${x.roadmapSub}</p>
    ${note()}
    <div class="roadmap"><div class="rm-root">${pathNode(root, here === root)}</div>
      <div class="rm-links" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="rm-branches">${branches.map((p) => pathNode(p, here === p)).join('')}</div></div></div>`);
  $('#search').oninput = (e) => { filter.q = e.target.value; refreshSearch(); };
  $$('[data-mode]').forEach((b) => { b.onclick = () => { filter.mode = b.dataset.mode; refreshSearch(); }; });
  refreshSearch();
}

function showPath(id) {
  const x = t(), p = paths.find((y) => y.id === id), lock = locked(p);
  currentPath = p;
  const tasks = p.rooms.flatMap((r) => r.tasks), n = done(tasks);
  let num = 0;
  const upNext = lock ? null : p.rooms.find((r) => done(r.tasks) < r.tasks.length);
  page('path', `<button class="link" id="back">← ${x.roadmap}</button>
    <div class="pathhero panel" ${pc(p)}><span class="bigicon">${look(p)[1]}</span><div class="grow">
      ${p.career ? `<span class="career">${x.career}: <b>${x.careers[p.career]}</b></span>` : ''}
      <h1>${esc(p.title)}</h1><p class="mut">${esc(p.desc)}</p>
      <span class="small mut">${x.done(pct(n, tasks.length))}</span>${bar(n, tasks.length)}
      ${lock ? `<p class="warn">🔒 ${esc(x.lockedBy(Math.round(unlockShare * 100), lock.title))}</p><p>${esc(x.testOffer)} <button class="btn" id="placement">${x.testStart}</button></p>` : ''}</div>
      <div class="skills"><h3>${x.skillsTitle}</h3><ul>${p.skills.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div></div>
    ${p.modules.map((m, mi) => {
      const real = m.rooms.filter((r) => !r.soon), mt = real.flatMap((r) => r.tasks), md = done(mt);
      return `<section class="module"><div class="modhead"><span class="mut small">${x.module} ${mi + 1}</span><h2>${esc(m.title)}</h2><span class="sp"></span>
        ${mt.length ? `<span class="small ${md === mt.length ? 'accent' : 'mut'}">${md}/${mt.length}</span>` : ''}</div>
      <div class="list">${m.rooms.map((r) => {
        num++;
        if (r.soon) return `<div class="roomrow soon"><span class="num">${num}</span><span class="grow"><b>${esc(r.title)}</b><span class="mut small">${x.soonTag}</span></span></div>`;
        const ok = done(r.tasks) === r.tasks.length;
        const nx = upNext && r.id === upNext.id;
        return `<button class="roomrow ${nx ? 'upnext' : ''}" data-room="${r.id}" ${lock ? 'disabled' : ''} ${pc(p)}>
          <span class="num ${ok ? 'ok' : ''}">${ok ? '✓' : num}</span>
          <span class="grow"><b>${esc(r.title)}${nx ? ` <span class="chip hereflag">${x.upNext}</span>` : ''}${r.machine === 'soc' ? ' <span class="chip">🛡️ SOC</span>' : ''}</b><span class="mut small">${x.roomMeta(r.minutes, done(r.tasks), r.tasks.length)}</span></span>
          <span class="progress">${bar(done(r.tasks), r.tasks.length)}</span></button>`;
      }).join('')}</div></section>`;
    }).join('')}`);
  $('#back').onclick = showLearn;
  if ($('#placement')) $('#placement').onclick = () => showPlacement(p.id);
}

// Test z Podstaw: 8 pytań zamkniętych, wynik sprawdza proces główny.
async function showPlacement(backTo) {
  const x = t(), qs = await lab.placement();
  page('placement', `<button class="link" id="back">← ${x.roadmap}</button>
    <div class="panel"><h1>${x.testTitle}</h1><p class="mut">${x.testIntro}</p>
    <form id="ptest">${qs.map((q, n) => `<fieldset class="pq"><legend><b>${n + 1}. ${esc(q.text)}</b></legend>
      ${q.options.map((o) => `<label><input type="radio" name="q${q.i}" value="${esc(o)}" required> ${esc(o)}</label>`).join('')}</fieldset>`).join('')}
      <button class="btn big">${x.check}</button></form><div id="presult"></div></div>`);
  $('#back').onclick = showLearn;
  $('#ptest').onsubmit = async (e) => {
    e.preventDefault();
    const answers = Object.fromEntries(qs.map((q) => [q.i, new FormData(e.target).get(`q${q.i}`)]));
    const res = await lab.placementSubmit(answers);
    apply(res);
    $('#presult').innerHTML = res.passed
      ? `<p class="good">${esc(x.testPassed(res.score, res.total))}</p><button class="btn" id="pgo">${x.continue}</button>`
      : `<p class="err">${esc(x.testFailed(res.score, res.total, res.pass))}</p><button class="ghost" id="pagain">${x.testAgain}</button>`;
    $('#ptest').hidden = true;
    if ($('#pgo')) $('#pgo').onclick = () => showPath(backTo);
    if ($('#pagain')) $('#pagain').onclick = () => showPlacement(backTo);
  };
}

function question(q, n, fill) {
  const x = t(), ok = solved(q.id);
  return `<div class="q ${ok ? 'solved' : ''}" data-task="${q.id}">
    <div class="qtext">${n}. ${fill(esc(q.question))} <span class="mut small">${q.xp} XP</span></div>
    ${ok ? `<div class="good">${x.solved}</div>` : `<form><input class="fi" placeholder="${x.yourAnswer}" autocomplete="off" spellcheck="false">
      <button class="btn">${x.check}</button>${q.hint ? '' : `<button type="button" class="ghost hintbtn" title="${x.hintTitle}">${x.hint}</button>`}</form>
    ${q.hint ? `<div class="hint">💡 ${fill(esc(q.hint))}</div>` : ''}<div class="err"></div>`}
  </div>`;
}

// Pokoje SOC potrzebują trzeciej maszyny: przycisk, a przy pierwszym razie informacja o budowie.
function socNote(r) {
  if (r.machine !== 'soc') return '';
  const x = t();
  if (!ip) return `<div class="panel socnote"><p>${x.socNeedLab}</p></div>`;
  if (socIp) return `<div class="panel socnote"><p>${x.socOn} <code>${esc(socIp)}</code></p></div>`;
  if (socBusy) return `<div class="panel socnote"><p>⏳ ${x.socBuilding}</p></div>`;
  return `<div class="panel socnote"><p>${x.socIntro}</p><button class="btn" id="socstart">${x.socStart}</button></div>`;
}

// Notatki: zapis chwilę po ostatnim naciśnięciu klawisza, a od razu przy wyjściu z pokoju.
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
  return `<section class="panel notes"><div class="noteshead"><b>📝 ${x.notesTitle}</b><span class="mut small" id="notestate">${n ? x.noteSaved(new Date(n.at).toLocaleString(settings.lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) : x.notesEmpty}</span></div>
    <textarea class="fi" id="notetext" spellcheck="false" maxlength="20000" placeholder="${esc(x.notesPh)}">${esc(n?.text || '')}</textarea></section>`;
}

function roomPane() {
  const x = t(), r = rooms().find((y) => y.id === roomId), p = pathOf(roomId);
  const fill = (s) => s.replaceAll('{IP}', ip || x.targetPlaceholder).replaceAll('{SOC}', socIp || x.socPlaceholder);
  // Zachowaj wpisany tekst i komunikaty przy przerysowaniu.
  const typed = {}, errors = {};
  $$('#roompane [data-task]').forEach((c) => {
    const input = c.querySelector('input');
    if (input) { typed[c.dataset.task] = input.value; errors[c.dataset.task] = c.querySelector('.err').textContent; }
  });
  const scroll = $('#roompane').scrollTop;
  const ta = $('#notetext'), keep = ta && ta.dataset.room === roomId
    ? { text: ta.value, focus: document.activeElement === ta, a: ta.selectionStart, b: ta.selectionEnd, state: $('#notestate').textContent } : null;

  $('#roomhead').innerHTML = `<div class="grow"><div class="crumbs"><button class="link" id="back">${x.paths}</button> › <button class="link" id="backpath">${esc(p.title)}</button></div>
      <h2>${esc(r.title)}</h2></div>
    <div class="progress"><span class="mut small">${x.done(pct(done(r.tasks), r.tasks.length))}</span>${bar(done(r.tasks), r.tasks.length)}</div>
    <span class="chip tint" ${pc(p)}>${look(p)[1]} ${esc(p.title)}</span>`;

  let n = 0;
  $('#roompane').innerHTML = note() + socNote(r) + r.sections.map((s, i) => {
    const all = done(s.tasks) === s.tasks.length, open = openSections.has(i);
    const body = s.tasks.map((q) => question(q, ++n, fill)).join('');
    return `<section class="acc ${open ? 'open' : ''}"><button class="acchead" data-section="${i}" aria-expanded="${open}">
      <b>${x.task} ${i + 1} · ${esc(s.title)}</b><span class="${all ? 'accent' : 'mut'} small">${all ? `${x.taskDone} ` : `${done(s.tasks)}/${s.tasks.length} `}${open ? '⌃' : '⌄'}</span></button>
      <div class="accbody" ${open ? '' : 'hidden'}><div class="theory">${fill(s.text)}</div>${body}</div></section>`;
  }).join('') + notesPanel(r) + (done(r.tasks) === r.tasks.length ? finished(r) : '');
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
  $('#roompane').scrollTop = scroll;

  $('#back').onclick = showLearn;
  $('#backpath').onclick = () => showPath(p.id);
  if ($('#backpath2')) $('#backpath2').onclick = () => showPath(p.id);
  const nextBtn = $('#nextroom');
  if (nextBtn) nextBtn.onclick = () => openRoom(nextBtn.dataset.next);
  $$('#roompane [data-section]').forEach((b) => { b.onclick = () => {
    const i = Number(b.dataset.section);
    if (!openSections.delete(i)) openSections.add(i);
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
        box.classList.add('pop');
        const f = document.createElement('span'); f.className = 'xpfloat'; f.textContent = `+${gained} XP`; box.appendChild(f);
        setTimeout(() => f.remove(), 1600);
      }
    };
    const hb = card.querySelector('.hintbtn');
    if (hb) hb.onclick = async () => { apply(await lab.hint(id)); roomPane(); paint(); };
  });
  paint();
}

// Koniec pokoju: zdobyte XP, podpowiedzi i jeden wyraźny przycisk dalej.
function finished(r) {
  const x = t(), all = rooms(), p = pathOf(r.id);
  const inPath = p.rooms.slice(p.rooms.findIndex((y) => y.id === r.id) + 1).find((y) => done(y.tasks) < y.tasks.length);
  const next = inPath || all.find((y) => done(y.tasks) < y.tasks.length && !locked(pathOf(y.id)));
  const xp = r.tasks.reduce((s, q) => s + (profile.solvedXp?.[q.id] || 0), 0);
  const hints = r.tasks.filter((q) => profile.hints.includes(q.id)).length;
  return `<div class="panel finished celebrate" ${pc(p)}><div class="burst" aria-hidden="true">${['🎉', '✨', '⭐', '🚩', '✨', '🎉'].map((c, i) => `<i style="--i:${i}">${c}</i>`).join('')}</div>
    <div class="grow"><b class="ftitle">${x.roomFinished}</b>
      <div class="fstats"><span><b class="xptext">+${xp} XP</b> ${x.earned}</span><span><b>${r.tasks.length}</b> ${x.tasksWord}</span><span><b>${hints}</b> ${x.hintsWord}</span></div></div>
    ${next ? `<button class="btn big" id="nextroom" data-next="${next.id}">${esc(x.next(next.title))}</button>` : `<button class="btn big" id="backpath2">${x.paths}</button>`}</div>`;
}

function openRoom(id) {
  flushNote();
  view = 'room'; roomId = id;
  const r = rooms().find((y) => y.id === id);
  const first = r.sections.findIndex((s) => done(s.tasks) < s.tasks.length);
  openSections = new Set([Math.max(0, first)]);
  $('#roompane').innerHTML = '';
  shell(); roomPane();
  $('#roompane').scrollTop = 0;
  LabPane.show(true);
}

function progressCard(compact) {
  const x = t();
  const span = profile.next ? profile.next.xp - profile.rankXp : 1;
  const into = profile.next ? profile.xp - profile.rankXp : 1;
  return `<div class="panel">${compact ? '' : `<h1>${esc(profile.name)}</h1><p class="mut">${x.rankLine(x.ranks[profile.rank], profile.xp)}</p>${bar(into, span)}
    <p class="mut small">${profile.next ? x.toRank(x.ranks[profile.next.rank], profile.next.xp - profile.xp) : x.topRank}</p>`}
    <div class="streakbox"><b class="seriatext">${x.streak(x.days(profile.streak))}</b>
      <div class="week">${x.weekDays.map((d, i) => `<span class="${profile.week[i] ? 'on' : ''}">${d}</span>`).join('')}</div>
      <span class="mut small">${x.dayOff}</span></div>
    <h3>${x.paths}</h3>${paths.map((p) => {
      const tasks = p.rooms.flatMap((r) => r.tasks), n = done(tasks);
      return `<div class="mut small">${esc(p.title)} · ${pct(n, tasks.length)}%</div>${bar(n, tasks.length)}`;
    }).join('')}</div>`;
}

// Podium (gdy są co najmniej 3 osoby) i lista pozostałych wierszy.
function board(rows) {
  const x = t(), medal = ['🥇', '🥈', '🥉'], podium = rows.length >= 3 && rows[0].pos === 1;
  const row = (u) => `<div class="rankrow ${u.me ? 'me' : ''}"><b class="mut">${u.pos}</b><span class="bigavatar xs">${esc(u.name[0].toUpperCase())}</span><b class="grow">${esc(u.name)}</b>
    <span class="mut small">${esc(x.ranks[u.rank])}</span><b class="xptext">${u.xp} XP</b></div>`;
  return `${podium ? `<div class="podium">${rows.slice(0, 3).map((u, i) => `<div class="pod p${i + 1} ${u.me ? 'me' : ''}"><span class="medal">${medal[i]}</span>
      <span class="bigavatar sm">${esc(u.name[0].toUpperCase())}</span><b>${esc(u.name)}</b><span class="mut small">${esc(x.ranks[u.rank])}</span><b class="xptext">${u.xp} XP</b></div>`).join('')}</div>` : ''}
    <div class="list">${rows.slice(podium ? 3 : 0).map((u) => (u.gap ? '<div class="rankgap">⋯</div>' : '') + row(u)).join('')}</div>`;
}

// Komunikat pod tabelą: ile brakuje do osoby wyżej.
function gapMsg(rows) {
  const x = t(), mine = rows.findIndex((u) => u.me), above = rows[mine - 1];
  if (mine < 0) return '';
  const gap = above ? above.xp - rows[mine].xp : 0;
  return above ? esc(gap ? x.rankGap(above.pos, above.name, gap) : x.rankTie(above.name)) : x.rankLead;
}

async function showRank() {
  const x = t(), { local, global: g } = await lab.leaderboard();
  const climb = `<div class="two gap">${progressCard()}<div class="panel"><h2>${x.climbTitle}</h2><ul class="tips">${x.climbTips.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div></div>`;
  const localPanel = (note = '') => `<div class="panel"><h1>${g.joined && !g.error ? x.rankLocalTitle : x.rankTitle}</h1><p class="mut">${x.rankSub}</p>${note}
    ${board(local)}<p class="rankmsg">${gapMsg(local)}</p></div>`;

  if (g.joined && !g.error) {
    const inTop = g.rows.some((u) => u.me);
    const rows = inTop || !g.me ? g.rows : [...g.rows, { ...g.me, gap: true }];
    const share = g.me && g.total ? Math.max(1, Math.ceil((g.me.pos / g.total) * 100)) : null;
    const where = !g.me ? x.globalSyncing : inTop ? x.globalTop10(g.me.pos, g.total) : x.globalWhere(g.me.pos, g.total, share);
    page('rank', `<div class="panel"><div class="row globalhead"><h1 class="grow">${x.globalTitle}</h1><button class="ghost small" id="globalleave">${x.globalLeave}</button></div>
        <p class="mut">${x.globalSub(g.total)}</p>${board(rows)}
        <p class="rankmsg">${esc(where)}</p>${inTop ? `<p class="mut small">${gapMsg(rows)}</p>` : ''}</div>
      ${local.length > 1 ? localPanel() : ''}${climb}`);
    $('#globalleave').onclick = async () => {
      if (!confirm(x.globalLeaveAsk)) return;
      const r = await lab.joinGlobal(false);
      if (r.error) alert(x.globalErr(r.error));
      showRank();
    };
    return;
  }

  const join = g.configured && !g.joined ? `<div class="panel globaljoin"><h2>${x.globalTitle}</h2><p>${x.globalJoinText}</p>
      <button class="btn" id="globaljoin">${x.globalJoin}</button><span class="mut small" id="globaljoinerr"></span></div>` : '';
  const note = g.error ? `<p class="warnline">${esc(x.globalOffline(g.error))}</p>` : '';
  page('rank', `${join}${localPanel(note)}${climb}`);
  const btn = $('#globaljoin');
  if (btn) btn.onclick = async () => {
    btn.disabled = true; btn.textContent = x.globalJoining;
    const r = await lab.joinGlobal(true);
    if (r.error) { btn.disabled = false; btn.textContent = x.globalJoin; $('#globaljoinerr').textContent = x.globalErr(r.error); return; }
    showRank();
  };
}

// Statystyki: czas, skuteczność, wykres XP (SVG) i historia.
function statsPanel() {
  const x = t(), s = profile.stats, max = Math.max(10, ...s.chart.map((d) => d.xp));
  const bars = s.chart.map((d, i) => {
    const h = Math.round((d.xp / max) * 100);
    return `<rect x="${i * 10 + 1}" y="${110 - h}" width="8" height="${Math.max(h, 1)}" rx="2" class="${d.xp ? 'on' : ''}"><title>${d.day}: ${d.xp} XP</title></rect>`;
  }).join('');
  const task = (id) => rooms().flatMap((r) => r.tasks).find((q) => q.id === id);
  const date = (at) => new Date(at).toLocaleDateString(settings.lang, { day: 'numeric', month: 'short' });
  return `<div class="panel stats"><h2>${x.stats}</h2>
    <div class="tiles">
      <div><span class="mut small">${x.activeTime} · ${x.today}</span><b>${x.dur(s.time.today)}</b></div>
      <div><span class="mut small">${x.last7}</span><b>${x.dur(s.time.week)}</b></div>
      <div><span class="mut small">${x.total}</span><b>${x.dur(s.time.total)}</b></div>
      <div><span class="mut small">${x.noHint}</span><b>${s.noHint.all ? pct(s.noHint.full, s.noHint.all) : 0}%</b><span class="mut small">${x.noHintOf(s.noHint.full, s.noHint.all)}</span></div>
    </div>
    <p class="mut small">${x.idleNote}</p>
    <h3>${x.xp30}</h3><svg class="chart" viewBox="0 0 300 112" preserveAspectRatio="none" role="img" aria-label="${x.xp30}">${bars}</svg>
    <h3>${x.history}</h3>${s.history.length ? `<div class="list">${s.history.slice(0, 12).map((h) => {
      const r = rooms().find((y) => y.id === h.room);
      return `<button class="histrow" data-room="${h.room}"><span class="mut small">${date(h.at)}</span><span class="grow"><b>${esc(r.title)}</b><span class="mut small">${esc(task(h.id)?.question || '')}</span></span><b class="xptext">+${h.xp} XP</b></button>`;
    }).join('')}</div>` : `<p class="mut">${x.noHistory}</p>`}</div>`;
}

function profileHero() {
  const x = t(), span = profile.next ? profile.next.xp - profile.rankXp : 1, into = profile.next ? profile.xp - profile.rankXp : 1;
  return `<div class="panel phero"><span class="bigavatar">${esc(profile.name[0].toUpperCase())}</span><div class="grow">
    <h1>${esc(profile.name)}</h1><span class="mut">${esc(x.rankLine(x.ranks[profile.rank], profile.xp))}</span>${bar(into, span)}
    <span class="mut small">${profile.next ? esc(x.toRank(x.ranks[profile.next.rank], profile.next.xp - profile.xp)) : x.topRank}</span></div>
    <div class="pnums"><div><b class="seriatext">${profile.streak}</b><span class="mut small">${x.streakLabel}</span></div>
      <div><b>${profile.solved.length}</b><span class="mut small">${x.tasksWord}</span></div>
      <div><b>${profile.badges.length}</b><span class="mut small">${x.badgesWord}</span></div></div></div>`;
}

// Wszystkie notatki konta, od najnowszej; kliknięcie otwiera pokój.
function notesList() {
  const x = t(), list = Object.entries(profile.notes || {}).map(([id, n]) => [rooms().find((r) => r.id === id), n]).filter(([r]) => r).sort((a, b) => b[1].at - a[1].at);
  if (!list.length) return '';
  return `<div class="panel"><h2>📝 ${x.notesTitle}</h2><div class="list">${list.map(([r, n]) => `<button class="roomrow" data-room="${r.id}" ${pc(pathOf(r.id))}>
    <span class="num">${look(pathOf(r.id))[1]}</span><span class="grow"><b>${esc(r.title)}</b><span class="mut small notesnip">${esc(n.text.trim().split('\n')[0].slice(0, 140))}</span></span>
    <span class="mut small">${new Date(n.at).toLocaleDateString(settings.lang, { day: 'numeric', month: 'short' })}</span></button>`).join('')}</div></div>`;
}

function showProfile() {
  const x = t();
  page('profile', `${profileHero()}${badgesPanel()}<div class="two">${progressCard(true)}
    <div class="panel"><h2>${x.account}</h2><p class="mut">${x.solvedCount(profile.solved.length)} ${x.localOnly}</p>
      <p class="row"><button class="btn" id="export">${x.exportBtn}</button><button class="ghost" id="import">${x.importBtn}</button></p>
      <p class="mut small">${x.backupNote}</p><div class="err" id="perr"></div>
      <p><button class="ghost" id="logout">${x.logout}</button></p></div></div>${notesList()}${statsPanel()}`);
  $('#export').onclick = () => lab.exportProfile();
  $('#import').onclick = async () => {
    const res = await lab.importProfile();
    if (res.error) { $('#perr').textContent = errorText(res.error); return; }
    apply(res); showProfile();
  };
  $('#logout').onclick = async () => { apply(await lab.logout()); shell(); statics(); };
}

async function showSettings() {
  const x = t();
  const choice = (key, options, label) => `<div class="seg">${options.map(([v, l]) => `<button type="button" data-set="${key}" data-val="${v}" class="${settings[key] === v ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
  page('settings', `<div class="two">
    <div class="panel"><h1>${x.settings}</h1>
      <h3>${x.language}</h3>${choice('lang', [['pl', 'Polski'], ['en', 'English']])}
      <h3>${x.theme}</h3>${choice('theme', Object.entries(x.themes))}
      <h3>${x.textSize}</h3>${choice('textScale', [100, 115, 130].map((n) => [n, `${n}%`]))}
      <h3>${x.contrast}</h3>${choice('contrast', [[false, x.off], [true, x.on]])}
      <h3>${x.reminder}</h3>${choice('reminder', [[0, x.reminderOff], ...[19, 20, 21].map((h) => [h, `${h}:00`])])}<p class="mut small">${x.reminderHint}</p>
      <h3>${x.session}</h3>${choice('sessionHours', [1, 2, 4].map((h) => [h, x.hours(h)]))}
      <h3>${x.termFont}</h3>${choice('termFont', [11, 13, 15, 17, 20].map((n) => [n, `${n} px`]))}<p class="mut small">${x.termFontHint}</p>
      <h3>${x.disk}</h3><p class="mut" id="disk">${x.diskCounting}</p>
      <button class="ghost danger" id="removeall">${x.removeAll}</button>
      <p class="mut small">${esc(x.version(version))}</p></div>
    <div class="panel"><h2>${x.changePass}</h2>
      <form id="passform" class="stack"><input class="fi" type="password" id="oldpass" placeholder="${x.oldPass}" required>
        <input class="fi" type="password" id="newpass" placeholder="${x.newPass}" required><button class="btn">${x.changePass}</button></form>
      <div class="err" id="passerr"></div>
      <h2>${x.deleteAccount}</h2>
      <form id="delform" class="stack"><input class="fi" type="password" id="delpass" placeholder="${x.password}" required>
        <button class="ghost danger">${x.deleteAccount}</button></form>
      <div class="err" id="delerr"></div></div></div>`);
  $$('[data-set]').forEach((b) => { b.onclick = async () => {
    const raw = b.dataset.val;
    const val = raw === 'true' || raw === 'false' ? raw === 'true' : /^\d+$/.test(raw) ? Number(raw) : raw;
    apply(await lab.setSettings({ [b.dataset.set]: val }));
    statics(); showSettings();
  }; });
  $('#removeall').onclick = async () => {
    if (!confirm(t().removeAllConfirm)) return;
    await lab.removeAll(); showSettings();
  };
  $('#passform').onsubmit = async (e) => {
    e.preventDefault();
    const res = await lab.changePassword($('#oldpass').value, $('#newpass').value);
    $('#passerr').textContent = res.error ? errorText(res.error) : t().saved;
    if (!res.error) { $('#oldpass').value = ''; $('#newpass').value = ''; }
  };
  $('#delform').onsubmit = async (e) => {
    e.preventDefault();
    if (!confirm(t().deleteConfirm)) return;
    const res = await lab.deleteAccount($('#delpass').value);
    if (res.error) { $('#delerr').textContent = errorText(res.error); return; }
    apply(res); shell(); statics();
  };
  const gb = await lab.disk();
  if (view === 'settings') $('#disk').textContent = gb > 0.05 ? x.diskUsed(gb.toLocaleString(settings.lang, { maximumFractionDigits: 1 })) : x.diskNone;
}

// Samouczek przy pierwszym logowaniu nowego konta.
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
  const close = async () => { $('#tour').hidden = true; apply(await lab.onboarded()); };
  $('#tournext').onclick = () => { if (i === t().tour.length - 1) close(); else { i++; step(); } };
  $('#tourskip').onclick = close;
  step();
  $('#tour').hidden = false;
}

function enter() {
  filter = { q: '', mode: 'all' }; roomId = null;
  showLearn(); LabPane.refresh();
  if (!profile.onboarded) tour();
}

// Pasek nowej wersji. Zainstalowana aplikacja pobiera ją sama i podmienia się po ponownym
// uruchomieniu; ze źródeł albo z obrazu .dmg przycisk otwiera stronę wydania na GitHubie.
let updating = null; // wersja, która właśnie się pobiera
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
setInterval(checkUpdate, 6 * 60 * 60 * 1000); // nowe wydanie także bez restartu aplikacji

const VIEWS = { learn: showLearn, rank: showRank, profile: showProfile, settings: showSettings };

// Skróty klawiszowe. Terminal i pola tekstowe dostają klawisze same, poza Esc w wyszukiwarce.
document.addEventListener('keydown', (e) => {
  if (!profile || !$('#tour').hidden) return;
  const el = document.activeElement;
  if (el?.closest?.('.xterm, #lab')) return;
  const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  if (e.metaKey && !e.shiftKey && !e.altKey && /^[1-4]$/.test(e.key)) {
    e.preventDefault(); VIEWS[['learn', 'rank', 'profile', 'settings'][e.key - 1]](); return;
  }
  if ((e.key === '/' && !typing) || (e.metaKey && e.key.toLowerCase() === 'k')) {
    e.preventDefault();
    if (view !== 'learn') showLearn();
    $('#search').focus(); $('#search').select(); return;
  }
  if (e.key !== 'Escape') return;
  if (el?.id === 'search' && filter.q) { filter.q = ''; el.value = ''; refreshSearch(); return; }
  if (typing) { el.blur(); return; }
  if (view === 'room') { const p = pathOf(roomId); if (p) showPath(p.id); else showLearn(); }
  else if (view === 'path' || view === 'placement') showLearn();
});
$$('#top nav button').forEach((b) => { b.onclick = () => VIEWS[b.dataset.view](); });
$('#avatar').onclick = showProfile;
// Szybka zmiana motywu: przełącza na przeciwny do tego, który widać. „Jak system” zostaje w ustawieniach.
const dark = matchMedia('(prefers-color-scheme: dark)');
const themeIcon = () => {
  const b = $('#themebtn');
  b.textContent = dark.matches ? '☀️' : '🌙';
  b.title = b.ariaLabel = dark.matches ? t().toLight : t().toDark;
};
dark.addEventListener('change', themeIcon);
$('#themebtn').onclick = async () => {
  apply(await lab.setSettings({ theme: dark.matches ? 'light' : 'dark' }));
  if (view === 'settings') showSettings();
};
$('#labbadge').onclick = () => openRoom(roomId || nextRoom()?.id || rooms()[0].id);
$$('[data-tier]').forEach((b) => { b.onclick = () => {
  tier = b.dataset.tier;
  $$('[data-tier]').forEach((y) => y.classList.toggle('on', y === b));
}; });
$$('[data-lang]').forEach((b) => { b.onclick = async () => { apply(await lab.setSettings({ lang: b.dataset.lang })); statics(); }; });
$('#aswitch').onclick = () => { registering = !registering; $('#aerr').textContent = ''; statics(); };
$('#authform').onsubmit = async (e) => {
  e.preventDefault();
  const res = registering ? await lab.register($('#aname').value, $('#apass').value, tier) : await lab.login($('#aname').value, $('#apass').value);
  if (res.error) { $('#aerr').textContent = errorText(res.error); return; }
  $('#apass').value = ''; $('#aerr').textContent = '';
  apply(res); enter();
};
LabPane.onState((st) => {
  $('#labbadge').hidden = st.phase === 'idle' || (st.preparing && st.phase !== 'building');
  $('#labbadge').textContent = st.phase === 'running' ? t().labRunning : t().labPreparing;
  const next = st.phase === 'running' ? st.session.targetIp : null;
  const nextSoc = st.phase === 'running' ? st.session.socIp || null : null;
  if (next !== ip || nextSoc !== socIp || !!st.socBusy !== socBusy) {
    ip = next; socIp = nextSoc; socBusy = !!st.socBusy;
    if (view === 'room' && profile) roomPane();
  }
});

lab.user().then((data) => {
  apply(data);
  statics();
  if (profile) enter(); else shell();
  LabPane.refresh();
  checkUpdate();
});
})();
