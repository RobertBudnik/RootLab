// Interfejs: logowanie, ścieżki, pokoje, ranking, profil. Treść i postępy trzyma proces główny.
(() => {
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TIERS = { zero: 'Od zera', basic: 'Znam podstawy', adv: 'Zaawansowane' };
const DAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);
const days = (n) => `${n} ${n === 1 ? 'dzień' : 'dni'}`;

let profile = null, paths = [], view = 'learn', roomId = null, pathId = null, ip = null, filter = null;
let registering = true, tier = 'basic';
let openSections = new Set();

const rooms = () => paths.flatMap((p) => p.rooms);
const pathOf = (id) => paths.find((p) => p.rooms.some((r) => r.id === id));
const solved = (id) => profile.solved.includes(id);
const done = (tasks) => tasks.filter((t) => solved(t.id)).length;
const pct = (n, all) => (all ? Math.round((n / all) * 100) : 0);
const bar = (n, all) => `<div class="bar"><i data-w="${pct(n, all)}"></i></div>`;
// Szerokość paska ustawiana z JS.
const paint = () => $$('.bar i[data-w]').forEach((i) => { i.style.width = `${i.dataset.w}%`; });

function apply(data) { profile = data.profile; paths = data.paths; }

function shell() {
  $('#auth').hidden = !!profile;
  $('#app').hidden = !profile;
  if (!profile) { LabPane.show(false); return; }
  $('#cstreak').textContent = `🔥 ${days(profile.streak)}`;
  $('#cxp').textContent = `⭐ ${profile.xp} XP`;
  $('#avatar').textContent = profile.name[0].toUpperCase();
  const tab = view === 'path' || view === 'room' ? 'learn' : view;
  $$('#top nav button').forEach((b) => b.classList.toggle('on', b.dataset.view === tab));
  $('#page').hidden = view === 'room';
  $('#room').hidden = view !== 'room';
  paint();
}

function page(name, html) {
  view = name;
  $('#page').innerHTML = html;
  $('#page').scrollTop = 0;
  $$('#page [data-room]').forEach((b) => { b.onclick = () => openRoom(b.dataset.room); });
  $$('#page [data-path]').forEach((b) => { b.onclick = () => showPath(b.dataset.path); });
  LabPane.show(false); shell();
}

// Pokój ostatnio ruszany, a gdy go brak, pierwszy niedokończony na poziomie gracza.
function nextRoom() {
  const unfinished = (r) => done(r.tasks) < r.tasks.length;
  const last = rooms().find((r) => r.tasks.some((t) => t.id === profile.last));
  if (last && unfinished(last)) return last;
  return paths.filter((p) => p.tier === profile.tier).flatMap((p) => p.rooms).find(unfinished) || rooms().find(unfinished);
}

function showLearn() {
  const next = nextRoom();
  const list = paths.filter((p) => !filter || p.tier === filter);
  page('learn', `
    ${next ? `<div class="panel resume"><div><div class="accent small strong">${done(next.tasks) ? 'Wróć do pokoju' : 'Zacznij od pokoju'}</div>
      <h2>${esc(next.title)}</h2>${bar(done(next.tasks), next.tasks.length)}</div>
      <button class="btn big" data-room="${next.id}">${done(next.tasks) ? 'Kontynuuj' : 'Zaczynam'}</button></div>`
      : '<div class="panel">Wszystkie pokoje ukończone. Gratulacje!</div>'}
    <div class="listhead"><h1>Ścieżki</h1><div class="sp"></div>
      ${[['', 'Wszystkie'], ...Object.entries(TIERS)].map(([k, v]) => `<button class="filter ${(filter || '') === k ? 'on' : ''}" data-filter="${k}">${v}</button>`).join('')}</div>
    <div class="cards">${list.map((p) => {
      const tasks = p.rooms.flatMap((r) => r.tasks), n = done(tasks);
      return `<button class="pathcard" data-path="${p.id}">
        <span class="top"><span class="chip accent">${TIERS[p.tier]}</span><span class="mut small">${p.rooms.length} ${plural(p.rooms.length, 'pokój', 'pokoje', 'pokoi')}</span></span>
        <b>${esc(p.title)}</b><span class="mut">${esc(p.desc)}</span><span class="sp"></span>
        <span class="small ${n === tasks.length ? 'accent' : 'mut'}">${n === tasks.length ? 'Ukończona' : n ? 'W trakcie' : 'Nie zaczęta'}</span>${bar(n, tasks.length)}</button>`;
    }).join('')}</div>`);
  $$('#page [data-filter]').forEach((b) => { b.onclick = () => { filter = b.dataset.filter || null; showLearn(); }; });
}

function showPath(id) {
  pathId = id;
  const p = paths.find((x) => x.id === id);
  page('path', `<button class="link" id="back">← Ścieżki</button><h1>${esc(p.title)}</h1><p class="mut">${esc(p.desc)}</p>
    <div class="list">${p.rooms.map((r, i) => `<button class="roomrow" data-room="${r.id}">
      <span class="num ${done(r.tasks) === r.tasks.length ? 'ok' : ''}">${done(r.tasks) === r.tasks.length ? '✓' : i + 1}</span>
      <span class="grow"><b>${esc(r.title)}</b><span class="mut small">ok. ${r.minutes} min · ${done(r.tasks)}/${r.tasks.length} zadań</span></span>
      <span class="progress">${bar(done(r.tasks), r.tasks.length)}</span></button>`).join('')}</div>`);
  $('#back').onclick = showLearn;
}

function question(t, n, fill) {
  const ok = solved(t.id);
  return `<div class="q ${ok ? 'solved' : ''}" data-task="${t.id}">
    <div class="qtext">${n}. ${fill(esc(t.question))} <span class="mut small">${t.xp} XP</span></div>
    ${ok ? '<div class="good">✓ Rozwiązane</div>' : `<form><input class="fi" placeholder="Twoja odpowiedź" autocomplete="off" spellcheck="false">
      <button class="btn">Sprawdź</button>${t.hint ? '' : '<button type="button" class="ghost hintbtn" title="Odpowiedź z podpowiedzią daje połowę XP">Podpowiedź</button>'}</form>
    ${t.hint ? `<div class="hint">💡 ${fill(esc(t.hint))}</div>` : ''}<div class="err"></div>`}
  </div>`;
}

function roomPane() {
  const r = rooms().find((x) => x.id === roomId);
  const p = pathOf(roomId);
  const fill = (t) => t.replaceAll('{IP}', ip || '&lt;adres celu&gt;');
  // Zachowaj wpisany tekst i komunikaty przy przerysowaniu.
  const typed = {}, errors = {};
  $$('#roompane [data-task]').forEach((c) => {
    const input = c.querySelector('input');
    if (input) { typed[c.dataset.task] = input.value; errors[c.dataset.task] = c.querySelector('.err').textContent; }
  });
  const scroll = $('#roompane').scrollTop;

  $('#roomhead').innerHTML = `<div class="grow"><div class="crumbs"><button class="link" id="back">Ścieżki</button> › <button class="link" id="backpath">${esc(p.title)}</button></div>
      <h2>${esc(r.title)}</h2></div>
    <div class="progress"><span class="mut small">Ukończono ${pct(done(r.tasks), r.tasks.length)}%</span>${bar(done(r.tasks), r.tasks.length)}</div>
    <span class="chip accent">${TIERS[p.tier]}</span>`;

  let n = 0;
  $('#roompane').innerHTML = r.sections.map((s, i) => {
    const all = done(s.tasks) === s.tasks.length, open = openSections.has(i);
    const body = s.tasks.map((t) => question(t, ++n, fill)).join('');
    return `<section class="acc ${open ? 'open' : ''}"><button class="acchead" data-section="${i}" aria-expanded="${open}">
      <b>Zadanie ${i + 1} · ${esc(s.title)}</b><span class="${all ? 'accent' : 'mut'} small">${all ? '✓ Zrobione ' : `${done(s.tasks)}/${s.tasks.length} `}${open ? '⌃' : '⌄'}</span></button>
      <div class="accbody" ${open ? '' : 'hidden'}><div class="theory">${fill(s.text)}</div>${body}</div></section>`;
  }).join('') + (done(r.tasks) === r.tasks.length ? finished(r) : '');
  $('#roompane').scrollTop = scroll;

  $('#back').onclick = showLearn;
  $('#backpath').onclick = () => showPath(p.id);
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
      if (!res.ok) { card.querySelector('.err').textContent = 'Jeszcze nie. Spróbuj ponownie.'; return; }
      apply(res); roomPane(); shell();
    };
    const hb = card.querySelector('.hintbtn');
    if (hb) hb.onclick = async () => { apply(await lab.hint(id)); roomPane(); paint(); };
  });
  paint();
}

