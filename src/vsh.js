// Mini wirtualny shell do zadań CTF (całkowicie symulowany, w pamięci).
window.makeShell = function (files) {
  const fsx = {}; Object.keys(files).forEach(k => fsx[k.replace(/^\.?\//, '')] = files[k]);
  const all = Object.keys(fsx).sort();
  const norm = p => (p || '.').replace(/^\.\//, '').replace(/\/$/, '');
  const read = p => { p = norm(p); return p in fsx ? fsx[p] : null; };
  const ls = (p, a) => {
    p = norm(p); const pre = p === '.' ? '' : p + '/', s = new Set();
    all.forEach(f => { if (f.startsWith(pre)) { const n = f.slice(pre.length).split('/')[0]; if (a || !n.startsWith('.')) s.add(n + (f.slice(pre.length).includes('/') ? '/' : '')); } });
    if (a) { s.add('.'); s.add('..'); } return [...s].sort().join('\n');
  };
  const b64d = s => { try { return decodeURIComponent(escape(atob(s.trim()))); } catch (e) { try { return atob(s.trim()); } catch (e2) { return 'base64: nieprawidłowe dane'; } } };
  const tok = c => (c.match(/"[^"]*"|'[^']*'|\S+/g) || []).map(x => x.replace(/^["']|["']$/g, ''));
  const rx = (pat, fl) => { try { return new RegExp(pat, fl); } catch (e) { return new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), fl); } };
  function stage(c, inp) {
    const a = tok(c), cmd = a[0], arg = a.slice(1).filter(x => !x.startsWith('-')), fl = a.filter(x => x.startsWith('-')).join('');
    switch (cmd) {
      case 'ls': return ls(arg[0], /a/.test(fl));
      case 'pwd': return '/home/student/ctf';
      case 'whoami': return 'student';
      case 'echo': return arg.join(' ');
      case 'cat': { if (!arg.length) return inp ?? ''; return arg.map(p => { const r = read(p); return r === null ? `cat: ${p}: Nie ma takiego pliku` : r; }).join('\n'); }
      case 'head': case 'tail': { const t = inp ?? read(arg[0]); if (t == null) return `${cmd}: brak pliku`; const l = t.split('\n'); return (cmd === 'head' ? l.slice(0, 5) : l.slice(-5)).join('\n'); }
      case 'wc': { const t = inp ?? read(arg[0]) ?? ''; return /l/.test(fl) ? String(t.split('\n').length) : String(t.length); }
      case 'grep': {
        const pat = arg[0]; const i = /i/.test(fl) ? 'i' : ''; let t = inp;
        if (arg[1] && /r/.test(fl) || arg[1] === '.') t = all.map(f => fsx[f].split('\n').map(l => f + ':' + l).join('\n')).join('\n');
        else if (arg[1]) { t = read(arg[1]); if (t === null) return `grep: ${arg[1]}: Nie ma takiego pliku`; }
        if (t == null) return ''; const r = rx(pat, i);
        return t.split('\n').filter(l => r.test(l)).join('\n');
      }
      case 'find': { const ni = a.indexOf('-name'); const pat = ni > -1 ? a[ni + 1].replace(/^["']|["']$/g, '') : null; const r = pat ? new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$') : null;
        return all.filter(f => !r || r.test(f.split('/').pop())).map(f => './' + f).join('\n'); }
      case 'strings': { const t = inp ?? read(arg[0]); if (t == null) return 'strings: brak pliku'; return (t.match(/[ -~]{4,}/g) || []).join('\n'); }
      case 'file': return arg.map(p => read(p) === null ? `${p}: brak` : `${p}: ${/\x7fELF/.test(read(p)) ? 'ELF 64-bit executable' : 'ASCII text'}`).join('\n');
      case 'base64': { const t = inp ?? (arg[0] ? read(arg[0]) : ''); return /d/.test(fl) ? b64d(t ?? '') : btoa(t ?? ''); }
      case 'xxd': { const t = inp ?? read(arg[0]); if (t == null) return 'xxd: brak pliku'; if (/r/.test(fl)) { const h = t.replace(/\s/g, ''); return (h.match(/../g) || []).map(x => String.fromCharCode(parseInt(x, 16))).join(''); } return [...t].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join(''); }
      case 'tr': { const t = inp ?? ''; const ex = s => s.replace(/(.)-(.)/g, (m, x, y) => { let r = ''; for (let i = x.charCodeAt(0); i <= y.charCodeAt(0); i++) r += String.fromCharCode(i); return r; });
        const f = ex(arg[0] || ''), to = ex(arg[1] || ''); return [...t].map(c => { const i = f.indexOf(c); return i > -1 ? to[Math.min(i, to.length - 1)] : c; }).join(''); }
      case 'md5sum': return ((window.MD5MAP && Object.entries(window.MD5MAP).find(([w]) => w === (inp ?? '').replace(/\n$/, '')) || [])[1] || '00000000000000000000000000000000') + '  -';
      case 'help': return 'Dostępne: ls [-a], cat, head, tail, grep [-i] [-r], find -name, strings, file, base64 -d, xxd -r -p, tr, wc -l, echo, md5sum, pwd, whoami. Potoki | działają.';
      default: return `${cmd}: nie znaleziono polecenia (wpisz help)`;
    }
  }
  return cmd => {
    let inp = null;
    // echo -n słowo | md5sum: obetnij opcję -n
    for (const part of cmd.split('|')) { let p = part.trim(); if (/^echo\s+-n\s/.test(p)) { inp = stage(p.replace('echo -n', 'echo'), null); continue; } inp = stage(p, inp); }
    return inp;
  };
};
