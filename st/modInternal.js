/* =====================================================================
 * STATICS · Internal Forces — UI: inputs, 2D and 3D diagrams, presets.
 * Every number drawn comes from the result's `geo`, never from the raw inputs.
 * ===================================================================== */
(function (root) {
  'use strict';
  const { Core, UI, Charts, Internal } = root;
  const { fmt, tidy } = Core;
  const { svgEl: s, COL } = UI;
  const T = Charts.text;
  const DEG = Math.PI / 180;

  const M = { id: 'internal', title: 'Internal Forces', defaults: Internal.defaults, units: 'SI' };
  const S = () => M.state;
  const NEWB = ['move', 'soil', 'lift', 'reverse'];
  /* isBeam: drawn as a beam; beamCtl: the beam, supports and hinges are typed in */
  const isBeam = () => S().mode === 'diagrams' || S().mode === 'cut' || NEWB.includes(S().mode);
  const beamCtl = () => S().mode === 'diagrams' || S().mode === 'cut' || S().mode === 'move';
  const cutMode = () => S().mode === 'diagrams' || S().mode === 'cut';

  /* ------------------------------------------------------------------ */
  /* Inputs                                                             */
  /* ------------------------------------------------------------------ */
  const KIND = [['point', 'Point force'], ['couple', 'Couple moment'], ['dist', 'Distributed load']];
  const KCOL = { point: '#f6c9c2', couple: '#e2cdef', dist: '#f9dcc0', pin: '#cfe8d8', roller: '#cfe8d8', fixed: '#d5dbe1' };
  function retype(q) {
    const st = S(), x = q.x !== undefined ? q.x : q.x1 !== undefined ? q.x1 : st.L / 2;
    const kind = q.kind; Object.keys(q).forEach((k) => delete q[k]); q.kind = kind;
    if (kind === 'point') Object.assign(q, { x, P: 10, ang: 90 });
    else if (kind === 'couple') Object.assign(q, { x, M: 10, dir: 'cw' });
    else Object.assign(q, { x1: Math.min(x, st.L * 0.9), x2: st.L, w1: 2, w2: 2 });
  }
  M.controls = function (c, C) {
    const st = S(), U = Core.UNITS[M.units], Lu = U.len, F = st.fu;
    let sec = C.section(c, 'Problem');
    C.select(sec, { label: 'Type of problem', get: () => st.mode, set: (v) => (st.mode = v), options: [
      ['diagrams', 'Shear and moment diagrams', 'Beams'], ['cut', 'Internal loadings at a cut', 'Beams'],
      ['move', 'Moving loads and influence lines', 'Beams'], ['soil', 'Footing on a uniform soil reaction', 'Beams'], ['lift', 'Lifting points and support positions', 'Beams'], ['reverse', 'Loads from a shear or moment diagram', 'Beams'],
      ['pipe3d', 'Pipe assembly in space: loadings at a section', 'Beams'], ['cableP', 'Cable with concentrated loads', 'Cables'], ['cableU', 'Cable with a uniform load (parabola)', 'Cables'], ['catenary', 'Cable under its own weight (catenary)', 'Cables']] });
    C.seg(sec, { label: 'Force unit', get: () => st.fu, set: (v) => (st.fu = v), options: U.forces.map((f) => [f, f]) });
    if (NEWB.includes(st.mode) && st.mode !== 'move') newControls(c, C, st, Lu, F);
    else if (beamCtl()) {
      const big = M.units === 'US';
      sec = C.section(c, 'Beam');
      C.slider(sec, { label: 'Length L', min: big ? 2 : 1, max: big ? 100 : 30, step: big ? 0.5 : 0.1, get: () => st.L, set: (v) => (st.L = v), unit: Lu, rebuild: true });
      sec = C.section(c, 'Supports');
      C.list(sec, {
        items: st.supports, max: 4, color: (it) => KCOL[it.type], title: (it, i) => 'Support ' + 'ABCD'[i],
        fields: (it) => [{ key: 'type', label: 'Type', options: [['pin', 'Pin'], ['roller', 'Roller'], ['fixed', 'Fixed']] }, { key: 'x', label: 'Position x', unit: Lu, step: 0.1 }],
        add: [['Pin', () => ({ type: 'pin', x: 0 })], ['Roller', () => ({ type: 'roller', x: st.L })], ['Fixed', () => ({ type: 'fixed', x: 0 })]],
      });
      if (st.mode === 'move') { moveControls(c, C, st, Lu, F); return; }
      sec = C.section(c, 'Loads');
      C.note(sec, 'Forces and distributed loads are positive downward. x is measured from the left end.');
      C.list(sec, {
        items: st.loads, max: 8, color: (it) => KCOL[it.kind], title: (it) => KIND.find((k) => k[0] === it.kind)[1],
        fields: (it) => {
          const f = [{ key: 'kind', label: 'Kind', options: KIND, onset: retype, wide: it.kind !== 'couple' && it.kind !== 'point' ? true : false }];
          if (it.kind === 'point') f.push({ key: 'x', label: 'Position x', unit: Lu }, { key: 'P', label: 'Force P', unit: F }, { key: 'ang', label: 'Angle from beam', unit: '°' });
          else if (it.kind === 'couple') f.push({ key: 'x', label: 'Position x', unit: Lu }, { key: 'M', label: 'Moment M', unit: `${F}·${Lu}` }, { key: 'dir', label: 'Direction', options: [['cw', 'Clockwise ↻'], ['ccw', 'Counterclockwise ↺']] });
          else f.push({ key: 'x1', label: 'From x₁', unit: Lu }, { key: 'x2', label: 'To x₂', unit: Lu }, { key: 'w1', label: 'w₁ at x₁', unit: `${F}/${Lu}` }, { key: 'w2', label: 'w₂ at x₂', unit: `${F}/${Lu}` });
          return f;
        },
        add: [['Force', () => ({ kind: 'point', x: tidy(st.L / 2), P: 10, ang: 90 })], ['Couple', () => ({ kind: 'couple', x: tidy(st.L / 2), M: 10, dir: 'cw' })], ['Distributed', () => ({ kind: 'dist', x1: 0, x2: st.L, w1: 2, w2: 2 })]],
      });
      sec = C.section(c, 'Internal hinges');
      const hs = st.hinges.map((x) => ({ x }));
      const sync = () => (st.hinges = hs.map((o) => o.x));
      const listApp = { update: () => { sync(); root.App.update(); }, rebuild: () => { sync(); root.App.rebuild(true); } };
      UI.Controls(listApp).list(sec, { items: hs, max: 2, title: () => 'Hinge (M = 0)', fields: () => [{ key: 'x', label: 'Position x', unit: Lu, wide: true }], add: [['Hinge', () => ({ x: tidy(st.L / 2) })]] });
      sec = C.section(c, 'Cut');
      C.slider(sec, { label: 'Cut at x', min: 0, max: st.L, step: tidy(st.L / 200, 2), get: () => st.cut, set: (v) => (st.cut = v), unit: Lu, rebuild: true });
      const res = root.App && root.App.res;
      if (res && res.ok && res.geo.kind === 'beam' && res.geo.beam.jumpAt(Math.min(st.L, Math.max(0, st.cut)))) {
        C.seg(sec, { label: 'A force or couple acts here', get: () => st.side, set: (v) => (st.side = v), options: [['L', 'Just to the left'], ['R', 'Just to the right']] });
      }
    } else if (st.mode === 'pipe3d') {
      const q = st.pp, FL = `${F}·${Lu}`, P3 = (lbl) => [{ key: 'x', label: `${lbl} x`, unit: Lu }, { key: 'y', label: 'y', unit: Lu }, { key: 'z', label: 'z (up)', unit: Lu, wide: true }];
      sec = C.section(c, 'Pipe (for the drawing)');
      C.list(sec, { items: q.pipe, max: 8, min: 2, title: (it, i) => (i ? `Point ${i + 1}${it.arc === true || it.arc === 'true' ? ' (arc from the point before)' : ''}` : 'Point 1 (support end)'), fields: (it, i) => P3('Point').concat(i ? [{ key: 'arc', label: 'From the point before', options: [['', 'Straight'], ['true', 'Circular arc']], onset: (o) => { o.arc = o.arc === 'true'; if (o.arc && o.cx === undefined) Object.assign(o, { cx: 0, cy: 0, cz: 0 }); }, wide: true }] : [], it.arc === true || it.arc === 'true' ? [{ key: 'cx', label: 'Arc centre x', unit: Lu }, { key: 'cy', label: 'y', unit: Lu }, { key: 'cz', label: 'z', unit: Lu, wide: true }] : []), add: [['Point', () => { const l = q.pipe[q.pipe.length - 1]; return { x: l.x, y: tidy(l.y + 1), z: l.z }; }]] });
      sec = C.section(c, 'Section');
      C.num(sec, { label: 'Section through B: x', get: () => q.B.x, set: (v) => (q.B.x = v), unit: Lu });
      C.num(sec, { label: 'y', get: () => q.B.y, set: (v) => (q.B.y = v), unit: Lu });
      C.num(sec, { label: 'z (up)', get: () => q.B.z, set: (v) => (q.B.z = v), unit: Lu });
      C.seg(sec, { label: 'The pipe at B runs along', get: () => q.axis, set: (v) => (q.axis = v), options: [['x', 'x'], ['y', 'y'], ['z', 'z']] });
      sec = C.section(c, 'Loads on the segment beyond B');
      C.note(sec, 'Enter only the forces and couples on the free part beyond the section (away from the support). Components follow the axes, z up.');
      C.list(sec, { items: q.loads, max: 6, color: () => '#f6c9c2', title: (it, i) => `Force F${i + 1}`, fields: () => P3('Acts at').concat([{ key: 'Fx', label: 'F_x', unit: F }, { key: 'Fy', label: 'F_y', unit: F }, { key: 'Fz', label: 'F_z', unit: F, wide: true }]), add: [['Force', () => ({ x: 0, y: 0, z: 0, Fx: 0, Fy: 0, Fz: -100 })]] });
      C.list(sec, { items: q.couples, max: 3, color: () => '#e2cdef', title: (it, i) => `Couple M${i + 1}`, fields: () => [{ key: 'Mx', label: 'M_x', unit: FL }, { key: 'My', label: 'M_y', unit: FL }, { key: 'Mz', label: 'M_z', unit: FL, wide: true }], add: [['Couple', () => ({ Mx: 0, My: 0, Mz: -30 })]] });
      if (!q.dists) q.dists = []; if (!q.panels) q.panels = [];
      const DIRS = [['-z', 'Down (−z)'], ['+z', 'Up (+z)'], ['+x', '+x'], ['-x', '−x'], ['+y', '+y'], ['-y', '−y']];
      C.list(sec, { items: q.dists, max: 4, color: () => '#f9dcc0', title: (it, i) => `Uniform load w${i + 1} along a straight piece`, fields: () => [{ key: 'x1', label: 'From x', unit: Lu }, { key: 'y1', label: 'y', unit: Lu }, { key: 'z1', label: 'z', unit: Lu, wide: true }, { key: 'x2', label: 'To x', unit: Lu }, { key: 'y2', label: 'y', unit: Lu }, { key: 'z2', label: 'z', unit: Lu, wide: true }, { key: 'w', label: 'w', unit: `${F}/${Lu}` }, { key: 'dir', label: 'Acts', options: DIRS }], add: [['Uniform load', () => ({ x1: 0, y1: 0, z1: 0, x2: 1, y2: 0, z2: 0, w: 5, dir: '-z' })]] });
      C.list(sec, { items: q.panels, max: 3, color: () => '#efe3c4', title: (it, i) => `Sign panel ${i + 1} (wind)`, fields: () => [{ key: 'p', label: 'Pressure p', unit: `${F}/${Lu}²` }, { key: 'dir', label: 'Acts', options: DIRS }, { key: 'b', label: 'Panel width', unit: Lu }, { key: 'h', label: 'Panel height', unit: Lu }].concat(P3('Centre at')), add: [['Sign panel', () => ({ p: 1.6, dir: '+y', b: 2.4, h: 1, x: 1.6, y: 0, z: 8 })]] });
      sec = C.section(c, 'Stresses at the section (optional)');
      if (!q.sec) q.sec = { kind: 'none', d: 50, do: 100, t: 5 };
      const sl = M.units === 'US' ? 'in.' : 'mm';
      C.select(sec, { label: 'Cross-section', get: () => q.sec.kind, set: (v) => (q.sec.kind = v), options: [['none', 'None'], ['solid', 'Solid round'], ['tube', 'Round tube']] });
      if (q.sec.kind === 'solid') C.num(sec, { label: 'Diameter d', get: () => q.sec.d, set: (v) => (q.sec.d = v), unit: sl });
      if (q.sec.kind === 'tube') { C.num(sec, { label: 'Outside diameter', get: () => q.sec.do, set: (v) => (q.sec.do = v), unit: sl }); C.num(sec, { label: 'Wall t', get: () => q.sec.t, set: (v) => (q.sec.t = v), unit: sl }); }
    } else if (st.mode === 'cableP') {
      const cb = st.cab;
      sec = C.section(c, 'Supports');
      C.slider(sec, { label: 'Span (A to the far support)', min: 1, max: M.units === 'US' ? 300 : 100, step: 0.5, get: () => cb.span, set: (v) => (cb.span = v), unit: Lu });
      C.toggle(sec, { label: 'Supports at the same level', get: () => cb.level !== false && !cb.hB, set: (v) => { cb.level = v; if (v) cb.hB = 0; else if (!cb.hB) cb.hB = tidy(cb.span * 0.15); } });
      if (cb.level === false || cb.hB) C.num(sec, { label: 'Far support above A (negative = below)', get: () => cb.hB, set: (v) => (cb.hB = v), unit: Lu });
      sec = C.section(c, 'Loads, from left to right');
      C.list(sec, { items: cb.loads, max: 5, min: 1, color: () => KCOL.point, title: (it, i) => 'Load at point ' + 'BCDEFG'[i],
        fields: () => [{ key: 'x', label: 'Distance from A', unit: Lu }, { key: 'P', label: 'Force (down)', unit: F }], add: [['Load', () => ({ x: tidy(cb.span * 0.9), P: 5 })]] });
      if (cb.loads.length === 1) C.toggle(sec, { label: 'Find where the load makes the two tensions equal', get: () => !!cb.findX, set: (v) => (cb.findX = v) });
      sec = C.section(c, 'Known geometry');
      C.seg(sec, { label: 'What is known', get: () => cb.known, set: (v) => (cb.known = v), options: [['sag', 'Sag at one point'], ['FH', 'Horizontal force']] });
      if (cb.known === 'sag') {
        C.select(sec, { label: 'Point with the known sag', get: () => Math.min(cb.at, cb.loads.length), set: (v) => (cb.at = +v), options: cb.loads.map((q, i) => [i + 1, 'Point ' + 'BCDEFG'[i]]) });
        C.num(sec, { label: 'Sag below support A', get: () => cb.sag, set: (v) => (cb.sag = v), unit: Lu });
      } else C.num(sec, { label: 'Horizontal force F_H', get: () => cb.FH, set: (v) => (cb.FH = v), unit: F });
    } else if (st.mode === 'cableU') {
      const p = st.par;
      sec = C.section(c, 'Cable');
      C.slider(sec, { label: 'Span L', min: 1, max: M.units === 'US' ? 3000 : 1000, step: 1, get: () => p.L, set: (v) => (p.L = v), unit: Lu });
      C.num(sec, { label: 'Load w₀ along the horizontal', get: () => p.w0, set: (v) => (p.w0 = v), unit: `${F}/${Lu}` });
      C.num(sec, { label: 'Cable diameter for the stress (0 = skip)', get: () => p.d || 0, set: (v) => (p.d = v), unit: M.units === 'US' ? 'in.' : 'mm' });
      C.toggle(sec, { label: 'Supports at the same level', get: () => p.level, set: (v) => (p.level = v) });
      if (p.level) {
        C.select(sec, { label: 'Known quantity', get: () => p.given, set: (v) => (p.given = v), options: [['sag', 'Sag h'], ['Tmax', 'Maximum tension (find the sag)'], ['len', 'Cable length (find the sag)'], ['sagT', 'Sag and allowable tension (find the load w₀)']] });
        if (p.given === 'sag' || p.given === 'sagT') C.num(sec, { label: 'Sag h', get: () => p.hA, set: (v) => (p.hA = v), unit: Lu });
        if (p.given === 'Tmax' || p.given === 'sagT') C.num(sec, { label: p.given === 'sagT' ? 'Allowable tension T_max' : 'Maximum tension T_max', get: () => p.Tmax, set: (v) => (p.Tmax = v), unit: F });
        if (p.given === 'len') C.num(sec, { label: 'Cable length', get: () => p.len, set: (v) => (p.len = v), unit: Lu });
      } else {
        C.num(sec, { label: 'Lowest point below A', get: () => p.hA, set: (v) => (p.hA = v), unit: Lu });
        C.num(sec, { label: 'Lowest point below B', get: () => p.hB, set: (v) => (p.hB = v), unit: Lu });
      }
    } else {
      const k = st.cat;
      sec = C.section(c, 'Cable');
      C.note(sec, 'The weight acts along the length of the cable.');
      C.slider(sec, { label: 'Span L', min: 1, max: M.units === 'US' ? 3000 : 1000, step: 1, get: () => k.L, set: (v) => (k.L = v), unit: Lu });
      C.num(sec, { label: 'Weight per unit length w₀', get: () => k.w0, set: (v) => (k.w0 = v), unit: `${F}/${Lu}` });
      C.toggle(sec, { label: 'Supports at the same level', get: () => k.level !== false, set: (v) => (k.level = v) });
      if (k.level === false) {
        C.num(sec, { label: 'Lowest point below A', get: () => k.hA, set: (v) => (k.hA = v), unit: Lu });
        C.num(sec, { label: 'Lowest point below B', get: () => k.hB, set: (v) => (k.hB = v), unit: Lu });
      } else {
        C.seg(sec, { label: 'Known quantity', get: () => k.given, set: (v) => (k.given = v), options: [['sag', 'Sag h'], ['len', 'Cable length']] });
        if (k.given === 'sag') C.num(sec, { label: 'Sag h', get: () => k.h, set: (v) => (k.h = v), unit: Lu });
        else C.num(sec, { label: 'Cable length', get: () => k.len, set: (v) => (k.len = v), unit: Lu });
      }
    }
  };

  /* Moving loads: the beam above, then the load set and the quantities wanted. */
  function hingeList(c, st, Lu) {
    const sec = C0(c, 'Internal hinges');
    const hs = st.hinges.map((x) => ({ x }));
    const sync = () => (st.hinges = hs.map((o) => o.x));
    const listApp = { update: () => { sync(); root.App.update(); }, rebuild: () => { sync(); root.App.rebuild(true); } };
    UI.Controls(listApp).list(sec, { items: hs, max: 3, title: () => 'Hinge (M = 0)', fields: () => [{ key: 'x', label: 'Position x', unit: Lu, wide: true }], add: [['Hinge', () => ({ x: tidy(st.L / 2) })]] });
  }
  const C0 = (c, t) => { const s2 = document.createElement('div'); s2.className = 'ctl-section'; const h = document.createElement('div'); h.className = 'ctl-title'; h.textContent = t; s2.append(h); c.append(s2); return s2; };
  const WANT = (st, Lu) => [['R', 'Largest reaction at a support'], ['R-', 'Smallest (most negative) reaction'], ['Mmax', 'Largest positive moment anywhere'], ['M-max', 'Largest negative moment anywhere'], ['Vmax', 'Largest shear anywhere'], ['M', 'Largest moment at a section'], ['M-', 'Largest negative moment at a section'], ['V', 'Largest shear at a section'], ['V-', 'Largest negative shear at a section']];
  function moveControls(c, C, st, Lu, F) {
    hingeList(c, st, Lu);
    const mv = st.mv, tr = mv.train;
    let sec = C.section(c, 'Moving loads');
    C.seg(sec, { label: 'Load', get: () => tr.kind, set: (v) => (tr.kind = v), options: [['wheels', 'Wheels'], ['single', 'One load'], ['uniform', 'Uniform'], ['lane', 'Lane']] });
    if (tr.kind === 'wheels') {
      C.list(sec, { items: tr.wheels, max: 8, min: 1, color: () => '#f6c9c2', title: (it, i) => `Wheel ${i + 1}`, fields: (it, i) => [{ key: 'P', label: 'Load P', unit: F }].concat(i ? [{ key: 'gap', label: 'From the wheel before', unit: Lu }] : []), add: [['Wheel', () => ({ P: 50, gap: 4.3 })]] });
      C.toggle(sec, { label: 'May cross either way (try both orders)', get: () => tr.reversible !== false, set: (v) => (tr.reversible = v) });
    } else if (tr.kind === 'single') C.num(sec, { label: 'Load P', get: () => tr.P1, set: (v) => (tr.P1 = v), unit: F });
    else if (tr.kind === 'uniform') { C.num(sec, { label: 'Uniform load w', get: () => tr.wl, set: (v) => (tr.wl = v), unit: `${F}/${Lu}` }); C.num(sec, { label: 'Length of the load (0 = any length)', get: () => tr.len, set: (v) => (tr.len = v), unit: Lu }); }
    else { C.num(sec, { label: 'Lane load w', get: () => tr.w, set: (v) => (tr.w = v), unit: `${F}/${Lu}` }); C.num(sec, { label: 'Knife-edge load for moment', get: () => tr.Pm, set: (v) => (tr.Pm = v), unit: F }); C.num(sec, { label: 'Knife-edge load for shear and reactions', get: () => tr.Pv, set: (v) => (tr.Pv = v), unit: F }); }
    C.num(sec, { label: 'Impact factor I (live load × (1 + I))', get: () => mv.impact, set: (v) => (mv.impact = v), unit: '' });
    C.num(sec, { label: 'Dead load on the whole beam', get: () => mv.dead, set: (v) => (mv.dead = v), unit: `${F}/${Lu}` });
    sec = C.section(c, 'Find');
    const items = mv.want.map((w) => { const m = String(w).match(/^(R-?|M-?|V-?):(.+)$/); return m ? { q: m[1], at: m[2] } : { q: w, at: '' }; });
    const sync = () => { mv.want = items.map((o) => (/^(R-?|M-?|V-?)$/.test(o.q) ? `${o.q}:${o.at === '' ? (o.q[0] === 'R' ? 'A' : tidy(st.L / 2)) : o.at}` : o.q)); };
    const listApp = { update: () => { sync(); root.App.update(); }, rebuild: () => { sync(); root.App.rebuild(true); } };
    UI.Controls(listApp).list(sec, { items, max: 6, min: 1, color: () => '#e3ecf6', title: (it, i) => `Quantity ${i + 1}`,
      fields: (it) => [{ key: 'q', label: 'Find', options: WANT(st, Lu), wide: true }].concat(/^R/.test(it.q) ? [{ key: 'at', label: 'Support (A, B, …)', text: true, wide: true }] : /^(M|V)-?$/.test(it.q) ? [{ key: 'at', label: 'Section at x', unit: Lu, wide: true }] : []),
      add: [['Quantity', () => ({ q: 'Mmax', at: '' })]] });
    items.forEach((o) => { if (/^(M|V)-?$/.test(o.q)) o.at = +o.at; });
    sec = C.section(c, 'Influence line typed in (optional)');
    C.note(sec, 'Type the ordinates of an influence line (for example of a truss member) to use them instead of the beam. Leave empty to use the beam.');
    C.list(sec, { items: mv.il, max: 12, color: () => '#efe3c4', title: (it, i) => `Ordinate ${i + 1}`, fields: () => [{ key: 'x', label: 'x', unit: Lu }, { key: 'y', label: 'y' }], add: [['Ordinate', () => ({ x: mv.il.length ? +mv.il[mv.il.length - 1].x + 3 : 0, y: 0 })]] });
  }
  /* Footing, lifting points, loads from a diagram */
  function newControls(c, C, st, Lu, F) {
    let sec;
    if (st.mode === 'soil') {
      const q = st.soil;
      sec = C.section(c, 'Footing');
      C.select(sec, { label: 'Find', get: () => q.find, set: (v) => (q.find = v), options: [['L', 'The length for a uniform pressure (left end given)'], ['Lright', 'The length for a uniform pressure (right end given)'], ['left', 'Where the footing starts (length given)'], ['none', 'Nothing: length and position given']] });
      if (q.find === 'L' || q.find === 'none') C.num(sec, { label: 'Left end of the footing at x', get: () => q.left, set: (v) => (q.left = v), unit: Lu });
      if (q.find === 'Lright') C.num(sec, { label: 'Right end of the footing at x', get: () => (q.right === undefined ? 0 : q.right), set: (v) => (q.right = v), unit: Lu });
      if (q.find === 'left' || q.find === 'none') C.num(sec, { label: 'Length of the footing L', get: () => q.L, set: (v) => (q.L = v), unit: Lu });
      C.num(sec, { label: 'Shear and moment at x from the left end (0 = skip)', get: () => q.at || 0, set: (v) => (q.at = v), unit: Lu });
      C.num(sec, { label: 'Soil pressure given (0 = from the loads)', get: () => q.qGiven || 0, set: (v) => (q.qGiven = v), unit: `${F}/${Lu}` });
      sec = C.section(c, 'Loads on the footing (x from a datum)');
      C.list(sec, { items: q.loads, max: 6, min: 1, color: (it) => KCOL[it.kind], title: (it, i) => `${it.kind === 'dist' ? 'Line load' : 'Column load'} ${i + 1}`,
        fields: (it) => [{ key: 'kind', label: 'Kind', options: [['point', 'Column (point)'], ['dist', 'Line load']], wide: true }].concat(it.kind === 'dist' ? [{ key: 'x1', label: 'From x₁', unit: Lu }, { key: 'x2', label: 'To x₂', unit: Lu }, { key: 'w1', label: 'w₁', unit: `${F}/${Lu}` }, { key: 'w2', label: 'w₂', unit: `${F}/${Lu}` }] : [{ key: 'x', label: 'At x', unit: Lu }, { key: 'P', label: 'Load P', unit: F }]),
        add: [['Column', () => ({ kind: 'point', x: 2, P: 500, x1: 0, x2: 1, w1: 0, w2: 0 })], ['Line load', () => ({ kind: 'dist', x1: 0, x2: 1, w1: 100, w2: 100, x: 0, P: 0 })]] });
    } else if (st.mode === 'lift') {
      const q = st.lift;
      sec = C.section(c, 'Member being lifted');
      C.num(sec, { label: 'Length L', get: () => q.L, set: (v) => (q.L = v), unit: Lu });
      C.toggle(sec, { label: 'Weight per length from the section (γ b h)', get: () => !!q.self.on, set: (v) => (q.self.on = v) });
      if (q.self.on) { const sl = M.units === 'US' ? 'in.' : 'mm'; C.num(sec, { label: 'Width b', get: () => q.self.b, set: (v) => (q.self.b = v), unit: sl }); C.num(sec, { label: 'Depth h', get: () => q.self.h, set: (v) => (q.self.h = v), unit: sl }); C.num(sec, { label: 'Unit weight γ', get: () => q.self.gamma, set: (v) => (q.self.gamma = v), unit: M.units === 'US' ? 'lb/ft³' : 'kN/m³' }); }
      else C.num(sec, { label: 'Weight per length w', get: () => q.w, set: (v) => (q.w = v), unit: `${F}/${Lu}` });
      C.select(sec, { label: 'Lifted', get: () => q.case, set: (v) => (q.case = v), options: [['twoSym', 'At two points, each a from its end'], ['oneEnd', 'At one point, the other end on the ground']] });
      C.select(sec, { label: 'Choose a so that', get: () => q.aim, set: (v) => (q.aim = v), options: [['minM', 'The largest moment is least'], ['minV', 'The largest shear is least'], ['zeroMidM', 'The moment at the middle is zero'], ['given', 'a is given']] });
      if (q.aim === 'given') C.num(sec, { label: 'Distance a', get: () => q.a, set: (v) => (q.a = v), unit: Lu });
    } else {
      const q = st.rev, uv = q.from === 'M' ? `${F}·${Lu}` : F;
      sec = C.section(c, 'Diagram');
      C.seg(sec, { label: 'Given', get: () => q.from, set: (v) => (q.from = v), options: [['V', 'Shear diagram'], ['M', 'Moment diagram']] });
      C.note(sec, `At each point give the value just left and just right of it (equal unless the diagram jumps). Between points the diagram is a straight line; give the value halfway to the next point for a parabola. Tick the points that are supports.`);
      C.list(sec, { items: q.pts, max: 10, min: 2, color: (it) => (it.sup ? '#cfe8d8' : '#e3ecf6'), title: (it, i) => `Point ${i + 1}${it.sup ? ' (support)' : ''}`,
        fields: () => [{ key: 'x', label: 'x', unit: Lu }, { key: 'sup', label: 'Support?', options: [['', 'No'], ['true', 'Yes']], onset: (o) => (o.sup = o.sup === 'true') }, { key: 'vL', label: 'Just left', unit: uv }, { key: 'vR', label: 'Just right', unit: uv }, { key: 'mid', label: 'Halfway to the next (blank = straight)', unit: uv, text: true, wide: true }],
        add: [['Point', () => ({ x: (q.pts.length ? +q.pts[q.pts.length - 1].x : 0) + 2, vL: 0, vR: 0, mid: null })]] });
    }
  }

  M.compute = (U) => Internal.solve(S(), U);
  M.onUnits = (from, to) => Internal.convertState(S(), from, to);
  M.toggle = 'Values on the diagram';
  /* switches that only change the picture, in the Diagram options bar under the diagram */
  M.diagram = function (c, C) {
    const st = S();
    if (!isBeam()) return;
    if (st.mode === 'soil') return;
    if (st.mode === 'move') C.toggle(c, { label: 'Show the influence line', get: () => st.mv.showIL !== false, set: (v) => (st.mv.showIL = v) });
    if (st.mode === 'move' && st.mv.want.length > 1) C.select(c, { label: 'Draw the loads for', get: () => String(st.mv.show || 0), set: (v) => (st.mv.show = +v), options: st.mv.want.map((w, i) => [String(i), `Quantity ${i + 1}`]) });
    C.toggle(c, { label: 'Show the deflected shape', get: () => st.defl !== false, set: (v) => { st.defl = v; if (!v) st.play = 'cut'; } });
    if (st.defl !== false) C.seg(c, { label: 'Play animates', get: () => st.play || 'deflect', set: (v) => { st.play = v; delete st._k; }, options: [['deflect', 'The beam deflecting'], ['cut', 'The moving cut']] });
  };
  const showDefl = () => isBeam() && S().mode !== 'soil' && S().defl !== false;
  M.cap2D = () => (isBeam() ? (showDefl() ? 'Beam diagrams and deflected shape' : 'Beam, shear and moment diagrams') : S().mode === 'pipe3d' ? 'Top and front views' : 'Cable diagram');
  M.cap3D = '3D view';
  M.plotCaption = () => (S().mode === 'move' ? 'Influence line' : 'Tension along the span');
  M.hint = () => ({ move: 'The loads are drawn where they make the first quantity largest (pick another under Diagram options). Press Play to slide them across the span. The influence line is drawn below.', soil: 'The footing is a free beam: loads push down (red), the soil pushes up (green).', lift: 'The member hangs from the lifting points (drawn as supports). Press Play to watch it bend (shape only).', reverse: 'The beam rebuilt from the diagram, with every force (reactions too) drawn as a load.' }[S().mode] || (S().mode === 'pipe3d' ? 'Red: the loads on the segment beyond the section. Green at B: the internal force on the cut face, and purple (double head): the internal moment, both as they act on the free segment. Use the 3D view to see the pipe in space.' : isBeam() ? 'Drag the orange cut line along the beam. Press Play to watch the beam deflect or to sweep the cut (choose which under Diagram options). Positive shear acts downward on the right face of the left segment; positive moment bends the beam concave upward.' + (showDefl() ? ' The deflected shape is exaggerated and assumes the same EI along the whole beam; results list EI × deflection, so divide by EI for the actual deflection.' : '') : 'Tension is tangent to the cable, and its horizontal component F_H is the same at every point.'));
  M.legend = () => (S().mode === 'pipe3d' ? [[COL.load, 'Loads'], [COL.react, 'Internal force at B'], ['#8e44ad', 'Internal moment at B']] : isBeam()
    ? [[COL.load, 'Loads'], [COL.react, 'Reactions'], [COL.shear, 'Shear V', 'sq'], [COL.moment, 'Moment M', 'sq']].concat(showDefl() ? [[DCOL, 'Deflected shape', 'ln']] : [], cutMode() ? [[COL.accent, 'Cut', 'ln']] : S().mode === 'move' ? [[COL.accent, 'Section', 'ln']] : [])
    : [[COL.cable, 'Cable', 'ln'], [COL.load, 'Loads'], [COL.react, 'Support reactions'], [COL.tension, 'Tension']]);

  /* Play sweeps the cut along the beam. One stable object, so Pause and Play resume. */
  const sweep = {
    duration: 12, loop: false,
    frame(u) { const st = S(); st.cut = tidy((Math.round(u * 400) / 400) * st.L); st.side = 'R'; },
    label() { const st = S(); return `cut at x = ${fmt(st.cut)} ${Core.UNITS[M.units].len}`; },
  };
  /* Play bends the beam from straight to its deflected shape and back, like a 10 s gif (shared with every deflection module). */
  const DCOL = '#0f8a7e';
  const deflect = root.Anim.deflection(S);
  const defK = () => (S()._k === undefined ? 1 : S()._k);
  /* Moving loads: Play slides the load set across the span and shows the current value. */
  const slide = {
    duration: 10, loop: true,
    frame(u) { if (u <= 0) delete S().mv._p; else S().mv._p = u; },
    label() { const r = root.App && root.App.res; const g = r && r.geo && r.geo.move; return g && g.cur !== null && g.cur !== undefined ? `${g.name}: ${fmt(g.cur)} now` : 'loads moving'; },
  };
  M.anim = () => (S().mode === 'move' ? (S().play === 'deflect' && showDefl() ? deflect : slide) : S().mode === 'soil' ? null : NEWB.includes(S().mode) ? (showDefl() ? deflect : null) : isBeam() ? (showDefl() && S().play !== 'cut' ? deflect : sweep) : null);

  M.onDrag = function (p, phase, res) {
    if (!cutMode() || res.geo.kind !== 'beam') return false;
    const b = res.geo.beam, st = S();
    let x = Math.min(b.L, Math.max(0, p[0]));
    const near = b.events.reduce((m, e) => (Math.abs(e - x) < Math.abs(m - x) ? e : m), b.events[0]);
    x = Math.abs(near - x) < b.L * 0.012 ? near : tidy(Math.round(x / (b.L / 200)) * (b.L / 200), 6);
    if (x === st.cut && phase !== 'down') return false;
    st.cut = x;
    return true;
  };

  /* ------------------------------------------------------------------ */
  /* 2D: beam, shear and moment diagrams                                */
  /* ------------------------------------------------------------------ */
  function arrow(g, x1, y1, x2, y2, color, w, hs) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L; hs = hs || 10;
    s('line', { x1, y1, x2: x2 - ux * hs * 0.8, y2: y2 - uy * hs * 0.8, stroke: color, 'stroke-width': w || 2.4, 'stroke-linecap': 'round' }, g);
    const px = -uy, py = ux;
    s('polygon', { points: `${x2},${y2} ${x2 - ux * hs + px * hs * 0.4},${y2 - uy * hs + py * hs * 0.4} ${x2 - ux * hs - px * hs * 0.4},${y2 - uy * hs - py * hs * 0.4}`, fill: color }, g);
  }
  /** Circular arrow about (cx, cy): from angle a0 to a1 in degrees (screen angles, counterclockwise positive), head at a1. */
  function arcArrow(g, cx, cy, r, a0, a1, color, w) {
    const pts = [], n = 28;
    for (let i = 0; i <= n; i++) { const a = (a0 + ((a1 - a0) * i) / n) * DEG; pts.push([cx + r * Math.cos(a), cy - r * Math.sin(a)]); }
    s('polyline', { points: pts.slice(0, n).map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' '), fill: 'none', stroke: color, 'stroke-width': w || 2.2, 'stroke-linecap': 'round' }, g);
    const e = pts[n], q = pts[n - 3], L = Math.hypot(e[0] - q[0], e[1] - q[1]) || 1, ux = (e[0] - q[0]) / L, uy = (e[1] - q[1]) / L, hs = 9, px = -uy, py = ux;
    s('polygon', { points: `${e[0]},${e[1]} ${e[0] - ux * hs + px * hs * 0.45},${e[1] - uy * hs + py * hs * 0.45} ${e[0] - ux * hs - px * hs * 0.45},${e[1] - uy * hs - py * hs * 0.45}`, fill: color }, g);
  }
  function hatchDefs(svg) {
    const defs = s('defs', {}, svg);
    const pat = s('pattern', { id: 'hatch', width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    s('rect', { width: 7, height: 7, fill: '#dfe4e8' }, pat);
    s('line', { x1: 0, y1: 0, x2: 0, y2: 7, stroke: '#7f8c8d', 'stroke-width': 1.6 }, pat);
  }

  function drawBeam2D(svg, res, U, opt) {
    const g = res.geo, b = g.beam, { F, Lu, FL } = g, L = b.L;
    const { W, H } = Charts.clear(svg);
    hatchDefs(svg);
    const wallR = b.sups.some((sp) => sp.type === 'fixed' && sp.x > L - 1e-9);
    const ml = 66, mr = wallR ? 70 : 30, pw = W - ml - mr;
    const X = (x) => ml + (x / L) * pw;
    svg._inv = (sx, sy) => [((sx - ml) / pw) * L, sy];
    const dOn = showDefl() && b.defl && !b.defl.flat, kD = S().play !== 'cut' ? defK() : 1;
    // while Play runs the beam drawing itself bends (exaggerated, at most 16 px), coloured by the size of the deflection
    const bend = dOn && S().play !== 'cut' && S()._k !== undefined, vmax = dOn ? Math.abs(b.defl.max.y) || 1 : 1;
    const dp = (x) => (bend ? (-b.defl.y(x) / vmax) * 16 * kD : 0);
    const nP = (b.hasAxial ? 3 : 2) + (dOn ? 1 : 0);
    const topH = Math.max(168, Math.min(H * (dOn ? 0.32 : 0.38), 250));
    const gap = 12, bot = 24;
    const ph = (H - topH - bot - gap * (nP - 1)) / nP;
    const root0 = s('g', {}, svg);
    const yb = 8 + topH * 0.52, bt = 7; // beam centre line and half thickness

    /* --- loads --- */
    const Pmax = Math.max(1e-12, ...b.acts.filter((a) => a.P !== undefined).map((a) => Math.abs(a.P)));
    const wmax = Math.max(1e-12, ...b.dists.map((d) => Math.max(Math.abs(d.w1), Math.abs(d.w2))));
    b.dists.forEach((d) => {
      const up = d.w1 < 0 || d.w2 < 0, sg = up ? 1 : -1, y0 = yb + sg * bt;
      const hh = (w) => (w ? 12 + 26 * (Math.abs(w) / wmax) : 0);
      const xa = X(d.x1), xb = X(d.x2), ha = hh(d.w1), hb2 = hh(d.w2), wx = (px) => ((px - ml) / pw) * L;
      const ns = 24, topP = [], botP = [];
      for (let i = 0; i <= ns; i++) { const xx = xa + ((xb - xa) * i) / ns, hx = ha + ((hb2 - ha) * i) / ns, o = dp(wx(xx)); topP.push(`${xx},${y0 + sg * hx + o}`); botP.unshift(`${xx},${y0 + o}`); }
      const dc = g.soil && up ? COL.react : COL.load;
      s('polygon', { points: topP.concat(botP).join(' '), fill: dc, 'fill-opacity': 0.13, stroke: dc, 'stroke-width': 1.3 }, root0);
      const n = Math.max(2, Math.round((xb - xa) / 20));
      for (let i = 0; i <= n; i++) {
        const xx = xa + ((xb - xa) * i) / n, hx = ha + ((hb2 - ha) * i) / n, o = dp(wx(xx));
        if (hx > 9) arrow(root0, xx, y0 + sg * hx + o, xx, y0 + o, dc, 1.3, 6);
      }
      if (opt.showP) {
        const ty = (hx) => y0 + sg * (hx + 5) + (up ? 10 : 0);
        if (d.w1 === d.w2) T(root0, (xa + xb) / 2, ty(ha), `${fmt(Math.abs(d.w1))} ${F}/${Lu}`, { anchor: 'middle', color: dc });
        else {
          if (d.w1) T(root0, xa, ty(ha), `${fmt(Math.abs(d.w1))} ${F}/${Lu}`, { anchor: xa < ml + 40 ? 'start' : 'middle', color: COL.load });
          if (d.w2) T(root0, xb, ty(hb2), `${fmt(Math.abs(d.w2))} ${F}/${Lu}`, { anchor: xb > W - mr - 40 ? 'end' : 'middle', color: COL.load });
        }
      }
    });
    /* --- beam --- */
    if (!bend) s('rect', { x: X(0), y: yb - bt, width: pw, height: 2 * bt, fill: COL.body, stroke: COL.bodyEdge, 'stroke-width': 1.4, rx: 1.5 }, root0);
    else {
      s('rect', { x: X(0), y: yb - bt, width: pw, height: 2 * bt, fill: 'none', stroke: COL.bodyEdge, 'stroke-width': 1, 'stroke-dasharray': '4 3', opacity: 0.5 }, root0);
      const nb = 60, top = [], bo = [];
      for (let i = 0; i < nb; i++) {
        const x0 = (L * i) / nb, x1 = (L * (i + 1)) / nb, c = root.Anim.contour((kD * Math.abs(b.defl.y((x0 + x1) / 2))) / vmax);
        s('polygon', { points: `${X(x0)},${yb - bt + dp(x0)} ${X(x1) + 0.4},${yb - bt + dp(x1)} ${X(x1) + 0.4},${yb + bt + dp(x1)} ${X(x0)},${yb + bt + dp(x0)}`, fill: c, stroke: 'none' }, root0);
      }
      for (let i = 0; i <= nb; i++) { const x = (L * i) / nb; top.push(`${X(x)},${yb - bt + dp(x)}`); bo.unshift(`${X(x)},${yb + bt + dp(x)}`); }
      s('polygon', { points: top.concat(bo).join(' '), fill: 'none', stroke: COL.bodyEdge, 'stroke-width': 1.4 }, root0);
    }
    /* --- supports --- */
    const sy = yb + bt, supH = 22;
    (g.noSup ? [] : b.sups).forEach((sp) => {
      const x = X(sp.x);
      if (sp.type === 'fixed') {
        if (sp.x < 1e-9) s('rect', { x: x - 13, y: yb - 32, width: 13, height: 64, fill: 'url(#hatch)', stroke: COL.support, 'stroke-width': 1.2 }, root0);
        else if (sp.x > L - 1e-9) s('rect', { x, y: yb - 32, width: 13, height: 64, fill: 'url(#hatch)', stroke: COL.support, 'stroke-width': 1.2 }, root0);
        else s('rect', { x: x - 11, y: sy, width: 22, height: supH, fill: 'url(#hatch)', stroke: COL.support, 'stroke-width': 1.2 }, root0);
      } else {
        if (sp.type === 'pin') s('polygon', { points: `${x},${sy} ${x - 11},${sy + supH - 4} ${x + 11},${sy + supH - 4}`, fill: '#e8eef1', stroke: COL.support, 'stroke-width': 1.5 }, root0);
        else s('circle', { cx: x, cy: sy + 8.5, r: 8.5, fill: '#e8eef1', stroke: COL.support, 'stroke-width': 1.5 }, root0);
        const gy = sp.type === 'pin' ? sy + supH - 4 : sy + 17;
        s('rect', { x: x - 15, y: gy, width: 30, height: 5, fill: 'url(#hatch)', stroke: 'none' }, root0);
        s('line', { x1: x - 15, y1: gy, x2: x + 15, y2: gy, stroke: COL.support, 'stroke-width': 1.5 }, root0);
      }
      const rEnd = sp.x > L - 1e-9, wall = sp.type === 'fixed' && (sp.x < 1e-9 || rEnd);
      if (wall) T(root0, x + (rEnd ? 7 : -7), yb - 38, sp.label, { anchor: 'middle', size: 13, weight: 700, color: COL.ink });
      else T(root0, x + (rEnd ? 18 : -18), sy + 15, sp.label, { anchor: rEnd ? 'start' : 'end', size: 13, weight: 700, color: COL.ink });
    });
    b.hinges.forEach((xh) => s('circle', { cx: X(xh), cy: yb + dp(xh), r: 5, fill: '#fff', stroke: COL.ink, 'stroke-width': 1.6 }, root0));
    /* --- point forces and couples --- */
    b.acts.forEach((a) => {
      const x = X(a.x);
      if (a.Mz) {
        const ccw = a.Mz > 0;
        arcArrow(root0, x, yb + dp(a.x), 19, ccw ? -50 : 230, ccw ? 230 : -50, COL.couple);
        if (opt.showP) T(root0, x, yb - 27, `${fmt(Math.abs(a.Mz))} ${FL}`, { anchor: x > W - mr - 50 ? 'end' : x < ml + 50 ? 'start' : 'middle', color: COL.couple });
        return;
      }
      const len = 34 + 22 * (Math.abs(a.P) / Pmax), m = Math.hypot(a.Fx, a.Fy) || 1, ux = a.Fx / m, uy = -a.Fy / m;
      const tipY = (a.Fy > 0 ? yb + bt : yb - bt) + dp(a.x);
      const tx = x - ux * len, ty = tipY - uy * len;
      arrow(root0, tx, ty, x, tipY, COL.load, 2.8, 11);
      if (opt.showP) T(root0, tx, ty + (uy >= 0 ? -6 : 14), `${fmt(Math.abs(a.P))} ${F}` + (a.Fx ? ` at ${fmt(a.ang)}°` : ''), { anchor: tx > W - mr - 50 ? 'end' : tx < ml + 40 ? 'start' : 'middle', color: COL.load, size: 12, weight: 700 });
    });
    /* --- reactions --- */
    (g.noSup ? [] : b.reactions).forEach((R) => {
      const x = X(R.x), rightEnd = R.x > L - 1e-9;
      const y0 = sy + (R.type === 'fixed' && (R.x < 1e-9 || rightEnd) ? 30 : supH + 5), y1 = y0 + 30;
      if (R.Ry >= 0) arrow(root0, x, y1, x, y0, COL.react, 2.6); else arrow(root0, x, y0, x, y1, COL.react, 2.6);
      if (opt.showP) T(root0, x + (rightEnd ? -8 : 8), y1 - 8, `${R.label}_y = ${fmt(Math.abs(R.Ry))} ${F}`, { anchor: rightEnd ? 'end' : 'start', color: COL.react });
      if (R.Rx) {
        const sgn = rightEnd ? 1 : -1, xa = x + sgn * 52, xb = x + sgn * 18, yy = yb + (R.type === 'fixed' ? 0 : 0);
        const from = (R.Rx > 0) === (sgn < 0) ? xa : xb, to = from === xa ? xb : xa;
        arrow(root0, from, yy, to, yy, COL.react, 2.6);
        if (opt.showP) T(root0, sgn < 0 ? Math.max(4, xa) : xa, yy - 9, `${R.label}_x = ${fmt(Math.abs(R.Rx))} ${F}`, { anchor: sgn < 0 ? 'start' : 'end', color: COL.react });
      }
      if (R.M) {
        const ccw = R.M > 0, cx = rightEnd ? x + 6 : x - 6;
        if (rightEnd) arcArrow(root0, cx, yb, 40, ccw ? -62 : 62, ccw ? 62 : -62, COL.react);
        else arcArrow(root0, cx, yb, 40, ccw ? 118 : 242, ccw ? 242 : 118, COL.react);
        if (opt.showP) T(root0, rightEnd ? W - 4 : 4, yb - 50, `M_${R.label} = ${fmt(Math.abs(R.M))} ${FL}`, { anchor: rightEnd ? 'end' : 'start', color: COL.react });
      }
    });
    /* --- positions along the beam --- */
    const dimY = 8 + topH - 4;
    s('line', { x1: X(0), y1: dimY - 12, x2: X(L), y2: dimY - 12, stroke: COL.dim, 'stroke-width': 1 }, root0);
    let lastX = -99;
    b.events.forEach((e, i) => {
      const x = X(e);
      s('line', { x1: x, y1: dimY - 16, x2: x, y2: dimY - 8, stroke: COL.dim, 'stroke-width': 1 }, root0);
      if (x - lastX > 30 || i === b.events.length - 1) { T(root0, x, dimY + 2, fmt(e) + (i === b.events.length - 1 ? ' ' + Lu : ''), { anchor: i === b.events.length - 1 ? 'end' : 'middle', color: COL.dim, size: 10.5, weight: 400 }); lastX = x; }
    });
    T(root0, ml - 8, dimY - 8, 'x =', { anchor: 'end', color: COL.dim, size: 10.5, weight: 400 });

    /* --- diagrams --- */
    const panels = [];
    if (b.hasAxial) panels.push({ key: 'N', name: `N (${F})`, color: COL.axial, unit: F });
    panels.push({ key: 'V', name: `V (${F})`, color: COL.shear, unit: F }, { key: 'M', name: `M (${FL})`, color: COL.moment, unit: FL });
    const DU = `${F}·${Lu}³`;
    if (dOn) panels.push({ key: 'D', name: `EI·v (${DU})`, color: DCOL, unit: DU });
    const val = (sg, key, x) => (key === 'N' ? sg.N : key === 'V' ? sg.V(x) : sg.M(x));
    const frames = [];
    const xtk = b.events.filter((e, i, arr) => i === 0 || i === arr.length - 1 || (X(e) - X(arr[i - 1]) > 26));
    /* Deflected shape: the elastic curve EI·v, drawn to an exaggerated scale on the straight beam axis. */
    function deflPanel(p, pi) {
      const n = 160, full = [];
      let lo = 0, hi = 0;
      for (let i = 0; i <= n; i++) { const x = (L * i) / n, v = b.defl.y(x); full.push([x, v]); lo = Math.min(lo, v); hi = Math.max(hi, v); }
      const Fm = Charts.frame(svg, { x: ml, y: 8 + topH + pi * (ph + gap), w: pw, h: ph, xmin: 0, xmax: L, ymin: lo, ymax: hi, ylabel: p.name, ycolor: p.color, yside: 52, xticks: xtk, padY: 0.3, padTop: true, padBottom: true });
      s('line', { x1: Fm.X(0), y1: Fm.Y(0), x2: Fm.X(L), y2: Fm.Y(0), stroke: '#8c99a3', 'stroke-width': 1.4, 'stroke-dasharray': '5 4' }, Fm.g);
      b.sups.forEach((sp) => {
        const x = Fm.X(sp.x), y = Fm.Y(0);
        if (sp.type === 'fixed') s('rect', { x: x - (sp.x < 1e-9 ? 5 : sp.x > L - 1e-9 ? 0 : 2.5), y: y - 9, width: 5, height: 18, fill: COL.support }, Fm.g);
        else s('polygon', { points: `${x},${y + 1} ${x - 6},${y + 10} ${x + 6},${y + 10}`, fill: '#e8eef1', stroke: COL.support, 'stroke-width': 1.3 }, Fm.g);
      });
      Charts.curve(Fm, full.map(([x, v]) => [x, v * kD]), { color: p.color, width: 3.2 });
      b.hinges.forEach((xh) => s('circle', { cx: Fm.X(xh), cy: Fm.Y(b.defl.y(xh) * kD), r: 4, fill: '#fff', stroke: COL.ink, 'stroke-width': 1.4 }, Fm.g));
      const m = b.defl.max, right = Fm.X(m.x) > ml + pw * 0.6;
      Charts.mark(Fm, m.x, m.y * kD, opt.showP && Math.abs(X(m.x) - X(g.cut.x)) >= 190 ? `largest: ${fmt(m.y)} at x = ${fmt(m.x)}` : null, { color: p.color, anchor: right ? 'end' : 'start', dx: right ? -8 : 8, dy: m.y > 0 ? -8 : 16 });
      if (pw > 420) T(Fm.g, ml + pw - 6, 8 + topH + pi * (ph + gap) + 14, 'exaggerated, constant EI', { anchor: 'end', color: COL.dim, size: 10.5, weight: 400 });
      frames.push({ F: Fm, p, y: (x) => b.defl.y(x) * kD, full: (x) => b.defl.y(x) });
    }
    panels.forEach((p, pi) => {
      if (p.key === 'D') { deflPanel(p, pi); return; }
      let lo = 0, hi = 0;
      const curves = b.segs.map((sg) => {
        const n = (p.key === 'N' || (!sg.q0 && !sg.q1 && p.key === 'V')) ? 1 : 28, pts = [];
        for (let i = 0; i <= n; i++) { const x = sg.a + ((sg.b - sg.a) * i) / n, v = val(sg, p.key, x); pts.push([x, v]); lo = Math.min(lo, v); hi = Math.max(hi, v); }
        return pts;
      });
      const Fm = Charts.frame(svg, { x: ml, y: 8 + topH + pi * (ph + gap), w: pw, h: ph, xmin: 0, xmax: L, ymin: lo, ymax: hi, ylabel: p.name, ycolor: p.color, yside: 52, xticks: pi === panels.length - 1 ? xtk : false, padY: 0.24 });
      frames.push({ F: Fm, p });
      curves.forEach((pts) => Charts.curve(Fm, pts, { color: p.color, fill: p.color, fop: 0.22, width: 2 }));
      // vertical lines at jumps
      b.segs.forEach((sg, i) => {
        const prev = i ? val(b.segs[i - 1], p.key, sg.a) : 0, cur = val(sg, p.key, sg.a);
        if (Math.abs(prev - cur) > 1e-9) s('line', { x1: Fm.X(sg.a), y1: Fm.Y(prev), x2: Fm.X(sg.a), y2: Fm.Y(cur), stroke: p.color, 'stroke-width': 2 }, Fm.g);
        if (i === b.segs.length - 1) { const e = val(sg, p.key, sg.b); if (Math.abs(e) > 1e-9) s('line', { x1: Fm.X(sg.b), y1: Fm.Y(e), x2: Fm.X(sg.b), y2: Fm.Y(0), stroke: p.color, 'stroke-width': 2 }, Fm.g); }
      });
      if (!opt.showP) return;
      const put = (x, v, anchor) => { if (Math.abs(v) < 1e-9) return; T(Fm.g, Fm.X(x) + (anchor === 'start' ? 3 : anchor === 'end' ? -3 : 0), Fm.Y(v) + (v > 0 ? -5 : 13), fmt(v), { anchor, color: p.color, size: 11 }); };
      const scale = Math.max(Math.abs(lo), Math.abs(hi)) || 1;
      b.segs.forEach((sg, i) => {
        const va = val(sg, p.key, sg.a), vb = val(sg, p.key, sg.b), wide = Fm.X(sg.b) - Fm.X(sg.a) > 64;
        if (Math.abs(va - vb) < 1e-9 * scale) { put((sg.a + sg.b) / 2, va, 'middle'); return; }
        const prevB = i ? val(b.segs[i - 1], p.key, sg.a) : NaN, nextA = i < b.segs.length - 1 ? val(b.segs[i + 1], p.key, sg.b) : NaN;
        const contA = Math.abs(prevB - va) < 1e-9 * scale, contB = Math.abs(nextA - vb) < 1e-9 * scale;
        if (!contA) put(sg.a, va, wide ? 'start' : 'end');   // a jump: label the right-hand value here
        if (contB) put(sg.b, vb, 'middle'); else put(sg.b, vb, 'end');
      });
      if (p.key === 'M') {
        b.ext.zeros.filter((z) => z.kind === 'root' && Math.abs(z.M) > 1e-9).forEach((z) => {
          if (Math.abs(X(z.x) - X(g.cut.x)) < 90) { Charts.mark(Fm, z.x, z.M, null, { color: p.color }); return; }
          const right = Fm.X(z.x) > ml + pw * 0.7;
          Charts.mark(Fm, z.x, z.M, `${fmt(z.M)} at x = ${fmt(z.x)}`, { color: p.color, anchor: right ? 'end' : 'start', dx: right ? -7 : 7, dy: z.M > 0 ? -16 : 24 });
        });
      }
      if (p.key === 'V') b.ext.zeros.filter((z) => z.kind === 'root').forEach((z) => Charts.mark(Fm, z.x, 0, null, { color: p.color, r: 3.5 }));
    });

    /* --- the cut (only where it is used); moving loads mark their governing section --- */
    if (!cutMode()) {
      const ms = g.move && g.move.sec !== null && g.move.sec !== undefined ? g.move.sec : g.lift ? null : null;
      if (ms !== null) { const xm = X(ms), yE = 8 + topH + nP * ph + (nP - 1) * gap; s('line', { x1: xm, y1: 10, x2: xm, y2: yE, stroke: COL.accent, 'stroke-width': 1.6, 'stroke-dasharray': '6 4' }, svg); T(svg, xm + (ms > L * 0.75 ? -8 : 8), 15, `section at x = ${fmt(ms)} ${Lu}`, { anchor: ms > L * 0.75 ? 'end' : 'start', color: COL.accent, size: 12, weight: 700 }); }
      if (g.move && g.move.cur !== null && g.move.cur !== undefined) T(svg, W - 12, 32, `${g.move.name}: ${fmt(g.move.cur)} now`, { anchor: 'end', color: COL.load, size: 12, weight: 700 });
      if (g.rigid) T(svg, W - 12, 15, 'rigid footing: no deflected shape', { anchor: 'end', color: COL.ink, size: 11 });
      return;
    }
    const c = g.cut, xc = X(c.x), yEnd = 8 + topH + nP * ph + (nP - 1) * gap;
    const gc = s('g', {}, svg);
    if (g.cutMode) {
      // free-body diagram of the left segment: fade the right part and draw N, V, M on the cut face
      s('rect', { x: xc + 1, y: 0, width: Math.max(0, W - xc - 1), height: 8 + topH - 22, fill: '#fbfcfd', 'fill-opacity': 0.8 }, gc);
      const farR = xc > W - 200, lx = farR ? xc - 12 : xc + 62, an = farR ? 'end' : 'start', ly = farR ? 22 : yb - 34;
      if (c.N >= 0) arrow(gc, xc + 3, yb, xc + 40, yb, COL.axial, 2.6); else arrow(gc, xc + 40, yb, xc + 3, yb, COL.axial, 2.6);
      if (c.V >= 0) arrow(gc, xc + 12, yb - 4, xc + 12, yb + 38, COL.shear, 2.6); else arrow(gc, xc + 12, yb + 4, xc + 12, yb - 38, COL.shear, 2.6);
      arcArrow(gc, xc + 4, yb, 48, c.M >= 0 ? -55 : 55, c.M >= 0 ? 55 : -55, COL.moment, 2.4);
      T(gc, lx, ly, `N = ${fmt(c.N)} ${F}`, { anchor: an, color: COL.axial, size: 12.5, weight: 700 });
      T(gc, lx, ly + 16, `V = ${fmt(c.V)} ${F}`, { anchor: an, color: COL.shear, size: 12.5, weight: 700 });
      T(gc, lx, ly + 32, `M = ${fmt(c.M)} ${FL}`, { anchor: an, color: COL.moment, size: 12.5, weight: 700 });
    }
    s('line', { x1: xc, y1: 10, x2: xc, y2: yEnd, stroke: COL.accent, 'stroke-width': 1.8, 'stroke-dasharray': '6 4' }, gc);
    s('circle', { cx: xc, cy: 10, r: 6.5, fill: COL.accent, stroke: '#fff', 'stroke-width': 1.5 }, gc);
    const side = c.x > L * 0.75 ? 'end' : 'start', dx = side === 'end' ? -10 : 10;
    T(gc, xc + dx, 15, `cut at x = ${fmt(c.x)} ${Lu}` + (b.jumpAt(c.x) ? (c.side === 'L' ? ' (left side)' : ' (right side)') : ''), { anchor: side, color: COL.accent, size: 12, weight: 700 });
    frames.forEach(({ F: Fm, p, y, full }) => {
      if (p.key === 'D') { const v = full(c.x); Charts.mark(Fm, c.x, y(c.x), `EI·v = ${fmt(Math.abs(v) < 1e-9 * Math.abs(b.defl.max.y) ? 0 : v)} ${p.unit}`, { color: COL.accent, anchor: side, dx, dy: v > 0 ? -7 : 16, size: 12 }); return; }
      const v = c[p.key];
      Charts.mark(Fm, c.x, v, `${p.key} = ${fmt(v)} ${p.unit}`, { color: COL.accent, anchor: side, dx, dy: Fm.Y(v) - Fm.Y(Fm.y1) < 22 ? 16 : -7, size: 12 });
    });
  }

  /* ------------------------------------------------------------------ */
  /* 2D: cables                                                         */
  /* ------------------------------------------------------------------ */
  function cablePts(g) {
    if (g.kind === 'cableP') return g.pts.map((p) => [p.x, -p.sag]);
    const pts = []; for (let i = 0; i <= 80; i++) { const x = (g.L * i) / 80; pts.push([x, g.y(x)]); }
    return pts;
  }
  function drawCable2D(svg, res, U, opt) {
    const g = res.geo, { F, Lu } = g, L = g.L, pts = cablePts(g);
    const ys = pts.map((p) => p[1]), ymin = Math.min(...ys), ymax = Math.max(...ys), sagH = Math.max(ymax - ymin, L * 0.05);
    const D = UI.Draw2D(svg, { xmin: 0, xmax: L, ymin: ymin - sagH * 0.1, ymax }, { pad: 70, padT: 34, padB: 50 });
    svg._inv = null;
    const A = pts[0], B = pts[pts.length - 1], px = 1 / D.sc;
    // anchors
    [[A, -1], [B, 1]].forEach(([p, sg]) => {
      D.el('rect', { x: D.X(p[0]) + (sg < 0 ? -14 : 0), y: D.Y(p[1]) - 22, width: 14, height: 44, fill: '#dfe4e8', stroke: COL.support, 'stroke-width': 1.2 });
      D.dot(p, COL.support, null, { r: 4.5 });
    });
    D.text(A, 'A', { dx: -7, dy: 38, anchor: 'middle', size: 13, weight: 700 });
    D.text(B, g.kind === 'cableP' ? g.last : 'B', { dx: 7, dy: 38, anchor: 'middle', size: 13, weight: 700 });
    D.line([0, Math.max(A[1], B[1])], [L, Math.max(A[1], B[1])], { stroke: COL.dim, sw: 0.8, dash: '5 4', op: 0.6 });
    if (g.kind === 'cableU') {
      // deck hung from the cable, with the uniform load on it
      const yd = ymin - sagH * 0.22;
      for (let i = 1; i < 16; i++) { const x = (L * i) / 16; D.line([x, g.y(x)], [x, yd], { stroke: COL.support, sw: 1 }); }
      D.el('rect', { x: D.X(0), y: D.Y(yd), width: D.X(L) - D.X(0), height: 7, fill: COL.body, stroke: COL.bodyEdge, 'stroke-width': 1.2 });
      for (let i = 0; i <= 20; i++) { const x = (L * i) / 20; D.force([x, yd], [0, -1], 15, { color: COL.load, w: 1.2, head: 6 }); }
      D.lineP([D.X(0), D.Y(yd) - 15], [D.X(L), D.Y(yd) - 15], { stroke: COL.load, sw: 1.2 });
      if (opt.showP) D.text([L / 2, yd], `w₀ = ${fmt(g.w)} ${g.WL} along the horizontal`, { dy: 24, anchor: 'middle', color: COL.load });
    }
    D.pline(pts, { stroke: COL.cable, sw: 3 });
    if (g.kind === 'cableP') {
      g.pts.slice(1, -1).forEach((p) => {
        const q = [p.x, -p.sag];
        D.force([q[0], q[1] - 44 * px], [0, -1], 36, { color: COL.load, label: opt.showP ? `${fmt(p.P)} ${F}` : '', lp: 'head', ldx: 6, ldy: 4 });
        D.dot(q, COL.cable, p.name, { dx: -16, dy: -8 });
        if (opt.showP) D.dim([q[0], Math.max(A[1], q[1])], q, `${fmt(p.sag)} ${Lu}`, 0, { color: COL.dim, ldx: 5 });
      });
      if (opt.showP) g.segs.forEach((sg) => {
        const mx = (sg.a.x + sg.b.x) / 2, my = -(sg.a.sag + sg.b.sag) / 2;
        D.text([mx, my], `T = ${fmt(sg.T)} ${F}`, { dy: -9, anchor: sg.Vy > 0 ? 'start' : 'end', dx: sg.Vy > 0 ? 6 : -6, color: COL.tension, size: 12, weight: 700 });
      });
      D.force([A[0], A[1] + 46 * px], [0, 1], 34, { color: COL.react, label: opt.showP ? `A_y = ${fmt(g.Ay)} ${F}` : '', lp: 'head', ldx: 6, ldy: 2 });
      D.force([B[0], B[1] + 46 * px], [0, 1], 34, { color: COL.react, label: opt.showP ? `${g.last}_y = ${fmt(g.By)} ${F}` : '', lp: 'head', ldx: -6, ldy: 2, anchor: 'end' });
      D.force([A[0] - 52 * px, A[1]], [-1, 0], 34, { color: COL.react });
      D.force([B[0] + 52 * px, B[1]], [1, 0], 34, { color: COL.react });
      if (opt.showP) D.text([L / 2, Math.max(A[1], B[1])], `F_H = ${fmt(g.FH)} ${F} at both supports`, { dy: -8, anchor: 'middle', color: COL.react });
      let prev = 0;
      g.pts.slice(1).forEach((p) => { D.dim([prev, ymin - sagH * 0.1], [p.x, ymin - sagH * 0.1], `${fmt(p.x - prev)} ${Lu}`, -30, { color: COL.dim }); prev = p.x; });
    } else {
      const low = [g.xA, g.y(g.xA)];
      D.dot(low, COL.tension, null, { r: 4 });
      if (opt.showP) {
        D.text(low, `F_H = ${fmt(g.FH)} ${F}`, { dy: -9, dx: -10, anchor: 'end', color: COL.tension, size: 12.5, weight: 700 });
        D.dim([g.xA, A[1]], low, `${fmt(g.hA)} ${Lu}`, 0, { color: COL.dim, ldx: 5 });
        if (Math.abs(g.hA - g.hB) > 1e-9) D.dim([L * 0.92, B[1]], [L * 0.92, low[1]], `${fmt(g.hB)} ${Lu}`, 0, { color: COL.dim, ldx: 5 });
        D.dim([0, ymin - sagH * (g.kind === 'cableU' ? 0.22 : 0.1)], [L, ymin - sagH * (g.kind === 'cableU' ? 0.22 : 0.1)], `L = ${fmt(L)} ${Lu}`, g.kind === 'cableU' ? -44 : -40, { color: COL.dim });
        if (g.kind === 'catenary') D.text([L / 2, ymin], `w₀ = ${fmt(g.w)} ${g.WL} along the cable, length ${fmt(g.len)} ${Lu}`, { dy: 20, anchor: 'middle', color: COL.load });
      }
      // maximum tension, tangent to the cable at the higher support
      const atA = g.T(0) >= g.T(L), p = atA ? A : B, x0 = atA ? 0 : L, e = L * 1e-4;
      const sl = (g.y(x0 + (atA ? e : 0)) - g.y(x0 - (atA ? 0 : e))) / e, dir = atA ? [-1, -sl] : [1, sl], m = Math.hypot(dir[0], dir[1]);
      const tip = [p[0] + (dir[0] / m) * 44 * px, p[1] + (dir[1] / m) * 44 * px];
      D.arrow(p, tip, { color: COL.tension, w: 3, head: 12 });
      if (opt.showP) D.text(p, `T_max = ${fmt(g.Tmax)} ${F}`, { dy: -34, dx: atA ? -12 : 12, anchor: atA ? 'start' : 'end', color: COL.tension, size: 12.5, weight: 700 });
    }
  }
  /* pipe assembly: the pipe, the loads beyond B, and the internal force and moment on the cut face */
  function pipeItems(g, opt) {
    const P = g.pipe.concat([g.B]), e = Math.max(...[0, 1, 2].map((k) => Math.max(...P.map((p) => p[k])) - Math.min(...P.map((p) => p[k]))), 1e-9);
    const it = [], Fmax = Math.max(...g.loads.map((l) => Math.hypot(...l.F)), Math.hypot(...g.Fb), 1e-12), Mmax = Math.max(...g.cps.map((c) => Math.hypot(...c)), Math.hypot(...g.Mb), 1e-12);
    const add = (a, d, len, color, kind, label) => { const m = Math.hypot(...d); if (!(m > 1e-12)) return; it.push({ a, b: a.map((x, i) => x + (d[i] / m) * len), color, kind, label }); };
    for (let i = 0; i + 1 < g.pipe.length; i++) it.push({ a: g.pipe[i], b: g.pipe[i + 1], color: '#7f8c8d', w: 5, kind: 'line' });
    it.push({ a: g.B, color: '#1d2733', kind: 'dot', label: 'B' });
    g.loads.forEach((l, i) => add(l.r, l.F, e * (0.2 + 0.25 * Math.hypot(...l.F) / Fmax), COL.load, 'arrow', opt.showP ? `F${i + 1} = ${fmt(Math.hypot(...l.F))} ${g.F}` : `F${i + 1}`));
    g.cps.forEach((c, i) => add(g.loads.length ? g.loads[g.loads.length - 1].r : g.B, c, e * 0.3, '#8e44ad', 'moment', `M${i + 1}`));
    add(g.B, g.Fb, e * (0.2 + 0.25 * Math.hypot(...g.Fb) / Fmax), COL.react, 'arrow', opt.showP ? `F_B = ${fmt(Math.hypot(...g.Fb))} ${g.F}` : 'F_B');
    add(g.B, g.Mb, e * (0.2 + 0.2 * Math.hypot(...g.Mb) / Mmax), '#8e44ad', 'moment', opt.showP ? `M_B = ${fmt(Math.hypot(...g.Mb))} ${g.FL}` : 'M_B');
    return { it, e };
  }
  M.draw2D = (svg, res, U, opt) => (res.geo.kind === 'pipe3d' ? Charts.twoViews(svg, pipeItems(res.geo, opt).it) : (res.geo.kind === 'beam' ? drawBeam2D : drawCable2D)(svg, res, U, opt));

  M.plot = function (svg, res) {
    if (res.geo.kind === 'pipe3d') return false;
    const g = res.geo;
    if (g.kind === 'beam') {
      if (!g.move || !g.move.il || !g.move.il.xs || S().mv.showIL === false) return false;
      const il = g.move.il, pts = il.xs.map((x, i) => [x, il.ys[i]]);
      const pk = pts.reduce((a, q) => (Math.abs(q[1]) > Math.abs(a[1]) ? q : a), [0, 0]);
      return Charts.plot(svg, { xlabel: `x (${g.Lu})`, ylabel: 'Influence line y', series: [{ pts, color: '#1d2733', fill: '#1f5fa8', fop: 0.15, width: 2 }], marks: [{ x: pk[0], y: pk[1], label: `y = ${fmt(pk[1])}`, color: '#1d2733', anchor: pk[0] > (il.xs[il.xs.length - 1]) / 2 ? 'end' : 'start', dx: pk[0] > il.xs[il.xs.length - 1] / 2 ? -8 : 8 }] });
    }
    let pts = [], mark;
    if (g.kind === 'cableP') { g.segs.forEach((sg) => pts.push([sg.a.x, sg.T], [sg.b.x, sg.T])); const m = g.segs.reduce((a, b) => (b.T > a.T ? b : a)); mark = { x: (m.a.x + m.b.x) / 2, y: m.T }; }
    else { for (let i = 0; i <= 80; i++) { const x = (g.L * i) / 80; pts.push([x, g.T(x)]); } mark = g.T(0) >= g.T(g.L) ? { x: 0, y: g.T(0) } : { x: g.L, y: g.T(g.L) }; }
    return Charts.plot(svg, {
      xlabel: `x (${g.Lu})`, ylabel: `Tension T (${g.F})`,
      series: [{ pts, color: COL.tension, fill: COL.tension, fop: 0.12 }, { pts: [[0, g.FH], [g.L, g.FH]], color: COL.react, dash: '6 4', width: 1.6, name: 'F_H' }],
      marks: [Object.assign(mark, { label: `T_max = ${fmt(g.Tmax)} ${g.F}`, color: COL.tension, anchor: mark.x > g.L / 2 ? 'end' : 'start', dx: mark.x > g.L / 2 ? -8 : 8, dy: 14 })],
    });
  };

  /* ------------------------------------------------------------------ */
  /* 3D views                                                           */
  /* ------------------------------------------------------------------ */
  function arrow3(v, tail, tip, color, lw) {
    v.line([tail, tip], color, lw || 2.5);
    const d = [tip[0] - tail[0], tip[1] - tail[1], tip[2] - tail[2]], m = Math.hypot(d[0], d[1], d[2]) || 1, u = d.map((x) => x / m), hs = Math.min(m * 0.35, v._hs || 0.3);
    const n = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const c = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]];
    const base = tip.map((x, i) => x - u[i] * hs);
    [[c, 1], [c, -1], [[0, 0, 1], 1], [[0, 0, 1], -1]].forEach(([w, sg]) => v.line([tip, base.map((x, i) => x + w[i] * sg * hs * 0.35)], color, lw || 2.5));
  }
  function drawBeam3D(v, res, U, opt) {
    const g = res.geo, b = g.beam, { F, FL } = g, L = b.L;
    const d = L / 22, w = L / 14, z0 = -w / 2, z1 = w / 2; v._hs = L / 28;
    const dOn = showDefl() && b.defl && !b.defl.flat, kD = S().play !== 'cut' ? defK() : 1;
    const dsc = dOn ? ((L * 0.07) / Math.abs(b.defl.max.y)) * kD : 0, dy = (x) => (dOn ? b.defl.y(x) * dsc : 0);
    // the beam is drawn as an I-beam; with the deflected shape on it is bent (exaggerated) and coloured
    // by the size of the deflection, from blue (none) to red (largest), like a contour plot
    const n = dOn ? 48 : 1, vmax = dOn ? Math.abs(b.defl.max.y) || 1 : 1, h2 = d / 2, b2 = w / 2, tf = d * 0.2, tw = w * 0.09;
    const prof = [[-h2, -b2], [-h2, b2], [-h2 + tf, b2], [-h2 + tf, tw], [h2 - tf, tw], [h2 - tf, b2], [h2, b2], [h2, -b2], [h2 - tf, -b2], [h2 - tf, -tw], [-h2 + tf, -tw], [-h2 + tf, -b2]];
    for (let i = 0; i < n; i++) {
      const xa = (L * i) / n, xb = (L * (i + 1)) / n, ya = dy(xa), yb2 = dy(xb), c = dOn ? root.Anim.contour((kD * Math.abs(b.defl.y((xa + xb) / 2))) / vmax) : '#b9c2cb';
      prof.forEach((p, k) => { const q = prof[(k + 1) % prof.length]; v.face([[xa, ya + p[0], p[1]], [xb, yb2 + p[0], p[1]], [xb, yb2 + q[0], q[1]], [xa, ya + q[0], q[1]]], c, 1, dOn ? null : '#4a5661', 0.6); });
    }
    [0, L].forEach((x) => v.face(prof.map((p) => [x, dy(x) + p[0], p[1]]), dOn ? root.Anim.contour((kD * Math.abs(b.defl.y(x))) / vmax) : '#b9c2cb', 1, '#4a5661'));
    if (dOn) {
      const cl = []; for (let i = 0; i <= 40; i++) { const x = (L * i) / 40; cl.push([x, dy(x) + h2, z1]); }
      v.line(cl, '#1d2733', 1.2);
      v.line([[0, 0, z1], [L, 0, z1]], '#6b7785', 1.2, [5, 4]);
      if (opt.showP) v.label([b.defl.max.x, dy(b.defl.max.x) + (b.defl.max.y > 0 ? d : -d), z1], `EI·v = ${fmt(b.defl.max.y)} ${F}·${g.Lu}³`, DCOL);
    }
    b.sups.forEach((sp) => {
      if (sp.type === 'fixed') { const x0 = sp.x > L - 1e-9 ? L : sp.x < 1e-9 ? -d * 1.2 : sp.x - d * 0.6; v.box(x0, -d * 2.4, z0 * 1.8, x0 + d * 1.2, d * 2.4, z1 * 1.8, '#8d98a3', 1, '#4a5661'); }
      else if (sp.type === 'pin') v.extrude([[sp.x, -d / 2], [sp.x - d * 1.1, -d * 2.3], [sp.x + d * 1.1, -d * 2.3]], z0, z1, '#7fb394', 1, '#3c6b50');
      else { const poly = []; for (let i = 0; i < 14; i++) { const a = (i / 14) * 2 * Math.PI; poly.push([sp.x + d * 0.85 * Math.cos(a), -d / 2 - d * 0.9 + d * 0.85 * Math.sin(a)]); } v.extrude(poly, z0, z1, '#7fb394', 1, '#3c6b50'); }
      v.label([sp.x, -d * 2.6, z1], sp.label, '#1d2733');
    });
    const Pmax = Math.max(1e-12, ...b.acts.filter((a) => a.P !== undefined).map((a) => Math.abs(a.P)));
    const wmax = Math.max(1e-12, ...b.dists.map((q) => Math.max(Math.abs(q.w1), Math.abs(q.w2))));
    const hl = L / 7;
    b.dists.forEach((q) => {
      const sg = q.w1 < 0 || q.w2 < 0 ? -1 : 1, y0 = sg * d / 2, ha = sg * hl * 0.75 * Math.abs(q.w1) / wmax, hb2 = sg * hl * 0.75 * Math.abs(q.w2) / wmax;
      v.extrude([[q.x1, y0 + dy(q.x1)], [q.x1, y0 + ha + dy(q.x1)], [q.x2, y0 + hb2 + dy(q.x2)], [q.x2, y0 + dy(q.x2)]], z0, z1, '#c0392b', 0.22, '#c0392b');
      if (opt.showP) v.label([(q.x1 + q.x2) / 2, y0 + (ha + hb2) / 2 + sg * d * 0.4, 0], q.w1 === q.w2 ? `${fmt(Math.abs(q.w1))} ${g.F}/${g.Lu}` : `${fmt(Math.abs(q.w1))} → ${fmt(Math.abs(q.w2))} ${g.F}/${g.Lu}`, '#c0392b');
    });
    b.acts.forEach((a) => {
      if (a.Mz) { const pts = []; for (let i = 0; i <= 20; i++) { const t = (-50 + 280 * (i / 20)) * DEG; pts.push([a.x + d * 2 * Math.cos(t), d * 2 * Math.sin(t), z1 * 1.05]); } if (a.Mz < 0) pts.reverse(); v.line(pts, '#8e44ad', 2.5); arrow3(v, pts[18], pts[20], '#8e44ad'); if (opt.showP) v.label([a.x, d * 2.4, z1], `${fmt(Math.abs(a.Mz))} ${FL}`, '#8e44ad'); return; }
      const m = Math.hypot(a.Fx, a.Fy) || 1, len = hl * (0.6 + 0.4 * Math.abs(a.P) / Pmax), tip = [a.x, (a.Fy > 0 ? -d / 2 : d / 2) + dy(a.x), 0], tail = [a.x - (a.Fx / m) * len, tip[1] - (a.Fy / m) * len, 0];
      arrow3(v, tail, tip, '#c0392b', 3);
      if (opt.showP) v.label(tail, `${fmt(Math.abs(a.P))} ${F}`, '#c0392b');
    });
    b.reactions.forEach((R) => {
      if (R.Ry) { const y0 = -d * 2.6, y1 = y0 - hl * 0.7; if (R.Ry > 0) arrow3(v, [R.x, y1, 0], [R.x, y0, 0], '#1e7a45', 3); else arrow3(v, [R.x, y0, 0], [R.x, y1, 0], '#1e7a45', 3); if (opt.showP) v.label([R.x, y1, 0], `${R.label}_y = ${fmt(Math.abs(R.Ry))} ${F}`, '#1e7a45'); }
    });
    b.hinges.forEach((x) => v.circle(x, 0, 0, d * 0.5, '#1d2733', 2));
    // shear and moment diagrams as slabs below the beam
    const slab = (key, base, color, name) => {
      let mx = 1e-12; const val = (sg, x) => (key === 'V' ? sg.V(x) : sg.M(x));
      b.segs.forEach((sg) => { for (let i = 0; i <= 12; i++) mx = Math.max(mx, Math.abs(val(sg, sg.a + ((sg.b - sg.a) * i) / 12))); });
      const sc = (L * 0.13) / mx, zz = w * 0.18;
      b.segs.forEach((sg) => {
        const n = 14; let prev = null;
        for (let i = 0; i <= n; i++) {
          const x = sg.a + ((sg.b - sg.a) * i) / n, y = val(sg, x) * sc;
          if (prev) v.extrude([[prev[0], base], [prev[0], base + prev[1]], [x, base + y], [x, base]], -zz, zz, color, 0.55, null, { sideStroke: null });
          prev = [x, y];
        }
        const top = []; for (let i = 0; i <= n; i++) { const x = sg.a + ((sg.b - sg.a) * i) / n; top.push([x, base + val(sg, x) * sc, zz]); }
        v.line(top, color, 2);
      });
      v.line([[0, base, zz], [L, base, zz]], '#34495e', 1.2);
      v.label([-L * 0.1, base, zz], name, color);
      return sc;
    };
    slab('V', -L * 0.34, '#c0563a', `V (${F})`);
    const scM = slab('M', -L * 0.68, '#2f7fc1', `M (${FL})`);
    const e = b.ext.Mabs;
    if (opt.showP && Math.abs(e.M) > 1e-9) v.label([e.x, -L * 0.68 + e.M * scM, w * 0.18], `${fmt(e.M)} ${FL}`, '#2f7fc1');
    const c = g.cut;
    v.line([[c.x, hl + d, 0], [c.x, -L * 0.84, 0]], '#d4612a', 1.8, [6, 4]);
    if (opt.showP) v.label([c.x, hl + d, 0], `cut x = ${fmt(c.x)} ${g.Lu}`, '#d4612a');
    v.autoBounds();
  }
  function drawCable3D(v, res, U, opt) {
    const g = res.geo, { F } = g, L = g.L, pts = cablePts(g);
    const ys = pts.map((p) => p[1]), ymin = Math.min(...ys), ymax = Math.max(...ys), Hh = Math.max(ymax - ymin, L * 0.08);
    const t = L / 60, zc = g.kind === 'cableU' ? L / 12 : 0, yb = ymin - Hh * 0.45; v._hs = L / 30;
    const A = pts[0], B = pts[pts.length - 1];
    [[A, 0], [B, L]].forEach(([p, x]) => (zc ? [-zc, zc] : [0]).forEach((z) => v.box(x - t, yb, z - t, x + t, p[1] + t, z + t, '#8d98a3', 1, '#4a5661')));
    v.face([[-L * 0.06, yb, -zc - L * 0.08], [L * 1.06, yb, -zc - L * 0.08], [L * 1.06, yb, zc + L * 0.08], [-L * 0.06, yb, zc + L * 0.08]], '#dfe6ea', 0.8, '#b8c2c9', 1, -1);
    (zc ? [-zc, zc] : [0]).forEach((z) => v.line(pts.map((p) => [p[0], p[1], z]), '#2c3e50', 3.5));
    if (g.kind === 'cableU') {
      const yd = ymin - Hh * 0.2;
      v.box(0, yd - t * 0.8, -zc, L, yd, zc, '#b9c2cb', 1, '#4a5661');
      for (let i = 1; i < 16; i++) { const x = (L * i) / 16; [-zc, zc].forEach((z) => v.line([[x, g.y(x), z], [x, yd, z]], '#6b7785', 1)); }
      if (opt.showP) v.label([L / 2, yd, zc], `w₀ = ${fmt(g.w)} ${g.WL}`, '#c0392b');
    }
    if (g.kind === 'cableP') {
      g.pts.slice(1, -1).forEach((p) => {
        const y = -p.sag, len = Hh * 0.28;
        arrow3(v, [p.x, y, 0], [p.x, y - len, 0], '#c0392b', 3);
        v.box(p.x - t * 1.3, y - len - t * 2.6, -t * 1.3, p.x + t * 1.3, y - len, t * 1.3, '#d98b80', 1, '#a3281f');
        if (opt.showP) v.label([p.x, y - len - t * 2.6, t * 1.3], `${p.name}: ${fmt(p.P)} ${F}`, '#c0392b');
      });
      if (opt.showP) g.segs.forEach((sg) => v.label([(sg.a.x + sg.b.x) / 2, -(sg.a.sag + sg.b.sag) / 2, 0], `T = ${fmt(sg.T)} ${F}`, '#8e44ad'));
    } else if (opt.showP) {
      v.label([g.xA, g.y(g.xA), zc], `F_H = ${fmt(g.FH)} ${F}`, '#8e44ad');
      const atA = g.T(0) >= g.T(L); v.label([atA ? 0 : L, (atA ? A : B)[1] + t * 2, zc], `T_max = ${fmt(g.Tmax)} ${F}`, '#8e44ad');
    }
    v.autoBounds();
  }
  function drawPipe3D(v, res, U, opt) {
    const g = res.geo, { it, e } = pipeItems(g, opt), V = (p) => [p[0], p[2], -p[1]], r = e * 0.025; v._hs = e * 0.05;
    for (let i = 0; i + 1 < g.pipe.length; i++) {
      const a = g.pipe[i], b = g.pipe[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (!(L > 0)) continue;
      const lo = a.map((x, k) => Math.min(x, b[k]) - r), hi = a.map((x, k) => Math.max(x, b[k]) + r), A = V(lo), Bv = V(hi);
      v.box(Math.min(A[0], Bv[0]), Math.min(A[1], Bv[1]), Math.min(A[2], Bv[2]), Math.max(A[0], Bv[0]), Math.max(A[1], Bv[1]), Math.max(A[2], Bv[2]), '#b8c2ca', 1, '#4a5661');
    }
    const p0 = V(g.pipe[0]), h = e * 0.06; v.box(p0[0] - h, p0[1] - h, p0[2] - h, p0[0] + h, p0[1] + h, p0[2] + h, '#7f8c8d', 1, '#1d2733'); v.label([p0[0] + h, p0[1] + h, p0[2]], 'support', '#1d2733');
    it.filter((x) => x.kind !== 'line').forEach((x) => {
      if (x.kind === 'dot') { v.label(V(x.a), x.label, '#1d2733'); return; }
      arrow3(v, V(x.a), V(x.b), x.color, 2.6);
      if (x.kind === 'moment') { const d = x.b.map((q, k) => q - x.a[k]), m = Math.hypot(...d); arrow3(v, V(x.a), V(x.a.map((q, k) => q + d[k] * 0.86)), x.color, 2.6); }
      v.label(V(x.b), x.label, x.color);
    });
    v.autoBounds();
  }
  M.draw3D = (v, res, U, opt) => (res.geo.kind === 'pipe3d' ? drawPipe3D : res.geo.kind === 'beam' ? drawBeam3D : drawCable3D)(v, res, U, opt);

  /* ------------------------------------------------------------------ */
  /* Presets: complete snapshots merged over the defaults.              */
  /* "Test" presets carry the expected answer; `fails` marks a preset   */
  /* whose error message is the expected result.                        */
  /* ------------------------------------------------------------------ */
  const SS = (L) => [{ type: 'pin', x: 0 }, { type: 'roller', x: L }];
  const kMax = 'Maximum moment (most positive)', kMin = 'Minimum moment (most negative)';
  const SSup = (L) => [{ type: 'pin', x: 0 }, { type: 'roller', x: L }];
  const MV = (o) => Object.assign({ train: { kind: 'wheels', wheels: [{ P: 35.6 }, { P: 142.4, gap: 4.3 }], reversible: true, P1: 100, w: 9.35, Pm: 80, Pv: 115, wl: 12, len: 0 }, impact: 0, dead: 0, want: ['R:A', 'Mmax'], il: [], show: 0 }, o);
  M.presets = [
    { name: 'Test: CE Ref 4 May 2015 #8, 50 kN on a level 20-m cable with 1.5 m sag: equal tensions at x = 10 m', units: 'SI', state: { mode: 'cableP', fu: 'kN', cab: { span: 20, hB: 0, loads: [{ x: 5, P: 50 }], known: 'sag', at: 1, sag: 1.5, FH: 6, findX: true } },
      expect: [{ k: 'Load position for equal tensions', v: 10 }] },
    { name: 'Test: CE Ref 4 May 2017 #14, 60-m pipeline cable, 6.5 kN/m, sag 3 m, 75-mm cable: 225 MPa at T_max', units: 'SI', state: { mode: 'cableU', fu: 'kN', par: { L: 60, level: true, hA: 3, hB: 3, w0: 6.5, given: 'sag', Tmax: 2000, len: 61, d: 75 } },
      expect: [{ k: 'Maximum tension T_max', v: 994.3 }, { k: 'Stress at T_max', v: 225 }] },
    { name: 'Test: CE Ref 4 May 2017 #15, the same cable, sag 2 m, allowable 2000 kN: additional load 2.311 kN/m', units: 'SI', state: { mode: 'cableU', fu: 'kN', par: { L: 60, level: true, hA: 2, hB: 2, w0: 6.5, given: 'sagT', Tmax: 2000, len: 61, d: 0 } },
      expect: [{ k: 'Load w₀ for the sag and T_max', v: 8.811 }, { k: 'Additional load over the w₀ given', v: 2.311 }] },
    { name: 'Test: CE Ref 4 Nov 2017 #11–12, 7 kN/m, sag 3 m, 75-mm cable: 237.67 MPa at mid-length; allowable 2000 kN: additional 6.074 kN/m', units: 'SI', state: { mode: 'cableU', fu: 'kN', par: { L: 60, level: true, hA: 3, hB: 3, w0: 7, given: 'sagT', Tmax: 2000, len: 61, d: 0 } },
      expect: [{ k: 'Additional load over the w₀ given', v: 6.074 }] },
    { name: 'Test: CE Ref 4 Nov 2017 #11, stress at mid-length 237.67 MPa (T = F_H)', units: 'SI', state: { mode: 'cableU', fu: 'kN', par: { L: 60, level: true, hA: 3, hB: 3, w0: 7, given: 'sag', Tmax: 2000, len: 61, d: 75 } },
      expect: [{ k: 'Stress at the lowest point (mid-length)', v: 237.67 }] },
    { name: 'Test: CE Ref 4 Nov 2015 #20–22, sign 2.4 × 1 m on an 8-m pole, wind 1.6 kPa (M 30.72, T 6.144 (printed 6.104), V 3.84 kN)', units: 'SI', state: ((o) => ({ mode: 'pipe3d', fu: 'kN', pp: Object.assign({ pipe: [], B: { x: 0, y: 0, z: 0 }, axis: 'x', loads: [], couples: [], dists: [], panels: [], sec: { kind: 'none', d: 50, do: 100, t: 5 } }, o) }))({ pipe: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 8 }, { x: 2.8, y: 0, z: 8 }], axis: 'z', panels: [{ p: 1.6, dir: '+y', b: 2.4, h: 1, x: 1.6, y: 0, z: 8 }] }),
      expect: [{ k: 'Resultant bending moment M', v: 30.72 }, { k: 'T_z (torque)', v: -6.144 }, { k: 'Resultant shear V', v: 3.84 }] },
    { name: 'Test: CE Ref 4 May 2017 #16–18, bar fixed at A, 1.2 m with 8 kN/m, 0.3-m arm with 40 kN (M 53.76, T 12, V 49.6)', units: 'SI', state: ((o) => ({ mode: 'pipe3d', fu: 'kN', pp: Object.assign({ pipe: [], B: { x: 0, y: 0, z: 0 }, axis: 'x', loads: [], couples: [], dists: [], panels: [], sec: { kind: 'none', d: 50, do: 100, t: 5 } }, o) }))({ pipe: [{ x: 0, y: 0, z: 0 }, { x: 1.2, y: 0, z: 0 }, { x: 1.2, y: 0.3, z: 0 }], axis: 'x', dists: [{ x1: 0, y1: 0, z1: 0, x2: 1.2, y2: 0, z2: 0, w: 8, dir: '-z' }], loads: [{ x: 1.2, y: 0.3, z: 0, Fx: 0, Fy: 0, Fz: -40 }] }),
      expect: [{ k: 'Resultant bending moment M', v: 53.76 }, { k: 'T_x (torque)', v: 12 }, { k: 'Resultant shear V', v: 49.6 }] },
    { name: 'Test: CE Ref 4 Nov 2016 #28–30, bar 2.5 m with 8 kN/m and a 0.3-m arm with 40 kN (M 125, T 12, V 60)', units: 'SI', state: ((o) => ({ mode: 'pipe3d', fu: 'kN', pp: Object.assign({ pipe: [], B: { x: 0, y: 0, z: 0 }, axis: 'x', loads: [], couples: [], dists: [], panels: [], sec: { kind: 'none', d: 50, do: 100, t: 5 } }, o) }))({ pipe: [{ x: 0, y: 0, z: 0 }, { x: 2.5, y: 0, z: 0 }, { x: 2.5, y: 0.3, z: 0 }], axis: 'x', dists: [{ x1: 0, y1: 0, z1: 0, x2: 2.5, y2: 0, z2: 0, w: 8, dir: '-z' }], loads: [{ x: 2.5, y: 0.3, z: 0, Fx: 0, Fy: 0, Fz: -40 }] }),
      expect: [{ k: 'Resultant bending moment M', v: 125 }, { k: 'T_x (torque)', v: 12 }, { k: 'Resultant shear V', v: 60 }] },
    { name: 'Test: CE Ref 5 Nov 2019 #10–12, 50-mm shaft bent into a 60° arc of radius 0.8 m, 5 kN at the end (τ_V 3.395, τ_T 81.49, σ 282.35 MPa)', units: 'SI', state: ((o) => ({ mode: 'pipe3d', fu: 'kN', pp: Object.assign({ pipe: [], B: { x: 0, y: 0, z: 0 }, axis: 'x', loads: [], couples: [], dists: [], panels: [], sec: { kind: 'none', d: 50, do: 100, t: 5 } }, o) }))({ pipe: [{ x: 0.8, y: 0, z: 0 }, { x: 0.4, y: 0.69282, z: 0, arc: true, cx: 0, cy: 0, cz: 0 }], B: { x: 0.8, y: 0, z: 0 }, axis: 'y', loads: [{ x: 0.4, y: 0.69282, z: 0, Fx: 0, Fy: 0, Fz: -5 }], sec: { kind: 'solid', d: 50, do: 100, t: 5 } }),
      expect: [{ k: 'Transverse shear stress', v: 3.395 }, { k: 'Torsional shear stress', v: 81.49 }, { k: 'Bending stress at the section', v: 282.35 }] },
    { name: 'Test: CE Ref 5 Nov 2021 #16–18, bar curved in plan, R = 3.2 m, 40°, P = 45 kN (V 45, M 92.57, T 33.7)', units: 'SI', state: ((o) => ({ mode: 'pipe3d', fu: 'kN', pp: Object.assign({ pipe: [], B: { x: 0, y: 0, z: 0 }, axis: 'x', loads: [], couples: [], dists: [], panels: [], sec: { kind: 'none', d: 50, do: 100, t: 5 } }, o) }))({ pipe: [{ x: 3.2, y: 0, z: 0 }, { x: 2.45134, y: 2.05692, z: 0, arc: true, cx: 0, cy: 0, cz: 0 }], B: { x: 3.2, y: 0, z: 0 }, axis: 'y', loads: [{ x: 2.45134, y: 2.05692, z: 0, Fx: 0, Fy: 0, Fz: -45 }] }),
      expect: [{ k: 'Resultant shear V', v: 45 }, { k: 'M_x', v: 92.57 }, { k: 'T_y (torque)', v: 33.7 }] },
    { name: 'Test: CE Ref 4 May 2015 #23–25, truck 19.6 + 78.6 kN (4.3 m) on a 22-m span with a 3-m overhang (498.78, −235.8 kN·m; shear 94.37 kN)', units: 'SI', state: { mode: 'move', fu: 'kN', L: 25, supports: [{ type: 'pin', x: 3 }, { type: 'roller', x: 25 }], loads: [], hinges: [], mv: MV({ train: { kind: 'wheels', wheels: [{ P: 19.6 }, { P: 78.6, gap: 4.3 }], reversible: true }, want: ['Mmax', 'M-max', 'Vmax'] }) },
      expect: [{ k: 'Maximum positive moment', v: 498.78 }, { k: 'Maximum negative moment', v: -235.8 }, { k: 'Maximum shear', v: 94.369 }] },
    { name: 'Test: CE Ref 4 May 2017 #25–27, lane 9.35 kN/m with 80 / 115 kN on a 22-m span with a 3-m overhang (1005.68, 217.85, −282.1)', units: 'SI', state: { mode: 'move', fu: 'kN', L: 25, supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: 22 }], loads: [], hinges: [], mv: MV({ train: { kind: 'lane', wheels: [{ P: 1 }], w: 9.35, Pm: 80, Pv: 115, wl: 0, len: 0 }, want: ['M:11', 'V:0', 'M-:22'] }) },
      expect: [{ k: 'Maximum moment at x = 11 m', v: 1005.68 }, { k: 'Maximum shear at x = 0 m', v: 217.85 }, { k: 'Maximum negative moment at x = 22 m', v: -282.1 }] },
    { name: 'Test: CE Ref 6 Nov 2025 #43–44, member GH from its influence line (0, 1.125, 0.75, 0.375, 0 at 4.3-m panels): truck 145 + 35 kN, 189.375 kN', units: 'SI', state: { mode: 'move', fu: 'kN', L: 17.2, supports: SSup(17.2), loads: [], hinges: [], mv: MV({ train: { kind: 'wheels', wheels: [{ P: 145 }, { P: 35, gap: 4.3 }], reversible: true }, want: ['Mmax'], il: [{ x: 0, y: 0 }, { x: 4.3, y: 1.125 }, { x: 8.6, y: 0.75 }, { x: 12.9, y: 0.375 }, { x: 17.2, y: 0 }] }) },
      expect: [{ k: 'Maximum value from the influence line', v: 189.375 }] },
    { name: 'Test: CE Ref 6 Nov 2025 #44, the same influence line under a tandem 108 + 108 kN, 1.2 m apart: 231.70 kN', units: 'SI', state: { mode: 'move', fu: 'kN', L: 17.2, supports: SSup(17.2), loads: [], hinges: [], mv: MV({ train: { kind: 'wheels', wheels: [{ P: 108 }, { P: 108, gap: 1.2 }], reversible: true }, want: ['Mmax'], il: [{ x: 0, y: 0 }, { x: 4.3, y: 1.125 }, { x: 8.6, y: 0.75 }, { x: 12.9, y: 0.375 }, { x: 17.2, y: 0 }] }) },
      expect: [{ k: 'Maximum value from the influence line', v: 231.70 }] },
    { name: 'Test: CE Ref 4 Nov 2015 #26, combined footing, P1 = 1200 and P2 = 800 kN 6 m apart, right end 3 m past P2: a = 4.2 m', units: 'SI', state: ((o) => ({ mode: 'soil', fu: 'kN', soil: Object.assign({ loads: [], find: 'L', left: 0, L: 6, right: 0, qGiven: 0, at: 0 }, o) }))({ loads: [{ kind: 'point', x: 0, P: 1200 }, { kind: 'point', x: 6, P: 800 }], find: 'Lright', right: 9 }),
      expect: [{ k: 'Overhang beyond the first load', v: 4.2 }, { k: 'Length for uniform pressure L', v: 13.2 }] },
    { name: 'Test: CE Ref 4 Nov 2015 #27–28, P1 = P2 = 1200 kN, a = 3 m, L = 12 m: max shear 600 kN (the choices print 6000), zero moment at 6 m', units: 'SI', state: ((o) => ({ mode: 'soil', fu: 'kN', soil: Object.assign({ loads: [], find: 'L', left: 0, L: 6, right: 0, qGiven: 0, at: 0 }, o) }))({ loads: [{ kind: 'point', x: 0, P: 1200 }, { kind: 'point', x: 6, P: 1200 }], find: 'none', left: -3, L: 12 }),
      expect: [{ k: 'Largest shear |V|max', v: 600 }, { k: 'Inflection point 1, x', v: 6 }] },
    { name: 'Test: CE Ref 4 Nov 2015 #29, pad with 290 kN/m on its first 3 m and 580 kN/m 6 m further: L = 15 m', units: 'SI', state: ((o) => ({ mode: 'soil', fu: 'kN', soil: Object.assign({ loads: [], find: 'L', left: 0, L: 6, right: 0, qGiven: 0, at: 0 }, o) }))({ loads: [{ kind: 'dist', x1: 0, x2: 3, w1: 290, w2: 290 }, { kind: 'dist', x1: 9, x2: 12, w1: 580, w2: 580 }], find: 'L', left: 0 }),
      expect: [{ k: 'Length for uniform pressure L', v: 15 }] },
    { name: 'Test: CE Ref 4 Nov 2015 #30–31, the same pad: soil pressure for zero shear 5 m from the left end (174 kN/m, Solve for), then zero moment at 8.162 m', units: 'SI', state: Object.assign(((o) => ({ mode: 'soil', fu: 'kN', soil: Object.assign({ loads: [], find: 'L', left: 0, L: 6, right: 0, qGiven: 0, at: 0 }, o) }))({ loads: [{ kind: 'dist', x1: 0, x2: 3, w1: 290, w2: 290 }, { kind: 'dist', x1: 9, x2: 12, w1: 580, w2: 580 }], find: 'none', left: 0, L: 15, qGiven: 150, at: 5 }), { goal: { on: true, input: 'soil.qGiven', targets: [{ k: 'Shear at the point', op: '=', v: 0, u: 'kN' }] } }),
      expect: [{ k: 'Solved input Given soil pressure', v: 174 }, { k: 'Inflection point 1, x', v: 8.162 }] },
    { name: 'Test: CE Ref 4 Nov 2018 #22–24, footing with 200 and 300 kN/m strips: L = 8 m, |V|max 225 kN at 5 m, inflection at 5.179 m', units: 'SI', state: ((o) => ({ mode: 'soil', fu: 'kN', soil: Object.assign({ loads: [], find: 'L', left: 0, L: 6, right: 0, qGiven: 0, at: 0 }, o) }))({ loads: [{ kind: 'dist', x1: 0, x2: 2, w1: 200, w2: 200 }, { kind: 'dist', x1: 5, x2: 7, w1: 300, w2: 300 }], find: 'L', left: 0 }),
      expect: [{ k: 'Length for uniform pressure L', v: 8 }, { k: 'Largest shear |V|max', v: 225 }, { k: 'Where |V| is largest', v: 5 }, { k: 'Inflection point 1, x', v: 5.179 }] },
    { name: 'Test: CE Ref 6 Nov 2025 #36, triangular load 0 to w on 9 m, M = 65 kN·m where the shear is zero: underdetermined without M_A; with M_A = 0 (the book\'s assumption) w = 12.51 kN/m (book 12.48 with x rounded to 5.2 m)', units: 'SI', state: { mode: 'diagrams', fu: 'kN', L: 9, supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: 9 }], loads: [{ kind: 'dist', x1: 0, x2: 9, w1: 0, w2: 10 }], hinges: [], cut: 5.2, side: 'R', defl: true, play: 'deflect', goal: { on: true, input: 'loads.0.w2', targets: [{ k: 'Maximum moment (most positive)', op: '=', v: 65, u: 'kN·m' }] } },
      expect: [{ k: 'Solved input Load 1, w at x₂', v: 12.48 }, { k: '  located at x', v: 5.196 }] },
    { name: 'Test: CE Ref 4 May 2016 #31–33, beam from its shear diagram 10.5 / 0.5 / −11.5 kN (load at B 10 kN, max moment 23, R_D 11.5)', units: 'SI', state: { mode: 'reverse', fu: 'kN', rev: { from: 'V', pts: [{ x: 0, vL: 0, vR: 10.5, mid: null, sup: true }, { x: 2, vL: 10.5, vR: 0.5, mid: null }, { x: 6, vL: 0.5, vR: -11.5, mid: null }, { x: 8, vL: -11.5, vR: 0, mid: null, sup: true }] } },
      expect: [{ k: 'Load at 2', v: 10 }, { k: 'Largest moment', v: 23 }, { k: 'Reaction at 8', v: 11.5 }] },
    { name: 'Test: CE Ref 4 May 2017 #22, 15-m pile lifted at two points: least shear at x = L/4 = 3.75 m', units: 'SI', state: { mode: 'lift', fu: 'kN', lift: { L: 15, w: 1, self: { on: false, b: 400, h: 400, gamma: 24 }, case: 'twoSym', aim: 'minV', a: 0 } }, expect: [{ k: 'Lift point distance from end a', v: 3.75 }] },
    { name: 'Test: CE Ref 4 May 2017 #23, least moment at x = 0.2071 L = 3.107 m', units: 'SI', state: { mode: 'lift', fu: 'kN', lift: { L: 15, w: 1, self: { on: false, b: 400, h: 400, gamma: 24 }, case: 'twoSym', aim: 'minM', a: 0 } }, expect: [{ k: 'Lift point distance from end a', v: 3.107 }] },
    { name: 'Test: CE Ref 4 May 2017 #24, one end on the ground: 0.2929 L = 4.393 m (choices B and D both print 4.39)', units: 'SI', state: { mode: 'lift', fu: 'kN', lift: { L: 15, w: 1, self: { on: false, b: 400, h: 400, gamma: 24 }, case: 'oneEnd', aim: 'minM', a: 0 } }, expect: [{ k: 'Lift point distance from end a', v: 4.393 }] },
    { name: 'Test: CE Ref 4 Nov 2018 #19–20, 400 × 400 × 20 m precast pile, 24 kN/m³: least moment at 4.142 m (w = 3.84 kN/m)', units: 'SI', state: { mode: 'lift', fu: 'kN', lift: { L: 20, w: 1, self: { on: true, b: 400, h: 400, gamma: 24 }, case: 'twoSym', aim: 'minM', a: 0 } }, expect: [{ k: 'Lift point distance from end a', v: 4.142 }, { k: 'Weight per length w', v: 3.84 }] },
    { name: 'Test: CE Ref 6 Apr 2025 #28–30, loads from a moment diagram (0, 35 at B, −64 at C, 0 at D): P1 = 20, P2 = 16 kN, shear at B 16.5 kN', units: 'SI', state: { mode: 'reverse', fu: 'kN', rev: { from: 'M', pts: [{ x: 0, vL: 0, vR: 0, mid: null, sup: true }, { x: 10, vL: 35, vR: 35, mid: null }, { x: 16, vL: -64, vR: -64, mid: null, sup: true }, { x: 20, vL: 0, vR: 0, mid: null }] } },
      expect: [{ k: 'Load at 10', v: 20 }, { k: 'Load at 20', v: 16 }, { k: 'Reaction at 0', v: 3.5 }, { k: 'Largest shear |V|max', v: 16.5 }] },
    { name: 'Test: CE Ref 6 Apr 2025 #31–33, compound bridge girder, lane 9.35 kN/m with 115 / 90 kN knife edges (book supports B, C, F, G are A, B, C, D here): loaded lengths 30 and 17.5 m, R_F 446.55 kN', units: 'SI', state: { mode: 'move', fu: 'kN', L: 90, supports: [{ type: 'pin', x: 5 }, { type: 'roller', x: 30 }, { type: 'roller', x: 65 }, { type: 'roller', x: 90 }], loads: [], hinges: [35, 60], mv: MV({ train: { kind: 'lane', wheels: [{ P: 1 }], w: 9.35, Pm: 90, Pv: 115, wl: 0, len: 0 }, want: ['R:A', 'R:C', 'V:17.5'] }) },
      expect: [{ k: 'Loaded length (Maximum reaction at A)', v: 30 }, { k: 'Maximum reaction at C', v: 446.55 }, { k: 'Loaded length (Maximum shear at x = 17.5 m)', v: 17.5 }] },
    { name: 'Test: CE Ref 6 Nov 2024 #46–48, compound girder with two hinges, live 12 kN/m (book support C is the second support, B, here): R 151.2 kN, shear at the middle of CD 34.2 kN', units: 'SI', state: { mode: 'move', fu: 'kN', L: 26, supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: 8 }, { type: 'roller', x: 18 }, { type: 'roller', x: 26 }], loads: [], hinges: [4, 22], mv: MV({ train: { kind: 'uniform', wheels: [{ P: 1 }], wl: 12, len: 0 }, want: ['R:B', 'V:13'] }) },
      expect: [{ k: 'Maximum reaction at B', v: 151.2 }, { k: 'Maximum shear at x = 13 m', v: 34.2 }] },
    { name: 'Test: CE Ref 6 Nov 2024 #46, the same girder under its dead load 13 kN/m only: R = 143 kN', units: 'SI', state: { mode: 'move', fu: 'kN', L: 26, supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: 8 }, { type: 'roller', x: 18 }, { type: 'roller', x: 26 }], loads: [], hinges: [4, 22], mv: MV({ train: { kind: 'uniform', wheels: [{ P: 1 }], wl: 0, len: 0 }, dead: 13, want: ['R:B'] }) },
      expect: [{ k: 'Maximum reaction at B', v: 143 }] },
    { name: 'Test: CE Ref 6 Nov 2024 #37, triangular load with end moments 10.2 and 15.3 kN·m, R_A = 7.65 kN: w = 8.5 kN/m (Solve for)', units: 'SI', state: { mode: 'diagrams', fu: 'kN', L: 6, supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: 6 }], hinges: [], loads: [{ kind: 'dist', x1: 0, x2: 6, w1: 0, w2: 5 }, { kind: 'couple', x: 0, M: 10.2, dir: 'ccw' }, { kind: 'couple', x: 6, M: 15.3, dir: 'cw' }], goal: { on: true, input: 'loads.0.w2', targets: [{ k: 'Reaction A_y (↑ positive)', op: '=', v: 7.65, u: 'kN' }] } },
      expect: [{ k: 'Solved input Load 1, w at x₂', v: 8.5 }] },
    { name: 'Test: CE Ref 4 Nov 2016 #34–36, H-truck (35.6 + 142.4 kN, 4.3 m) on a 25-m girder (R_max 171.88, M_max 1037.3, V at midspan 82.88)', units: 'SI', state: { mode: 'move', fu: 'kN', L: 25, supports: SSup(25), loads: [], hinges: [], mv: MV({ want: ['R:A', 'Mmax', 'V:12.5'] }) },
      expect: [{ k: 'Maximum reaction at A', v: 171.88 }, { k: 'Maximum positive moment', v: 1037.3 }, { k: 'Maximum shear at x = 12.5 m', v: 82.88 }] },
    { name: 'Test: CE Ref 5 May 2022 #19–21, H-truck (17.8 + 71.2 kN, 4.3 m) on a 24-m girder (85.81, 496.42, 41.31)', units: 'SI', state: { mode: 'move', fu: 'kN', L: 24, supports: SSup(24), loads: [], hinges: [], mv: MV({ train: { kind: 'wheels', wheels: [{ P: 17.8 }, { P: 71.2, gap: 4.3 }], reversible: true, P1: 100, w: 9.35, Pm: 80, Pv: 115, wl: 12, len: 0 }, want: ['R:A', 'Mmax', 'V:12'] }) },
      expect: [{ k: 'Maximum reaction at A', v: 85.81 }, { k: 'Maximum positive moment', v: 496.42 }, { k: 'Maximum shear at x = 12 m', v: 41.31 }] },
    { name: 'Test: uniform load of any length on a beam with an overhang (25 m span, 3 m overhang, 12 kN/m): loaded length for the largest reaction', units: 'SI', state: { mode: 'move', fu: 'kN', L: 28, supports: SSup(25), loads: [], hinges: [], mv: MV({ train: { kind: 'uniform', wheels: [{ P: 1 }], wl: 12, len: 0 }, want: ['R:B', 'M-:25', 'M:12.5'] }) },
      expect: [{ k: 'Maximum reaction at B', v: 12 * 28 * 28 / 50 }, { k: 'Loaded length (Maximum reaction at B)', v: 28 }, { k: 'Maximum negative moment at x = 25 m', v: -54 }, { k: 'Maximum moment at x = 12.5 m', v: 937.5 }] },
    { name: 'Test: CE Ref 4 Nov 2017 #25–27, 18-m pile lifted at two points (least moment at a = 0.2071 L = 3.728 m)', units: 'SI', state: { mode: 'lift', fu: 'kN', lift: { L: 18, w: 3.84, self: { on: false, b: 400, h: 400, gamma: 24 }, case: 'twoSym', aim: 'minM', a: 0 } },
      expect: [{ k: 'Lift point distance from end a', v: 3.7279 }] },
    { name: 'Test: 18-m pile, least shear (a = L/4 = 4.5 m)', units: 'SI', state: { mode: 'lift', fu: 'kN', lift: { L: 18, w: 3.84, self: { on: false, b: 400, h: 400, gamma: 24 }, case: 'twoSym', aim: 'minV', a: 0 } },
      expect: [{ k: 'Lift point distance from end a', v: 4.5 }] },
    { name: 'Test: loads from a shear diagram (12 → 2 over 2 m, 2 to 4 m, −9 to the end)', units: 'SI', state: { mode: 'reverse', fu: 'kN', rev: { from: 'V', pts: [{ x: 0, vL: 0, vR: 12, mid: null, sup: true }, { x: 2, vL: 2, vR: 2, mid: null }, { x: 4, vL: 2, vR: -9, mid: null }, { x: 6, vL: -9, vR: 0, mid: null, sup: true }] } },
      expect: [{ k: 'Reaction at 0', v: 12 }, { k: 'Uniform load on 0–2', v: 5 }, { k: 'Load at 4', v: 11 }, { k: 'Largest moment', v: 18 }] },
    { name: 'Test: loads from a moment diagram (simple beam, M = 0, 18 at 3 m, 0 at 6 m: P = 12 kN)', units: 'SI', state: { mode: 'reverse', fu: 'kN', rev: { from: 'M', pts: [{ x: 0, vL: 0, vR: 0, mid: null, sup: true }, { x: 3, vL: 18, vR: 18, mid: null }, { x: 6, vL: 0, vR: 0, mid: null, sup: true }] } },
      expect: [{ k: 'Load at 3', v: 12 }, { k: 'Reaction at 0', v: 6 }] },
    { name: 'Test: Prob. 7-44, pipe assembly: internal loadings at B', units: 'SI', state: { mode: 'pipe3d', fu: 'N', pp: { pipe: [{ x: -1, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 1, y: 1.5, z: 0 }], B: { x: 0, y: 0, z: 0 }, axis: 'x', loads: [{ x: 1, y: 1.5, z: 0, Fx: 100, Fy: -200, Fz: -300 }, { x: 1, y: 0, z: 0, Fx: 100, Fy: 500, Fz: 0 }], couples: [] } },
      expect: [{ k: 'N_x', v: -200 }, { k: 'V_y', v: -300 }, { k: 'V_z', v: 300 }, { k: 'T_x (torque)', v: 450 }, { k: 'M_y', v: -300 }, { k: 'M_z', v: -150 }] },
    { name: 'Test: Prob. 7-43, pipe assembly: internal loadings at B', units: 'SI', state: { mode: 'pipe3d', fu: 'N', pp: { pipe: [{ x: -1, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 1, y: 1.5, z: 0 }], B: { x: 0, y: 0, z: 0 }, axis: 'x', loads: [{ x: 1, y: 1.5, z: 0, Fx: 200, Fy: -100, Fz: -400 }, { x: 1, y: 0, z: 0, Fx: 300, Fy: 0, Fz: -500 }], couples: [] } },
      expect: [{ k: 'N_x', v: -500 }, { k: 'V_y', v: 100 }, { k: 'V_z', v: 900 }, { k: 'T_x (torque)', v: 600 }, { k: 'M_y', v: -900 }, { k: 'M_z', v: 400 }] },
    { name: 'Pipe bent twice with a couple on its free end (vertical riser)', units: 'US', state: { mode: 'pipe3d', fu: 'lb', pp: { pipe: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 3.5, z: 0 }, { x: 0, y: 3.5, z: 3 }], B: { x: 0, y: 1.5, z: 0 }, axis: 'y', loads: [{ x: 0, y: 3.5, z: 3, Fx: -24, Fy: 0, Fz: -10 }, { x: 0, y: 3.5, z: 0, Fx: -80, Fy: 0, Fz: 0 }], couples: [{ Mx: 0, My: 0, Mz: -30 }] } } },
    { name: 'Test: 5 kN at midspan of a 4 m shaft, M_max = 5 kN·m', units: 'SI',
      state: { mode: 'diagrams', fu: 'kN', L: 4, supports: SS(4), loads: [{ kind: 'point', x: 2, P: 5, ang: 90 }], hinges: [], cut: 1, side: 'R' },
      expect: [{ k: kMax, v: 5 }, { k: 'Largest shear |V|', v: 2.5 }] },
    { name: 'Test: triangular load 0 to 6 kN/m on 9 m, M_max = 31.2 kN·m at x = 5.20 m', units: 'SI',
      state: { mode: 'diagrams', fu: 'kN', L: 9, supports: SS(9), loads: [{ kind: 'dist', x1: 0, x2: 9, w1: 0, w2: 6 }], hinges: [], cut: 3, side: 'R' },
      expect: [{ k: kMax, v: 31.2 }, { k: '  located at x', v: 5.20 }, { k: 'Reaction A_y (↑ positive)', v: 9 }, { k: 'Reaction B_y (↑ positive)', v: 18 }] },
    { name: 'Test: cantilever with 2 kN at the tip and 1.5 kN/m, M at the wall = −11 kN·m', units: 'SI',
      state: { mode: 'diagrams', fu: 'kN', L: 4, supports: [{ type: 'fixed', x: 4 }], loads: [{ kind: 'point', x: 0, P: 2, ang: 90 }, { kind: 'dist', x1: 2, x2: 4, w1: 1.5, w2: 1.5 }], hinges: [], cut: 2, side: 'R' },
      expect: [{ k: kMin, v: -11 }, { k: 'Largest shear |V|', v: 5 }, { k: 'Bending moment M at x = 2 m', v: -4 }] },
    { name: 'Test: overhanging beam with 4 kN/m on the overhang, M at B = −8 kN·m', units: 'SI',
      state: { mode: 'diagrams', fu: 'kN', L: 6, supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: 4 }], loads: [{ kind: 'dist', x1: 4, x2: 6, w1: 4, w2: 4 }], hinges: [], cut: 4, side: 'R' },
      expect: [{ k: kMin, v: -8 }, { k: 'Reaction A_y (↑ positive)', v: -2 }, { k: 'Reaction B_y (↑ positive)', v: 10 }, { k: 'Shear force V at x = 4 m', v: 8 }] },
    { name: 'Test (U.S.): 12 ft shaft, load rising to 120 lb/ft, M_max = 1109 lb·ft at x = 6.93 ft', units: 'US',
      state: { mode: 'diagrams', fu: 'lb', L: 12, supports: SS(12), loads: [{ kind: 'dist', x1: 0, x2: 12, w1: 0, w2: 120 }], hinges: [], cut: 6, side: 'R' },
      expect: [{ k: kMax, v: 1109 }, { k: '  located at x', v: 6.93 }, { k: 'Largest shear |V|', v: 480 }] },
    { name: 'Test: cut just right of a 6 kN force, V = −1 kN and M = 15 kN·m', units: 'SI',
      state: { mode: 'cut', fu: 'kN', L: 9, supports: SS(9), loads: [{ kind: 'point', x: 3, P: 6, ang: 90 }, { kind: 'couple', x: 9, M: 9, dir: 'ccw' }], hinges: [], cut: 3, side: 'R' },
      expect: [{ k: 'Shear force V at x = 3 m', v: -1 }, { k: 'Bending moment M at x = 3 m', v: 15 }, { k: 'Normal force N at x = 3 m', v: 0 }, { k: 'Reaction A_y (↑ positive)', v: 5 }] },
    { name: 'Test: cantilever under 1200 N/m falling to zero, at midlength V = 450 N and M = −225 N·m', units: 'SI',
      state: { mode: 'cut', fu: 'N', L: 3, supports: [{ type: 'fixed', x: 0 }], loads: [{ kind: 'dist', x1: 0, x2: 3, w1: 1200, w2: 0 }], hinges: [], cut: 1.5, side: 'R' },
      expect: [{ k: 'Shear force V at x = 1.5 m', v: 450 }, { k: 'Bending moment M at x = 1.5 m', v: -225 }] },
    { name: 'Inclined force: 10 kN at 60° gives a normal force diagram too', units: 'SI',
      state: { mode: 'diagrams', fu: 'kN', L: 6, supports: SS(6), loads: [{ kind: 'point', x: 3, P: 10, ang: 60 }, { kind: 'dist', x1: 0, x2: 3, w1: 3, w2: 3 }], hinges: [], cut: 2, side: 'R' } },
    { name: 'Simply supported beam with a force, a couple and a uniform load', units: 'SI',
      state: { mode: 'diagrams', fu: 'kN', L: 10, supports: SS(10), loads: [{ kind: 'point', x: 2, P: 20, ang: 90 }, { kind: 'couple', x: 5, M: 30, dir: 'cw' }, { kind: 'dist', x1: 5, x2: 10, w1: 6, w2: 6 }], hinges: [], cut: 7, side: 'R' } },
    { name: 'Compound beam: fixed end, internal hinge and a roller', units: 'SI',
      state: { mode: 'diagrams', fu: 'kN', L: 8, supports: [{ type: 'fixed', x: 0 }, { type: 'roller', x: 8 }], loads: [{ kind: 'point', x: 6, P: 12, ang: 90 }, { kind: 'dist', x1: 0, x2: 4, w1: 3, w2: 3 }], hinges: [4], cut: 4, side: 'R' },
      expect: [{ k: 'Reaction B_y (↑ positive)', v: 6 }, { k: 'Bending moment M at x = 4 m', v: 0 }] },
    { name: 'Fails on purpose: fixed end plus a roller is statically indeterminate', units: 'SI', fails: true,
      state: { mode: 'diagrams', fu: 'kN', L: 6, supports: [{ type: 'fixed', x: 0 }, { type: 'roller', x: 6 }], loads: [{ kind: 'dist', x1: 0, x2: 6, w1: 5, w2: 5 }], hinges: [], cut: 3, side: 'R' } },
    { name: 'Fails on purpose: a beam on one roller is unstable', units: 'SI', fails: true,
      state: { mode: 'diagrams', fu: 'kN', L: 6, supports: [{ type: 'roller', x: 2 }], loads: [{ kind: 'point', x: 5, P: 10, ang: 90 }], hinges: [], cut: 3, side: 'R' } },
    { name: 'Test: cable with loads of 4, 15 and 3 kN and a 12 m sag at C, T_BC = 10.2 kN', units: 'SI',
      state: { mode: 'cableP', fu: 'kN', cab: { span: 18, hB: 0, loads: [{ x: 3, P: 4 }, { x: 8, P: 15 }, { x: 16, P: 3 }], known: 'sag', at: 2, sag: 12, FH: 6 } },
      expect: [{ k: 'Tension T_BC', v: 10.2 }, { k: 'Horizontal force F_H', v: 6.33 }, { k: 'Reaction A_y', v: 12 }, { k: 'Reaction E_y', v: 10 }, { k: 'Angle of BC from horizontal', v: 51.6 }] },
    { name: 'Test: bridge cable, 100 m span, 10 m sag, 5 kN/m, T_max = 673.1 kN', units: 'SI',
      state: { mode: 'cableU', fu: 'kN', par: { L: 100, level: true, hA: 10, hB: 10, w0: 5, given: 'sag', Tmax: 700, len: 103 } },
      expect: [{ k: 'Maximum tension T_max', v: 673.1 }, { k: 'Horizontal force F_H (tension at the lowest point)', v: 625 }] },
    { name: 'Cable with supports at different levels: lowest point 4 m below A and 9 m below B', units: 'SI',
      state: { mode: 'cableU', fu: 'kN', par: { L: 30, level: false, hA: 4, hB: 9, w0: 2, given: 'sag', Tmax: 700, len: 103 } },
      expect: [{ k: 'Lowest point, distance from A', v: 12 }, { k: 'Horizontal force F_H (tension at the lowest point)', v: 36 }] },
    { name: 'Test: catenary, 5 N/m cable over 20 m with a 6 m sag, T_max = 75.9 N', units: 'SI',
      state: { mode: 'catenary', fu: 'N', cat: { L: 20, h: 6, w0: 5, given: 'sag', len: 24 } },
      expect: [{ k: 'Maximum tension T_max', v: 75.9 }, { k: 'Horizontal force F_H (tension at the lowest point)', v: 45.9 }, { k: 'Cable length', v: 24.2 }] },
    { name: 'Test: catenary between supports at different levels, lowest point 1.855 m below A and 5.431 m below B', units: 'SI',
      state: { mode: 'catenary', fu: 'N', cat: { L: 16, w0: 5, level: false, hA: 1.854652182, hB: 5.430806348, h: 6, given: 'sag', len: 24 } },
      expect: [{ k: 'Catenary constant F_H / w₀', v: 10 }, { k: 'Lowest point, distance from A', v: 6 }, { k: 'Horizontal force F_H (tension at the lowest point)', v: 50 }, { k: 'Maximum tension T_max', v: 77.154 }, { k: 'Cable length', v: 18.1186 }] },
    { name: 'Cable with point loads hung from supports at different levels', units: 'SI',
      state: { mode: 'cableP', fu: 'kN', cab: { span: 20, hB: 4, level: false, loads: [{ x: 5, P: 6 }, { x: 12, P: 8 }], known: 'sag', at: 1, sag: 5, FH: 6 } } },
  ];

  M.goalInputs = (st) => root.Goal.auto(st);
  root.SInternal = M;
})(window);
