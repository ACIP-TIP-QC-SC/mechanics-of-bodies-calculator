/* =====================================================================
 * STATICS · Equilibrium, systems of frictionless pulleys (physics only)
 *   Every rope has one tension along its whole length (frictionless pulleys).
 *   Each body (a movable pulley or a hanging weight) lists the ropes acting
 *   on it as strands: "1:2 2:-1" means two strands of rope 1 pull it up and
 *   one strand of rope 2 pulls it down. ΣF_y = 0 for each free body gives
 *   the tensions and any unknown weight; a fixed pulley's hook carries its
 *   weight plus the strands pulling it down.
 * ===================================================================== */
(function (root) {
  'use strict';
  const Core = root.Core || require('../shared/core.js');
  const { fmt, fail, Steps, linSolve } = Core;

  function defaults() {
    return {
      ropes: '1 2',
      bodies: [
        { name: 'A', kind: 'pulley', fixed: true, W: 0, unk: false, pulls: '2:-2' },
        { name: 'B', kind: 'pulley', fixed: false, W: 0, unk: false, pulls: '2:1 1:-2' },
        { name: 'C', kind: 'pulley', fixed: false, W: 0, unk: false, pulls: '2:1 1:2' },
        { name: 'W1', kind: 'weight', fixed: false, W: 500, unk: false, pulls: '', on: 'C' },
        { name: 'W2', kind: 'weight', fixed: false, W: 100, unk: true, pulls: '1:1' },
      ],
    };
  }
  const parse = (txt, ropes, err, who) => String(txt || '').trim().split(/[\s,;]+/).filter(Boolean).map((t) => {
    const m = t.match(/^([^:]+):([+-]?\d+(?:\.\d+)?)$/);
    if (!m) { err.push(`${who}: write each rope as name:strands, e.g. 1:2 or 2:-1.`); return null; }
    if (!ropes.includes(m[1])) { err.push(`${who}: there is no rope ${m[1]}.`); return null; }
    return { r: m[1], n: +m[2] };
  }).filter(Boolean);

  function solve(q, c) {
    const F = c.F, err = [], S = Steps(), out = [];
    const ropes = String(q.ropes || '').trim().split(/[\s,;]+/).filter(Boolean);
    if (!ropes.length) return fail('Name the ropes, e.g. "1 2".');
    const B = (q.bodies || []).map((b, i) => ({ name: b.name || `body ${i + 1}`, kind: b.kind, fixed: b.fixed === true || b.fixed === 'true', W: +b.W || 0, unk: b.unk === true || b.unk === 'true', pulls: parse(b.pulls, ropes, err, b.name || `Body ${i + 1}`), on: b.on || '' }));
    // a weight hanging directly from a pulley's axle adds to that pulley
    B.forEach((b) => { if (b.on) { const t = B.find((x) => x.name === b.on); if (!t) err.push(`${b.name}: there is no body ${b.on} to hang from.`); } });
    if (err.length) return fail(err);
    const free = B.filter((b) => !b.fixed && !(b.kind === 'weight' && b.on));
    const unkW = B.filter((b) => b.unk);
    const cols = ropes.map((r) => ({ kind: 'T', r })).concat(unkW.map((b) => ({ kind: 'W', b })));
    const loadOn = (b) => [b].concat(B.filter((x) => x.on === b.name));
    const A = [], rhs = [];
    free.forEach((b) => {
      A.push(cols.map((col) => (col.kind === 'T' ? b.pulls.filter((p) => p.r === col.r).reduce((s2, p) => s2 + p.n, 0) : loadOn(b).includes(col.b) ? -1 : 0)));
      rhs.push(loadOn(b).filter((x) => !x.unk).reduce((s2, x) => s2 + x.W, 0));
    });
    if (A.length < cols.length) return fail(`${cols.length} unknowns (rope tensions and unknown weights) but only ${A.length} free bodies: mark fewer weights as unknown or add the bodies.`);
    const sol = linSolve(A, rhs);
    if (!sol.x || !sol.consistent) return fail('The pulleys cannot all be in equilibrium with these ropes and weights. Check the strands on each body.');
    const T = {}, Wu = {};
    cols.forEach((col, i) => { if (col.kind === 'T') T[col.r] = sol.x[i]; else Wu[col.b.name] = sol.x[i]; });
    S.add({ t: 'Tensions', n: 'The pulleys are frictionless, so each rope has the same tension all along it.', r: ropes.map((r) => `T_${r}`).join(', ') + ' are unknown' + (unkW.length ? `, with ${unkW.map((b) => b.name).join(', ')}` : '') });
    free.forEach((b) => {
      const terms = b.pulls.map((p) => `${p.n > 0 ? '+' : '−'} ${Math.abs(p.n) === 1 ? '' : fmt(Math.abs(p.n))}T_${p.r}`).join(' ');
      const ws = loadOn(b).map((x) => (x.unk ? x.name : fmt(x.W))).filter((w) => w !== '0');
      S.add({ t: `${b.kind === 'weight' ? 'Weight' : 'Pulley'} ${b.name}`, f: '+↑ ΣF_y = 0', s: `${terms || '0'}${ws.length ? ` − ${ws.join(' − ')}` : ''} = 0` });
    });
    S.add({ t: 'Solve together', r: ropes.map((r) => `T_${r} = ${fmt(T[r])} ${F}`).concat(unkW.map((b) => `${b.name} = ${fmt(Wu[b.name])} ${F}`)).join(',  ') });
    ropes.forEach((r) => out.push({ k: `Tension in rope ${r}`, v: T[r], u: F, hl: true }));
    unkW.forEach((b) => out.push({ k: `Weight ${b.name} needed`, v: Wu[b.name], u: F, hl: true }));
    B.filter((b) => b.fixed).forEach((b) => {
      const R = loadOn(b).reduce((s2, x) => s2 + (x.unk ? Wu[x.name] : x.W), 0) - b.pulls.reduce((s2, p) => s2 + p.n * T[p.r], 0);
      S.add({ t: `Hook of the fixed pulley ${b.name}`, n: 'It carries the pulley\'s weight and every strand pulling it down.', r: `R_${b.name} = ${fmt(R)} ${F}` });
      out.push({ k: `Reaction at the hook of ${b.name}`, v: R, u: F });
    });
    if (ropes.some((r) => T[r] < -1e-9)) return fail('A rope would have to push (negative tension). Check the strand signs.');
    return { ok: true, err: [], warn: [], status: { cls: 'ok', text: 'Pulleys in equilibrium' }, out, steps: S.list, geo: { kind: 'pulley', c, B, ropes, T, Wu } };
  }
  function convertState(q, kF) { (q.bodies || []).forEach((b) => { b.W = Core.tidy(+b.W * kF, 8); }); }
  const Pulley = { defaults, solve, convertState };
  root.Pulley = Pulley;
  if (typeof module !== 'undefined' && module.exports) module.exports = Pulley;
})(typeof window !== 'undefined' ? window : globalThis);