function finished(r) {
  const all = rooms(), next = all.slice(all.indexOf(r) + 1).find((x) => done(x.tasks) < x.tasks.length);
  return `<div class="panel finished"><b class="good">Pokój ukończony!</b>
    ${next ? `<button class="btn" id="nextroom" data-next="${next.id}">Następny: ${esc(next.title)} →</button>` : ''}</div>`;
}

function openRoom(id) {
  view = 'room'; roomId = id;
  const r = rooms().find((x) => x.id === id);
  const first = r.sections.findIndex((s) => done(s.tasks) < s.tasks.length);
  openSections = new Set([Math.max(0, first)]);
  $('#roompane').innerHTML = '';
  shell(); roomPane();
  $('#roompane').scrollTop = 0;
  LabPane.show(true);
}

async function showRank() {
  const rows = await lab.leaderboard();
  const mine = rows.findIndex((u) => u.me), above = rows[mine - 1];
  const gap = above ? above.xp - rows[mine].xp : 0;
  page('rank', `<div class="two">${progressCard()}
    <div class="panel"><h1>Ranking</h1><p class="mut">Gracze na tym komputerze, tuż nad i pod Tobą.</p>
      <div class="list">${rows.map((u) => `<div class="rankrow ${u.me ? 'me' : ''}"><b class="mut">${u.pos}</b><b class="grow">${esc(u.name)}</b>
        <span class="mut small">${esc(u.rank)}</span><b class="xptext">${u.xp} XP</b></div>`).join('')}</div>
      <p>${above ? (gap ? `Do ${above.pos}. miejsca (${esc(above.name)}) brakuje ${gap} XP.` : `Masz tyle samo XP co ${esc(above.name)}.`) : 'Prowadzisz w rankingu.'}</p></div></div>`);
}

