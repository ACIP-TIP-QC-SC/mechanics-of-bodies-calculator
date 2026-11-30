/* =====================================================================
 * STATICS · Equilibrium, cylinders or spheres stacked in a bin
 * (physics only; runs in the browser and in Node)
 *   The cylinders are placed (zig-zag between the walls, a triangle of two on
 *   the floor and one on top, or positions typed in), every contact is found
 *   from the geometry, and each cylinder gives ΣF_x = ΣF_y = 0. Each contact
 *   force acts along the line of centres (cylinder on cylinder) or normal to
 *   the wall or floor, and can only push. When there are more contacts than
 *   equations (a triangle in a wide bin), contacts are dropped until the
 *   remaining ones all push, as the book does (the two bottom cylinders press
 *   on each other with zero force).
 * Diameters, positions and the bin width in mm or in.; weights in the force unit.
 * ===================================================================== */
(function (root) {
  'use strict';
  const Core = root.Core || require('../shared/core.js');
  const { fmt, fail, Steps, linSolve } = Core;
  const DEG = 180 / Math.PI;

  function defaults() {
    return { width: 800, layout: 'zigzag', items: [{ D: 500, W: 400 }, { D: 500, W: 400 }, { D: 500, W: 400 }], pos: [], names: {}, mu: 0, muAt: '', sel: '' };
  }

  /** Centres of the cylinders for the chosen layout (x from the left wall, y up from the floor). */
  function place(q) {
    const B = +q.width, it = (q.items || []).map((c) => ({ r: +c.D / 2, W: +c.W })), err = [];
    if (!(B > 0)) return { err: ['Enter the width of the bin.'] };
    if (!it.length) return { err: ['Add the cylinders.'] };
    it.forEach((c, i) => { if (!(c.r > 0)) err.push(`Cylinder ${i + 1}: enter its diameter.`); if (!(c.W >= 0)) err.push(`Cylinder ${i + 1}: enter its weight.`); if (2 * c.r > B + 1e-9) err.push(`Cylinder ${i + 1} is wider than the bin.`); });
    if (err.length) return { err };
    const P = [];
    if (q.layout === 'custom') {
      it.forEach((c, i) => { const p = (q.pos || [])[i] || {}; P.push([+p.x, +p.y]); if (!isFinite(+p.x) || !isFinite(+p.y)) err.push(`Cylinder ${i + 1}: enter the position of its centre.`); });
    } else if (q.layout === 'triangle') {
      if (it.length !== 3) return { err: ['A triangular stack has three cylinders: two on the floor (1 and 2) and one on top (3).'] };
      const [a, b, c] = it;
      P.push([a.r, a.r], [B - b.r, b.r]);
      if (P[1][0] - P[0][0] < a.r + b.r - 1e-9) return { err: ['The two bottom cylinders do not fit side by side in this bin.'] };
      // the top one touches both bottom ones: intersection of two circles about their centres
      const d1 = a.r + c.r, d2 = b.r + c.r, dx = P[1][0] - P[0][0], dy = P[1][1] - P[0][1], L = Math.hypot(dx, dy);
      if (L > d1 + d2) return { err: ['The top cylinder is too small to rest on both bottom ones (it would fall between them).'] };
      const ax = (d1 * d1 - d2 * d2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, d1 * d1 - ax * ax));
      P.push([P[0][0] + (ax * dx) / L - (h * dy) / L, P[0][1] + (ax * dy) / L + (h * dx) / L]);
    } else {
      // zig-zag: the first on the floor against the left wall, each next against the opposite wall, resting on the one below
      it.forEach((c, i) => {
        if (i === 0) { P.push([c.r, c.r]); return; }
        const x = i % 2 ? B - c.r : c.r, pr = P[i - 1], d = c.r + it[i - 1].r, dx = Math.abs(x - pr[0]);
        if (dx > d + 1e-9) { err.push(`Cylinder ${i + 1} cannot reach cylinder ${i}: the bin is too wide for a zig-zag stack.`); P.push([x, pr[1] + d]); return; }
        P.push([x, pr[1] + Math.sqrt(Math.max(0, d * d - dx * dx))]);
      });
    }
    return err.length ? { err } : { it, P, B };
  }

  function solve(q, c) {
    const F = c.F, U = c.U, sl = U.id === 'US' ? 'in.' : 'mm', S = Steps(), out = [], warn = [];
    const pl = place(q);
    if (pl.err) return fail(pl.err);
    const { it, P, B } = pl, n = it.length, tol = 1e-6 * Math.max(B, ...it.map((x) => x.r));
    // contacts: floor, left wall, right wall, other cylinders (unit vector u = the push on cylinder i)
    const C = [];
    it.forEach((c2, i) => {
      if (Math.abs(P[i][1] - c2.r) < tol) C.push({ key: `${i + 1}-floor`, i, u: [0, 1], what: `floor under cylinder ${i + 1}` });
      if (Math.abs(P[i][0] - c2.r) < tol) C.push({ key: `${i + 1}-left`, i, u: [1, 0], what: `left wall on cylinder ${i + 1}` });
      if (Math.abs(B - P[i][0] - c2.r) < tol) C.push({ key: `${i + 1}-right`, i, u: [-1, 0], what: `right wall on cylinder ${i + 1}` });
      if (P[i][1] < c2.r - tol || P[i][0] < c2.r - tol || B - P[i][0] < c2.r - tol) warn.push(`Cylinder ${i + 1} goes through the bin.`);
      for (let j = i + 1; j < n; j++) {
        const dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], d = Math.hypot(dx, dy);
        if (Math.abs(d - c2.r - it[j].r) < tol) C.push({ key: `${i + 1}-${j + 1}`, i, j, u: [dx / d, dy / d], what: `between cylinders ${i + 1} and ${j + 1}`, ang: Math.atan2(Math.abs(dy), Math.abs(dx)) * DEG });
        else if (d < c2.r + it[j].r - tol) return void warn.push(`Cylinders ${i + 1} and ${j + 1} overlap.`);
      }
    });
    if (warn.some((w) => /overlap|goes through/.test(w))) return fail(warn);
    // default letters A, B, C … in the order found; the viewer may rename them
    const names = q.names || {};
    C.forEach((k, m) => { k.name = String(names[k.key] || 'ABCDEFGHJKLMNPQRSTUVW'[m] || `N${m + 1}`); k.pt = k.j !== undefined ? [P[k.i][0] - k.u[0] * it[k.i].r, P[k.i][1] - k.u[1] * it[k.i].r] : [P[k.i][0] - k.u[0] * it[k.i].r, P[k.i][1] - k.u[1] * it[k.i].r]; });
    S.add({ t: 'Positions of the centres', n: q.layout === 'zigzag' ? 'Each cylinder rests on the one below and against the opposite wall: the horizontal distance between centres is fixed by the bin, the vertical one follows from d = r₁ + r₂.' : q.layout === 'triangle' ? 'The two bottom cylinders sit against the walls; the top one rests on both.' : 'As typed.',
      table: { head: ['Cylinder', `D (${sl})`, `W (${F})`, `x (${sl})`, `y (${sl})`], rows: it.map((c2, i) => [String(i + 1), fmt(2 * c2.r), fmt(c2.W), fmt(P[i][0]), fmt(P[i][1])]) } });
    const lines = C.filter((k) => k.j !== undefined);
    if (lines.length) S.add({ t: 'Lines of centres', n: 'A force between two cylinders acts along the line joining their centres.', table: { head: ['Contact', 'Between', 'Angle with the horizontal'], rows: lines.map((k) => [k.name, `${k.i + 1} and ${k.j + 1}`, `${fmt(k.ang)}°`]) } });
    // equations: 2 per cylinder
    const eqs = (act) => {
      const A = [], b = [];
      for (let i = 0; i < n; i++) for (let ax = 0; ax < 2; ax++) {
        A.push(act.map((k) => (k.i === i ? k.u[ax] : k.j === i ? -k.u[ax] : 0)));
        b.push(ax ? it[i].W : 0);
      }
      return linSolve(A, b);
    };
    let best = null;
    const m = C.length, need = 2 * n;
    // try the full set, then sets with one, two … contacts dropped; keep the first where every force pushes
    for (let drop = Math.max(0, m - need); drop <= m && !best; drop++) {
      const pick = (start, left, off) => {
        if (best) return;
        if (left === 0) {
          const act = C.filter((k, idx) => !off.includes(idx)), r = eqs(act);
          if (r.x && r.rank === act.length && r.consistent && r.x.every((v) => v >= -1e-9 * Math.max(1, ...it.map((x) => x.W)))) best = { act, x: r.x, off: off.map((idx) => C[idx]) };
          return;
        }
        for (let idx = start; idx < m; idx++) { off.push(idx); pick(idx + 1, left - 1, off); off.pop(); }
      };
      pick(0, drop, []);
    }
    if (!best) return fail('The cylinders cannot rest in this position: some contact would have to pull. Check the sizes and the layout.');
    best.act.forEach((k, idx) => (k.N = Math.abs(best.x[idx]) < 1e-9 ? 0 : best.x[idx]));
    best.off.forEach((k) => (k.N = 0));
    // equilibrium of each cylinder, from the top down (the book's order)
    const order = it.map((c2, i) => i).sort((a, b2) => P[b2][1] - P[a][1]);
    order.forEach((i) => {
      const ks = C.filter((k) => k.i === i || k.j === i);
      const term = (k, ax) => { const s2 = (k.i === i ? 1 : -1) * k.u[ax]; return Math.abs(s2) < 1e-12 ? null : `${fmt(s2)} R_${k.name}`; };
      S.add({ t: `Cylinder ${i + 1}`, n: `Contacts ${ks.map((k) => k.name).join(', ')}; weight ${fmt(it[i].W)} ${F}.`, f: '→+ ΣF_x = 0;  +↑ ΣF_y = 0',
        s: `${ks.map((k) => term(k, 0)).filter(Boolean).join(' + ') || '0'} = 0;   ${ks.map((k) => term(k, 1)).filter(Boolean).join(' + ') || '0'} − ${fmt(it[i].W)} = 0`,
        r: ks.map((k) => `R_${k.name} = ${fmt(k.N)} ${F}`).join(', ') });
    });
    if (best.off.length) S.add({ t: 'Contacts that carry nothing', n: 'There are more contacts than equations; the forces found push everywhere only if these contacts carry no force (they touch without pressing).', r: best.off.map((k) => `R_${k.name} = 0`).join(', ') });
    C.forEach((k) => out.push({ k: `Reaction at ${k.name}`, v: k.N, u: F, hl: true }));
    lines.forEach((k) => out.push({ k: `Force between cylinders ${k.i + 1} and ${k.j + 1}`, v: k.N, u: F }));
    const tot = it.reduce((s2, c2) => s2 + c2.W, 0);
    S.add({ t: 'Check: the whole stack', f: '+↑ ΣF_y = 0', s: `floor reactions ${C.filter((k) => /floor/.test(k.key)).map((k) => fmt(k.N)).join(' + ')} = total weight ${fmt(tot)}` });
    // friction a rough wall could give (the book reports μN at the wall)
    if (+q.mu > 0) {
      const k = C.find((x) => x.name === String(q.muAt).trim()) || C.find((x) => /left|right/.test(x.key));
      if (k) { S.add({ t: `Friction at ${k.name}`, n: 'The limiting friction the contact can give, from the normal force found with smooth contacts.', f: 'F = μN', s: `F = ${fmt(+q.mu)}(${fmt(k.N)})`, r: `F = ${fmt(+q.mu * k.N)} ${F}` }); out.push({ k: `Friction force at ${k.name}`, v: +q.mu * k.N, u: F }); }
    }
    return { ok: true, err: [], warn, status: { cls: warn.length ? 'warn' : 'ok', text: `${n} cylinders in equilibrium` }, out, steps: S.list, geo: { kind: 'stack', c, B, it, P, C, sl, H: Math.max(...P.map((p, i) => p[1] + it[i].r)) } };
  }

  function convertState(q, from, to) {
    const a = from === 'SI' ? 'mm' : 'in.', b = to === 'SI' ? 'mm' : 'in.', t = (v) => Core.tidy(Core.convert(+v, a, b), 8);
    q.width = t(q.width); (q.items || []).forEach((c) => { c.D = t(c.D); }); (q.pos || []).forEach((p) => { p.x = t(p.x); p.y = t(p.y); });
  }
  const BinStack = { defaults, solve, convertState, place };
  root.BinStack = BinStack;
  if (typeof module !== 'undefined' && module.exports) module.exports = BinStack;
})(typeof window !== 'undefined' ? window : globalThis);
