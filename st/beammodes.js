/* =====================================================================
 * STATICS · Internal Forces, more beam problems (physics only; browser + Node)
 *   move     moving loads and influence lines: a set of wheels, a single load,
 *            a uniform load of any or a given length, or a lane load (uniform +
 *            knife edge), with impact and dead load; the largest reaction,
 *            moment and shear at a section or anywhere on the beam, and an
 *            influence line typed as ordinates (7e)
 *   soil     a footing or pad on a soil reaction: the length (or overhang) for
 *            a uniform pressure, then the shear and moment of the free beam
 *   lift     lifting points or support positions that make the largest moment
 *            or shear as small as possible (piles, precast members)
 *   reverse  the loads rebuilt from a shear or moment diagram, then the beam
 *            solved again
 * Every mode returns the usual beam geometry (geo.kind 'beam') so the beam,
 * shear and moment diagrams and the deflected shape are drawn as usual.
 * Forces in the chosen unit fu, lengths in m or ft; loads positive downward.
 * ===================================================================== */
(function (root) {
  'use strict';
  const Core = root.Core || require('../shared/core.js');
  const Beam = root.Beam || require('../shared/beam.js');
  const { fmt, fail, Steps } = Core;
  const LET = 'ABCDEFGH';

  const near = (a, b, L) => Math.abs(a - b) < 1e-9 * (L || 1);
  const lst = (a) => (a.length ? a.map((x) => fmt(x)).join(', ') : 'none');
  function okRes(text, out, S, geo, warn) { return { ok: true, err: [], warn: warn || [], status: { cls: (warn || []).length ? 'warn' : 'ok', text }, out, steps: S.list, geo }; }
  function beamGeo(b, F, Lu, extra) {
    const cut = b.cutSteps(Math.min(b.L, Math.max(0, b.L / 2)));
    return Object.assign({ kind: 'beam', beam: b, cut, cutMode: false, F, Lu, FL: `${F}·${Lu}` }, extra || {});
  }
  /** Extremes of V and M of a solved beam, the points of zero shear and the inflection points. */
  function stats(b) {
    const L = b.L, xs = [], ev = b.events || [];
    for (let i = 0; i <= 800; i++) xs.push((L * i) / 800);
    ev.forEach((e) => { if (e > 1e-9 * L && e < L * (1 - 1e-9)) xs.push(e - 1e-7 * L, e + 1e-7 * L); });
    xs.sort((a, c) => a - c);
    const V = xs.map((x) => b.at(x).V), M = xs.map((x) => b.at(x).M);
    const sc = Math.max(1e-30, ...V.map(Math.abs), ...M.map(Math.abs)) * 1e-9;
    const roots = (vals, f) => {
      const r = []; let p = -1;
      for (let i = 0; i < xs.length; i++) {
        if (Math.abs(vals[i]) <= sc) continue;
        if (p >= 0 && vals[p] * vals[i] < 0 && !(i - p > 2 && xs[i] - xs[p] > 3 * L / 800)) {
          let lo = xs[p], hi = xs[i], flo = vals[p];
          for (let k = 0; k < 70; k++) { const m = (lo + hi) / 2, fm = f(m); if ((fm < 0) === (flo < 0)) { lo = m; flo = fm; } else hi = m; }
          const x = (lo + hi) / 2; if (x > 1e-4 * L && x < L * (1 - 1e-4) && !r.some((y) => Math.abs(y - x) < 1e-6 * L)) r.push(x);
        }
        p = i;
      }
      return r;
    };
    const infl = roots(M, (x) => b.at(x).M), Ms = Math.max(1e-30, ...M.map(Math.abs));
    // a moment diagram that only touches zero inside the beam (the book counts it as a point of zero moment)
    for (let i = 1; i + 1 < xs.length; i++) {
      const a = Math.abs(M[i]);
      if (a < 1e-5 * Ms && a <= Math.abs(M[i - 1]) && a <= Math.abs(M[i + 1]) && xs[i] > 1e-3 * L && xs[i] < L * (1 - 1e-3) && !infl.some((y) => Math.abs(y - xs[i]) < 2 * L / 800)) infl.push(xs[i]);
    }
    infl.sort((a, c) => a - c);
    // two crossings closer than L/200 are one point where the diagram only touches zero (round-off)
    for (let i = infl.length - 1; i > 0; i--) if (infl[i] - infl[i - 1] < L / 200) { infl[i - 1] = (infl[i] + infl[i - 1]) / 2; infl.splice(i, 1); }
    return { zeroV: roots(V, (x) => b.at(x).V), infl };
  }

  /* ================================================================== */
  /* U7 Moving loads and influence lines                                 */
  /* ================================================================== */
  /** Parse a wanted item: 'R:B', 'R-:B', 'M:12.5', 'M-:12.5', 'V:12.5', 'V-:12.5', 'Mmax', 'M-max', 'Vmax'. */
  function parseWant(w) {
    const m = String(w).trim().match(/^(R|R-|M|M-|V|V-):(.+)$/);
    if (m) return { q: m[1][0], neg: m[1].length > 1, at: m[2].trim() };
    if (w === 'Mmax') return { q: 'Mabs', neg: false };
    if (w === 'M-max') return { q: 'Mabs', neg: true };
    if (w === 'Vmax') return { q: 'Vabs', neg: false };
    return null;
  }
  function wantName(p, Lu) {
    if (p.q === 'R') return `${p.neg ? 'Minimum' : 'Maximum'} reaction at ${p.at}`;
    if (p.q === 'M') return `Maximum ${p.neg ? 'negative ' : ''}moment at x = ${fmt(+p.at)} ${Lu}`;
    if (p.q === 'V') return `Maximum ${p.neg ? 'negative ' : ''}shear at x = ${fmt(+p.at)} ${Lu}`;
    if (p.q === 'Mabs') return p.neg ? 'Maximum negative moment' : 'Maximum positive moment';
    return 'Maximum shear';
  }

  function solveMove(st, U) {
    const F = st.fu, Lu = U.len, FL = `${F}·${Lu}`, mv = st.mv || {}, S = Steps(), out = [], warn = [];
    const tr = mv.train || {}, kind = tr.kind || 'wheels', imp = +mv.impact || 0, wD = +mv.dead || 0;
    const wants = (mv.want || []).map((w) => ({ raw: w, p: parseWant(w) })).filter((w) => w.p);
    if (!wants.length) return fail('Pick at least one quantity to find (for example the largest reaction or moment).');
    const ilGiven = mv.il && mv.il.length >= 2;
    let L, b0, model;
    if (ilGiven) {
      const pts = mv.il.map((q) => ({ x: +q.x, y: +q.y })).sort((a, c) => a.x - c.x);
      if (pts.some((q) => !isFinite(q.x) || !isFinite(q.y))) return fail('Type every ordinate of the influence line.');
      L = pts[pts.length - 1].x - pts[0].x;
      if (!(L > 0)) return fail('The influence line must cover a length.');
      model = { il: pts };
    } else {
      L = +st.L;
      model = { L, supports: st.supports, loads: [], hinges: st.hinges || [] };
      b0 = Beam.solve(Object.assign({}, model, { loads: [{ kind: 'point', x: L / 2, P: 1, ang: 90 }] }), { F, Lu });
      if (!b0.ok) return fail(b0.err);
      if (b0.det && b0.det.cls && b0.det.cls !== 'det' && b0.det.cls !== 'ok' && b0.det.cls !== 'partial') { /* the engine reports instability through ok */ }
    }
    const x0 = ilGiven ? model.il[0].x : 0;
    const kinks = ilGiven ? model.il.map((q) => q.x - x0) : [0, L].concat(b0.sups.map((s) => s.x), (model.hinges || []).map(Number));
    const solveP = (loads) => Beam.solve(Object.assign({}, model, { loads }), { F, Lu });
    const reactAt = (b, lab) => { const R = b.reactions.find((r) => r.label === lab); return R ? R.Ry : NaN; };
    // influence ordinate of a wanted item at a section, for a unit load at x
    const ilFn = (p) => {
      if (ilGiven) {
        const pts = model.il;
        return (x) => { const z = x + x0; if (z < pts[0].x - 1e-12 || z > pts[pts.length - 1].x + 1e-12) return 0; for (let i = 0; i + 1 < pts.length; i++) if (z <= pts[i + 1].x + 1e-12) { const t = (z - pts[i].x) / (pts[i + 1].x - pts[i].x || 1); return pts[i].y + t * (pts[i + 1].y - pts[i].y); } return pts[pts.length - 1].y; };
      }
      return (x) => {
        if (x < -1e-12 || x > L + 1e-12) return 0;
        const b = solveP([{ kind: 'point', x: Math.min(L, Math.max(0, x)), P: 1, ang: 90 }]);
        if (!b.ok) return NaN;
        if (p.q === 'R') return reactAt(b, p.at);
        const s = +p.at;
        if (p.q === 'M') return b.at(s).M;
        return near(x, s, L) ? b.at(s, 'R').V : b.at(s).V;
      };
    };
    if (ilGiven) wants.forEach((w) => { if (w.p.q === 'Mabs' || w.p.q === 'Vabs') w.p = { q: 'IL', neg: w.p.neg }; else w.p.q = 'IL'; });
    wants.forEach((w) => { if (!ilGiven && w.p.q === 'R' && !b0.reactions.some((r) => r.label === w.p.at)) w.bad = `There is no support ${w.p.at}.`; if (!ilGiven && (w.p.q === 'M' || w.p.q === 'V') && !(+w.p.at >= 0 && +w.p.at <= L)) w.bad = 'The section must be on the beam.'; });
    const bad = wants.find((w) => w.bad); if (bad) return fail(bad.bad);
    const sign = (p) => (p.neg ? -1 : 1);

    // the load set
    let wheels = [], offs = [], trainLen = 0;
    if (kind === 'wheels' || kind === 'single') {
      wheels = (kind === 'single' ? [{ P: +tr.P1 || +(tr.wheels && tr.wheels[0] && tr.wheels[0].P) || 0 }] : (tr.wheels || [])).map((q, i) => ({ P: +q.P, gap: i ? +q.gap : 0 }));
      if (!wheels.length || wheels.some((q) => !isFinite(q.P)) || wheels.some((q, i) => i && !(q.gap >= 0))) return fail('Enter every wheel load and the spacing from the wheel before it.');
      let o = 0; offs = wheels.map((q, i) => (o += i ? q.gap : 0));
      trainLen = offs[offs.length - 1];
      S.add({ t: 'Moving loads', n: tr.reversible !== false && wheels.length > 1 ? 'The set of wheels may cross the beam either way, so both orders are tried.' : 'The set of wheels crosses the beam from left to right.',
        table: { head: ['Wheel', `P (${F})`, `Distance from the first wheel (${Lu})`], rows: wheels.map((q, i) => [String(i + 1), fmt(q.P), fmt(offs[i])]) } });
    }
    if (!wheels.length) S.add({ t: 'Moving load', n: kind === 'lane' ? 'A lane load: a uniform load placed wherever it makes the quantity largest, plus one knife-edge (point) load at the peak of the influence line.' : tr.len > 0 ? 'A uniform load of a fixed length, moved to where it makes the quantity largest.' : 'A uniform load of any length: it covers exactly the parts of the influence line with the wanted sign.',
      r: kind === 'lane' ? `w = ${fmt(+tr.w)} ${F}/${Lu}; knife edge ${fmt(+tr.Pm)} ${F} (moment), ${fmt(+tr.Pv)} ${F} (shear, reactions)` : `w = ${fmt(+tr.wl)} ${F}/${Lu}${tr.len > 0 ? ` over ${fmt(+tr.len)} ${Lu}` : ''}` });
    if (!ilGiven) S.add({ t: 'Beam', n: 'The influence lines come from this beam: a unit load is placed at each point and the beam is solved (statics; the lines are straight between supports, hinges and ends).', r: `L = ${fmt(L)} ${Lu}; supports at x = ${b0.sups.map((q2) => fmt(q2.x)).join(', ')} ${Lu}${(model.hinges || []).length ? `; hinges at x = ${model.hinges.map((h2) => fmt(+h2)).join(', ')} ${Lu}` : ''}` });
    const orders = [];
    if (wheels.length) {
      orders.push({ P: wheels.map((q) => q.P), o: offs.slice(), name: 'as entered' });
      if (tr.reversible !== false && wheels.length > 1) orders.push({ P: wheels.map((q) => q.P).reverse(), o: offs.map((v) => trainLen - v).reverse(), name: 'reversed' });
    }
    const posLoads = (ord, p) => ord.P.map((P, i) => ({ kind: 'point', x: p + ord.o[i], P, ang: 90 })).filter((q) => q.x >= -1e-9 && q.x <= L + 1e-9).map((q) => Object.assign(q, { x: Math.min(L, Math.max(0, q.x)) }));
    const fac = 1 + imp;
    const rows = [];
    let show = null;
    const grid = (a, c, n) => { const r = []; for (let i = 0; i <= n; i++) r.push(a + ((c - a) * i) / n); return r; };

    wants.forEach((w, wi) => {
      const p = w.p, sg = sign(p), name = ilGiven ? `${p.neg ? 'Minimum' : 'Maximum'} value from the influence line` : wantName(p, Lu);
      let best = { v: -Infinity }, ilxs = null, ilv = null, sec = null;
      const fixed = p.q !== 'Mabs' && p.q !== 'Vabs';
      if (fixed) {
        // tabulate the influence line (piecewise linear: exact at the kinks)
        const f = ilFn(p), extraK = p.q === 'M' || p.q === 'V' ? [+p.at] : [];
        const xs = Array.from(new Set(grid(0, L, 200).concat(kinks, extraK, extraK.map((s) => s - 1e-7 * L), extraK.map((s) => s + 1e-7 * L)).filter((x) => x >= 0 && x <= L).map((x) => +x.toPrecision(12)))).sort((a, c) => a - c);
        ilxs = xs; ilv = xs.map(f);
        const IL = (x) => { if (x < 0 || x > L) return 0; let i = 0; while (i + 1 < xs.length && xs[i + 1] < x) i++; if (i + 1 >= xs.length) return ilv[xs.length - 1]; const t = (x - xs[i]) / (xs[i + 1] - xs[i] || 1); return ilv[i] + t * (ilv[i + 1] - ilv[i]); };
        if (wheels.length) {
          orders.forEach((ord) => {
            const cand = [];
            xs.forEach((x) => ord.o.forEach((o) => cand.push(x - o)));
            cand.forEach((pp) => { let v = 0; ord.P.forEach((P, i) => { v += P * IL(pp + ord.o[i]); }); v *= sg; if (v > best.v + 1e-12) best = { v, pos: pp, ord }; });
          });
          best.val = sg * best.v;
          best.loads = posLoads(best.ord, best.pos);
        } else {
          // uniform load: over the positive (or negative) parts of the influence line
          const segs = []; let area = 0, totA = 0, len = 0, pk = { y: 0, x: 0 };
          for (let i = 0; i + 1 < xs.length; i++) {
            const a = xs[i], c = xs[i + 1], ya = sg * ilv[i], yc = sg * ilv[i + 1];
            totA += 0.5 * (ilv[i] + ilv[i + 1]) * (c - a);
            if (ya > pk.y) pk = { y: ya, x: a }; if (yc > pk.y) pk = { y: yc, x: c };
            if (ya <= 0 && yc <= 0) continue;
            let a2 = a, c2 = c, y1 = ya, y2 = yc;
            if (ya < 0) { a2 = a + (c - a) * (-ya / (yc - ya)); y1 = 0; } else if (yc < 0) { c2 = a + (c - a) * (ya / (ya - yc)); y2 = 0; }
            area += 0.5 * (y1 + y2) * (c2 - a2); len += c2 - a2;
            const lastS = segs[segs.length - 1]; if (lastS && Math.abs(lastS[1] - a2) < 1e-9 * L) lastS[1] = c2; else segs.push([a2, c2]);
          }
          let wl = kind === 'lane' ? +tr.w : +tr.wl, lim = tr.len > 0 && kind === 'uniform' ? +tr.len : null, v, loads = [];
          if (lim) {
            // a uniform load of a given length: slide it along the line
            let bestW = { v: -Infinity };
            const pos = grid(-lim, L, 400).concat(xs, xs.map((x) => x - lim));
            const intg = (a, c) => { a = Math.max(0, a); c = Math.min(L, c); if (c <= a) return 0; const n = 60; let s = 0; for (let k = 0; k < n; k++) { const x1 = a + ((c - a) * k) / n, x2 = a + ((c - a) * (k + 1)) / n; s += 0.5 * (IL(x1) + IL(x2)) * (x2 - x1); } return s; };
            pos.forEach((a) => { const s = sg * intg(a, a + lim); if (s > bestW.v) bestW = { v: s, a }; });
            v = wl * bestW.v; loads = [{ kind: 'dist', x1: Math.max(0, bestW.a), x2: Math.min(L, bestW.a + lim), w1: wl, w2: wl }];
            best = { val: sg * v, pos: Math.max(0, bestW.a), loads, len: Math.min(L, bestW.a + lim) - Math.max(0, bestW.a) };
          } else {
            v = wl * area;
            loads = segs.map(([a, c]) => ({ kind: 'dist', x1: a, x2: c, w1: wl, w2: wl }));
            let knife = 0;
            if (kind === 'lane') { knife = (p.q === 'M' ? +tr.Pm : +tr.Pv) || 0; v += knife * pk.y; if (knife && pk.y > 0) loads.push({ kind: 'point', x: pk.x, P: knife, ang: 90 }); }
            best = { val: sg * v, pos: segs.length ? segs[0][0] : 0, loads, len, segs, knife, pk };
          }
          best.area = sg * area;
          best.totA = totA;
        }
        sec = p.q === 'M' || p.q === 'V' ? +p.at : null;
      } else {
        // anywhere on the beam: the governing section is found with the loads
        const absF = (b) => { if (!b.ok) return -Infinity; const e = b.ext; return p.q === 'Mabs' ? (p.neg ? -e.Mmin.M : e.Mmax.M) : Math.abs(e.Vabs.V); };
        if (wheels.length) {
          orders.forEach((ord) => {
            const cand = grid(-trainLen, L, 300); kinks.forEach((k) => ord.o.forEach((o) => cand.push(k - o, k - o - 1e-6 * L, k - o + 1e-6 * L)));
            cand.forEach((pp) => { const ls = posLoads(ord, pp); if (!ls.length) return; const v = absF(solveP(ls)); if (v > best.v + 1e-12) best = { v, pos: pp, ord }; });
            // golden refine around the best grid point
            if (best.ord === ord) {
              let lo = best.pos - (L + trainLen) / 300, hi = best.pos + (L + trainLen) / 300;
              const g = (pp) => { const ls = posLoads(ord, pp); return ls.length ? absF(solveP(ls)) : -Infinity; };
              for (let k = 0; k < 50; k++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (g(m1) < g(m2)) lo = m1; else hi = m2; }
              const pm = (lo + hi) / 2, vm = g(pm); if (vm > best.v) best = { v: vm, pos: pm, ord };
            }
          });
          best.loads = posLoads(best.ord, best.pos);
          const bb = solveP(best.loads); best.val = p.q === 'Mabs' ? (p.neg ? bb.ext.Mmin.M : bb.ext.Mmax.M) : Math.abs(bb.ext.Vabs.V);
          sec = p.q === 'Mabs' ? (p.neg ? bb.ext.Mmin.x : bb.ext.Mmax.x) : bb.ext.Vabs.x;
          if (p.q === 'Mabs' && !p.neg && wheels.length > 1 && model.supports.length === 2 && model.supports.every((s) => s.type !== 'fixed') && near(+model.supports[0].x, 0, L) && near(+model.supports[1].x, L, L)) {
            const R = wheels.reduce((s, q) => s + q.P, 0), xr = wheels.reduce((s, q, i) => s + q.P * offs[i], 0) / R;
            S.add({ t: 'Absolute maximum moment on a simple span (check)', n: 'The largest moment is under a wheel when the middle of the span bisects the distance between that wheel and the resultant of the wheels on the span.', r: `Resultant R = ${fmt(R)} ${F} at ${fmt(xr)} ${Lu} from the first wheel; the search gives M = ${fmt(best.val)} ${FL} at x = ${fmt(sec)} ${Lu}` });
          }
        } else {
          // uniform load: scan sections, each with its own influence line
          const secs = Array.from(new Set(grid(0, L, 80).concat(kinks).map((x) => +x.toPrecision(12)))).sort((a, c) => a - c);
          const ilx = Array.from(new Set(grid(0, L, 160).concat(kinks).map((x) => +x.toPrecision(12)))).sort((a, c) => a - c);
          const bs = ilx.map((x) => solveP([{ kind: 'point', x, P: 1, ang: 90 }]));
          const wl = kind === 'lane' ? +tr.w : +tr.wl;
          secs.forEach((s) => {
            ['L', 'R'].forEach((side) => {
              const y = bs.map((b, i) => { const v = p.q === 'Mabs' ? b.at(s).M : b.at(s, ilx[i] < s ? 'R' : ilx[i] > s ? 'L' : side).V; return p.q === 'Vabs' ? v : sg * v; });
              const yy = p.q === 'Vabs' ? [y, y.map((v) => -v)] : [y];
              yy.forEach((Y) => {
                let area = 0, pk = 0; for (let i = 0; i + 1 < ilx.length; i++) { const a = Math.max(0, Y[i]), c = Math.max(0, Y[i + 1]); if (Y[i] > 0 !== Y[i + 1] > 0) { const t = Y[i] / (Y[i] - Y[i + 1]); area += Y[i] > 0 ? 0.5 * Y[i] * t * (ilx[i + 1] - ilx[i]) : 0.5 * Y[i + 1] * (1 - t) * (ilx[i + 1] - ilx[i]); } else area += 0.5 * (a + c) * (ilx[i + 1] - ilx[i]); pk = Math.max(pk, Y[i]); }
                let v = wl * area; if (kind === 'lane') v += ((p.q === 'Mabs' ? +tr.Pm : +tr.Pv) || 0) * pk;
                if (v > best.v) best = { v, s, Y: Y.slice() };
              });
            });
          });
          sec = best.s;
          const segs = []; for (let i = 0; i + 1 < ilx.length; i++) if (best.Y[i] > 0 || best.Y[i + 1] > 0) { const last = segs[segs.length - 1]; if (last && Math.abs(last[1] - ilx[i]) < 1e-9) last[1] = ilx[i + 1]; else segs.push([ilx[i], ilx[i + 1]]); }
          best.loads = segs.map(([a, c]) => ({ kind: 'dist', x1: a, x2: c, w1: wl, w2: wl }));
          best.val = p.q === 'Vabs' ? best.v : sg * best.v; best.len = segs.reduce((s, q) => s + q[1] - q[0], 0); best.pos = segs.length ? segs[0][0] : 0;
          ilxs = ilx; ilv = bs.map((b) => (p.q === 'Mabs' ? b.at(sec).M : b.at(sec).V));
        }
      }
      // impact on the live load, then the dead load over the whole line
      let live = best.val, total = live * fac, dead = 0;
      if (wD && ilv) { const tot = ilxs.reduce((s, x, i) => (i ? s + 0.5 * (ilv[i] + ilv[i - 1]) * (x - ilxs[i - 1]) : s), 0); dead = wD * tot; total += dead; }
      rows.push([name, fmt(live), imp ? fmt(live * fac) : '–', wD ? fmt(dead) : '–', fmt(total)]);
      const unit = p.q === 'R' || p.q === 'V' || p.q === 'Vabs' ? F : p.q === 'IL' ? '' : FL;
      out.push({ k: name, v: total, u: unit, hl: wi === 0 });
      if (wheels.length) out.push({ k: `Position of the load (${name})`, v: best.pos, u: `${Lu} (first wheel${best.ord && best.ord.name === 'reversed' ? ', order reversed' : ''})` });
      else out.push({ k: `Loaded length (${name})`, v: best.len, u: Lu });
      if (sec !== null && (p.q === 'Mabs' || p.q === 'Vabs')) out.push({ k: `Section (${name})`, v: sec, u: Lu });
      w.best = best; w.il = { xs: ilxs, ys: ilv }; w.sec = sec; w.name = name;
      if (!show || (mv.show || 0) === wi) show = w;
    });
    S.add({ t: 'Largest values', n: `${kind === 'wheels' || kind === 'single' ? 'Each wheel is put at each corner of the influence line (and at the section), where the largest value of Σ P·y must occur for a line made of straight pieces.' : 'A uniform load is placed over the part of the influence line with the wanted sign; the value is w times that area' + (kind === 'lane' ? ', plus the knife-edge load at the peak' : '') + '.'}${imp ? ` Live load values are multiplied by 1 + I = ${fmt(fac)}.` : ''}${wD ? ` The dead load ${fmt(wD)} ${F}/${Lu} acts on the whole line.` : ''}`,
      table: { head: ['Quantity', 'Live load', imp ? 'With impact' : '', wD ? 'Dead load' : '', 'Total'], rows } });
    if (show.il && show.il.xs) S.add({ t: `Influence line: ${show.name.toLowerCase()}`, n: 'The value of the quantity for a unit downward load at each point.', table: { head: [`x (${Lu})`, 'y'], rows: show.il.xs.filter((x, i, a) => i === 0 || i === a.length - 1 || kinks.some((k) => near(k, x, L))).map((x) => [fmt(x), fmt(show.il.ys[show.il.xs.indexOf(x)])]) } });
    // the beam drawn with the loads where they govern the item shown
    let b;
    const pAnim = mv._p;
    let loadsShown = show.best.loads || [];
    if (pAnim !== undefined && pAnim !== null && orders.length) loadsShown = posLoads(orders[0], -trainLen + (L + trainLen) * pAnim);
    if (ilGiven) b = Beam.solve({ L, supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L }], loads: loadsShown.length ? loadsShown : [{ kind: 'point', x: L / 2, P: 0, ang: 90 }], hinges: [] }, { F, Lu });
    else b = solveP(loadsShown.length ? loadsShown : [{ kind: 'point', x: 0, P: 0, ang: 90 }]);
    if (!b.ok) return fail(b.err);
    let cur = null;
    if (pAnim !== undefined && pAnim !== null && show.il && show.il.xs) { const xs = show.il.xs, ys = show.il.ys, IL = (x) => { if (x < 0 || x > L) return 0; let i = 0; while (i + 1 < xs.length && xs[i + 1] < x) i++; if (i + 1 >= xs.length) return ys[xs.length - 1]; const t = (x - xs[i]) / (xs[i + 1] - xs[i] || 1); return ys[i] + t * (ys[i + 1] - ys[i]); }; cur = loadsShown.reduce((s, q) => s + (q.kind === 'point' ? q.P * IL(q.x) : 0), 0); }
    const geo = beamGeo(b, F, Lu, { move: { il: show.il, name: show.name, sec: show.sec, ilGiven, cur, x0 }, noSupLabels: ilGiven });
    return okRes(`${show.name} = ${fmt(out[0].v)} ${out[0].u}`, out, S, geo, warn);
  }

  /* ================================================================== */
  /* U8 Beam on a uniform soil reaction (footings, pads)                 */
  /* ================================================================== */
  function solveSoil(st, U) {
    const F = st.fu, Lu = U.len, FL = `${F}·${Lu}`, q = st.soil || {}, S = Steps(), out = [], warn = [];
    const loads = (q.loads || []).map((l) => (l.kind === 'dist' ? { kind: 'dist', x1: +l.x1, x2: +l.x2, w1: +l.w1, w2: +l.w2 } : { kind: 'point', x: +l.x, P: +l.P, ang: 90 }));
    if (!loads.length) return fail('Add the column loads or line loads on the footing.');
    let P = 0, Mo = 0, xmin = Infinity, xmax = -Infinity;
    loads.forEach((l) => {
      if (l.kind === 'point') { P += l.P; Mo += l.P * l.x; xmin = Math.min(xmin, l.x); xmax = Math.max(xmax, l.x); }
      else { const r = Beam.distInt(l.x1, l.x2, l.w1, l.w2); P += r.F; Mo += r.Fx; xmin = Math.min(xmin, l.x1); xmax = Math.max(xmax, l.x2); }
    });
    if (!(P > 0)) return fail('The loads must push down on the footing.');
    const xb = Mo / P;
    S.add({ t: 'Resultant of the loads', f: 'R = ΣP;  x̄ = ΣPx / ΣP', s: `R = ${fmt(P)} ${F};  ΣPx = ${fmt(Mo)} ${FL}`, r: `x̄ = ${fmt(xb)} ${Lu} from the datum` });
    let a, L; const find = q.find || 'L';
    if (find === 'L') {
      a = +q.left || 0; L = 2 * (xb - a);
      if (!(L > 0)) return fail('The left end of the footing must be to the left of the resultant.');
      if (a > xmin + 1e-9 || a + L < xmax - 1e-9) warn.push('Some load lies beyond the footing found; check the left end.');
      S.add({ t: 'Length for a uniform soil pressure', n: 'The pressure is uniform only when the resultant of the loads acts at the middle of the footing.', f: 'L = 2(x̄ − x_left)', s: `L = 2(${fmt(xb)} − ${fmt(a)})`, r: `L = ${fmt(L)} ${Lu}` });
    } else if (find === 'Lright') {
      const xr = +q.right; L = 2 * (xr - xb); a = xr - L;
      if (!(L > 0)) return fail('The right end of the footing must be to the right of the resultant.');
      S.add({ t: 'Length for a uniform soil pressure (right end given)', n: 'The pressure is uniform only when the resultant of the loads acts at the middle of the footing.', f: 'L = 2(x_right − x̄)', s: `L = 2(${fmt(xr)} − ${fmt(xb)})`, r: `L = ${fmt(L)} ${Lu};  left end at x = ${fmt(a)} ${Lu}, ${fmt(xmin - a)} ${Lu} before the first load` });
    } else if (find === 'left') {
      L = +q.L; if (!(L > 0)) return fail('Enter the length of the footing.');
      a = xb - L / 2;
      S.add({ t: 'Position of the footing for a uniform pressure', f: 'x_left = x̄ − L/2', s: `x_left = ${fmt(xb)} − ${fmt(L)}/2`, r: `x_left = ${fmt(a)} ${Lu};  overhang beyond the first load = ${fmt(xmin - a)} ${Lu}` });
      if (a > xmin + 1e-9 || a + L < xmax - 1e-9) warn.push('The footing does not reach every load for this length.');
    } else { a = +q.left || 0; L = +q.L; if (!(L > 0)) return fail('Enter the length of the footing.'); }
    // soil pressure (upward, per unit length): uniform, or linear when the resultant is off the middle
    let e = xb - (a + L / 2); if (Math.abs(e) < 1e-5 * L) e = 0;
    let q1 = (P / L) * (1 - (6 * e) / L), q2 = (P / L) * (1 + (6 * e) / L);
    const qg = +q.qGiven > 0 ? +q.qGiven : 0;
    if (qg) { q1 = q2 = qg; warn.push(`The soil pressure is given (${fmt(qg)} ${F}/${Lu}); with it the footing is not in balance (ΣF = ${fmt(qg * L - P)} ${F}), so V and M are taken from the left end.`); }
    if (find === 'none') S.add({ t: 'Soil pressure', n: Math.abs(e) < 1e-9 * L ? 'The resultant is at the middle, so the pressure is uniform.' : 'The resultant is off the middle, so the pressure varies linearly (ΣF and ΣM both hold).', f: 'q = (R/L)(1 ∓ 6e/L)', s: `e = ${fmt(e)} ${Lu}`, r: `q = ${fmt(q1)} to ${fmt(q2)} ${F}/${Lu}` });
    else S.add({ t: 'Soil pressure', f: 'q = R / L', s: `q = ${fmt(P)} / ${fmt(L)}`, r: `q = ${fmt(P / L)} ${F}/${Lu}` });
    if (q1 < -1e-9 * Math.abs(q2)) warn.push('The pressure comes out negative at one end: the footing would lift there.');
    // the footing as a free beam: loads down, soil up (supports carry nothing)
    const sh = (l) => (l.kind === 'point' ? Object.assign({}, l, { x: l.x - a }) : Object.assign({}, l, { x1: Math.max(0, l.x1 - a), x2: Math.min(L, l.x2 - a) }));
    const ld = loads.map(sh).filter((l) => (l.kind === 'point' ? l.x >= -1e-9 && l.x <= L + 1e-9 : l.x2 > l.x1)).map((l) => (l.kind === 'point' ? Object.assign(l, { x: Math.min(L, Math.max(0, l.x)) }) : l));
    ld.push({ kind: 'dist', x1: 0, x2: L, w1: -q1, w2: -q2, soil: true });
    // a given pressure need not balance the loads: a fixed end at the right then keeps V and M those of the part to the left
    const b = Beam.solve({ L, supports: qg ? [{ type: 'fixed', x: L }] : [{ type: 'pin', x: 0 }, { type: 'roller', x: L }], loads: ld, hinges: [] }, { F, Lu });
    if (!b.ok) return fail(b.err);
    const resid = Math.max(...b.reactions.map((r) => Math.abs(r.Ry)));
    if (!qg && resid > 1e-6 * P) warn.push('The loads and soil pressure are not quite in balance.');
    S.add({ t: 'Shear and moment of the footing', n: 'The footing is a free beam: the loads push down and the soil pushes up, with nothing else holding it. The footing is taken as rigid, so no deflected shape is drawn.' });
    b.stepsSeg.forEach((s2) => S.add(s2));
    const e2 = b.ext, sts = stats(b);
    // equal peaks (symmetric footings): report the first one, so round-off cannot swap them
    const firstX = (f, v) => { for (let i = 0; i <= 2000; i++) { const x = (L * i) / 2000; if (Math.abs(f(x)) >= Math.abs(v) * (1 - 1e-4)) return x; } return 0; };
    const Mb0 = Math.abs(e2.Mmax.M) >= Math.abs(e2.Mmin.M) * (1 + 1e-6) ? e2.Mmax : e2.Mmin, Mbig = { M: Mb0.M, x: Math.abs(Math.abs(e2.Mmax.M) - Math.abs(e2.Mmin.M)) < 1e-4 * Math.abs(Mb0.M) ? Math.min(e2.Mmax.x, e2.Mmin.x) : Mb0.x };
    const xV = Math.min(e2.Vabs.x, firstX((x) => Math.max(Math.abs(b.at(x, 'L').V), Math.abs(b.at(x, 'R').V)), e2.Vabs.V));
    if (find === 'L' || find === 'Lright') out.push({ k: 'Length for uniform pressure L', v: L, u: Lu, hl: true });
    if (find === 'left') out.push({ k: 'Left end of the footing from the datum', v: a, u: Lu, hl: true });
    if (find === 'left' || find === 'Lright') out.push({ k: 'Overhang beyond the first load', v: xmin - a, u: Lu, hl: true });
    out.push({ k: 'Soil pressure q', v: qg || (find === 'none' ? Math.max(q1, q2) : P / L), u: `${F}/${Lu}`, hl: true });
    if (find === 'none' && Math.abs(q1 - q2) > 1e-9 * Math.abs(q2)) out.push({ k: 'Soil pressure at the left end', v: q1, u: `${F}/${Lu}` }, { k: 'Soil pressure at the right end', v: q2, u: `${F}/${Lu}` });
    out.push({ k: 'Largest shear |V|max', v: Math.abs(e2.Vabs.V), u: F, hl: true }, { k: 'Where |V| is largest', v: xV, u: Lu },
      { k: 'Largest moment', v: Mbig.M, u: FL, hl: true }, { k: 'Where the moment is largest', v: Mbig.x, u: Lu },
      { k: 'Largest positive moment', v: e2.Mmax.M, u: FL }, { k: 'Largest negative moment', v: e2.Mmin.M, u: FL },
      { k: 'Points of zero shear', v: lst(sts.zeroV), u: sts.zeroV.length ? Lu : '' }, { k: 'Inflection points', v: lst(sts.infl), u: sts.infl.length ? Lu : '' });
    sts.zeroV.forEach((x, i) => out.push({ k: `Point of zero shear ${i + 1}, x`, v: x, u: Lu }));
    sts.infl.forEach((x, i) => out.push({ k: `Inflection point ${i + 1}, x`, v: x, u: Lu }));
    if (+q.at > 0 && +q.at < L) { const c = b.at(+q.at); S.add({ t: `Shear and moment at x = ${fmt(+q.at)} ${Lu} from the left end`, r: `V = ${fmt(c.V)} ${F};  M = ${fmt(c.M)} ${FL}` }); out.push({ k: 'Shear at the point', v: c.V, u: F }, { k: 'Moment at the point', v: c.M, u: FL }); }
    return okRes(`L = ${fmt(L)} ${Lu}, q = ${fmt(P / L)} ${F}/${Lu}`, out, S, beamGeo(b, F, Lu, { soil: { a, L }, noSup: true, rigid: true }), warn);
  }

  /* ================================================================== */
  /* U9 Lifting points and support positions                             */
  /* ================================================================== */
  function solveLift(st, U) {
    const F = st.fu, Lu = U.len, FL = `${F}·${Lu}`, q = st.lift || {}, S = Steps(), out = [], warn = [];
    const L = +q.L; if (!(L > 0)) return fail('Enter the length of the member.');
    let w = +q.w;
    if (q.self && q.self.on) {
      const gU = U.id === 'US' ? 'lb/ft³' : 'kN/m³', sl = U.id === 'US' ? 'in.' : 'mm';
      const A = Core.convert(+q.self.b, sl, Lu) * Core.convert(+q.self.h, sl, Lu), wb = Core.convert(+q.self.gamma * A, `${U.id === 'US' ? 'lb' : 'kN'}/${Lu}`, `${F}/${Lu}`);
      if (!(wb > 0)) return fail('Enter the section size and unit weight for the self weight.');
      S.add({ t: 'Self weight', f: 'w = γ b h', s: `w = ${fmt(+q.self.gamma)} ${gU} × ${fmt(+q.self.b)} × ${fmt(+q.self.h)} ${sl}`, r: `w = ${fmt(wb)} ${F}/${Lu}` });
      w = wb;
    }
    if (!(w > 0)) return fail('Enter the weight per length w.');
    const kase = q.case || 'twoSym', aim = q.aim || 'minM';
    const model = (a) => (kase === 'oneEnd'
      ? { L, supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L - a }], loads: [{ kind: 'dist', x1: 0, x2: L, w1: w, w2: w }], hinges: [] }
      : { L, supports: [{ type: 'pin', x: a }, { type: 'roller', x: L - a }], loads: [{ kind: 'dist', x1: 0, x2: L, w1: w, w2: w }], hinges: [] });
    const sol = (a) => Beam.solve(model(a), { F, Lu });
    const Mabs = (b) => Math.max(Math.abs(b.ext.Mmax.M), Math.abs(b.ext.Mmin.M)), Vabs = (b) => Math.abs(b.ext.Vabs.V);
    const hiA = kase === 'oneEnd' ? L * 0.999 : L / 2 * 0.999;
    let a, closed = null;
    if (q.a > 0 && aim === 'given') a = +q.a;
    else {
      const obj = aim === 'minV' ? (x) => Vabs(sol(x)) : aim === 'zeroMidM' ? (x) => Math.abs(sol(x).at(L / 2).M) : (x) => Mabs(sol(x));
      let best = { a: 0, v: Infinity };
      for (let i = 1; i < 400; i++) { const x = (hiA * i) / 400, v = obj(x); if (v < best.v) best = { a: x, v }; }
      let lo = Math.max(1e-6 * L, best.a - hiA / 400), hi = Math.min(hiA, best.a + hiA / 400);
      for (let k = 0; k < 80; k++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (obj(m1) > obj(m2)) lo = m1; else hi = m2; }
      a = (lo + hi) / 2;
      if (kase === 'twoSym' && aim === 'minM') closed = ['a = L(√2 − 1)/2 = 0.2071 L', (L * (Math.SQRT2 - 1)) / 2];
      if (kase === 'twoSym' && (aim === 'minV' || aim === 'zeroMidM')) closed = [aim === 'minV' ? 'w a = w(L/2 − a), so a = L/4' : 'M at the middle = (wL/2)(L/2 − a) − w(L/2)²/2 = 0, so a = L/4', L / 4];
      if (kase === 'oneEnd' && aim === 'minM') closed = ['a = L(1 − 1/√2) = 0.2929 L from the lifted end', L * (1 - Math.SQRT1_2)];
      if (closed && Math.abs(closed[1] - a) < 1e-4 * L) a = closed[1];
    }
    const b = sol(a);
    if (!b.ok) return fail(b.err);
    const aimTxt = { minM: 'the largest bending moment is as small as possible: the hogging moment at the lifting points equals the sagging moment between them', minV: 'the largest shear is as small as possible', zeroMidM: 'the moment at the middle is zero', given: 'the lifting point is given' }[aim];
    S.add({ t: 'Lifting points', n: `${kase === 'oneEnd' ? 'One end rests on the ground (a pin) and the member is lifted at one point, a from the lifted end.' : 'The member is lifted at two points, each a from its end.'} The position is chosen so that ${aimTxt}.`, f: closed ? closed[0] : 'searched numerically', r: `a = ${fmt(a)} ${Lu}${closed ? ` (= ${fmt(closed[1])} ${Lu})` : ''}` });
    b.stepsReact.forEach((s2) => S.add(s2));
    S.add({ t: 'Largest moment and shear', r: `|M|max = ${fmt(Mabs(b))} ${FL};  |V|max = ${fmt(Vabs(b))} ${F}` });
    out.push({ k: 'Lift point distance from end a', v: a, u: Lu, hl: true }, { k: 'Largest moment at that position', v: Mabs(b), u: FL, hl: true }, { k: 'Largest shear at that position', v: Vabs(b), u: F, hl: true },
      { k: 'Weight per length w', v: w, u: `${F}/${Lu}` }, { k: 'Moment at the middle', v: b.at(L / 2).M, u: FL }, { k: 'Force in each lifting point', v: Math.max(...b.reactions.map((r) => Math.abs(r.Ry))), u: F });
    return okRes(`a = ${fmt(a)} ${Lu}`, out, S, beamGeo(b, F, Lu, { lift: { a, kase }, shapeOnly: true }), warn);
  }

  /* ================================================================== */
  /* U10 Loads from a shear or moment diagram                            */
  /* ================================================================== */
  function solveReverse(st, U) {
    const F = st.fu, Lu = U.len, FL = `${F}·${Lu}`, q = st.rev || {}, S = Steps(), out = [], warn = [];
    const pts = (q.pts || []).map((p) => ({ x: +p.x, vL: +p.vL, vR: +p.vR, mid: p.mid === '' || p.mid === null || p.mid === undefined ? null : +p.mid, sup: !!p.sup && p.sup !== 'false' })).sort((a, c) => a.x - c.x);
    if (pts.length < 2) return fail('Enter at least two points of the diagram (the ends of the beam).');
    if (pts.some((p) => !isFinite(p.x) || !isFinite(p.vL) || !isFinite(p.vR))) return fail('Every point needs x and the values just left and just right of it.');
    const x0 = pts[0].x, L = pts[pts.length - 1].x - x0, fromM = q.from === 'M';
    if (!(L > 0)) return fail('The points must span a length.');
    const loads = [], rows = [], segs = [];
    const fit = (a, c, ya, yc, ym) => { // value(x) on [a, c]: straight, or a parabola through the middle value
      if (ym === null || !isFinite(ym)) return { d1a: (yc - ya) / (c - a), d1c: (yc - ya) / (c - a), d2: 0 };
      const h = (c - a) / 2, A2 = (ya - 2 * ym + yc) / (2 * h * h), B1 = (yc - ya) / (2 * h);
      return { d1a: B1 - 2 * A2 * h, d1c: B1 + 2 * A2 * h, d2: 2 * A2 };
    };
    for (let i = 0; i + 1 < pts.length; i++) segs.push(Object.assign({ a: pts[i].x - x0, c: pts[i + 1].x - x0, ya: pts[i].vR, yc: pts[i + 1].vL }, fit(pts[i].x, pts[i + 1].x, pts[i].vR, pts[i + 1].vL, pts[i].mid)));
    if (!fromM) {
      // shear diagram: a jump is a force (up when V rises), a sloping line a distributed load w = −dV/dx
      pts.forEach((p) => { const up = p.vR - p.vL; if (Math.abs(up) > 1e-12) { loads.push({ kind: 'point', x: p.x - x0, P: -up, ang: 90, sup: p.sup }); rows.push([fmt(p.x), p.sup ? 'reaction' : 'force', `${fmt(Math.abs(up))} ${F} ${up > 0 ? 'up' : 'down'}`]); out.push({ k: `${p.sup ? 'Reaction' : 'Load'} at ${fmt(p.x)}`, v: p.sup ? up : -up, u: `${F} (${p.sup ? 'up' : 'down'} +)`, hl: true }); } });
      segs.forEach((g) => { const w1 = -g.d1a, w2 = -g.d1c; if (Math.abs(w1) + Math.abs(w2) > 1e-12) { loads.push({ kind: 'dist', x1: g.a, x2: g.c, w1, w2 }); rows.push([`${fmt(g.a + x0)} to ${fmt(g.c + x0)}`, 'distributed', w1 === w2 || Math.abs(w1 - w2) < 1e-9 * Math.abs(w1) ? `${fmt(w1)} ${F}/${Lu} down` : `${fmt(w1)} to ${fmt(w2)} ${F}/${Lu} down`]); out.push({ k: `Uniform load on ${fmt(g.a + x0)}–${fmt(g.c + x0)}`, v: (w1 + w2) / 2, u: `${F}/${Lu}${Math.abs(w1 - w2) > 1e-9 * Math.abs(w1 + w2) ? ` (${fmt(w1)} to ${fmt(w2)})` : ''}`, hl: true }); } });
      S.add({ t: 'Loads from the shear diagram', n: 'A jump in V is a force (V rises by an upward force); a straight sloping V is a uniform load w = −dV/dx; a curved V (a parabola) is a load that varies linearly.', table: { head: ['At', 'What', 'Value'], rows } });
    } else {
      // moment diagram: a jump is a couple; V = dM/dx; a change of slope is a force; a curved M is a distributed load w = −d²M/dx²
      pts.forEach((p, i) => {
        const Vl = i ? segs[i - 1].d1c : 0, Vr = i < segs.length ? segs[i].d1a : 0, up = Vr - Vl, jm = p.vR - p.vL;
        if (Math.abs(up) > 1e-9 * (1 + Math.abs(Vl) + Math.abs(Vr))) { loads.push({ kind: 'point', x: p.x - x0, P: -up, ang: 90, sup: p.sup }); rows.push([fmt(p.x), p.sup ? 'reaction' : 'force', `${fmt(Math.abs(up))} ${F} ${up > 0 ? 'up' : 'down'} (slope ${fmt(Vl)} → ${fmt(Vr)})`]); out.push({ k: `${p.sup ? 'Reaction' : 'Load'} at ${fmt(p.x)}`, v: p.sup ? up : -up, u: `${F} (${p.sup ? 'up' : 'down'} +)`, hl: true }); }
        if (Math.abs(jm) > 1e-12) { loads.push({ kind: 'couple', x: p.x - x0, M: Math.abs(jm), dir: jm > 0 ? 'cw' : 'ccw' }); rows.push([fmt(p.x), 'couple', `${fmt(Math.abs(jm))} ${FL} ${jm > 0 ? 'clockwise' : 'counterclockwise'}`]); out.push({ k: `Couple at ${fmt(p.x)}`, v: jm, u: `${FL} (clockwise +)`, hl: true }); }
      });
      segs.forEach((g) => { const w = -g.d2; if (Math.abs(w) > 1e-12) { loads.push({ kind: 'dist', x1: g.a, x2: g.c, w1: w, w2: w }); rows.push([`${fmt(g.a + x0)} to ${fmt(g.c + x0)}`, 'distributed', `${fmt(w)} ${F}/${Lu} down`]); out.push({ k: `Uniform load on ${fmt(g.a + x0)}–${fmt(g.c + x0)}`, v: w, u: `${F}/${Lu}`, hl: true }); } });
      S.add({ t: 'Loads from the moment diagram', n: 'The slope of M is the shear: V = dM/dx. Where the slope changes there is a force (equal to the change of V); a jump in M is a couple; a curved (parabolic) M is a uniform load w = −d²M/dx².', table: { head: ['At', 'What', 'Value'], rows } });
      // end shears: what the slope at an end needs is a force there
      if (Math.abs(pts[0].vL) > 1e-12) warn.push('The moment at the left end is not zero: the end carries a couple (or is fixed).');
    }
    // rebuilt beam: every force (reactions too) is applied; the supports at the ends then carry nothing
    const ap = loads.filter((l) => !(l.kind === 'point' && Math.abs(l.P) < 1e-12));
    const b = Beam.solve({ L, supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L }], loads: ap.length ? ap : [{ kind: 'point', x: 0, P: 0, ang: 90 }], hinges: [] }, { F, Lu });
    if (!b.ok) return fail(b.err);
    const resid = Math.max(...b.reactions.map((r) => Math.abs(r.Ry)));
    const scale = Math.max(1, ...pts.map((p) => Math.abs(p.vL) + Math.abs(p.vR)));
    if (resid > 1e-6 * scale) warn.push(`The diagram does not close: the loads found leave ${fmt(resid)} ${F} out of balance. Check the values at the ends.`);
    S.add({ t: 'Rebuilt beam', n: 'The forces found (reactions included) are put back on the beam and the beam is solved again; its shear and moment diagrams are drawn below.' });
    b.stepsSeg.forEach((s2) => S.add(s2));
    const e2 = b.ext;
    out.push({ k: 'Largest moment', v: Math.abs(e2.Mmax.M) >= Math.abs(e2.Mmin.M) ? e2.Mmax.M : e2.Mmin.M, u: FL }, { k: 'Where the moment is largest', v: Math.abs(e2.Mmax.M) >= Math.abs(e2.Mmin.M) ? e2.Mmax.x + x0 : e2.Mmin.x + x0, u: Lu }, { k: 'Largest shear |V|max', v: Math.abs(e2.Vabs.V), u: F });
    return okRes('Loads rebuilt from the diagram', out, S, beamGeo(b, F, Lu, { noSup: true, rev: { x0 } }), warn);
  }

  function solve(st, U) {
    if (st.mode === 'move') return solveMove(st, U);
    if (st.mode === 'soil') return solveSoil(st, U);
    if (st.mode === 'lift') return solveLift(st, U);
    return solveReverse(st, U);
  }

  function defaults() {
    return {
      mv: { train: { kind: 'wheels', wheels: [{ P: 35.6 }, { P: 142.4, gap: 4.3 }], reversible: true, P1: 100, w: 9.35, Pm: 80, Pv: 115, wl: 12, len: 0 }, impact: 0, dead: 0, want: ['R:A', 'Mmax', 'V:12.5'], il: [], show: 0 },
      soil: { loads: [{ kind: 'point', x: 1, P: 1200 }, { kind: 'point', x: 5, P: 800 }], find: 'L', left: 0, L: 6 },
      lift: { L: 18, w: 3.84, self: { on: false, b: 400, h: 400, gamma: 24 }, case: 'twoSym', aim: 'minM', a: 0 },
      rev: { from: 'V', pts: [{ x: 0, vL: 0, vR: 12, mid: null, sup: true }, { x: 2, vL: 2, vR: 2, mid: null }, { x: 4, vL: 2, vR: -9, mid: null }, { x: 6, vL: -9, vR: 0, mid: null, sup: true }] },
    };
  }
  /** Units of the extra state. */
  function convertState(st, Lc, Fc, Wc, Mc, from, to) {
    const mv = st.mv; if (mv) { const t = mv.train || {}; (t.wheels || []).forEach((q) => { q.P = Fc(+q.P); if (q.gap !== undefined) q.gap = Lc(+q.gap); }); ['P1', 'Pm', 'Pv'].forEach((k) => { if (typeof t[k] === 'number') t[k] = Fc(t[k]); }); ['w', 'wl'].forEach((k) => { if (typeof t[k] === 'number') t[k] = Wc(t[k]); }); if (typeof t.len === 'number') t.len = Lc(t.len); if (typeof mv.dead === 'number') mv.dead = Wc(mv.dead); mv.want = (mv.want || []).map((w) => { const m = String(w).match(/^(M-?|V-?):(.+)$/); return m ? `${m[1]}:${Core.tidy(Lc(+m[2]), 6)}` : w; }); (mv.il || []).forEach((q) => { q.x = Lc(+q.x); }); }
    const so = st.soil; if (so) { if (typeof so.right === 'number') so.right = Lc(so.right); if (typeof so.qGiven === 'number') so.qGiven = Wc(so.qGiven); (so.loads || []).forEach((l) => { if (l.kind === 'dist') { l.x1 = Lc(+l.x1); l.x2 = Lc(+l.x2); l.w1 = Wc(+l.w1); l.w2 = Wc(+l.w2); } else { l.x = Lc(+l.x); l.P = Fc(+l.P); } }); so.left = Lc(+so.left || 0); if (typeof so.at === 'number') so.at = Lc(so.at); so.L = Lc(+so.L || 0); }
    const li = st.lift; if (li) { li.L = Lc(+li.L); li.w = Wc(+li.w); li.a = Lc(+li.a || 0); if (li.self) { const sl0 = from === 'SI' ? 'mm' : 'in.', sl1 = to === 'SI' ? 'mm' : 'in.'; li.self.b = Core.tidy(Core.convert(+li.self.b, sl0, sl1), 6); li.self.h = Core.tidy(Core.convert(+li.self.h, sl0, sl1), 6); li.self.gamma = Core.tidy(Core.convert(+li.self.gamma, from === 'SI' ? 'kN/m³' : 'lb/ft³', to === 'SI' ? 'kN/m³' : 'lb/ft³'), 6); } }
    const rv = st.rev; if (rv) (rv.pts || []).forEach((p) => { p.x = Lc(+p.x); const cv = rv.from === 'M' ? Mc : Fc; p.vL = cv(+p.vL); p.vR = cv(+p.vR); if (p.mid !== null && p.mid !== undefined && p.mid !== '') p.mid = cv(+p.mid); });
  }

  const BeamModes = { solve, defaults, convertState, parseWant, stats };
  root.BeamModes = BeamModes;
  if (typeof module !== 'undefined' && module.exports) module.exports = BeamModes;
})(typeof window !== 'undefined' ? window : globalThis);
