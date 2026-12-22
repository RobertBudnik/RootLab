// Drawings of modules, badges and the lab: isometric figures made from a few boxes, lines and polygons.
// They use only the colour variables from style.css, so they follow the theme and the high contrast.
// The class "off" (style.css) swaps the blue variables for grey ones: the drawing is not lit yet.
(() => {
  // 3D point -> screen point. x goes right and down, y goes left and down, z goes up.
  const pen = (s, ox, oy) => {
    const p = (x, y, z) => [(ox + (x - y) * 0.866 * s).toFixed(1), (oy + (x + y) * 0.5 * s - z * s).toFixed(1)].join(',');
    const poly = (pts, c) => `<polygon points="${pts.map((q) => p(...q)).join(' ')}" fill="var(--${c})"/>`;
    const line = (pts, c, w = 1.6, o = 1) => `<polyline points="${pts.map((q) => p(...q)).join(' ')}" fill="none" stroke="var(--${c})" stroke-width="${w}"${o === 1 ? '' : ` opacity="${o}"`} stroke-linecap="round" stroke-linejoin="round"/>`;
    // A box shows three faces; k is the kind of colour: plate, block or lit.
    const box = (x, y, z, w, d, h, k) => poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], k + '-left')
      + poly([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]], k + '-right')
      + poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], k + '-top');
    return { p, poly, line, box };
  };
  const { poly, line, box } = pen(14, 60, 50);
  const F = (y, a) => a.map(([x, z]) => [x, y, z]); // points on a wall that faces left
  const circ = (cx, cy, z, r, n = 32, a0 = 0, a1 = 2 * Math.PI) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a), z]; });
  const cyl = (cx, cy, z, r, h, k) => poly([...circ(cx, cy, z, r, 20, -Math.PI / 4, Math.PI * 3 / 4), ...circ(cx, cy, z + h, r, 20, -Math.PI / 4, Math.PI * 3 / 4).reverse()], k + '-left') + poly([...circ(cx, cy, z, r, 10, -Math.PI / 4, Math.PI / 4), ...circ(cx, cy, z + h, r, 10, -Math.PI / 4, Math.PI / 4).reverse()], k + '-right') + poly(circ(cx, cy, z + h, r), k + '-top');
  const Z = 0.4, plate = box(0, 0, 0, 4, 4, Z, 'plate');
  const panel = (h = 2.7) => box(0.5, 1.7, Z, 3, 0.45, h, 'lit');
  const coins = (cx, cy, n, r = 0.95) => Array.from({ length: n }, (_, i) => cyl(cx, cy, Z + i * 0.42, r, 0.32, 'lit')).join('');
  const cubes = (n, w, step, o, on) => Array.from({ length: n * n }, (_, i) => box(o + Math.floor(i / n) * step, o + (i % n) * step, Z, w, w, w, on(i) ? 'lit' : 'block')).join('');
  const moon = [...Array.from({ length: 21 }, (_, i) => { const a = Math.PI * (0.35 + 1.3 * i / 20); return [2.2 + 1.35 * Math.cos(a), 2 + 1.35 * Math.sin(a)]; }), ...Array.from({ length: 17 }, (_, i) => { const a = Math.PI * (1.52 - 1.04 * i / 16); return [2.75 + 1.2 * Math.cos(a), 2 + 1.2 * Math.sin(a)]; })];

  const ART = {
    // modules
    linux: panel() + poly(F(2.15, [[0.75, 0.7], [3.25, 0.7], [3.25, 2.85], [0.75, 2.85]]), 'term-bg') + line(F(2.15, [[1.1, 2.4], [1.6, 1.95], [1.1, 1.5]]), 'term-ink', 2) + line(F(2.15, [[1.9, 1.35], [2.7, 1.35]]), 'term-ink', 2),
    sieci: line([[0.9, 0.9, Z], [3, 0.9, Z], [3, 3, Z]], 'accent', 2) + line([[0.9, 0.9, Z], [0.9, 3, Z], [3, 3, Z]], 'accent', 2) + box(0.4, 0.4, Z, 1, 1, 1.7, 'lit') + box(2.5, 0.4, Z, 1, 1, 0.9, 'block') + box(0.4, 2.5, Z, 1, 1, 0.9, 'block') + box(2.5, 2.5, Z, 1, 1, 1.2, 'lit'),
    internet: panel(2.9) + poly(F(2.15, [[0.72, 0.65], [3.28, 0.65], [3.28, 2.6], [0.72, 2.6]]), 'term-bg') + line(F(2.15, [[0.95, 2.95], [0.96, 2.95]]), 'term-ink', 2.4) + line(F(2.15, [[1.35, 2.95], [1.36, 2.95]]), 'term-ink', 2.4) + poly(F(2.15, [[1, 1.5], [1.9, 1.5], [1.9, 2.3], [1, 2.3]]), 'accent') + line(F(2.15, [[2.2, 2.15], [3, 2.15]]), 'term-ink', 1.5) + line(F(2.15, [[2.2, 1.65], [2.8, 1.65]]), 'term-ink', 1.5) + line(F(2.15, [[1, 1.05], [3, 1.05]]), 'term-ink', 1.5),
    klucze: line(F(2.1, [[1.2, 1.9], [1.2, 2.6], ...Array.from({ length: 13 }, (_, i) => [2 - 0.8 * Math.cos(Math.PI * i / 12), 2.5 + 0.75 * Math.sin(Math.PI * i / 12)]), [2.8, 2.6], [2.8, 1.9]]), 'block-top', 5) + box(0.7, 1.5, Z, 2.6, 1.2, 1.7, 'lit') + line(F(2.7, [[2, 1.5], [2, 1.5]]), 'accent-ink', 5) + line(F(2.7, [[2, 1.4], [2, 0.9]]), 'accent-ink', 2.4),
    rozpoznanie: line(circ(2, 2, Z, 1.7), 'wire', 1.4) + line(circ(2, 2, Z, 1.1), 'wire', 1.4) + poly([[2, 2, Z], ...circ(2, 2, Z, 1.7, 14, -1.5, -0.4)], 'lit-left') + line([[2, 2, Z], [2 + 1.7 * Math.cos(-0.4), 2 + 1.7 * Math.sin(-0.4), Z]], 'accent', 2.2) + box(0.7, 1.1, Z, 0.55, 0.55, 0.55, 'block') + box(1.75, 1.75, Z, 0.5, 0.5, 1.5, 'lit') + box(2.4, 2.8, Z, 0.55, 0.55, 0.55, 'lit'),
    metasploit: box(0.5, 0.5, Z, 1.4, 3, 1, 'block') + box(2.1, 0.5, Z, 1.4, 1.4, 1, 'block') + box(2.1, 2.1, Z, 1.4, 1.4, 1, 'lit') + box(0.5, 0.5, Z + 1.55, 3, 1.4, 0.9, 'lit'),
    aplikacje: box(0.6, 0.6, 0.55, 2.8, 2.8, 0.22, 'block') + box(0.6, 0.6, 1.35, 2.8, 2.8, 0.22, 'block') + box(0.6, 0.6, 2.15, 2.8, 2.8, 0.22, 'lit') + line([[1, 1, 2.37], [1, 3, 2.37]], 'accent-ink', 1.8) + line([[1.7, 1, 2.37], [1.7, 2.4, 2.37]], 'accent-ink', 1.8) + line([[2.4, 1, 2.37], [2.4, 2.8, 2.37]], 'accent-ink', 1.8),
    hasla: [0.3, 1.2, 2.1, 3].map((x, i) => box(x, 1.65, Z, 0.7, 0.7, [1.1, 1.9, 0.8, 1.5][i], i === 1 || i === 3 ? 'lit' : 'block')).join('') + line([[0.3, 3.1, Z], [3.7, 3.1, Z]], 'accent', 2),
    uprawnienia: [0, 1, 2, 3].map((i) => box(0.6, 0.5 + 0.75 * i, Z, 2.8, 0.75, 2.6 - 0.65 * i, i ? 'block' : 'lit')).join(''),
    raport: box(0.7, 0.4, Z, 2.6, 3.2, 0.3, 'block') + box(0.7, 0.4, Z + 0.45, 2.6, 3.2, 0.3, 'lit') + [1.1, 1.6, 2.1].map((x) => line([[x, 0.9, 1.15], [x, 3.1, 1.15]], 'accent-ink', 1.7)).join('') + line([[2.65, 0.9, 1.15], [2.65, 2, 1.15]], 'accent-ink', 1.7),
    logi: [0, 1, 2].map((i) => box(0.6, 0.8, Z + i * 0.95, 2.8, 2.4, 0.75, i === 2 ? 'lit' : 'block') + line(F(3.2, [[0.95, Z + i * 0.95 + 0.38], [2.2, Z + i * 0.95 + 0.38]]), i === 2 ? 'accent-ink' : 'wire', 1.7) + line(F(3.2, [[2.95, Z + i * 0.95 + 0.38], [2.96, Z + i * 0.95 + 0.38]]), 'accent', 3)).join(''),
    wykrywanie: line(circ(2, 2, Z, 1.7), 'accent', 1.5) + box(1.35, 1.35, Z, 1.3, 1.3, 1.1, 'block') + box(1.6, 1.6, Z + 1.1, 0.8, 0.8, 0.9, 'lit') + line(circ(2, 2, 2.75, 0.95), 'accent', 1.7) + line(circ(2, 2, 3.05, 0.5), 'accent', 1.7),
    ruch: box(0.4, 0.4, Z, 1, 1, 2.1, 'block') + line([[1.4, 1.6, Z], [2.7, 2.9, Z]], 'accent', 2) + box(1.55, 1.55, Z, 0.45, 0.45, 0.45, 'lit') + box(2.1, 2.1, Z, 0.45, 0.45, 0.45, 'lit') + box(2.7, 2.7, Z, 1, 1, 1.3, 'lit') + box(2.8, 0.5, Z, 0.8, 0.8, 0.5, 'block') + box(0.5, 2.8, Z, 0.8, 0.8, 0.5, 'block'),
    reagowanie: (() => { const sh = [[2, 0.5], [3.1, 1.3], [3.2, 2.9], [2, 3.3], [0.8, 2.9], [0.9, 1.3]]; const b = sh.map(([x, z]) => [x, 1.6, z]), f = sh.map(([x, z]) => [x, 2.2, z]); return poly([b[1], b[2], f[2], f[1]], 'lit-right') + poly([b[2], b[3], f[3], f[2]], 'lit-top') + poly([b[3], b[4], f[4], f[3]], 'lit-top') + poly([b[0], b[1], f[1], f[0]], 'lit-right') + poly(f, 'lit-left') + line(F(2.2, [[1.4, 1.95], [1.85, 1.45], [2.65, 2.5]]), 'accent-ink', 2.4); })(),
    webplus: panel(2.9) + poly(F(2.15, [[0.72, 0.65], [3.28, 0.65], [3.28, 3.05], [0.72, 3.05]]), 'term-bg') + line(F(2.15, [[1.5, 2.4], [1, 1.85], [1.5, 1.3]]), 'term-ink', 2) + line(F(2.15, [[2.5, 2.4], [3, 1.85], [2.5, 1.3]]), 'term-ink', 2) + line(F(2.15, [[2.2, 2.5], [1.8, 1.2]]), 'accent', 2),
    szyfry: [0, 1].flatMap((k) => [0, 1].flatMap((i) => [0, 1].map((j) => box(0.75 + i * 1.3, 0.75 + j * 1.3, Z + k * 1.3, 1.15, 1.15, 1.15, (i + j + k) % 2 ? 'lit' : 'block')))).join(''),
    forensics: box(0.4, 0.4, Z, 3.2, 3.2, 0.7, 'block') + cyl(1.9, 1.9, Z + 0.7, 1.3, 0.25, 'lit') + line(circ(1.9, 1.9, Z + 0.96, 0.8), 'accent-ink', 1.2) + cyl(1.9, 1.9, Z + 0.95, 0.35, 0.2, 'block') + line([[3.2, 3.2, 1.45], [2.3, 2.3, 1.45]], 'block-top', 3.4),
    // badges
    flaga: box(0.9, 1.6, Z, 1, 1, 0.35, 'block') + box(1.3, 2, Z + 0.35, 0.2, 0.2, 2.75, 'block') + poly(F(2.2, [[1.5, 3.4], [2.3, 3.55], [3.5, 3.25], [3.1, 2.7], [3.5, 2.05], [2.3, 2.3], [1.5, 2.15]]), 'lit-right') + poly(F(2.2, [[1.5, 3.4], [2.3, 3.55], [2.3, 2.3], [1.5, 2.15]]), 'lit-top'),
    drzwi: box(0.9, 1.2, Z, 2.2, 0.5, 2.9, 'block') + poly(F(1.7, [[1.2, Z], [2.8, Z], [2.8, 2.95], [1.2, 2.95]]), 'term-bg') + poly([[1.2, 1.7, Z], [1.75, 3.05, Z], [1.75, 3.05, 2.95], [1.2, 1.7, 2.95]], 'lit-right') + line([[1.62, 2.72, 1.6], [1.62, 2.72, 1.6]], 'accent-ink', 3) + line([[2, 1.9, Z], [2.4, 3.6, Z]], 'accent', 2),
    piec: cubes(2, 1.2, 1.35, 0.7, (i) => i === 1 || i === 2) + box(1.4, 1.4, Z + 1.2, 1.2, 1.2, 1.2, 'lit'),
    dziesiec: cubes(3, 1, 1.1, 0.4, (i) => i % 2 === 1) + box(1.5, 1.5, Z + 1, 1, 1, 1, 'lit'),
    krysztal: (() => { const t = [2, 2, 3.7], b = [2, 2, 0.6], r = 1.25, m = 2.5, A = [2 - r, 2 + r, m], B = [2 + r, 2 + r, m], C = [2 + r, 2 - r, m]; return line(circ(2, 2, Z, 1.3), 'accent', 1.5) + poly([A, B, b], 'lit-left') + poly([B, C, b], 'lit-right') + poly([A, B, t], 'lit-right') + poly([B, C, t], 'lit-top') + line([A, B, C], 'accent-ink', 1); })(),
    seria7: Array.from({ length: 7 }, (_, i) => box(0.25 + i * 0.5, 1.4, Z, 0.4, 1.2, 0.5 + i * 0.36, i > 3 ? 'lit' : 'block')).join(''),
    seria30: box(0.5, 1.7, Z, 3, 0.45, 2.9, 'lit') + poly(F(2.15, [[0.7, 0.6], [3.3, 0.6], [3.3, 2.75], [0.7, 2.75]]), 'term-bg') + Array.from({ length: 30 }, (_, i) => { const x = 0.95 + (i % 6) * 0.42, z = 2.45 - Math.floor(i / 6) * 0.4; return line(F(2.15, [[x, z], [x + 0.01, z]]), i < 18 ? 'accent' : 'term-ink', 2.6); }).join('') + line(F(2.15, [[1.2, 3.02], [1.2, 3.5]]), 'block-top', 2) + line(F(2.15, [[2.8, 3.02], [2.8, 3.5]]), 'block-top', 2),
    xp500: coins(2, 2, 5, 1.2) + line([[1.6, 1.4, 2.42], [1.6, 2.6, 2.42]], 'accent-ink', 1.7) + line([[2.4, 1.4, 2.42], [2.4, 2.6, 2.42]], 'accent-ink', 1.7),
    xp1000: coins(1.1, 1.3, 7, 0.9) + coins(2.9, 1.3, 4, 0.9) + coins(1.9, 2.9, 3, 0.9),
    dyplom: box(1.1, 1.1, Z, 1.8, 1.8, 1.1, 'block') + box(0.2, 0.2, Z + 1.35, 3.6, 3.6, 0.22, 'lit') + line([[2, 2, 1.98], [3.6, 2.6, 1.98]], 'accent-ink', 1.8) + line([[3.8, 2.7, 1.9], [3.8, 2.7, 0.9]], 'accent-ink', 1.8) + line([[3.8, 2.7, 0.8], [3.8, 2.7, 0.65]], 'accent-ink', 3.6),
    noc: poly(F(1.75, moon), 'lit-top') + poly(F(2.05, moon), 'lit-right') + [[3, 3.2], [3.4, 2.3], [2.6, 2.3]].map(([x, z]) => line(F(2.05, [[x - 0.13, z], [x + 0.13, z]]), 'accent-ink', 1.5) + line(F(2.05, [[x, z - 0.15], [x, z + 0.15]]), 'accent-ink', 1.5)).join(''),
  };
  window.art = (name, { lit = true, size = 120, cls = '' } = {}) => `<svg class="art ${lit ? '' : 'off'} ${cls}" width="${size}" height="${Math.round(size * 110 / 120)}" viewBox="0 0 120 110" aria-hidden="true">${plate}${ART[name] || ART.linux}</svg>`;

  // The lab on the learn screen: your computer, the target and the SOC server. The packets move along the cable (style.css).
  window.labScene = ({ soc = false } = {}) => {
    const { p, poly, line, box } = pen(24, 310, 78), sk = soc ? 'lit' : 'block';
    let grid = '';
    for (let i = -2; i <= 14; i += 1.6) for (let j = -2; j < 14; j += 1.6) {
      const o = Math.max(0, 1 - Math.hypot(i - 6, j + 0.8 - 6) / 8.6) * 0.8;
      if (o > 0.04) grid += line([[i, j, 0], [i, j + 1.6, 0]], 'wire', 1, o.toFixed(2)) + line([[j, i, 0], [j + 1.6, i, 0]], 'wire', 1, o.toFixed(2));
    }
    const server = box(0.6, 0.6, 0, 3.2, 3.2, 0.35, 'plate') + box(1.1, 1.1, 0.35, 2.2, 2.2, 1.5, 'block') + box(1.6, 1.6, 1.85, 1.2, 1.2, 0.9, sk)
      + line(circ(2.2, 2.2, 3.1, 0.9), soc ? 'accent' : 'wire', 1.6) + line(circ(2.2, 2.2, 3.4, 0.45), soc ? 'accent' : 'wire', 1.6);
    const rack = box(7.4, 0.6, 0, 4, 4, 0.35, 'plate') + [0, 1, 2, 3].map((i) => {
      const z = 0.35 + i * 1.25;
      return box(7.9, 1.1, z, 3, 3, 1.05, i === 3 ? 'lit' : 'block') + line(F(4.1, [[8.3, z + 0.52], [9.7, z + 0.52]]), i === 3 ? 'accent-ink' : 'wire', 2.4) + line(F(4.1, [[10.4, z + 0.52], [10.42, z + 0.52]]), 'ok', 5);
    }).join('');
    const pc = box(0.4, 7.2, 0, 4.6, 4.2, 0.35, 'plate') + box(2.3, 7.7, 0.35, 0.9, 0.7, 0.7, 'block') + box(0.8, 7.8, 0.95, 3.9, 0.4, 2.9, 'lit')
      + poly(F(8.2, [[1, 1.15], [4.5, 1.15], [4.5, 3.65], [1, 3.65]]), 'term-bg') + line(F(8.2, [[1.35, 3.2], [1.65, 2.95], [1.35, 2.7]]), 'accent', 2.2) + line(F(8.2, [[2, 2.95], [3.4, 2.95]]), 'term-ink', 2.2)
      + line(F(8.2, [[1.35, 2.3], [3.9, 2.3]]), 'term-secondary', 2.2) + line(F(8.2, [[1.35, 1.9], [3.2, 1.9]]), 'term-secondary', 2.2) + line(F(8.2, [[1.35, 1.5], [1.75, 1.5]]), 'accent', 2.6)
      + box(1.1, 9.3, 0.35, 3.1, 1.2, 0.18, 'block') + line([[1.4, 9.7, 0.53], [3.9, 9.7, 0.53]], 'wire', 1.4) + line([[1.4, 10.1, 0.53], [3.9, 10.1, 0.53]], 'wire', 1.4);
    const cable = line([[2.4, 3.9, 0], [2.4, 7.2, 0]], 'wire', 2.4) + line([[3.8, 2.2, 0], [7.4, 2.2, 0]], 'wire', 2.4) + line([[5, 9.4, 0], [9.4, 9.4, 0], [9.4, 4.6, 0]], 'accent', 3.4);
    // Every packet is drawn at the start of the cable and moved from there; without animation it stays at its own place.
    const at = (x, y) => p(x, y, 0).split(',').map(Number), start = at(5, 9.4);
    const packets = [[6, 9.4], [7.7, 9.4], [9.4, 8], [9.4, 6.2]].map((c, i) => {
      const [x, y] = at(...c);
      return `<g class="packet" style="transform:translate(${(x - start[0]).toFixed(1)}px,${(y - start[1]).toFixed(1)}px);animation-delay:${-i * 1.6}s">${box(4.75, 9.15, 0.12, 0.5, 0.5, 0.5, 'lit')}</g>`;
    }).join('');
    return `<svg class="art" viewBox="0 0 620 400" aria-hidden="true">${grid}${server}${cable}${rack}${pc}${packets}</svg>`;
  };
})();
