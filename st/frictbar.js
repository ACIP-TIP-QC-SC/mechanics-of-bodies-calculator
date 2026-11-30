/* =====================================================================
 * STATICS · Friction, two more problems (physics only; browser + Node)
 *   bar   a straight bar (ladder, plank, beam) resting at its two ends on two
 *         surfaces, each with its own slope and μ, carrying forces along it;
 *         slip is about to happen at both ends at once, so F = μN at each end,
 *         with the friction directions set by the bar turning about the point
 *         where the two normals meet. One unknown is found: a force, a weight,
 *         or the position of a load (how far up a person can go).
 *   bowl  two small blocks joined by a rigid rod, resting inside a circular
 *         bowl: the angle α for equilibrium, smooth or with friction about to
 *         act in either sense.
 * Forces in the chosen unit fu, lengths in m or ft.
 * ===================================================================== */
(function (root) {
  'use strict';
  const Core = root.Core || require('../shared/core.js');
  const { fmt, fail, Steps, linSolve, bisect } = Core;
  const DEG = Math.PI / 180;

  function defaults() {
    return {
      bar: { L: 6, phi: 30, nA: 90, nB: 180, muA: 0.3, muB: 0.2,
        loads: [{ name: 'W', s: 3, P: 500, ang: 270, unk: '' }, { name: 'F', s: 1.5, P: 200, ang: 0, unk: '' }], find: 0 },
      bowl: { R: 6, WA: 750, WB: 420, th: 90, mu: 0 },
    };
  }
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const ok = (text, out, S, geo, warn) => ({ ok: true, err: [], warn: warn || [], status: { cls: (warn || []).length ? 'warn' : 'ok', text }, out, steps: S.list, geo });

  /* ------------------------------------------------------------------ */
  /* Bar resting on two surfaces                                        */
  /* ------------------------------------------------------------------ */
  function bar(q, c) {
    const { F, Lu } = c, L = +q.L, phi = +q.phi * DEG, e = [Math.cos(phi), Math.sin(phi)], A = [0, 0], B = [L * e[0], L * e[1]];
    if (!(L > 0)) return fail('Enter the length of the bar.');
    const nA = [Math.cos(+q.nA * DEG), Math.sin(+q.nA * DEG)], nB = [Math.cos(+q.nB * DEG), Math.sin(+q.nB * DEG)], muA = +q.muA || 0, muB = +q.muB || 0;
    const loads = (q.loads || []).map((l, i) => ({ name: l.name || `P${i + 1}`, s: +l.s, P: +l.P, d: [Math.cos(+l.ang * DEG), Math.sin(+l.ang * DEG)], unk: l.unk || '' }));
    const uk = loads.findIndex((l) => l.unk === 'P' || l.unk === 's');
    if (uk < 0) return fail('Pick the one unknown: a force, a weight, or the position of a load.');
    if (loads.some((l, i) => i !== uk && !(l.s >= 0 && l.s <= L))) return fail('Every load must act on the bar (0 to L from end A).');
    // the point I where the normals at A and B meet: the bar turns about it when both ends slide
    const den = cross(nA, nB);
    let I = null;
    if (Math.abs(den) > 1e-9) { const t = cross([B[0] - A[0], B[1] - A[1]], nB) / den; I = [A[0] + nA[0] * t, A[1] + nA[1] * t]; }
    const tang = (P) => { if (!I) return [-nA[1], nA[0]]; const r = [P[0] - I[0], P[1] - I[1]], m = Math.hypot(r[0], r[1]) || 1; return [-r[1] / m, r[0] / m]; };
    const tA = tang(A), tB = tang(B);
    const S = Steps(), out = [], warn = [];
    S.add({ t: 'Geometry', n: `End A at the origin, the bar at ${fmt(+q.phi)}° to the horizontal, L = ${fmt(L)} ${Lu}. Each surface pushes along its normal (A: ${fmt(+q.nA)}°, B: ${fmt(+q.nB)}° from +x).${I ? ` The normals meet at I (${fmt(I[0])}, ${fmt(I[1])}) ${Lu}: when both ends slide the bar turns about I, so each end moves at right angles to the line from I.` : ' The normals are parallel, so the bar would slide without turning.'}` });
    let best = null;
    const sols = [];
    for (const sg of [1, -1]) {
      // unknowns: N_A, N_B and the one unknown load quantity
      const fA = [-sg * muA * tA[0], -sg * muA * tA[1]], fB = [-sg * muB * tB[0], -sg * muB * tB[1]];
      const colA = [nA[0] + fA[0], nA[1] + fA[1]], colB = [nB[0] + fB[0], nB[1] + fB[1]];
      const At = [], b = [], K = [0, 0, 0];
      loads.forEach((l, i) => { if (i === uk) return; const Fv = [l.P * l.d[0], l.P * l.d[1]], r = [l.s * e[0], l.s * e[1]]; K[0] += Fv[0]; K[1] += Fv[1]; K[2] += cross(r, Fv); });
      const u = loads[uk];
      let cu;
      if (u.unk === 'P') { const r = [u.s * e[0], u.s * e[1]]; cu = [u.d[0], u.d[1], cross(r, u.d)]; }
      else { const Fv = [u.P * u.d[0], u.P * u.d[1]]; cu = [0, 0, cross(e, Fv)]; K[0] += Fv[0]; K[1] += Fv[1]; }
      At.push([colA[0], colB[0], cu[0]], [colA[1], colB[1], cu[1]], [0, cross(B, colB), cu[2]]);
      b.push(-K[0], -K[1], -K[2]);
      const r = linSolve(At, b);
      if (!r.x) continue;
      const [NA, NB, X] = r.x, good = NA >= -1e-9 && NB >= -1e-9 && (u.unk === 'P' ? X >= -1e-9 : X >= -1e-9 && X <= L * (1 + 1e-9));
      if (good) sols.push({ sg, NA, NB, X, fA, fB });
      if (muA + muB === 0) break;
    }
    if (!sols.length) return fail('No value of the unknown keeps the bar in equilibrium with slip about to happen at both ends.');
    // slip about to happen one way gives one limit, the other way the other limit: the bar stays put between them
    sols.sort((a2, b2) => b2.X - a2.X);
    best = sols[0];
    const { NA, NB, X, sg } = best, u = loads[uk];
    const FA = muA * NA, FB = muB * NB, RA = Math.hypot(NA, FA), RB = Math.hypot(NB, FB);
    S.add({ t: 'Friction at both ends', n: muA + muB ? `Slip is about to happen, so F = μN at each end; friction opposes the way each end would move (the bar turning ${sg > 0 ? 'counterclockwise' : 'clockwise'} about I).` : 'The surfaces are smooth: no friction.', f: 'F_A = μ_A N_A;  F_B = μ_B N_B' });
    S.add({ t: 'Equations of equilibrium', f: '→+ ΣF_x = 0;  +↑ ΣF_y = 0;  ↺+ ΣM_A = 0', n: `Three equations for N_A, N_B and ${u.unk === 'P' ? `the force ${u.name}` : `the position of ${u.name}`}.`, r: `N_A = ${fmt(NA)} ${F}, N_B = ${fmt(NB)} ${F}, ${u.unk === 'P' ? `${u.name} = ${fmt(X)} ${F}` : `${u.name} at s = ${fmt(X)} ${Lu} from A`}` });
    if (sols.length > 1) S.add({ t: 'The two limits', n: `Slip about to happen in the other sense gives the other limit; between the two values the bar stays put.`, r: `${u.name}: ${fmt(sols[1].X)} to ${fmt(sols[0].X)} ${u.unk === 'P' ? F : Lu}` });
    if (sols.length > 1) out.push({ k: u.unk === 'P' ? `Largest ${u.name}` : `Farthest position of ${u.name} from A`, v: sols[0].X, u: u.unk === 'P' ? F : Lu, hl: true }, { k: u.unk === 'P' ? `Smallest ${u.name}` : `Nearest position of ${u.name} to A`, v: sols[1].X, u: u.unk === 'P' ? F : Lu, hl: true });
    if (u.unk === 'P') out.push({ k: `Force ${u.name}`, v: X, u: F, hl: true });
    else out.push({ k: `Position of ${u.name} from A`, v: X, u: Lu, hl: true }, { k: `Position of ${u.name} from B`, v: L - X, u: Lu, hl: true });
    out.push({ k: 'Normal force at A, N_A', v: NA, u: F }, { k: 'Normal force at B, N_B', v: NB, u: F }, { k: 'Friction at A, F_A', v: FA, u: F }, { k: 'Friction at B, F_B', v: FB, u: F }, { k: 'Reaction at A', v: RA, u: F, hl: true }, { k: 'Reaction at B', v: RB, u: F, hl: true });
    return ok(`${u.unk === 'P' ? `${u.name} = ${fmt(X)} ${F}` : `${u.name} at ${fmt(X)} ${Lu} from A`}`, out, S, { kind: 'bar', c, L, A, B, e, nA, nB, I, loads: loads.map((l, i) => Object.assign({}, l, i === uk ? (l.unk === 'P' ? { P: X } : { s: X }) : {})), NA, NB, FA, FB, fA: best.fA, fB: best.fB }, warn);
  }

  /* ------------------------------------------------------------------ */
  /* Two blocks joined by a rod inside a circular bowl                  */
  /* ------------------------------------------------------------------ */
  function bowl(q, c) {
    const { F } = c, R = +q.R, WA = +q.WA, WB = +q.WB, th = +q.th * DEG, mu = +q.mu || 0;
    if (!(R > 0) || !(WA > 0) || !(WB > 0) || !(th > 0 && th < Math.PI)) return fail('Enter the radius, both weights and the angle between OA and OB.');
    const S = Steps(), out = [];
    // A on the left at α below the horizontal through O, B on the right at β = 180° − θ − α
    const pos = (al) => { const be = Math.PI - th - al; return { be, A: [-R * Math.cos(al), -R * Math.sin(al)], B: [R * Math.cos(be), -R * Math.sin(be)] }; };
    // residual moment about O for a sense of impending motion sg (+1: A moves up, counterclockwise about O as drawn)
    const resid = (al, sg) => {
      const g = pos(al), nA = [-g.A[0] / R, -g.A[1] / R], nB = [-g.B[0] / R, -g.B[1] / R];
      const tA = [-nA[1], nA[0]], tB = [-nB[1], nB[0]];
      // forces: N_A nA − sg μ N_A tA, N_B nB − sg μ N_B tB, weights; solve ΣF for N_A, N_B then ΣM_O
      const cA = [nA[0] - sg * mu * tA[0], nA[1] - sg * mu * tA[1]], cB = [nB[0] - sg * mu * tB[0], nB[1] - sg * mu * tB[1]];
      const r = linSolve([[cA[0], cB[0]], [cA[1], cB[1]]], [0, WA + WB]);
      if (!r.x) return { m: NaN };
      const [NA, NB] = r.x, M = cross(g.A, [cA[0] * NA, cA[1] * NA]) + cross(g.B, [cB[0] * NB, cB[1] * NB]) + cross(g.A, [0, -WA]) + cross(g.B, [0, -WB]);
      return { m: M, NA, NB, g };
    };
    const solveSense = (sg) => {
      const lo = 1e-6, hi = Math.PI - th - 1e-6, n = 400; let prev = null;
      for (let i = 0; i <= n; i++) {
        const al = lo + ((hi - lo) * i) / n, r = resid(al, sg);
        if (prev && isFinite(r.m) && isFinite(prev.m) && r.m * prev.m <= 0) { const a = bisect((x) => resid(x, sg).m, prev.al, al); const rr = resid(a, sg); if (rr.NA >= -1e-9 && rr.NB >= -1e-9) return Object.assign(rr, { al: a }); }
        prev = Object.assign(r, { al });
      }
      return null;
    };
    S.add({ t: 'Geometry', n: `O is the centre of the bowl (R = ${fmt(R)}). A sits on the left at α below the horizontal through O, B on the right at β = 180° − ${fmt(+q.th)}° − α. Each normal force passes through O, so only the weights and the friction forces have moments about O.` });
    const rows = [];
    if (!mu) {
      const r = solveSense(1);
      if (!r) return fail('No position inside the bowl is in equilibrium.');
      S.add({ t: 'Moments about O (smooth)', f: 'W_A R cos α = W_B R cos β', s: `${fmt(WA)} cos α = ${fmt(WB)} cos(${fmt(180 - +q.th)}° − α)`, r: `α = ${fmt(r.al / DEG)}°, β = ${fmt(r.g.be / DEG)}°` });
      S.add({ t: 'Normal forces', n: 'From ΣF_x = 0 and ΣF_y = 0 at that angle (each normal force points to O).', r: `N_A = ${fmt(r.NA)} ${F}, N_B = ${fmt(r.NB)} ${F}` });
      out.push({ k: 'Angle α for equilibrium', v: r.al / DEG, u: '°', hl: true }, { k: 'Angle β', v: r.g.be / DEG, u: '°' }, { k: 'Normal force at A', v: r.NA, u: F }, { k: 'Normal force at B', v: r.NB, u: F });
      return ok(`α = ${fmt(r.al / DEG)}°`, out, S, { kind: 'bowl', c, R, th, WA, WB, al: r.al, mu });
    }
    const ccw = solveSense(1), cw = solveSense(-1);
    if (!ccw && !cw) return fail('No position with friction at its limit was found.');
    [[ccw, 'A about to slide up (B down)'], [cw, 'A about to slide down (B up)']].forEach(([r, txt]) => { if (r) rows.push([txt, `${fmt(r.al / DEG)}°`, fmt(r.NA), fmt(r.NB)]); });
    S.add({ t: 'Friction at its limit at both blocks', n: 'Friction μN acts along the surface at each block, opposing the way the pair is about to slide; for each sense, ΣF gives N_A and N_B and ΣM_O = 0 gives α.', f: 'F = μN;  ΣF_x = ΣF_y = 0;  ΣM_O = 0', table: { head: ['About to move', 'α', 'N_A', 'N_B'], rows } });
    const both = [ccw, cw].filter(Boolean), small = both.reduce((a, r) => (r.al < a.al ? r : a));
    S.add({ t: 'Range of equilibrium', n: 'Between the two limiting angles friction can hold the pair; outside them it slides.', r: both.length > 1 ? `${fmt(Math.min(...both.map((r) => r.al)) / DEG)}° ≤ α ≤ ${fmt(Math.max(...both.map((r) => r.al)) / DEG)}°` : `α = ${fmt(small.al / DEG)}°` });
    out.push({ k: 'Smallest angle α', v: small.al / DEG, u: '°', hl: true });
    if (ccw) out.push({ k: 'α with A about to slide up', v: ccw.al / DEG, u: '°' });
    if (cw) out.push({ k: 'α with A about to slide down', v: cw.al / DEG, u: '°' });
    return ok(`α = ${fmt(small.al / DEG)}°`, out, S, { kind: 'bowl', c, R, th, WA, WB, al: small.al, mu, alt: both.map((r) => r.al) });
  }

  const FrictBar = { defaults, bar, bowl };
  root.FrictBar = FrictBar;
  if (typeof module !== 'undefined' && module.exports) module.exports = FrictBar;
})(typeof window !== 'undefined' ? window : globalThis);
