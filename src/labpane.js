// The lab panel: VM controls and SSH terminals (up to 4 tabs). One for the whole app.
window.LabPane = (() => {
  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const L = () => window.T().lab;
  const MAX_TABS = 4, DEFAULT_FONT = 13;
  let st = { phase: 'idle', log: [] }, pre, visible = false, listener = () => {};
  let tabs = [], active = null, nextId = 1, fontSize = DEFAULT_FONT;
  // Only these rooms need a website, so only they get the buttons (target ports).
  const ROOM_SITES = { http: [8000], enum: [8000], sesje: [8000], pliki: [8000], sqli: [8000], dvwa: [8000, 80], przegladarka: [8000], 'logi-centralne': [8000], 'lata-sqli': [8001] };
  const SITE_NAMES = { 8000: 'company', 80: 'dvwa', 8001: 'shop' };
  let room = null;

  let lastActivity = 0;
  const active30 = () => { if (Date.now() - lastActivity > 30000) { lastActivity = Date.now(); lab.activity(); } };

  // The terminal takes its colours from style.css, also after a theme change.
  const colours = () => {
    const css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue(n).trim();
    return { background: v('--term-bg'), foreground: v('--term-ink'), cursor: v('--term-ink'), selectionBackground: '#0F4A85', brightBlack: v('--term-secondary'), blue: '#4DA3FF', brightBlue: '#8CC6FF' };
  };
  document.addEventListener('themechange', () => tabs.forEach((t) => { t.term.options.theme = colours(); }));

  // ---- terminal tabs ----
  function makeTab() {
    if (tabs.length >= MAX_TABS) return;
    const el = document.createElement('div');
    el.className = 'tpane';
    $('#xterm').append(el);
    const term = new Terminal({ fontFamily: 'ui-monospace, Menlo, monospace', fontSize, cursorBlink: true, theme: colours() });
    const fit = new FitAddon.FitAddon(), search = new SearchAddon.SearchAddon();
    term.loadAddon(fit); term.loadAddon(search);
    term.open(el);
    const tab = { id: nextId++, term, fit, search, el, connected: false };
    term.onData((d) => { lab.termInput(tab.id, d); active30(); });
    term.onResize(({ cols, rows }) => lab.termResize(tab.id, cols, rows));
    term.attachCustomKeyEventHandler((e) => keys(e));
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); menu(tab); });
    el.addEventListener('click', () => { if (!tab.connected && st.phase === 'running') connect(tab); });
    tabs.push(tab);
    select(tab);
    connect(tab);
  }

  function closeTab(tab) {
    lab.termClose(tab.id);
    tab.term.dispose(); tab.el.remove();
    tabs = tabs.filter((t) => t !== tab);
    if (active === tab) active = null;
    if (tabs.length) select(tabs[tabs.length - 1]); else renderTabs();
  }

  function closeAll() { tabs.forEach((t) => { t.term.dispose(); t.el.remove(); }); tabs = []; active = null; renderTabs(); }

  function select(tab) {
    active = tab;
    tabs.forEach((t) => { t.el.hidden = t !== tab; });
    renderTabs();
    setTimeout(() => { resize(); tab.term.focus(); }, 0);
  }

  function renderTabs() {
    const l = L(), box = $('#termtabs');
    box.innerHTML = tabs.map((t, i) => `<button role="tab" aria-selected="${t === active}" class="${t === active ? 'on' : ''}" data-tab="${t.id}">${esc(l.tab(i + 1))}${tabs.length > 1 ? `<span class="x" data-close="${t.id}" title="${esc(l.closeTab)}" aria-label="${esc(l.closeTab)}">${icon('close', 12)}</span>` : ''}</button>`).join('') +
      (tabs.length < MAX_TABS ? `<button id="newtab" title="${esc(l.newTab)}" aria-label="${esc(l.newTab)}">${icon('plus', 14)}</button>` : '');
    box.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = (e) => {
      const close = e.target.closest('[data-close]')?.dataset.close;
      const tab = tabs.find((t) => t.id === Number(close || b.dataset.tab));
      if (close) closeTab(tab); else select(tab);
    }; });
    const add = $('#newtab');
    if (add) add.onclick = makeTab;
  }

  function resize() { if (active && visible && active.el.offsetHeight > 0) active.fit.fit(); }

  async function connect(tab) {
    tab.connected = true;
    tab.term.reset(); resize();
    tab.connected = await lab.termOpen(tab.id, tab.term.cols, tab.term.rows);
    if (tab.connected && tab === active) tab.term.focus();
  }

  // ---- font, shortcuts, menu, search ----
  function setFont(n, save) {
    fontSize = Math.min(24, Math.max(10, n || DEFAULT_FONT));
    tabs.forEach((t) => { t.term.options.fontSize = fontSize; });
    resize();
    if (save) lab.setSettings({ termFont: fontSize });
  }

  function keys(e) {
    if (e.type !== 'keydown' || !e.metaKey) return true;
    const k = e.key.toLowerCase();
    const actions = { '=': () => setFont(fontSize + 1, true), '+': () => setFont(fontSize + 1, true), '-': () => setFont(fontSize - 1, true),
      '0': () => setFont(DEFAULT_FONT, true), f: openSearch, t: makeTab };
    if (!actions[k]) return true; // Cmd+C, Cmd+V and the rest go to the Edit menu
    e.preventDefault();
    actions[k]();
    return false;
  }

  async function menu(tab) {
    const choice = await lab.termMenu(L().menu, tab.term.hasSelection());
    if (choice === 'copy') lab.clipWrite(tab.term.getSelection());
    if (choice === 'paste') tab.term.paste(await lab.clipRead());
    if (choice === 'selectAll') tab.term.selectAll();
    if (choice === 'find') openSearch();
    if (choice === 'clear') tab.term.clear();
    tab.term.focus();
  }

  function openSearch() {
    $('#termsearch').hidden = false;
    $('#termfind').select();
    $('#termfind').focus();
    resize();
  }
  function closeSearch() {
    $('#termsearch').hidden = true;
    active?.search.clearDecorations();
    resize();
    active?.term.focus();
  }
  function find(back, incremental) {
    const q = $('#termfind').value;
    if (!active || !q) { $('#termfound').textContent = ''; return; }
    const opts = { incremental, decorations: { matchOverviewRuler: '#0A84FF', activeMatchColorOverviewRuler: '#0A84FF', matchBackground: '#0F2A47', activeMatchBackground: '#0071E3' } };
    const ok = back ? active.search.findPrevious(q, opts) : active.search.findNext(q, opts);
    $('#termfound').textContent = ok ? '' : L().notFound;
  }
  $('#termfind').addEventListener('input', () => find(false, true));
  $('#termfind').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); find(e.shiftKey, false); }
    if (e.key === 'Escape') closeSearch();
  });
  $('#termnext').onclick = () => find(false, false);
  $('#termprev').onclick = () => find(true, false);
  $('#termclose').onclick = closeSearch;

  // ---- lab state ----
  function clock() {
    let text = '';
    if (st.phase === 'running' && st.session) {
      const s = Math.max(0, Math.round((st.session.expiresAt - Date.now()) / 1000));
      text = `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }
    $('#labclock').innerHTML = text && `${icon('clock', 14)}${text}`;
    // The last ten minutes: a bar over every screen. The text changes once a minute, so a screen reader is not flooded.
    const left = text ? st.session.expiresAt - Date.now() : Infinity;
    const warn = left <= 10 * 60000 ? L().ending(Math.max(1, Math.ceil(left / 60000))) : '';
    $('#labwarn').hidden = !warn;
    if ($('#labwarntext').textContent !== warn) $('#labwarntext').textContent = warn;
    $('#labwarnbtn').textContent = L().extend;
  }

  // The machines are not built yet: the first start needs a download, so the user has to agree first.
  const needsBuild = () => !!pre && !(pre.built && pre.limactl);

  // The build as three steps, with the time of the current one and the download percent when Lima reports it.
  const STEPS = ['lima', 'target', 'attacker'];
  function buildSteps() {
    const l = L(), at = STEPS.indexOf(st.step?.key), show = st.phase === 'building' && at >= 0;
    $('#labsteps').hidden = !show;
    if (!show) return;
    const pct = st.log.slice(-3).join(' ').match(/(\d{1,3})(?:\.\d+)?\s?%/)?.[1];
    const min = Math.floor((Date.now() - st.step.at) / 60000);
    const html = `<b>${esc(l.buildTitle)}</b><ol>${STEPS.map((k, i) => {
      const s = i < at ? 'done' : i === at ? 'now' : 'todo';
      const extra = s === 'now' ? [pct && `${pct}%`, min ? l.buildMin(min) : ''].filter(Boolean).join(' · ') : s === 'done' ? l.buildDone : '';
      return `<li class="${s}"${s === 'now' ? ' aria-current="step"' : ''}>${icon(s === 'done' ? 'checkmark' : s === 'now' ? 'arrow-right' : 'clock', 14)}<span>${esc(l.buildSteps[k])}</span><span class="mut small">${esc(extra)}</span></li>`;
    }).join('')}</ol><div class="mut small">${esc(l.buildNote)}</div>`;
    if ($('#labsteps').dataset.html !== html) { $('#labsteps').dataset.html = html; $('#labsteps').innerHTML = html; }
  }

  function render() {
    const l = L(), running = st.phase === 'running';
    const busy = st.phase === 'building' || st.phase === 'starting' || st.phase === 'destroying';
    $('#labstatus').textContent = running ? window.T().labRunning : l[st.phase] || '';
    $('#labdot').classList.toggle('on', running);
    $('#labip').innerHTML = running ? `<code>${esc(st.session.targetIp)}</code>${st.session.socIp ? ` <span class="mut small">SOC</span> <code>${esc(st.session.socIp)}</code>` : ''}` : '';
    $('#labstart').textContent = needsBuild() ? l.prepare : l.start;
    $('#labextend').textContent = l.extend;
    $('#labkill').textContent = st.preparing ? l.stop : l.kill;
    $('#labstart').hidden = st.phase !== 'idle';
    $('#labtools').hidden = !running;
    renderSites(l, running);
    $('#labkill').hidden = !(running || (busy && st.phase !== 'destroying'));
    $('#laberr').hidden = !st.error || busy;
    $('#labproblem').textContent = l.problem;
    $('#laberrtext').textContent = st.error || '';
    $('#labrepair').textContent = l.repair;
    $('#labrebuild').textContent = l.repairFull;
    $('#labrepairnote').textContent = l.repairNote;
    $('#labreq').hidden = !(st.phase === 'idle' && pre && !st.error);
    if (pre) {
      // Show the requirements only if something is missing. Otherwise the three first steps.
      $('#labreq').innerHTML = !pre.ok
        ? `<b>${esc(l.requirements)}</b>` + pre.checks.map((c) => `<div class="check ${c.ok ? '' : 'bad'}">${icon(c.ok ? 'checkmark' : 'close', 14)}${esc(c.label)}</div>`).join('')
        : needsBuild() ? `<b>${esc(l.firstTitle)}</b><ul class="steps">${l.firstFacts.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`
        : `<ol class="steps">${l.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`;
      $('#labstart').disabled = !pre.ok;
    }
    $('#termfind').placeholder = l.find; $('#termfind').setAttribute('aria-label', l.find);
    for (const [id, s] of [['prev', l.prev], ['next', l.next], ['close', l.closeFind]]) { $(`#term${id}`).title = s; $(`#term${id}`).setAttribute('aria-label', s); }
    $('#lablog').hidden = running;
    $('#xterm').hidden = !running;
    $('#termtabs').hidden = !running;
    if (!running) { $('#termsearch').hidden = true; if (tabs.length) closeAll(); }
    const lead = st.preparing ? `${l.background}\n\n` : '';
    $('#lablog').textContent = lead + (st.log.length ? st.log.join('\n') : (st.phase === 'idle' ? '' : l.hint));
    $('#lablog').scrollTop = 1e9;
    clock();
    buildSteps();
    if (running && visible && !tabs.length) makeTab(); else renderTabs();
    listener(st);
  }

  function renderSites(l, running) {
    const ports = ROOM_SITES[room] || [];
    $('#sitebar').hidden = !ports.length;
    $('#sitebar').innerHTML = !ports.length ? '' : `<span>${esc(l.siteTitle)}</span>` + ports.map((p) => {
      const url = running && st.sites?.[p];
      return `<button class="ghost small" data-port="${p}"${running ? '' : ' disabled'}>${esc(l[SITE_NAMES[p]])}${icon('external', 14)}</button>` +
        (url ? `<code>${esc(new URL(url).host)}</code>` : '') + (p === 80 ? `<span class="mut small">${esc(l.training)}</span>` : '') + (p === 8001 ? `<span class="small shopnote">${esc(l.shopNote)}</span>` : '');
    }).join('') + (running ? '' : `<span class="mut small">${esc(l.siteOff)}</span>`);
  }

  async function refresh() {
    st = await lab.state();
    if (st.phase === 'idle') pre = await lab.preflight();
    render();
  }

  const act = async (fn) => { const p = fn(); setTimeout(refresh, 150); st = await p; render(); };
  const prepare = () => act(() => lab.prepare());
  $('#labstart').onclick = () => (needsBuild() ? prepare() : act(() => lab.start()));
  // The error card can also be about the SOC server while the lab works, so ask before the machines are lost.
  const repair = (full) => { if (st.phase !== 'running' || confirm(L().repairConfirm)) act(() => lab.repair(full)); };
  $('#labrepair').onclick = () => repair(false);
  $('#labrebuild').onclick = () => repair(true);
  $('#labextend').onclick = $('#labwarnbtn').onclick = async () => { st = await lab.extend(); render(); };
  $('#labkill').onclick = async () => {
    if (!confirm(st.preparing ? L().stopConfirm : L().killConfirm)) return;
    st = await lab.destroy(); render();
  };
  $('#sitebar').onclick = async (e) => {
    const b = e.target.closest('[data-port]');
    if (!b) return;
    b.disabled = true;
    const error = await lab.browser(Number(b.dataset.port));
    b.disabled = false;
    if (error) alert(error);
  };
  lab.onChange(refresh);
  lab.onLog((l) => { st.log.push(l); const el = $('#lablog'); el.textContent += `\n${l}`; el.scrollTop = 1e9; buildSteps(); });
  lab.onTermData(({ id, d }) => tabs.find((t) => t.id === id)?.term.write(d));
  lab.onTermExit((id) => {
    const tab = tabs.find((t) => t.id === id);
    if (tab) { tab.connected = false; tab.term.write(`\r\n${L().reconnect}\r\n`); }
  });
  new ResizeObserver(resize).observe($('#xterm'));
  setInterval(() => { clock(); if (st.phase === 'building') buildSteps(); }, 1000);

  return {
    refresh,
    render,
    prepare,
    // For the learn screen: the lab waits for the user's decision about the download.
    waiting: () => st.phase === 'idle' && !st.error && !!pre?.ok && needsBuild(),
    setFont: (n) => setFont(n, false),
    onState(fn) { listener = fn; },
    show(on, id = null) { visible = on; room = id; render(); if (on) refresh().then(() => setTimeout(resize, 0)); },
  };
})();
