// Interfejs: logowanie, ścieżki, pokoje, ranking, profil. Treść i postępy trzyma proces główny.
(() => {
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LEVELS = { 1: 'Poziom 1 · Początkujący', 2: 'Poziom 2 · Średni', 3: 'Poziom 3 · Zaawansowany' };
const days = (n) => `${n} ${n === 1 ? 'dzień' : 'dni'}`;
let profile = null, paths = [], view = 'paths', roomId = null, ip = null, registering = false;

const rooms = () => paths.flatMap((p) => p.rooms);
const solved = (id) => profile.solved.includes(id);
const done = (r) => r.tasks.filter((t) => solved(t.id)).length;
const bar = (n, all) => `<div class="bar"><i data-w="${all ? Math.round((n / all) * 100) : 0}"></i></div>`;
// Szerokość paska ustawiana z JS.
const paint = () => document.querySelectorAll('.bar i[data-w]').forEach((i) => { i.style.width = `${i.dataset.w}%`; });

function apply(data) { profile = data.profile; paths = data.paths; }

function shell() {
  $('#auth').hidden = !!profile;
  $('#app').hidden = !profile;
  if (!profile) { LabPane.show(false); return; }
  const prevXp = profile.next ? profile.next.xp : profile.xp;
  $('#player').innerHTML = `<b>${esc(profile.name)}</b><div class="mut small">${esc(profile.rank)} · poziom ${profile.level}</div>
    ${bar(profile.xp, prevXp)}<div class="small">⭐ ${profile.xp} XP · 🔥 ${days(profile.streak)}</div>
    ${profile.next ? `<div class="mut small">Następna ranga: ${esc(profile.next.rank)} (${profile.next.xp} XP)</div>` : ''}`;
  document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.dataset.view === view || (view === 'room' && b.dataset.view === 'paths')));
  $('#page').hidden = view === 'room';
  $('#room').hidden = view !== 'room';
  paint();
}

function showPaths() {
  view = 'paths';
  const next = rooms().find((r) => done(r) < r.tasks.length);
  $('#page').innerHTML = `<h1>Ścieżki</h1><p class="mut">Idź po kolei albo wejdź do dowolnego pokoju. Każdy ćwiczysz na żywym labie.</p>
    ${next ? `<button class="tile next" data-room="${next.id}"><b>▶ Kontynuuj: ${esc(next.title)}</b><span>${LEVELS[next.level]} · ok. ${next.minutes} min</span></button>` : '<div class="card">🎉 Wszystkie pokoje ukończone.</div>'}
    ${paths.map((p) => {
      const all = p.rooms.reduce((n, r) => n + r.tasks.length, 0), n = p.rooms.reduce((sum, r) => sum + done(r), 0);
      return `<section class="path"><h2>${p.icon} ${esc(p.title)} <span class="mut small">${n}/${all}</span></h2><p class="mut">${esc(p.desc)}</p>${bar(n, all)}
        <div class="grid">${p.rooms.map((r) => `<button class="tile ${done(r) === r.tasks.length ? 'full' : ''}" data-room="${r.id}">
          <span class="lvl l${r.level}">${LEVELS[r.level]}</span><b>${esc(r.title)}</b>
          <span>${done(r)}/${r.tasks.length} zadań · ok. ${r.minutes} min ${done(r) === r.tasks.length ? '✔' : ''}</span></button>`).join('')}</div></section>`;
    }).join('')}`;
  document.querySelectorAll('[data-room]').forEach((b) => { b.onclick = () => openRoom(b.dataset.room); });
  LabPane.show(false); shell();
}

