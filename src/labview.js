// Widok "Lab na żywo": zadania obok, terminal SSH do maszyny atakującej, licznik.
(() => {
if (!window.lab) return; // wersja przeglądarkowa - brak VM
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KEY = 'pa-lab-web-dvwa';
let sc, st, pre, term, fit, connected = false;
let solved = {};
try { solved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
const root = $('#labroot'), nav = $('#labnav');
nav.hidden = false;

function show(on) {
  root.hidden = !on; $('#main').hidden = on; nav.classList.toggle('on', on);
  if (on) { refresh(); setTimeout(resize, 0); }
}
nav.onclick = () => show(true);
$('#nav').addEventListener('click', () => show(false));

function makeTerm() {
  term = new Terminal({ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 13, cursorBlink: true, theme: { background: '#05080c' } });
  fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  term.open($('#xterm'));
  term.onData((d) => lab.termInput(d));
  term.onResize(({ cols, rows }) => lab.termResize(cols, rows));
  new ResizeObserver(resize).observe($('#xterm'));
}
function resize() { if (fit && !root.hidden && $('#xterm').offsetHeight > 0) fit.fit(); }

async function connect() {
  if (!term) makeTerm();
  term.reset(); resize();
  connected = await lab.termOpen(term.cols, term.rows);
  if (connected) term.focus();
}

function tasks() {
  const ip = st.session?.targetIp;
  $('#labtasks').innerHTML = `<h2>${esc(sc.title)}</h2><div class="why">${esc(sc.intro)}</div>` + sc.tasks.map((t, i) => `
    <div class="card ${solved[t.id] ? 'solved' : ''}" data-id="${t.id}">
      <h3>${solved[t.id] ? '✔' : i + 1 + '.'} ${esc(t.title)}</h3>
      <div>${esc(ip ? t.body.replaceAll('<IP>', ip) : t.body)}</div>
      ${solved[t.id] ? '' : `<form><input class="fi" placeholder="Odpowiedź" autocomplete="off" spellcheck="false" ${st.phase === 'running' ? '' : 'disabled'}>
      <details><summary>Podpowiedź</summary><code>${esc(ip ? t.hint.replaceAll('<IP>', ip) : t.hint)}</code></details><div class="why"></div></form>`}
    </div>`).join('');
  document.querySelectorAll('#labtasks form').forEach((f) => f.onsubmit = async (e) => {
    e.preventDefault();
    const id = f.closest('[data-id]').dataset.id;
    if (await lab.check(id, f.querySelector('input').value)) {
      solved[id] = true; localStorage.setItem(KEY, JSON.stringify(solved)); tasks();
    } else f.querySelector('.why').textContent = 'Jeszcze nie. Spróbuj ponownie.';
  });
}

function clock() {
  const el = $('#labclock');
  if (st?.phase !== 'running' || !st.session) { el.textContent = ''; return; }
  const s = Math.max(0, Math.round((st.session.expiresAt - Date.now()) / 1000));
  el.textContent = `⏱ ${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function render() {
  const labels = { idle: 'Laboratorium wyłączone', building: 'Buduję maszyny bazowe (pierwszy raz trwa kilkanaście minut)...', starting: 'Uruchamiam laboratorium...', running: 'Laboratorium działa', destroying: 'Usuwam maszyny robocze...' };
  const running = st.phase === 'running';
  $('#labstatus').textContent = labels[st.phase];
  $('#labip').innerHTML = running ? `Cel: <code>${esc(st.session.targetIp)}</code>` : '';
  $('#labstart').hidden = st.phase !== 'idle';
  $('#labextend').hidden = !running;
  $('#labkill').hidden = !(running || st.phase === 'building' || st.phase === 'starting' || (st.phase === 'idle' && st.error));
  $('#laberr').hidden = !st.error; $('#laberr').textContent = st.error || '';
  $('#lablog').hidden = running;
  $('#xterm').hidden = !running;
  $('#lablog').textContent = st.log.join('\n'); $('#lablog').scrollTop = 1e9;
  $('#labreq').hidden = !(st.phase === 'idle' && pre);
  if (pre) {
    $('#labreq').innerHTML = `<b>Wymagania</b>` + pre.checks.map((c) => `<div>${c.ok ? '✅' : '❌'} ${esc(c.label)}</div>`).join('') +
      (pre.built ? '' : '<div class="why">Pierwsze uruchomienie pobiera kilka GB i przygotowuje maszyny (ok. 6-15 minut, zależnie od łącza). Niczego nie konfigurujesz.</div>');
    $('#labstart').disabled = !pre.ok;
  }
  clock(); tasks();
  if (running && !connected && !root.hidden) connect();
  if (!running) connected = false;
}
async function refresh() {
  sc ||= await lab.scenario(); st = await lab.state();
  if (st.phase === 'idle') pre = await lab.preflight();
  render();
}

$('#labstart').onclick = async () => { const p = lab.start(); setTimeout(refresh, 100); st = await p; render(); };
$('#labextend').onclick = async () => { st = await lab.extend(); render(); };
$('#labkill').onclick = async () => {
  if (!confirm('Zakończyć laboratorium i usunąć maszyny robocze? Stan maszyn przepadnie.')) return;
  solved = {}; localStorage.removeItem(KEY);
  st = await lab.destroy(); render();
};
lab.onChange(refresh);
lab.onLog((l) => { const el = $('#lablog'); el.textContent += (el.textContent ? '\n' : '') + l; el.scrollTop = 1e9; });
lab.onTermData((d) => term?.write(d));
lab.onTermExit(() => { connected = false; term?.write('\r\n[Połączenie zakończone - kliknij tutaj, aby połączyć ponownie]\r\n'); });
$('#xterm').addEventListener('click', () => { if (!connected && st?.phase === 'running') connect(); });
setInterval(clock, 1000);
})();