function progressCard() {
  const span = profile.next ? profile.next.xp - profile.rankXp : 1;
  const into = profile.next ? profile.xp - profile.rankXp : 1;
  return `<div class="panel"><h1>${esc(profile.name)}</h1><p class="mut">Ranga: ${esc(profile.rank)} · ${profile.xp} XP</p>${bar(into, span)}
    <p class="mut small">${profile.next ? `Do rangi ${esc(profile.next.rank)} brakuje ${profile.next.xp - profile.xp} XP` : 'Masz najwyższą rangę.'}</p>
    <div class="streakbox"><b class="seriatext">🔥 Seria: ${days(profile.streak)}</b>
      <div class="week">${DAYS.map((d, i) => `<span class="${profile.week[i] ? 'on' : ''}">${d}</span>`).join('')}</div>
      <span class="mut small">Jeden dzień wolny w tygodniu nie przerywa serii.</span></div>
    <h3>Ścieżki</h3>${paths.map((p) => {
      const tasks = p.rooms.flatMap((r) => r.tasks), n = done(tasks);
      return `<div class="mut small">${esc(p.title)} · ${pct(n, tasks.length)}%</div>${bar(n, tasks.length)}`;
    }).join('')}</div>`;
}

function showProfile() {
  page('profile', `<div class="two">${progressCard()}
    <div class="panel"><h2>Konto</h2><p class="mut">Rozwiązane zadania: ${profile.solved.length}. Konto zapisane jest tylko na tym komputerze.</p>
      <p><button class="btn" id="export">Eksportuj profil (JSON)</button></p>
      <p class="mut small">Plik nie zawiera hasła. Przyda się, gdy powstanie strona z rankingiem.</p>
      <p><button class="ghost" id="logout">Wyloguj</button></p></div></div>`);
  $('#export').onclick = () => lab.exportProfile();
  $('#logout').onclick = async () => { apply(await lab.logout()); shell(); };
}

function authMode() {
  $('#atitle').textContent = registering ? 'Załóż konto' : 'Zaloguj się';
  $('#asubmit').textContent = registering ? 'Zacznij naukę' : 'Zaloguj';
  $('#aswitch').textContent = registering ? 'Masz już konto? Zaloguj się' : 'Nie masz konta? Zarejestruj się';
  $('#atier').hidden = !registering;
  $('#aerr').textContent = '';
}

const VIEWS = { learn: showLearn, rank: showRank, profile: showProfile };
$$('#top nav button').forEach((b) => { b.onclick = () => VIEWS[b.dataset.view](); });
$('#avatar').onclick = showProfile;
$('#labbadge').onclick = () => openRoom(roomId || nextRoom()?.id || rooms()[0].id);
$$('[data-tier]').forEach((b) => { b.onclick = () => {
  tier = b.dataset.tier;
  $$('[data-tier]').forEach((x) => x.classList.toggle('on', x === b));
}; });
$('#aswitch').onclick = () => { registering = !registering; authMode(); };
$('#authform').onsubmit = async (e) => {
  e.preventDefault();
  const res = registering ? await lab.register($('#aname').value, $('#apass').value, tier) : await lab.login($('#aname').value, $('#apass').value);
  if (res.error) { $('#aerr').textContent = res.error; return; }
  $('#apass').value = ''; $('#aerr').textContent = '';
  apply(res); filter = null; roomId = null; showLearn(); LabPane.refresh();
};
LabPane.onState((st) => {
  $('#labbadge').hidden = st.phase === 'idle';
  $('#labbadge').textContent = st.phase === 'running' ? '● Lab działa' : '● Lab się przygotowuje';
  const next = st.phase === 'running' ? st.session.targetIp : null;
  if (next !== ip) { ip = next; if (view === 'room' && profile) roomPane(); }
});

lab.user().then((data) => {
  apply(data);
  const all = paths.flatMap((p) => p.rooms.flatMap((r) => r.tasks));
  $('#counts').textContent = `${paths.length} ścieżek, ${all.length} zadań i laboratorium na Twoim Macu. Bez subskrypcji.`;
  authMode();
  if (profile) showLearn(); else shell();
  LabPane.refresh();
});
})();
