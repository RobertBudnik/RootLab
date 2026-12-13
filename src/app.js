(() => {
const KEY = 'pentest-academy-v1';
const S = JSON.parse(localStorage.getItem(KEY) || '{"p":{}}');
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const prog = id => (S.p[id] ||= { lesson:false, lab:0, quiz:false });
const labDone = m => prog(m.id).lab >= m.lab.tasks.length;
const modDone = m => prog(m.id).lesson && labDone(m) && prog(m.id).quiz;
const XP = m => (prog(m.id).lesson?20:0) + prog(m.id).lab*15 + (prog(m.id).quiz?40:0);
const $ = s => document.querySelector(s);
const esc = t => t.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
let cur = null, tab = 'lesson';

function nav() {
  let h = '';
  STAGES.forEach(st => {
    h += `<div class="stg" style="color:${st.color}">${st.name}</div>`;
    MODULES.filter(m => m.stage === st.id).forEach(m =>
      h += `<div class="item ${cur===m.id?'on':''}" data-id="${m.id}">${m.icon} ${m.title}${modDone(m)?'<span class="ck">✔</span>':''}</div>`);
  });
  $('#nav').innerHTML = h;
  document.querySelectorAll('.item').forEach(e => e.onclick = () => open(e.dataset.id));
  const xp = MODULES.reduce((a,m)=>a+XP(m),0), done = MODULES.filter(modDone).length;
  $('#xp').textContent = `⭐ ${xp} XP · ${rank(xp)}`;
  $('#pbar').style.width = (done/MODULES.length*100)+'%';
  $('#ptxt').textContent = `${done} / ${MODULES.length} modułów ukończonych`;
}
const rank = xp => xp<100?'Nowicjusz':xp<400?'Adept':xp<800?'Junior Analyst':xp<1100?'Junior Pentester':'Pentester';

function home() {
  cur = null; nav();
  const next = MODULES.find(m => !modDone(m));
  $('#main').innerHTML = `<h1>Witaj w Pentest Academy</h1>
  <div class="sub">Od zera do pentestera: ${MODULES.length} modułów, lekcje + symulowane laby + quizy.</div>
  <div class="warn">⚖️ Wszystkie ćwiczenia to <b>bezpieczne symulacje</b>. Prawdziwe testy wolno wykonywać wyłącznie na własnych systemach lub za pisemną zgodą właściciela.</div>
  ${next?`<h2>Kontynuuj</h2><div class="grid"><div class="tile" data-id="${next.id}"><b>${next.icon} ${next.title}</b><span>${next.intro}</span></div></div>`:'<h2>🎉 Ukończyłeś kurs! Czas na TryHackMe, CTF-y i certyfikaty.</h2>'}
  <h2>Cała ścieżka</h2>` + STAGES.map(st => `<h3 style="color:${st.color}">${st.name}</h3><div class="grid">` +
    MODULES.filter(m=>m.stage===st.id).map(m=>`<div class="tile" data-id="${m.id}"><b>${m.icon} ${m.title} ${modDone(m)?'✔':''}</b><span>${XP(m)} XP</span></div>`).join('')+'</div>').join('');
  document.querySelectorAll('.tile').forEach(e => e.onclick = () => open(e.dataset.id));
}

function open(id, t='lesson') { cur = id; tab = t; render(); }
function render() {
  const m = MODULES.find(x => x.id === cur), p = prog(m.id); nav();
  const tabs = [['lesson','📖 Lekcja',p.lesson],['lab','🖥️ Lab',labDone(m)],['quiz','✅ Quiz',p.quiz]]
    .map(([k,n,d]) => `<div class="tab ${tab===k?'on':''}" data-t="${k}">${n}${d?'<span class="d">✔</span>':''}</div>`).join('');
  $('#main').innerHTML = `<h1>${m.icon} ${m.title}</h1><div class="sub">${m.intro}</div><div class="tabs">${tabs}</div><div id="body"></div>`;
  document.querySelectorAll('.tab').forEach(e => e.onclick = () => { tab = e.dataset.t; render(); });
  ({lesson:lesson,lab:lab,quiz:quiz})[tab](m);
}
function lesson(m) {
  $('#body').innerHTML = m.lessons.map(l => `<div class="card"><h3>${l.h}</h3>${l.body}</div>`).join('') +
    `<button class="btn" id="ok" ${prog(m.id).lesson?'disabled':''}>${prog(m.id).lesson?'Przeczytane ✔':'Oznacz jako przeczytane (+20 XP)'}</button>`;
  $('#ok').onclick = () => { prog(m.id).lesson = true; save(); render(); };
}
function lab(m) {
  const p = prog(m.id);
  const tasks = () => m.lab.tasks.map((t,i) => `<div class="task ${i<p.lab?'done':''}">${i<p.lab?'✔':'▶'} ${t.say}</div>`).join('');
  $('#body').innerHTML = `<div class="card"><h3>Zadania</h3><div>${m.lab.intro}</div><div id="tasks">${tasks()}</div></div>
  <div class="term"><div id="out">Symulowany terminal. Wpisz komendę i naciśnij Enter. Wpisz <b>hint</b>, jeśli utkniesz.\n</div>
  <div class="pr"><span>student@lab:~$</span><input id="cmd" autofocus autocomplete="off" spellcheck="false"></div></div>`;
  const out = $('#out'), inp = $('#cmd'); const print = s => { out.innerHTML += esc(s)+'\n'; out.scrollTop = out.scrollHeight; };
  inp.focus();
  inp.onkeydown = e => {
    if (e.key !== 'Enter') return;
    const c = inp.value.trim(); inp.value = ''; if (!c) return; print('$ ' + c);
    const t = m.lab.tasks[p.lab];
    if (c === 'hint') return print(t ? '💡 ' + t.hint : 'Lab ukończony!');
    if (c === 'clear') { out.innerHTML = ''; return; }
    if (!t) return print('Lab już ukończony ✔ - przejdź do quizu.');
    if (t.match.test(c)) { print(t.out); p.lab++; save(); $('#tasks').innerHTML = tasks(); nav();
      if (p.lab >= m.lab.tasks.length) print('\n🎉 Lab ukończony! (+' + m.lab.tasks.length*15 + ' XP)'); }
    else print('(symulacja) Nie to polecenie - spróbuj tego z zadania lub wpisz "hint".');
  };
}
function quiz(m) {
  let i = 0, good = 0;
  const step = () => {
    if (i >= m.quiz.length) {
      const pass = good === m.quiz.length;
      if (pass) { prog(m.id).quiz = true; save(); nav(); }
      $('#body').innerHTML = `<div class="card"><h3>${pass?'🎉 Zaliczone!':'Spróbuj ponownie'}</h3>Wynik: ${good}/${m.quiz.length}${pass?' (+40 XP)':' - potrzeba wszystkich poprawnych.'}</div>
      <button class="btn" id="nx">${pass?'Następny moduł →':'Powtórz quiz'}</button>`;
      $('#nx').onclick = () => { if (!pass) return quiz(m); const nx = MODULES[MODULES.indexOf(m)+1]; nx ? open(nx.id) : home(); };
      return;
    }
    const q = m.quiz[i];
    $('#body').innerHTML = `<div class="card"><h3>Pytanie ${i+1}/${m.quiz.length}</h3>${q.q}${q.a.map((a,k)=>`<button class="opt" data-k="${k}">${a}</button>`).join('')}<div class="why" id="why"></div></div>`;
    document.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      const k = +b.dataset.k; document.querySelectorAll('.opt').forEach(o => o.disabled = true);
      b.classList.add(k===q.c?'ok':'no'); if (k!==q.c) document.querySelectorAll('.opt')[q.c].classList.add('ok'); else good++;
      $('#why').textContent = q.why; setTimeout(() => { i++; step(); }, 1600);
    });
  };
  step();
}
$('#reset').onclick = () => { if (confirm('Na pewno usunąć wszystkie postępy?')) { localStorage.removeItem(KEY); location.reload(); } };
$('.brand').onclick = home; home();
})();
