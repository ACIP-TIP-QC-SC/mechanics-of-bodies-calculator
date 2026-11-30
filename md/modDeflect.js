/* =====================================================================
 * MECHANICS OF DEFORMABLE BODIES · M5 Beam Deflection
 * (inputs, diagrams, presets). Physics: md/deflect.js.
 * ===================================================================== */
(function (root) {
  'use strict';
  const { Core, UI, Charts, Deflect, BeamStress, MD, MDUI } = root;
  const { fmt } = Core;
  const { COL } = UI;
  const T = Charts.text, svgEl = UI.svgEl;
  const LCOL = COL.load, RCOL = COL.react, DCOL = '#0f8a7e', EDGE = '#4a5661', BODY = '#b9c2cb', SLOPE = '#8e6c1f', ACC = COL.accent;

  const M = { id: 'deflect', title: 'Beam Deflection', defaults: Deflect.defaults, units: 'SI' };
  const S = () => M.state;
  const mode = () => S().mode;
  const kD = () => (S()._k === undefined ? 1 : S()._k);
  const on = () => S().defl !== false;

  /* ------------------------------------------------------------------ */
  /* Inputs                                                             */
  /* ------------------------------------------------------------------ */
  M.controls = function (c, C) {
    const st = S(), U = Core.UNITS[M.units], sys = M.units, fu = Deflect.FU[sys].includes(st.fu) ? st.fu : Deflect.FU[sys][0], u = MD.units(U, fu), b = st.bm;
    const num = (s2, o, k, label, unit) => C.num(s2, { label, get: () => o[k], set: (v) => (o[k] = v), unit });
    let sec = C.section(c, 'Problem');
    C.select(sec, { label: 'Method', get: () => st.mode, set: (v) => { st.mode = v; delete st._k; }, options: [['curve', 'Integration (elastic curve)'], ['super', 'Superposition of standard cases'], ['indet', 'Indeterminate beam (redundants)']] });
    C.seg(sec, { label: 'Force unit', get: () => fu, set: (v) => (st.fu = v), options: Deflect.FU[sys].map((f) => [f, f]) });
    sec = C.section(c, 'Stiffness EI');
    C.seg(sec, { label: 'EI is', get: () => st.ei, set: (v) => (st.ei = v), options: [['num', 'Given (E and I)'], ['unit', 'Left as EI'], ['meas', 'From a measured deflection']] });
    if (st.ei === 'num') {
      MDUI.material(C, sec, st, sys, { E: 'E' });
      num(sec, st, 'E', 'Modulus of elasticity E', u.MOD);
      C.seg(sec, { label: 'I from', get: () => st.Isrc, set: (v) => (st.Isrc = v), options: [['typed', 'Typed in'], ['W', 'W table'], ['section', 'A section shape']] });
      if (st.Isrc === 'W') C.select(sec, { label: 'W shape (bending about x)', get: () => st.W, set: (v) => (st.W = v), options: BeamStress.WT.map((w) => [w.name, `${w.name}, I = ${fmt(w.Ix)} in⁴`]) });
      else if (st.Isrc === 'section') {
        if (!st.sec) st.sec = Object.assign(BeamStress.defaults().sec, { src: 'shape', shape: 'rect', b: 100, h: 200 });
        const q = st.sec;
        C.select(sec, { label: 'Shape', get: () => q.shape, set: (v) => { q.src = 'shape'; q.shape = v; }, options: [['rect', 'Rectangle b × h'], ['circle', 'Solid circle D'], ['pipe', 'Pipe (round tube) D, t'], ['box', 'Box (square or rectangular tube)'], ['I', 'I section']] });
        const dims = { rect: [['b', 'Width b'], ['h', 'Depth h']], circle: [['D', 'Diameter D']], pipe: [['D', 'Outside diameter D'], ['t', 'Wall t']], box: [['bf', 'Width b'], ['d', 'Depth d'], ['t', 'Wall t']], I: [['bf', 'Flange width b_f'], ['d', 'Depth d'], ['tf', 'Flange t_f'], ['tw', 'Web t_w']] }[q.shape] || [];
        if (q.shape === 'pipe' && !(q.bf > 0)) q.bf = q.D;
        dims.forEach(([k, lb]) => num(sec, q, k, lb, u.S));
        if (q.shape === 'pipe') { q.bf = q.D; q.d = q.D; }
        C.note(sec, 'The largest bending stress |M|max·c/I is added to the results.');
      } else num(sec, st, 'I', 'Moment of inertia I', u.I);
    } else if (st.ei === 'meas') {
      if (!st.meas) st.meas = { x: b.L / 2, v: 10 };
      num(sec, st.meas, 'x', 'Deflection measured at x', u.L);
      num(sec, st.meas, 'v', 'Measured deflection (downward)', u.S);
      C.note(sec, 'EI = (EI·v at x)/v measured; every other slope and deflection then uses that EI.');
    } else C.note(sec, 'Slopes and deflections are given as a number over EI, as in the book when EI is "constant".');
    sec = C.section(c, 'Beam');
    num(sec, b, 'L', 'Length L', u.L);
    C.list(sec, {
      items: b.sups, max: 5, min: 1, color: () => '#d9efe2', title: (it, i) => `Support ${'ABCDE'[i] || i + 1}: ${{ pin: 'Pin', roller: 'Roller', fixed: 'Fixed', spring: 'Spring', post: 'Post (column)', girder: 'Resting on a girder' }[it.type]}`,
      fields: (it) => [{ key: 'type', label: 'Type', options: [['pin', 'Pin'], ['roller', 'Roller'], ['fixed', 'Fixed'], ['spring', 'Spring'], ['post', 'Post (EA/L)'], ['girder', 'Girder under it']], onset: (x) => { if (x.type === 'spring' && !(x.k > 0)) { x.k = 1; x.kin = 'stiff'; } if (x.type === 'post' && !(x.Ep > 0)) Object.assign(x, { Ep: +st.E || 200, Ap: 1000, Lp: 3 }); if (x.type === 'girder' && !(x.Eg > 0)) Object.assign(x, { Eg: +st.E || 200, Ig: 100e6, Lg: 6, ag: 3 }); } }, { key: 'x', label: 'At x', unit: u.L }]
        .concat(it.type === 'spring' ? [{ key: 'kin', label: 'Given as', options: [['stiff', 'Stiffness k'], ['flex', 'Flexibility (per unit force)']] }, it.kin === 'flex' ? { key: 'f', label: 'Flexibility', unit: `${u.S}/${u.F}` } : { key: 'k', label: 'Stiffness k', unit: `${u.F}/${u.S}` }]
          : it.type === 'post' ? [{ key: 'Ep', label: 'Post E', unit: u.MOD }, { key: 'Ap', label: 'Post area A', unit: u.A }, { key: 'Lp', label: 'Post length', unit: u.L, wide: true }]
            : it.type === 'girder' ? [{ key: 'Eg', label: 'Girder E', unit: u.MOD }, { key: 'Ig', label: 'Girder I', unit: u.I }, { key: 'Lg', label: 'Girder span', unit: u.L }, { key: 'ag', label: 'Beam rests at a from its end', unit: u.L }] : []),
      add: [['Support', () => ({ type: 'roller', x: b.L })], ['Spring', () => ({ type: 'spring', x: b.L, k: 1, kin: 'stiff' })]],
    });
    C.note(sec, 'Supports are lettered A, B, C… from the left. A spring, post or girder pushes up by R = −k·v; a girder support is a simply supported girder with k = 3EIL/(a²b²) where the beam rests on it.');
    if (!b.hinges) b.hinges = [];
    const hz = b.hinges.map((h, i) => (typeof h === 'object' ? h : (b.hinges[i] = { x: h })));
    C.list(sec, { items: hz, max: 3, color: () => '#efe3c4', title: (it, i) => `Internal hinge ${i + 1}`, fields: () => [{ key: 'x', label: 'At x', unit: u.L }], add: [['Hinge', () => ({ x: b.L / 2 })]] });
    sec = C.section(c, 'Loads');
    C.list(sec, {
      items: b.loads, max: 6, min: 1, color: () => '#f6dcd6', title: (it, i) => `Load ${i + 1}: ${{ point: 'Force (down)', dist: 'Distributed load (down)', couple: 'Couple' }[it.kind]}`,
      fields: (it) => it.kind === 'point' ? [{ key: 'x', label: 'At x', unit: u.L }, { key: 'P', label: 'Force P', unit: u.F }]
        : it.kind === 'couple' ? [{ key: 'x', label: 'At x', unit: u.L }, { key: 'M', label: 'Couple M', unit: u.FL }, { key: 'dir', label: 'Turns', options: [['ccw', 'Counterclockwise'], ['cw', 'Clockwise']], wide: true }]
          : [{ key: 'x1', label: 'From x₁', unit: u.L }, { key: 'x2', label: 'To x₂', unit: u.L }, { key: 'w1', label: 'w at x₁', unit: u.W }, { key: 'w2', label: 'w at x₂', unit: u.W }],
      add: [['Force', () => ({ kind: 'point', x: b.L / 2, P: 10, x1: 0, x2: 0, w1: 0, w2: 0, M: 0, dir: 'ccw' })], ['Distributed', () => ({ kind: 'dist', x1: 0, x2: b.L, w1: 5, w2: 5, x: 0, P: 0, M: 0, dir: 'ccw' })], ['Couple', () => ({ kind: 'couple', x: b.L / 2, M: 10, dir: 'ccw', x1: 0, x2: 0, w1: 0, w2: 0, P: 0 })]],
    });
    sec = C.section(c, 'Point of interest');
    num(sec, st, 'at', 'Find θ and v at x', u.L);
    num(sec, st, 'limN', 'Allowed deflection L/n: n (0 = none)', '');
    C.toggle(sec, { label: 'Count horizontal reactions (pin 2, roller 1, fixed 3, minus 3) for the degree of indeterminacy', get: () => !!st.countH, set: (v) => (st.countH = v) });
  };
  M.diagram = function (c, C) {
    const st = S();
    C.toggle(c, { label: 'Show the deflected shape (exaggerated)', get: () => st.defl !== false, set: (v) => { st.defl = v; delete st._k; } });
    C.toggle(c, { label: 'Show the V and M diagrams', get: () => st.vm !== false, set: (v) => (st.vm = v) });
    C.toggle(c, { label: 'Show the slope diagram', get: () => st.sl !== false, set: (v) => (st.sl = v) });
  };
  M.compute = (U) => Deflect.solve(S(), U);
  M.onUnits = (from, to) => Deflect.convertState(S(), from, to);
  M.toggle = 'Values on the diagram';
  M.cap2D = () => 'Beam, elastic curve and diagrams';
  M.cap3D = () => '3D beam';
  M.hint = () => ({
    curve: 'The elastic curve is drawn far larger than it is. The slope is zero where the deflection is largest. Press Play to watch the beam deflect.',
    super: 'Each load is solved on its own and the slopes and deflections are added. Press Play to watch the beam deflect.',
    indet: 'The redundant supports are removed, then put back with the forces that stop them moving. Press Play to watch the beam deflect.',
  }[mode()]);
  M.legend = () => [[LCOL, 'Loads'], [RCOL, 'Reactions'], [DCOL, 'Elastic curve', 'ln']].concat(S().vm !== false ? [[COL.shear, 'Shear V', 'sq'], [COL.moment, 'Moment M', 'sq']] : [], S().sl !== false ? [[SLOPE, 'Slope θ', 'ln']] : [], [[ACC, 'Point of interest', 'ln']]);
  const deflect = root.Anim.deflection(S);
  M.anim = () => (on() ? deflect : null);

  /* ------------------------------------------------------------------ */
  /* 2D                                                                 */
  /* ------------------------------------------------------------------ */
  function arrowP(parent, x1, y1, x2, y2, color, w, hs) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    svgEl('line', { x1, y1, x2: x2 - ux * hs * 0.8, y2: y2 - uy * hs * 0.8, stroke: color, 'stroke-width': w }, parent);
    svgEl('polygon', { points: `${x2},${y2} ${x2 - ux * hs - uy * hs * 0.42},${y2 - uy * hs + ux * hs * 0.42} ${x2 - ux * hs + uy * hs * 0.42},${y2 - uy * hs - ux * hs * 0.42}`, fill: color }, parent);
  }
  M.draw2D = function (svg, res, U, opt) {
    const g = res.geo, u = g.u, L = g.L;
    const { W, H } = Charts.clear(svg);
    const defs = svgEl('defs', {}, svg), pat = svgEl('pattern', { id: 'hatch', width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    svgEl('rect', { width: 8, height: 8, fill: '#d5dbe1' }, pat); svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: '#7f8c8d', 'stroke-width': 2 }, pat);
    const fixR = g.sups.some((s) => s.type === 'fixed' && s.x > L - 1e-9), fixL = g.sups.some((s) => s.type === 'fixed' && s.x < 1e-9);
    const ml = fixL ? 100 : 70, mr = fixR ? 100 : 36, pw = W - ml - mr, X = (x) => ml + (x / L) * pw;
    svg._inv = (sx, sy) => [((sx - ml) / pw) * L, sy];
    const vm = S().vm !== false, sl = S().sl !== false, nP = 1 + (vm ? 2 : 0) + (sl ? 1 : 0);
    const topH = Math.max(150, Math.min(H * 0.3, 210)), gap = 14, bot = 40, ph = (H - topH - bot - gap * nP) / nP;
    const grp = svgEl('g', {}, svg), yb = 10 + topH * 0.55, bt = 6;
    const k = on() ? kD() : 0, vmx = Math.abs(g.vmax.v) || 1, dp = (x) => (-g.res.v(x) / vmx) * 26 * k;
    // distributed loads
    const wmax = Math.max(1e-12, ...g.loads.filter((q) => q.kind === 'dist').map((d) => Math.max(Math.abs(d.w1), Math.abs(d.w2))));
    g.loads.forEach((d) => {
      if (d.kind !== 'dist') return;
      const hh = (w) => 6 + 24 * (Math.abs(w) / wmax), xa = X(d.x1), xb = X(d.x2), n = Math.max(2, Math.round((xb - xa) / 18)), y0 = (x) => yb - bt + dp(x);
      const top = [], bo = [];
      for (let i = 0; i <= n; i++) { const t = i / n, x = d.x1 + (d.x2 - d.x1) * t, w = d.w1 + (d.w2 - d.w1) * t; top.push(`${X(x)},${y0(x) - hh(w)}`); bo.unshift(`${X(x)},${y0(x)}`); }
      svgEl('polygon', { points: top.concat(bo).join(' '), fill: LCOL, 'fill-opacity': 0.12, stroke: LCOL, 'stroke-width': 1.2 }, grp);
      for (let i = 0; i <= n; i++) { const t = i / n, x = d.x1 + (d.x2 - d.x1) * t, w = d.w1 + (d.w2 - d.w1) * t; if (hh(w) > 8) arrowP(grp, X(x), y0(x) - hh(w), X(x), y0(x), LCOL, 1.2, 5); }
      if (opt.showP) T(grp, (xa + xb) / 2, y0((d.x1 + d.x2) / 2) - hh(Math.max(d.w1, d.w2)) - 6, d.w1 === d.w2 ? `${fmt(d.w1)} ${u.W}` : `${fmt(d.w1)} to ${fmt(d.w2)} ${u.W}`, { anchor: 'middle', color: LCOL, size: 11 });
    });
    // beam: straight outline, and the bent beam coloured by the size of the deflection
    svgEl('rect', { x: X(0), y: yb - bt, width: pw, height: 2 * bt, fill: k ? 'none' : BODY, stroke: EDGE, 'stroke-width': 1, 'stroke-dasharray': k ? '4 3' : null, opacity: k ? 0.5 : 1 }, grp);
    if (k) {
      const nb = 80;
      for (let i = 0; i < nb; i++) { const x0 = (L * i) / nb, x1 = (L * (i + 1)) / nb, c = root.Anim.contour((k * Math.abs(g.res.v((x0 + x1) / 2))) / vmx); svgEl('polygon', { points: `${X(x0)},${yb - bt + dp(x0)} ${X(x1) + 0.4},${yb - bt + dp(x1)} ${X(x1) + 0.4},${yb + bt + dp(x1)} ${X(x0)},${yb + bt + dp(x0)}`, fill: c }, grp); }
      const pts = []; for (let i = 0; i <= 160; i++) { const x = (L * i) / 160; pts.push(`${X(x).toFixed(1)},${(yb + dp(x)).toFixed(1)}`); }
      svgEl('polyline', { points: pts.join(' '), fill: 'none', stroke: DCOL, 'stroke-width': 1.6 }, grp);
    }
    // point forces and couples
    g.loads.forEach((q) => {
      const x = X(q.x), y = yb - bt + (q.kind === 'dist' ? 0 : dp(q.x));
      if (q.kind === 'point' && q.P) { const up = q.P < 0; arrowP(grp, x, up ? y + 2 * bt + 40 : y - 40, x, up ? y + 2 * bt : y, LCOL, 2.4, 10); if (opt.showP) T(grp, x, up ? y + 2 * bt + 52 : y - 44, `${fmt(Math.abs(q.P))} ${u.F}`, { anchor: 'middle', color: LCOL, size: 11.5, weight: 700 }); }
      if (q.kind === 'couple' && q.M) { const ccw = (q.dir === 'cw') === (q.M < 0); const cy = yb + dp(q.x); svgEl('path', { d: `M${x + 14},${cy + 8} A16,16 0 1,${ccw ? 0 : 1} ${x - 14},${cy + 8}`, fill: 'none', stroke: COL.couple, 'stroke-width': 2.2 }, grp); arrowP(grp, ccw ? x - 10 : x + 10, cy + 13, ccw ? x - 14 : x + 14, cy + 8, COL.couple, 2.2, 8); if (opt.showP) T(grp, x, cy - 22, `${fmt(Math.abs(q.M))} ${u.FL}`, { anchor: 'middle', color: COL.couple, size: 11.5, weight: 700 }); }
    });
    // supports and reactions
    g.sups.forEach((s, i) => {
      const x = X(s.x), sy = yb + bt;
      if (s.type === 'fixed') {
        const right = s.x > L / 2; svgEl('rect', { x: right ? x : x - 12, y: yb - 30, width: 12, height: 60, fill: 'url(#hatch)', stroke: COL.support, 'stroke-width': 1.2 }, grp);
        T(grp, right ? x + 6 : x - 6, yb - 36, s.label, { anchor: 'middle', size: 12.5, weight: 700 });
      } else {
        if (s.type === 'spring' || s.type === 'post' || s.type === 'girder') {
          // elastic support: a zigzag spring down to the ground
          const zz = []; for (let k = 0; k <= 8; k++) zz.push(`${x + (k === 0 || k === 8 ? 0 : k % 2 ? -7 : 7)},${sy + 2 + k * 3.2}`);
          svgEl('polyline', { points: zz.join(' '), fill: 'none', stroke: COL.support, 'stroke-width': 1.6 }, grp);
          svgEl('line', { x1: x - 14, y1: sy + 30, x2: x + 14, y2: sy + 30, stroke: COL.support, 'stroke-width': 1.4 }, grp);
          T(grp, x + (s.x > L / 2 ? 14 : -14), sy + 13, s.label, { anchor: s.x > L / 2 ? 'start' : 'end', size: 12.5, weight: 700 });
          const R = g.rx[i]; if (Math.abs(R) > 1e-12 && opt.showP) T(grp, x + 10, sy + 44, `${fmt(Math.abs(R))} ${u.F}`, { anchor: 'start', color: RCOL, size: 11, weight: 700 });
          return;
        }
        if (s.type === 'pin') svgEl('polygon', { points: `${x},${sy} ${x - 10},${sy + 16} ${x + 10},${sy + 16}`, fill: '#e8eef1', stroke: COL.support, 'stroke-width': 1.4 }, grp);
        else svgEl('circle', { cx: x, cy: sy + 8, r: 8, fill: '#e8eef1', stroke: COL.support, 'stroke-width': 1.4 }, grp);
        svgEl('line', { x1: x - 14, y1: sy + 16, x2: x + 14, y2: sy + 16, stroke: COL.support, 'stroke-width': 1.4 }, grp);
        T(grp, x + (s.x > L / 2 ? 14 : -14), sy + 13, s.label, { anchor: s.x > L / 2 ? 'start' : 'end', size: 12.5, weight: 700 });
      }
      const R = g.rx[i];
      if (Math.abs(R) > 1e-12) { const ya = sy + 22 + (s.type === 'fixed' ? 6 : 0); arrowP(grp, x + (s.type === 'fixed' ? (s.x > L / 2 ? 22 : -22) : 0), R > 0 ? ya + 30 : ya, x + (s.type === 'fixed' ? (s.x > L / 2 ? 22 : -22) : 0), R > 0 ? ya : ya + 30, RCOL, 2, 8); if (opt.showP) T(grp, x + (s.type === 'fixed' ? (s.x > L / 2 ? 28 : -28) : 6), ya + 26, `${fmt(Math.abs(R))} ${u.F}`, { anchor: s.type === 'fixed' && s.x < L / 2 ? 'end' : 'start', color: RCOL, size: 11, weight: 700 }); }
      if (s.type === 'fixed' && Math.abs(g.rm[i]) > 1e-12 && opt.showP) T(grp, x + (s.x > L / 2 ? 16 : -16), yb - 50, `M = ${fmt(Math.abs(g.rm[i]))} ${u.FL} ${g.rm[i] > 0 ? '↺' : '↻'}`, { anchor: s.x > L / 2 ? 'start' : 'end', color: RCOL, size: 11, weight: 700 });
    });
    (g.hinges || []).forEach((hx) => { svgEl('circle', { cx: X(hx), cy: yb + dp(hx), r: 5, fill: '#fff', stroke: EDGE, 'stroke-width': 1.6 }, grp); if (opt.showP) T(grp, X(hx), yb + dp(hx) - 10, 'hinge', { anchor: 'middle', size: 10.5, color: EDGE }); });
    // point of interest
    const xp = X(g.xP);
    svgEl('line', { x1: xp, y1: 14, x2: xp, y2: H - bot + 4, stroke: ACC, 'stroke-width': 1.2, 'stroke-dasharray': '5 4', opacity: 0.8 }, grp);
    if (opt.showP) T(grp, xp, topH + 4, `θ = ${fmt(g.toT(g.xP))} ${g.tU}, v = ${fmt(g.toV(g.xP))} ${g.vU}`, { anchor: g.xP > L * 0.7 ? 'end' : g.xP < L * 0.3 ? 'start' : 'middle', color: ACC, size: 11.5, weight: 700 });
    // stacked diagrams
    const xs = []; for (let i = 0; i <= 300; i++) xs.push((L * i) / 300);
    g.cuts.forEach((c) => { if (c > 0 && c < L) xs.push(c - 1e-7 * L, c + 1e-7 * L); });
    xs.sort((a, b) => a - b);
    let y = topH + 14;
    const panel = (fn, color, label, fill, mark) => {
      const pts = xs.map((x) => [x, fn(x)]), lo = Math.min(0, ...pts.map((p) => p[1])), hi = Math.max(0, ...pts.map((p) => p[1]));
      const last = y + ph + gap >= H - bot - 1;
      const F = Charts.frame(svg, { x: X(0), y, w: pw, h: ph, xmin: 0, xmax: L, ymin: lo, ymax: hi, ylabel: label, ycolor: color, yside: 50, padY: 0.22, xticks: last ? undefined : false, xlabel: last ? `x (${u.L})` : undefined });
      Charts.curve(F, [[0, 0]].concat(pts, [[L, 0]]), { color, fill: fill ? color : null, fop: 0.2, width: 2 });
      if (mark && opt.showP) mark(F);
      y += ph + gap;
      return F;
    };
    if (vm) {
      panel((x) => g.res.V(x), COL.shear, `V (${u.F})`, true);
      panel((x) => g.res.M(x), COL.moment, `M (${u.FL})`, true);
    }
    if (sl) panel((x) => g.toT(x) * (k || 1), SLOPE, g.ei ? 'θ (rad)' : `EIθ (${u.F}·${u.L}²)`, false, (F) => Charts.mark(F, g.xP, g.toT(g.xP) * (k || 1), fmt(g.toT(g.xP)), { color: ACC, anchor: g.xP > L * 0.7 ? 'end' : 'start', dx: g.xP > L * 0.7 ? -8 : 8 }));
    panel((x) => g.toV(x) * (k || 1), DCOL, g.ei ? `v (${u.S})` : `EIv (${u.F}·${u.L}³)`, false, (F) => { Charts.mark(F, g.vmax.x, g.toV(g.vmax.x) * (k || 1), `${fmt(g.toV(g.vmax.x))} max`, { color: DCOL, anchor: g.vmax.x > L * 0.7 ? 'end' : 'start', dx: g.vmax.x > L * 0.7 ? -8 : 8, dy: 16 }); });
  };

  /* ------------------------------------------------------------------ */
  /* 3D: the beam bent along its elastic curve                          */
  /* ------------------------------------------------------------------ */
  M.draw3D = function (v, res, U, opt) {
    const g = res.geo, L = g.L, sc = 10 / L, k = on() ? kD() : 0, vmx = Math.abs(g.vmax.v) || 1, hb = 0.32, wb = 0.5, n = 60;
    const dy = (x) => (g.res.v(x) / vmx) * 1.1 * k;
    for (let i = 0; i < n; i++) {
      const x0 = (L * i) / n, x1 = (L * (i + 1)) / n, c = k ? root.Anim.contour((k * Math.abs(g.res.v((x0 + x1) / 2))) / vmx) : BODY;
      const p = (x, y, z) => [x * sc, y + dy(x), z];
      [[[x0, hb, -wb], [x1, hb, -wb], [x1, hb, wb], [x0, hb, wb], [0, 1, 0]], [[x0, -hb, wb], [x1, -hb, wb], [x1, -hb, -wb], [x0, -hb, -wb], [0, -1, 0]], [[x0, -hb, wb], [x1, -hb, wb], [x1, hb, wb], [x0, hb, wb], [0, 0, 1]], [[x0, hb, -wb], [x1, hb, -wb], [x1, -hb, -wb], [x0, -hb, -wb], [0, 0, -1]]]
        .forEach((f) => v.face(f.slice(0, 4).map((q) => p(...q)), c, 1, 'fill', 1, 0, f[4]));
    }
    [[0, -1], [L, 1]].forEach(([x, s]) => v.face([[x * sc, -hb + dy(x), -wb], [x * sc, hb + dy(x), -wb], [x * sc, hb + dy(x), wb], [x * sc, -hb + dy(x), wb]], '#cfd8de', 1, EDGE, 1, 0, [s, 0, 0]));
    g.sups.forEach((s) => {
      const x = s.x * sc;
      if (s.type === 'fixed') { const r = s.x > L / 2; v.box(r ? x : x - 0.4, -1.2, -1, r ? x + 0.4 : x, 1.2, 1, '#cfd8de', 1, EDGE, { layer: (facing) => (facing([r ? 1 : -1, 0, 0]) > 0 ? 1 : -1) }); }
      else { v.face([[x, -hb, 0], [x - 0.35, -hb - 0.55, -0.45], [x + 0.35, -hb - 0.55, -0.45]], '#9aa5ad', 1, EDGE, 1, 0, null); v.face([[x, -hb, 0], [x - 0.35, -hb - 0.55, 0.45], [x + 0.35, -hb - 0.55, 0.45]], '#9aa5ad', 1, EDGE, 1, 0, null); v.box(x - 0.5, -hb - 0.65, -0.6, x + 0.5, -hb - 0.55, 0.6, '#cfd8de', 1, EDGE); }
      v.label([x, -hb - 1, 0.7], s.label, COL.ink);
    });
    v._hs = 0.22;
    g.loads.forEach((q) => {
      if (q.kind === 'point' && q.P) { const x = q.x * sc, y0 = hb + dy(q.x); MDUI.arrow3(v, [x, y0 + 1.4, 0], [x, y0, 0], LCOL, 2.4); if (opt.showP) v.label([x, y0 + 1.6, 0], `${fmt(Math.abs(q.P))} ${g.u.F}`, LCOL); }
      if (q.kind === 'dist') { const m = Math.max(2, Math.round((q.x2 - q.x1) * sc / 0.7)); for (let i = 0; i <= m; i++) { const x = q.x1 + ((q.x2 - q.x1) * i) / m, w = q.w1 + ((q.w2 - q.w1) * i) / m, wm = Math.max(Math.abs(q.w1), Math.abs(q.w2)) || 1, h = 0.25 + 0.8 * (Math.abs(w) / wm); if (h > 0.3) MDUI.arrow3(v, [x * sc, hb + dy(x) + h, 0], [x * sc, hb + dy(x), 0], LCOL, 1.5); } if (opt.showP) v.label([((q.x1 + q.x2) / 2) * sc, hb + dy((q.x1 + q.x2) / 2) + 1.3, 0], `${fmt(Math.max(q.w1, q.w2))} ${g.u.W}`, LCOL); }
      if (q.kind === 'couple' && q.M) v.label([q.x * sc, hb + dy(q.x) + 0.8, 0], `${fmt(Math.abs(q.M))} ${g.u.FL} ${(q.dir === 'cw') === (q.M < 0) ? '↺' : '↻'}`, COL.couple);
    });
    v.autoBounds();
  };

  /* ------------------------------------------------------------------ */
  /* Presets                                                            */
  /* ------------------------------------------------------------------ */
  const sp = (type, x) => ({ type, x });
  const L = (kind, o) => Object.assign({ kind, x: 0, P: 0, M: 0, dir: 'ccw', x1: 0, x2: 0, w1: 0, w2: 0 }, o);
  const st = (mode, fu, ei, bL, sups, loads, at, o) => Object.assign({ mode, fu, ei, Isrc: 'typed', I: 100e6, W: 'W12×26', E: 200, mat: 'a36', at, bm: { L: bL, sups, loads } }, o || {});
  const SS = (l) => [sp('pin', 0), sp('roller', l)];
  M.presets = [
    { name: 'Test: Book Example 16.3, 6 kN on a 3 m span (v_max = −2.90 kN·m³/EI at 1.633 m)', units: 'SI', state: st('curve', 'kN', 'unit', 3, SS(3), [L('point', { x: 2, P: 6 })], 1.633),
      expect: [{ k: 'Largest deflection v_max', v: -2.90 }, { k: 'Where the deflection is largest, x', v: 1.633 }] },
    { name: 'Test: Book Example 16.2, W12×26 cantilever with 6 kip at the end (θ = 0.0164 rad, v = −1.97 in.)', units: 'US', state: st('curve', 'kip', 'num', 15, [sp('fixed', 15)], [L('point', { x: 0, P: 6 })], 0, { Isrc: 'W', W: 'W12×26', E: 29000 }),
      expect: [{ k: 'Slope at the point θ', v: 0.0164 }, { k: 'Deflection at the point v', v: -1.97 }] },
    { name: 'Test: Book Example 16.4, overhang with 4 kN at the end (v_C = −4 kN·m³/EI)', units: 'SI', state: st('curve', 'kN', 'unit', 3, [sp('pin', 0), sp('roller', 2)], [L('point', { x: 3, P: 4 })], 3),
      expect: [{ k: 'Deflection at the point v', v: -4 }, { k: 'Reaction at A, A_y', v: -2 }] },
    { name: 'Test: Book Example 16.7, two loads on an 8 m span added (v_C = −139, θ_A = −56 over EI)', units: 'SI', state: st('super', 'kN', 'unit', 8, SS(8), [L('dist', { x1: 0, x2: 4, w1: 2, w2: 2 }), L('point', { x: 4, P: 8 })], 4),
      expect: [{ k: 'Deflection at the point v', v: -138.7 }] },
    { name: 'Test: Book Example 16.8, cantilever with a triangular load (v_C = −244.8 kN·m³/EI)', units: 'SI', state: st('super', 'kN', 'unit', 8, [sp('fixed', 0)], [L('dist', { x1: 0, x2: 6, w1: 4, w2: 0 })], 8),
      expect: [{ k: 'Deflection at the point v', v: -244.8 }] },
    { name: 'Test: Book Example 16.12, fixed at both ends, 3 kip/ft on half (M_A = 24.75, M_B = 11.25 kip·ft)', units: 'US', state: st('indet', 'kip', 'unit', 12, [sp('fixed', 0), sp('fixed', 12)], [L('dist', { x1: 0, x2: 6, w1: 3, w2: 3 })], 6),
      expect: [{ k: 'Moment at A, M_A', v: 24.75 }, { k: 'Moment at B, M_B', v: -11.25 }] },
    { name: 'Test: propped cantilever under uniform load (R_B = 3wL/8, M_A = wL²/8)', units: 'SI', state: st('indet', 'kN', 'unit', 6, [sp('fixed', 0), sp('roller', 6)], [L('dist', { x1: 0, x2: 6, w1: 1, w2: 1 })], 3),
      expect: [{ k: 'Reaction at B, B_y', v: 2.25 }, { k: 'Moment at A, M_A', v: 4.5 }] },
    { name: 'Test: fixed-fixed beam under uniform load (wL²/12 at the ends, wL⁴/384EI at midspan)', units: 'SI', state: st('indet', 'kN', 'unit', 6, [sp('fixed', 0), sp('fixed', 6)], [L('dist', { x1: 0, x2: 6, w1: 1, w2: 1 })], 3),
      expect: [{ k: 'Moment at A, M_A', v: 3 }, { k: 'Deflection at the point v', v: -3.375 }] },
    { name: 'Continuous beam over two equal spans, uniform load', units: 'SI', state: st('indet', 'kN', 'num', 8, [sp('pin', 0), sp('roller', 4), sp('roller', 8)], [L('dist', { x1: 0, x2: 8, w1: 10, w2: 10 })], 2, { I: 80e6 }) },
    { name: 'Steel beam, 20 kN/m on a 6 m span with an overhang', units: 'SI', state: st('curve', 'kN', 'num', 7.5, [sp('pin', 0), sp('roller', 6)], [L('dist', { x1: 0, x2: 7.5, w1: 20, w2: 20 })], 3, { I: 120e6 }) },
    { name: 'Test: CE Ref 4 May 2015 #30–31, 3-m wall fixed at the base and propped at the top, 54 → 3 kN/m (M = −33.975 kN·m, V = 66.825 kN)', units: 'SI', state: st('curve', 'kN', 'unit', 3, [sp('fixed', 0), sp('roller', 3)], [L('dist', { x1: 0, x2: 3, w1: 54, w2: 3 })], 1.5),
      expect: [{ k: 'Largest negative moment', v: -33.975 }, { k: 'Largest shear |V|max', v: 66.825 }] },
    { name: 'Test: CE Ref 4 Nov 2015 #41, 4-m cantilever, 25 kN/m: upward end force that cancels the end deflection, 37.5 kN (Solve for; enter it as −P)', units: 'SI', state: st('curve', 'kN', 'num', 4, [sp('fixed', 0)], [L('dist', { x1: 0, x2: 4, w1: 25, w2: 25 }), L('point', { x: 4, P: -10 })], 4, { I: 250e6, goal: { on: true, input: 'bm.loads.1.P', targets: [{ k: 'Deflection at the point v', op: '=', v: 0, u: 'mm' }] } }),
      expect: [{ k: 'Solved input Load 2, force P', v: -37.5 }] },
    { name: 'Test: CE Ref 4 Nov 2015 #42, the same cantilever (EI = 50 000 kN·m² from 16 mm): end force that cuts the deflection by 10 mm, 23.438 kN', units: 'SI', state: st('curve', 'kN', 'num', 4, [sp('fixed', 0)], [L('dist', { x1: 0, x2: 4, w1: 25, w2: 25 }), L('point', { x: 4, P: -10 })], 4, { I: 250e6, goal: { on: true, input: 'bm.loads.1.P', targets: [{ k: 'Deflection at the point v', op: '=', v: -6, u: 'mm' }] } }),
      expect: [{ k: 'Solved input Load 2, force P', v: -23.438 }] },
    { name: 'Test: CE Ref 4 Nov 2015 #43, the same cantilever propped at midspan: R = 106.25 kN', units: 'SI', state: st('curve', 'kN', 'unit', 4, [sp('fixed', 0), sp('roller', 2)], [L('dist', { x1: 0, x2: 4, w1: 25, w2: 25 })], 4),
      expect: [{ k: 'Reaction at B, B_y', v: 106.25 }] },
    { name: 'Test: CE Ref 4 Nov 2015 #41–43, EI from the measured 16-mm end deflection: 50 000 kN·m²', units: 'SI', state: st('curve', 'kN', 'meas', 4, [sp('fixed', 0)], [L('dist', { x1: 0, x2: 4, w1: 25, w2: 25 })], 4, { meas: { x: 4, v: 16 } }),
      expect: [{ k: 'Flexural rigidity EI', v: 50000 }] },
    { name: 'Test: CE Ref 4 Nov 2017 #43, cantilever on a spring of 0.1 mm/kN, w = 18, P = 30 kN at 1 m, EI = 2500 kN·m²: R = 20.91 kN', units: 'SI', state: st('curve', 'kN', 'num', 2, [sp('fixed', 0), { type: 'spring', x: 2, kin: 'flex', f: 0.1 }], [L('dist', { x1: 0, x2: 2, w1: 18, w2: 18 }), L('point', { x: 1, P: 30 })], 2, { I: 12.5e6 }),
      expect: [{ k: 'Reaction at B, B_y', v: 20.91 }] },
    { name: 'Test: CE Ref 4 Nov 2018 #25–27, 300 × 300 × 12 tube post hit by 165 kN at 1.5 m (4.85 mm, 9.697 mm, 193.9 MPa)', units: 'SI', state: st('curve', 'kN', 'num', 2.5, [sp('fixed', 0)], [L('point', { x: 1.5, P: 165 })], 1.5, { Isrc: 'section', sec: { src: 'shape', shape: 'box', flip: false, b: 100, h: 200, bf: 300, d: 300, tf: 12, tw: 12, D: 100, t: 12, W: 'W18×40', parts: [] } }),
      expect: [{ k: 'Deflection at the point v', v: -4.85 }, { k: 'Largest deflection v_max', v: -9.697 }, { k: 'Largest bending stress', v: 193.9 }] },
    { name: 'Test: CE Ref 4 Nov 2018 #38–39, 9-m beam (12 kN/m) propped at midspan, prop taken as rigid: R = 67.5 kN, M = −30.375 kN·m (stress in the 200 × 6 pipe: 67.5 kN / 3657 mm² = 18.46 MPa)', units: 'SI', state: st('curve', 'kN', 'unit', 9, [sp('pin', 0), sp('roller', 4.5), sp('roller', 9)], [L('dist', { x1: 0, x2: 9, w1: 12, w2: 12 })], 2.25),
      expect: [{ k: 'Reaction at B, B_y', v: 67.5 }, { k: 'Largest negative moment', v: -30.375 }] },
    { name: 'Test: CE Ref 6 Apr 2025 #34–36, fixed at A and C with an internal hinge at B: degree 2 (n = R − E)', units: 'SI', state: st('curve', 'kN', 'unit', 8, [sp('fixed', 0), sp('fixed', 8)], [L('dist', { x1: 0, x2: 8, w1: 10, w2: 10 })], 2, { countH: true, bm: { L: 8, sups: [sp('fixed', 0), sp('fixed', 8)], loads: [L('dist', { x1: 0, x2: 8, w1: 10, w2: 10 })], hinges: [{ x: 4 }] } }),
      expect: [{ k: 'Degree of indeterminacy', v: 2 }] },
    { name: 'Test: CE Ref 6 Nov 2024 #34, beam fixed at A and C on a middle pin B: degree 5 (PSAD count, every reaction)', units: 'SI', state: st('curve', 'kN', 'unit', 8, [sp('fixed', 0), sp('pin', 4), sp('fixed', 8)], [L('dist', { x1: 0, x2: 8, w1: 10, w2: 10 })], 2, { countH: true }),
      expect: [{ k: 'Degree of indeterminacy', v: 5 }] },
    { name: 'Test: CE Ref 6 Nov 2024 #35–36, without B: degree 3; with C a pin instead: degree 4', units: 'SI', state: st('curve', 'kN', 'unit', 8, [sp('fixed', 0), sp('fixed', 8)], [L('dist', { x1: 0, x2: 8, w1: 10, w2: 10 })], 2, { countH: true }),
      expect: [{ k: 'Degree of indeterminacy', v: 3 }] },
    { name: 'Test: CE Ref 6 Nov 2025 #34, triangular load 0 to w on a 6-m beam fixed at both ends with R_A = 8.1 kN: w = 9 kN/m (Solve for)', units: 'SI', state: Object.assign(st('curve', 'kN', 'unit', 6, [sp('fixed', 0), sp('fixed', 6)], [L('dist', { x1: 0, x2: 6, w1: 0, w2: 5 })], 3), { goal: { on: true, input: 'bm.loads.0.w2', targets: [{ k: 'Reaction at A, A_y', op: '=', v: 8.1, u: 'kN' }] } }),
      expect: [{ k: 'Solved input Load 1, w at x₂', v: 9 }, { k: 'Reaction at B, B_y', v: 18.9 }] },
    { name: 'Test: CE Ref 6 Nov 2025 #35, the same on an 8-m beam with V_A = 7.2 kN: w = 6 kN/m (Solve for)', units: 'SI', state: Object.assign(st('curve', 'kN', 'unit', 8, [sp('fixed', 0), sp('fixed', 8)], [L('dist', { x1: 0, x2: 8, w1: 0, w2: 5 })], 4), { goal: { on: true, input: 'bm.loads.0.w2', targets: [{ k: 'Reaction at A, A_y', op: '=', v: 7.2, u: 'kN' }] } }),
      expect: [{ k: 'Solved input Load 1, w at x₂', v: 6 }, { k: 'Reaction at B, B_y', v: 16.8 }] },
    { name: 'Test: CE Ref 6 Nov 2025 #37–39, propped cantilever w = 36, L = 6 (zero shear 3.75 m from the wall, M+ = 9wL²/128, v_max at 3.47 m)', units: 'SI', state: st('curve', 'kN', 'unit', 6, [sp('fixed', 0), sp('roller', 6)], [L('dist', { x1: 0, x2: 6, w1: 36, w2: 36 })], 3),
      expect: [{ k: 'Point of zero shear 1, x', v: 3.75 }, { k: 'Largest positive moment', v: 91.125 }, { k: 'Where the deflection is largest, x', v: 3.4708 }] },
    { name: 'Test: CE Ref 6 Nov 2024 #43–45, propped cantilever w = 24, L = 4 (1.5 m, 27 kN·m, 1.686 m from the roller)', units: 'SI', state: st('curve', 'kN', 'unit', 4, [sp('roller', 0), sp('fixed', 4)], [L('dist', { x1: 0, x2: 4, w1: 24, w2: 24 })], 2),
      expect: [{ k: 'Point of zero shear 1, x', v: 1.5 }, { k: 'Largest positive moment', v: 27 }, { k: 'Where the deflection is largest, x', v: 1.6859 }] },
    { name: 'Test: CE Ref 6 Nov 2025 #40, two equal 8-m spans, live load 12 kN/m on AB only (M+ = 49wL²/512)', units: 'SI', state: st('curve', 'kN', 'unit', 16, [sp('pin', 0), sp('roller', 8), sp('roller', 16)], [L('dist', { x1: 0, x2: 8, w1: 12, w2: 12 })], 4),
      expect: [{ k: 'Largest positive moment', v: 73.5 }, { k: 'Degree of indeterminacy', v: 1 }] },
    { name: 'Test: CE Ref 6 Nov 2025 #41, two equal 8-m spans, live load on BC only (R_C = 7wL/16)', units: 'SI', state: st('curve', 'kN', 'unit', 16, [sp('pin', 0), sp('roller', 8), sp('roller', 16)], [L('dist', { x1: 8, x2: 16, w1: 12, w2: 12 })], 12),
      expect: [{ k: 'Reaction at C, C_y', v: 42 }] },
    { name: 'Test: CE Ref 6 Nov 2025 #42, two equal 8-m spans, 15 + 12 kN/m on both (V at B = 5/8·w·L)', units: 'SI', state: st('curve', 'kN', 'unit', 16, [sp('pin', 0), sp('roller', 8), sp('roller', 16)], [L('dist', { x1: 0, x2: 16, w1: 27, w2: 27 })], 4),
      expect: [{ k: 'Largest shear |V|max', v: 135 }] },
    { name: 'Test: CE Ref 4 May 2015 #26–28, beam on a roller at A and fixed at B, w = 36, L = 8 (M_B = wL²/8, R_A = 3wL/8)', units: 'SI', state: st('indet', 'kN', 'unit', 8, [sp('roller', 0), sp('fixed', 8)], [L('dist', { x1: 0, x2: 8, w1: 36, w2: 36 })], 3),
      expect: [{ k: 'Moment at B, M_B', v: -288 }, { k: 'Reaction at A, A_y', v: 108 }, { k: 'Where the positive moment is largest', v: 3 }] },
    { name: 'Test: cantilever with a spring under its tip, 0.5 mm/kN (R = Pk/(k + 3EI/L³))', units: 'SI', state: st('curve', 'kN', 'num', 3, [sp('fixed', 0), { type: 'spring', x: 3, kin: 'flex', f: 0.5 }], [L('point', { x: 3, P: 10 })], 3, { I: 100e6 }),
      expect: [{ k: 'Reaction at B, B_y', v: 10 * 2000 / (2000 + 3 * 20000 / 27) }] },
    { name: 'Test: propped beam with an internal hinge (fixed, hinge at 4 m, roller at 6 m), 10 kN/m', units: 'SI', state: st('curve', 'kN', 'unit', 6, [sp('fixed', 0), sp('roller', 6)], [L('dist', { x1: 0, x2: 6, w1: 10, w2: 10 })], 4, { bm: { L: 6, sups: [sp('fixed', 0), sp('roller', 6)], loads: [L('dist', { x1: 0, x2: 6, w1: 10, w2: 10 })], hinges: [{ x: 4 }] } }),
      expect: [{ k: 'Reaction at B, B_y', v: 10 }, { k: 'Degree of indeterminacy', v: 0 }] },
    { name: 'Test: CE Ref 4 Nov 2017 #42, cantilever I for L/360 (Solve for I; end deflection 2800/360 mm)', units: 'SI',
      state: st('curve', 'kN', 'num', 2.8, [sp('fixed', 0)], [L('dist', { x1: 0, x2: 2.8, w1: 15, w2: 15 }), L('point', { x: 2, P: 30 })], 2.8, { I: 100e6, goal: { on: true, input: 'I', targets: [{ k: 'Deflection at the point v', op: '=', v: -2800 / 360, u: 'mm' }] } }),
      expect: [{ k: 'Solved input Moment of inertia I', v: 156.38e6 }] },
    { name: 'Edge: a beam on one pin only, free to swing (fails on purpose)', units: 'SI', fails: true, state: st('curve', 'kN', 'unit', 4, [sp('pin', 0)], [L('point', { x: 2, P: 5 })], 2) },
  ];

  /* Solve for: any load, position, E, I or length; units follow the module. */
  M.goalInputs = (st) => {
    const sys = M.units, fu = Deflect.FU[sys].includes(st.fu) ? st.fu : Deflect.FU[sys][0], u = MD.units(Core.UNITS[sys], fu);
    const UK = { P: u.F, M: u.FL, w1: u.W, w2: u.W, x: u.L, x1: u.L, x2: u.L, L: u.L, at: u.L, E: u.MOD, I: u.I, k: `${u.F}/${u.S}` };
    return root.Goal.auto(st, { at: 'point of interest x' }, { unit: (k) => UK[k] || '' });
  };
  root.MDeflect = M;
})(window);
