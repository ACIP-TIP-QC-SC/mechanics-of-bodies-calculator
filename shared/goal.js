/* =====================================================================
 * GOAL SEEK ("Solve for"), shared by every module that declares
 * M.goalInputs = [{ path, label, unit, min, max, dir }] (or a function of
 * the state returning that list).
 *
 * State block (optional, off by default):
 *   goal: { on, input: 'bm.loads.0.P',
 *           targets: [{ k: <output label>, op: '=' | '<=' | '>=', v, u }] }
 * '='  finds the input that makes the output equal v.
 * '<=' / '>=' are limits; with several limits the answer is the largest
 *       (dir 'max', the default) or smallest (dir 'min') value that meets
 *       them all, and the governing limit is named.
 *
 * Physics only (no DOM): Goal.apply(state, inputs, compute) runs the
 * module's compute() with the input set to trial values, then once more at
 * the answer, and returns that result with the solved values added at the
 * top of out and a "Solve for" step at the top of steps.
 * ===================================================================== */
(function (root) {
  'use strict';
  const Core = root.Core || require('./core.js');
  const { fmt } = Core;

  /* -------- paths into the state: 'bm.loads.0.P' -------------------- */
  function getPath(o, path) { return String(path).split('.').reduce((a, k) => (a == null ? a : a[k]), o); }
  function setPath(o, path, v) {
    const ks = String(path).split('.'); let a = o;
    for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null) return false; a = a[ks[i]]; }
    a[ks[ks.length - 1]] = v; return true;
  }
  const defaults = () => ({ on: false, input: '', targets: [] });
  const inputsOf = (inputs, st) => (typeof inputs === 'function' ? inputs(st) : inputs) || [];
  const outVal = (res, k) => { if (!res || !res.ok) return NaN; const o = (res.out || []).find((x) => x.k === k); return o && typeof o.v === 'number' ? o.v : NaN; };
  const bound = (b, st) => (typeof b === 'function' ? b(st) : b);

  /** Brent's method on [a, b] with f(a)·f(b) < 0. */
  function brent(f, a, b, fa, fb) {
    let c = a, fc = fa, d = b - a, e = d;
    for (let it = 0; it < 200; it++) {
      if (fb * fc > 0) { c = a; fc = fa; d = b - a; e = d; }
      if (Math.abs(fc) < Math.abs(fb)) { a = b; b = c; c = a; fa = fb; fb = fc; fc = fa; }
      const tol = 2e-14 * Math.abs(b) + 1e-14, m = 0.5 * (c - b);
      if (Math.abs(m) <= tol || fb === 0) return b;
      if (Math.abs(e) >= tol && Math.abs(fa) > Math.abs(fb)) {
        let p, q, s = fb / fa;
        if (a === c) { p = 2 * m * s; q = 1 - s; }
        else { const qq = fa / fc, r = fb / fc; p = s * (2 * m * qq * (qq - r) - (b - a) * (r - 1)); q = (qq - 1) * (r - 1) * (s - 1); }
        if (p > 0) q = -q; else p = -p;
        if (2 * p < Math.min(3 * m * q - Math.abs(tol * q), Math.abs(e * q))) { e = d; d = p / q; } else { d = m; e = d; }
      } else { d = m; e = d; }
      a = b; fa = fb;
      b += Math.abs(d) > tol ? d : (m > 0 ? tol : -tol);
      fb = f(b);
      if (!isFinite(fb)) return NaN;
    }
    return b;
  }

  /**
   * Root of g(x) = out(x) − v near x0, within [lo, hi].
   * Returns { x } or { err }.
   */
  function findRoot(g, x0, lo, hi, label) {
    if (!(x0 > lo && x0 < hi)) x0 = isFinite(lo) && isFinite(hi) ? (lo + hi) / 2 : isFinite(lo) ? (lo > 0 ? lo * 2 : lo + 1) : isFinite(hi) ? hi - 1 : 1;
    if (x0 === 0) x0 = isFinite(hi) && hi < 1 ? hi / 2 : 1;
    const g0 = g(x0);
    const xa = Math.max(lo, x0 * 0.5), xb = Math.min(hi, x0 * 1.5);
    const ga = g(xa), gb = g(xb);
    if (isFinite(ga) && isFinite(gb) && Math.abs(gb - ga) < 1e-12 * Math.max(1, Math.abs(ga), Math.abs(gb))) return { err: 'flat' };
    // secant from two probes (exact for an output linear in the input)
    if (isFinite(g0) && isFinite(gb) && gb !== g0) {
      const xs = x0 - (g0 * (xb - x0)) / (gb - g0);
      if (xs > lo && xs < hi) { const gs = g(xs); if (isFinite(gs) && Math.abs(gs) <= 1e-9 * Math.max(1, Math.abs(g0) + Math.abs(gb))) return { x: xs }; }
    }
    // bracket: a fine scan of a finite range, else expand by ×2 steps both ways
    const pts = [];
    if (isFinite(lo) && isFinite(hi)) { for (let i = 0; i <= 240; i++) { const x = lo + ((hi - lo) * i) / 240; pts.push([x, g(x)]); } }
    else {
      const down = [], up = [];
      for (let k = 0, x = x0; k < 60 && x < hi; k++, x = x > 0 ? x * 2 : x / 2 + 1e-300) up.push([x, g(x)]);
      for (let k = 1, x = x0 / 2; k < 60 && x > lo; k++, x /= 2) down.push([x, g(x)]);
      if (lo <= 0 && isFinite(lo)) down.push([lo, g(lo)]);
      pts.push(...down.reverse(), ...up);
    }
    let best = null;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, fa] = pts[i], [b, fb] = pts[i + 1];
      if (!isFinite(fa) || !isFinite(fb)) continue;
      if (fa === 0) { if (!best || Math.abs(a - x0) < Math.abs(best[0] - x0)) best = [a, a, 0, 0]; continue; }
      if (fa * fb < 0 && (!best || Math.abs((a + b) / 2 - x0) < Math.abs((best[0] + best[1]) / 2 - x0))) best = [a, b, fa, fb];
    }
    if (!best) return { err: 'none' };
    if (best[0] === best[1]) return { x: best[0] };
    const x = brent(g, best[0], best[1], best[2], best[3]);
    return isFinite(x) ? { x } : { err: 'none' };
  }

  /**
   * Run the module with the goal block.
   * state: the module state (mutated during the search and restored after).
   * inputs: M.goalInputs; compute(): the module's solve on the current state.
   */
  function apply(state, inputs, compute) {
    const goal = state.goal, list = inputsOf(inputs, state);
    const inp = list.find((i) => i.path === goal.input) || list[0];
    if (!inp) return compute();
    const targets = (goal.targets || []).filter((t) => t && t.k);
    if (!targets.length) return compute();
    const x0 = +getPath(state, inp.path);
    if (!isFinite(x0)) return compute();
    const lo = bound(inp.min, state), hi = bound(inp.max, state);
    const LO = lo == null ? -Infinity : lo, HI = hi == null ? Infinity : hi;
    // a uniform load (w at x₁ equal to w at x₂) stays uniform: both ends move together
    const twinPath = /\.w1$/.test(inp.path) && +getPath(state, inp.path.replace(/w1$/, 'w2')) === x0 ? inp.path.replace(/w1$/, 'w2') : null;
    const setX = (x) => { setPath(state, inp.path, x); if (twinPath) setPath(state, twinPath, x); };
    const run = (x) => { setX(x); try { return compute(); } catch (e) { return Core.fail(e.message); } };
    const roots = [], errs = [];
    targets.forEach((t) => {
      const g = (x) => outVal(run(x), t.k) - +t.v;
      const base = run(x0);
      if (!base.ok) { errs.push((base.err || [])[0] || 'The module could not be solved.'); return; }
      if (!(base.out || []).some((o) => o.k === t.k)) { errs.push(`There is no result called "${t.k}".`); return; }
      const r = findRoot(g, x0, LO, HI, inp.label);
      if (r.err === 'flat') errs.push(`That output does not change with ${inp.label}.`);
      else if (r.err) errs.push(`No value of ${inp.label} between ${fmt(LO)} and ${fmt(HI)} makes ${t.k} equal ${fmt(+t.v)}.`);
      else roots.push({ t, x: r.x });
    });
    setX(x0);
    if (errs.length) return Core.fail(errs);
    const eq = roots.find((r) => r.t.op === '=');
    let gov;
    if (eq) gov = eq;
    else {
      // each limit bounds the input from above or below, depending on whether the output rises or falls with it
      roots.forEach((r) => {
        const h = Math.max(1e-6 * Math.abs(r.x), 1e-9), up = outVal(run(r.x + h), r.t.k) - outVal(run(r.x - h), r.t.k);
        r.upper = (r.t.op === '<=') === (up > 0);
      });
      setX(x0);
      const ups = roots.filter((r) => r.upper), los = roots.filter((r) => !r.upper);
      const minUp = ups.reduce((a, r) => (!a || r.x < a.x ? r : a), null), maxLo = los.reduce((a, r) => (!a || r.x > a.x ? r : a), null);
      if (minUp && maxLo && maxLo.x > minUp.x * (1 + 1e-9)) return Core.fail([`No value of ${inp.label} meets every limit: ${maxLo.t.k} needs at least ${fmt(maxLo.x)} and ${minUp.t.k} at most ${fmt(minUp.x)}.`]);
      gov = inp.dir === 'min' ? (maxLo || minUp) : (minUp || maxLo);
    }
    const xs = gov.x;
    const res = run(xs);
    setX(x0);
    if (!res.ok) return res;
    const u = inp.unit ? (typeof inp.unit === 'function' ? inp.unit(state) : inp.unit) : '';
    const add = [{ k: `Solved input ${inp.label}`, v: xs, u, hl: true }];
    if (roots.length > 1 || roots[0].t.op !== '=') roots.forEach((r) => add.push({ k: `${inp.label} from ${r.t.k}`, v: r.x, u }));
    res.out = add.concat((res.out || []).map((o) => Object.assign({}, o, { hl: false })));
    const opTxt = { '=': '=', '<=': '≤', '>=': '≥' };
    const step = {
      t: `Solve for ${inp.label}`,
      n: roots.length > 1 ? 'Each condition is solved on its own. A limit whose output grows with the input caps the input; one whose output falls with it sets a least value. The value that meets them all governs.' : 'The value is found by trying values of the input and narrowing in on the one that meets the condition (secant, then Brent\'s method on a bracket).',
      table: { head: ['Condition', `${inp.label}${u ? ` (${u})` : ''}`, ''], rows: roots.map((r) => [`${r.t.k} ${opTxt[r.t.op] || '='} ${fmt(+r.t.v)}${r.t.u ? ' ' + r.t.u : ''}`, fmt(r.x), r === gov ? 'governs' : '']) },
      r: `${inp.label} = ${fmt(xs)}${u ? ' ' + u : ''}`,
    };
    res.steps = [step].concat(res.steps || []);
    res.goal = { x: xs, label: inp.label, roots };
    return res;
  }

  /** Convert target values when the viewer switches unit systems. */
  function convertGoal(goal, from, to) {
    if (!goal || !goal.targets) return;
    goal.targets.forEach((t) => {
      if (!t.u) return;
      try { const nu = Core.twin(t.u, to); t.v = Core.tidy(Core.convert(+t.v, t.u, nu)); t.u = nu; } catch (e) { /* unitless */ }
    });
  }

  /* Readable names for common state keys, used by auto(). */
  const NAMES = {
    P: 'force P', W: 'weight W', w: 'load w', w1: 'w at x₁', w2: 'w at x₂', M: 'couple M', x: 'position x', x1: 'x₁', x2: 'x₂', L: 'length L',
    I: 'moment of inertia I', E: 'modulus E', A: 'area A', d: 'diameter d', di: 'inner diameter', do: 'outer diameter', t: 'thickness t', b: 'width b', h: 'height h',
    T: 'torque T', F: 'force F', qGiven: 'given soil pressure', at: 'point x', mu: 'μ', mus: 'μs', muk: 'μk', k: 'stiffness k', e: 'eccentricity e', p: 'pressure p', r: 'radius r', R: 'radius R', D: 'diameter D',
    ang: 'angle', theta: 'angle θ', th: 'angle θ', a: 'distance a', y: 'y', z: 'z', Fy: 'Fy', Fx: 'Fx', mag: 'magnitude',
    loads: 'load', sups: 'support', joints: 'joint', members: 'member', forces: 'force', parts: 'part', items: 'item', segs: 'segment', wheels: 'wheel',
  };
  const SKIP = /^(goal|_.*|units|mode|kind|type|dir|fu|ei|Isrc|mat|src|sup)$/;
  /**
   * Every numeric value in the state as a goal input, labelled from its path
   * (e.g. bm.loads.0.P → "load 1, force P"). names overrides or adds labels.
   */
  function auto(st, names, opts) {
    const nm = Object.assign({}, NAMES, names || {}), out = [], skip = (opts && opts.skip) || null, unit = (opts && opts.unit) || null;
    const walk = (o, path, lab, depth) => {
      if (depth > 5 || o == null) return;
      if (Array.isArray(o)) { o.forEach((v, i) => walk(v, path.concat(String(i)), lab.concat([`${nm[path[path.length - 1]] || path[path.length - 1]} ${i + 1}`]), depth + 1)); return; }
      if (typeof o !== 'object') return;
      Object.keys(o).forEach((k) => {
        if (SKIP.test(k) || (skip && skip.test(k))) return;
        const v = o[k], p = path.concat(k);
        if (typeof v === 'number' && isFinite(v)) {
          const parts = lab.slice(); parts.push(nm[k] || k);
          const lb = parts.join(', ');
          out.push({ path: p.join('.'), label: lb.charAt(0).toUpperCase() + lb.slice(1), unit: unit ? unit(k, p) : '' });
        } else if (v && typeof v === 'object') walk(v, p, Array.isArray(v) ? lab : (nm[k] ? lab.concat([nm[k]]) : lab), depth + 1);
      });
    };
    walk(st, [], [], 0);
    return out;
  }

  const Goal = { defaults, auto, NAMES, apply, findRoot, getPath, setPath, convertGoal, outVal };
  root.Goal = Goal;
  if (typeof module !== 'undefined' && module.exports) module.exports = Goal;
})(typeof window !== 'undefined' ? window : globalThis);
