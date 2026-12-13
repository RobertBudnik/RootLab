// Panel laboratorium: sterowanie VM i terminal SSH. Jeden na całą aplikację.
window.LabPane = (() => {
  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let st = { phase: 'idle', log: [] }, pre, term, fit, connected = false, visible = false, listener = () => {};

  function makeTerm() {
    term = new Terminal({ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 13, cursorBlink: true, theme: { background: '#0b101c', cursor: '#a3ea2a' } });
    fit = new FitAddon.FitAddon();
    term.loadAddon(fit);
    term.open($('#xterm'));
    term.onData((d) => lab.termInput(d));
    term.onResize(({ cols, rows }) => lab.termResize(cols, rows));
    new ResizeObserver(resize).observe($('#xterm'));
  }
  function resize() { if (fit && visible && $('#xterm').offsetHeight > 0) fit.fit(); }

  async function connect() {
    connected = true;
    if (!term) makeTerm();
    term.reset(); resize();
    connected = await lab.termOpen(term.cols, term.rows);
    if (connected) term.focus();
  }

  function clock() {
    let text = '';
    if (st.phase === 'running' && st.session) {
      const s = Math.max(0, Math.round((st.session.expiresAt - Date.now()) / 1000));
      text = `⏱ ${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }
    $('#labclock').textContent = text;
  }

  function render() {
    const labels = { idle: 'Lab wyłączony', building: 'Przygotowuję maszyny (tylko za pierwszym razem, kilka-kilkanaście minut)...', starting: 'Uruchamiam lab...', running: 'Lab działa', destroying: 'Usuwam maszyny robocze...' };
    const running = st.phase === 'running';
    $('#labstatus').textContent = running ? '' : labels[st.phase];
    $('#labip').innerHTML = running ? `Cel: <code>${esc(st.session.targetIp)}</code>` : '';
    $('#labstart').hidden = st.phase !== 'idle';
    $('#labtools').hidden = !running;
    document.querySelectorAll('#labtools [data-port]').forEach((b) => {
      const url = st.sites?.[b.dataset.port];
      b.textContent = `${b.dataset.name}${url ? ` · ${new URL(url).host}` : ''} ↗`;
    });
    $('#labkill').hidden = !(running || st.phase === 'building' || st.phase === 'starting' || (st.phase === 'idle' && st.error));
    $('#laberr').hidden = !st.error; $('#laberr').textContent = st.error || '';
    $('#labreq').hidden = !(st.phase === 'idle' && pre && !(pre.ok && pre.built));
    if (pre) {
      $('#labreq').innerHTML = '<b>Wymagania</b>' + pre.checks.map((c) => `<div>${c.ok ? '✅' : '❌'} ${esc(c.label)}</div>`).join('') +
        (pre.built ? '' : '<div class="mut small">Pierwsze uruchomienie pobiera kilka GB i przygotowuje maszyny. Niczego nie konfigurujesz.</div>');
      $('#labstart').disabled = !pre.ok;
    }
    $('#lablog').hidden = running;
    $('#xterm').hidden = !running;
    $('#lablog').textContent = st.log.length ? st.log.join('\n') : 'Kliknij „Uruchom lab”. Dostaniesz terminal maszyny atakującej (Kali) i adres celu.';
    $('#lablog').scrollTop = 1e9;
    clock();
    if (running && !connected && visible) connect();
    if (!running) connected = false;
    listener(st);
  }

  async function refresh() {
    st = await lab.state();
    if (st.phase === 'idle') pre = await lab.preflight();
    render();
  }

  $('#labstart').onclick = async () => { const p = lab.start(); setTimeout(refresh, 150); st = await p; render(); };
  $('#labextend').onclick = async () => { st = await lab.extend(); render(); };
  $('#labkill').onclick = async () => {
    if (!confirm('Zakończyć lab i usunąć maszyny robocze? Stan maszyn przepadnie, postępy zostaną.')) return;
    st = await lab.destroy(); render();
  };
  document.querySelectorAll('#labtools [data-port]').forEach((b) => { b.onclick = async () => {
    b.disabled = true;
    const error = await lab.browser(Number(b.dataset.port));
    b.disabled = false;
    if (error) alert(error);
  }; });
  lab.onChange(refresh);
  lab.onLog((l) => { st.log.push(l); const el = $('#lablog'); el.textContent += `\n${l}`; el.scrollTop = 1e9; });
  lab.onTermData((d) => term?.write(d));
  lab.onTermExit(() => { connected = false; term?.write('\r\n[Połączenie zakończone - kliknij tutaj, aby połączyć ponownie]\r\n'); });
  $('#xterm').addEventListener('click', () => { if (!connected && st.phase === 'running') connect(); });
  setInterval(clock, 1000);

  return {
    refresh,
    onState(fn) { listener = fn; },
    show(on) { visible = on; if (on) refresh().then(() => setTimeout(resize, 0)); },
  };
})();
