/* =====================================================================
 * DYNAMICS · Conical pendulum (inputs, diagrams, presets). Physics: dy/cone.js.
 * The Particle Kinetics module (dy/modPkin.js) hands the scene 'cone' to this file.
 * ===================================================================== */
(function (root) {
  'use strict';
  const { Core, UI, DY, DYUI, ConePend } = root;
  const { fmt } = Core;
  const K = DYUI.K, BOB = '#cfe0f0', D2R = Math.PI / 180;
  const SCENES = ConePend.SCENES;
  const lbl = (opt, a, b) => (opt.showP ? a : b);

  function controls(c, C, st, u) {
    const num = (sec, k, label, unit) => C.num(sec, { label, get: () => st[k], set: (v) => (st[k] = v), unit });
    let sec = C.section(c, 'String and bob');
    C.note(sec, 'The bob moves on a horizontal circle with the string at θ from the vertical.');
    num(sec, 'qL', 'Length of the string L', u.L);
    if (!u.us) C.seg(sec, { label: 'Bob given by', get: () => st.qby, set: (v) => { if (v !== st.qby) st.qW = Core.tidy(v === 'W' ? +st.qW * u.g : +st.qW / u.g, 6); st.qby = v; }, options: [['W', 'Weight W'], ['m', 'Mass m']] });
    num(sec, 'qW', st.qby === 'W' || u.us ? 'Weight of the bob W' : 'Mass of the bob m', st.qby === 'W' || u.us ? u.F : u.M);
    sec = C.section(c, 'Given');
    C.seg(sec, { get: () => st.qgiven, set: (v) => (st.qgiven = v), options: [['th', 'Angle θ'], ['v', 'Speed v']] });
    if (st.qgiven === 'v') num(sec, 'qv', 'Speed of the bob v', u.V); else num(sec, 'qth', 'Angle of the string from the vertical θ', '°');
    num(sec, 'qTall', 'Allowable tension (0 = none; gives the largest W)', u.F);
  }
  function diagram(c, C, st) {
    C.toggle(c, { label: 'Free-body diagram of the bob', get: () => st.fbd !== false, set: (v) => (st.fbd = v), rebuild: false });
    C.toggle(c, { label: 'Velocity and acceleration arrows', get: () => st.showV !== false, set: (v) => (st.showV = v), rebuild: false });
    C.toggle(c, { label: 'Top view of the circle', get: () => st.top !== false, set: (v) => (st.top = v), rebuild: false });
  }
  const cap2D = () => 'Conical pendulum: side view, top view and free-body diagram';
  const plotCaption = () => 'Tension and speed against the angle θ';
  const hint = () => 'Press Play to watch the bob go round (one turn per loop). The string is black; forces are red, the velocity green and the acceleration (toward the centre) magenta.';
  const legend = () => [[K.force, 'Force'], [K.vel, 'Velocity'], [K.acc, 'Acceleration'], [K.ink, 'String', 'ln']];
  const phase = (g, uN) => (uN === undefined ? 0 : 2 * Math.PI * uN);

  function draw2D(svg, g, opt, uN, st) {
    const u = g.u, L = 4, th = g.th, R = L * Math.sin(th), H = L * Math.cos(th), ph = phase(g, uN), top = st.top !== false, fb = st.fbd !== false;
    const xr = top ? R + 1.2 + 2 * Math.max(R, 1.2) + 1.6 : R + 1.6;
    const D = UI.Draw2D(svg, { xmin: -R - 1.6, xmax: xr + (fb ? 5.2 : 0), ymin: -H - 1.6, ymax: 1.2 }, { pad: 22 });
    // side view: support, axis, string, the circle seen edge on, the bob at its projection
    D.poly([[-0.9, 0], [0.9, 0], [0.9, 0.3], [-0.9, 0.3]], { fill: 'url(#hatch)', stroke: COLs(), sw: 1 });
    D.line([0, 0], [0, -H - 0.6], { stroke: K.ink, sw: 1, dash: '6 4' });
    D.line([-R, -H], [R, -H], { stroke: '#9aa5b1', sw: 1, dash: '4 4' });
    const bx = R * Math.cos(ph), bob = [bx, -H];
    D.line([0, 0], bob, { stroke: K.ink, sw: 2.4 });
    D.circle(bob, 0.32, { fill: BOB, stroke: K.edge, sw: 1.6 });
    D.arc([0, 0], 46, -90, -90 + (bx >= 0 ? 1 : -1) * th / D2R, `θ = ${fmt(th / D2R)}°`, { color: K.ink });
    D.text([R / 2 + 0.25, -H / 2], lbl(opt, `L = ${fmt(g.L)} ${u.L}`, 'L'), { dx: 4, color: K.ink, size: 11.5, weight: 600 });
    D.text([0, -H], lbl(opt, `r = ${fmt(g.r)} ${u.L}`, 'r'), { anchor: 'middle', dy: 18, color: K.ink, size: 11.5, weight: 600 });
    if (st.showV !== false) {
      DYUI.vec(D, bob, [-Math.sign(bx || 1), 0], 55, { color: K.acc, label: lbl(opt, `a_n = ${fmt(g.v * g.v / g.r)} ${u.A}`, 'a_n'), size: 11, anchor: bx >= 0 ? 'end' : 'start', ldx: bx >= 0 ? -4 : 4, ldy: 16 });
    }
    DYUI.title(D, 12, 20, uN === undefined ? `Side view, period ${fmt(g.P)} s` : `t = ${fmt(g.P * uN)} s of ${fmt(g.P)} s`);
    // top view: the circle with the bob going round and its velocity
    if (top) {
      const S = Math.max(R, 1.2), cx = R + 1.2 + S, cy = -H / 2, p = [cx + S * Math.cos(ph), cy + S * Math.sin(ph)];
      const pts = []; for (let i = 0; i <= 72; i++) { const a = (2 * Math.PI * i) / 72; pts.push([cx + S * Math.cos(a), cy + S * Math.sin(a)]); }
      D.pline(pts, { stroke: '#9aa5b1', sw: 1.2, dash: '4 4' });
      D.line([cx, cy], p, { stroke: K.ink, sw: 2 }); D.circle([cx, cy], 0.08, { fill: K.ink });
      D.circle(p, 0.3, { fill: BOB, stroke: K.edge, sw: 1.6 });
      if (st.showV !== false) DYUI.vec(D, p, [-Math.sin(ph), Math.cos(ph)], 55, { color: K.vel, label: lbl(opt, `v = ${fmt(g.v)} ${u.V}`, 'v'), size: 11 });
      D.text([cx, cy - S], 'Top view', { anchor: 'middle', dy: 20, color: K.ink, size: 12, weight: 700 });
    }
    // free-body diagram of the bob
    if (fb) {
      const x0 = xr + 3.2, y0 = -H / 2, mx = Math.max(g.T, g.W), sc = 1.5 / mx;
      D.circle([x0, y0], 0.25, { fill: BOB, stroke: K.edge, sw: 1.4 });
      D.arrow([x0, y0], [x0 - g.T * Math.sin(th) * sc, y0 + g.T * Math.cos(th) * sc], { color: K.force, w: 2.4, head: 10 });
      D.text([x0 - g.T * Math.sin(th) * sc, y0 + g.T * Math.cos(th) * sc], lbl(opt, `T = ${fmt(g.T)} ${u.F}`, 'T'), { anchor: 'end', dx: -4, color: K.force, size: 11.5, weight: 700 });
      D.arrow([x0, y0], [x0, y0 - g.W * sc], { color: K.force, w: 2.4, head: 10 });
      D.text([x0, y0 - g.W * sc], lbl(opt, `W = ${fmt(g.W)} ${u.F}`, 'W'), { anchor: 'middle', dy: 14, color: K.force, size: 11.5, weight: 700 });
      D.text([x0, y0 + 1.75], 'Free body', { anchor: 'middle', color: K.ink, size: 12, weight: 700 });
    }
    return true;
  }
  const COLs = () => (UI.COL && UI.COL.support) || '#7f8c8d';

  function plot(svg, g) {
    const u = g.u, gg = u.g, T = [], V = [];
    for (let i = 1; i <= 80; i++) { const a = (85 * i) / 80 * D2R; T.push([a / D2R, g.W / Math.cos(a)]); V.push([a / D2R, Math.sqrt(gg * g.L * Math.sin(a) * Math.tan(a))]); }
    const cap = (pts) => pts.filter(([, y]) => y <= 6 * Math.max(pts[0][1], 1e-9) || y <= 4 * (pts === T ? g.T : g.v));
    return DYUI.stack(svg, [
      { label: `T (${u.F})`, color: K.force, pts: cap(T), marks: [{ x: g.th / D2R, y: g.T, label: `T = ${fmt(g.T)}` }] },
      { label: `v (${u.V})`, color: K.vel, pts: cap(V), marks: [{ x: g.th / D2R, y: g.v, label: `v = ${fmt(g.v)}` }] },
    ], { xlabel: 'θ (°)', xmin: 0, xmax: 85, cursor: g.th / D2R });
  }

  function draw3D(v, g, uN) {
    const L = 4, th = g.th, R = L * Math.sin(th), H = L * Math.cos(th), ph = phase(g, uN), top = H + 0.5;
    v.box(-1, top, -1, 1, top + 0.25, 1, '#d5dbe1', 1, K.edge);
    const ring = []; for (let i = 0; i <= 48; i++) { const a = (2 * Math.PI * i) / 48; ring.push([R * Math.cos(a), 0.5, R * Math.sin(a)]); }
    v.line(ring, '#9aa5b1', 1.2);
    v.line([[0, top, 0], [0, 0.3, 0]], '#9aa5b1', 1);
    const b = [R * Math.cos(ph), 0.5, R * Math.sin(ph)];
    v.line([[0, top, 0], b], K.ink, 2.4);
    DYUI.sphere(v, b, 0.3, BOB);
    DYUI.arrow3(v, b, DYUI.add(b, [-Math.sin(ph) * 1.4, 0, Math.cos(ph) * 1.4]), K.vel, 2.4);
    v.label(DYUI.add(b, [-Math.sin(ph) * 1.6, 0.2, Math.cos(ph) * 1.6]), `v = ${fmt(g.v)} ${g.u.V}`, K.vel);
    v.label([0.2, top - 0.5, 0], `θ = ${fmt(th / D2R)}°`, K.ink);
    v.setBounds([-R - 1, 0, -R - 1], [R + 1, top + 0.4, R + 1]);
  }

  const presets = (P0) => [
    { name: 'Test: CE Ref 6 Nov 2024 #13–14, conical pendulum, L = 450 mm, W = 600 N at 30° (T = 692.8 N, max W = 1082.5 N)', units: 'SI',
      state: P0({ scene: 'cone', qL: 0.45, qby: 'W', qW: 600, qgiven: 'th', qth: 30, qTall: 1250 }),
      expect: [{ k: 'Tension in the string T', v: 692.82 }, { k: 'Largest bob weight W_max', v: 1082.53 }] },
    { name: 'Test: CE Ref 6 Nov 2024 #15, conical pendulum at v = 2.5 m/s (θ = 58.85°, centrifugal force 992.6 N)', units: 'SI',
      state: P0({ scene: 'cone', qL: 0.45, qby: 'W', qW: 600, qgiven: 'v', qv: 2.5, qTall: 0 }),
      expect: [{ k: 'Angle of the string θ', v: 58.85 }, { k: 'Centrifugal (centripetal) force m v²/r', v: 992.6 }] },
    { name: 'Ball of 0.5 kg whirled on a 1 m cord at 45°', units: 'SI',
      state: P0({ scene: 'cone', qL: 1, qby: 'm', qW: 0.5, qgiven: 'th', qth: 45, qTall: 0 }) },
    { name: 'Edge: string angle of 90° (fails on purpose)', units: 'SI', fails: true,
      state: P0({ scene: 'cone', qgiven: 'th', qth: 90 }) },
  ];

  root.DConeUI = { SCENES, controls, diagram, cap2D, plotCaption, hint, legend, draw2D, plot, draw3D, presets };
})(window);