function roomPane() {
  const r = rooms().find((x) => x.id === roomId);
  const fill = (t) => (ip ? t.replaceAll('{IP}', ip) : t.replaceAll('{IP}', '&lt;IP&gt;'));
  const typed = {}, errors = {};
  document.querySelectorAll('#roompane [data-task] .err').forEach((e) => { errors[e.closest('[data-task]').dataset.task] = e.textContent; });
  document.querySelectorAll('#roompane [data-task] input').forEach((i) => { typed[i.closest('[data-task]').dataset.task] = i.value; });
  const scroll = $('#roompane').scrollTop;
  $('#roompane').innerHTML = `<button class="link" id="back">← Ścieżki</button>
    <span class="lvl l${r.level}">${LEVELS[r.level]}</span><h2>${esc(r.title)}</h2>${bar(done(r), r.tasks.length)}
    <div class="theory">${fill(r.theory)}</div><h3>Zadania</h3>
    ${r.tasks.map((t, i) => `<div class="card task ${solved(t.id) ? 'solved' : ''}" data-task="${t.id}">
      <div><b>${solved(t.id) ? '✔' : `${i + 1}.`}</b> ${fill(esc(t.question))} <span class="mut small">${t.xp} XP</span></div>
      ${solved(t.id) ? '' : `<form><input class="fi" placeholder="Odpowiedź" autocomplete="off" spellcheck="false"><button class="btn">Sprawdź</button></form>
      ${t.hint ? `<div class="hint">💡 ${fill(esc(t.hint))}</div>` : '<button class="link hintbtn">Podpowiedź (połowa XP)</button>'}<div class="err"></div>`}
    </div>`).join('')}`;
  $('#roompane').scrollTop = scroll;
  $('#back').onclick = showPaths;
  document.querySelectorAll('#roompane [data-task]').forEach((card) => {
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

function openRoom(id) {
  view = 'room'; roomId = id;
  $('#roompane').innerHTML = '';
  roomPane(); shell();
  $('#roompane').scrollTop = 0;
  LabPane.show(true);
}

async function showRank() {
  view = 'rank';
  const rows = await lab.leaderboard();
  $('#page').innerHTML = `<h1>Ranking</h1><p class="mut">Konta na tym komputerze. Ranking online pojawi się razem ze stroną WWW.</p>
    <table><tr><th>#</th><th>Gracz</th><th>XP</th><th>Zadania</th><th>Seria</th></tr>
    ${rows.map((u, i) => `<tr class="${u.me ? 'me' : ''}"><td>${['🥇', '🥈', '🥉'][i] || i + 1}</td><td>${esc(u.name)}</td><td>${u.xp}</td><td>${u.solved}</td><td>🔥 ${u.streak}</td></tr>`).join('')}</table>`;
  LabPane.show(false); shell();
}

function showProfile() {
  view = 'profile';
  $('#page').innerHTML = `<h1>${esc(profile.name)}</h1><p class="mut">${esc(profile.rank)} · poziom ${profile.level} · ${profile.xp} XP · ${profile.solved.length} rozwiązanych zadań</p>
    ${paths.map((p) => {
      const all = p.rooms.reduce((n, r) => n + r.tasks.length, 0), n = p.rooms.reduce((sum, r) => sum + done(r), 0);
      return `<div class="card"><b>${p.icon} ${esc(p.title)}</b> <span class="mut">${n}/${all}</span>${bar(n, all)}</div>`;
    }).join('')}
    <button class="btn" id="export">Eksportuj profil (JSON)</button> <span class="mut small">Bez hasła. Przyda się, gdy powstanie strona z rankingiem.</span>`;
  $('#export').onclick = () => lab.exportProfile();
  LabPane.show(false); shell();
}

const VIEWS = { paths: showPaths, rank: showRank, profile: showProfile };
document.querySelectorAll('nav button').forEach((b) => { b.onclick = () => VIEWS[b.dataset.view](); });
$('#logout').onclick = async () => { apply(await lab.logout()); shell(); };
$('#labbadge').onclick = () => openRoom(roomId || rooms()[0].id);
$('#aswitch').onclick = () => {
  registering = !registering;
  $('#asubmit').textContent = registering ? 'Załóż konto' : 'Zaloguj';
  $('#aswitch').textContent = registering ? 'Masz konto? Zaloguj się' : 'Nie masz konta? Zarejestruj się';
  $('#aerr').textContent = '';
};
$('#authform').onsubmit = async (e) => {
  e.preventDefault();
  const res = await (registering ? lab.register : lab.login)($('#aname').value, $('#apass').value);
  if (res.error) { $('#aerr').textContent = res.error; return; }
  $('#apass').value = ''; $('#aerr').textContent = '';
  apply(res); showPaths(); LabPane.refresh();
};
LabPane.onState((st) => {
  $('#labbadge').hidden = st.phase === 'idle';
  $('#labbadge').textContent = st.phase === 'running' ? '🟢 Lab działa - wróć do terminala' : '🟡 Lab się przygotowuje';
  const next = st.phase === 'running' ? st.session.targetIp : null;
  if (next !== ip) { ip = next; if (view === 'room' && profile) roomPane(); }
});

lab.user().then((data) => { apply(data); if (profile) showPaths(); else shell(); LabPane.refresh(); });
})();
