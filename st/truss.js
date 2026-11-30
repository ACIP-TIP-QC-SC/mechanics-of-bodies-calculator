/* =====================================================================
 * STATICS · Trusses (physics only; runs in the browser and in Node)
 * Hibbeler, Engineering Mechanics: Statics, Chapter 6, sections 6.1 to 6.4.
 *   Plane trusses from templates (Pratt, Howe, Warren, roof, cantilever) or
 *   joints and members typed in. Tension is positive.
 *   Steps: m + r = 2j and stability, support reactions, zero-force members,
 *   method of joints (each joint with at most two unknowns), method of
 *   sections at a vertical cut, and joint displacements from AE.
 * Forces are in the chosen force unit `fu`, lengths in m or ft.
 * ===================================================================== */
(function (root) {
  'use strict';
  const Core = root.Core || require('../shared/core.js');
  const Equil = root.Equil || require('./equil.js');
  const Forces = root.Forces || require('./forces.js');
  const { fmt, fail, Steps, linSolve, tidy } = Core;
  const { comp2 } = Forces;

  const TEMPLATES = [['pratt', 'Pratt (bridge)'], ['howe', 'Howe (bridge)'], ['warren', 'Warren (no verticals)'], ['roof', 'Pitched roof truss'], ['cantilever', 'Cantilever truss from a wall']];

  function defaults() {
    return {
      mode: 'template', fu: 'kN',
      tpl: 'pratt', n: 6, a: 3, h: 4, P: 10, chord: 'bottom',
      custom: {
        joints: [{ name: 'A', x: 0, y: 0 }, { name: 'B', x: 4, y: 0 }, { name: 'C', x: 8, y: 0 }, { name: 'D', x: 12, y: 0 }, { name: 'G', x: 4, y: 3 }, { name: 'E', x: 8, y: 3 }],
        members: ['AB', 'BC', 'CD', 'AG', 'GB', 'GC', 'GE', 'EC', 'ED'].map((m) => ({ a: m[0], b: m[1] })),
        supports: [{ j: 'A', type: 'pin', ang: 90 }, { j: 'D', type: 'roller', ang: 90 }],
        loads: [{ j: 'C', by: 'comp', Fx: 0, Fy: -1.2, F: 1.2, ang: 270, dx: 4, dy: 3 }, { j: 'E', by: 'comp', Fx: 0.4, Fy: 0, F: 0.4, ang: 0, dx: 4, dy: 3 }],
      },
      cutOn: true, cutF: 0.42,
      ae: { use: false, E: 200, A: 1500 },
      defl: true, tcColor: true,
      cap: { on: false, T: 10, C: 10 },
      space: {
        joints: [{ name: 'C', x: 0, y: 0, z: 2.4 }, { name: 'A', x: 1.8, y: 0, z: 0 }, { name: 'B', x: 0, y: 1.8, z: 0 }, { name: 'D', x: 0, y: -1.8, z: 0 }],
        members: ['CA', 'CB', 'CD', 'AB', 'AD', 'DB'].map((m) => ({ a: m[0], b: m[1] })),
        supports: [{ j: 'A', fix: 'z' }, { j: 'D', fix: 'xz' }, { j: 'B', fix: 'xyz' }],
        loads: [{ j: 'C', Fx: -2, Fy: 2.5, Fz: 1.6 }],
      },
    };
  }

  const LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  /** Joint name for an index: A … Z, then A1, B1 … */
  const nm = (i) => LET[i % 26] + (i >= 26 ? Math.floor(i / 26) : '');

  /** Joints, members, supports and loads of a template. Bottom chord first (A, B, …), then the top chord. */
  function template(st) {
    const n = Math.round(+st.n), a = +st.a, h = +st.h, P = +st.P, t = st.tpl, err = [];
    if (!(a > 0) || !(h > 0)) err.push('The panel length and the height must be greater than zero.');
    if (!(n >= 2 && n <= 16)) err.push('Use 2 to 16 panels.');
    if ((t === 'roof') && n % 2) err.push('A pitched roof truss needs an even number of panels.');
    if (err.length) return { err };
    const J = [], M = [], add = (x, y) => (J.push({ name: nm(J.length), x: tidy(x, 9), y: tidy(y, 9) }), J.length - 1), mem = (i, j) => M.push([i, j]);
    const L = [], Uu = [];
    for (let i = 0; i <= n; i++) L.push(add(i * a, 0));
    let sup, loaded;
    if (t === 'warren') {
      for (let i = 0; i < n; i++) Uu.push(add((i + 0.5) * a, h));
      for (let i = 0; i < n; i++) mem(L[i], L[i + 1]);
      for (let i = 0; i < n - 1; i++) mem(Uu[i], Uu[i + 1]);
      for (let i = 0; i < n; i++) { mem(L[i], Uu[i]); mem(Uu[i], L[i + 1]); }
      sup = [[L[0], 'pin', 90], [L[n], 'roller', 90]];
      loaded = st.chord === 'top' ? Uu : L.slice(1, n);
    } else if (t === 'cantilever') {
      for (let i = 0; i < n; i++) Uu.push(add(i * a, h));
      for (let i = 0; i < n; i++) mem(L[i], L[i + 1]);
      for (let i = 0; i < n - 1; i++) mem(Uu[i], Uu[i + 1]);
      for (let i = 0; i < n; i++) mem(L[i], Uu[i]);
      for (let i = 0; i < n; i++) mem(Uu[i], L[i + 1]);
      sup = [[Uu[0], 'pin', 90], [L[0], 'roller', 0]];
      loaded = st.chord === 'top' ? Uu.slice(1) : L.slice(1);
    } else {
      // Pratt, Howe and the pitched roof: top joints over the bottom joints 1 … n−1
      for (let i = 1; i < n; i++) Uu.push(add(i * a, t === 'roof' ? h * (1 - Math.abs((2 * i) / n - 1)) : h));
      const U = (i) => Uu[i - 1];
      for (let i = 0; i < n; i++) mem(L[i], L[i + 1]);
      mem(L[0], U(1));
      for (let i = 1; i < n - 1; i++) mem(U(i), U(i + 1));
      mem(U(n - 1), L[n]);
      for (let i = 1; i < n; i++) mem(L[i], U(i));
      for (let i = 1; i < n - 1; i++) {
        const left = i < n / 2;
        // Pratt and roof: diagonals run down toward the middle; Howe: up toward the middle
        if (t === 'howe') { if (left) mem(L[i], U(i + 1)); else mem(U(i), L[i + 1]); } else if (left) mem(U(i), L[i + 1]); else mem(U(i + 1), L[i]);
      }
      sup = [[L[0], 'pin', 90], [L[n], 'roller', 90]];
      loaded = st.chord === 'top' || t === 'roof' ? Uu : L.slice(1, n);
      // "Diagonals are cables": every inside panel gets both diagonals, each able to take tension only
      if (st.cables && t !== 'roof') {
        const cab = [];
        for (let i = 1; i < n - 1; i++) {
          const d1 = [L[i], U(i + 1)], d2 = [U(i), L[i + 1]];
          [d1, d2].forEach((d) => { let k = M.findIndex(([p, q]) => (p === d[0] && q === d[1]) || (p === d[1] && q === d[0])); if (k < 0) { M.push(d); k = M.length - 1; } cab.push(k); });
        }
        st._cab = cab;
      }
    }
    const cabSet = new Set(st.cables && t !== 'roof' && st._cab ? st._cab : []); delete st._cab;
    return {
      joints: J,
      members: M.map(([i, j], k) => ({ a: J[i].name, b: J[j].name, cable: cabSet.has(k) })),
      supports: sup.map(([j, type, ang]) => ({ j: J[j].name, type, ang })),
      loads: P ? loaded.map((j) => ({ j: J[j].name, by: 'comp', Fx: 0, Fy: -P })) : [],
    };
  }

  /* ------------------------------------------------------------------ */
  /* Build and check the model                                          */
  /* ------------------------------------------------------------------ */
  function model(st) {
    const src = st.mode === 'custom' ? st.custom : template(st);
    if (src.err) return { err: src.err };
    const err = [], idx = {};
    const J = (src.joints || []).map((j, i) => {
      const name = String(j.name || '').trim() || nm(i);
      if (idx[name] !== undefined) err.push(`Two joints are named ${name}.`);
      idx[name] = i;
      if (!isFinite(+j.x) || !isFinite(+j.y)) err.push(`Joint ${name}: enter its coordinates.`);
      return { name, x: +j.x, y: +j.y };
    });
    if (J.length < 3) err.push('A truss needs at least three joints.');
    J.forEach((p, i) => J.forEach((q, k) => { if (k > i && Math.hypot(p.x - q.x, p.y - q.y) < 1e-9) err.push(`Joints ${p.name} and ${q.name} are at the same point.`); }));
    const seen = {};
    const Mm = (src.members || []).map((m) => {
      const a = idx[m.a], b = idx[m.b];
      if (a === undefined || b === undefined) { err.push(`Member ${m.a}${m.b}: joint ${a === undefined ? m.a : m.b} does not exist.`); return null; }
      if (a === b) { err.push(`Member ${m.a}${m.b} joins a joint to itself.`); return null; }
      const key = Math.min(a, b) + '-' + Math.max(a, b);
      if (seen[key]) err.push(`Member ${m.a}${m.b} is listed twice.`);
      seen[key] = true;
      const dx = J[b].x - J[a].x, dy = J[b].y - J[a].y, L = Math.hypot(dx, dy);
      return { a, b, name: J[a].name + J[b].name, L, u: [dx / L, dy / L], cable: !!m.cable && m.cable !== 'false' };
    });
    if (!Mm.length) err.push('Add the members.');
    const sup = (src.supports || []).map((s) => {
      const j = idx[s.j]; if (j === undefined) { err.push(`Support at ${s.j}: that joint does not exist.`); return null; }
      return { j, type: s.type === 'roller' ? 'roller' : 'pin', ang: +s.ang || 0 };
    });
    if (!sup.length) err.push('Add the supports (a pin and a roller for a simple truss).');
    const loads = (src.loads || []).map((l, i) => {
      const j = idx[l.j]; if (j === undefined) { err.push(`Load ${i + 1}: joint ${l.j} does not exist.`); return null; }
      const r = comp2(l, `Load ${i + 1}`); if (r.err) { err.push(r.err); return null; }
      return { j, Fx: r.Fx, Fy: r.Fy, F: Math.hypot(r.Fx, r.Fy) };
    });
    // pressure on a chord (roof wind): w = p × spacing per length, half of each panel's load to each end joint
    const press = [];
    (st.mode === 'custom' ? (st.custom.press || []) : []).forEach((pr, i) => {
      const path = String(pr.path || '').trim().split(/[\s,]+/).filter(Boolean).map((t) => idx[t]);
      if (path.length < 2 || path.some((v) => v === undefined)) { err.push(`Pressure ${i + 1}: list the joints along the loaded chord.`); return; }
      const w = +pr.p * +pr.spacing, dir = pr.dir || 'normal', sgS = pr.side === 'left' ? -1 : 1;
      for (let k = 0; k + 1 < path.length; k++) {
        const a = J[path[k]], b = J[path[k + 1]], L = Math.hypot(b.x - a.x, b.y - a.y), t = [(b.x - a.x) / L, (b.y - a.y) / L];
        const d = dir === 'vertical' ? [0, -1] : dir === 'horizontal' ? [1, 0] : [sgS * t[1], -sgS * t[0]];
        const Fp = (w * L) / 2;
        [path[k], path[k + 1]].forEach((j) => { loads.push({ j, Fx: Fp * d[0], Fy: Fp * d[1], F: Math.abs(Fp), press: i }); press.push({ j, Fx: Fp * d[0], Fy: Fp * d[1], i, seg: a.name + b.name, L }); });
      }
    });
    if (err.length) return { err: [...new Set(err)] };
    return { J, Mm, sup, loads, press };
  }

  /* ------------------------------------------------------------------ */
  /* Solve                                                              */
  /* ------------------------------------------------------------------ */
  const DEG = Math.PI / 180;
  const crossz = (r, d) => r[0] * d[1] - r[1] * d[0];
  const TC = (v, F, sc) => (Math.abs(v) <= 1e-7 * sc ? `0 (zero-force member)` : `${fmt(Math.abs(v))} ${F} (${v > 0 ? 'T' : 'C'})`);

  /** Joint equations alone: member forces and reactions, or null if the truss is unstable. */
  function jointSolve(J, Mm, sup, loads) {
    const nj = J.length, m = Mm.length, R = [];
    sup.forEach((s) => { if (s.type === 'pin') R.push({ j: s.j, d: [1, 0] }, { j: s.j, d: [0, 1] }); else R.push({ j: s.j, d: [Math.cos(s.ang * DEG), Math.sin(s.ang * DEG)] }); });
    if (m + R.length !== 2 * nj) return null;
    const A = [], b = [];
    for (let i = 0; i < 2 * nj; i++) { A.push(new Array(m + R.length).fill(0)); b.push(0); }
    Mm.forEach((M, k) => { A[2 * M.a][k] += M.u[0]; A[2 * M.a + 1][k] += M.u[1]; A[2 * M.b][k] -= M.u[0]; A[2 * M.b + 1][k] -= M.u[1]; });
    R.forEach((q, k) => { A[2 * q.j][m + k] += q.d[0]; A[2 * q.j + 1][m + k] += q.d[1]; });
    loads.forEach((l) => { b[2 * l.j] -= l.Fx; b[2 * l.j + 1] -= l.Fy; });
    const sol = linSolve(A, b);
    return sol.rank < m + R.length || !sol.x ? null : sol.x.slice(0, m);
  }

  /**
   * Tension-only (cable) members: try every choice of slack cables that leaves a
   * determinate truss, and keep the one where every cable still in use is in tension.
   */
  function pickCables(md) {
    const { J, Mm, sup, loads } = md, nj = J.length;
    const r = sup.reduce((a, s) => a + (s.type === 'pin' ? 2 : 1), 0), cab = Mm.map((M, k) => k).filter((k) => Mm[k].cable);
    const extra = Mm.length + r - 2 * nj;
    if (!cab.length) return { active: Mm, slack: [] };
    if (extra < 0 || extra > cab.length) return { active: Mm, slack: [] };
    if (cab.length > 16) return { err: 'Use 16 cable members or fewer.' };
    const sc = Math.max(1, ...loads.map((l) => l.F)), tries = [];
    const choose = (start, left, pick) => {
      if (left === 0) { tries.push(pick.slice()); return; }
      for (let i = start; i < cab.length; i++) { pick.push(cab[i]); choose(i + 1, left - 1, pick); pick.pop(); }
    };
    choose(0, extra, []);
    // a slack cable must truly want to shorten: try fewer slack cables first (extra is the least possible)
    for (const off of tries) {
      const act = Mm.filter((M, k) => !off.includes(k)), Fm = jointSolve(J, act, sup, loads);
      if (!Fm) continue;
      if (act.every((M, k) => !M.cable || Fm[k] >= -1e-9 * sc)) return { active: act, slack: off.map((k) => Mm[k]) };
    }
    return { err: 'No set of cables can carry these loads in tension only.' };
  }

  function solve(st, U) {
    if (st.mode === 'space') return solveSpace(st, U);
    const md0 = model(st);
    if (md0.err) return fail(md0.err);
    const pc = pickCables(md0);
    if (pc.err) return fail(pc.err);
    const md = Object.assign({}, md0, { Mm: pc.active });
    const res = solveModel(st, U, md);
    if (!res.ok || !md0.Mm.some((M) => M.cable)) return res;
    // slack cables: force 0, listed after the others and drawn dashed
    const F = st.fu;
    pc.slack.forEach((M) => { res.out.push({ k: `F_${M.name}`, v: 0, u: `${F} (slack)` }); res.geo.Mm.push({ a: M.a, b: M.b, name: M.name, F: 0, L: M.L, u: M.u, zero: true, slack: true, cable: true }); });
    res.geo.Mm.forEach((m) => { const M0 = md0.Mm.find((q) => q.name === m.name); if (M0 && M0.cable) m.cable = true; });
    const act = pc.active.filter((M) => M.cable);
    res.out.push({ k: 'Cables in use', v: act.map((M) => M.name).join(', ') || 'none', u: '' }, { k: 'Slack cables', v: pc.slack.map((M) => M.name).join(', ') || 'none', u: '' });
    res.steps.splice(1, 0, { t: 'Tension-only cables', n: `Cables can pull but not push. ${pc.slack.length ? `With every cable in place the truss has ${pc.slack.length} more unknown${pc.slack.length > 1 ? 's' : ''} than joint equations, so in each panel one crossing cable goes slack. Each choice of slack cables is tried and the one where every remaining cable is in tension is kept.` : 'Every cable comes out in tension, so all stay in use.'}`,
      table: { head: ['Cable', 'State'], rows: md0.Mm.filter((M) => M.cable).map((M) => [M.name, pc.slack.includes(M) ? 'slack (would be in compression), F = 0' : 'in use, in tension']) } });
    return res;
  }

  /** Area (mm² or in²) and E (GPa or ksi) of one member from its own section or the default. */
  function memberSec(st, name) {
    const ae = st.ae || {}, o = (ae.per && (ae.per[name] || ae.per[name.split('').reverse().join('')])) || null;
    const E = o && +o.E > 0 ? +o.E : +ae.E;
    let A = +ae.A, how = 'default A';
    if (o) {
      const sec = o.sec || 'area';
      if (sec === 'rod' && +o.d > 0) { A = (Math.PI * o.d * o.d) / 4; how = `rod, d = ${fmt(+o.d)}`; }
      else if (sec === 'tube' && +o.do > 0 && +o.t > 0) { const di = o.do - 2 * o.t; A = (Math.PI * (o.do * o.do - di * di)) / 4; how = `tube, d_o = ${fmt(+o.do)}, t = ${fmt(+o.t)}`; }
      else if (sec === 'bar' && +o.b > 0 && +o.h > 0) { A = o.b * o.h; how = `bar, ${fmt(+o.b)} × ${fmt(+o.h)}`; }
      else if (+o.A > 0) { A = +o.A; how = 'A given'; }
    }
    return { A, E, how };
  }

  function solveModel(st, U, md) {
    const c = { F: st.fu, Lu: U.len, FL: `${st.fu}·${U.len}`, U };
    const { J, Mm, sup, loads } = md, { F, Lu } = c;
    const nj = J.length, m = Mm.length;
    // reaction unknowns: a pin gives x and y, a roller one force along its push direction
    const R = [];
    sup.forEach((s) => {
      const L = J[s.j].name;
      if (s.type === 'pin') R.push({ name: `${L}_x`, j: s.j, d: [1, 0] }, { name: `${L}_y`, j: s.j, d: [0, 1] });
      else R.push({ name: `N_${L}`, j: s.j, d: [Math.cos(s.ang * DEG), Math.sin(s.ang * DEG)] });
    });
    const r = R.length, S = Steps(), out = [];
    if (md.press && md.press.length) {
      const sum = {}; md.press.forEach((q) => { const o = sum[q.j] || (sum[q.j] = [0, 0]); o[0] += q.Fx; o[1] += q.Fy; });
      const pr0 = st.custom.press[md.press[0].i];
      S.add({ t: 'Loads from pressure', n: `The pressure on each chord panel is w = p × spacing per unit length${pr0.dir === 'vertical' ? ', acting down' : pr0.dir === 'horizontal' ? ', acting horizontally' : ', normal to the chord'}; half of each panel's load wℓ goes to each of its end joints.${U.id === 'US' ? '' : ' kPa × m = kN/m.'}`,
        f: 'P_joint = Σ ½ w ℓ', table: { head: ['Joint', `F_x (${c.F})`, `F_y (${c.F})`], rows: Object.keys(sum).map((j) => [J[j].name, fmt(sum[j][0]), fmt(sum[j][1])]) } });
      Object.keys(sum).forEach((j) => out.push({ k: `Load from pressure at ${J[j].name}, F_x`, v: sum[j][0], u: c.F }, { k: `Load from pressure at ${J[j].name}, F_y`, v: sum[j][1], u: c.F }));
    }
    S.add({ t: 'Determinacy and stability', f: 'm + r = 2j', n: 'Each joint gives two equations (ΣF_x = 0, ΣF_y = 0), so a simple truss needs as many unknowns (m member forces and r reactions) as joint equations.',
      s: `m + r = ${m} + ${r} = ${m + r};   2j = 2(${nj}) = ${2 * nj}` });
    if (m + r < 2 * nj) return fail(`Unstable: m + r = ${m + r} is less than 2j = ${2 * nj}, so the truss is a mechanism and would collapse. Add ${2 * nj - m - r} member${2 * nj - m - r > 1 ? 's' : ''} or support reactions.`);
    if (m + r > 2 * nj) return fail(`Statically indeterminate: m + r = ${m + r} is more than 2j = ${2 * nj}, so the joint equations cannot give every force. Remove ${m + r - 2 * nj} member${m + r - 2 * nj > 1 ? 's' : ''} or reactions.`);
    // joint equations: rows 2i (x) and 2i+1 (y); columns: members then reactions
    const A = [], b = [];
    for (let i = 0; i < 2 * nj; i++) { A.push(new Array(m + r).fill(0)); b.push(0); }
    Mm.forEach((M, k) => { A[2 * M.a][k] += M.u[0]; A[2 * M.a + 1][k] += M.u[1]; A[2 * M.b][k] -= M.u[0]; A[2 * M.b + 1][k] -= M.u[1]; });
    R.forEach((q, k) => { A[2 * q.j][m + k] += q.d[0]; A[2 * q.j + 1][m + k] += q.d[1]; });
    loads.forEach((l) => { b[2 * l.j] -= l.Fx; b[2 * l.j + 1] -= l.Fy; });
    const sol = linSolve(A, b);
    if (sol.rank < m + r || !sol.x) return fail('Unstable: although m + r = 2j, the members and supports are arranged so that the truss can still move (for example a panel without a diagonal, or reactions that are all parallel or meet at one point). Change the members or the supports.');
    const sc = Math.max(1, ...loads.map((l) => l.F));
    const x = sol.x.map((v) => (Math.abs(v) < 1e-7 * sc ? 0 : v));
    const Fm = x.slice(0, m), Rv = x.slice(m);
    Mm.forEach((M, k) => (M.F = Fm[k]));
    R.forEach((q, k) => (q.v = Rv[k]));

    /* reactions: the whole truss as one rigid body (book order) */
    if (r === 3) {
      const rb = {
        outline: [],
        supports: sup.map((s) => ({ name: J[s.j].name, type: s.type, x: J[s.j].x, y: J[s.j].y, ang: s.ang })),
        loads: loads.map((l) => ({ by: 'comp', Fx: l.Fx, Fy: l.Fy, x: J[l.j].x, y: J[l.j].y })),
        couples: [], dists: [],
      };
      const er = Equil.solve({ mode: 'rigid', fu: F, rb }, U);
      if (er.ok) er.steps.forEach((s, i) => { if (s.t !== 'Check') S.add(Object.assign({}, s, { t: i === 0 ? 'Support reactions: free-body diagram of the whole truss' : `Reactions: ${s.t[0].toLowerCase()}${s.t.slice(1)}` })); });
    } else {
      S.add({ t: 'Support reactions', n: `The truss has ${r} reaction components, more than the three equations of the whole truss can give, so they come out of the joint equations together with the member forces.`, r: R.map((q) => `${q.name} = ${fmt(q.v)} ${F}`).join(', ') });
    }

    /* zero-force members by inspection (6.3), repeated until nothing changes */
    const extF = new Array(nj).fill(false);
    loads.forEach((l) => { if (l.F > 1e-12) extF[l.j] = true; });
    sup.forEach((s) => (extF[s.j] = true));
    const zero = new Set(), rules = [];
    const coll = (u, v) => Math.abs(crossz(u, v)) < 1e-9;
    for (let pass = 0; pass < 20; pass++) {
      let changed = false;
      for (let j = 0; j < nj; j++) {
        if (extF[j]) continue;
        const ms = Mm.map((M, k) => k).filter((k) => !zero.has(k) && (Mm[k].a === j || Mm[k].b === j));
        if (ms.length === 2 && !coll(Mm[ms[0]].u, Mm[ms[1]].u)) {
          ms.forEach((k) => zero.add(k)); rules.push([J[j].name, ms.map((k) => Mm[k].name), 'two non-collinear members meet at an unloaded joint, so both are zero-force members']); changed = true;
        } else if (ms.length === 3) {
          for (let p = 0; p < 3; p++) {
            const q1 = ms[(p + 1) % 3], q2 = ms[(p + 2) % 3];
            if (coll(Mm[q1].u, Mm[q2].u) && !coll(Mm[ms[p]].u, Mm[q1].u)) { zero.add(ms[p]); rules.push([J[j].name, [Mm[ms[p]].name], `three members meet at an unloaded joint and ${Mm[q1].name} and ${Mm[q2].name} are collinear, so the third is a zero-force member`]); changed = true; break; }
          }
        }
        if (changed) break;
      }
      if (!changed) break;
    }
    if (rules.length) S.add({ t: 'Zero-force members (by inspection)', n: 'Hibbeler 6.3: checking joints with no external load or support. Once a member is found to carry no force it is left out and the joints are checked again.', table: { head: ['Joint', 'Member', 'Reason'], rows: rules.map(([jn, ms, why]) => [jn, ms.map((s) => 'F_' + s).join(', ') + ' = 0', why]) } });

    /* method of joints: each step a joint with at most two unknown member forces */
    const known = new Set(zero), jointSteps = [];
    const rx = (j, ax) => R.reduce((s, q) => s + (q.j === j ? q.v * q.d[ax] : 0), 0) + loads.reduce((s, l) => s + (l.j === j ? (ax ? l.Fy : l.Fx) : 0), 0);
    const termsAt = (j) => Mm.map((M, k) => ({ k, M, u: M.a === j ? M.u : [-M.u[0], -M.u[1]] })).filter((t) => t.M.a === j || t.M.b === j);
    const eqText = (j, ax, unknownK) => {
      const ts = termsAt(j), parts = [];
      ts.forEach((t) => {
        const a = t.u[ax]; if (Math.abs(a) < 1e-12) return;
        parts.push(unknownK.includes(t.k) ? `(${fmt(a)}) F_${t.M.name}` : `(${fmt(a)})(${fmt(t.M.F)})`);
      });
      const ext = rx(j, ax);
      let s = parts.join(' + ') || '0';
      if (Math.abs(ext) > 1e-12 * sc) s += ext < 0 ? ` − ${fmt(-ext)}` : ` + ${fmt(ext)}`;
      return `${s} = 0`;
    };
    let guard = 0;
    while (known.size < m && guard++ < 4 * nj) {
      let best = null;
      for (let j = 0; j < nj; j++) {
        const unk = termsAt(j).filter((t) => !known.has(t.k));
        if (unk.length === 0 || unk.length > 2) continue;
        if (unk.length === 2 && coll(unk[0].u, unk[1].u)) continue;
        if (!best || unk.length > best.unk.length) best = { j, unk };
        if (unk.length === 2) break;
      }
      if (!best) break;
      const { j, unk } = best, ks = unk.map((t) => t.k), jn = J[j].name;
      const ext = [rx(j, 0), rx(j, 1)], hasExt = Math.abs(ext[0]) + Math.abs(ext[1]) > 1e-12 * sc;
      let f, sline;
      if (unk.length === 2) {
        f = '→+ ΣF_x = 0;  +↑ ΣF_y = 0';
        sline = `${eqText(j, 0, ks)};   ${eqText(j, 1, ks)}`;
      } else {
        const ax = Math.abs(unk[0].u[1]) > Math.abs(unk[0].u[0]) ? 1 : 0;
        f = ax ? '+↑ ΣF_y = 0' : '→+ ΣF_x = 0';
        sline = eqText(j, ax, ks);
      }
      jointSteps.push({ t: `Joint ${jn}`, f, n: `Free-body diagram of joint ${jn}: each member force is drawn pulling away from the joint (tension positive)${hasExt ? ', with the load and reaction at the joint' : ''}.${unk.length === 2 ? ' The two equations are solved together.' : ''}`,
        s: sline, r: unk.map((t) => `F_${t.M.name} = ${TC(t.M.F, F, sc)}`).join(';  '), joint: j });
      ks.forEach((k) => known.add(k));
    }
    jointSteps.forEach((s) => S.add(s));
    if (known.size < m) {
      const rest = Mm.filter((M, k) => !known.has(k));
      S.add({ t: 'Remaining joints solved together', n: 'Every remaining joint has three or more unknown member forces, so these joint equations are solved simultaneously (this happens in complex trusses).', r: rest.map((M) => `F_${M.name} = ${TC(M.F, F, sc)}`).join(';  ') });
    }

    /* method of sections at a vertical cut */
    const xs = J.map((p) => p.x), xmin = Math.min(...xs), xmax = Math.max(...xs), span = xmax - xmin || 1;
    let cut = null;
    if (st.cutOn !== false) {
      let xc = xmin + Math.min(0.999, Math.max(0.001, +st.cutF || 0.5)) * span;
      if (J.some((p) => Math.abs(p.x - xc) < 1e-6 * span)) xc += 0.02 * span;
      const ks = Mm.map((M, k) => k).filter((k) => (J[Mm[k].a].x - xc) * (J[Mm[k].b].x - xc) < 0);
      const leftJ = J.map((p, i) => i).filter((i) => J[i].x < xc);
      cut = { x: xc, members: ks, left: leftJ };
      if (ks.length && ks.length <= 3) {
        // forces on the left part: loads and reactions at its joints; each cut member pulls along itself toward the cut
        const ext = [];
        loads.forEach((l) => { if (J[l.j].x < xc) ext.push({ p: [J[l.j].x, J[l.j].y], f: [l.Fx, l.Fy] }); });
        R.forEach((q) => { if (J[q.j].x < xc) ext.push({ p: [J[q.j].x, J[q.j].y], f: [q.v * q.d[0], q.v * q.d[1]] }); });
        const cm = ks.map((k) => { const M = Mm[k], li = J[M.a].x < xc ? M.a : M.b, ri = li === M.a ? M.b : M.a; const L = [J[li].x, J[li].y], Rr = [J[ri].x, J[ri].y], d = Math.hypot(Rr[0] - L[0], Rr[1] - L[1]); return { k, M, p: L, u: [(Rr[0] - L[0]) / d, (Rr[1] - L[1]) / d] }; });
        S.add({ t: `Method of sections: cut through ${cm.map((q) => q.M.name).join(', ')}`, n: `A vertical section at x = ${fmt(xc)} ${Lu} cuts ${cm.length} member${cm.length > 1 ? 's' : ''}. The free-body diagram is the part of the truss to the left of the cut, with its loads and reactions; each cut member force is drawn pulling away from the left part (tension positive).` });
        const ptName = (P) => { const i = J.findIndex((q) => Math.hypot(q.x - P[0], q.y - P[1]) < 1e-6 * span); return i >= 0 ? `joint ${J[i].name}` : `the point (${fmt(P[0])}, ${fmt(P[1])}) ${Lu}`; };
        cut.eq = [];
        cm.forEach((q) => {
          const oth = cm.filter((o) => o !== q);
          let P = null, dir = null;
          if (oth.length === 2) {
            const [o1, o2] = oth, den = crossz(o1.u, o2.u);
            if (Math.abs(den) > 1e-9) { const t = crossz([o2.p[0] - o1.p[0], o2.p[1] - o1.p[1]], o2.u) / den; P = [o1.p[0] + o1.u[0] * t, o1.p[1] + o1.u[1] * t]; } else dir = [-o1.u[1], o1.u[0]];
          } else if (oth.length === 1) { P = oth[0].p; if (Math.abs(crossz([q.p[0] - P[0], q.p[1] - P[1]], q.u)) < 1e-9 * span) { P = null; dir = [-oth[0].u[1], oth[0].u[0]]; } } else dir = q.u;
          if (P && Math.abs(crossz([q.p[0] - P[0], q.p[1] - P[1]], q.u)) < 1e-9 * span) { P = null; dir = oth.length ? [-oth[0].u[1], oth[0].u[0]] : q.u; }
          let coef, K, f, title, sline;
          if (P) {
            coef = crossz([q.p[0] - P[0], q.p[1] - P[1]], q.u);
            const terms = ext.map((e) => crossz([e.p[0] - P[0], e.p[1] - P[1]], e.f)).filter((v) => Math.abs(v) > 1e-12 * sc * span);
            K = terms.reduce((s, v) => s + v, 0);
            title = `Moments about ${ptName(P)}`;
            f = '↺+ ΣM = 0';
            sline = `(${fmt(coef)}) F_${q.M.name}${terms.map((v) => (v < 0 ? ` − ${fmt(-v)}` : ` + ${fmt(v)}`)).join('')} = 0`;
            q.note = oth.length === 2 ? `The lines of ${oth.map((o) => o.M.name).join(' and ')} pass through this point, so only F_${q.M.name} is left in the equation.` : undefined;
          } else {
            const dd = Math.hypot(dir[0], dir[1]); dir = [dir[0] / dd, dir[1] / dd];
            if (Math.abs(dir[0]) < 1e-9) dir = [0, Math.sign(dir[1])]; else if (Math.abs(dir[1]) < 1e-9) dir = [Math.sign(dir[0]), 0];
            coef = q.u[0] * dir[0] + q.u[1] * dir[1];
            const terms = ext.map((e) => e.f[0] * dir[0] + e.f[1] * dir[1]).filter((v) => Math.abs(v) > 1e-12 * sc);
            K = terms.reduce((s, v) => s + v, 0);
            const ax = dir[0] === 0 ? (dir[1] > 0 ? '+↑ ΣF_y = 0' : '+↓ ΣF_y = 0') : dir[1] === 0 ? (dir[0] > 0 ? '→+ ΣF_x = 0' : '←+ ΣF_x = 0') : `ΣF = 0 along the direction ${fmt(((Math.atan2(dir[1], dir[0]) / DEG) + 360) % 360)}° from +x`;
            title = oth.length ? `Forces perpendicular to ${oth.map((o) => o.M.name).join(' and ')}` : `Forces along ${q.M.name}`;
            f = ax;
            sline = `(${fmt(coef)}) F_${q.M.name}${terms.map((v) => (v < 0 ? ` − ${fmt(-v)}` : ` + ${fmt(v)}`)).join('')} = 0`;
            q.note = oth.length ? `${oth.map((o) => o.M.name).join(' and ')} ${oth.length > 1 ? 'are parallel, so they have' : 'has'} no component in this direction.` : undefined;
          }
          const val = Math.abs(coef) > 1e-12 ? -K / coef : NaN;
          cut.eq.push({ k: q.k, P });
          S.add({ t: `Section: ${title}`, f, n: q.note, s: sline, r: isFinite(val) ? `F_${q.M.name} = ${TC(Math.abs(val) < 1e-7 * sc ? 0 : val, F, sc)}` : `F_${q.M.name} = ${TC(q.M.F, F, sc)}` });
        });
        S.add({ t: 'Section check', n: 'The forces from the section are the same as those from the method of joints.', r: cm.map((q) => `F_${q.M.name} = ${TC(q.M.F, F, sc)}`).join(';  ') });
      } else if (ks.length > 3) {
        cut.many = true;
        S.add({ t: 'Method of sections', n: `The cut at x = ${fmt(xc)} ${Lu} passes through ${ks.length} members. Three equations can give at most three unknown forces, so move the cut to a panel where it crosses no more than three members.` });
      }
    }

    /* joint displacements: member stretch e = FL/(AE) and compatibility (u_b − u_a)·n = e, supports fixed */
    const useAE = !!(st.ae && st.ae.use);
    let AE = 1, dU = c.FL, kD = 1;
    if (useAE) {
      const E = +st.ae.E, Ar = +st.ae.A;
      if (!(E > 0) || !(Ar > 0)) return fail('Enter E and A greater than zero, or turn off "Use E and A".');
      AE = U.id === 'US' ? Core.convert(E * Ar, 'kip', F) : Core.convert(E * 1e9 * Ar * 1e-6, 'N', F);
      dU = U.lenS; kD = Core.convert(1, Lu, dU);
    }
    const aeOf = (A, E) => (U.id === 'US' ? Core.convert(E * A, 'kip', F) : Core.convert(E * 1e9 * A * 1e-6, 'N', F));
    Mm.forEach((M) => { M.AE = AE; if (useAE) { const q = memberSec(st, M.name); if (!(q.A > 0) || !(q.E > 0)) return; M.sec = q; M.AE = aeOf(q.A, q.E); } });
    if (useAE && Mm.some((M) => !(M.AE > 0))) return fail('Every member needs an area and an E greater than zero.');
    const D = [], db = [];
    Mm.forEach((M) => { const row = new Array(2 * nj).fill(0); row[2 * M.b] = M.u[0]; row[2 * M.b + 1] = M.u[1]; row[2 * M.a] = -M.u[0]; row[2 * M.a + 1] = -M.u[1]; D.push(row); db.push((M.F * M.L) / M.AE); });
    R.forEach((q) => { const row = new Array(2 * nj).fill(0); row[2 * q.j] = q.d[0]; row[2 * q.j + 1] = q.d[1]; D.push(row); db.push(0); });
    const ds = linSolve(D, db);
    let disp = null;
    if (ds.x) {
      disp = J.map((p, i) => [ds.x[2 * i] * kD, ds.x[2 * i + 1] * kD]);
      const mags = disp.map((d) => Math.hypot(d[0], d[1])), im = mags.indexOf(Math.max(...mags));
      Mm.forEach((M) => (M.e = (M.F * M.L) / M.AE * kD));
      S.add({ t: useAE ? 'Joint displacements' : 'Joint displacements (AE constant, not given)',
        f: 'δ_member = F L / (AE);   (u_end − u_start) · n = δ_member',
        n: `Each member stretches (tension) or shortens (compression) by FL/(AE). The joint displacements that fit every member length, with the supports held, follow from these ${m} compatibility equations and ${r} support conditions.${useAE ? ` AE = ${fmt(AE)} ${F}.` : ' E and A are not given, so the values are AE × displacement, in ' + c.FL + '.'}`,
        table: { head: ['Joint', useAE ? `δ_x (${dU})` : `AE·δ_x (${dU})`, useAE ? `δ_y (${dU})` : `AE·δ_y (${dU})`], rows: J.map((p, i) => [p.name, fmt(disp[i][0]), fmt(disp[i][1])]) },
        r: `largest: joint ${J[im].name}, ${useAE ? 'δ' : 'AE·δ'} = ${fmt(mags[im])} ${dU}` });
      out.push({ k: useAE ? `Largest joint displacement (${J[im].name})` : `Largest AE·δ (joint ${J[im].name})`, v: mags[im], u: dU });
      if (useAE) J.forEach((p, i) => out.push({ k: `Displacement of ${p.name}, horizontal`, v: disp[i][0], u: dU }, { k: `Displacement of ${p.name}, vertical`, v: disp[i][1], u: dU }));
    }
    /* member stresses σ = F/A, strains ε = σ/E, elongations δ = FL/(AE) */
    const stressOut = [];
    if (useAE) {
      const sU = U.stress, AU = U.id === 'US' ? 'in²' : 'mm²';
      const sig = (M) => (U.id === 'US' ? Core.convert(M.F, F, 'kip') / M.sec.A : Core.convert(M.F, F, 'N') / M.sec.A);
      const eps = (M) => (U.id === 'US' ? sig(M) / M.sec.E : sig(M) / (M.sec.E * 1000));
      Mm.forEach((M) => { M.sig = sig(M); M.eps = eps(M); });
      S.add({ t: 'Member stresses, strains and elongations', f: 'σ = F/A;  ε = σ/E;  δ = FL/(AE)', n: `Tension positive. Areas in ${AU}, E in ${U.modulus}.`,
        table: { head: ['Member', `F (${F})`, `A (${AU})`, `σ (${sU})`, 'ε', `δ (${dU})`, 'T/C'], rows: Mm.map((M) => [M.name + (M.sec.how !== 'default A' ? ` (${M.sec.how})` : ''), fmt(M.F), fmt(M.sec.A), fmt(M.sig), fmt(M.eps), fmt(M.e), Math.abs(M.F) <= 1e-7 * Math.max(1, ...loads.map((l) => l.F)) ? '0' : M.F > 0 ? 'T' : 'C']) } });
      const Tm = Mm.reduce((a, M) => (M.sig > (a ? a.sig : 0) ? M : a), null), Cm = Mm.reduce((a, M) => (M.sig < (a ? a.sig : 0) ? M : a), null);
      if (Tm) stressOut.push({ k: 'Largest tensile stress', v: Tm.sig, u: `${sU} (${Tm.name})`, hl: true });
      if (Cm) stressOut.push({ k: 'Largest compressive stress', v: -Cm.sig, u: `${sU} (${Cm.name})`, hl: true });
      Mm.forEach((M) => stressOut.push({ k: `σ_${M.name}`, v: M.sig, u: sU }, { k: `δ_${M.name}`, v: M.e, u: dU }));
    }

    /* results */
    R.forEach((q) => out.unshift({ k: q.name, v: q.v, u: F, hl: true }));
    sup.forEach((sp) => { if (sp.type === 'pin') { const rx = R.find((q) => q.j === sp.j && q.d[0] === 1), ry = R.find((q) => q.j === sp.j && q.d[1] === 1); if (rx && ry) out.push({ k: `Resultant at ${J[sp.j].name}`, v: Math.hypot(rx.v, ry.v), u: F }); } });
    Mm.forEach((M) => out.push({ k: `F_${M.name}`, v: Math.abs(M.F), u: Math.abs(M.F) <= 1e-7 * sc ? `${F} (zero)` : `${F} (${M.F > 0 ? 'T' : 'C'})` }));
    const warn = [];
    R.forEach((q) => { if (sup.find((s) => s.j === q.j).type === 'roller' && q.v < -1e-9 * sc) warn.push(`${q.name} comes out negative: a roller can only push, so the truss would lift off at ${J[q.j].name} unless it is held down.`); });
    if (cut && cut.many) warn.push(`The section cuts ${cut.members.length} members; move it so that it cuts three or fewer.`);
    const nz = Mm.filter((M) => Math.abs(M.F) <= 1e-7 * sc).length;
    out.push({ k: 'Zero-force members', v: nz, u: '' });
    const fmax = Math.max(...Mm.map((M) => Math.abs(M.F)));
    const Mt = Mm.reduce((a, M) => (M.F > a.F ? M : a), { F: -Infinity }), Mc = Mm.reduce((a, M) => (M.F < a.F ? M : a), { F: Infinity });
    if (Mt.F > 0) out.push({ k: `Largest tension (${Mt.name})`, v: Mt.F, u: F });
    if (Mc.F < 0) out.push({ k: `Largest compression (${Mc.name})`, v: -Mc.F, u: F });
    out.push(...stressOut);
    capacity(st, Mm, loads, S, out, F, sc, warn);
    return {
      ok: true, err: [], warn, status: { cls: warn.length ? 'warn' : 'ok', text: `Statically determinate · m + r = 2j = ${2 * nj}` }, out, steps: S.list,
      geo: { c, J, Mm: Mm.map((M) => ({ a: M.a, b: M.b, name: M.name, F: M.F, L: M.L, u: M.u, sig: M.sig, zero: Math.abs(M.F) <= 1e-7 * sc, rule: zero.has(Mm.indexOf(M)) })), sup, R: R.map((q) => ({ name: q.name, j: q.j, d: q.d, v: q.v })), loads, cut, disp, dU, useAE, fmax, span, joints: jointSteps.map((s) => s.joint) },
    };
  }


  /* ------------------------------------------------------------------ */
  /* Largest load from member capacities (forces scale with the loads)  */
  /* ------------------------------------------------------------------ */
  function capacity(st, Mm, loads, S, out, F, sc, warn) {
    const cp = st.cap; if (!cp || !cp.on) return;
    const Tm = +cp.T, Cm = +cp.C;
    if (!(Tm > 0) || !(Cm > 0)) { warn.push('Enter the largest tension and compression greater than zero to find the largest load.'); return; }
    const rows = [];
    let lam = Infinity, gov = null;
    Mm.forEach((M) => {
      if (Math.abs(M.F) <= 1e-7 * sc) { rows.push([M.name, '0', '–', '–']); return; }
      const cap = M.F > 0 ? Tm : Cm, r = cap / Math.abs(M.F);
      rows.push([M.name, `${fmt(Math.abs(M.F))} (${M.F > 0 ? 'T' : 'C'})`, `${fmt(cap)} (${M.F > 0 ? 'T' : 'C'})`, fmt(r)]);
      if (r < lam) { lam = r; gov = M; }
    });
    if (!gov) { warn.push('Every member force is zero, so the member capacities do not limit the loads.'); return; }
    const Pmax = Math.max(...loads.map((l) => l.F));
    S.add({ t: 'Largest load from the member capacities', f: 'λ = smallest of (capacity / |F|) over all members;  largest loads = λ × loads entered',
      n: `Every member force is proportional to the loads, so the loads can be multiplied by λ until the first member reaches its capacity (${fmt(Tm)} ${F} in tension, ${fmt(Cm)} ${F} in compression). This is the book's method of assuming one member is at its limit and checking the others.`,
      table: { head: ['Member', `Force for the loads entered (${F})`, `Capacity (${F})`, 'capacity / |F|'], rows },
      r: `λ = ${fmt(lam)}, governed by ${gov.name} (${gov.F > 0 ? 'tension' : 'compression'});  largest load = ${fmt(lam)} × ${fmt(Pmax)} = ${fmt(lam * Pmax)} ${F}` });
    out.unshift({ k: `Largest load (λ × the largest load entered)`, v: lam * Pmax, u: F, hl: true }, { k: `Load factor λ (governed by ${gov.name})`, v: lam, u: '', hl: true });
  }

  /* ------------------------------------------------------------------ */
  /* Space trusses (6.5): 3 equations at each joint                     */
  /* ------------------------------------------------------------------ */
  const FIX = [['xyz', 'Ball and socket (x, y, z)'], ['z', 'Short link or roller (z)'], ['x', 'Short link (x)'], ['y', 'Short link (y)'], ['xz', 'Links in x and z'], ['yz', 'Links in y and z'], ['xy', 'Links in x and y']];
  function solveSpace(st, U) {
    const q = st.space || {}, F = st.fu, Lu = U.len, c = { F, Lu, FL: `${F}·${Lu}`, U, space: true }, err = [], idx = {};
    const J = (q.joints || []).map((j, i) => {
      const name = String(j.name || '').trim() || nm(i);
      if (idx[name] !== undefined) err.push(`Two joints are named ${name}.`);
      idx[name] = i;
      if (![j.x, j.y, j.z].every((v) => isFinite(+v))) err.push(`Joint ${name}: enter its coordinates.`);
      return { name, x: +j.x, y: +j.y, z: +j.z };
    });
    if (J.length < 4) err.push('A space truss needs at least four joints.');
    J.forEach((p, i) => J.forEach((r, k) => { if (k > i && Math.hypot(p.x - r.x, p.y - r.y, p.z - r.z) < 1e-9) err.push(`Joints ${p.name} and ${r.name} are at the same point.`); }));
    const seen = {};
    const Mm = (q.members || []).map((m) => {
      const a = idx[m.a], b = idx[m.b];
      if (a === undefined || b === undefined) { err.push(`Member ${m.a}${m.b}: joint ${a === undefined ? m.a : m.b} does not exist.`); return null; }
      if (a === b) { err.push(`Member ${m.a}${m.b} joins a joint to itself.`); return null; }
      const key = Math.min(a, b) + '-' + Math.max(a, b); if (seen[key]) err.push(`Member ${m.a}${m.b} is listed twice.`); seen[key] = true;
      const d = [J[b].x - J[a].x, J[b].y - J[a].y, J[b].z - J[a].z], L = Math.hypot(...d);
      return { a, b, name: J[a].name + J[b].name, L, u: d.map((v) => v / L) };
    });
    if (!Mm.length) err.push('Add the members.');
    const R = [];
    (q.supports || []).forEach((s) => {
      const j = idx[s.j]; if (j === undefined) { err.push(`Support at ${s.j}: that joint does not exist.`); return; }
      String(s.fix || 'xyz').split('').forEach((ax) => { const k = 'xyz'.indexOf(ax); if (k < 0) return; const d = [0, 0, 0]; d[k] = 1; R.push({ name: `${J[j].name}_${ax}`, j, d }); });
    });
    if (!R.length) err.push('Add the supports.');
    const loads = (q.loads || []).map((l, i) => {
      const j = idx[l.j]; if (j === undefined) { err.push(`Load ${i + 1}: joint ${l.j} does not exist.`); return null; }
      const f = [+l.Fx || 0, +l.Fy || 0, +l.Fz || 0];
      return { j, f, Fx: f[0], Fy: f[1], Fz: f[2], F: Math.hypot(...f) };
    }).filter(Boolean);
    if (err.length) return fail([...new Set(err)]);
    const nj = J.length, m = Mm.length, r = R.length, S = Steps(), out = [], warn = [];
    S.add({ t: 'Determinacy and stability', f: 'm + r = 3j', n: 'Each joint of a space truss gives three equations (ΣF_x = ΣF_y = ΣF_z = 0), so the member forces and reactions can be found when m + r = 3j and the truss cannot move.',
      s: `m + r = ${m} + ${r} = ${m + r};   3j = 3(${nj}) = ${3 * nj}` });
    if (m + r < 3 * nj) return fail(`Unstable: m + r = ${m + r} is less than 3j = ${3 * nj}. Add ${3 * nj - m - r} member${3 * nj - m - r > 1 ? 's' : ''} or support reactions.`);
    if (m + r > 3 * nj) return fail(`Statically indeterminate: m + r = ${m + r} is more than 3j = ${3 * nj}. Remove ${m + r - 3 * nj} member${m + r - 3 * nj > 1 ? 's' : ''} or reactions.`);
    S.add({ t: 'Member directions', f: 'u = (r_end − r_start) / L', n: 'Each member force is written as a Cartesian vector F u along the member, pulling away from the joint when positive (tension).',
      table: { head: ['Member', `L (${Lu})`, 'u_x', 'u_y', 'u_z'], rows: Mm.map((M) => [M.name, fmt(M.L), fmt(M.u[0]), fmt(M.u[1]), fmt(M.u[2])]) } });
    const A = [], b = [];
    for (let i = 0; i < 3 * nj; i++) { A.push(new Array(m + r).fill(0)); b.push(0); }
    Mm.forEach((M, k) => { for (let a = 0; a < 3; a++) { A[3 * M.a + a][k] += M.u[a]; A[3 * M.b + a][k] -= M.u[a]; } });
    R.forEach((rq, k) => { for (let a = 0; a < 3; a++) A[3 * rq.j + a][m + k] += rq.d[a]; });
    loads.forEach((l) => { for (let a = 0; a < 3; a++) b[3 * l.j + a] -= l.f[a]; });
    const sol = linSolve(A, b);
    if (sol.rank < m + r || !sol.x) return fail('Unstable: although m + r = 3j, the members and supports are arranged so that the truss can still move (for example all the reactions are parallel, or meet one line). Change the members or the supports.');
    const sc = Math.max(1, ...loads.map((l) => l.F));
    const x = sol.x.map((v) => (Math.abs(v) < 1e-7 * sc ? 0 : v));
    Mm.forEach((M, k) => (M.F = x[k]));
    R.forEach((rq, k) => (rq.v = x[m + k]));

    /* method of joints: a joint with at most three unknowns (members and reactions) at a time */
    const known = new Set(), kR = new Set(), AX = ['x', 'y', 'z'];
    const memAt = (j) => Mm.map((M, k) => ({ k, M, u: M.a === j ? M.u : M.u.map((v) => -v) })).filter((t) => t.M.a === j || t.M.b === j);
    const eq = (j, ax) => {
      const parts = [];
      memAt(j).forEach((t) => { const a = t.u[ax]; if (Math.abs(a) < 1e-12) return; parts.push(known.has(t.k) ? `(${fmt(a)})(${fmt(t.M.F)})` : `(${fmt(a)}) F_${t.M.name}`); });
      R.forEach((rq, k) => { if (rq.j !== j || !rq.d[ax]) return; parts.push(kR.has(k) ? `(${fmt(rq.v)})` : rq.name); });
      const ext = loads.reduce((s, l) => s + (l.j === j ? l.f[ax] : 0), 0);
      let s = parts.join(' + ') || '0'; if (Math.abs(ext) > 1e-12 * sc) s += ext < 0 ? ` − ${fmt(-ext)}` : ` + ${fmt(ext)}`;
      return `ΣF_${AX[ax]}: ${s} = 0`;
    };
    let guard = 0;
    while (known.size < m && guard++ < 4 * nj) {
      let best = null;
      for (let j = 0; j < nj; j++) {
        const um = memAt(j).filter((t) => !known.has(t.k)), ur = R.map((rq, k) => k).filter((k) => R[k].j === j && !kR.has(k));
        const n = um.length + ur.length;
        if (!um.length || n > 3) continue;
        if (!best || n > best.n) best = { j, um, ur, n };
      }
      if (!best) break;
      const { j, um, ur } = best, axes = [0, 1, 2].filter((ax) => um.some((t) => Math.abs(t.u[ax]) > 1e-12) || ur.some((k) => R[k].d[ax]));
      const sline = axes.map((ax) => eq(j, ax)).join(';   ');
      um.forEach((t) => known.add(t.k)); ur.forEach((k) => kR.add(k));
      S.add({ t: `Joint ${J[j].name}`, f: 'ΣF_x = 0;  ΣF_y = 0;  ΣF_z = 0', n: `Free-body diagram of joint ${J[j].name}: ${um.length} unknown member force${um.length > 1 ? 's' : ''}${ur.length ? ` and ${ur.length} reaction${ur.length > 1 ? 's' : ''}` : ''}, so its three equations give them.`,
        s: sline, r: um.map((t) => `F_${t.M.name} = ${TC(t.M.F, F, sc)}`).concat(ur.map((k) => `${R[k].name} = ${fmt(R[k].v)} ${F}`)).join(';  ') });
    }
    if (known.size < m) S.add({ t: 'Remaining joints solved together', n: 'Every remaining joint has more than three unknowns, so these joint equations are solved simultaneously.', r: Mm.filter((M, k) => !known.has(k)).map((M) => `F_${M.name} = ${TC(M.F, F, sc)}`).join(';  ') });
    const restR = R.filter((rq, k) => !kR.has(k));
    if (restR.length) S.add({ t: 'Support reactions', n: 'The reactions still unknown follow from the equations of the joints they act on.', r: restR.map((rq) => `${rq.name} = ${fmt(rq.v)} ${F}`).join(', ') });

    /* joint displacements from AE (AE × δ when E and A are not given) */
    const useAE = !!(st.ae && st.ae.use);
    let AE = 1, dU = c.FL, kD = 1;
    if (useAE) {
      const E = +st.ae.E, Ar = +st.ae.A;
      if (!(E > 0) || !(Ar > 0)) return fail('Enter E and A greater than zero, or turn off "Use E and A".');
      AE = U.id === 'US' ? Core.convert(E * Ar, 'kip', F) : Core.convert(E * 1e9 * Ar * 1e-6, 'N', F);
      dU = U.lenS; kD = Core.convert(1, Lu, dU);
    }
    const aeOf = (A, E) => (U.id === 'US' ? Core.convert(E * A, 'kip', F) : Core.convert(E * 1e9 * A * 1e-6, 'N', F));
    Mm.forEach((M) => { M.AE = AE; if (useAE) { const q = memberSec(st, M.name); if (!(q.A > 0) || !(q.E > 0)) return; M.sec = q; M.AE = aeOf(q.A, q.E); } });
    if (useAE && Mm.some((M) => !(M.AE > 0))) return fail('Every member needs an area and an E greater than zero.');
    const D = [], db = [];
    Mm.forEach((M) => { const row = new Array(3 * nj).fill(0); for (let a = 0; a < 3; a++) { row[3 * M.b + a] = M.u[a]; row[3 * M.a + a] = -M.u[a]; } D.push(row); db.push((M.F * M.L) / M.AE); });
    R.forEach((rq) => { const row = new Array(3 * nj).fill(0); for (let a = 0; a < 3; a++) row[3 * rq.j + a] = rq.d[a]; D.push(row); db.push(0); });
    const ds = linSolve(D, db);
    let disp = null;
    if (ds.x) {
      disp = J.map((p, i) => [0, 1, 2].map((a) => ds.x[3 * i + a] * kD));
      const mags = disp.map((d) => Math.hypot(...d)), im = mags.indexOf(Math.max(...mags));
      S.add({ t: useAE ? 'Joint displacements' : 'Joint displacements (AE constant, not given)', f: 'δ_member = F L / (AE);   (u_end − u_start) · u = δ_member',
        n: `Each member changes length by FL/(AE); the joint displacements that fit every member, with the supports held in their reaction directions, follow from these equations.${useAE ? ` AE = ${fmt(AE)} ${F}.` : ' E and A are not given, so the values are AE × displacement, in ' + c.FL + '.'}`,
        table: { head: ['Joint', `${useAE ? '' : 'AE·'}δ_x (${dU})`, `${useAE ? '' : 'AE·'}δ_y (${dU})`, `${useAE ? '' : 'AE·'}δ_z (${dU})`], rows: J.map((p, i) => [p.name, fmt(disp[i][0]), fmt(disp[i][1]), fmt(disp[i][2])]) },
        r: `largest: joint ${J[im].name}, ${useAE ? 'δ' : 'AE·δ'} = ${fmt(mags[im])} ${dU}` });
      out.push({ k: useAE ? `Largest joint displacement (${J[im].name})` : `Largest AE·δ (joint ${J[im].name})`, v: mags[im], u: dU });
      if (useAE) J.forEach((p, i) => out.push({ k: `Displacement of ${p.name}, horizontal`, v: disp[i][0], u: dU }, { k: `Displacement of ${p.name}, vertical`, v: disp[i][1], u: dU }));
    }
    /* member stresses σ = F/A, strains ε = σ/E, elongations δ = FL/(AE) */
    const stressOut = [];
    if (useAE) {
      const sU = U.stress, AU = U.id === 'US' ? 'in²' : 'mm²';
      const sig = (M) => (U.id === 'US' ? Core.convert(M.F, F, 'kip') / M.sec.A : Core.convert(M.F, F, 'N') / M.sec.A);
      const eps = (M) => (U.id === 'US' ? sig(M) / M.sec.E : sig(M) / (M.sec.E * 1000));
      Mm.forEach((M) => { M.sig = sig(M); M.eps = eps(M); });
      S.add({ t: 'Member stresses, strains and elongations', f: 'σ = F/A;  ε = σ/E;  δ = FL/(AE)', n: `Tension positive. Areas in ${AU}, E in ${U.modulus}.`,
        table: { head: ['Member', `F (${F})`, `A (${AU})`, `σ (${sU})`, 'ε', `δ (${dU})`, 'T/C'], rows: Mm.map((M) => [M.name + (M.sec.how !== 'default A' ? ` (${M.sec.how})` : ''), fmt(M.F), fmt(M.sec.A), fmt(M.sig), fmt(M.eps), fmt(M.e), Math.abs(M.F) <= 1e-7 * Math.max(1, ...loads.map((l) => l.F)) ? '0' : M.F > 0 ? 'T' : 'C']) } });
      const Tm = Mm.reduce((a, M) => (M.sig > (a ? a.sig : 0) ? M : a), null), Cm = Mm.reduce((a, M) => (M.sig < (a ? a.sig : 0) ? M : a), null);
      if (Tm) stressOut.push({ k: 'Largest tensile stress', v: Tm.sig, u: `${sU} (${Tm.name})`, hl: true });
      if (Cm) stressOut.push({ k: 'Largest compressive stress', v: -Cm.sig, u: `${sU} (${Cm.name})`, hl: true });
      Mm.forEach((M) => stressOut.push({ k: `σ_${M.name}`, v: M.sig, u: sU }, { k: `δ_${M.name}`, v: M.e, u: dU }));
    }

    R.forEach((rq) => out.unshift({ k: rq.name, v: rq.v, u: F, hl: true }));
    Mm.forEach((M) => out.push({ k: `F_${M.name}`, v: Math.abs(M.F), u: Math.abs(M.F) <= 1e-7 * sc ? `${F} (zero)` : `${F} (${M.F > 0 ? 'T' : 'C'})` }));
    out.push({ k: 'Zero-force members', v: Mm.filter((M) => Math.abs(M.F) <= 1e-7 * sc).length, u: '' });
    capacity(st, Mm, loads, S, out, F, sc, warn);
    const fmax = Math.max(...Mm.map((M) => Math.abs(M.F)));
    const ext = (k) => { const v = J.map((p) => p[k]); return Math.max(...v) - Math.min(...v); };
    return {
      ok: true, err: [], warn, status: { cls: warn.length ? 'warn' : 'ok', text: `Space truss, statically determinate · m + r = 3j = ${3 * nj}` }, out, steps: S.list,
      geo: { c, space: true, J, Mm: Mm.map((M) => ({ a: M.a, b: M.b, name: M.name, F: M.F, L: M.L, u: M.u, zero: Math.abs(M.F) <= 1e-7 * sc })), R: R.map((rq) => ({ name: rq.name, j: rq.j, d: rq.d, v: rq.v })), sup: (q.supports || []).map((s) => ({ j: idx[s.j], fix: s.fix })), loads, disp, dU, useAE, fmax, span: Math.max(ext('x'), ext('y'), ext('z'), 1e-9) },
    };
  }

  /* ------------------------------------------------------------------ */
  /* Units                                                              */
  /* ------------------------------------------------------------------ */
  const LEN = new Set(['x', 'y', 'z', 'a', 'h', 'spacing']), FOR = new Set(['F', 'Fx', 'Fy', 'Fz', 'P']);
  function convertState(st, from, to) {
    if (from === to) return st;
    const { convert, twin, UNITS } = Core;
    const kL = convert(1, UNITS[from].len, UNITS[to].len), f1 = twin(st.fu, to), kF = convert(1, st.fu, f1);
    const walk = (o) => {
      if (Array.isArray(o)) { o.forEach(walk); return; }
      if (!o || typeof o !== 'object') return;
      Object.keys(o).forEach((k) => { const v = o[k]; if (typeof v === 'number') { if (LEN.has(k)) o[k] = tidy(v * kL, 9); else if (FOR.has(k)) o[k] = tidy(v * kF, 9); } else walk(v); });
    };
    st.a = tidy(+st.a * kL, 9); st.h = tidy(+st.h * kL, 9); st.P = tidy(+st.P * kF, 9);
    walk(st.custom); walk(st.space);
    (st.custom.press || []).forEach((pr) => { pr.p = tidy(convert(+pr.p, `${st.fu}/${UNITS[from].len}²`, `${f1}/${UNITS[to].len}²`), 9); });
    if (st.cap) { st.cap.T = tidy(+st.cap.T * kF, 9); st.cap.C = tidy(+st.cap.C * kF, 9); }
    if (st.ae) {
      st.ae.E = tidy(convert(+st.ae.E, from === 'SI' ? 'GPa' : 'ksi', to === 'SI' ? 'GPa' : 'ksi'), 9);
      st.ae.A = tidy(convert(+st.ae.A, from === 'SI' ? 'mm²' : 'in²', to === 'SI' ? 'mm²' : 'in²'), 9);
      const sl = from === 'SI' ? 'mm' : 'in.', tl = to === 'SI' ? 'mm' : 'in.';
      Object.values(st.ae.per || {}).forEach((o) => {
        ['d', 'do', 't', 'b', 'h'].forEach((k) => { if (typeof o[k] === 'number') o[k] = tidy(convert(o[k], sl, tl), 9); });
        if (typeof o.A === 'number') o.A = tidy(convert(o.A, sl + '²', tl + '²'), 9);
        if (typeof o.E === 'number') o.E = tidy(convert(o.E, from === 'SI' ? 'GPa' : 'ksi', to === 'SI' ? 'GPa' : 'ksi'), 9);
      });
    }
    st.fu = f1;
    return st;
  }

  const Truss = { defaults, solve, memberSec, pickCables, convertState, template, model, TEMPLATES, FIX };
  root.Truss = Truss;
  if (typeof module !== 'undefined' && module.exports) module.exports = Truss;
})(typeof window !== 'undefined' ? window : globalThis);
