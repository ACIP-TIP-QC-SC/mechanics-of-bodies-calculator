/* =====================================================================
 * MECHANICS OF DEFORMABLE BODIES · Simple Stress, more problems
 * (physics only; browser + Node)
 *   ip      a plane inclined through a member in tension or compression (a glued
 *           joint): σ_n = σ cos²θ, τ = σ sinθ cosθ; the size or load the allowables permit
 *   brk     two members meeting at a joint and carrying a load (a bracket, a hanger,
 *           two cables): member forces, stresses, strains and elongations, and the
 *           smallest rod for an allowable stress
 *   spl     bolted lap or butt splice: capacities in bolt shear, bearing, net and
 *           gross tension, and the bolt or hole size a load needs
 *   pipe    pipe column on a base plate: the wall thickness and the plate size
 *   tt      tension test: E, proportional limit, ultimate and rupture strength,
 *           elongation and reduction in area
 *   notch   notched timber joint (birdsmouth): the shear length and the notch depth,
 *           bearing at an angle to the grain by Hankinson's formula
 * Forces in the force unit, sizes in mm (in.), stresses in MPa (ksi), lengths in m (ft).
 * ===================================================================== */
(function (root) {
  'use strict';
  const Core = root.Core || require('../shared/core.js');
  const MD = root.MD || require('./mdcore.js');
  const { fmt, fail, Steps, linSolve } = Core;
  const { toBase: B, fromBase: D } = MD;
  const DEG = Math.PI / 180;

  function defaults() {
    return {
      ip: { P: 200, sec: 'rect', b: 75, h: 50, A: 0, ref: 'section', th: 15, sA: 0, tA: 0 },
      brk: { W: 12, wAng: 270, m: [
        { name: 'AB', ang: 180, sec: 'area', A: 1000, b: 0, h: 0, t: 0, d: 0, E: 200, L: 1.5, sA: 0, su: 0, FS: 1 },
        { name: 'AC', ang: 150, sec: 'hrect', A: 0, b: 60, h: 75, t: 5, d: 0, E: 200, L: 1.732, sA: 0, su: 0, FS: 1 }] },
      spl: { kind: 'butt', w: 200, t1: 20, t2: 12, n: 4, rows: 2, d: 20, dh: 22, P: 320, tauB: 117, sB: 338, sN: 220, sG: 148 },
      pipe: { P: 1200, D: 280, sA: 60, sBr: 9.6, plate: 'circle' },
      tt: { d0: 12, L0: 50, du: 11, Lu: 58, Ppl: 28, dpl: 0.068, Pmax: 65, Pr: 55 },
      notch: { F: 20, th: 30, b: 100, tau: 2.32, p: 13.2, q: 4.3 },
    };
  }
  const KINDS = {
    ip: { P: 'F', b: 'S', h: 'S', A: 'A', sA: 'ST', tA: 'ST' },
    brk: { W: 'F' }, spl: { w: 'S', t1: 'S', t2: 'S', d: 'S', dh: 'S', P: 'F', tauB: 'ST', sB: 'ST', sN: 'ST', sG: 'ST' },
    pipe: { P: 'F', D: 'S', sA: 'ST', sBr: 'ST' }, tt: { d0: 'S', L0: 'S', du: 'S', Lu: 'S', Ppl: 'F', dpl: 'S', Pmax: 'F', Pr: 'F' }, notch: { F: 'F', b: 'S', tau: 'ST', p: 'ST', q: 'ST' },
  };
  function convertState(st, from, to, fu) {
    Object.keys(KINDS).forEach((g) => { if (st[g]) MD.convertObj(st[g], KINDS[g], from, to, fu); });
    if (st.brk) (st.brk.m || []).forEach((m) => MD.convertObj(m, { A: 'A', b: 'S', h: 'S', t: 'S', d: 'S', E: 'MOD', L: 'L', sA: 'ST', su: 'ST' }, from, to, fu));
  }
  const ok = (text, out, S, geo) => MD.result(text, 'ok', out, S, geo, []);

  /* ---------------- inclined plane ---------------- */
  function ip(q, u) {
    const S = Steps(), out = [], ST = u.ST, P = B(+q.P, u.F);
    const A = q.sec === 'area' ? B(+q.A, u.A) : B(+q.b, u.S) * B(+q.h, u.S);
    if (!(A > 0)) return fail('Enter the cross-section.');
    const th = (q.ref === 'axis' ? 90 - +q.th : +q.th) * DEG, s = P / A, c = Math.cos(th), sn = Math.sin(th);
    S.add({ t: 'Stress on the cross-section', f: 'σ = P/A', s: `σ = ${MD.show(P, u.F)} / ${MD.show(A, u.A)}`, r: `σ = ${MD.show(s, ST)}` });
    S.add({ t: 'Stresses on the inclined plane', n: `θ = ${fmt(th / DEG)}° is the angle between the plane and the cross-section (equal to the angle between its normal and the axis). The plane's area is A/cos θ.`, f: 'σ_n = σ cos²θ;  τ = σ sin θ cos θ', r: `σ_n = ${MD.show(s * c * c, ST)};  τ = ${MD.show(s * sn * c, ST)}` });
    out.push({ k: 'Normal stress on the plane σ_n', v: D(s * c * c, ST), u: ST, hl: true }, { k: 'Shear stress on the plane τ', v: D(Math.abs(s * sn * c), ST), u: ST, hl: true }, { k: 'Stress on the cross-section σ', v: D(s, ST), u: ST },
      { k: 'Largest shear stress (on the 45° plane)', v: D(Math.abs(s) / 2, ST), u: ST }, { k: 'Angle of the plane of largest shear', v: 45, u: '°' });
    const lim = [];
    if (+q.sA > 0 && c * c > 1e-12) lim.push(['normal', Math.abs(P) * c * c / B(+q.sA, ST)]);
    if (+q.tA > 0 && Math.abs(sn * c) > 1e-12) lim.push(['shear', Math.abs(P) * Math.abs(sn * c) / B(+q.tA, ST)]);
    if (lim.length) {
      const g = lim.reduce((a, b2) => (b2[1] > a[1] ? b2 : a));
      S.add({ t: 'Smallest section for the allowables', f: 'A ≥ P cos²θ/σ_allow;  A ≥ P sinθ cosθ/τ_allow', table: { head: ['From', `A (${u.A})`, `square side (${u.S})`], rows: lim.map((l) => [l[0], fmt(D(l[1], u.A)), fmt(D(Math.sqrt(l[1]), u.S))]) }, r: `the ${g[0]} stress governs` });
      lim.forEach((l) => out.push({ k: `Area needed for the ${l[0]} stress`, v: D(l[1], u.A), u: u.A }, { k: `Square side needed for the ${l[0]} stress`, v: D(Math.sqrt(l[1]), u.S), u: u.S }));
      out.push({ k: 'Largest load for the allowables', v: D(Math.abs(P) * A / g[1], u.F), u: u.F });
    }
    return ok(`σ_n = ${MD.show(s * c * c, ST)}, τ = ${MD.show(s * sn * c, ST)}`, out, S, { kind: 'ip', u, th: th / DEG, P });
  }

  /* ---------------- two members at a joint ---------------- */
  function areaOf(m, u) {
    const S2 = (v) => B(+v, u.S);
    if (m.sec === 'rod' || m.sec === 'cable') return { A: (Math.PI / 4) * S2(m.d) ** 2, how: `d = ${fmt(+m.d)} ${u.S}` };
    if (m.sec === 'rect') return { A: S2(m.b) * S2(m.h), how: `${fmt(+m.b)} × ${fmt(+m.h)} ${u.S}` };
    if (m.sec === 'hrect') { const b = S2(m.b), h = S2(m.h), t = S2(m.t); return { A: b * h - (b - 2 * t) * (h - 2 * t), how: `${fmt(+m.b)} × ${fmt(+m.h)}, wall ${fmt(+m.t)} ${u.S}` }; }
    return { A: B(+m.A, u.A), how: 'A given' };
  }
  function brk(q, u) {
    const S = Steps(), out = [], ST = u.ST, ms = q.m || [];
    if (ms.length !== 2) return fail('Give the two members.');
    const W = B(+q.W, u.F), wd = [Math.cos(+q.wAng * DEG), Math.sin(+q.wAng * DEG)];
    // unit vectors from the joint toward each member's far end; a positive force is tension (pulls the joint toward the far end)
    const e = ms.map((m) => [Math.cos(+m.ang * DEG), Math.sin(+m.ang * DEG)]);
    const r = linSolve([[e[0][0], e[1][0]], [e[0][1], e[1][1]]], [-W * wd[0], -W * wd[1]]);
    if (!r.x) return fail('The two members are in line, so they cannot carry the load.');
    S.add({ t: 'Equilibrium of the joint', n: 'Each member force is taken as tension (pulling the joint toward the member\'s far end); a negative result is compression.', f: '→+ ΣF_x = 0;  +↑ ΣF_y = 0', r: ms.map((m, i) => `F_${m.name} = ${MD.show(r.x[i], u.F)} (${r.x[i] >= 0 ? 'T' : 'C'})`).join(';  ') });
    const rows = [];
    ms.forEach((m, i) => {
      const F = r.x[i], a = areaOf(m, u), A = a.A;
      out.push({ k: `Force in ${m.name}`, v: D(F, u.F), u: `${u.F} (${F >= 0 ? 'T' : 'C'})`, hl: true });
      out.push({ k: `Reaction at the far end of ${m.name}, horizontal`, v: D(Math.abs(F * e[i][0]), u.F), u: u.F }, { k: `Reaction at the far end of ${m.name}, vertical`, v: D(Math.abs(F * e[i][1]), u.F), u: u.F });
      if (!(A > 0)) return;
      const sg = F / A, E = +m.E > 0 ? B(+m.E, u.MOD) : 0, eps = E ? sg / E : 0, L = B(+m.L, u.L), del = eps * L;
      rows.push([m.name, a.how, fmt(D(A, u.A)), fmt(D(sg, ST)), E ? fmt(eps) : '–', E && L ? fmt(D(del, u.S)) : '–']);
      out.push({ k: `Stress in ${m.name}`, v: D(sg, ST), u: ST, hl: true });
      if (E) out.push({ k: `Strain in ${m.name}`, v: eps, u: '' });
      if (E && L) out.push({ k: `Change in length of ${m.name}`, v: D(del, u.S), u: u.S });
      const sAl = +m.su > 0 ? B(+m.su, ST) / (+m.FS || 1) : +m.sA > 0 ? B(+m.sA, ST) : 0;
      if (sAl) { const Areq = Math.abs(F) / sAl, dReq = Math.sqrt((4 * Areq) / Math.PI); S.add({ t: `Size of ${m.name} for the allowable stress`, f: `A ≥ |F|/σ_allow${+m.su > 0 ? ', σ_allow = σ_ult/FS' : ''}`, r: `A ≥ ${MD.show(Areq, u.A)};  round rod d ≥ ${MD.show(dReq, u.S)}` }); out.push({ k: `Smallest area for ${m.name}`, v: D(Areq, u.A), u: u.A }, { k: `Smallest rod diameter for ${m.name}`, v: D(dReq, u.S), u: u.S }); }
    });
    if (rows.length) S.add({ t: 'Stress, strain and change in length', f: 'σ = F/A;  ε = σ/E;  δ = εL', table: { head: ['Member', 'Section', `A (${u.A})`, `σ (${ST})`, 'ε', `δ (${u.S})`], rows } });
    return ok(ms.map((m, i) => `F_${m.name} = ${MD.show(r.x[i], u.F)}`).join(', '), out, S, { kind: 'brk', u, e, F: r.x, W, wd, names: ms.map((m) => m.name) });
  }

  /* ---------------- bolted splice ---------------- */
  function spl(q, u) {
    const S = Steps(), out = [], ST = u.ST, b = (v) => B(+v, u.S), butt = q.kind === 'butt';
    const w = b(q.w), t1 = b(q.t1), t2 = b(q.t2), n = +q.n, rows = +q.rows || 1, d = b(q.d), dh = +q.dh > 0 ? b(q.dh) : d, m = butt ? 2 : 1;
    if (!(w > 0 && t1 > 0 && n > 0 && d > 0)) return fail('Enter the plate width and thickness, and the bolts.');
    const tb = butt ? Math.min(t1, 2 * t2) : t1, P = B(+q.P, u.F), Ab = (Math.PI / 4) * d * d;
    const cap = [];
    if (+q.tauB > 0) cap.push(['bolt shear', n * m * Ab * B(+q.tauB, ST), `n m (πd²/4) τ = ${fmt(n)}(${m})(${MD.show(Ab, u.A)})(${fmt(+q.tauB)})`]);
    if (+q.sB > 0) cap.push(['bearing', n * d * tb * B(+q.sB, ST), `n d t σ_b with t = ${MD.show(tb, u.S)}${butt ? ' (the thinner of the main plate and the two splice plates)' : ''}`]);
    if (+q.sN > 0) cap.push(['net tension', (w - rows * dh) * t1 * B(+q.sN, ST), `(w − ${fmt(rows)} d_h) t σ_net`]);
    if (+q.sG > 0) cap.push(['gross tension', w * t1 * B(+q.sG, ST), 'w t σ_gross']);
    S.add({ t: `Joint: ${butt ? 'butt splice (bolts in double shear)' : 'lap joint (bolts in single shear)'}`, n: `${fmt(n)} bolts carry the load on each side of the joint; ${fmt(rows)} bolt${rows > 1 ? 's' : ''} across the plate in each row.`, table: { head: ['Mode', 'Formula', `Capacity (${u.F})`], rows: cap.map((c) => [c[0], c[2], fmt(D(c[1], u.F))]) } });
    cap.forEach((c) => out.push({ k: `Capacity in ${c[0]}`, v: D(c[1], u.F), u: u.F }));
    if (cap.length) { const g = cap.reduce((a, c) => (c[1] < a[1] ? c : a)); S.add({ t: 'Safe load', n: 'The joint carries the smallest of its capacities.', r: `P = ${MD.show(g[1], u.F)}, governed by ${g[0]}` }); out.unshift({ k: 'Safe load of the joint', v: D(g[1], u.F), u: `${u.F} (${g[0]})`, hl: true }); }
    if (P > 0) {
      const rs = [];
      if (+q.tauB > 0) { const dd = Math.sqrt((4 * P) / (n * m * Math.PI * B(+q.tauB, ST))); rs.push(['Smallest bolt diameter for bolt shear', dd]); }
      if (+q.sB > 0) rs.push(['Smallest bolt diameter for bearing', P / (n * tb * B(+q.sB, ST))]);
      if (+q.sN > 0) rs.push(['Largest hole diameter for net tension', (w - P / (t1 * B(+q.sN, ST))) / rows]);
      S.add({ t: `Sizes for P = ${MD.show(P, u.F)}`, f: 'd ≥ √(4P/(n m π τ));  d ≥ P/(n t σ_b);  d_h ≤ (w − P/(t σ_net))/rows', table: { head: ['Size', `(${u.S})`], rows: rs.map((x) => [x[0], fmt(D(x[1], u.S))]) } });
      rs.forEach((x) => out.push({ k: x[0], v: D(x[1], u.S), u: u.S, hl: true }));
    }
    return ok(cap.length ? `Safe load ${fmt(D(Math.min(...cap.map((c) => c[1])), u.F))} ${u.F}` : 'Sizes', out, S, { kind: 'spl', u, butt, n, rows });
  }

  /* ---------------- pipe column on a base plate ---------------- */
  function pipe(q, u) {
    const S = Steps(), out = [], P = B(+q.P, u.F), Do = B(+q.D, u.S), sA = B(+q.sA, u.ST), sB = B(+q.sBr, u.ST);
    if (!(P > 0 && Do > 0 && sA > 0)) return fail('Enter the load, the outside diameter and the allowable stress.');
    const A = P / sA, di2 = Do * Do - (4 * A) / Math.PI;
    if (!(di2 > 0)) return fail('Even a solid bar of this diameter is not strong enough.');
    const t = (Do - Math.sqrt(di2)) / 2;
    S.add({ t: 'Wall thickness of the pipe', f: 'A = P/σ_allow = (π/4)(D² − d²);  t = (D − d)/2', s: `A = ${MD.show(A, u.A)};  d = ${MD.show(Math.sqrt(di2), u.S)}`, r: `t = ${MD.show(t, u.S)}` });
    out.push({ k: 'Smallest wall thickness t', v: D(t, u.S), u: u.S, hl: true }, { k: 'Area needed', v: D(A, u.A), u: u.A });
    if (sB > 0) {
      const Ap = P / sB, Dp = Math.sqrt((4 * Ap) / Math.PI);
      S.add({ t: 'Size of the base plate', f: 'A_plate = P/σ_bearing;  circle: D_p = √(4A/π);  square: side = √A', r: `A = ${MD.show(Ap, u.A)};  D_p = ${MD.show(Dp, u.S)};  square side ${MD.show(Math.sqrt(Ap), u.S)}` });
      out.push({ k: 'Smallest base plate diameter', v: D(Dp, u.S), u: u.S, hl: true }, { k: 'Smallest square base plate side', v: D(Math.sqrt(Ap), u.S), u: u.S });
    }
    S.add({ t: 'Check', n: 'Bearing on the concrete under the plate and the stress in the pipe wall are both at their allowables with these sizes.' });
    return ok(`t = ${MD.show(t, u.S)}`, out, S, { kind: 'pipe', u, Do, t });
  }

  /* ---------------- tension test ---------------- */
  function tt(q, u) {
    const S = Steps(), out = [], ST = u.ST, d0 = B(+q.d0, u.S), L0 = B(+q.L0, u.S), A0 = (Math.PI / 4) * d0 * d0;
    if (!(d0 > 0 && L0 > 0)) return fail('Enter the original diameter and gauge length.');
    const spl0 = B(+q.Ppl, u.F) / A0, epl = B(+q.dpl, u.S) / L0, E = epl > 0 ? spl0 / epl : 0, su = B(+q.Pmax, u.F) / A0, sr = B(+q.Pr, u.F) / A0;
    const du = B(+q.du, u.S), Au = du > 0 ? (Math.PI / 4) * du * du : 0, el = +q.Lu > 0 ? (B(+q.Lu, u.S) - L0) / L0 : 0, ra = Au ? (A0 - Au) / A0 : 0;
    S.add({ t: 'Original area', f: 'A₀ = πd₀²/4', r: `A₀ = ${MD.show(A0, u.A)}` });
    S.add({ t: 'Modulus of elasticity', f: 'E = σ_pl/ε_pl = (P_pl/A₀)/(δ_pl/L₀)', r: `σ_pl = ${MD.show(spl0, ST)};  ε_pl = ${fmt(epl)};  E = ${MD.show(E, u.MOD)}` });
    S.add({ t: 'Strengths and ductility', f: 'σ_u = P_max/A₀;  σ_r = P_r/A₀ (true: P_r/A_f);  elongation = (L_f − L₀)/L₀;  reduction in area = (A₀ − A_f)/A₀', r: `σ_u = ${MD.show(su, ST)};  σ_r = ${MD.show(sr, ST)};  elongation ${fmt(el * 100)} %;  reduction in area ${fmt(ra * 100)} %` });
    out.push({ k: 'Modulus of elasticity E', v: D(E, u.MOD), u: u.MOD, hl: true }, { k: 'Proportional limit', v: D(spl0, ST), u: ST }, { k: 'Ultimate strength', v: D(su, ST), u: ST, hl: true }, { k: 'Rupture strength (nominal)', v: D(sr, ST), u: ST });
    if (Au) out.push({ k: 'Rupture strength (true)', v: D(B(+q.Pr, u.F) / Au, ST), u: ST }, { k: 'Percent reduction in area', v: ra * 100, u: '%', hl: true });
    if (el) out.push({ k: 'Percent elongation', v: el * 100, u: '%' });
    return ok(`E = ${MD.show(E, u.MOD)}, σ_u = ${MD.show(su, ST)}`, out, S, { kind: 'tt', u });
  }

  /* ---------------- notched timber joint ---------------- */
  function notch(q, u) {
    const S = Steps(), out = [], ST = u.ST, F = B(+q.F, u.F), th = +q.th * DEG, b = B(+q.b, u.S), tau = B(+q.tau, ST), p = B(+q.p, ST), qq = +q.q > 0 ? B(+q.q, ST) : 0;
    if (!(F > 0 && b > 0 && tau > 0 && p > 0)) return fail('Enter the force, the width and the allowable stresses.');
    const H = F * Math.cos(th), x = H / (tau * b);
    S.add({ t: 'Shear length beyond the notch', n: 'The horizontal component of the rafter force pushes the wood beyond the notch along the grain.', f: 'x = F cos θ / (τ_allow b)', s: `x = ${MD.show(H, u.F)} / (${fmt(+q.tau)} × ${fmt(+q.b)})`, r: `x = ${MD.show(x, u.S)}` });
    const Fc = qq ? (p * qq) / (p * Math.sin(th) ** 2 + qq * Math.cos(th) ** 2) : p;
    S.add({ t: 'Bearing on the notch face', n: qq ? 'The face is loaded at θ to the grain, so the allowable bearing comes from Hankinson\'s formula.' : 'The bearing allowable is given directly.', f: qq ? 'F_c = p q / (p sin²θ + q cos²θ);  y = F cos θ/(F_c b)' : 'y = F cos θ/(F_c b)', r: `F_c = ${MD.show(Fc, ST)};  y = ${MD.show(H / (Fc * b), u.S)}` });
    out.push({ k: 'Smallest shear length x', v: D(x, u.S), u: u.S, hl: true }, { k: 'Smallest notch depth y', v: D(H / (Fc * b), u.S), u: u.S, hl: true }, { k: 'Allowable bearing at the angle (Hankinson)', v: D(Fc, ST), u: ST });
    return ok(`x = ${MD.show(x, u.S)}, y = ${MD.show(H / (Fc * b), u.S)}`, out, S, { kind: 'notch', u, th: +q.th });
  }

  function solve(mode, st, u) {
    const r = { ip, brk, spl, pipe, tt, notch }[mode](st[mode] || defaults()[mode], u);
    if (r.ok && r.steps.length < 3) r.steps.push({ t: 'Results', table: { head: ['Quantity', 'Value'], rows: r.out.filter((o) => o.hl).map((o) => [o.k, `${fmt(o.v)} ${o.u}`]) } });
    return r;
  }
  const Stress2 = { defaults, solve, convertState, MODES: ['ip', 'brk', 'spl', 'pipe', 'tt', 'notch'] };
  root.Stress2 = Stress2;
  if (typeof module !== 'undefined' && module.exports) module.exports = Stress2;
})(typeof window !== 'undefined' ? window : globalThis);
