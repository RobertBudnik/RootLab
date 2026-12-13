// Panel laboratorium: sterowanie VM i terminal SSH. Jeden na całą aplikację.
window.LabPane = (() => {
  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const L = () => window.T().lab;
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
    const l = L(), running = st.phase === 'running';
    const busy = st.phase === 'building' || st.phase === 'starting' || st.phase === 'destroying';
    $('#labstatus').textContent = running ? '' : l[st.phase] || '';
    $('#labip').innerHTML = running ? `<code>${esc(st.session.targetIp)}</code>` : '';
    $('#labstart').textContent = l.start;
    $('#labextend').textContent = l.extend;
    $('#labkill').textContent = l.kill;
    $('#labstart').hidden = st.phase !== 'idle';
    $('#labtools').hidden = !running;
    document.querySelectorAll('#labtools [data-port]').forEach((b) => {
      const url = st.sites?.[b.dataset.port];
      b.textContent = `${l[b.dataset.name]}${url ? ` · ${new URL(url).host}` : ''} ↗`;
    });
    $('#labkill').hidden = !(running || (busy && !st.preparing && st.phase !== 'destroying'));
    $('#laberr').hidden = !st.error || busy;
    $('#labproblem').textContent = l.problem;
    $('#laberrtext').textContent = st.error || '';
    $('#labrepair').textContent = l.repair;
    $('#labrebuild').textContent = l.repairFull;
    $('#labrepairnote').textContent = l.repairNote;
    $('#labreq').hidden = !(st.phase === 'idle' && pre && !(pre.ok && pre.built));
    if (pre) {
      $('#labreq').innerHTML = `<b>${esc(l.requirements)}</b>` + pre.checks.map((c) => `<div>${c.ok ? '✅' : '❌'} ${esc(c.label)}</div>`).join('') +
        (pre.built ? '' : `<div class="mut small">${esc(l.firstRun)}</div>`);
      $('#labstart').disabled = !pre.ok;
    }
    $('#lablog').hidden = running;
    $('#xterm').hidden = !running;
    const lead = st.preparing ? `${l.background}\n\n` : '';
    $('#lablog').textContent = lead + (st.log.length ? st.log.join('\n') : l.hint);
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

  const act = async (fn) => { const p = fn(); setTimeout(refresh, 150); st = await p; render(); };
  $('#labstart').onclick = () => act(() => lab.start());
  $('#labrepair').onclick = () => act(() => lab.repair(false));
  $('#labrebuild').onclick = () => act(() => lab.repair(true));
  $('#labextend').onclick = async () => { st = await lab.extend(); render(); };
  $('#labkill').onclick = async () => {
    if (!confirm(L().killConfirm)) return;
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
  lab.onTermExit(() => { connected = false; term?.write(`\r\n${L().reconnect}\r\n`); });
  $('#xterm').addEventListener('click', () => { if (!connected && st.phase === 'running') connect(); });
  setInterval(clock, 1000);

  return {
    refresh,
    render,
    onState(fn) { listener = fn; },
    show(on) { visible = on; if (on) refresh().then(() => setTimeout(resize, 0)); },
  };
})();
